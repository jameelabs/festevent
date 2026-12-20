import React, { useState, useEffect, useCallback, useMemo, useRef } from 'react';
import { useWindowDimensions } from 'react-native';
import { useLocalSearchParams, useRouter } from 'expo-router';
import { useQueryClient } from '@tanstack/react-query';
import {
  ArrowLeft,
  ChevronDown,
  Copy,
  Download,
  FileText,
  Grid,
  HelpCircle,
  Layers,
  LayoutGrid,
  LayoutTemplate,
  Magnet,
  Maximize2,
  MessageCircle,
  MoreHorizontal,
  PanelLeftClose,
  PanelLeftOpen,
  Redo,
  RotateCcw,
  Ruler,
  Save,
  Send,
  Shapes,
  Share2,
  SlidersHorizontal,
  Sparkles,
  Square,
  Trash2,
  Trophy,
  Type,
  Undo,
  UploadCloud,
  X,
  Zap,
} from 'lucide-react';
import StudioCanvas from './Canvas/StudioCanvas';
import MobileBottomSheet from './Properties/MobileBottomSheet';
import TextToolbar from './Toolbar/TextToolbar';
import CanvasSizeBlock from './Properties/CanvasSizeBlock';
import ShortcutGuide from './Toolbar/ShortcutGuide';
import VersionHistory from './Templates/VersionHistory';
import PublishApproval from './Templates/PublishApproval';
import ControlDock from './ControlDock/ControlDock';
import StudioContextMenu from './ContextMenu/StudioContextMenu';
import ErrorBoundary from './ErrorBoundary';
import DiagnosticsOverlay from './DiagnosticsOverlay';
import CreateTemplateModal from './Templates/CreateTemplateModal';
import OffscreenRenderer from './Canvas/OffscreenRenderer';
import MultiFrameGrid from './Canvas/MultiFrameGrid';
import { useCanvasStore } from './Stores/canvasStore';
import { LayerSchema, useLayerStore, type LayerData } from './Stores/layerStore';
import { STARTER_MINIMAL_TEMPLATE_ID, useTemplateStore, type TemplateData } from './Stores/templateStore';
import { useOfflineStore } from './Stores/offlineStore';
import { useHistoryStore } from './Stores/historyStore';
import { useKeyboardShortcuts } from './Hooks/useKeyboardShortcuts';
import { useMemoryBudget } from './Hooks/useMemoryBudget';
import { useContextMenu } from './Hooks/useContextMenu';
import { getLayerGroupIssues } from './Utils/layerTree';
import { RESULT_NUMBER_PRESETS } from './Utils/resultNumberPresets';
import { useGetPosterTemplates } from '../../../core/hooks/useLeaderboardSettings';
import { apiClient } from '../../../core/config/apiClient';
import { fontService, FontMetadata } from '../../../services/fontService';
import { loadFont } from './Utils/fontLoader';
import { storageService } from '../../../services/storage/storageService';
import { useAuthStore } from '../../../core/store/authStore';
import { resultVisibilityService } from '../../../services/resultVisibilityService';
import { buildRankVariables, fingerprintOfficialResults, resolvePublicOrder } from './Results/resultGroupRules';
import { isPosterDesignSnapshot } from './Database/posterDesignSnapshot';
import type { PosterAssetReference, PosterDeliveryScope, PosterDesignSnapshot, PosterSourceAssetBlob } from './Database/posterDesignSnapshot';
import { canAccessPosterSnapshot } from './Utils/posterSnapshotAccess';
import { getPosterDelivery, savePendingPosterDelivery } from './Database/posterDeliveryRepository';
import { getPosterGenerationSnapshot } from './Database/posterGenerationClient';
import { createPosterOperationId, runPosterDelivery } from './Services/posterDeliveryService';
import { createPendingPosterDelivery, createPosterDesignSnapshot, measurePosterBlob, stablePosterAssetReference } from './Services/posterDeliveryFactory';
import { posterStudioThemeStyle } from './theme';
import { primeLocalCustomFonts, readLocalCustomFonts, subscribeCustomFontsChanged } from './Utils/localCustomFonts';
import { findMatchingDimensionPreset } from './Utils/posterDimensions';
import {
  blobToDataUrl,
  buildPdfBlobFromPages,
  deliverExportBlob,
  isMobileTouchBrowser,
  sanitizeExportFilename,
  type ExportDeliveryResult,
} from './Utils/posterExportHelper';
import { formatAssetBytes } from './Utils/imageCompressor';
import PosterStudioTour from './Tour/PosterStudioTour';
import {
  hasCompletedOrSkippedAdminTour,
  saveAdminTourState,
  type AdminTourStep,
} from './Tour/tourConfig';

export type DockPanelType =
  | 'templates'
  | 'uploads'
  | 'text'
  | 'elements'
  | 'results'
  | 'properties'
  | 'assets'
  | 'layers'
  | 'background'
  | null;

const DESKTOP_PRIMARY_TABS = [
  { panel: 'templates' as const, label: 'Templates', Icon: LayoutTemplate },
  { panel: 'uploads' as const, label: 'Uploads', Icon: UploadCloud },
  { panel: 'text' as const, label: 'Text', Icon: Type },
  { panel: 'elements' as const, label: 'Elements', Icon: Shapes },
] as const;

const DESKTOP_SECONDARY_TABS = [
  { panel: 'results' as const, label: 'Results', Icon: Trophy },
  { panel: 'layers' as const, label: 'Layers', Icon: Layers },
] as const;

const MOBILE_BOTTOM_TABS = [
  { panel: 'templates' as const, label: 'Templates', Icon: LayoutTemplate },
  { panel: 'uploads' as const, label: 'Uploads', Icon: UploadCloud },
  { panel: 'text' as const, label: 'Text', Icon: Type },
  { panel: 'elements' as const, label: 'Elements', Icon: Shapes },
  { panel: 'results' as const, label: 'Results', Icon: Trophy },
] as const;

interface PosterStudioProps {
  festivalId: string;
  tenantId: string;
}

interface PosterGenerationContext {
  operationId: string;
  scope: PosterDeliveryScope;
  snapshot: PosterDesignSnapshot;
  backgroundUrl: string;
}

interface SingleExportJob {
  id: string;
  format: 'png' | 'pdf' | 'share';
  layers: LayerData[];
  variables: Record<string, string | undefined>;
  width: number;
  height: number;
  backgroundUrl: string;
  backgroundTransform: any;
  baseName: string;
}

export default function PosterStudio({ festivalId, tenantId }: PosterStudioProps) {
  const queryClient = useQueryClient();
  const router = useRouter();
  const routeParams = useLocalSearchParams<{
    deliveryId?: string | string[];
    generationId?: string | string[];
    assetId?: string | string[];
  }>();
  const readRouteParam = (value?: string | string[]) => (Array.isArray(value) ? value[0] : value)?.trim() || '';
  const deliveryId = readRouteParam(routeParams.deliveryId);
  const generationId = readRouteParam(routeParams.generationId);
  const legacyAssetId = readRouteParam(routeParams.assetId);
  const editRouteKey = deliveryId
    ? `delivery:${deliveryId}`
    : generationId
    ? `generation:${generationId}`
    : legacyAssetId
    ? `asset:${legacyAssetId}`
    : '';
  const authUserId = useAuthStore((state) => state.user?.id ?? '');
  const { width } = useWindowDimensions();
  const isDesktop = width >= 1024;

  const {
    zoomLevel,
    setZoom,
    fitToViewport,
    gridVisible,
    setGridVisible,
    gridSnap,
    setGridSnap,
    rulerVisible,
    setRulerVisible,
    safeZoneVisible,
    setSafeZoneVisible,
    failedFonts,
  } = useCanvasStore();
  const { layers, selectedIds } = useLayerStore();
  const {
    activeTemplate,
    hasUnsavedChanges,
    saveDraft,
    draftRecoveryAvailable,
    restoreDraft,
    clearDraft,
    lastSavedAt,
    variables,
    currentResultId,
    setCurrentItemId,
    setCurrentResultPublicVisible,
    bumpAssetsRefreshTick,
    isMultiFrameMode,
    setIsMultiFrameMode,
    batchItems,
    saveResultOverride,
    typographyMode,
    toggleTypographyMode,
    resultNumberMode,
  } = useTemplateStore();
  const safeVariables = useMemo(() => variables || {}, [variables]);
  const layerGroupIssues = getLayerGroupIssues(layers);
  const { data: dbTemplates } = useGetPosterTemplates(festivalId);
  const { isOnline, setIsOnline } = useOfflineStore();
  const canUndo = useHistoryStore((s) => s.canUndo());
  const canRedo = useHistoryStore((s) => s.canRedo());
  const historyUndo = useHistoryStore((s) => s.undo);
  const historyRedo = useHistoryStore((s) => s.redo);

  const [showShortcuts, setShowShortcuts] = useState(false);
  const [showVersionHistory, setShowVersionHistory] = useState(false);
  const [showPublish, setShowPublish] = useState(false);
  const [showCreateModal, setShowCreateModal] = useState(false);
  const [showSaveAsModal, setShowSaveAsModal] = useState(false);
  const [saveAsTemplateName, setSaveAsTemplateName] = useState('Festival Result Poster');
  const [studioNotice, setStudioNotice] = useState<{ type: 'ok' | 'err'; text: string } | null>(null);
  const [showResizePopover, setShowResizePopover] = useState(false);
  const [showResetConfirm, setShowResetConfirm] = useState(false);
  const [isExportMenuOpen, setIsExportMenuOpen] = useState(false);
  const [isMoreMenuOpen, setIsMoreMenuOpen] = useState(false);
  const [isDebug, setIsDebug] = useState(false);
  const [isSaving, setIsSaving] = useState(false);
  const [isGenerating, setIsGenerating] = useState(false);
  const [generationContext, setGenerationContext] = useState<PosterGenerationContext | null>(null);
  const [singleExportJob, setSingleExportJob] = useState<SingleExportJob | null>(null);
  const [exportPreview, setExportPreview] = useState<ExportDeliveryResult | null>(null);
  const [downloadRecovery, setDownloadRecovery] = useState<{ blob: Blob; filename: string } | null>(null);
  const [posterCustomFontReferences, setPosterCustomFontReferences] = useState<PosterAssetReference[]>([]);
  const [isTourOpen, setIsTourOpen] = useState(false);

  // Media Center re-edit state
  const [editLoadState, setEditLoadState] = useState<'idle' | 'loading' | 'ready' | 'error'>('idle');
  const [editLoadError, setEditLoadError] = useState('');
  const [editMissingSourceKeys, setEditMissingSourceKeys] = useState<string[]>([]);
  const [legacyRecreatedFromTemplate, setLegacyRecreatedFromTemplate] = useState(false);
  const [editSourceSnapshot, setEditSourceSnapshot] = useState<PosterDesignSnapshot | null>(null);
  const [editSourceStatus, setEditSourceStatus] = useState<'idle' | 'checking' | 'current' | 'changed' | 'offline' | 'unavailable'>('idle');
  const [isRefreshingSource, setIsRefreshingSource] = useState(false);

  // Desktop left sidebar & Mobile bottom sheet state
  const [activeDockPanel, setActiveDockPanel] = useState<DockPanelType>('templates');
  const [isSidebarOpen, setIsSidebarOpen] = useState(true);
  const [mobileSheetTab, setMobileSheetTab] = useState<DockPanelType>(null);
  const [mobileSheetOpen, setMobileSheetOpen] = useState(false);

  const exportMenuRef = useRef<HTMLDivElement>(null);
  const moreMenuRef = useRef<HTMLDivElement>(null);
  const resizeMenuRef = useRef<HTMLDivElement>(null);
  const resetConfirmRef = useRef<HTMLDivElement>(null);
  const processedGenerationIdsRef = useRef(new Set<string>());
  const processedSingleExportIdRef = useRef<string | null>(null);
  const editLoadTokenRef = useRef(0);
  const restoredDesignSignatureRef = useRef<string | null>(null);
  const deliveryOwnerIdRef = useRef<string | null>(null);
  const tourAutoCheckedRef = useRef(false);
  const { contextMenu, openMenu: openContextMenu, closeMenu: closeContextMenu } = useContextMenu();
  const [currentTemplateId, setCurrentTemplateId] = useState('');

  const selectedLayer = selectedIds.length === 1 ? layers.find((l) => l.id === selectedIds[0]) || null : null;

  useEffect(() => {
    if (typeof window !== 'undefined') {
      setIsDebug(window.location.search.includes('debug=1'));
    }
  }, []);

  const selectedLayerId = selectedLayer?.id ?? null;

  // Automatically open MobileBottomSheet to MinimalLayerInspector when a user taps a layer on mobile
  useEffect(() => {
    if (isDesktop || isTourOpen) return;
    if (selectedLayerId) {
      setMobileSheetTab(null);
      setMobileSheetOpen(true);
    }
  }, [isDesktop, isTourOpen, selectedLayerId]);

  // Auto-launch Admin User Tour once on first visit (persisted per user in localStorage)
  useEffect(() => {
    if (tourAutoCheckedRef.current) return;
    if (editRouteKey || !activeTemplate) return;
    tourAutoCheckedRef.current = true;
    if (!hasCompletedOrSkippedAdminTour(authUserId)) {
      setIsTourOpen(true);
    }
  }, [activeTemplate, authUserId, editRouteKey]);

  // Revoke temporary preview URLs when exportPreview changes or unmounts
  useEffect(() => {
    if (!exportPreview?.objectUrl) return;
    const urlToRevoke = exportPreview.objectUrl;
    return () => {
      URL.revokeObjectURL(urlToRevoke);
    };
  }, [exportPreview?.objectUrl]);

  // Initial template selection (DB template or Starter Minimal; never Royal Result)
  useEffect(() => {
    if (editRouteKey) return;
    if (!dbTemplates) return;

    if (dbTemplates.length === 0) {
      const state = useTemplateStore.getState();
      if (!state.activeTemplate) {
        state.loadStarterTemplate();
        setCurrentTemplateId(STARTER_MINIMAL_TEMPLATE_ID);
      }
    } else if (dbTemplates.length > 0 && !currentTemplateId) {
      const lastId = localStorage.getItem('posterStudio_lastTemplateId');
      if (lastId === STARTER_MINIMAL_TEMPLATE_ID) {
        setCurrentTemplateId(STARTER_MINIMAL_TEMPLATE_ID);
      } else {
        const exists = lastId && dbTemplates.find((t: any) => t.id === lastId);
        setCurrentTemplateId(exists ? lastId : dbTemplates[0].id!);
      }
    }
  }, [dbTemplates, currentTemplateId, editRouteKey]);

  useEffect(() => {
    if (!editRouteKey && currentTemplateId) {
      useTemplateStore.getState().loadDraftOnStart(currentTemplateId);
    }
  }, [currentTemplateId, editRouteKey]);

  // Media Center Re-Edit Restore Logic (preserved intact)
  useEffect(() => {
    if (!editRouteKey) {
      restoredDesignSignatureRef.current = null;
      setEditLoadState('idle');
      setEditLoadError('');
      setEditMissingSourceKeys([]);
      setLegacyRecreatedFromTemplate(false);
      setEditSourceSnapshot(null);
      setEditSourceStatus('idle');
      return;
    }
    if (!authUserId || !festivalId || !tenantId) return;

    const token = ++editLoadTokenRef.current;
    const scope: PosterDeliveryScope = { userId: authUserId, tenantId, festivalId };
    const objectUrls: string[] = [];
    let cancelled = false;
    setEditLoadState('loading');
    setEditLoadError('');
    setEditMissingSourceKeys([]);
    setLegacyRecreatedFromTemplate(false);
    setEditSourceStatus('idle');

    const isCurrentRequest = () => {
      const auth = useAuthStore.getState();
      return !cancelled
        && editLoadTokenRef.current === token
        && auth.user?.id === scope.userId
        && (auth.tenant_id === scope.tenantId || auth.is_superadmin === true)
        && tenantId === scope.tenantId
        && festivalId === scope.festivalId;
    };

    const contentTypeForReference = (reference: PosterAssetReference): string => {
      if (reference.contentType) return reference.contentType;
      const extension = reference.assetKey.split(/[?#]/, 1)[0].split('.').pop()?.toLowerCase();
      if (extension === 'png') return 'image/png';
      if (extension === 'webp') return 'image/webp';
      if (extension === 'gif') return 'image/gif';
      if (extension === 'svg') return 'image/svg+xml';
      if (extension === 'woff2') return 'font/woff2';
      if (extension === 'woff') return 'font/woff';
      if (extension === 'otf') return 'font/otf';
      if (extension === 'ttf') return 'font/ttf';
      return 'image/jpeg';
    };

    const restoreLegacyAsset = async (assetId: string): Promise<PosterDesignSnapshot | null> => {
      if (!/^[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(assetId)) {
        throw new Error('This Media Center asset ID is invalid.');
      }
      const { data: asset, error: assetError } = await apiClient
        .from('generated_assets')
        .select('*')
        .eq('id', assetId)
        .eq('tenant_id', scope.tenantId)
        .eq('festival_id', scope.festivalId)
        .maybeSingle();
      if (assetError) throw new Error('The Media Center asset could not be loaded.');
      if (!asset) throw new Error('This poster was not found in the active tenant and festival.');
      if (typeof asset.generation_id === 'string' && asset.generation_id) {
        const savedGeneration = await getPosterGenerationSnapshot(asset.generation_id, scope);
        if (!savedGeneration) throw new Error('The editable design for this poster is unavailable to the current account.');
        if (savedGeneration.generationId !== asset.generation_id) throw new Error('The server returned a different poster generation.');
        return savedGeneration.snapshot;
      }

      if (typeof asset.template_id !== 'string' || !/^[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(asset.template_id)) {
        throw new Error('Original editable design unavailable. This poster has no saved template to recreate from.');
      }
      const { data: storedTemplate, error: templateError } = await apiClient
        .from('poster_templates')
        .select('*')
        .eq('id', asset.template_id)
        .eq('tenant_id', scope.tenantId)
        .eq('festival_id', scope.festivalId)
        .maybeSingle();
      if (templateError || !storedTemplate) {
        throw new Error('Original editable design unavailable. The saved template is no longer available in this festival.');
      }
      if (!Number.isFinite(storedTemplate.width) || !Number.isFinite(storedTemplate.height)
        || storedTemplate.width <= 0 || storedTemplate.height <= 0
        || !Array.isArray(storedTemplate.layers)) {
        throw new Error('The saved template has invalid dimensions or layer data and cannot be recreated safely.');
      }
      const layerResults = storedTemplate.layers.map((layer: unknown) => LayerSchema.safeParse(layer));
      if (layerResults.some((result: { success: boolean }) => !result.success)) {
        throw new Error('The saved template contains unsupported layer data. The original poster is still available in Media Center.');
      }

      const missingKeys = new Set<string>();
      const resolveLegacyReference = async (source: string): Promise<string> => {
        const reference = stablePosterAssetReference(source);
        if (!reference) return source;
        if (/^https?:\/\//i.test(reference.assetKey) || reference.assetKey.startsWith('/')) return reference.assetKey;
        return storageService.getPresignedUrl(reference.assetKey, contentTypeForReference(reference), 'download');
      };
      const restoredLayers = await Promise.all((storedTemplate.layers as LayerData[]).map(async (layer) => {
        if (layer.type !== 'image' || !layer.src) return layer;
        try {
          return { ...layer, src: await resolveLegacyReference(layer.src) };
        } catch {
          const reference = stablePosterAssetReference(layer.src);
          if (reference) missingKeys.add(reference.assetKey);
          return layer;
        }
      }));

      let backgroundUrl = typeof storedTemplate.background_url === 'string' ? storedTemplate.background_url : '';
      if (backgroundUrl) {
        try {
          backgroundUrl = await resolveLegacyReference(backgroundUrl);
        } catch {
          const reference = stablePosterAssetReference(backgroundUrl);
          if (reference) missingKeys.add(reference.assetKey);
          backgroundUrl = '';
        }
      }

      const resultData = await resultVisibilityService.listPosterStudioPublicResults(scope.tenantId, scope.festivalId);
      const matchingRows = resultData.rows.filter((row) => row.published === true && (
        typeof asset.event_id === 'string' && asset.event_id
          ? row.item_id === asset.event_id
          : typeof asset.result_id === 'string' && row.result_id === asset.result_id
      ));
      const selectedResult = matchingRows.find((row) => row.result_id === asset.result_id) ?? matchingRows[0];
      const nextVariables = selectedResult ? {
        event_name: selectedResult.item_name,
        result_no: resolvePublicOrder(resultData.publicOrderByGroupKey.get(selectedResult?.item_id || (selectedResult?.result_id ? `result:${selectedResult.result_id}` : ''))).value,
        ...buildRankVariables(matchingRows),
      } : {};
      const recreatedTemplate: TemplateData = {
        id: storedTemplate.id,
        name: `${storedTemplate.name || 'Poster'} (recreated)`,
        background_url: backgroundUrl,
        background_transform: storedTemplate.background_transform || undefined,
        width: storedTemplate.width,
        height: storedTemplate.height,
        aspect_ratio: storedTemplate.aspect_ratio || `${storedTemplate.width}:${storedTemplate.height}`,
        layers: restoredLayers,
        schema_version: storedTemplate.schema_version || '1.0',
        template_version: storedTemplate.version || storedTemplate.template_version || 1,
        status: storedTemplate.status === 'published' || storedTemplate.status === 'pending_approval' ? storedTemplate.status : 'draft',
        isLocal: false,
        isPublishable: true,
      };
      if (!isCurrentRequest()) return null;
      const sourceFingerprint = matchingRows.length > 0 ? fingerprintOfficialResults(matchingRows) : '';
      restoredDesignSignatureRef.current = JSON.stringify({ layers: restoredLayers, variables: nextVariables });
      useTemplateStore.getState().restorePosterDesign({
        template: recreatedTemplate,
        layers: restoredLayers,
        variables: nextVariables,
        itemId: selectedResult?.item_id ?? null,
        resultId: selectedResult?.result_id ?? null,
        sourceResultFingerprint: sourceFingerprint,
        typographyMode: useTemplateStore.getState().typographyMode,
      });
      if (selectedResult) {
        useTemplateStore.getState().setCurrentResultPublicVisible(matchingRows.some((row) => row.public_visible));
        await useTemplateStore.getState().loadResultOverride(selectedResult.result_id, isCurrentRequest);
        restoredDesignSignatureRef.current = JSON.stringify({
          layers: useLayerStore.getState().layers,
          variables: useTemplateStore.getState().variables,
        });
      }
      if (!isCurrentRequest()) return null;
      setEditSourceSnapshot(null);
      setEditSourceStatus('idle');
      setEditMissingSourceKeys([...missingKeys]);
      setLegacyRecreatedFromTemplate(true);
      setEditLoadState('ready');
      return null;
    };

    const restore = async () => {
      try {
        let snapshot: PosterDesignSnapshot | null = null;
        let sourceAssets: PosterSourceAssetBlob[] = [];
        if (deliveryId) {
          const localRecord = await getPosterDelivery(deliveryId, scope);
          if (localRecord) {
            snapshot = localRecord.snapshot;
            sourceAssets = localRecord.sourceAssets ?? [];
          }
        } else if (generationId) {
          const serverSnapshot = await getPosterGenerationSnapshot(generationId, scope);
          if (!serverSnapshot) throw new Error('The editable Poster Studio snapshot was not found for this generation.');
          if (serverSnapshot.generationId !== generationId) throw new Error('The server returned a different poster generation.');
          snapshot = serverSnapshot.snapshot;
        } else if (legacyAssetId) {
          snapshot = await restoreLegacyAsset(legacyAssetId);
          if (!snapshot) return;
        }

        if (!snapshot && generationId) {
          throw new Error('The editable Poster Studio snapshot is unavailable for this generation.');
        }
        if (!snapshot || !isPosterDesignSnapshot(snapshot)) {
          throw new Error('The saved Poster Studio design snapshot is invalid or unavailable.');
        }
        const accessMode = generationId ? 'tenant_shared' : 'owner_only';
        if (!canAccessPosterSnapshot(snapshot, scope, accessMode)) {
          throw new Error('This poster belongs to a different account, tenant, or festival.');
        }

        const missingKeys = new Set<string>();
        const cachedByKey = new Map(sourceAssets.map((asset) => [asset.assetKey, asset]));
        const resolvedByKey = new Map<string, string>();
        const resolveReference = async (reference: PosterAssetReference): Promise<string> => {
          const existing = resolvedByKey.get(reference.assetKey);
          if (existing) return existing;
          const cached = cachedByKey.get(reference.assetKey);
          if (cached) {
            const objectUrl = URL.createObjectURL(cached.blob);
            objectUrls.push(objectUrl);
            resolvedByKey.set(reference.assetKey, objectUrl);
            return objectUrl;
          }
          if (/^https?:\/\//i.test(reference.assetKey) || reference.assetKey.startsWith('/')) {
            resolvedByKey.set(reference.assetKey, reference.assetKey);
            return reference.assetKey;
          }
          const url = await storageService.getPresignedUrl(
            reference.assetKey,
            contentTypeForReference(reference),
            'download',
          );
          resolvedByKey.set(reference.assetKey, url);
          return url;
        };

        const restoredLayers = await Promise.all(snapshot.layers.map(async (layer) => {
          if (layer.type !== 'image' || !layer.src) return layer;
          const reference = stablePosterAssetReference(layer.src);
          if (!reference) return layer;
          const savedReference = snapshot!.assetReferences.find((entry) => entry.assetKey === reference.assetKey) ?? reference;
          try {
            return { ...layer, src: await resolveReference(savedReference) };
          } catch {
            missingKeys.add(savedReference.assetKey);
            return layer;
          }
        }));

        let backgroundUrl = '';
        if (snapshot.backgroundAsset) {
          try {
            backgroundUrl = await resolveReference(snapshot.backgroundAsset);
          } catch {
            missingKeys.add(snapshot.backgroundAsset.assetKey);
          }
        }
        for (const font of snapshot.customFontReferences) {
          if (!font.fontFamily) continue;
          try {
            const url = await resolveReference(font);
            await loadFont({
              family: font.fontFamily,
              url,
              cacheKey: font.assetKey,
              category: 'Custom Fonts',
            });
          } catch {
            missingKeys.add(font.assetKey);
          }
        }

        if (!isCurrentRequest()) return;
        restoredDesignSignatureRef.current = JSON.stringify({ layers: restoredLayers, variables: snapshot.variables });
        const template = {
          id: snapshot.templateId,
          name: 'Poster generation design',
          background_url: backgroundUrl,
          background_transform: snapshot.backgroundTransform ?? undefined,
          width: snapshot.width,
          height: snapshot.height,
          aspect_ratio: `${snapshot.width}:${snapshot.height}`,
          layers: restoredLayers,
          schema_version: '1.0.0',
          template_version: snapshot.templateVersion,
          status: 'draft' as const,
          isLocal: false,
          isPublishable: true,
        };
        useTemplateStore.getState().restorePosterDesign({
          template,
          layers: restoredLayers,
          variables: snapshot.variables,
          itemId: snapshot.itemId,
          resultId: snapshot.resultId,
          sourceResultFingerprint: snapshot.sourceResultFingerprint,
          typographyMode: snapshot.typographyMode,
        });
        setEditSourceSnapshot(snapshot);
        setEditMissingSourceKeys([...missingKeys]);
        setEditLoadState('ready');
      } catch (error) {
        if (!isCurrentRequest()) return;
        setEditLoadError(error instanceof Error ? error.message : 'Poster design could not be restored.');
        setEditLoadState('error');
      }
    };

    void restore();
    return () => {
      cancelled = true;
      for (const url of objectUrls) URL.revokeObjectURL(url);
    };
  }, [editRouteKey, deliveryId, generationId, legacyAssetId, authUserId, tenantId, festivalId]);

  useEffect(() => {
    if (!editRouteKey || editLoadState !== 'ready' || !editSourceSnapshot) return;
    const activeScope = { userId: authUserId, tenantId, festivalId };
    if (!canAccessPosterSnapshot(editSourceSnapshot, activeScope, generationId ? 'tenant_shared' : 'owner_only')) return;
    if (!isOnline) {
      setEditSourceStatus('offline');
      return;
    }

    let cancelled = false;
    setEditSourceStatus('checking');
    void resultVisibilityService.listPosterStudioPublicResults(tenantId, festivalId)
      .then((resultData) => {
        if (cancelled) return;
        const officialRows = resultData.rows.filter((row) => row.published === true && (
          editSourceSnapshot.itemId
            ? row.item_id === editSourceSnapshot.itemId
            : row.result_id === editSourceSnapshot.resultId
        ));
        const itemKey = editSourceSnapshot.itemId || `result:${editSourceSnapshot.resultId}`;
        const order = resultData.publicOrderByGroupKey.get(itemKey);
        setEditSourceStatus(
          fingerprintOfficialResults(officialRows, order) === editSourceSnapshot.sourceResultFingerprint
            ? 'current'
            : 'changed',
        );
      })
      .catch(() => {
        if (!cancelled) setEditSourceStatus('unavailable');
      });
    return () => { cancelled = true; };
  }, [editRouteKey, editLoadState, editSourceSnapshot, authUserId, tenantId, festivalId, generationId, isOnline]);

  // Custom fonts bootstrap
  useEffect(() => {
    void primeLocalCustomFonts();
    let cancelled = false;

    const loadCustomFontReferences = async () => {
      const refs: PosterAssetReference[] = [];
      const seenFamilies = new Set<string>();

      if (tenantId) {
        try {
          const fonts = await fontService.getFonts(tenantId, festivalId);
          if (cancelled) return;
          fonts.forEach((font: any) => {
            const metadata = font.metadata as FontMetadata | null;
            const reference = stablePosterAssetReference(font.file_url);
            if (metadata?.family && reference) {
              seenFamilies.add(metadata.family.toLowerCase());
              refs.push({ ...reference, assetId: font.id, fontFamily: metadata.family });
            }
          });
        } catch (e) {
          if (!cancelled) console.error('Failed to load custom font references:', e);
        }
      }

      readLocalCustomFonts().forEach((localFont) => {
        if (seenFamilies.has(localFont.family.toLowerCase())) return;
        seenFamilies.add(localFont.family.toLowerCase());
        refs.push({
          assetId: localFont.id,
          assetKey: localFont.dataUrl,
          fontFamily: localFont.family,
        });
      });

      if (!cancelled) setPosterCustomFontReferences(refs);
    };

    void loadCustomFontReferences();
    const unsubscribe = subscribeCustomFontsChanged(() => {
      void primeLocalCustomFonts();
      void loadCustomFontReferences();
    });
    return () => {
      cancelled = true;
      unsubscribe();
    };
  }, [tenantId, festivalId]);

  const handleDesktopTabClick = useCallback((panel: DockPanelType) => {
    if (activeDockPanel === panel && isSidebarOpen) {
      setIsSidebarOpen(false);
    } else {
      setActiveDockPanel(panel);
      setIsSidebarOpen(true);
    }
  }, [activeDockPanel, isSidebarOpen]);

  const handleMobileTabClick = useCallback((panel: DockPanelType) => {
    if (mobileSheetOpen && mobileSheetTab === panel) {
      setMobileSheetOpen(false);
      setMobileSheetTab(null);
    } else {
      setMobileSheetTab(panel);
      setMobileSheetOpen(true);
    }
  }, [mobileSheetOpen, mobileSheetTab]);

  const openEditorPanel = useCallback((panel: DockPanelType) => {
    if (isDesktop) {
      setActiveDockPanel(panel);
      setIsSidebarOpen(true);
    } else {
      setMobileSheetTab(panel === 'properties' ? null : panel);
      setMobileSheetOpen(true);
    }
  }, [isDesktop]);

  // Ensure target controls are mounted & visible before each Admin Tour step highlights them
  const handlePrepareTourStep = useCallback((step: AdminTourStep) => {
    setIsMultiFrameMode(false);
    setIsExportMenuOpen(false);
    setIsMoreMenuOpen(false);
    setShowResizePopover(false);
    setShowResetConfirm(false);

    if (step.surface === 'templates' || step.surface === 'uploads' || step.surface === 'results') {
      if (isDesktop) {
        setActiveDockPanel(step.surface);
        setIsSidebarOpen(true);
      } else {
        setMobileSheetTab(step.surface);
        setMobileSheetOpen(true);
      }
      return;
    }

    if (step.surface === 'inspector') {
      const layerState = useLayerStore.getState();
      if (layerState.selectedIds.length === 0 && layerState.layers.length > 0) {
        const preferred =
          layerState.layers.find((l) => l.isVisible && l.type === 'text')
          ?? layerState.layers.find((l) => l.isVisible)
          ?? layerState.layers[0];
        if (preferred) {
          layerState.setSelectedIds([preferred.id]);
        }
      }
      if (isDesktop) {
        setActiveDockPanel('properties');
        setIsSidebarOpen(true);
      } else {
        setMobileSheetTab(null);
        setMobileSheetOpen(true);
      }
      return;
    }

    if (step.surface === 'canvas') {
      if (isDesktop) {
        setIsSidebarOpen(false);
      } else {
        setMobileSheetOpen(false);
        setMobileSheetTab(null);
      }
      return;
    }

    if (step.surface === 'header') {
      if (!isDesktop) {
        setMobileSheetOpen(false);
        setMobileSheetTab(null);
      }
    }
  }, [isDesktop, setIsMultiFrameMode]);

  const handleCompleteTour = useCallback(() => {
    saveAdminTourState('completed', authUserId);
    setIsTourOpen(false);
  }, [authUserId]);

  const handleSkipTour = useCallback(() => {
    saveAdminTourState('skipped', authUserId);
    setIsTourOpen(false);
  }, [authUserId]);

  // Close popovers on outside click / Escape
  useEffect(() => {
    if (!isExportMenuOpen && !isMoreMenuOpen && !showResizePopover && !showResetConfirm) return;
    const handlePointerDown = (event: PointerEvent) => {
      const target = event.target as Node;
      if (!exportMenuRef.current?.contains(target)) setIsExportMenuOpen(false);
      if (!moreMenuRef.current?.contains(target)) setIsMoreMenuOpen(false);
      if (!resizeMenuRef.current?.contains(target)) setShowResizePopover(false);
      if (!resetConfirmRef.current?.contains(target)) setShowResetConfirm(false);
    };
    const handleMenuKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        setIsExportMenuOpen(false);
        setIsMoreMenuOpen(false);
        setShowResizePopover(false);
        setShowResetConfirm(false);
      }
    };
    document.addEventListener('pointerdown', handlePointerDown);
    window.addEventListener('keydown', handleMenuKeyDown);
    return () => {
      document.removeEventListener('pointerdown', handlePointerDown);
      window.removeEventListener('keydown', handleMenuKeyDown);
    };
  }, [isExportMenuOpen, isMoreMenuOpen, showResizePopover, showResetConfirm]);

  useKeyboardShortcuts(Boolean(editRouteKey));
  useMemoryBudget();

  useEffect(() => {
    const onShowShortcuts = () => setShowShortcuts(true);
    window.addEventListener('poster-studio:show-shortcuts', onShowShortcuts);
    return () => window.removeEventListener('poster-studio:show-shortcuts', onShowShortcuts);
  }, []);

  // Dirty tracking & autosave
  useEffect(() => {
    if (editRouteKey && editLoadState !== 'ready') return;
    const signature = JSON.stringify({ layers, variables: safeVariables });
    if (restoredDesignSignatureRef.current === signature) return;
    restoredDesignSignatureRef.current = null;
    if (layers.length > 0) {
      useTemplateStore.getState().markUnsaved();
    }
  }, [layers, safeVariables, editRouteKey, editLoadState]);

  useEffect(() => {
    if (editRouteKey || !hasUnsavedChanges) return;
    const timer = setTimeout(() => {
      saveDraft();
    }, 1500);
    return () => clearTimeout(timer);
  }, [hasUnsavedChanges, saveDraft, editRouteKey]);

  useEffect(() => {
    const handleBeforeUnload = (e: BeforeUnloadEvent) => {
      if (useTemplateStore.getState().hasUnsavedChanges) {
        e.preventDefault();
        e.returnValue = 'You have unsaved changes.';
      }
    };
    window.addEventListener('beforeunload', handleBeforeUnload);
    return () => window.removeEventListener('beforeunload', handleBeforeUnload);
  }, []);

  useEffect(() => {
    const onOnline = () => setIsOnline(true);
    const onOffline = () => setIsOnline(false);
    window.addEventListener('online', onOnline);
    window.addEventListener('offline', onOffline);
    return () => {
      window.removeEventListener('online', onOnline);
      window.removeEventListener('offline', onOffline);
    };
  }, [setIsOnline]);

  const canvasW = activeTemplate?.width || 1080;
  const canvasH = activeTemplate?.height || 1440;
  const activeDimPreset = findMatchingDimensionPreset(canvasW, canvasH, activeTemplate?.aspect_ratio);
  const activeDimLabel = activeDimPreset
    ? `${activeDimPreset.shortLabel} · ${canvasW}×${canvasH}`
    : `${canvasW}×${canvasH}`;

  const saveStatus = !isOnline
    ? 'Offline'
    : hasUnsavedChanges
    ? 'Unsaved'
    : lastSavedAt
    ? `Saved ${formatRelativeTime(lastSavedAt)}`
    : 'Saved';

  // Quick layer actions
  const handleDuplicateLayer = () => {
    if (!selectedLayer) return;
    const { layers: ls, duplicateLayer } = useLayerStore.getState();
    useHistoryStore.getState().push(ls);
    duplicateLayer(selectedLayer.id);
    useTemplateStore.getState().markUnsaved();
  };

  const handleDeleteLayer = () => {
    if (!selectedLayer) return;
    const { layers: ls, removeLayer } = useLayerStore.getState();
    useHistoryStore.getState().push(ls);
    removeLayer(selectedLayer.id);
    useTemplateStore.getState().markUnsaved();
  };

  const handleResultModeSwitch = () => {
    useTemplateStore.getState().cycleResultNumberMode();
    const newMode = useTemplateStore.getState().resultNumberMode;
    const preset = RESULT_NUMBER_PRESETS[newMode];
    const { layers: ls, updateLayer } = useLayerStore.getState();
    const resultLayer = ls.find((l) => l.dynamicBinding === 'result_no' || l.text?.includes('{result_no}'));
    if (resultLayer) {
      useHistoryStore.getState().push(ls);
      updateLayer(resultLayer.id, {
        fontFamily: preset.fontFamily,
        fontWeight: preset.fontWeight,
        fontSize: preset.fontSize,
      });
      useTemplateStore.getState().markUnsaved();
    }
  };

  const insertEventNameLayers = () => {
    const { addLayer, layers: ls } = useLayerStore.getState();
    useHistoryStore.getState().push(ls);
    const maxZ = ls.length > 0 ? Math.max(...ls.map((l) => l.zIndex)) + 1 : 10;
    const cx = canvasW / 2;
    const cy = canvasH / 2;
    const primaryId = `evt_primary_${Date.now()}`;
    const secondaryId = `evt_secondary_${Date.now() + 1}`;
    addLayer({
      id: primaryId,
      type: 'text',
      version: '1.0',
      name: 'Event Name Primary',
      text: '{event_name_primary}',
      x: cx - 440,
      y: cy - 100,
      width: 880,
      height: 90,
      rotation: 0,
      scaleX: 1,
      scaleY: 1,
      opacity: 1,
      fontSize: 52,
      fontFamily: 'Outfit',
      fontWeight: 900,
      fill: '#0F172A',
      align: 'center',
      lineHeight: 1.1,
      letterSpacing: 1,
      overflowMode: 'auto-shrink',
      maxLines: 2,
      zIndex: maxZ,
      isVisible: true,
      isLocked: false,
      lockProfile: 'editable',
      dynamicBinding: 'event_name_primary',
    });
    addLayer({
      id: secondaryId,
      type: 'text',
      version: '1.0',
      name: 'Event Name Secondary',
      text: '{event_name_secondary}',
      x: cx - 440,
      y: cy + 4,
      width: 880,
      height: 64,
      rotation: 0,
      scaleX: 1,
      scaleY: 1,
      opacity: 1,
      fontSize: 32,
      fontFamily: 'Outfit',
      fontWeight: 400,
      fill: '#334155',
      align: 'center',
      lineHeight: 1.2,
      letterSpacing: 0,
      overflowMode: 'auto-shrink',
      maxLines: 1,
      zIndex: maxZ + 1,
      isVisible: true,
      isLocked: false,
      lockProfile: 'editable',
      dynamicBinding: 'event_name_secondary',
    });
    useLayerStore.getState().setSelectedIds([primaryId]);
    useTemplateStore.getState().markUnsaved();
    useTemplateStore.getState().updateStableLayout();
  };

  // Global Reset to Template Default (undoable via historyStore)
  const handleConfirmResetToDefault = async () => {
    setShowResetConfirm(false);
    setStudioNotice(null);
    await useTemplateStore.getState().resetToTemplateDefault();
    setStudioNotice({ type: 'ok', text: 'Poster reset to template default. You can Undo if needed.' });
  };

  // Save current template or result override
  const handleSave = async () => {
    if (currentResultId && !editRouteKey) {
      setIsSaving(true);
      await saveResultOverride();
      setStudioNotice({ type: 'ok', text: 'Saved result poster edits.' });
      setIsSaving(false);
      return;
    }

    const isBuiltInOrLocal =
      !activeTemplate?.isPublishable
      || !activeTemplate?.id
      || activeTemplate.id === STARTER_MINIMAL_TEMPLATE_ID;

    if (isBuiltInOrLocal) {
      setSaveAsTemplateName(
        activeTemplate?.name && activeTemplate.name !== 'Starter Minimal' && activeTemplate.name !== 'Starter Template'
          ? activeTemplate.name
          : 'Festival Result Poster',
      );
      setShowSaveAsModal(true);
      return;
    }

    setIsSaving(true);
    setStudioNotice(null);
    await saveDraft();

    const currentLayers = useLayerStore.getState().layers;
    const currentBg = activeTemplate?.background_url || '';

    const updatePayload: Record<string, any> = {
      layers: currentLayers,
      background_url: currentBg,
      background_transform: activeTemplate.background_transform || null,
      width: activeTemplate.width,
      height: activeTemplate.height,
      aspect_ratio: activeTemplate.aspect_ratio,
    };
    let { error: updateError } = await apiClient
      .from('poster_templates')
      .update(updatePayload)
      .eq('id', activeTemplate.id);
    if (updateError && (updateError.code === '42703' || updateError.message?.includes('background_transform'))) {
      delete updatePayload.background_transform;
      ({ error: updateError } = await apiClient
        .from('poster_templates')
        .update(updatePayload)
        .eq('id', activeTemplate.id));
    }
    if (updateError) {
      setStudioNotice({ type: 'err', text: `Failed to save template: ${updateError.message}` });
      setIsSaving(false);
      return;
    }
    queryClient.invalidateQueries({ queryKey: ['poster-templates', festivalId] });
    useTemplateStore.getState().markSaved();
    setStudioNotice({ type: 'ok', text: `Saved "${activeTemplate.name}".` });
    setIsSaving(false);
  };

  // Start clean high-res single PNG, PDF, or Share export via OffscreenRenderer
  const startSingleFileExport = useCallback((format: 'png' | 'pdf' | 'share') => {
    setIsExportMenuOpen(false);
    if (!activeTemplate) {
      setStudioNotice({ type: 'err', text: 'Load or create a template before exporting.' });
      return;
    }
    if (singleExportJob || isGenerating) return;
    setStudioNotice(null);
    const rawName = String(
      (safeVariables as any)?.item_name
      || (safeVariables as any)?.event_name
      || activeTemplate.name
      || 'festival-poster',
    );
    const jobId = `export-${format}-${Date.now()}`;
    processedSingleExportIdRef.current = null;
    setSingleExportJob({
      id: jobId,
      format,
      layers: structuredClone(useLayerStore.getState().layers),
      variables: { ...safeVariables },
      width: canvasW,
      height: canvasH,
      backgroundUrl: activeTemplate.background_url || '',
      backgroundTransform: activeTemplate.background_transform || { scale: 1, x: 0, y: 0 },
      baseName: `${rawName}-${canvasW}x${canvasH}`,
    });
  }, [activeTemplate, canvasH, canvasW, isGenerating, safeVariables, singleExportJob]);

  const handleSingleExportCapture = useCallback(
    async (captureFunc: (ratio?: number, format?: 'image/jpeg' | 'image/png') => Promise<Blob>) => {
      if (!singleExportJob) return;
      if (processedSingleExportIdRef.current === singleExportJob.id) return;
      processedSingleExportIdRef.current = singleExportJob.id;

      try {
        const ratio = isMobileTouchBrowser() ? 1.5 : 2;
        const pngBlob = await captureFunc(ratio, 'image/png');
        const ext = singleExportJob.format === 'pdf' ? 'pdf' : 'png';
        const filename = sanitizeExportFilename(singleExportJob.baseName, ext);

        if (singleExportJob.format === 'share') {
          if (typeof navigator !== 'undefined' && typeof navigator.share === 'function' && typeof File !== 'undefined') {
            const shareFile = new File([pngBlob], filename, { type: 'image/png' });
            const canShareFiles =
              typeof navigator.canShare !== 'function' || navigator.canShare({ files: [shareFile] });
            if (canShareFiles) {
              try {
                await navigator.share({ files: [shareFile], title: filename });
                setStudioNotice({ type: 'ok', text: `Shared "${filename}".` });
                return;
              } catch (err) {
                if (err instanceof Error && err.name === 'AbortError') return;
              }
            }
          }
          const objectUrl = URL.createObjectURL(pngBlob);
          setExportPreview({
            method: 'preview',
            filename,
            mimeType: 'image/png',
            blob: pngBlob,
            objectUrl,
          });
          setStudioNotice({ type: 'ok', text: `Poster ready: use WhatsApp, Share, or Download below.` });
          return;
        }

        let exportBlob = pngBlob;
        if (singleExportJob.format === 'pdf') {
          const dataUrl = await blobToDataUrl(pngBlob);
          exportBlob = await buildPdfBlobFromPages([
            { dataUrl, width: singleExportJob.width, height: singleExportJob.height },
          ]);
        }

        const delivery = await deliverExportBlob(exportBlob, filename, { preferShareOnMobile: true });
        if (delivery.method === 'preview') {
          setExportPreview(delivery);
          setStudioNotice({ type: 'ok', text: `Poster ready: tap Download or Share to save "${delivery.filename}".` });
        } else {
          setStudioNotice({
            type: 'ok',
            text: delivery.method === 'share'
              ? `Shared "${delivery.filename}".`
              : `Downloaded "${delivery.filename}".`,
          });
        }
      } catch (error) {
        setStudioNotice({
          type: 'err',
          text: error instanceof Error ? `Export failed: ${error.message}` : 'Could not export poster. Please try again.',
        });
      } finally {
        setSingleExportJob(null);
      }
    },
    [singleExportJob],
  );

  const handleSingleExportError = useCallback((error: Error) => {
    setSingleExportJob(null);
    setStudioNotice({ type: 'err', text: `Poster export failed: ${error.message}` });
  }, []);

  // Existing Media Center Generate & Publish pipeline (all alert() replaced with studioNotice)
  const beginSingleGeneration = useCallback(() => {
    setIsExportMenuOpen(false);
    try {
      const current = useTemplateStore.getState();
      const template = current.activeTemplate;
      const auth = useAuthStore.getState();
      const userId = auth.user?.id;
      if (!template || !current.currentItemId || !current.currentResultId) {
        throw new Error('Select a result in the Results tab before publishing to Media Center.');
      }
      if (!userId || (auth.tenant_id !== tenantId && auth.is_superadmin !== true)) {
        throw new Error('Sign in to the selected tenant before generating a poster.');
      }
      if (!template.id || template.isLocal || !/^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(template.id)) {
        setSaveAsTemplateName(
          template?.name && template.name !== 'Starter Minimal' && template.name !== 'Starter Template'
            ? template.name
            : 'Festival Result Poster',
        );
        setShowSaveAsModal(true);
        setStudioNotice({ type: 'err', text: 'Save this template once first, then click Generate & Publish.' });
        return;
      }
      const scope = { userId, tenantId, festivalId };
      const operationId = createPosterOperationId();
      const snapshot = createPosterDesignSnapshot({
        scope,
        template,
        itemId: current.currentItemId,
        resultId: current.currentResultId,
        layers: useLayerStore.getState().layers,
        variables: current.variables,
        typographyMode: current.typographyMode,
        sourceResultFingerprint: current.sourceResultFingerprint,
        customFontReferences: posterCustomFontReferences,
      });
      processedGenerationIdsRef.current.delete(operationId);
      setGenerationContext({ operationId, scope, snapshot, backgroundUrl: template.background_url });
      setIsGenerating(true);
    } catch (error) {
      setStudioNotice({ type: 'err', text: error instanceof Error ? error.message : 'Poster generation could not start.' });
    }
  }, [festivalId, tenantId, posterCustomFontReferences]);

  const handleCapture = useCallback(async (captureFunc: (ratio?: number) => Promise<Blob>) => {
    const context = generationContext;
    if (!context || processedGenerationIdsRef.current.has(context.operationId)) return;
    processedGenerationIdsRef.current.add(context.operationId);
    let blob: Blob | null = null;
    let savedLocally = false;
    try {
      blob = await captureFunc();
      const dimensions = await measurePosterBlob(blob);
      const record = createPendingPosterDelivery({
        operationId: context.operationId,
        scope: context.scope,
        snapshot: context.snapshot,
        blob,
        ...dimensions,
      });
      await savePendingPosterDelivery(record);
      savedLocally = true;

      if (!deliveryOwnerIdRef.current) deliveryOwnerIdRef.current = createPosterOperationId();
      const outcome = await runPosterDelivery(
        context.operationId,
        context.scope,
        deliveryOwnerIdRef.current,
        {
          isScopeActive: (scope) => {
            const auth = useAuthStore.getState();
            return auth.user?.id === scope.userId
              && (auth.tenant_id === scope.tenantId || auth.is_superadmin === true)
              && festivalId === scope.festivalId
              && tenantId === scope.tenantId;
          },
        },
      );

      const auth = useAuthStore.getState();
      const stillInScope = auth.user?.id === context.scope.userId
        && (auth.tenant_id === context.scope.tenantId || auth.is_superadmin === true)
        && festivalId === context.scope.festivalId
        && tenantId === context.scope.tenantId;
      if (stillInScope && outcome.status === 'synced') {
        queryClient.invalidateQueries({ queryKey: ['generated-assets', festivalId] });
        bumpAssetsRefreshTick();
        useTemplateStore.getState().updateStableLayout();
        setStudioNotice({
          type: 'ok',
          text: outcome.result.visibilityStatus === 'published'
            ? 'Poster saved and published to Media Center.'
            : 'Poster saved and uploaded as a Media Center draft.',
        });
      } else if (stillInScope && outcome.status === 'failed') {
        setStudioNotice({
          type: 'err',
          text: `Poster saved on this device. Upload is pending and can be retried from Media Center. ${outcome.error}`,
        });
      } else if (stillInScope && outcome.status === 'busy') {
        setStudioNotice({ type: 'ok', text: 'Poster is saved on this device and another Studio tab is already uploading it.' });
      } else if (stillInScope && outcome.status === 'missing') {
        setStudioNotice({ type: 'err', text: 'Poster image is ready, but its local recovery record could not be found. Generate it again before retrying.' });
      }
    } catch (error) {
      console.error(error);
      if (!savedLocally && blob) {
        setDownloadRecovery({
          blob,
          filename: `poster-${context.snapshot.itemId || context.snapshot.resultId}.jpg`,
        });
        setStudioNotice({ type: 'err', text: 'Local recovery could not be saved. Download the generated poster below before leaving.' });
      } else if (!savedLocally) {
        setStudioNotice({ type: 'err', text: `Poster could not be saved: ${error instanceof Error ? error.message : 'Unknown error'}` });
      } else {
        const auth = useAuthStore.getState();
        if (auth.user?.id === context.scope.userId
          && (auth.tenant_id === context.scope.tenantId || auth.is_superadmin === true)) {
          setStudioNotice({
            type: 'err',
            text: `Poster is saved on this device. Upload can be retried from Media Center. ${error instanceof Error ? error.message : ''}`,
          });
        }
      }
    } finally {
      setIsGenerating(false);
      setGenerationContext(null);
    }
  }, [generationContext, festivalId, tenantId, queryClient, bumpAssetsRefreshTick]);

  const handleRenderError = useCallback((error: Error) => {
    console.error('[PosterStudio] Poster renderer failed before upload.', error);
    setIsGenerating(false);
    setGenerationContext(null);
    setStudioNotice({ type: 'err', text: `Poster could not be rendered, so no upload was started. ${error.message}` });
  }, []);

  const refreshOfficialResultData = useCallback(async () => {
    if (!editSourceSnapshot || !isOnline) return;
    setIsRefreshingSource(true);
    try {
      const auth = useAuthStore.getState();
      const activeScope = {
        userId: auth.user?.id ?? '',
        tenantId,
        festivalId,
      };
      if (!canAccessPosterSnapshot(
        editSourceSnapshot,
        activeScope,
        generationId ? 'tenant_shared' : 'owner_only',
      ) || (auth.tenant_id !== editSourceSnapshot.tenantId && auth.is_superadmin !== true)) {
        throw new Error('The active account or festival changed. Reopen this poster from Media Center.');
      }

      const resultData = await resultVisibilityService.listPosterStudioPublicResults(tenantId, festivalId);
      const officialRows = resultData.rows.filter((row) => row.published === true && (
        editSourceSnapshot.itemId
          ? row.item_id === editSourceSnapshot.itemId
          : row.result_id === editSourceSnapshot.resultId
      ));
      if (officialRows.length === 0) throw new Error('No current official result rows are available for this poster.');

      const current = useTemplateStore.getState();
      const itemKey = editSourceSnapshot.itemId || `result:${editSourceSnapshot.resultId}`;
      const publicOrder = resultData.publicOrderByGroupKey.get(itemKey);
      const nextFingerprint = fingerprintOfficialResults(officialRows, publicOrder);
      current.setVariables({
        ...current.variables,
        ...buildRankVariables(officialRows),
        result_no: resolvePublicOrder(publicOrder).value,
      });
      current.setSourceResultFingerprint(nextFingerprint);
      current.markUnsaved();
      setEditSourceStatus('current');
      setStudioNotice({ type: 'ok', text: 'Refreshed official result data.' });
    } catch (error) {
      setStudioNotice({ type: 'err', text: error instanceof Error ? error.message : 'Official result data could not be refreshed.' });
      setEditSourceStatus('unavailable');
    } finally {
      setIsRefreshingSource(false);
    }
  }, [editSourceSnapshot, isOnline, festivalId, tenantId, generationId]);

  const handleShareExportPreview = async () => {
    if (!exportPreview) return;
    if (typeof navigator !== 'undefined' && typeof navigator.share === 'function' && typeof File !== 'undefined') {
      try {
        const file = new File([exportPreview.blob], exportPreview.filename, { type: exportPreview.mimeType });
        await navigator.share({ files: [file], title: exportPreview.filename });
        return;
      } catch {
        // User canceled share sheet
      }
    }
  };

  if (editRouteKey && editLoadState !== 'ready') {
    return (
      <div style={{ ...styles.root, display: 'grid', placeItems: 'center', padding: 24 }}>
        <div style={{ maxWidth: 460, width: '100%', background: '#FFFFFF', borderRadius: 14, padding: 24, border: '1px solid #E2E8F0', boxShadow: '0 12px 32px rgba(15, 23, 42, 0.12)' }}>
          <h2 style={{ margin: '0 0 10px', fontSize: 18, color: '#0F172A' }}>
            {editLoadState === 'error' ? 'Poster design could not be opened' : 'Restoring poster design'}
          </h2>
          <p style={{ margin: '0 0 18px', fontSize: 14, lineHeight: 1.5, color: '#475569' }}>
            {editLoadState === 'error' ? editLoadError : 'Checking the saved design and reconnecting its source assets…'}
          </p>
          <button type="button" onClick={() => router.back()} style={styles.modalBtn}>
            Back to Media Center
          </button>
        </div>
      </div>
    );
  }

  return (
    <ErrorBoundary>
      <div className="poster-studio" style={{ ...posterStudioThemeStyle, ...styles.root }}>
        {/* ---- TOP MINI-CANVA HEADER ---- */}
        <header style={isDesktop ? styles.topbarDesktop : styles.topbarMobile}>
          <div style={styles.topbarLeft}>
            <button
              type="button"
              onClick={() => router.back()}
              style={styles.iconTextBtn}
              aria-label="Go back"
              title="Back"
            >
              <ArrowLeft size={17} />
              {isDesktop && <span>Back</span>}
            </button>

            {isDesktop && <span style={styles.divider} />}

            {isDesktop && (
              <div style={styles.brandGroup}>
                <span style={styles.studioTitle}>Poster Studio</span>
                {activeTemplate && (
                  <span style={styles.templateNameChip} title={activeTemplate.name}>
                    {activeTemplate.name}
                  </span>
                )}
              </div>
            )}

            {/* Canvas Dimension Switcher */}
            {activeTemplate && (
              <div ref={resizeMenuRef} style={{ position: 'relative' }}>
                <button
                  type="button"
                  onClick={() => setShowResizePopover((prev) => !prev)}
                  data-testid="poster-resize-button"
                  style={styles.sizeBtn}
                  title="Resize poster dimensions"
                >
                  <Maximize2 size={14} />
                  <span>{isDesktop ? activeDimLabel : `${canvasW}×${canvasH}`}</span>
                </button>
                {showResizePopover && (
                  <div style={{ ...styles.popoverPanel, left: 0, width: isDesktop ? 340 : 'min(320px, calc(100vw - 24px))' }}>
                    <CanvasSizeBlock onResized={() => setShowResizePopover(false)} />
                  </div>
                )}
              </div>
            )}

            {isDesktop && currentResultId && (
              <button
                type="button"
                onClick={() => {
                  useTemplateStore.getState().setCurrentResultId(null);
                  setCurrentItemId(null);
                  setCurrentResultPublicVisible(false);
                  const tpl = useTemplateStore.getState().activeTemplate;
                  if (tpl) useLayerStore.getState().setLayers(tpl.layers);
                }}
                style={styles.ghostActionBtn}
              >
                Base Template
              </button>
            )}
          </div>

          <div style={isDesktop ? styles.topbarRight : styles.topbarRightMobile}>
            {/* Admin User Tour Replay Trigger */}
            <button
              type="button"
              data-tour="tour-replay"
              onClick={() => setIsTourOpen(true)}
              aria-label="Take Poster Studio Tour"
              title="Take Poster Studio Tour"
              style={isDesktop ? styles.ghostActionBtn : styles.iconOnlyBtnCompact}
            >
              <HelpCircle size={isDesktop ? 15 : 17} />
              {isDesktop && <span>Take Tour</span>}
            </button>

            {/* Global Undo / Redo */}
            <button
              type="button"
              onClick={() => {
                const prev = historyUndo(layers);
                if (prev) useLayerStore.getState().setLayers(prev);
              }}
              disabled={!canUndo}
              aria-label="Undo"
              title="Undo (Ctrl+Z)"
              style={{ ...(isDesktop ? styles.iconOnlyBtn : styles.iconOnlyBtnCompact), opacity: canUndo ? 1 : 0.38 }}
            >
              <Undo size={17} />
            </button>
            <button
              type="button"
              onClick={() => {
                const next = historyRedo(layers);
                if (next) useLayerStore.getState().setLayers(next);
              }}
              disabled={!canRedo}
              aria-label="Redo"
              title="Redo (Ctrl+Y)"
              style={{ ...(isDesktop ? styles.iconOnlyBtn : styles.iconOnlyBtnCompact), opacity: canRedo ? 1 : 0.38 }}
            >
              <Redo size={17} />
            </button>

            {/* Reset to Template Default (Desktop inline popover) */}
            {isDesktop && (
              <div ref={resetConfirmRef} style={{ position: 'relative' }}>
                <button
                  type="button"
                  onClick={() => setShowResetConfirm((prev) => !prev)}
                  style={styles.ghostActionBtn}
                  title="Reset poster to template default"
                >
                  <RotateCcw size={15} />
                  <span>Reset</span>
                </button>
                {showResetConfirm && (
                  <div style={{ ...styles.popoverPanel, right: 0, width: 260, padding: 14 }}>
                    <div style={{ fontSize: 13, fontWeight: 700, color: '#0F172A', marginBottom: 4 }}>
                      Reset to template default?
                    </div>
                    <p style={{ margin: '0 0 12px', fontSize: 12, color: '#475569', lineHeight: 1.45 }}>
                      Restores all layers and the default background. You can still Undo right after.
                    </p>
                    <div style={{ display: 'flex', justifyContent: 'flex-end', gap: 8 }}>
                      <button
                        type="button"
                        onClick={() => setShowResetConfirm(false)}
                        style={styles.smallGhostBtn}
                      >
                        Cancel
                      </button>
                      <button
                        type="button"
                        onClick={() => void handleConfirmResetToDefault()}
                        style={styles.dangerConfirmBtn}
                      >
                        Reset
                      </button>
                    </div>
                  </div>
                )}
              </div>
            )}

            {/* Multi-Frame Batch Toggle (Desktop) */}
            {isDesktop && activeTemplate && (
              <button
                type="button"
                data-tour="batch-toggle"
                onClick={() => {
                  if (!isMultiFrameMode && batchItems.length === 0) {
                    setActiveDockPanel('results');
                    setIsSidebarOpen(true);
                  }
                  setIsMultiFrameMode(!isMultiFrameMode);
                }}
                style={{
                  ...styles.ghostActionBtn,
                  ...(isMultiFrameMode ? styles.ghostActionBtnActive : {}),
                }}
                title="Switch between single poster and batch multi-frame mode"
              >
                <LayoutGrid size={15} />
                <span>Batch ({batchItems.length}/6)</span>
              </button>
            )}

            {/* Save Button */}
            {!editRouteKey && (
              <button
                type="button"
                data-tour="save-template"
                onClick={() => void handleSave()}
                disabled={isSaving}
                style={isDesktop ? styles.saveBtn : styles.saveBtnCompact}
                title="Save template changes"
              >
                <Save size={15} />
                {isDesktop && <span>{isSaving ? 'Saving…' : currentResultId ? 'Save Edit' : 'Save'}</span>}
              </button>
            )}

            {/* Export Menu (PNG, PDF, Share, Publish) */}
            <div ref={exportMenuRef} style={{ position: 'relative' }}>
              <button
                type="button"
                data-tour="export-menu"
                aria-haspopup="menu"
                aria-expanded={isExportMenuOpen}
                onClick={() => {
                  setIsMoreMenuOpen(false);
                  setIsExportMenuOpen((prev) => !prev);
                }}
                disabled={Boolean(singleExportJob) || isGenerating}
                style={isDesktop ? styles.exportPrimaryBtn : styles.exportPrimaryBtnCompact}
              >
                <Download size={15} />
                <span>
                  {singleExportJob
                    ? 'Exporting…'
                    : isGenerating
                    ? 'Publishing…'
                    : 'Export'}
                </span>
                {isDesktop && <ChevronDown size={14} />}
              </button>

              {isExportMenuOpen && (
                <div role="menu" aria-label="Export options" style={{ ...styles.dropdownMenu, minWidth: 230 }}>
                  <button
                    type="button"
                    role="menuitem"
                    onClick={() => startSingleFileExport('png')}
                    style={styles.dropdownItem}
                  >
                    <Download size={15} color="#4F46E5" />
                    <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'flex-start' }}>
                      <span style={styles.dropdownItemTitle}>Download PNG</span>
                      <span style={styles.dropdownItemSub}>High-res image ({canvasW}×{canvasH})</span>
                    </div>
                  </button>
                  <button
                    type="button"
                    role="menuitem"
                    onClick={() => startSingleFileExport('pdf')}
                    style={styles.dropdownItem}
                  >
                    <FileText size={15} color="#0F766E" />
                    <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'flex-start' }}>
                      <span style={styles.dropdownItemTitle}>Download PDF</span>
                      <span style={styles.dropdownItemSub}>Print-ready single page PDF</span>
                    </div>
                  </button>
                  <button
                    type="button"
                    role="menuitem"
                    onClick={() => startSingleFileExport('share')}
                    style={styles.dropdownItem}
                  >
                    <Share2 size={15} color="#16A34A" />
                    <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'flex-start' }}>
                      <span style={styles.dropdownItemTitle}>Share Poster</span>
                      <span style={styles.dropdownItemSub}>WhatsApp or native share sheet</span>
                    </div>
                  </button>

                  {currentResultId && (
                    <>
                      <div style={styles.dropdownDivider} />
                      <button
                        type="button"
                        role="menuitem"
                        onClick={beginSingleGeneration}
                        style={styles.dropdownItem}
                      >
                        <Zap size={15} color="#D97706" />
                        <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'flex-start' }}>
                          <span style={styles.dropdownItemTitle}>Generate & Publish</span>
                          <span style={styles.dropdownItemSub}>Upload to Media Center</span>
                        </div>
                      </button>
                    </>
                  )}

                  {!currentResultId && !editRouteKey && (
                    <>
                      <div style={styles.dropdownDivider} />
                      <button
                        type="button"
                        role="menuitem"
                        onClick={() => {
                          setIsExportMenuOpen(false);
                          setShowPublish(true);
                        }}
                        style={styles.dropdownItem}
                      >
                        <Send size={15} color="#475569" />
                        <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'flex-start' }}>
                          <span style={styles.dropdownItemTitle}>Publish Template</span>
                          <span style={styles.dropdownItemSub}>Mark template ready for festival</span>
                        </div>
                      </button>
                    </>
                  )}
                </div>
              )}
            </div>

            {/* More Menu (View aids, Batch/Reset on mobile, Shortcuts) */}
            <div ref={moreMenuRef} style={{ position: 'relative' }}>
              <button
                type="button"
                data-tour="more-menu"
                aria-haspopup="menu"
                aria-expanded={isMoreMenuOpen}
                aria-label="More options"
                onClick={() => {
                  setIsExportMenuOpen(false);
                  setIsMoreMenuOpen((prev) => !prev);
                }}
                style={isDesktop ? styles.iconOnlyBtn : styles.iconOnlyBtnCompact}
                title="More options"
              >
                <MoreHorizontal size={18} />
              </button>

              {isMoreMenuOpen && (
                <div role="menu" aria-label="More editor options" style={{ ...styles.dropdownMenu, minWidth: 210 }}>
                  {!isDesktop && activeTemplate && (
                    <>
                      <button
                        type="button"
                        role="menuitem"
                        onClick={() => {
                          setIsMoreMenuOpen(false);
                          setIsMultiFrameMode(!isMultiFrameMode);
                        }}
                        style={styles.dropdownSimpleItem}
                      >
                        <LayoutGrid size={15} /> {isMultiFrameMode ? 'Back to Single Canvas' : `Batch Mode (${batchItems.length}/6)`}
                      </button>
                      <button
                        type="button"
                        role="menuitem"
                        onClick={() => {
                          setIsMoreMenuOpen(false);
                          void handleConfirmResetToDefault();
                        }}
                        style={{ ...styles.dropdownSimpleItem, color: '#DC2626' }}
                      >
                        <RotateCcw size={15} /> Reset to Template Default
                      </button>
                      <div style={styles.dropdownDivider} />
                    </>
                  )}

                  <div style={styles.dropdownSectionLabel}>Canvas View</div>
                  <button
                    type="button"
                    role="menuitemcheckbox"
                    aria-checked={gridVisible}
                    onClick={() => setGridVisible(!gridVisible)}
                    style={{ ...styles.dropdownSimpleItem, color: gridVisible ? '#4F46E5' : '#334155' }}
                  >
                    <Grid size={14} /> {gridVisible ? 'Hide Grid' : 'Show Grid'}
                  </button>
                  <button
                    type="button"
                    role="menuitemcheckbox"
                    aria-checked={gridSnap}
                    onClick={() => setGridSnap(!gridSnap)}
                    style={{ ...styles.dropdownSimpleItem, color: gridSnap ? '#4F46E5' : '#334155' }}
                  >
                    <Magnet size={14} /> {gridSnap ? 'Snap Enabled' : 'Enable Snap'}
                  </button>
                  <button
                    type="button"
                    role="menuitemcheckbox"
                    aria-checked={safeZoneVisible}
                    onClick={() => setSafeZoneVisible(!safeZoneVisible)}
                    style={{ ...styles.dropdownSimpleItem, color: safeZoneVisible ? '#4F46E5' : '#334155' }}
                  >
                    <Square size={14} /> {safeZoneVisible ? 'Hide Safe Zones' : 'Show Safe Zones'}
                  </button>
                  <button
                    type="button"
                    role="menuitemcheckbox"
                    aria-checked={rulerVisible}
                    onClick={() => setRulerVisible(!rulerVisible)}
                    style={{ ...styles.dropdownSimpleItem, color: rulerVisible ? '#4F46E5' : '#334155' }}
                  >
                    <Ruler size={14} /> {rulerVisible ? 'Hide Rulers' : 'Show Rulers'}
                  </button>

                  <div style={styles.dropdownDivider} />
                  <div style={styles.dropdownSectionLabel}>Result Layout</div>
                  <button
                    type="button"
                    role="menuitem"
                    onClick={() => {
                      toggleTypographyMode();
                      setIsMoreMenuOpen(false);
                    }}
                    style={styles.dropdownSimpleItem}
                  >
                    <Type size={14} /> {typographyMode === 'A' ? 'Text: BIG / small' : 'Text: small / BIG'}
                  </button>
                  <button
                    type="button"
                    role="menuitem"
                    onClick={() => {
                      handleResultModeSwitch();
                      setIsMoreMenuOpen(false);
                    }}
                    style={styles.dropdownSimpleItem}
                  >
                    <Maximize2 size={14} /> Result No. Size: {resultNumberMode}
                  </button>
                  <button
                    type="button"
                    role="menuitem"
                    onClick={() => {
                      insertEventNameLayers();
                      setIsMoreMenuOpen(false);
                    }}
                    style={styles.dropdownSimpleItem}
                  >
                    <Sparkles size={14} /> Insert Event Heading
                  </button>

                  {isDesktop && (
                    <>
                      <div style={styles.dropdownDivider} />
                      <button
                        type="button"
                        role="menuitem"
                        onClick={() => {
                          setIsMoreMenuOpen(false);
                          setShowShortcuts(true);
                        }}
                        style={styles.dropdownSimpleItem}
                      >
                        Keyboard Shortcuts
                      </button>
                    </>
                  )}
                </div>
              )}
            </div>

            {isDesktop && <span style={styles.saveStatus}>{saveStatus}</span>}
          </div>
        </header>

        {/* ---- NON-BLOCKING STATUS BANNERS ---- */}
        {!isOnline && (
          <div role="status" style={styles.warningBanner}>
            Offline — edits stay saved locally until your connection returns.
          </div>
        )}

        {draftRecoveryAvailable && !editRouteKey && (
          <div style={styles.infoBanner}>
            <span>Unsaved draft found from your last session.</span>
            <div style={{ display: 'flex', gap: 8 }}>
              <button type="button" onClick={() => restoreDraft()} style={styles.bannerPrimaryBtn}>
                Restore Draft
              </button>
              <button type="button" onClick={() => clearDraft()} style={styles.bannerGhostBtn}>
                Discard
              </button>
            </div>
          </div>
        )}

        {editMissingSourceKeys.length > 0 && (
          <div role="status" style={styles.warningBanner}>
            {editMissingSourceKeys.length} source asset{editMissingSourceKeys.length === 1 ? '' : 's'} could not be reconnected. Reselect affected layers before exporting.
          </div>
        )}

        {legacyRecreatedFromTemplate && (
          <div role="status" style={styles.infoBanner}>
            Recreated from the saved template and current official result. Exporting creates a new revision.
          </div>
        )}

        {layerGroupIssues.length > 0 && (
          <div role="alert" style={styles.warningBanner}>
            Some saved groups reference missing layers. Rebuild affected elements manually.
          </div>
        )}

        {editRouteKey && !legacyRecreatedFromTemplate && (
          <div role="status" style={styles.infoBanner}>
            Re-editing a saved poster design. Publishing creates a new revision in Media Center.
          </div>
        )}

        {editRouteKey && editSourceSnapshot && editLoadState === 'ready' && editSourceStatus !== 'current' && (
          <div role="status" style={editSourceStatus === 'changed' ? styles.warningBanner : styles.infoBanner}>
            <span>
              {editSourceStatus === 'changed' && 'Official result data changed since this poster was generated.'}
              {editSourceStatus === 'checking' && 'Checking official result data…'}
              {editSourceStatus === 'offline' && 'Offline: saved design open; official results cannot be refreshed.'}
              {editSourceStatus === 'unavailable' && 'Official result status could not be checked.'}
              {editSourceStatus === 'idle' && 'Official result source status unavailable.'}
            </span>
            {editSourceStatus === 'changed' && (
              <button
                type="button"
                onClick={() => void refreshOfficialResultData()}
                disabled={isRefreshingSource || !isOnline}
                style={styles.bannerPrimaryBtn}
              >
                {isRefreshingSource ? 'Refreshing…' : 'Refresh result data'}
              </button>
            )}
          </div>
        )}

        {failedFonts.length > 0 && (
          <div role="status" style={styles.warningBanner}>
            Font unavailable: {failedFonts.join(', ')} — fallback font active.
          </div>
        )}

        {studioNotice && (
          <div
            role="status"
            style={studioNotice.type === 'ok' ? styles.successBanner : styles.errorBanner}
          >
            <span>{studioNotice.text}</span>
            <button
              type="button"
              onClick={() => setStudioNotice(null)}
              style={styles.bannerCloseBtn}
              aria-label="Dismiss notice"
            >
              <X size={15} />
            </button>
          </div>
        )}

        {/* ---- MAIN WORKSPACE ---- */}
        <div style={styles.workspace}>
          {/* DESKTOP: Left Rail + Collapsible Left Sidebar */}
          {isDesktop && (
            <>
              <nav style={styles.leftRail} aria-label="Poster Studio tools">
                <div style={styles.railGroup}>
                  {DESKTOP_PRIMARY_TABS.map(({ panel, label, Icon }) => {
                    const active = isSidebarOpen && activeDockPanel === panel;
                    return (
                      <button
                        key={panel}
                        type="button"
                        data-tour={`tab-${panel}`}
                        onClick={() => handleDesktopTabClick(panel)}
                        aria-pressed={active}
                        style={{ ...styles.railBtn, ...(active ? styles.railBtnActive : {}) }}
                      >
                        <Icon size={19} />
                        <span style={styles.railLabel}>{label}</span>
                      </button>
                    );
                  })}

                  <div style={styles.railDivider} />

                  {DESKTOP_SECONDARY_TABS.map(({ panel, label, Icon }) => {
                    const active = isSidebarOpen && activeDockPanel === panel;
                    return (
                      <button
                        key={panel}
                        type="button"
                        data-tour={`tab-${panel}`}
                        onClick={() => handleDesktopTabClick(panel)}
                        aria-pressed={active}
                        style={{ ...styles.railBtn, ...(active ? styles.railBtnActive : {}) }}
                      >
                        <Icon size={18} />
                        <span style={styles.railLabel}>{label}</span>
                      </button>
                    );
                  })}
                </div>

                <button
                  type="button"
                  onClick={() => setIsSidebarOpen((prev) => !prev)}
                  style={styles.railCollapseBtn}
                  title={isSidebarOpen ? 'Collapse sidebar' : 'Expand sidebar'}
                  aria-label={isSidebarOpen ? 'Collapse sidebar' : 'Expand sidebar'}
                >
                  {isSidebarOpen ? <PanelLeftClose size={18} /> : <PanelLeftOpen size={18} />}
                </button>
              </nav>

              {isSidebarOpen && (
                <ControlDock
                  activePanel={activeDockPanel}
                  onClose={() => setIsSidebarOpen(false)}
                  onSelectPanel={(panel) => {
                    setActiveDockPanel(panel);
                    setIsSidebarOpen(true);
                  }}
                  festivalId={festivalId}
                  tenantId={tenantId}
                  currentTemplateId={currentTemplateId}
                  setCurrentTemplateId={(newId: string) => {
                    setCurrentTemplateId(newId);
                    localStorage.setItem('posterStudio_lastTemplateId', newId);
                    useTemplateStore.getState().setCurrentResultId(null);
                  }}
                  setShowCreateModal={setShowCreateModal}
                />
              )}
            </>
          )}

          {/* CENTER LIVE CANVAS WORKSPACE */}
          <main style={styles.canvasArea}>
            {/* Desktop Floating Contextual Bar for Selected Layer */}
            {isDesktop && activeTemplate && !isMultiFrameMode && selectedLayer && (
              <div style={styles.contextStrip}>
                {selectedLayer.type === 'text' ? (
                  <TextToolbar onOpenProperties={() => openEditorPanel('properties')} />
                ) : (
                  <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                    <span style={styles.contextLayerName}>{selectedLayer.name}</span>
                    <button
                      type="button"
                      onClick={() => openEditorPanel('properties')}
                      style={styles.contextEditBtn}
                    >
                      <SlidersHorizontal size={14} /> Edit Element
                    </button>
                    <button
                      type="button"
                      onClick={handleDuplicateLayer}
                      style={styles.contextIconBtn}
                      title="Duplicate element"
                      aria-label="Duplicate element"
                    >
                      <Copy size={14} />
                    </button>
                    <button
                      type="button"
                      onClick={handleDeleteLayer}
                      style={styles.contextDeleteBtn}
                      title="Delete element"
                      aria-label="Delete element"
                    >
                      <Trash2 size={14} />
                    </button>
                  </div>
                )}
              </div>
            )}

            {!activeTemplate ? (
              <div style={styles.emptyStateCenter}>
                <div style={styles.emptyStateCard}>
                  <h2 style={styles.emptyStateTitle}>No Template Loaded</h2>
                  <p style={styles.emptyStateMsg}>
                    Create a poster template or choose one from the Templates tab to start designing.
                  </p>
                  <button
                    type="button"
                    onClick={() => setShowCreateModal(true)}
                    style={styles.emptyStateCta}
                  >
                    + Create Template
                  </button>
                </div>
              </div>
            ) : isMultiFrameMode ? (
              <MultiFrameGrid
                festivalId={festivalId}
                tenantId={tenantId}
                customFontReferences={posterCustomFontReferences}
              />
            ) : (
              <div
                data-testid="studio-canvas-stage"
                data-tour="canvas-stage"
                style={{
                  ...styles.canvasWrapper,
                  paddingBottom: !isDesktop && mobileSheetOpen ? '44vh' : 0,
                }}
              >
                <StudioCanvas
                  canvasWidth={canvasW}
                  canvasHeight={canvasH}
                  backgroundUrl={activeTemplate?.background_url}
                  onContextMenu={openContextMenu}
                />

                {/* Floating Zoom & Fit Controls */}
                <div
                  style={{
                    ...styles.floatingZoomBar,
                    bottom: !isDesktop ? (mobileSheetOpen ? 'calc(46vh + 12px)' : 14) : 16,
                  }}
                >
                  <button
                    type="button"
                    onClick={() => setZoom(Math.max(0.15, Number((zoomLevel - 0.1).toFixed(2))))}
                    style={styles.zoomBtn}
                    aria-label="Zoom out"
                    title="Zoom Out"
                  >
                    −
                  </button>
                  <span style={styles.zoomLabel}>{Math.round(zoomLevel * 100)}%</span>
                  <button
                    type="button"
                    onClick={() => setZoom(Math.min(3, Number((zoomLevel + 0.1).toFixed(2))))}
                    style={styles.zoomBtn}
                    aria-label="Zoom in"
                    title="Zoom In"
                  >
                    +
                  </button>
                  <span style={styles.zoomDivider} />
                  <button
                    type="button"
                    onClick={fitToViewport}
                    style={styles.fitBtn}
                    title="Fit poster to screen"
                  >
                    Fit
                  </button>
                </div>
              </div>
            )}
          </main>
        </div>

        {/* MOBILE: Bottom Sheet Drawer + Fixed 5-Tab Navigation Bar */}
        {!isDesktop && (
          <>
            <MobileBottomSheet
              selectedLayer={selectedLayer}
              activeTab={mobileSheetTab}
              isOpen={mobileSheetOpen}
              onClose={() => {
                setMobileSheetOpen(false);
                setMobileSheetTab(null);
                if (!mobileSheetTab && selectedLayer) {
                  useLayerStore.getState().clearSelection();
                }
              }}
              onSelectTab={(panel) => {
                setMobileSheetTab(panel);
                setMobileSheetOpen(true);
              }}
              festivalId={festivalId}
              tenantId={tenantId}
              currentTemplateId={currentTemplateId}
              setCurrentTemplateId={(newId: string) => {
                setCurrentTemplateId(newId);
                localStorage.setItem('posterStudio_lastTemplateId', newId);
                useTemplateStore.getState().setCurrentResultId(null);
              }}
              setShowCreateModal={setShowCreateModal}
            />

            <nav style={styles.mobileBottomBar} aria-label="Poster editing tabs">
              {MOBILE_BOTTOM_TABS.map(({ panel, label, Icon }) => {
                const active = mobileSheetOpen && mobileSheetTab === panel;
                return (
                  <button
                    key={panel}
                    type="button"
                    data-tour={`tab-${panel}`}
                    onClick={() => handleMobileTabClick(panel)}
                    aria-pressed={active}
                    style={{
                      ...styles.mobileTabBtn,
                      ...(active ? styles.mobileTabBtnActive : {}),
                    }}
                  >
                    <Icon size={18} aria-hidden="true" />
                    <span>{label}</span>
                  </button>
                );
              })}
            </nav>
          </>
        )}

        {/* ---- CONTEXT MENU ---- */}
        {contextMenu.isOpen && (
          <StudioContextMenu
            x={contextMenu.x}
            y={contextMenu.y}
            targetId={contextMenu.targetId}
            targetType={contextMenu.targetType}
            onClose={closeContextMenu}
            onOpenProperties={() => {
              closeContextMenu();
              openEditorPanel('properties');
            }}
          />
        )}

        {showShortcuts && <ShortcutGuide onClose={() => setShowShortcuts(false)} />}

        {showVersionHistory && (
          <div style={styles.modalBackdrop} onClick={() => setShowVersionHistory(false)}>
            <div style={styles.modalBox} onClick={(e) => e.stopPropagation()}>
              <VersionHistory />
              <div style={{ display: 'flex', justifyContent: 'flex-end', marginTop: 12 }}>
                <button type="button" onClick={() => setShowVersionHistory(false)} style={styles.modalBtn}>
                  Close
                </button>
              </div>
            </div>
          </div>
        )}

        {showPublish && (
          <div style={styles.modalBackdrop} onClick={() => setShowPublish(false)}>
            <div style={styles.modalBox} onClick={(e) => e.stopPropagation()}>
              <PublishApproval />
              <div style={{ display: 'flex', justifyContent: 'flex-end', marginTop: 12 }}>
                <button type="button" onClick={() => setShowPublish(false)} style={styles.modalBtn}>
                  Close
                </button>
              </div>
            </div>
          </div>
        )}

        {showCreateModal && (
          <CreateTemplateModal
            visible={showCreateModal}
            festivalId={festivalId}
            tenantId={tenantId}
            onClose={() => setShowCreateModal(false)}
            onCreated={(newId) => {
              setCurrentTemplateId(newId);
              setShowCreateModal(false);
            }}
          />
        )}

        {/* ---- SAVE TEMPLATE AS MODAL ---- */}
        {showSaveAsModal && (
          <div style={styles.modalBackdrop} onClick={() => setShowSaveAsModal(false)}>
            <div style={styles.modalBox} onClick={(e) => e.stopPropagation()} role="dialog" aria-modal="true" aria-labelledby="save-template-modal-title">
              <h3 id="save-template-modal-title" style={styles.modalTitle}>Save as Festival Template</h3>
              <p style={{ margin: '8px 0 12px', fontSize: 12, color: '#475569', lineHeight: 1.5 }}>
                Save this {activeDimLabel} design to your festival templates so you can reuse or publish posters from it.
              </p>
              <input
                type="text"
                value={saveAsTemplateName}
                onChange={(e) => setSaveAsTemplateName(e.target.value)}
                placeholder="e.g. Festival Result Poster IG 3:4"
                aria-label="Template name"
                style={styles.modalInput}
              />
              <div style={{ display: 'flex', justifyContent: 'flex-end', gap: 8 }}>
                <button
                  type="button"
                  onClick={() => setShowSaveAsModal(false)}
                  style={styles.modalBtn}
                >
                  Cancel
                </button>
                <button
                  type="button"
                  disabled={isSaving}
                  onClick={async () => {
                    const trimmed = saveAsTemplateName.trim();
                    if (!trimmed) {
                      setStudioNotice({ type: 'err', text: 'Please enter a template name.' });
                      return;
                    }
                    setIsSaving(true);
                    setStudioNotice(null);
                    const currentLayers = useLayerStore.getState().layers;
                    const currentBg = activeTemplate?.background_url || '';
                    const newId = crypto.randomUUID();
                    const { error } = await apiClient
                      .from('poster_templates')
                      .insert({
                        id: newId,
                        tenant_id: tenantId,
                        festival_id: festivalId,
                        name: trimmed,
                        background_url: currentBg,
                        width: activeTemplate?.width || 1080,
                        height: activeTemplate?.height || 1440,
                        aspect_ratio: activeTemplate?.aspect_ratio || '3:4',
                        layers: currentLayers,
                        schema_version: '1.0',
                        version: 1,
                        is_active: true,
                        status: 'draft',
                      });
                    if (!error) {
                      useTemplateStore.getState().setActiveTemplate({
                        ...(activeTemplate || {
                          name: trimmed,
                          background_url: currentBg,
                          width: 1080,
                          height: 1440,
                          aspect_ratio: '3:4',
                          layers: currentLayers,
                          schema_version: '1.0',
                          template_version: 1,
                          status: 'draft' as const,
                        }),
                        id: newId,
                        name: trimmed,
                        layers: currentLayers,
                        isPublishable: true,
                        isLocal: false,
                      });
                      setCurrentTemplateId(newId);
                      localStorage.setItem('posterStudio_lastTemplateId', newId);
                      queryClient.invalidateQueries({ queryKey: ['poster-templates', festivalId] });
                      useTemplateStore.getState().markSaved();
                      setShowSaveAsModal(false);
                      setStudioNotice({ type: 'ok', text: `Saved "${trimmed}" to festival templates.` });
                    } else {
                      setStudioNotice({ type: 'err', text: `Failed to save template: ${error.message}` });
                    }
                    setIsSaving(false);
                  }}
                  style={styles.modalPrimaryBtn}
                >
                  {isSaving ? 'Saving…' : 'Save Template'}
                </button>
              </div>
            </div>
          </div>
        )}

        {/* ---- EXPORT READY MODAL (iOS SAFARI / RECOVERY) ---- */}
        {exportPreview && (
          <div style={styles.modalBackdrop} onClick={() => setExportPreview(null)}>
            <div
              style={styles.modalBox}
              onClick={(e) => e.stopPropagation()}
              role="dialog"
              aria-modal="true"
              aria-labelledby="poster-export-ready-title"
            >
              <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: 8 }}>
                <h3 id="poster-export-ready-title" style={{ ...styles.modalTitle, borderBottom: 'none', paddingBottom: 0 }}>
                  Poster Ready to Save
                </h3>
                <button
                  type="button"
                  onClick={() => setExportPreview(null)}
                  style={styles.iconOnlyBtn}
                  aria-label="Close export preview"
                >
                  <X size={18} />
                </button>
              </div>

              {exportPreview.mimeType.startsWith('image/') && (
                <div style={styles.exportPreviewFrame}>
                  <img
                    src={exportPreview.objectUrl}
                    alt={exportPreview.filename}
                    style={{ maxWidth: '100%', maxHeight: 240, objectFit: 'contain', borderRadius: 8 }}
                  />
                </div>
              )}

              <div style={{ fontSize: 12, color: '#475569', margin: '10px 0 14px' }}>
                <strong>{exportPreview.filename}</strong> · {formatAssetBytes(exportPreview.blob.size)}
              </div>

              <div style={{ display: 'flex', flexWrap: 'wrap', gap: 8, justifyContent: 'flex-end' }}>
                {typeof navigator !== 'undefined' && typeof navigator.share === 'function' && (
                  <button
                    type="button"
                    onClick={() => void handleShareExportPreview()}
                    style={styles.modalBtn}
                  >
                    <Share2 size={14} /> Share / Save
                  </button>
                )}
                <a
                  href={`https://wa.me/?text=${encodeURIComponent(`Festival poster ready: ${exportPreview.filename}`)}`}
                  target="_blank"
                  rel="noopener noreferrer"
                  style={styles.modalWhatsAppLink}
                >
                  <MessageCircle size={14} /> WhatsApp
                </a>
                <a
                  href={exportPreview.objectUrl}
                  download={exportPreview.filename}
                  style={styles.modalPrimaryLink}
                >
                  <Download size={14} /> Download File
                </a>
              </div>
            </div>
          </div>
        )}

        {/* ---- LOCAL STORAGE RECOVERY MODAL ---- */}
        {downloadRecovery && (
          <div style={styles.modalBackdrop} role="dialog" aria-modal="true" aria-labelledby="poster-recovery-title">
            <div style={styles.modalBox}>
              <h3 id="poster-recovery-title" style={styles.modalTitle}>Download your generated poster</h3>
              <p style={{ color: '#475569', fontSize: 13, margin: '10px 0 16px' }}>
                Browser storage could not save this poster. Download the image before leaving this page.
              </p>
              <div style={{ display: 'flex', justifyContent: 'flex-end', gap: 8 }}>
                <button type="button" onClick={() => setDownloadRecovery(null)} style={styles.modalBtn}>
                  Close
                </button>
                <button
                  type="button"
                  onClick={() => {
                    void deliverExportBlob(downloadRecovery.blob, downloadRecovery.filename, { preferShareOnMobile: true });
                  }}
                  style={styles.modalPrimaryBtn}
                >
                  Download poster
                </button>
              </div>
            </div>
          </div>
        )}

        {isDebug && <DiagnosticsOverlay />}

        {/* ---- OFFSCREEN RENDERER FOR MEDIA CENTER PUBLISH ---- */}
        {isGenerating && generationContext && (
          <OffscreenRenderer
            key={generationContext.operationId}
            renderKey={generationContext.operationId}
            layers={generationContext.snapshot.layers}
            variables={generationContext.snapshot.variables}
            width={generationContext.snapshot.width}
            height={generationContext.snapshot.height}
            backgroundUrl={generationContext.backgroundUrl}
            backgroundTransform={generationContext.snapshot.backgroundTransform}
            customFontReferences={generationContext.snapshot.customFontReferences}
            onReady={handleCapture}
            onError={handleRenderError}
          />
        )}

        {/* ---- OFFSCREEN RENDERER FOR CLEAN SINGLE PNG / PDF EXPORT ---- */}
        {singleExportJob && (
          <OffscreenRenderer
            key={singleExportJob.id}
            renderKey={singleExportJob.id}
            layers={singleExportJob.layers}
            variables={singleExportJob.variables}
            width={singleExportJob.width}
            height={singleExportJob.height}
            backgroundUrl={singleExportJob.backgroundUrl}
            backgroundTransform={singleExportJob.backgroundTransform}
            customFontReferences={posterCustomFontReferences}
            onReady={handleSingleExportCapture}
            onError={handleSingleExportError}
          />
        )}
        {/* ---- INTERACTIVE ADMIN USER TOUR ---- */}
        <PosterStudioTour
          isOpen={isTourOpen}
          isDesktop={isDesktop}
          onPrepareStep={handlePrepareTourStep}
          onComplete={handleCompleteTour}
          onSkip={handleSkipTour}
        />
      </div>
    </ErrorBoundary>
  );
}

function formatRelativeTime(date: Date): string {
  const seconds = Math.floor((Date.now() - date.getTime()) / 1000);
  if (seconds < 60) return 'just now';
  if (seconds < 3600) return `${Math.floor(seconds / 60)}m ago`;
  return `${Math.floor(seconds / 3600)}h ago`;
}

const styles: Record<string, React.CSSProperties> = {
  root: {
    display: 'flex',
    flexDirection: 'column',
    height: '100%',
    backgroundColor: '#EEF1F5',
    fontFamily: 'Outfit_400Regular',
    color: '#0F172A',
    overflow: 'hidden',
  },
  topbarDesktop: {
    display: 'flex',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 12,
    height: 54,
    padding: '0 14px',
    backgroundColor: '#FFFFFF',
    borderBottom: '1px solid #E2E8F0',
    flexShrink: 0,
    zIndex: 60,
    userSelect: 'none',
  },
  topbarMobile: {
    display: 'flex',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 6,
    height: 52,
    padding: '0 8px',
    backgroundColor: '#FFFFFF',
    borderBottom: '1px solid #E2E8F0',
    flexShrink: 0,
    zIndex: 60,
    userSelect: 'none',
  },
  topbarLeft: {
    display: 'flex',
    alignItems: 'center',
    gap: 8,
    minWidth: 0,
  },
  topbarRight: {
    display: 'flex',
    alignItems: 'center',
    gap: 6,
    flexShrink: 0,
  },
  topbarRightMobile: {
    display: 'flex',
    alignItems: 'center',
    gap: 3,
    flexShrink: 0,
  },
  divider: {
    width: 1,
    height: 20,
    backgroundColor: '#E2E8F0',
  },
  brandGroup: {
    display: 'flex',
    alignItems: 'center',
    gap: 8,
    minWidth: 0,
  },
  studioTitle: {
    fontSize: 15,
    fontWeight: 800,
    color: '#0F172A',
    letterSpacing: '-0.01em',
    whiteSpace: 'nowrap',
  },
  templateNameChip: {
    fontSize: 12,
    fontWeight: 600,
    color: '#475569',
    backgroundColor: '#F1F5F9',
    padding: '4px 10px',
    borderRadius: 6,
    maxWidth: 180,
    overflow: 'hidden',
    textOverflow: 'ellipsis',
    whiteSpace: 'nowrap',
  },
  iconTextBtn: {
    display: 'inline-flex',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 5,
    minWidth: 40,
    minHeight: 40,
    padding: '0 8px',
    borderRadius: 8,
    border: 'none',
    backgroundColor: 'transparent',
    color: '#334155',
    fontSize: 13,
    fontWeight: 600,
    cursor: 'pointer',
    touchAction: 'manipulation',
  },
  iconOnlyBtn: {
    display: 'inline-flex',
    alignItems: 'center',
    justifyContent: 'center',
    minWidth: 40,
    minHeight: 40,
    borderRadius: 8,
    border: '1px solid transparent',
    backgroundColor: 'transparent',
    color: '#334155',
    cursor: 'pointer',
    touchAction: 'manipulation',
  },
  iconOnlyBtnCompact: {
    display: 'inline-flex',
    alignItems: 'center',
    justifyContent: 'center',
    minWidth: 34,
    minHeight: 40,
    padding: 0,
    borderRadius: 8,
    border: '1px solid transparent',
    backgroundColor: 'transparent',
    color: '#334155',
    cursor: 'pointer',
    touchAction: 'manipulation',
  },
  sizeBtn: {
    display: 'inline-flex',
    alignItems: 'center',
    gap: 6,
    minHeight: 38,
    padding: '0 10px',
    borderRadius: 8,
    border: '1px solid #CBD5E1',
    backgroundColor: '#F8FAFC',
    color: '#0F172A',
    fontSize: 12,
    fontWeight: 600,
    cursor: 'pointer',
    whiteSpace: 'nowrap',
    touchAction: 'manipulation',
  },
  ghostActionBtn: {
    display: 'inline-flex',
    alignItems: 'center',
    gap: 5,
    minHeight: 38,
    padding: '0 10px',
    borderRadius: 8,
    border: '1px solid #E2E8F0',
    backgroundColor: '#FFFFFF',
    color: '#334155',
    fontSize: 12,
    fontWeight: 600,
    cursor: 'pointer',
    whiteSpace: 'nowrap',
    touchAction: 'manipulation',
  },
  ghostActionBtnActive: {
    borderColor: '#4F46E5',
    backgroundColor: '#EEF2FF',
    color: '#4F46E5',
  },
  saveBtn: {
    display: 'inline-flex',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
    minWidth: 40,
    minHeight: 38,
    padding: '0 12px',
    borderRadius: 8,
    border: '1px solid #CBD5E1',
    backgroundColor: '#FFFFFF',
    color: '#0F172A',
    fontSize: 12,
    fontWeight: 700,
    cursor: 'pointer',
    touchAction: 'manipulation',
  },
  saveBtnCompact: {
    display: 'inline-flex',
    alignItems: 'center',
    justifyContent: 'center',
    minWidth: 36,
    minHeight: 38,
    padding: '0 8px',
    borderRadius: 8,
    border: '1px solid #CBD5E1',
    backgroundColor: '#FFFFFF',
    color: '#0F172A',
    fontSize: 12,
    fontWeight: 700,
    cursor: 'pointer',
    touchAction: 'manipulation',
  },
  exportPrimaryBtn: {
    display: 'inline-flex',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
    minHeight: 38,
    padding: '0 12px',
    borderRadius: 8,
    border: 'none',
    backgroundColor: '#4F46E5',
    color: '#FFFFFF',
    fontSize: 12,
    fontWeight: 700,
    cursor: 'pointer',
    whiteSpace: 'nowrap',
    touchAction: 'manipulation',
  },
  exportPrimaryBtnCompact: {
    display: 'inline-flex',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 4,
    minHeight: 38,
    padding: '0 9px',
    borderRadius: 8,
    border: 'none',
    backgroundColor: '#4F46E5',
    color: '#FFFFFF',
    fontSize: 12,
    fontWeight: 700,
    cursor: 'pointer',
    whiteSpace: 'nowrap',
    touchAction: 'manipulation',
  },
  modalWhatsAppLink: {
    display: 'inline-flex',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
    minHeight: 40,
    padding: '0 14px',
    borderRadius: 8,
    border: '1px solid #BBF7D0',
    backgroundColor: '#F0FDF4',
    color: '#15803D',
    fontSize: 13,
    fontWeight: 700,
    textDecoration: 'none',
    cursor: 'pointer',
    touchAction: 'manipulation',
  },
  saveStatus: {
    fontSize: 11,
    color: '#64748B',
    marginLeft: 4,
    whiteSpace: 'nowrap',
  },
  popoverPanel: {
    position: 'absolute',
    top: 'calc(100% + 8px)',
    backgroundColor: '#FFFFFF',
    borderRadius: 12,
    border: '1px solid #E2E8F0',
    boxShadow: '0 14px 34px rgba(15, 23, 42, 0.16)',
    zIndex: 1000,
    maxHeight: '76vh',
    overflowY: 'auto',
  },
  dropdownMenu: {
    position: 'absolute',
    top: 'calc(100% + 6px)',
    right: 0,
    backgroundColor: '#FFFFFF',
    borderRadius: 12,
    border: '1px solid #E2E8F0',
    boxShadow: '0 14px 34px rgba(15, 23, 42, 0.16)',
    padding: 6,
    zIndex: 1000,
    display: 'flex',
    flexDirection: 'column',
    gap: 2,
  },
  dropdownItem: {
    display: 'flex',
    alignItems: 'center',
    gap: 10,
    width: '100%',
    minHeight: 46,
    padding: '8px 10px',
    borderRadius: 8,
    border: 'none',
    backgroundColor: 'transparent',
    cursor: 'pointer',
    textAlign: 'left',
    touchAction: 'manipulation',
  },
  dropdownItemTitle: {
    fontSize: 13,
    fontWeight: 700,
    color: '#0F172A',
  },
  dropdownItemSub: {
    fontSize: 11,
    color: '#64748B',
  },
  dropdownSimpleItem: {
    display: 'flex',
    alignItems: 'center',
    gap: 8,
    width: '100%',
    minHeight: 40,
    padding: '6px 10px',
    borderRadius: 8,
    border: 'none',
    backgroundColor: 'transparent',
    color: '#334155',
    fontSize: 12,
    fontWeight: 600,
    cursor: 'pointer',
    textAlign: 'left',
    touchAction: 'manipulation',
  },
  dropdownSectionLabel: {
    padding: '6px 10px 2px',
    fontSize: 10,
    fontWeight: 700,
    color: '#94A3B8',
    textTransform: 'uppercase',
    letterSpacing: '0.06em',
  },
  dropdownDivider: {
    height: 1,
    backgroundColor: '#E2E8F0',
    margin: '4px 0',
  },
  smallGhostBtn: {
    minHeight: 36,
    padding: '6px 12px',
    borderRadius: 8,
    border: '1px solid #CBD5E1',
    backgroundColor: '#FFFFFF',
    color: '#334155',
    fontSize: 12,
    fontWeight: 600,
    cursor: 'pointer',
  },
  dangerConfirmBtn: {
    minHeight: 36,
    padding: '6px 12px',
    borderRadius: 8,
    border: 'none',
    backgroundColor: '#DC2626',
    color: '#FFFFFF',
    fontSize: 12,
    fontWeight: 700,
    cursor: 'pointer',
  },
  warningBanner: {
    display: 'flex',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 10,
    padding: '8px 14px',
    backgroundColor: '#FFFBEB',
    borderBottom: '1px solid #FDE68A',
    color: '#92400E',
    fontSize: 12,
    fontWeight: 600,
    flexShrink: 0,
  },
  infoBanner: {
    display: 'flex',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 10,
    padding: '8px 14px',
    backgroundColor: '#EEF2FF',
    borderBottom: '1px solid #C7D2FE',
    color: '#3730A3',
    fontSize: 12,
    fontWeight: 600,
    flexShrink: 0,
  },
  successBanner: {
    display: 'flex',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 10,
    padding: '8px 14px',
    backgroundColor: '#ECFDF5',
    borderBottom: '1px solid #A7F3D0',
    color: '#065F46',
    fontSize: 12,
    fontWeight: 600,
    flexShrink: 0,
  },
  errorBanner: {
    display: 'flex',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 10,
    padding: '8px 14px',
    backgroundColor: '#FEF2F2',
    borderBottom: '1px solid #FECACA',
    color: '#B91C1C',
    fontSize: 12,
    fontWeight: 600,
    flexShrink: 0,
  },
  bannerPrimaryBtn: {
    minHeight: 32,
    padding: '4px 12px',
    borderRadius: 6,
    border: 'none',
    backgroundColor: '#4F46E5',
    color: '#FFFFFF',
    fontSize: 12,
    fontWeight: 700,
    cursor: 'pointer',
  },
  bannerGhostBtn: {
    minHeight: 32,
    padding: '4px 10px',
    borderRadius: 6,
    border: '1px solid #CBD5E1',
    backgroundColor: '#FFFFFF',
    color: '#334155',
    fontSize: 12,
    fontWeight: 600,
    cursor: 'pointer',
  },
  bannerCloseBtn: {
    minWidth: 32,
    minHeight: 32,
    display: 'inline-flex',
    alignItems: 'center',
    justifyContent: 'center',
    border: 'none',
    background: 'transparent',
    color: 'inherit',
    cursor: 'pointer',
  },
  workspace: {
    display: 'flex',
    flex: 1,
    minHeight: 0,
    overflow: 'hidden',
  },
  leftRail: {
    width: 68,
    flexShrink: 0,
    backgroundColor: '#FFFFFF',
    borderRight: '1px solid #E2E8F0',
    display: 'flex',
    flexDirection: 'column',
    justifyContent: 'space-between',
    alignItems: 'center',
    padding: '10px 6px',
    zIndex: 40,
  },
  railGroup: {
    display: 'flex',
    flexDirection: 'column',
    alignItems: 'center',
    gap: 4,
    width: '100%',
  },
  railBtn: {
    width: '100%',
    minHeight: 54,
    display: 'flex',
    flexDirection: 'column',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 4,
    padding: '6px 2px',
    borderRadius: 10,
    border: 'none',
    backgroundColor: 'transparent',
    color: '#64748B',
    cursor: 'pointer',
    transition: 'background-color 0.12s, color 0.12s',
  },
  railBtnActive: {
    backgroundColor: '#EEF2FF',
    color: '#4F46E5',
  },
  railLabel: {
    fontSize: 10,
    fontWeight: 700,
    lineHeight: 1.1,
  },
  railDivider: {
    width: 34,
    height: 1,
    backgroundColor: '#E2E8F0',
    margin: '6px 0',
  },
  railCollapseBtn: {
    width: 44,
    height: 44,
    display: 'inline-flex',
    alignItems: 'center',
    justifyContent: 'center',
    borderRadius: 10,
    border: '1px solid #E2E8F0',
    backgroundColor: '#F8FAFC',
    color: '#475569',
    cursor: 'pointer',
  },
  canvasArea: {
    flex: 1,
    minWidth: 0,
    minHeight: 0,
    position: 'relative',
    display: 'flex',
    flexDirection: 'column',
    backgroundColor: '#EEF1F5',
    overflow: 'hidden',
  },
  contextStrip: {
    backgroundColor: '#FFFFFF',
    borderRadius: 10,
    margin: '10px auto 0',
    padding: '6px 12px',
    display: 'flex',
    alignItems: 'center',
    gap: 10,
    boxShadow: '0 4px 16px rgba(15, 23, 42, 0.08)',
    border: '1px solid #E2E8F0',
    zIndex: 50,
    maxWidth: 'calc(100% - 24px)',
    overflowX: 'auto',
  },
  contextLayerName: {
    fontSize: 12,
    fontWeight: 700,
    color: '#0F172A',
    maxWidth: 160,
    overflow: 'hidden',
    textOverflow: 'ellipsis',
    whiteSpace: 'nowrap',
  },
  contextEditBtn: {
    display: 'inline-flex',
    alignItems: 'center',
    gap: 5,
    minHeight: 34,
    padding: '5px 10px',
    borderRadius: 7,
    border: 'none',
    backgroundColor: '#4F46E5',
    color: '#FFFFFF',
    fontSize: 12,
    fontWeight: 700,
    cursor: 'pointer',
  },
  contextIconBtn: {
    display: 'inline-flex',
    alignItems: 'center',
    justifyContent: 'center',
    minWidth: 34,
    minHeight: 34,
    borderRadius: 7,
    border: '1px solid #CBD5E1',
    backgroundColor: '#FFFFFF',
    color: '#334155',
    cursor: 'pointer',
  },
  contextDeleteBtn: {
    display: 'inline-flex',
    alignItems: 'center',
    justifyContent: 'center',
    minWidth: 34,
    minHeight: 34,
    borderRadius: 7,
    border: '1px solid #FECACA',
    backgroundColor: '#FEF2F2',
    color: '#DC2626',
    cursor: 'pointer',
  },
  canvasWrapper: {
    flex: 1,
    minHeight: 0,
    position: 'relative',
    overflow: 'hidden',
    boxSizing: 'border-box',
  },
  floatingZoomBar: {
    position: 'absolute',
    right: 16,
    display: 'flex',
    alignItems: 'center',
    gap: 2,
    padding: 4,
    borderRadius: 10,
    backgroundColor: '#FFFFFF',
    border: '1px solid #E2E8F0',
    boxShadow: '0 6px 18px rgba(15, 23, 42, 0.1)',
    zIndex: 45,
  },
  zoomBtn: {
    minWidth: 36,
    minHeight: 36,
    display: 'inline-flex',
    alignItems: 'center',
    justifyContent: 'center',
    borderRadius: 7,
    border: 'none',
    backgroundColor: 'transparent',
    color: '#334155',
    fontSize: 16,
    fontWeight: 700,
    cursor: 'pointer',
    touchAction: 'manipulation',
  },
  zoomLabel: {
    fontSize: 12,
    fontWeight: 700,
    color: '#0F172A',
    minWidth: 44,
    textAlign: 'center',
    fontVariantNumeric: 'tabular-nums',
  },
  zoomDivider: {
    width: 1,
    height: 18,
    backgroundColor: '#E2E8F0',
    margin: '0 2px',
  },
  fitBtn: {
    minHeight: 36,
    padding: '0 10px',
    borderRadius: 7,
    border: 'none',
    backgroundColor: '#F1F5F9',
    color: '#0F172A',
    fontSize: 12,
    fontWeight: 700,
    cursor: 'pointer',
    touchAction: 'manipulation',
  },
  mobileBottomBar: {
    display: 'grid',
    gridTemplateColumns: 'repeat(5, minmax(0, 1fr))',
    gap: 2,
    backgroundColor: '#FFFFFF',
    borderTop: '1px solid #E2E8F0',
    padding: '6px 6px calc(6px + env(safe-area-inset-bottom))',
    flexShrink: 0,
    zIndex: 8900,
  },
  mobileTabBtn: {
    display: 'flex',
    flexDirection: 'column',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 3,
    minHeight: 50,
    padding: '4px 2px',
    borderRadius: 8,
    border: 'none',
    backgroundColor: 'transparent',
    color: '#64748B',
    fontSize: 10,
    fontWeight: 700,
    cursor: 'pointer',
    touchAction: 'manipulation',
  },
  mobileTabBtnActive: {
    backgroundColor: '#EEF2FF',
    color: '#4F46E5',
  },
  emptyStateCenter: {
    flex: 1,
    display: 'flex',
    alignItems: 'center',
    justifyContent: 'center',
    padding: 24,
  },
  emptyStateCard: {
    textAlign: 'center',
    maxWidth: 400,
    padding: 32,
    backgroundColor: '#FFFFFF',
    borderRadius: 16,
    border: '1px solid #E2E8F0',
    boxShadow: '0 8px 28px rgba(15, 23, 42, 0.08)',
  },
  emptyStateTitle: {
    fontSize: 20,
    fontWeight: 800,
    color: '#0F172A',
    margin: '0 0 10px',
  },
  emptyStateMsg: {
    fontSize: 13,
    color: '#475569',
    lineHeight: 1.55,
    margin: '0 0 20px',
  },
  emptyStateCta: {
    minHeight: 44,
    padding: '10px 24px',
    borderRadius: 10,
    border: 'none',
    backgroundColor: '#4F46E5',
    color: '#FFFFFF',
    fontSize: 14,
    fontWeight: 700,
    cursor: 'pointer',
  },
  modalBackdrop: {
    position: 'fixed',
    inset: 0,
    backgroundColor: 'rgba(15, 23, 42, 0.5)',
    zIndex: 9999,
    display: 'flex',
    alignItems: 'center',
    justifyContent: 'center',
    padding: 16,
  },
  modalBox: {
    backgroundColor: '#FFFFFF',
    borderRadius: 14,
    padding: 20,
    width: '100%',
    maxWidth: 420,
    boxShadow: '0 20px 50px rgba(15, 23, 42, 0.24)',
    border: '1px solid #E2E8F0',
  },
  modalTitle: {
    fontSize: 16,
    fontWeight: 700,
    color: '#0F172A',
    borderBottom: '1px solid #E2E8F0',
    paddingBottom: 10,
    margin: 0,
  },
  modalInput: {
    width: '100%',
    boxSizing: 'border-box',
    minHeight: 44,
    padding: '10px 12px',
    borderRadius: 8,
    border: '1px solid #CBD5E1',
    backgroundColor: '#FFFFFF',
    color: '#0F172A',
    fontSize: 13,
    marginBottom: 16,
  },
  modalBtn: {
    display: 'inline-flex',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
    minHeight: 42,
    padding: '8px 16px',
    backgroundColor: '#F8FAFC',
    border: '1px solid #CBD5E1',
    borderRadius: 8,
    fontSize: 13,
    fontWeight: 600,
    color: '#0F172A',
    cursor: 'pointer',
  },
  modalPrimaryBtn: {
    display: 'inline-flex',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
    minHeight: 42,
    padding: '8px 18px',
    backgroundColor: '#4F46E5',
    border: 'none',
    borderRadius: 8,
    fontSize: 13,
    fontWeight: 700,
    color: '#FFFFFF',
    cursor: 'pointer',
  },
  modalPrimaryLink: {
    display: 'inline-flex',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
    minHeight: 42,
    padding: '8px 18px',
    backgroundColor: '#4F46E5',
    borderRadius: 8,
    fontSize: 13,
    fontWeight: 700,
    color: '#FFFFFF',
    textDecoration: 'none',
  },
  exportPreviewFrame: {
    display: 'flex',
    alignItems: 'center',
    justifyContent: 'center',
    padding: 12,
    borderRadius: 10,
    backgroundColor: '#F1F5F9',
    border: '1px solid #E2E8F0',
  },
};
