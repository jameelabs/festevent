import React, { useRef, useState } from 'react';
import { useQueryClient } from '@tanstack/react-query';
import {
  AlignCenter,
  AlignLeft,
  AlignRight,
  ArrowDown,
  ArrowLeft,
  ArrowRight,
  ArrowUp,
  Bold,
  Copy,
  Italic,
  RotateCcw,
  Trash2,
  Upload,
  FolderOpen,
} from 'lucide-react';
import { useLayerStore, type LayerData } from '../Stores/layerStore';
import { useHistoryStore } from '../Stores/historyStore';
import { useTemplateStore } from '../Stores/templateStore';
import FontSelect from './fields/FontSelect';
import { posterMediaLibraryService } from '../Services/posterMediaLibraryService';
import { resolveTemplateVariables } from '../Utils/resolver';

interface MinimalLayerInspectorProps {
  layer: LayerData;
  festivalId: string;
  tenantId: string;
  onOpenUploads?: () => void;
  compact?: boolean;
}

const COLOR_SWATCHES = [
  '#0F172A',
  '#FFFFFF',
  '#4F46E5',
  '#0F766E',
  '#DC2626',
  '#D97706',
  '#EAB308',
  '#1D4ED8',
  '#64748B',
];

function detectScript(text: string): 'ml' | 'en' {
  return /[\u0D00-\u0D7F]/.test(text) ? 'ml' : 'en';
}

export default function MinimalLayerInspector({
  layer,
  festivalId,
  tenantId,
  onOpenUploads,
  compact = false,
}: MinimalLayerInspectorProps) {
  const queryClient = useQueryClient();
  const { layers, updateLayer, updateLayerLinked, duplicateLayer, removeLayer } = useLayerStore();
  const pushHistory = useHistoryStore((s) => s.push);
  const { activeTemplate, variables } = useTemplateStore();

  const [nudgeStep, setNudgeStep] = useState<1 | 10>(10);
  const [swapping, setSwapping] = useState(false);
  const [swapError, setSwapError] = useState('');
  const swapInputRef = useRef<HTMLInputElement>(null);

  const canvasW = activeTemplate?.width || 1080;
  const canvasH = activeTemplate?.height || 1080;

  const commit = (patch: Partial<LayerData>, linked = false) => {
    pushHistory(layers);
    if (linked) {
      updateLayerLinked(layer.id, patch);
    } else {
      updateLayer(layer.id, patch);
    }
  };

  const nudge = (dx: number, dy: number) => {
    if (layer.isLocked || layer.lockProfile === 'fully-locked' || layer.lockProfile === 'semi-locked') return;
    commit({
      x: Math.round(layer.x + dx * nudgeStep),
      y: Math.round(layer.y + dy * nudgeStep),
    });
  };

  const centerHorizontal = () => {
    if (layer.isLocked || layer.lockProfile === 'fully-locked') return;
    commit({ x: Math.round((canvasW - layer.width) / 2) });
  };

  const centerVertical = () => {
    if (layer.isLocked || layer.lockProfile === 'fully-locked') return;
    commit({ y: Math.round((canvasH - layer.height) / 2) });
  };

  const handleProportionalSize = (nextWidth: number) => {
    const safeWidth = Math.max(24, Math.min(canvasW * 1.5, Math.round(nextWidth)));
    const ratio = layer.width > 0 ? layer.height / layer.width : 1;
    const safeHeight = Math.max(20, Math.round(safeWidth * ratio));
    commit({ width: safeWidth, height: safeHeight });
  };

  const handleResetTransform = () => {
    const defaultSize = layer.type === 'image' ? Math.round(Math.min(canvasW, canvasH) * 0.28) : layer.width;
    const ratio = layer.width > 0 ? layer.height / layer.width : 1;
    commit({
      rotation: 0,
      scaleX: 1,
      scaleY: 1,
      opacity: 1,
      ...(layer.type === 'image'
        ? {
            width: defaultSize,
            height: Math.max(24, Math.round(defaultSize * ratio)),
            x: Math.round((canvasW - defaultSize) / 2),
            y: Math.round((canvasH - Math.round(defaultSize * ratio)) / 2),
          }
        : {}),
    });
  };

  const handleSwapFile = async (event: React.ChangeEvent<HTMLInputElement>) => {
    const file = event.currentTarget.files?.[0];
    event.currentTarget.value = '';
    if (!file) return;
    setSwapError('');
    setSwapping(true);
    try {
      const { asset } = await posterMediaLibraryService.uploadAsset(file, 'icon', {
        tenantId,
        festivalId,
      });
      queryClient.invalidateQueries({ queryKey: ['poster-media-library', tenantId, festivalId] });
      commit({ src: asset.src, name: asset.label });
    } catch (err) {
      setSwapError(err instanceof Error ? err.message : 'Could not swap image.');
    } finally {
      setSwapping(false);
    }
  };

  const isText = layer.type === 'text';
  const isImage = layer.type === 'image';
  const isShape = layer.type === 'shape';

  const isBold = (layer.fontWeight ?? 600) >= 700;
  const isItalic = (layer.fontStyle ?? '').includes('italic');
  const resolvedText = isText ? resolveTemplateVariables(layer.text, variables) : '';
  const detectedScript = detectScript(resolvedText || layer.text || '');

  return (
    <div data-tour="layer-inspector" style={{ ...styles.root, padding: compact ? '10px 12px 18px' : '12px 14px 24px' }}>
      {/* Header strip */}
      <div style={styles.layerBar}>
        <div style={{ minWidth: 0, flex: 1 }}>
          <div style={styles.layerName}>{layer.name || (isText ? 'Text Layer' : isImage ? 'Image / Icon' : 'Element')}</div>
          <div style={styles.layerCoords}>
            X {Math.round(layer.x)} · Y {Math.round(layer.y)} · {Math.round(layer.width)}×{Math.round(layer.height)}
          </div>
        </div>
        <div style={{ display: 'flex', gap: 6 }}>
          <button
            type="button"
            onClick={() => {
              pushHistory(layers);
              duplicateLayer(layer.id);
            }}
            style={styles.iconBtn}
            title="Duplicate"
            aria-label="Duplicate selected layer"
          >
            <Copy size={16} />
          </button>
          <button
            type="button"
            onClick={() => {
              pushHistory(layers);
              removeLayer(layer.id);
            }}
            style={styles.dangerIconBtn}
            title="Delete"
            aria-label="Delete selected layer"
          >
            <Trash2 size={16} />
          </button>
        </div>
      </div>

      {/* TEXT CONTROLS */}
      {isText && (
        <>
          <div style={styles.section}>
            <label style={styles.label} htmlFor={`layer-text-${layer.id}`}>
              Text Content
            </label>
            <textarea
              id={`layer-text-${layer.id}`}
              rows={2}
              value={layer.text ?? ''}
              onChange={(e) => commit({ text: e.target.value })}
              placeholder="Enter text or {event_name}, {name_1}..."
              style={styles.textarea}
            />
          </div>

          <div style={styles.section}>
            <FontSelect
              label="Font Family"
              value={layer.fontFamily || 'Outfit'}
              onChange={(fontFamily) => commit({ fontFamily }, true)}
              script={detectedScript}
            />
          </div>

          <div style={styles.section}>
            <div style={styles.sliderHeader}>
              <span style={styles.label}>Font Size</span>
              <span style={styles.valueBadge}>{Math.round(layer.fontSize ?? 32)} px</span>
            </div>
            <div style={styles.stepperRow}>
              <button
                type="button"
                onClick={() => commit({ fontSize: Math.max(10, (layer.fontSize ?? 32) - 2) }, true)}
                style={styles.stepBtn}
                aria-label="Decrease font size"
              >
                −
              </button>
              <input
                type="range"
                min={10}
                max={180}
                step={1}
                value={Math.round(layer.fontSize ?? 32)}
                onChange={(e) => commit({ fontSize: Number(e.target.value) }, true)}
                style={styles.range}
                aria-label="Font size"
              />
              <button
                type="button"
                onClick={() => commit({ fontSize: Math.min(200, (layer.fontSize ?? 32) + 2) }, true)}
                style={styles.stepBtn}
                aria-label="Increase font size"
              >
                +
              </button>
            </div>
          </div>

          {/* Style & Alignment */}
          <div style={styles.section}>
            <span style={styles.label}>Style &amp; Alignment</span>
            <div style={styles.toolRow}>
              <button
                type="button"
                aria-pressed={isBold}
                onClick={() => commit({ fontWeight: isBold ? 400 : 700 }, true)}
                style={{
                  ...styles.toggleBtn,
                  ...(isBold ? styles.toggleBtnActive : {}),
                }}
                title="Bold"
                aria-label="Toggle bold"
              >
                <Bold size={16} />
              </button>
              <button
                type="button"
                aria-pressed={isItalic}
                onClick={() => commit({ fontStyle: isItalic ? 'normal' : 'italic' }, true)}
                style={{
                  ...styles.toggleBtn,
                  ...(isItalic ? styles.toggleBtnActive : {}),
                }}
                title="Italic"
                aria-label="Toggle italic"
              >
                <Italic size={16} />
              </button>
              <span style={styles.toolDivider} />
              {(
                [
                  { id: 'left' as const, Icon: AlignLeft, label: 'Align left' },
                  { id: 'center' as const, Icon: AlignCenter, label: 'Align center' },
                  { id: 'right' as const, Icon: AlignRight, label: 'Align right' },
                ]
              ).map(({ id, Icon, label }) => {
                const active = (layer.align || 'left') === id;
                return (
                  <button
                    key={id}
                    type="button"
                    aria-pressed={active}
                    onClick={() => commit({ align: id }, true)}
                    style={{
                      ...styles.toggleBtn,
                      ...(active ? styles.toggleBtnActive : {}),
                    }}
                    title={label}
                    aria-label={label}
                  >
                    <Icon size={16} />
                  </button>
                );
              })}
            </div>
          </div>

          {/* Color */}
          <div style={styles.section}>
            <div style={styles.sliderHeader}>
              <span style={styles.label}>Text Color</span>
              <input
                type="color"
                value={/^#[0-9a-f]{6}$/i.test(layer.fill || '') ? layer.fill : '#0F172A'}
                onChange={(e) => commit({ fill: e.target.value }, true)}
                aria-label="Pick custom text color"
                style={styles.colorPicker}
              />
            </div>
            <div style={styles.swatchRow}>
              {COLOR_SWATCHES.map((hex) => (
                <button
                  key={hex}
                  type="button"
                  onClick={() => commit({ fill: hex }, true)}
                  aria-label={`Set text color ${hex}`}
                  style={{
                    ...styles.swatch,
                    backgroundColor: hex,
                    outline:
                      (layer.fill || '').toLowerCase() === hex.toLowerCase()
                        ? '2px solid #4F46E5'
                        : '1px solid #CBD5E1',
                    outlineOffset: 2,
                  }}
                />
              ))}
            </div>
          </div>
        </>
      )}

      {/* IMAGE / ICON CONTROLS */}
      {isImage && (
        <div style={styles.section}>
          <span style={styles.label}>Image / Icon</span>
          <input
            ref={swapInputRef}
            type="file"
            accept="image/png,image/webp,image/svg+xml,image/jpeg,image/gif,image/avif"
            onChange={handleSwapFile}
            style={{ display: 'none' }}
            aria-label="Upload replacement image or icon"
          />
          <div style={styles.twoCol}>
            <button
              type="button"
              disabled={swapping}
              onClick={() => swapInputRef.current?.click()}
              style={styles.actionBtnPrimary}
            >
              <Upload size={15} />
              <span>{swapping ? 'Uploading…' : 'Upload / Swap'}</span>
            </button>
            {onOpenUploads && (
              <button
                type="button"
                onClick={onOpenUploads}
                style={styles.actionBtnSecondary}
              >
                <FolderOpen size={15} />
                <span>From Library</span>
              </button>
            )}
          </div>
          {swapError && (
            <div role="alert" style={styles.errorText}>
              {swapError}
            </div>
          )}
        </div>
      )}

      {/* SHAPE COLOR */}
      {isShape && (
        <div style={styles.section}>
          <div style={styles.sliderHeader}>
            <span style={styles.label}>Fill Color</span>
            <input
              type="color"
              value={/^#[0-9a-f]{6}$/i.test(layer.fill || '') ? layer.fill : '#4F46E5'}
              onChange={(e) => commit({ fill: e.target.value })}
              aria-label="Pick shape fill color"
              style={styles.colorPicker}
            />
          </div>
          <div style={styles.swatchRow}>
            {COLOR_SWATCHES.map((hex) => (
              <button
                key={hex}
                type="button"
                onClick={() => commit({ fill: hex })}
                aria-label={`Set fill color ${hex}`}
                style={{
                  ...styles.swatch,
                  backgroundColor: hex,
                  outline:
                    (layer.fill || '').toLowerCase() === hex.toLowerCase()
                      ? '2px solid #4F46E5'
                      : '1px solid #CBD5E1',
                  outlineOffset: 2,
                }}
              />
            ))}
          </div>
        </div>
      )}

      {/* SIZE SLIDER (Images & Shapes — avoids fighting tiny corner handles on mobile!) */}
      {(isImage || isShape) && (
        <div style={styles.section}>
          <div style={styles.sliderHeader}>
            <span style={styles.label}>Size (Width)</span>
            <span style={styles.valueBadge}>{Math.round(layer.width)} px</span>
          </div>
          <div style={styles.stepperRow}>
            <button
              type="button"
              onClick={() => handleProportionalSize(layer.width - 20)}
              style={styles.stepBtn}
              aria-label="Decrease size"
            >
              −
            </button>
            <input
              type="range"
              min={32}
              max={Math.round(canvasW)}
              step={2}
              value={Math.min(Math.round(canvasW), Math.max(32, Math.round(layer.width)))}
              onChange={(e) => handleProportionalSize(Number(e.target.value))}
              style={styles.range}
              aria-label="Element size"
            />
            <button
              type="button"
              onClick={() => handleProportionalSize(layer.width + 20)}
              style={styles.stepBtn}
              aria-label="Increase size"
            >
              +
            </button>
          </div>
        </div>
      )}

      {/* OPACITY */}
      <div style={styles.section}>
        <div style={styles.sliderHeader}>
          <span style={styles.label}>Opacity</span>
          <span style={styles.valueBadge}>{Math.round((layer.opacity ?? 1) * 100)}%</span>
        </div>
        <input
          type="range"
          min={0.05}
          max={1}
          step={0.01}
          value={layer.opacity ?? 1}
          onChange={(e) => commit({ opacity: Number(e.target.value) })}
          style={styles.range}
          aria-label="Opacity"
        />
      </div>

      {/* POSITION & DIRECTIONAL NUDGE PAD (Essential for Mobile Touch Precision) */}
      <div style={styles.section}>
        <div style={styles.sliderHeader}>
          <span style={styles.label}>Position &amp; Nudge</span>
          <div style={styles.stepPillGroup}>
            {([1, 10] as const).map((step) => (
              <button
                key={step}
                type="button"
                onClick={() => setNudgeStep(step)}
                style={{
                  ...styles.stepPill,
                  backgroundColor: nudgeStep === step ? '#4F46E5' : '#F1F5F9',
                  color: nudgeStep === step ? '#FFFFFF' : '#475569',
                }}
              >
                {step}px
              </button>
            ))}
          </div>
        </div>

        <div style={styles.nudgeRow}>
          <button
            type="button"
            onClick={() => nudge(-1, 0)}
            style={styles.nudgeBtn}
            aria-label={`Move left by ${nudgeStep} pixels`}
          >
            <ArrowLeft size={18} />
          </button>
          <button
            type="button"
            onClick={() => nudge(0, -1)}
            style={styles.nudgeBtn}
            aria-label={`Move up by ${nudgeStep} pixels`}
          >
            <ArrowUp size={18} />
          </button>
          <button
            type="button"
            onClick={() => nudge(0, 1)}
            style={styles.nudgeBtn}
            aria-label={`Move down by ${nudgeStep} pixels`}
          >
            <ArrowDown size={18} />
          </button>
          <button
            type="button"
            onClick={() => nudge(1, 0)}
            style={styles.nudgeBtn}
            aria-label={`Move right by ${nudgeStep} pixels`}
          >
            <ArrowRight size={18} />
          </button>
        </div>

        <div style={styles.quickPosRow}>
          <button type="button" onClick={centerHorizontal} style={styles.quickPosBtn}>
            Center H
          </button>
          <button type="button" onClick={centerVertical} style={styles.quickPosBtn}>
            Center V
          </button>
          <button type="button" onClick={handleResetTransform} style={styles.quickPosBtn}>
            <RotateCcw size={13} /> Reset
          </button>
        </div>
      </div>
    </div>
  );
}

const styles: Record<string, React.CSSProperties> = {
  root: {
    display: 'flex',
    flexDirection: 'column',
    gap: 14,
    backgroundColor: '#FFFFFF',
  },
  layerBar: {
    display: 'flex',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 8,
    paddingBottom: 10,
    borderBottom: '1px solid #E2E8F0',
  },
  layerName: {
    fontSize: 13.5,
    fontWeight: 700,
    color: '#0F172A',
    whiteSpace: 'nowrap',
    overflow: 'hidden',
    textOverflow: 'ellipsis',
  },
  layerCoords: {
    fontSize: 11,
    color: '#64748B',
    fontVariantNumeric: 'tabular-nums',
    marginTop: 2,
  },
  iconBtn: {
    minWidth: 44,
    minHeight: 44,
    borderRadius: 10,
    border: '1px solid #E2E8F0',
    backgroundColor: '#F8FAFC',
    color: '#334155',
    cursor: 'pointer',
    display: 'inline-flex',
    alignItems: 'center',
    justifyContent: 'center',
  },
  dangerIconBtn: {
    minWidth: 44,
    minHeight: 44,
    borderRadius: 10,
    border: '1px solid #FECACA',
    backgroundColor: '#FEF2F2',
    color: '#DC2626',
    cursor: 'pointer',
    display: 'inline-flex',
    alignItems: 'center',
    justifyContent: 'center',
  },
  section: {
    display: 'flex',
    flexDirection: 'column',
    gap: 7,
  },
  label: {
    fontSize: 11,
    fontWeight: 700,
    color: '#475569',
    textTransform: 'uppercase',
    letterSpacing: '0.05em',
  },
  textarea: {
    width: '100%',
    boxSizing: 'border-box',
    padding: '10px 12px',
    borderRadius: 10,
    border: '1px solid #CBD5E1',
    backgroundColor: '#F8FAFC',
    color: '#0F172A',
    fontSize: 13.5,
    fontFamily: 'inherit',
    resize: 'vertical',
    outline: 'none',
  },
  sliderHeader: {
    display: 'flex',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 8,
  },
  valueBadge: {
    fontSize: 11.5,
    fontWeight: 700,
    color: '#0F172A',
    fontVariantNumeric: 'tabular-nums',
  },
  stepperRow: {
    display: 'flex',
    alignItems: 'center',
    gap: 8,
  },
  stepBtn: {
    minWidth: 44,
    minHeight: 44,
    borderRadius: 10,
    border: '1px solid #CBD5E1',
    backgroundColor: '#FFFFFF',
    color: '#0F172A',
    fontSize: 18,
    fontWeight: 700,
    cursor: 'pointer',
    display: 'inline-flex',
    alignItems: 'center',
    justifyContent: 'center',
    flexShrink: 0,
  },
  range: {
    flex: 1,
    accentColor: '#4F46E5',
    height: 28,
    cursor: 'pointer',
  },
  toolRow: {
    display: 'flex',
    alignItems: 'center',
    gap: 6,
  },
  toolDivider: {
    width: 1,
    height: 24,
    backgroundColor: '#E2E8F0',
    margin: '0 2px',
  },
  toggleBtn: {
    flex: 1,
    minWidth: 44,
    minHeight: 44,
    borderRadius: 10,
    border: '1px solid #E2E8F0',
    backgroundColor: '#F8FAFC',
    color: '#334155',
    cursor: 'pointer',
    display: 'inline-flex',
    alignItems: 'center',
    justifyContent: 'center',
  },
  toggleBtnActive: {
    borderColor: '#4F46E5',
    backgroundColor: '#EEF2FF',
    color: '#4F46E5',
  },
  colorPicker: {
    width: 34,
    height: 30,
    border: '1px solid #CBD5E1',
    borderRadius: 7,
    padding: 2,
    backgroundColor: '#FFFFFF',
    cursor: 'pointer',
  },
  swatchRow: {
    display: 'flex',
    flexWrap: 'wrap',
    gap: 9,
    padding: '2px 0',
  },
  swatch: {
    width: 28,
    height: 28,
    borderRadius: 99,
    border: 'none',
    cursor: 'pointer',
    padding: 0,
  },
  twoCol: {
    display: 'grid',
    gridTemplateColumns: '1fr 1fr',
    gap: 8,
  },
  actionBtnPrimary: {
    minHeight: 44,
    borderRadius: 10,
    border: 'none',
    backgroundColor: '#4F46E5',
    color: '#FFFFFF',
    fontSize: 12,
    fontWeight: 700,
    cursor: 'pointer',
    display: 'inline-flex',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
  },
  actionBtnSecondary: {
    minHeight: 44,
    borderRadius: 10,
    border: '1px solid #CBD5E1',
    backgroundColor: '#F8FAFC',
    color: '#0F172A',
    fontSize: 12,
    fontWeight: 700,
    cursor: 'pointer',
    display: 'inline-flex',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
  },
  errorText: {
    fontSize: 11.5,
    color: '#B91C1C',
    backgroundColor: '#FEF2F2',
    border: '1px solid #FECACA',
    borderRadius: 8,
    padding: '7px 10px',
    fontWeight: 600,
  },
  stepPillGroup: {
    display: 'inline-flex',
    gap: 4,
  },
  stepPill: {
    minHeight: 30,
    padding: '0 10px',
    borderRadius: 7,
    border: 'none',
    fontSize: 11,
    fontWeight: 700,
    cursor: 'pointer',
  },
  nudgeRow: {
    display: 'grid',
    gridTemplateColumns: 'repeat(4, 1fr)',
    gap: 8,
  },
  nudgeBtn: {
    minHeight: 44,
    borderRadius: 10,
    border: '1px solid #CBD5E1',
    backgroundColor: '#F8FAFC',
    color: '#0F172A',
    cursor: 'pointer',
    display: 'inline-flex',
    alignItems: 'center',
    justifyContent: 'center',
  },
  quickPosRow: {
    display: 'grid',
    gridTemplateColumns: 'repeat(3, 1fr)',
    gap: 6,
  },
  quickPosBtn: {
    minHeight: 40,
    borderRadius: 9,
    border: '1px solid #E2E8F0',
    backgroundColor: '#FFFFFF',
    color: '#334155',
    fontSize: 11.5,
    fontWeight: 600,
    cursor: 'pointer',
    display: 'inline-flex',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 5,
  },
};
