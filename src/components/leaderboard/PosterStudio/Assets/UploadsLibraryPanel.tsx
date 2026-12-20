import React, { useMemo, useRef, useState } from 'react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import {
  Check,
  Image as ImageIcon,
  Layers,
  Loader2,
  RefreshCw,
  Sparkles,
  Trash2,
  Upload,
  X,
} from 'lucide-react';
import { useTemplateStore } from '../Stores/templateStore';
import { useLayerStore, type LayerData } from '../Stores/layerStore';
import { useHistoryStore } from '../Stores/historyStore';
import { useResolvedImageUrl } from '../../../../core/hooks/useResolvedImageUrl';
import {
  posterMediaLibraryService,
  type PosterMediaAsset,
  type PosterMediaAssetKind,
} from '../Services/posterMediaLibraryService';
import { MAX_POSTER_ASSET_LABEL, formatAssetBytes } from '../Utils/imageCompressor';

interface UploadsLibraryPanelProps {
  festivalId: string;
  tenantId: string;
}

type FilterKind = 'all' | 'background' | 'icon';

function MediaThumb({
  asset,
  isAppliedBg,
  hasSelectedImageLayer,
  onApplyBackground,
  onAddIcon,
  onSwapSelectedImage,
  onRequestDelete,
  confirmDelete,
  deleting,
  onConfirmDelete,
  onCancelDelete,
}: {
  asset: PosterMediaAsset;
  isAppliedBg: boolean;
  hasSelectedImageLayer: boolean;
  onApplyBackground: (asset: PosterMediaAsset) => void;
  onAddIcon: (asset: PosterMediaAsset) => void;
  onSwapSelectedImage: (asset: PosterMediaAsset) => void;
  onRequestDelete: (id: string) => void;
  confirmDelete: boolean;
  deleting: boolean;
  onConfirmDelete: (asset: PosterMediaAsset) => void;
  onCancelDelete: () => void;
}) {
  const resolvedUrl = useResolvedImageUrl(asset.src);
  const isBg = asset.kind === 'background';

  return (
    <div
      style={{
        ...styles.card,
        borderColor: isAppliedBg ? '#4F46E5' : '#E2E8F0',
        backgroundColor: isAppliedBg ? '#F5F7FF' : '#FFFFFF',
      }}
    >
      <div
        style={{
          ...styles.thumbBox,
          ...(isBg ? styles.bgThumbBox : styles.iconThumbBox),
        }}
      >
        {resolvedUrl ? (
          <img
            src={resolvedUrl}
            alt={asset.label}
            loading="lazy"
            style={{
              width: '100%',
              height: '100%',
              objectFit: isBg ? 'cover' : 'contain',
              padding: isBg ? 0 : 6,
              boxSizing: 'border-box',
              display: 'block',
            }}
          />
        ) : (
          <ImageIcon size={20} color="#94A3B8" />
        )}
        <span style={styles.kindTag}>{isBg ? 'BG' : 'ICON'}</span>
        {isAppliedBg && (
          <span style={styles.activeTag} title="Active canvas background">
            <Check size={11} strokeWidth={3} />
          </span>
        )}
      </div>

      <div style={styles.cardMeta}>
        <div style={styles.cardLabel} title={asset.label}>
          {asset.label}
        </div>
        <div style={styles.cardSub}>
          {formatAssetBytes(asset.fileSize)}
          {asset.contentType.includes('webp')
            ? ' · WebP'
            : asset.contentType.includes('svg')
              ? ' · SVG'
              : ''}
        </div>
      </div>

      {confirmDelete ? (
        <div style={styles.confirmRow}>
          <button
            type="button"
            disabled={deleting}
            onClick={() => onConfirmDelete(asset)}
            style={styles.confirmDangerBtn}
          >
            {deleting ? 'Deleting…' : 'Delete'}
          </button>
          <button
            type="button"
            disabled={deleting}
            onClick={onCancelDelete}
            style={styles.confirmGhostBtn}
          >
            Cancel
          </button>
        </div>
      ) : (
        <div style={styles.cardActions}>
          {isBg ? (
            <button
              type="button"
              onClick={() => onApplyBackground(asset)}
              style={styles.applyBtn}
            >
              {isAppliedBg ? 'Reapply BG' : 'Use BG'}
            </button>
          ) : (
            <>
              <button
                type="button"
                onClick={() => onAddIcon(asset)}
                style={styles.applyBtn}
              >
                + Add
              </button>
              {hasSelectedImageLayer && (
                <button
                  type="button"
                  onClick={() => onSwapSelectedImage(asset)}
                  style={styles.swapBtn}
                  title="Swap selected image with this icon"
                >
                  Swap
                </button>
              )}
            </>
          )}
          <button
            type="button"
            onClick={() => onRequestDelete(asset.id)}
            style={styles.trashBtn}
            aria-label={`Delete ${asset.label}`}
            title="Delete permanently"
          >
            <Trash2 size={14} />
          </button>
        </div>
      )}
    </div>
  );
}

export default function UploadsLibraryPanel({ festivalId, tenantId }: UploadsLibraryPanelProps) {
  const queryClient = useQueryClient();
  const { activeTemplate, updateTemplateMeta } = useTemplateStore();
  const { layers, selectedIds, addLayer, updateLayer, setSelectedIds } = useLayerStore();
  const pushHistory = useHistoryStore((s) => s.push);

  const bgInputRef = useRef<HTMLInputElement>(null);
  const iconInputRef = useRef<HTMLInputElement>(null);
  const abortRef = useRef<AbortController | null>(null);

  const [filter, setFilter] = useState<FilterKind>('all');
  const [uploadingKind, setUploadingKind] = useState<PosterMediaAssetKind | null>(null);
  const [uploadPhase, setUploadPhase] = useState<'preparing' | 'uploading' | null>(null);
  const [uploadProgress, setUploadProgress] = useState<number>(0);
  const [feedback, setFeedback] = useState<{ type: 'ok' | 'err'; text: string } | null>(null);
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);
  const [deletingId, setDeletingId] = useState<string | null>(null);

  const queryKey = useMemo(
    () => ['poster-media-library', tenantId, festivalId] as const,
    [tenantId, festivalId],
  );

  const {
    data: assets = [],
    isLoading,
    refetch,
  } = useQuery({
    queryKey,
    queryFn: () => posterMediaLibraryService.listAssets(tenantId, festivalId),
    enabled: Boolean(tenantId),
    staleTime: 30_000,
  });

  const selectedLayer =
    selectedIds.length === 1 ? layers.find((l) => l.id === selectedIds[0]) || null : null;
  const hasSelectedImageLayer = selectedLayer?.type === 'image';

  const bgCount = assets.filter((a) => a.kind === 'background').length;
  const iconCount = assets.filter((a) => a.kind === 'icon').length;
  const filteredAssets =
    filter === 'all' ? assets : assets.filter((a) => a.kind === filter);

  const canvasW = activeTemplate?.width || 1080;
  const canvasH = activeTemplate?.height || 1080;

  const insertIconOntoCanvas = (asset: PosterMediaAsset) => {
    pushHistory(layers);
    const maxDim = Math.max(asset.width || 260, asset.height || 260, 1);
    const targetMax = Math.round(Math.min(canvasW, canvasH) * 0.3);
    const scale = Math.min(1, targetMax / maxDim);
    const w = Math.max(64, Math.round((asset.width || 260) * scale));
    const h = Math.max(64, Math.round((asset.height || 260) * scale));
    const maxZ = layers.reduce((acc, l) => Math.max(acc, l.zIndex || 0), 0);

    const newLayer: LayerData = {
      id: `image_${Date.now()}`,
      type: 'image',
      version: '1.0',
      name: asset.label,
      x: Math.max(20, Math.round((canvasW - w) / 2)),
      y: Math.max(20, Math.round((canvasH - h) / 2)),
      width: w,
      height: h,
      rotation: 0,
      scaleX: 1,
      scaleY: 1,
      opacity: 1,
      zIndex: maxZ + 1,
      isVisible: true,
      isLocked: false,
      lockProfile: 'editable',
      src: asset.src,
    };
    addLayer(newLayer);
    setSelectedIds([newLayer.id]);
    setFeedback({ type: 'ok', text: `Added "${asset.label}" to the poster.` });
  };

  const applyBackgroundToCanvas = (asset: PosterMediaAsset) => {
    updateTemplateMeta({
      background_url: asset.src,
      background_transform: { scale: 1, x: 0, y: 0, isDraggable: false },
    });
    setFeedback({ type: 'ok', text: `Applied "${asset.label}" as canvas background.` });
  };

  const swapSelectedImage = (asset: PosterMediaAsset) => {
    if (!selectedLayer || selectedLayer.type !== 'image') return;
    pushHistory(layers);
    updateLayer(selectedLayer.id, { src: asset.src, name: asset.label });
    setFeedback({ type: 'ok', text: `Swapped selected image with "${asset.label}".` });
  };

  const handleUpload = async (
    event: React.ChangeEvent<HTMLInputElement>,
    kind: PosterMediaAssetKind,
  ) => {
    const file = event.currentTarget.files?.[0];
    event.currentTarget.value = '';
    if (!file) return;

    const controller = new AbortController();
    abortRef.current = controller;
    setUploadingKind(kind);
    setUploadPhase('preparing');
    setUploadProgress(0);
    setFeedback(null);

    try {
      const { asset, prepared } = await posterMediaLibraryService.uploadAsset(file, kind, {
        tenantId,
        festivalId,
        signal: controller.signal,
        onPhase: setUploadPhase,
        onProgress: setUploadProgress,
      });

      queryClient.setQueryData<PosterMediaAsset[]>(queryKey, (prev = []) => [
        asset,
        ...prev.filter((item) => item.id !== asset.id),
      ]);

      // Apply immediately to canvas for effortless workflow
      if (kind === 'background') {
        applyBackgroundToCanvas(asset);
      } else {
        insertIconOntoCanvas(asset);
      }

      const formatTag = prepared.convertedToWebp
        ? 'WebP'
        : prepared.file.type === 'image/svg+xml'
          ? 'SVG'
          : 'optimized';
      setFeedback({
        type: 'ok',
        text: `Saved "${asset.label}" (${formatAssetBytes(prepared.originalSize)} → ${formatAssetBytes(prepared.preparedSize)} ${formatTag}).`,
      });
    } catch (err: any) {
      if (err?.name === 'AbortError') {
        setFeedback({ type: 'err', text: 'Upload cancelled.' });
      } else {
        setFeedback({
          type: 'err',
          text: err instanceof Error ? err.message : 'Upload failed. Please try again.',
        });
      }
    } finally {
      if (abortRef.current === controller) abortRef.current = null;
      setUploadingKind(null);
      setUploadPhase(null);
      setUploadProgress(0);
    }
  };

  const handleDeleteAsset = async (asset: PosterMediaAsset) => {
    setDeletingId(asset.id);
    setFeedback(null);
    try {
      await posterMediaLibraryService.deleteAsset(asset, tenantId);
      queryClient.setQueryData<PosterMediaAsset[]>(queryKey, (prev = []) =>
        prev.filter((item) => item.id !== asset.id),
      );
      if (activeTemplate?.background_url === asset.src) {
        updateTemplateMeta({ background_url: '' });
      }
      setConfirmDeleteId(null);
      setFeedback({ type: 'ok', text: `Deleted "${asset.label}" from Uploads library.` });
    } catch (err) {
      setFeedback({
        type: 'err',
        text: err instanceof Error ? err.message : 'Could not delete asset.',
      });
    } finally {
      setDeletingId(null);
    }
  };

  const isUploading = uploadingKind !== null;

  return (
    <div data-tour="uploads-panel" style={styles.root}>
      {/* Hidden File Inputs */}
      <input
        ref={bgInputRef}
        type="file"
        accept="image/jpeg,image/png,image/webp,image/gif,image/avif"
        onChange={(e) => handleUpload(e, 'background')}
        style={{ display: 'none' }}
        aria-label="Upload poster background image"
      />
      <input
        ref={iconInputRef}
        type="file"
        accept="image/png,image/webp,image/svg+xml,image/jpeg,image/gif,image/avif"
        onChange={(e) => handleUpload(e, 'icon')}
        style={{ display: 'none' }}
        aria-label="Upload poster icon or logo"
      />

      {/* Upload Actions */}
      <div style={styles.uploadBox}>
        <div style={styles.uploadGrid}>
          <button
            type="button"
            disabled={isUploading}
            onClick={() => bgInputRef.current?.click()}
            style={styles.uploadPrimaryBtn}
          >
            <Upload size={15} />
            <span>Upload Background</span>
          </button>
          <button
            type="button"
            disabled={isUploading}
            onClick={() => iconInputRef.current?.click()}
            style={styles.uploadSecondaryBtn}
          >
            <Sparkles size={15} />
            <span>Upload Icon / Logo</span>
          </button>
        </div>

        <p style={styles.guardrailText}>
          Max {MAX_POSTER_ASSET_LABEL} per file · Auto-compressed to WebP · Transparent PNG &amp; SVG icons keep alpha transparency.
        </p>

        {isUploading && (
          <div style={styles.progressBox}>
            <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 8 }}>
              <span style={{ display: 'inline-flex', alignItems: 'center', gap: 6, fontSize: 12, fontWeight: 600, color: '#1E293B' }}>
                <Loader2 size={14} className="animate-spin" />
                {uploadPhase === 'preparing'
                  ? 'Compressing & converting to WebP…'
                  : `Uploading ${uploadProgress}%…`}
              </span>
              <button
                type="button"
                onClick={() => abortRef.current?.abort()}
                style={styles.cancelLink}
              >
                Cancel
              </button>
            </div>
            <div style={styles.progressTrack}>
              <div
                style={{
                  ...styles.progressFill,
                  width: `${uploadPhase === 'preparing' ? 28 : Math.max(30, uploadProgress)}%`,
                }}
              />
            </div>
          </div>
        )}

        {feedback && (
          <div
            role={feedback.type === 'err' ? 'alert' : 'status'}
            style={{
              ...styles.feedbackBanner,
              backgroundColor: feedback.type === 'ok' ? '#ECFDF5' : '#FEF2F2',
              borderColor: feedback.type === 'ok' ? '#A7F3D0' : '#FECACA',
              color: feedback.type === 'ok' ? '#047857' : '#B91C1C',
            }}
          >
            <span style={{ flex: 1 }}>{feedback.text}</span>
            <button
              type="button"
              onClick={() => setFeedback(null)}
              style={styles.dismissBtn}
              aria-label="Dismiss notification"
            >
              <X size={13} />
            </button>
          </div>
        )}

        {/* Active Background Quick Actions */}
        {activeTemplate?.background_url && (
          <div style={styles.activeBgBar}>
            <span style={{ fontSize: 11.5, fontWeight: 600, color: '#334155', display: 'inline-flex', alignItems: 'center', gap: 5 }}>
              <Layers size={13} color="#4F46E5" /> Canvas Background Active
            </span>
            <div style={{ display: 'flex', gap: 6 }}>
              <button
                type="button"
                onClick={() =>
                  updateTemplateMeta({
                    background_transform: { scale: 1, x: 0, y: 0, isDraggable: false },
                  })
                }
                style={styles.miniActionBtn}
              >
                Reset Position
              </button>
              <button
                type="button"
                onClick={() => updateTemplateMeta({ background_url: '' })}
                style={styles.miniDangerBtn}
              >
                Remove BG
              </button>
            </div>
          </div>
        )}
      </div>

      {/* Filter Bar */}
      <div style={styles.filterRow}>
        <div style={styles.filterGroup} role="tablist" aria-label="Filter saved media">
          {(
            [
              { id: 'all' as const, label: `All (${assets.length})` },
              { id: 'background' as const, label: `Backgrounds (${bgCount})` },
              { id: 'icon' as const, label: `Icons (${iconCount})` },
            ]
          ).map((tab) => {
            const active = filter === tab.id;
            return (
              <button
                key={tab.id}
                type="button"
                role="tab"
                aria-selected={active}
                onClick={() => setFilter(tab.id)}
                style={{
                  ...styles.filterTab,
                  backgroundColor: active ? '#FFFFFF' : 'transparent',
                  color: active ? '#1E293B' : '#64748B',
                  boxShadow: active ? '0 1px 2px rgba(15, 23, 42, 0.08)' : 'none',
                }}
              >
                {tab.label}
              </button>
            );
          })}
        </div>
        <button
          type="button"
          onClick={() => void refetch()}
          style={styles.refreshBtn}
          title="Refresh library"
          aria-label="Refresh saved media library"
        >
          <RefreshCw size={14} />
        </button>
      </div>

      {/* Saved Media Library Grid */}
      <div style={styles.libraryScroll}>
        {isLoading ? (
          <div style={styles.emptyBox}>
            <Loader2 size={20} color="#64748B" className="animate-spin" />
            <span style={styles.emptyText}>Loading saved uploads…</span>
          </div>
        ) : filteredAssets.length === 0 ? (
          <div style={styles.emptyBox}>
            <ImageIcon size={24} color="#94A3B8" />
            <div style={styles.emptyTitle}>
              {filter === 'background'
                ? 'No saved backgrounds yet'
                : filter === 'icon'
                  ? 'No saved icons or logos yet'
                  : 'Your media library is empty'}
            </div>
            <p style={styles.emptyText}>
              Uploaded backgrounds and transparent icons are saved permanently so you can reuse them on any device.
            </p>
          </div>
        ) : (
          <div style={styles.grid}>
            {filteredAssets.map((asset) => (
              <MediaThumb
                key={asset.id}
                asset={asset}
                isAppliedBg={activeTemplate?.background_url === asset.src}
                hasSelectedImageLayer={hasSelectedImageLayer}
                onApplyBackground={applyBackgroundToCanvas}
                onAddIcon={insertIconOntoCanvas}
                onSwapSelectedImage={swapSelectedImage}
                onRequestDelete={(id) => setConfirmDeleteId(id)}
                confirmDelete={confirmDeleteId === asset.id}
                deleting={deletingId === asset.id}
                onConfirmDelete={handleDeleteAsset}
                onCancelDelete={() => setConfirmDeleteId(null)}
              />
            ))}
          </div>
        )}
      </div>
    </div>
  );
}

const styles: Record<string, React.CSSProperties> = {
  root: {
    flex: 1,
    display: 'flex',
    flexDirection: 'column',
    minHeight: 0,
    overflow: 'hidden',
    backgroundColor: '#FFFFFF',
  },
  uploadBox: {
    padding: '12px 14px',
    borderBottom: '1px solid #E2E8F0',
    display: 'flex',
    flexDirection: 'column',
    gap: 10,
  },
  uploadGrid: {
    display: 'grid',
    gridTemplateColumns: '1fr 1fr',
    gap: 8,
  },
  uploadPrimaryBtn: {
    minHeight: 44,
    padding: '10px 10px',
    borderRadius: 10,
    border: 'none',
    backgroundColor: '#4F46E5',
    color: '#FFFFFF',
    fontSize: 12,
    fontWeight: 700,
    cursor: 'pointer',
    display: 'flex',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
  },
  uploadSecondaryBtn: {
    minHeight: 44,
    padding: '10px 10px',
    borderRadius: 10,
    border: '1px solid #CBD5E1',
    backgroundColor: '#F8FAFC',
    color: '#0F172A',
    fontSize: 12,
    fontWeight: 700,
    cursor: 'pointer',
    display: 'flex',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
  },
  guardrailText: {
    margin: 0,
    fontSize: 11,
    color: '#64748B',
    lineHeight: 1.4,
  },
  progressBox: {
    padding: '8px 10px',
    borderRadius: 8,
    backgroundColor: '#F8FAFC',
    border: '1px solid #E2E8F0',
    display: 'flex',
    flexDirection: 'column',
    gap: 6,
  },
  progressTrack: {
    height: 6,
    borderRadius: 99,
    backgroundColor: '#E2E8F0',
    overflow: 'hidden',
  },
  progressFill: {
    height: '100%',
    backgroundColor: '#4F46E5',
    transition: 'width 0.2s ease',
  },
  cancelLink: {
    border: 'none',
    background: 'none',
    color: '#DC2626',
    fontSize: 11,
    fontWeight: 700,
    cursor: 'pointer',
    padding: '4px 6px',
  },
  feedbackBanner: {
    display: 'flex',
    alignItems: 'center',
    gap: 8,
    padding: '8px 10px',
    borderRadius: 8,
    border: '1px solid',
    fontSize: 11.5,
    fontWeight: 600,
    lineHeight: 1.35,
  },
  dismissBtn: {
    border: 'none',
    background: 'none',
    color: 'inherit',
    cursor: 'pointer',
    padding: 4,
    display: 'inline-flex',
    alignItems: 'center',
    justifyContent: 'center',
  },
  activeBgBar: {
    display: 'flex',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 8,
    padding: '8px 10px',
    borderRadius: 8,
    backgroundColor: '#F8FAFC',
    border: '1px solid #E2E8F0',
    flexWrap: 'wrap',
  },
  miniActionBtn: {
    minHeight: 32,
    padding: '4px 8px',
    borderRadius: 6,
    border: '1px solid #CBD5E1',
    backgroundColor: '#FFFFFF',
    color: '#334155',
    fontSize: 11,
    fontWeight: 600,
    cursor: 'pointer',
  },
  miniDangerBtn: {
    minHeight: 32,
    padding: '4px 8px',
    borderRadius: 6,
    border: '1px solid #FECACA',
    backgroundColor: '#FEF2F2',
    color: '#DC2626',
    fontSize: 11,
    fontWeight: 600,
    cursor: 'pointer',
  },
  filterRow: {
    display: 'flex',
    alignItems: 'center',
    gap: 8,
    padding: '10px 14px',
    borderBottom: '1px solid #F1F5F9',
  },
  filterGroup: {
    flex: 1,
    display: 'grid',
    gridTemplateColumns: 'repeat(3, 1fr)',
    backgroundColor: '#F1F5F9',
    borderRadius: 9,
    padding: 3,
    gap: 2,
  },
  filterTab: {
    minHeight: 34,
    border: 'none',
    borderRadius: 7,
    fontSize: 11,
    fontWeight: 700,
    cursor: 'pointer',
    padding: '4px 6px',
    whiteSpace: 'nowrap',
    overflow: 'hidden',
    textOverflow: 'ellipsis',
  },
  refreshBtn: {
    minWidth: 38,
    minHeight: 38,
    borderRadius: 8,
    border: '1px solid #E2E8F0',
    backgroundColor: '#FFFFFF',
    color: '#475569',
    cursor: 'pointer',
    display: 'inline-flex',
    alignItems: 'center',
    justifyContent: 'center',
    flexShrink: 0,
  },
  libraryScroll: {
    flex: 1,
    minHeight: 0,
    overflowY: 'auto',
    padding: '12px 14px 28px',
  },
  grid: {
    display: 'grid',
    gridTemplateColumns: 'repeat(2, minmax(0, 1fr))',
    gap: 10,
  },
  card: {
    borderRadius: 10,
    border: '1.5px solid #E2E8F0',
    overflow: 'hidden',
    display: 'flex',
    flexDirection: 'column',
  },
  thumbBox: {
    position: 'relative',
    width: '100%',
    height: 92,
    display: 'flex',
    alignItems: 'center',
    justifyContent: 'center',
    overflow: 'hidden',
    borderBottom: '1px solid #F1F5F9',
  },
  bgThumbBox: {
    backgroundColor: '#E2E8F0',
  },
  iconThumbBox: {
    // Subtle transparency checkerboard so alpha PNG/WebP/SVG icons stand out clearly
    backgroundColor: '#F8FAFC',
    backgroundImage:
      'linear-gradient(45deg, #E2E8F0 25%, transparent 25%), linear-gradient(-45deg, #E2E8F0 25%, transparent 25%), linear-gradient(45deg, transparent 75%, #E2E8F0 75%), linear-gradient(-45deg, transparent 75%, #E2E8F0 75%)',
    backgroundSize: '14px 14px',
    backgroundPosition: '0 0, 0 7px, 7px -7px, -7px 0',
  },
  kindTag: {
    position: 'absolute',
    top: 6,
    left: 6,
    fontSize: 9.5,
    fontWeight: 800,
    letterSpacing: '0.04em',
    padding: '2px 6px',
    borderRadius: 5,
    backgroundColor: 'rgba(15, 23, 42, 0.72)',
    color: '#FFFFFF',
  },
  activeTag: {
    position: 'absolute',
    top: 6,
    right: 6,
    width: 20,
    height: 20,
    borderRadius: 99,
    backgroundColor: '#4F46E5',
    color: '#FFFFFF',
    display: 'inline-flex',
    alignItems: 'center',
    justifyContent: 'center',
  },
  cardMeta: {
    padding: '7px 8px 4px',
  },
  cardLabel: {
    fontSize: 11.5,
    fontWeight: 700,
    color: '#0F172A',
    whiteSpace: 'nowrap',
    overflow: 'hidden',
    textOverflow: 'ellipsis',
  },
  cardSub: {
    fontSize: 10,
    color: '#64748B',
    marginTop: 1,
  },
  cardActions: {
    display: 'flex',
    alignItems: 'center',
    gap: 4,
    padding: '4px 8px 8px',
  },
  applyBtn: {
    flex: 1,
    minHeight: 36,
    borderRadius: 7,
    border: 'none',
    backgroundColor: '#EEF2FF',
    color: '#3730A3',
    fontSize: 11,
    fontWeight: 700,
    cursor: 'pointer',
    padding: '0 6px',
  },
  swapBtn: {
    minHeight: 36,
    borderRadius: 7,
    border: '1px solid #CBD5E1',
    backgroundColor: '#FFFFFF',
    color: '#334155',
    fontSize: 11,
    fontWeight: 700,
    cursor: 'pointer',
    padding: '0 8px',
  },
  trashBtn: {
    minWidth: 36,
    minHeight: 36,
    borderRadius: 7,
    border: '1px solid #FEE2E2',
    backgroundColor: '#FEF2F2',
    color: '#DC2626',
    cursor: 'pointer',
    display: 'inline-flex',
    alignItems: 'center',
    justifyContent: 'center',
    flexShrink: 0,
  },
  confirmRow: {
    display: 'flex',
    gap: 5,
    padding: '4px 8px 8px',
  },
  confirmDangerBtn: {
    flex: 1,
    minHeight: 36,
    borderRadius: 7,
    border: 'none',
    backgroundColor: '#DC2626',
    color: '#FFFFFF',
    fontSize: 11,
    fontWeight: 700,
    cursor: 'pointer',
  },
  confirmGhostBtn: {
    minHeight: 36,
    borderRadius: 7,
    border: '1px solid #CBD5E1',
    backgroundColor: '#FFFFFF',
    color: '#475569',
    fontSize: 11,
    fontWeight: 600,
    cursor: 'pointer',
    padding: '0 8px',
  },
  emptyBox: {
    padding: '28px 16px',
    borderRadius: 12,
    border: '1px dashed #CBD5E1',
    backgroundColor: '#F8FAFC',
    display: 'flex',
    flexDirection: 'column',
    alignItems: 'center',
    textAlign: 'center',
    gap: 8,
  },
  emptyTitle: {
    fontSize: 13,
    fontWeight: 700,
    color: '#1E293B',
  },
  emptyText: {
    margin: 0,
    fontSize: 11.5,
    color: '#64748B',
    lineHeight: 1.45,
  },
};
