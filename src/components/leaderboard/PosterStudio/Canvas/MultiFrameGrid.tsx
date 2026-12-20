import React, { useState, useCallback, useRef } from 'react';
import { useWindowDimensions } from 'react-native';
import { useQueryClient } from '@tanstack/react-query';
import { Archive, Download, FileText, Share2, X } from 'lucide-react';
import { useTemplateStore, BatchFrameItem } from '../Stores/templateStore';
import { useLayerStore } from '../Stores/layerStore';
import OffscreenRenderer from './OffscreenRenderer';
import { useAuthStore } from '../../../../core/store/authStore';
import type { PosterAssetReference, PosterDeliveryScope, PosterDesignSnapshot } from '../Database/posterDesignSnapshot';
import { savePendingPosterDelivery } from '../Database/posterDeliveryRepository';
import { createPosterOperationId, runPosterDelivery } from '../Services/posterDeliveryService';
import { createPendingPosterDelivery, createPosterDesignSnapshot, measurePosterBlob } from '../Services/posterDeliveryFactory';
import { getOfficialResultNumberLabel } from '../Results/resultGroupRules';
import {
  blobToDataUrl,
  buildPdfBlobFromPages,
  buildZipBlobFromFiles,
  deliverExportBlob,
  isIOSSafariBrowser,
  isMobileTouchBrowser,
  sanitizeExportFilename,
  type ExportDeliveryResult,
  type PdfPosterPage,
  type ZipFileEntry,
} from '../Utils/posterExportHelper';
import { formatAssetBytes } from '../Utils/imageCompressor';

interface MultiFrameGridProps {
  festivalId: string;
  tenantId: string;
  customFontReferences: PosterAssetReference[];
}

type FrameRunStatus = 'idle' | 'rendering' | 'uploading' | 'published' | 'draft' | 'pending' | 'error';

const DEFAULT_DELIVERY_WORKERS = 2;

function getDeliveryWorkerLimit(): number {
  if (typeof navigator === 'undefined') return DEFAULT_DELIVERY_WORKERS;
  const deviceMemory = (navigator as Navigator & { deviceMemory?: number }).deviceMemory;
  return typeof deviceMemory === 'number' && deviceMemory <= 4 ? 1 : DEFAULT_DELIVERY_WORKERS;
}

interface BatchRunFrame {
  frame: BatchFrameItem;
  operationId: string;
  snapshot: PosterDesignSnapshot;
  backgroundUrl: string;
}

interface PendingDelivery {
  runFrame: BatchRunFrame;
  ownerId: string;
}

interface BulkExportJob {
  format: 'png' | 'pdf' | 'zip';
  frames: BatchFrameItem[];
  index: number;
  width: number;
  height: number;
  backgroundUrl: string;
  backgroundTransform: any;
  baseLayers: any[];
  pages: PdfPosterPage[];
  zipEntries: ZipFileEntry[];
  readyFiles: ExportDeliveryResult[];
}

export default function MultiFrameGrid({ festivalId, tenantId, customFontReferences }: MultiFrameGridProps) {
  const { width } = useWindowDimensions();
  const queryClient = useQueryClient();
  const {
    activeTemplate,
    batchItems,
    removeBatchItem,
    updateBatchItemVariables,
    setIsMultiFrameMode,
    setVariables,
    setCurrentResultId,
    setCurrentItemId,
    setCurrentResultPublicVisible,
    setSourceResultFingerprint,
    loadResultOverride,
    bumpAssetsRefreshTick,
  } = useTemplateStore();
  const { layers: baseLayers } = useLayerStore();

  const [isBatchRunning, setIsBatchRunning] = useState(false);
  const [activeExportIndex, setActiveExportIndex] = useState<number | null>(null);
  const [frameStatuses, setFrameStatuses] = useState<Record<string, FrameRunStatus>>({});
  const [frameErrors, setFrameErrors] = useState<Record<string, string>>({});
  const [expandedEditIds, setExpandedEditIds] = useState<Record<string, boolean>>({});
  const [batchSummary, setBatchSummary] = useState<string | null>(null);
  const [batchBannerError, setBatchBannerError] = useState<string | null>(null);
  const [batchRun, setBatchRun] = useState<{ frames: BatchRunFrame[]; ownerId: string } | null>(null);
  const [downloadRecoveries, setDownloadRecoveries] = useState<Record<string, { blob: Blob; filename: string }>>({});

  // Bulk PNG / Multi-page PDF export state
  const [bulkExportJob, setBulkExportJob] = useState<BulkExportJob | null>(null);
  const [exportModalFiles, setExportModalFiles] = useState<ExportDeliveryResult[] | null>(null);
  const bulkProcessingIndexRef = useRef<number | null>(null);

  const processingIndexRef = useRef<number | null>(null);
  const batchCountsRef = useRef({ published: 0, draft: 0, pending: 0, failed: 0 });
  const uploadQueueRef = useRef<PendingDelivery[]>([]);
  const activeUploadCountRef = useRef(0);
  const renderQueueCompleteRef = useRef(false);
  const batchFinalizedRef = useRef(false);

  const isAnyExportBusy = isBatchRunning || bulkExportJob !== null;

  const finalizeBatchWhenIdle = useCallback(() => {
    if (batchFinalizedRef.current || !renderQueueCompleteRef.current || uploadQueueRef.current.length > 0 || activeUploadCountRef.current > 0) return;
    batchFinalizedRef.current = true;
    setIsBatchRunning(false);
    setActiveExportIndex(null);
    setBatchRun(null);
    processingIndexRef.current = null;
    const auth = useAuthStore.getState();
    if (auth.tenant_id === tenantId || auth.is_superadmin === true) {
      queryClient.invalidateQueries({ queryKey: ['generated-assets', festivalId] });
      bumpAssetsRefreshTick();
    }
    const { published, draft, pending, failed } = batchCountsRef.current;
    setBatchSummary(
      `Completed: ${published} published, ${draft} draft, ${pending} saved locally for upload retry${failed > 0 ? `, ${failed} not saved` : ''}.`,
    );
  }, [bumpAssetsRefreshTick, festivalId, queryClient, tenantId]);

  const pumpUploadQueue = useCallback(() => {
    while (activeUploadCountRef.current < getDeliveryWorkerLimit() && uploadQueueRef.current.length > 0) {
      const job = uploadQueueRef.current.shift()!;
      activeUploadCountRef.current += 1;
      const { runFrame } = job;
      const scopeIsActive = () => {
        const auth = useAuthStore.getState();
        return auth.user?.id === runFrame.snapshot.userId
          && (auth.tenant_id === runFrame.snapshot.tenantId || auth.is_superadmin === true)
          && festivalId === runFrame.snapshot.festivalId
          && tenantId === runFrame.snapshot.tenantId;
      };
      const markPending = (message: string) => {
        batchCountsRef.current.pending += 1;
        setFrameStatuses((previous) => ({ ...previous, [runFrame.frame.itemId]: 'pending' }));
        setFrameErrors((previous) => ({ ...previous, [runFrame.frame.itemId]: message }));
      };
      if (!scopeIsActive()) {
        markPending('Saved on this device; delivery paused after the active account or festival changed.');
        activeUploadCountRef.current -= 1;
        continue;
      }
      setFrameStatuses((previous) => ({ ...previous, [runFrame.frame.itemId]: 'uploading' }));
      let outcomeHandled = false;
      void runPosterDelivery(job.runFrame.operationId, job.runFrame.snapshot, job.ownerId, {
        isScopeActive: (scope) => {
          const auth = useAuthStore.getState();
          return auth.user?.id === scope.userId
            && (auth.tenant_id === scope.tenantId || auth.is_superadmin === true)
            && festivalId === scope.festivalId
            && tenantId === scope.tenantId;
        },
      }).then((outcome) => {
        if (!scopeIsActive()) {
          markPending('Saved on this device; delivery paused after the active account or festival changed.');
          outcomeHandled = true;
          return;
        }
        if (outcome.status === 'synced') {
          const visibility = outcome.result.visibilityStatus === 'published' ? 'published' : 'draft';
          if (visibility === 'published') batchCountsRef.current.published += 1;
          else batchCountsRef.current.draft += 1;
          setFrameStatuses((previous) => ({ ...previous, [runFrame.frame.itemId]: visibility }));
          outcomeHandled = true;
        } else {
          markPending(outcome.status === 'failed'
            ? `Saved on this device; upload pending. ${outcome.error}`
            : 'Saved on this device; upload pending.');
          outcomeHandled = true;
        }
      }).catch((error) => {
        markPending(scopeIsActive()
          ? `Saved on this device; upload pending. ${error instanceof Error ? error.message : 'Delivery failed.'}`
          : 'Saved on this device; delivery paused after the active account or festival changed.');
        outcomeHandled = true;
      }).finally(() => {
        if (!outcomeHandled) markPending('Saved on this device; upload pending.');
        activeUploadCountRef.current -= 1;
        pumpUploadQueue();
        finalizeBatchWhenIdle();
      });
    }
  }, [festivalId, finalizeBatchWhenIdle, tenantId]);

  const enqueueDelivery = useCallback((runFrame: BatchRunFrame, ownerId: string) => {
    uploadQueueRef.current.push({ runFrame, ownerId });
    pumpUploadQueue();
  }, [pumpUploadQueue]);

  const canvasW = activeTemplate?.width || 1080;
  const canvasH = activeTemplate?.height || 1080;
  const previewW = Math.min(280, Math.max(180, width - 76));
  const previewScale = previewW / canvasW;

  const publicCount = batchItems.filter((b) => b.publicVisible).length;
  const draftCount = batchItems.length - publicCount;

  const handleEditSingle = (frame: BatchFrameItem) => {
    setVariables(frame.variables);
    setCurrentResultId(frame.resultId);
    setCurrentItemId(frame.itemId);
    setCurrentResultPublicVisible(frame.publicVisible);
    setSourceResultFingerprint(frame.sourceResultFingerprint || '');
    setIsMultiFrameMode(false);
    loadResultOverride(frame.resultId);
  };

  const startBulkDownload = (format: 'png' | 'pdf' | 'zip') => {
    if (!activeTemplate || batchItems.length === 0 || isAnyExportBusy) return;
    setBatchBannerError(null);
    setBatchSummary(null);
    bulkProcessingIndexRef.current = null;
    setBulkExportJob({
      format,
      frames: structuredClone(batchItems),
      index: 0,
      width: activeTemplate.width || 1080,
      height: activeTemplate.height || 1080,
      backgroundUrl: activeTemplate.background_url || '',
      backgroundTransform: activeTemplate.background_transform || { scale: 1, x: 0, y: 0 },
      baseLayers: structuredClone(useLayerStore.getState().layers),
      pages: [],
      zipEntries: [],
      readyFiles: [],
    });
  };

  const handleBulkExportCapture = useCallback(
    async (captureFunc: (ratio?: number, format?: 'image/jpeg' | 'image/png') => Promise<Blob>) => {
      if (!bulkExportJob) return;
      if (bulkProcessingIndexRef.current === bulkExportJob.index) return;
      bulkProcessingIndexRef.current = bulkExportJob.index;

      const currentFrame = bulkExportJob.frames[bulkExportJob.index];
      if (!currentFrame) {
        setBulkExportJob(null);
        bulkProcessingIndexRef.current = null;
        return;
      }

      try {
        const exportRatio = isMobileTouchBrowser() ? 1.5 : 2;
        const pngBlob = await captureFunc(exportRatio, 'image/png');
        const nextPages = [...bulkExportJob.pages];
        const nextZipEntries = [...bulkExportJob.zipEntries];
        const nextReadyFiles = [...bulkExportJob.readyFiles];
        const label = currentFrame.variables.event_name || currentFrame.itemName || `poster-${bulkExportJob.index + 1}`;
        const frameFilename = sanitizeExportFilename(`${bulkExportJob.index + 1}-${label}`, 'png');

        if (bulkExportJob.format === 'pdf') {
          const dataUrl = await blobToDataUrl(pngBlob);
          nextPages.push({ dataUrl, width: bulkExportJob.width, height: bulkExportJob.height });
        } else if (bulkExportJob.format === 'zip') {
          const buffer = await pngBlob.arrayBuffer();
          nextZipEntries.push({ filename: frameFilename, data: new Uint8Array(buffer) });
        } else {
          const result = await deliverExportBlob(pngBlob, frameFilename, { preferShareOnMobile: false });
          nextReadyFiles.push(result);
        }

        const nextIndex = bulkExportJob.index + 1;
        if (nextIndex < bulkExportJob.frames.length) {
          setBulkExportJob({
            ...bulkExportJob,
            index: nextIndex,
            pages: nextPages,
            zipEntries: nextZipEntries,
            readyFiles: nextReadyFiles,
          });
          return;
        }

        // Finished all frames
        if (bulkExportJob.format === 'pdf') {
          const pdfBlob = await buildPdfBlobFromPages(nextPages);
          const pdfName = sanitizeExportFilename(`${activeTemplate?.name || 'festival-posters'}-${nextPages.length}-pages`, 'pdf');
          const delivery = await deliverExportBlob(pdfBlob, pdfName, { preferShareOnMobile: true });
          if (delivery.method === 'preview') {
            setExportModalFiles([delivery]);
            setBatchSummary(`Multi-page PDF (${nextPages.length} posters) is ready to save.`);
          } else {
            setBatchSummary(`Downloaded multi-page PDF (${nextPages.length} posters): ${delivery.filename}`);
          }
        } else if (bulkExportJob.format === 'zip') {
          const zipBlob = buildZipBlobFromFiles(nextZipEntries);
          const zipName = sanitizeExportFilename(`${activeTemplate?.name || 'festival-posters'}-${nextZipEntries.length}-posters`, 'zip');
          const delivery = await deliverExportBlob(zipBlob, zipName, { preferShareOnMobile: true });
          if (delivery.method === 'preview') {
            setExportModalFiles([delivery]);
            setBatchSummary(`ZIP bundle (${nextZipEntries.length} posters) is ready to save.`);
          } else {
            setBatchSummary(`Downloaded ZIP bundle (${nextZipEntries.length} posters): ${delivery.filename}`);
          }
        } else {
          const needsManualModal = isIOSSafariBrowser() || nextReadyFiles.some((f) => f.method === 'preview');
          if (needsManualModal) {
            setExportModalFiles(nextReadyFiles);
            setBatchSummary(`Prepared ${nextReadyFiles.length} PNG poster(s). Tap each file below to save.`);
          } else {
            setBatchSummary(`Downloaded ${nextReadyFiles.length} PNG poster(s).`);
          }
        }

        setBulkExportJob(null);
        bulkProcessingIndexRef.current = null;
      } catch (err) {
        setBatchBannerError(err instanceof Error ? err.message : 'Bulk export failed. Please try again.');
        setBulkExportJob(null);
        bulkProcessingIndexRef.current = null;
      }
    },
    [activeTemplate?.name, bulkExportJob],
  );

  const handleBulkExportError = useCallback((error: Error) => {
    setBatchBannerError(`Bulk export render failed: ${error.message}`);
    setBulkExportJob(null);
    bulkProcessingIndexRef.current = null;
  }, []);

  const startBatchGenerate = () => {
    if (!activeTemplate || batchItems.length === 0 || isAnyExportBusy) return;
    setBatchBannerError(null);
    try {
      const current = useTemplateStore.getState();
      const template = current.activeTemplate;
      const auth = useAuthStore.getState();
      const userId = auth.user?.id;
      if (!template || !userId || (auth.tenant_id !== tenantId && auth.is_superadmin !== true)) {
        throw new Error('Sign in to the selected tenant before generating posters.');
      }
      if (!template.id || template.isLocal || !/^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(template.id)) {
        throw new Error('Save this template to the database before generating and publishing posters.');
      }
      const scope: PosterDeliveryScope = { userId, tenantId, festivalId };
      const frozenLayers = useLayerStore.getState().layers;
      const frames = current.batchItems.map((frame) => {
        const operationId = createPosterOperationId();
        const snapshot = createPosterDesignSnapshot({
          scope,
          template,
          itemId: frame.itemId,
          resultId: frame.resultId,
          layers: frame.customLayers ?? frozenLayers,
          variables: frame.variables,
          typographyMode: current.typographyMode,
          sourceResultFingerprint: frame.sourceResultFingerprint || '',
          customFontReferences,
        });
        return { frame: structuredClone(frame), operationId, snapshot, backgroundUrl: template.background_url };
      });
      const run = { frames, ownerId: createPosterOperationId() };
      setBatchRun(run);
      setBatchSummary(null);
      batchCountsRef.current = { published: 0, draft: 0, pending: 0, failed: 0 };
      const initStatuses: Record<string, FrameRunStatus> = {};
      frames.forEach(({ frame }, index) => {
        initStatuses[frame.itemId] = index === 0 ? 'rendering' : 'idle';
      });
      setFrameStatuses(initStatuses);
      setFrameErrors({});
      setDownloadRecoveries({});
      processingIndexRef.current = null;
      uploadQueueRef.current = [];
      activeUploadCountRef.current = 0;
      renderQueueCompleteRef.current = false;
      batchFinalizedRef.current = false;
      setIsBatchRunning(true);
      setActiveExportIndex(0);
    } catch (error) {
      setBatchBannerError(error instanceof Error ? error.message : 'Batch generation could not start.');
    }
  };

  const handleBatchCapture = useCallback(
    async (captureFunc: (ratio?: number) => Promise<Blob>) => {
      if (activeExportIndex === null || !activeTemplate || !batchRun) return;
      if (processingIndexRef.current === activeExportIndex) return;
      processingIndexRef.current = activeExportIndex;

      const runFrame = batchRun.frames[activeExportIndex];
      if (!runFrame) {
        setIsBatchRunning(false);
        setActiveExportIndex(null);
        setBatchRun(null);
        return;
      }
      const { frame } = runFrame;
      const isRunScopeActive = () => {
        const auth = useAuthStore.getState();
        return auth.user?.id === runFrame.snapshot.userId
          && (auth.tenant_id === runFrame.snapshot.tenantId || auth.is_superadmin === true)
          && festivalId === runFrame.snapshot.festivalId
          && tenantId === runFrame.snapshot.tenantId;
      };

      let blob: Blob | null = null;
      let savedLocally = false;
      try {
        blob = await captureFunc();
        const dimensions = await measurePosterBlob(blob);
        const record = createPendingPosterDelivery({
          operationId: runFrame.operationId,
          scope: runFrame.snapshot,
          snapshot: runFrame.snapshot,
          blob,
          ...dimensions,
        });
        await savePendingPosterDelivery(record);
        savedLocally = true;
        if (!isRunScopeActive()) {
          batchCountsRef.current.pending++;
          setFrameStatuses((previous) => ({ ...previous, [frame.itemId]: 'pending' }));
          setFrameErrors((previous) => ({ ...previous, [frame.itemId]: 'Saved on this device; delivery paused after the active account or festival changed.' }));
          renderQueueCompleteRef.current = true;
          setActiveExportIndex(null);
          finalizeBatchWhenIdle();
          return;
        }
        enqueueDelivery(runFrame, batchRun.ownerId);
      } catch (error) {
        if (!isRunScopeActive()) {
          renderQueueCompleteRef.current = true;
          setActiveExportIndex(null);
          finalizeBatchWhenIdle();
          return;
        }
        if (savedLocally) batchCountsRef.current.pending++;
        else batchCountsRef.current.failed++;
        setFrameStatuses((prev) => ({ ...prev, [frame.itemId]: savedLocally ? 'pending' : 'error' }));
        setFrameErrors((prev) => ({
          ...prev,
          [frame.itemId]: savedLocally
            ? `Saved on this device; upload pending. ${error instanceof Error ? error.message : 'Delivery failed.'}`
            : error instanceof Error ? error.message : 'Generation failed',
        }));
        if (!savedLocally && blob) {
          const recoveryBlob = blob;
          setDownloadRecoveries((previous) => ({
            ...previous,
            [frame.itemId]: { blob: recoveryBlob, filename: `poster-${frame.itemId}.jpg` },
          }));
        }
      }

      const nextIndex = activeExportIndex + 1;
      if (nextIndex < batchRun.frames.length) {
        const nextFrame = batchRun.frames[nextIndex].frame;
        setFrameStatuses((prev) => ({ ...prev, [nextFrame.itemId]: 'rendering' }));
        setActiveExportIndex(nextIndex);
      } else {
        renderQueueCompleteRef.current = true;
        setActiveExportIndex(null);
        processingIndexRef.current = null;
        finalizeBatchWhenIdle();
      }
    },
    [activeExportIndex, activeTemplate, batchRun, enqueueDelivery, finalizeBatchWhenIdle, festivalId, tenantId],
  );

  const activeRunFrame = isBatchRunning && activeExportIndex !== null
    ? batchRun?.frames[activeExportIndex] ?? null
    : null;

  const activeBulkFrame = bulkExportJob ? bulkExportJob.frames[bulkExportJob.index] ?? null : null;

  const handleBatchRenderError = useCallback((error: Error) => {
    if (activeExportIndex === null || !batchRun || !activeRunFrame || processingIndexRef.current === activeExportIndex) return;
    processingIndexRef.current = activeExportIndex;
    const auth = useAuthStore.getState();
    const scopeIsActive = auth.user?.id === activeRunFrame.snapshot.userId
      && (auth.tenant_id === activeRunFrame.snapshot.tenantId || auth.is_superadmin === true)
      && festivalId === activeRunFrame.snapshot.festivalId
      && tenantId === activeRunFrame.snapshot.tenantId;
    if (!scopeIsActive) {
      renderQueueCompleteRef.current = true;
      setActiveExportIndex(null);
      processingIndexRef.current = null;
      finalizeBatchWhenIdle();
      return;
    }
    batchCountsRef.current.failed++;
    setFrameStatuses((previous) => ({ ...previous, [activeRunFrame.frame.itemId]: 'error' }));
    setFrameErrors((previous) => ({
      ...previous,
      [activeRunFrame.frame.itemId]: `Render failed; no image was uploaded. ${error.message}`,
    }));

    const nextIndex = activeExportIndex + 1;
    if (nextIndex < batchRun.frames.length) {
      const nextFrame = batchRun.frames[nextIndex].frame;
      setFrameStatuses((previous) => ({ ...previous, [nextFrame.itemId]: 'rendering' }));
      setActiveExportIndex(nextIndex);
      return;
    }

    renderQueueCompleteRef.current = true;
    setActiveExportIndex(null);
    processingIndexRef.current = null;
    finalizeBatchWhenIdle();
  }, [activeExportIndex, activeRunFrame, batchRun, finalizeBatchWhenIdle, festivalId, tenantId]);

  const handleShareReadyFile = async (file: ExportDeliveryResult) => {
    if (typeof navigator !== 'undefined' && typeof navigator.share === 'function' && typeof File !== 'undefined') {
      try {
        const shareObj = new File([file.blob], file.filename, { type: file.mimeType });
        await navigator.share({ files: [shareObj], title: file.filename });
        return;
      } catch {
        // User canceled or unsupported
      }
    }
    const anchor = document.createElement('a');
    anchor.href = file.objectUrl;
    anchor.download = file.filename;
    anchor.click();
  };

  return (
    <div style={styles.container}>
      {/* Top Batch Header */}
      <div style={styles.header}>
        <div>
          <div style={styles.titleRow}>
            <span style={styles.title}>Multi-Frame Batch Workspace ({batchItems.length}/6)</span>
            <span style={styles.statBadgePub}>{publicCount} Auto-Publish</span>
            <span style={styles.statBadgeDraft}>{draftCount} Draft</span>
          </div>
          <div style={styles.subtitle}>
            Export all queued frames as PNGs or a multi-page PDF, or publish them to Media Center.
          </div>
        </div>

        <div data-tour="batch-exports" style={styles.headerActions}>
          <button
            type="button"
            onClick={() => setIsMultiFrameMode(false)}
            disabled={isAnyExportBusy}
            style={styles.backBtn}
          >
            Single Canvas
          </button>
          <button
            type="button"
            onClick={() => startBulkDownload('zip')}
            disabled={isAnyExportBusy || batchItems.length === 0}
            style={{
              ...styles.secondaryExportBtn,
              opacity: isAnyExportBusy || batchItems.length === 0 ? 0.55 : 1,
            }}
          >
            <Archive size={14} />
            {bulkExportJob?.format === 'zip'
              ? `ZIP ${bulkExportJob.index + 1}/${bulkExportJob.frames.length}…`
              : 'Export ZIP'}
          </button>
          <button
            type="button"
            onClick={() => startBulkDownload('png')}
            disabled={isAnyExportBusy || batchItems.length === 0}
            style={{
              ...styles.secondaryExportBtn,
              opacity: isAnyExportBusy || batchItems.length === 0 ? 0.55 : 1,
            }}
          >
            <Download size={14} />
            {bulkExportJob?.format === 'png'
              ? `PNG ${bulkExportJob.index + 1}/${bulkExportJob.frames.length}…`
              : 'Export PNGs'}
          </button>
          <button
            type="button"
            onClick={() => startBulkDownload('pdf')}
            disabled={isAnyExportBusy || batchItems.length === 0}
            style={{
              ...styles.secondaryExportBtn,
              opacity: isAnyExportBusy || batchItems.length === 0 ? 0.55 : 1,
            }}
          >
            <FileText size={14} />
            {bulkExportJob?.format === 'pdf'
              ? `PDF ${bulkExportJob.index + 1}/${bulkExportJob.frames.length}…`
              : 'Export PDF'}
          </button>
          <button
            type="button"
            onClick={startBatchGenerate}
            disabled={isAnyExportBusy || batchItems.length === 0}
            style={{
              ...styles.generateAllBtn,
              opacity: isAnyExportBusy || batchItems.length === 0 ? 0.55 : 1,
            }}
          >
            {isBatchRunning
              ? `Publishing ${(activeExportIndex ?? 0) + 1} / ${batchItems.length}…`
              : `Publish All (${batchItems.length})`}
          </button>
        </div>
      </div>

      {batchBannerError && (
        <div role="alert" style={styles.errorBanner}>
          <span>{batchBannerError}</span>
          <button
            type="button"
            onClick={() => setBatchBannerError(null)}
            style={styles.dismissBtn}
            aria-label="Dismiss error"
          >
            <X size={15} />
          </button>
        </div>
      )}

      {batchSummary && <div role="status" style={styles.summaryBanner}>{batchSummary}</div>}

      {batchItems.length === 0 ? (
        <div style={styles.emptyBox}>
          <p style={styles.emptyText}>
            No frames queued yet. Open the <strong>Results</strong> tab and add competition items to batch-export or publish up to 6 posters at once.
          </p>
        </div>
      ) : (
        <div style={styles.grid}>
          {batchItems.map((frame) => {
            const frameLayers = frame.customLayers || baseLayers;
            const status = frameStatuses[frame.itemId] || 'idle';
            const errMsg = frameErrors[frame.itemId];
            const isEditing = !!expandedEditIds[frame.itemId];
            const bgTransform = activeTemplate?.background_transform || { scale: 1, x: 0, y: 0 };

            return (
              <div key={frame.itemId} style={styles.card}>
                <div style={styles.cardHeader}>
                  <div style={{ flex: 1, minWidth: 0 }}>
                    <div style={{ display: 'flex', alignItems: 'center', gap: 6, marginBottom: 2, flexWrap: 'wrap' }}>
                      {frame.resultNoConflict ? (
                        <span style={styles.frameNoConflict} role="alert">Conflicting official numbers</span>
                      ) : (
                        <span style={!frame.publicVisible || !frame.resultNo ? styles.frameNoWarning : styles.frameNo} role={!frame.publicVisible || !frame.resultNo ? 'status' : undefined}>
                          {getOfficialResultNumberLabel(
                            { value: frame.resultNo, conflict: false },
                            frame.publicVisible,
                          )}
                        </span>
                      )}
                      <span
                        style={{
                          ...styles.modePill,
                          backgroundColor: frame.publicVisible ? '#DCFCE7' : '#F1F5F9',
                          color: frame.publicVisible ? '#15803D' : '#475569',
                        }}
                      >
                        {frame.publicVisible ? 'Auto-Publish' : 'Draft'}
                      </span>
                      {status !== 'idle' && (
                        <span
                          style={{
                            ...styles.runStatusPill,
                            backgroundColor:
                              status === 'error'
                                ? '#FEE2E2'
                                : status === 'rendering' || status === 'uploading'
                                ? '#EEF2FF'
                                : status === 'pending'
                                ? '#FEF3C7'
                                : '#DCFCE7',
                            color:
                              status === 'error'
                                ? '#B91C1C'
                                : status === 'rendering' || status === 'uploading'
                                ? '#4338CA'
                                : status === 'pending'
                                ? '#92400E'
                                : '#15803D',
                          }}
                        >
                          {status === 'rendering'
                            ? 'Rendering…'
                            : status === 'published'
                            ? 'Published'
                            : status === 'draft'
                            ? 'Draft Saved'
                            : status === 'uploading'
                            ? 'Uploading…'
                            : status === 'pending'
                            ? 'Upload pending'
                            : 'Error'}
                        </span>
                      )}
                    </div>
                    <div style={styles.cardTitle} title={frame.variables.event_name || frame.itemName}>
                      {frame.variables.event_name || frame.itemName}
                    </div>
                  </div>
                  <div style={{ display: 'flex', gap: 4 }}>
                    <button
                      type="button"
                      disabled={isAnyExportBusy}
                      onClick={() =>
                        setExpandedEditIds((prev) => ({
                          ...prev,
                          [frame.itemId]: !prev[frame.itemId],
                        }))
                      }
                      style={styles.smallBtn}
                      title="Quick edit text"
                    >
                      {isEditing ? 'Hide' : 'Text'}
                    </button>
                    <button
                      type="button"
                      disabled={isAnyExportBusy}
                      onClick={() => handleEditSingle(frame)}
                      style={styles.smallBtn}
                      title="Open this frame on full Canvas"
                    >
                      Canvas
                    </button>
                    <button
                      type="button"
                      onClick={() => removeBatchItem(frame.itemId)}
                      disabled={isAnyExportBusy}
                      style={styles.removeBtn}
                      title="Remove frame"
                      aria-label={`Remove ${frame.itemName}`}
                    >
                      ×
                    </button>
                  </div>
                </div>

                {errMsg && (
                  <div style={styles.errorText}>
                    {errMsg}
                    {downloadRecoveries[frame.itemId] && (
                      <button
                        type="button"
                        style={{ ...styles.smallBtn, marginLeft: 8 }}
                        onClick={() => {
                          const recovery = downloadRecoveries[frame.itemId];
                          if (!recovery) return;
                          void deliverExportBlob(recovery.blob, recovery.filename);
                          setDownloadRecoveries((previous) => {
                            const { [frame.itemId]: _removed, ...remaining } = previous;
                            return remaining;
                          });
                        }}
                      >
                        Download image
                      </button>
                    )}
                  </div>
                )}

                <div style={styles.previewWrap}>
                  <OffscreenRenderer
                    key={`preview-${frame.itemId}`}
                    renderKey={`preview-${frame.itemId}`}
                    layers={frameLayers}
                    variables={frame.variables}
                    width={canvasW}
                    height={canvasH}
                    backgroundUrl={activeTemplate?.background_url}
                    backgroundTransform={bgTransform}
                    customFontReferences={customFontReferences}
                    previewScale={previewScale}
                  />
                </div>

                {isEditing && (
                  <div style={styles.inlineForm}>
                    <div style={styles.formRow2}>
                      <div style={{ width: 64 }}>
                        <label style={styles.fieldLabel}>No.</label>
                        <input
                          style={styles.input}
                          disabled={isAnyExportBusy}
                          readOnly
                          aria-label={`Official public result number for ${frame.itemName}`}
                          value={frame.variables.result_no || ''}
                        />
                      </div>
                      <div style={{ flex: 1 }}>
                        <label style={styles.fieldLabel}>Event Name</label>
                        <input
                          style={styles.input}
                          disabled={isAnyExportBusy}
                          value={frame.variables.event_name || ''}
                          onChange={(e) =>
                            updateBatchItemVariables(frame.itemId, { event_name: e.target.value })
                          }
                        />
                      </div>
                    </div>
                    {[1, 2, 3].map((rank) => (
                      <div key={rank} style={styles.formRow2}>
                        <div style={{ flex: 1 }}>
                          <label style={styles.fieldLabel}>Rank {rank} Name</label>
                          <input
                            style={styles.input}
                            disabled={isAnyExportBusy}
                            value={frame.variables[`name_${rank}`] || ''}
                            onChange={(e) =>
                              updateBatchItemVariables(frame.itemId, {
                                [`name_${rank}`]: e.target.value,
                              })
                            }
                          />
                        </div>
                        <div style={{ flex: 1 }}>
                          <label style={styles.fieldLabel}>Unit</label>
                          <input
                            style={styles.input}
                            disabled={isAnyExportBusy}
                            value={frame.variables[`unit_${rank}`] || ''}
                            onChange={(e) =>
                              updateBatchItemVariables(frame.itemId, {
                                [`unit_${rank}`]: e.target.value,
                              })
                            }
                          />
                        </div>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            );
          })}
        </div>
      )}

      {/* Sequential Offscreen Renderer for Media Center Publishing */}
      {isBatchRunning && batchRun && activeRunFrame && (
        <OffscreenRenderer
          key={activeRunFrame.operationId}
          renderKey={activeRunFrame.operationId}
          layers={activeRunFrame.snapshot.layers}
          variables={activeRunFrame.snapshot.variables}
          width={activeRunFrame.snapshot.width}
          height={activeRunFrame.snapshot.height}
          backgroundUrl={activeRunFrame.backgroundUrl}
          backgroundTransform={activeRunFrame.snapshot.backgroundTransform}
          customFontReferences={activeRunFrame.snapshot.customFontReferences}
          onReady={handleBatchCapture}
          onError={handleBatchRenderError}
        />
      )}

      {/* Sequential Offscreen Renderer for Bulk PNG / PDF Export */}
      {bulkExportJob && activeBulkFrame && (
        <OffscreenRenderer
          key={`bulk-export-${bulkExportJob.format}-${bulkExportJob.index}-${activeBulkFrame.itemId}`}
          renderKey={`bulk-export-${bulkExportJob.format}-${bulkExportJob.index}-${activeBulkFrame.itemId}`}
          layers={activeBulkFrame.customLayers || bulkExportJob.baseLayers}
          variables={activeBulkFrame.variables}
          width={bulkExportJob.width}
          height={bulkExportJob.height}
          backgroundUrl={bulkExportJob.backgroundUrl}
          backgroundTransform={bulkExportJob.backgroundTransform}
          customFontReferences={customFontReferences}
          onReady={handleBulkExportCapture}
          onError={handleBulkExportError}
        />
      )}

      {/* Bulk Export Ready Modal (iOS Safari / Mobile Recovery) */}
      {exportModalFiles && exportModalFiles.length > 0 && (
        <div style={styles.modalBackdrop} onClick={() => setExportModalFiles(null)}>
          <div
            style={styles.modalBox}
            onClick={(e) => e.stopPropagation()}
            role="dialog"
            aria-modal="true"
            aria-labelledby="bulk-export-ready-title"
          >
            <div style={styles.modalHeader}>
              <h3 id="bulk-export-ready-title" style={styles.modalTitle}>
                Export Ready ({exportModalFiles.length} {exportModalFiles.length === 1 ? 'file' : 'files'})
              </h3>
              <button
                type="button"
                onClick={() => setExportModalFiles(null)}
                style={styles.modalCloseBtn}
                aria-label="Close export modal"
              >
                <X size={18} />
              </button>
            </div>
            <p style={styles.modalSub}>
              Tap Download or Share to save your exported poster files on this device.
            </p>
            <div style={styles.exportFileList}>
              {exportModalFiles.map((file) => (
                <div key={file.filename} style={styles.exportFileRow}>
                  <div style={{ minWidth: 0, flex: 1 }}>
                    <div style={styles.exportFileName}>{file.filename}</div>
                    <div style={styles.exportFileMeta}>{formatAssetBytes(file.blob.size)}</div>
                  </div>
                  <div style={{ display: 'flex', gap: 6 }}>
                    <a
                      href={file.objectUrl}
                      download={file.filename}
                      style={styles.exportDownloadLink}
                    >
                      <Download size={14} /> Download
                    </a>
                    {typeof navigator !== 'undefined' && typeof navigator.share === 'function' && (
                      <button
                        type="button"
                        onClick={() => void handleShareReadyFile(file)}
                        style={styles.exportShareBtn}
                      >
                        <Share2 size={14} /> Share
                      </button>
                    )}
                  </div>
                </div>
              ))}
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

const styles: Record<string, React.CSSProperties> = {
  container: {
    flex: 1,
    display: 'flex',
    flexDirection: 'column',
    backgroundColor: '#EEF1F5',
    overflowY: 'auto',
    padding: 16,
    gap: 14,
  },
  header: {
    display: 'flex',
    alignItems: 'center',
    justifyContent: 'space-between',
    flexWrap: 'wrap',
    gap: 12,
    padding: '12px 16px',
    backgroundColor: '#FFFFFF',
    borderRadius: 12,
    border: '1px solid #E2E8F0',
  },
  titleRow: {
    display: 'flex',
    alignItems: 'center',
    flexWrap: 'wrap',
    gap: 8,
  },
  title: {
    fontSize: 15,
    fontWeight: 800,
    color: '#0F172A',
  },
  subtitle: {
    fontSize: 12,
    color: '#64748B',
    marginTop: 4,
  },
  statBadgePub: {
    fontSize: 11,
    fontWeight: 700,
    padding: '2px 8px',
    borderRadius: 6,
    backgroundColor: '#DCFCE7',
    color: '#15803D',
  },
  statBadgeDraft: {
    fontSize: 11,
    fontWeight: 700,
    padding: '2px 8px',
    borderRadius: 6,
    backgroundColor: '#F1F5F9',
    color: '#475569',
  },
  headerActions: {
    display: 'flex',
    alignItems: 'center',
    flexWrap: 'wrap',
    gap: 8,
  },
  backBtn: {
    minHeight: 40,
    padding: '8px 14px',
    borderRadius: 8,
    border: '1px solid #CBD5E1',
    backgroundColor: '#FFFFFF',
    color: '#0F172A',
    fontSize: 12,
    fontWeight: 700,
    cursor: 'pointer',
    touchAction: 'manipulation',
  },
  secondaryExportBtn: {
    minHeight: 40,
    display: 'inline-flex',
    alignItems: 'center',
    gap: 6,
    padding: '8px 12px',
    borderRadius: 8,
    border: '1px solid #CBD5E1',
    backgroundColor: '#F8FAFC',
    color: '#0F172A',
    fontSize: 12,
    fontWeight: 700,
    cursor: 'pointer',
    touchAction: 'manipulation',
  },
  generateAllBtn: {
    minHeight: 40,
    padding: '8px 16px',
    borderRadius: 8,
    border: 'none',
    backgroundColor: '#4F46E5',
    color: '#FFFFFF',
    fontSize: 12,
    fontWeight: 700,
    cursor: 'pointer',
    touchAction: 'manipulation',
  },
  errorBanner: {
    display: 'flex',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 10,
    padding: '10px 14px',
    borderRadius: 10,
    backgroundColor: '#FEF2F2',
    border: '1px solid #FECACA',
    color: '#B91C1C',
    fontSize: 13,
    fontWeight: 600,
  },
  dismissBtn: {
    minWidth: 32,
    minHeight: 32,
    display: 'inline-flex',
    alignItems: 'center',
    justifyContent: 'center',
    border: 'none',
    background: 'transparent',
    color: '#B91C1C',
    cursor: 'pointer',
  },
  summaryBanner: {
    padding: '10px 14px',
    borderRadius: 10,
    backgroundColor: '#ECFDF5',
    border: '1px solid #A7F3D0',
    color: '#065F46',
    fontSize: 13,
    fontWeight: 600,
  },
  emptyBox: {
    padding: 40,
    textAlign: 'center',
    backgroundColor: '#FFFFFF',
    borderRadius: 12,
    border: '1px dashed #CBD5E1',
  },
  emptyText: {
    fontSize: 13,
    color: '#475569',
    margin: 0,
  },
  grid: {
    display: 'grid',
    gridTemplateColumns: 'repeat(auto-fit, minmax(min(100%, 280px), 1fr))',
    minWidth: 0,
    gap: 14,
  },
  card: {
    minWidth: 0,
    backgroundColor: '#FFFFFF',
    border: '1px solid #E2E8F0',
    borderRadius: 12,
    padding: 12,
    display: 'flex',
    flexDirection: 'column',
    gap: 10,
  },
  cardHeader: {
    display: 'flex',
    alignItems: 'flex-start',
    justifyContent: 'space-between',
    gap: 8,
  },
  frameNo: {
    fontSize: 11,
    fontWeight: 800,
    color: '#4F46E5',
  },
  frameNoConflict: {
    color: '#B91C1C',
    backgroundColor: '#FEE2E2',
    fontSize: 10,
    fontWeight: 700,
    padding: '2px 6px',
    borderRadius: 4,
  },
  frameNoWarning: {
    color: '#92400E',
    backgroundColor: '#FEF3C7',
    fontSize: 10,
    fontWeight: 700,
    padding: '2px 6px',
    borderRadius: 4,
  },
  modePill: {
    fontSize: 10,
    fontWeight: 700,
    padding: '2px 6px',
    borderRadius: 4,
  },
  runStatusPill: {
    fontSize: 10,
    fontWeight: 700,
    padding: '2px 6px',
    borderRadius: 4,
  },
  cardTitle: {
    fontSize: 13,
    fontWeight: 700,
    color: '#0F172A',
    whiteSpace: 'nowrap',
    overflow: 'hidden',
    textOverflow: 'ellipsis',
  },
  smallBtn: {
    minHeight: 34,
    padding: '4px 10px',
    borderRadius: 6,
    border: '1px solid #CBD5E1',
    backgroundColor: '#F8FAFC',
    color: '#0F172A',
    fontSize: 11,
    fontWeight: 600,
    cursor: 'pointer',
    touchAction: 'manipulation',
  },
  removeBtn: {
    minWidth: 34,
    minHeight: 34,
    padding: '2px 8px',
    borderRadius: 6,
    border: '1px solid #FECACA',
    backgroundColor: '#FEF2F2',
    color: '#DC2626',
    fontSize: 15,
    fontWeight: 700,
    cursor: 'pointer',
    touchAction: 'manipulation',
  },
  errorText: {
    fontSize: 11,
    color: '#B91C1C',
    backgroundColor: '#FEF2F2',
    padding: '6px 8px',
    borderRadius: 6,
  },
  previewWrap: {
    display: 'flex',
    justifyContent: 'center',
    alignItems: 'center',
    padding: 8,
    backgroundColor: '#F1F5F9',
    borderRadius: 8,
  },
  inlineForm: {
    display: 'flex',
    flexDirection: 'column',
    gap: 6,
    paddingTop: 6,
    borderTop: '1px solid #E2E8F0',
  },
  formRow2: {
    display: 'flex',
    gap: 6,
  },
  fieldLabel: {
    display: 'block',
    fontSize: 9,
    fontWeight: 700,
    color: '#64748B',
    textTransform: 'uppercase',
    marginBottom: 2,
  },
  input: {
    width: '100%',
    minHeight: 38,
    padding: '5px 8px',
    borderRadius: 6,
    border: '1px solid #CBD5E1',
    backgroundColor: '#FFFFFF',
    color: '#0F172A',
    fontSize: 12,
    boxSizing: 'border-box',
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
    width: '100%',
    maxWidth: 460,
    maxHeight: '80vh',
    backgroundColor: '#FFFFFF',
    borderRadius: 14,
    padding: 18,
    boxShadow: '0 20px 50px rgba(15, 23, 42, 0.25)',
    display: 'flex',
    flexDirection: 'column',
    gap: 10,
  },
  modalHeader: {
    display: 'flex',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  modalTitle: {
    margin: 0,
    fontSize: 16,
    fontWeight: 700,
    color: '#0F172A',
  },
  modalCloseBtn: {
    minWidth: 40,
    minHeight: 40,
    display: 'inline-flex',
    alignItems: 'center',
    justifyContent: 'center',
    border: 'none',
    background: 'transparent',
    color: '#475569',
    cursor: 'pointer',
  },
  modalSub: {
    margin: 0,
    fontSize: 12,
    color: '#475569',
  },
  exportFileList: {
    display: 'flex',
    flexDirection: 'column',
    gap: 8,
    overflowY: 'auto',
    paddingRight: 2,
  },
  exportFileRow: {
    display: 'flex',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 10,
    padding: 10,
    borderRadius: 10,
    border: '1px solid #E2E8F0',
    backgroundColor: '#F8FAFC',
  },
  exportFileName: {
    fontSize: 12,
    fontWeight: 700,
    color: '#0F172A',
    whiteSpace: 'nowrap',
    overflow: 'hidden',
    textOverflow: 'ellipsis',
  },
  exportFileMeta: {
    fontSize: 11,
    color: '#64748B',
  },
  exportDownloadLink: {
    minHeight: 38,
    display: 'inline-flex',
    alignItems: 'center',
    gap: 5,
    padding: '6px 12px',
    borderRadius: 8,
    backgroundColor: '#4F46E5',
    color: '#FFFFFF',
    fontSize: 12,
    fontWeight: 700,
    textDecoration: 'none',
  },
  exportShareBtn: {
    minHeight: 38,
    display: 'inline-flex',
    alignItems: 'center',
    gap: 5,
    padding: '6px 10px',
    borderRadius: 8,
    border: '1px solid #CBD5E1',
    backgroundColor: '#FFFFFF',
    color: '#0F172A',
    fontSize: 12,
    fontWeight: 700,
    cursor: 'pointer',
  },
};
