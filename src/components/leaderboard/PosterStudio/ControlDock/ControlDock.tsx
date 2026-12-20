import { coreColor } from '@/constants/coreTheme';
import React, { useState } from 'react';
import { useLayerStore } from '../Stores/layerStore';
import { useTemplateStore } from '../Stores/templateStore';
import { useHistoryStore } from '../Stores/historyStore';
import TransformBlock from '../Properties/TransformBlock';
import TypographyBlock from '../Properties/TypographyBlock';
import EffectsBlock from '../Properties/EffectsBlock';
import ShapeStyleBlock from '../Properties/ShapeStyleBlock';
import CanvasSizeBlock from '../Properties/CanvasSizeBlock';
import FontManagerPanel from '../Properties/FontManagerPanel';
import VariableBindingPanel from '../Variables/VariableBindingPanel';
import LayersPanel from '../Layers/LayersPanel';
import BackgroundBlock from '../Properties/BackgroundBlock';
import PublishedResultsPanel from '../Results/PublishedResultsPanel';
import TemplatesPanel from '../Templates/TemplatesPanel';
import AssetsPanel from '../Assets/AssetsPanel';
import { Type, Upload } from 'lucide-react';

interface ControlDockProps {
  activePanel: 'templates' | 'text' | 'assets' | 'layers' | 'background' | 'results' | 'properties' | null;
  onClose: () => void;
  festivalId: string;
  tenantId: string;
  currentTemplateId: string;
  setCurrentTemplateId: (id: string) => void;
  setShowCreateModal: (show: boolean) => void;
  mobile?: boolean;
}

const TEXT_STYLE_PRESETS = [
  {
    id: 'script-header',
    label: 'Add Script Title',
    preview: 'Result',
    fontFamily: 'Great Vibes',
    fontSize: 92,
    fontWeight: 400,
    fill: '#F7E117',
    width: 440,
    height: 116,
  },
  {
    id: 'display-heading',
    label: 'Add Bold Heading',
    preview: 'Pencil Drawing',
    fontFamily: 'Audiowide',
    fontSize: 54,
    fontWeight: 700,
    fill: '#FFFFFF',
    width: 580,
    height: 80,
  },
  {
    id: 'winner-name',
    label: 'Add Winner Name',
    preview: 'Abdul Salam Yaseen',
    fontFamily: 'Righteous',
    fontSize: 38,
    fontWeight: 500,
    fill: '#F7E117',
    width: 540,
    height: 54,
  },
  {
    id: 'body-copy',
    label: 'Add Subtitle / Venue',
    preview: 'Festival Venue & Date',
    fontFamily: 'Quicksand',
    fontSize: 28,
    fontWeight: 600,
    fill: '#E6EEF9',
    width: 520,
    height: 44,
  },
  {
    id: 'malayalam-text',
    label: 'Add Malayalam Text',
    preview: 'കലോത്സവം ഫലം',
    fontFamily: 'Noto Sans Malayalam',
    fontSize: 40,
    fontWeight: 700,
    fill: '#FFFFFF',
    width: 540,
    height: 62,
  },
] as const;

export default function ControlDock({
  activePanel,
  onClose,
  festivalId,
  tenantId,
  currentTemplateId,
  setCurrentTemplateId,
  setShowCreateModal,
  mobile = false,
}: ControlDockProps) {
  const { selectedIds, layers, updateLayer } = useLayerStore();
  const { variables, activeTemplate } = useTemplateStore();
  const selectedLayer = selectedIds.length === 1 ? layers.find((l) => l.id === selectedIds[0]) : null;
  const closeButtonRef = React.useRef<HTMLButtonElement>(null);
  const [showFontManager, setShowFontManager] = useState(false);

  React.useEffect(() => {
    if (!mobile || typeof document === 'undefined') return;
    const previousFocus = document.activeElement instanceof HTMLElement ? document.activeElement : null;
    closeButtonRef.current?.focus();
    return () => previousFocus?.focus();
  }, [mobile]);

  if (!activePanel) return null;

  const addStyledTextBox = (preset: {
    label: string;
    preview: string;
    fontFamily: string;
    fontSize: number;
    fontWeight: number;
    fill: string;
    width: number;
    height: number;
  }) => {
    const { addLayer, layers: ls, setSelectedIds } = useLayerStore.getState();
    useHistoryStore.getState().push(ls);
    const canvasW = activeTemplate?.width || 1080;
    const canvasH = activeTemplate?.height || 1440;
    const newId = `layer_text_${Date.now()}`;
    const boxW = Math.min(preset.width, Math.round(canvasW * 0.8));
    addLayer({
      id: newId,
      type: 'text',
      version: '1.0',
      name: preset.preview,
      text: preset.preview,
      x: Math.max(24, Math.round((canvasW - boxW) / 2)),
      y: Math.max(24, Math.round((canvasH - preset.height) / 2)),
      width: boxW,
      height: preset.height,
      rotation: 0,
      scaleX: 1,
      scaleY: 1,
      opacity: 1,
      fontSize: preset.fontSize,
      fontFamily: preset.fontFamily,
      fontWeight: preset.fontWeight,
      fill: preset.fill,
      align: 'left',
      lineHeight: 1.2,
      letterSpacing: 0,
      zIndex: ls.length > 0 ? Math.max(...ls.map((l) => l.zIndex)) + 1 : 1,
      isVisible: true,
      isLocked: false,
      lockProfile: 'editable',
    });
    setSelectedIds([newId]);
  };

  const handleSelectCustomFont = (family: string) => {
    if (selectedLayer && selectedLayer.type === 'text') {
      useHistoryStore.getState().push(useLayerStore.getState().layers);
      updateLayer(selectedLayer.id, { fontFamily: family });
    } else {
      addStyledTextBox({
        label: family,
        preview: family,
        fontFamily: family,
        fontSize: 48,
        fontWeight: 700,
        fill: '#FFFFFF',
        width: 520,
        height: 68,
      });
    }
    setShowFontManager(false);
  };

  return (
    <>
      <div
        style={{ ...styles.dockContainer, ...(mobile ? styles.mobileDockContainer : {}) }}
        role={mobile ? 'dialog' : undefined}
        aria-modal={mobile ? false : undefined}
        aria-labelledby={mobile ? 'poster-studio-mobile-panel-title' : undefined}
      >
        <div style={styles.dockHeader}>
          <h3 id={mobile ? 'poster-studio-mobile-panel-title' : undefined} style={styles.dockTitle}>
            {getPanelTitle(activePanel)}
          </h3>
          <button ref={closeButtonRef} onClick={onClose} style={styles.closeBtn} title="Close Panel" aria-label="Close panel">
            ×
          </button>
        </div>
        <div style={styles.dockContent}>
          {activePanel === 'text' && (
            <div style={{ padding: 14, display: 'flex', flexDirection: 'column', gap: 12 }}>
              <button
                type="button"
                onClick={() =>
                  addStyledTextBox({
                    label: 'New Text',
                    preview: 'New Text',
                    fontFamily: 'Outfit',
                    fontSize: 40,
                    fontWeight: 700,
                    fill: '#FFFFFF',
                    width: 420,
                    height: 58,
                  })
                }
                style={styles.ctaBtn}
              >
                + Add a text box
              </button>

              <div style={styles.customFontCard}>
                <div style={{ display: 'flex', alignItems: 'center', gap: 6, marginBottom: 6 }}>
                  <Type size={14} color="#0284C7" />
                  <span style={{ fontSize: 12, fontWeight: 700, color: '#0F172A' }}>
                    Custom Fonts (.ttf, .otf, .woff2)
                  </span>
                </div>
                <p style={{ margin: '0 0 10px', fontSize: 11, color: '#475569', lineHeight: 1.45 }}>
                  Upload custom English or Malayalam fonts and apply them immediately to any poster text.
                </p>
                <button
                  type="button"
                  onClick={() => setShowFontManager(true)}
                  style={styles.uploadFontBtn}
                >
                  <Upload size={13} /> Upload / Manage Custom Fonts
                </button>
              </div>

              <div style={{ fontSize: 10, fontWeight: 700, color: '#94A3B8', letterSpacing: '0.07em' }}>
                POSTER TEXT STYLES
              </div>
              <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
                {TEXT_STYLE_PRESETS.map((preset) => (
                  <button
                    key={preset.id}
                    type="button"
                    onClick={() => addStyledTextBox(preset)}
                    style={styles.textPresetBtn}
                  >
                    <span
                      style={{
                        fontFamily: preset.fontFamily,
                        color: preset.fill,
                        fontSize: preset.id === 'script-header' ? 24 : 16,
                        fontWeight: preset.fontWeight,
                        lineHeight: 1.2,
                      }}
                    >
                      {preset.preview}
                    </span>
                    <span style={{ fontSize: 10, color: '#94A3B8' }}>
                      {preset.label} · {preset.fontFamily}
                    </span>
                  </button>
                ))}
              </div>
            </div>
          )}

          {activePanel === 'properties' && selectedLayer && (
            <div style={{ display: 'flex', flexDirection: 'column', gap: 1 }}>
              {selectedLayer.type === 'text' && <TypographyBlock layer={selectedLayer} />}
              {(selectedLayer.type === 'shape' || selectedLayer.type === 'image') && (
                <ShapeStyleBlock layer={selectedLayer} festivalId={festivalId} tenantId={tenantId} />
              )}
              <TransformBlock layer={selectedLayer} />
              <EffectsBlock layer={selectedLayer} />
              {selectedLayer.type === 'text' && <VariableBindingPanel variables={variables} />}
            </div>
          )}

          {activePanel === 'properties' && !selectedLayer && (
            <div style={{ padding: 16, color: coreColor('#94A3B8', 'textSubtle'), fontSize: 13 }}>
              Select a text box, shape, graphic, or image on the canvas to edit its style and position.
            </div>
          )}

          {activePanel === 'layers' && <LayersPanel />}

          {activePanel === 'background' && (
            <div style={{ display: 'flex', flexDirection: 'column' }}>
              <CanvasSizeBlock />
              <div style={{ padding: 16 }}>
                <BackgroundBlock festivalId={festivalId} tenantId={tenantId} />
              </div>
            </div>
          )}

          {activePanel === 'results' && (
            <PublishedResultsPanel festivalId={festivalId} tenantId={tenantId} />
          )}

          {activePanel === 'templates' && (
            <TemplatesPanel
              festivalId={festivalId}
              tenantId={tenantId}
              currentTemplateId={currentTemplateId}
              onSelectTemplate={setCurrentTemplateId}
              onCreateNew={() => setShowCreateModal(true)}
            />
          )}

          {activePanel === 'assets' && (
            <AssetsPanel festivalId={festivalId} tenantId={tenantId} />
          )}
        </div>
      </div>

      {showFontManager && (
        <FontManagerPanel
          onClose={() => setShowFontManager(false)}
          onUploadSuccess={() => {}}
          onSelectFont={handleSelectCustomFont}
        />
      )}
    </>
  );
}

function getPanelTitle(panel: string) {
  switch (panel) {
    case 'templates': return 'Templates';
    case 'text': return 'Text & Fonts';
    case 'assets': return 'Elements & Images';
    case 'layers': return 'Layers';
    case 'background': return 'Canvas & Background';
    case 'results': return 'Results';
    case 'properties': return 'Properties';
    default: return 'Settings';
  }
}

const styles: Record<string, React.CSSProperties> = {
  dockContainer: {
    width: 340,
    flexShrink: 0,
    backgroundColor: coreColor('#171717', 'surfaceStrong'),
    borderLeft: `1px solid ${coreColor('#2a2a2a', 'border')}`,
    display: 'flex',
    flexDirection: 'column',
    zIndex: 30,
  },
  dockHeader: {
    display: 'flex',
    alignItems: 'center',
    justifyContent: 'space-between',
    padding: '12px 16px',
    borderBottom: `1px solid ${coreColor('#2a2a2a', 'border')}`,
  },
  dockTitle: {
    fontSize: 13,
    fontWeight: 700,
    color: coreColor('#E2E8F0', 'text'),
    margin: 0,
    textTransform: 'uppercase',
    letterSpacing: '0.5px',
  },
  closeBtn: {
    background: 'none',
    border: 'none',
    color: coreColor('#94A3B8', 'textSubtle'),
    fontSize: 20,
    cursor: 'pointer',
    padding: '0 4px',
    lineHeight: 1,
  },
  dockContent: {
    flex: 1,
    overflowY: 'auto',
    display: 'flex',
    flexDirection: 'column',
  },
  mobileDockContainer: {
    width: '100%',
    height: '100%',
    minHeight: 0,
    borderLeft: 'none',
    border: '1px solid var(--ps-border)',
    borderRadius: 12,
    overflow: 'hidden',
    boxShadow: 'var(--ps-shadow)',
  },
  ctaBtn: {
    padding: '11px 16px',
    borderRadius: 7,
    border: 'none',
    backgroundColor: coreColor('#0F766E', 'primary'),
    color: coreColor('#FFFFFF', 'onPrimary'),
    fontSize: 13,
    fontWeight: 700,
    cursor: 'pointer',
    width: '100%',
  },
  customFontCard: {
    padding: 12,
    borderRadius: 8,
    backgroundColor: '#FFFFFF',
    border: '1px solid #CBD5E1',
  },
  uploadFontBtn: {
    width: '100%',
    display: 'flex',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
    padding: '8px 10px',
    borderRadius: 6,
    border: 'none',
    backgroundColor: '#0284C7',
    color: '#FFFFFF',
    fontSize: 12,
    fontWeight: 700,
    cursor: 'pointer',
  },
  textPresetBtn: {
    width: '100%',
    display: 'flex',
    flexDirection: 'column',
    alignItems: 'flex-start',
    gap: 4,
    padding: '10px 12px',
    borderRadius: 8,
    border: '1px solid #1E293B',
    backgroundColor: '#0B1633',
    cursor: 'pointer',
    textAlign: 'left',
  },
};
