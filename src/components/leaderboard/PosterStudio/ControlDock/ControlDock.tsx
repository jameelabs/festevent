import React, { useState } from 'react';
import { Type, Upload, X, ChevronLeft } from 'lucide-react';
import { useLayerStore } from '../Stores/layerStore';
import { useTemplateStore } from '../Stores/templateStore';
import { useHistoryStore } from '../Stores/historyStore';
import CanvasSizeBlock from '../Properties/CanvasSizeBlock';
import FontManagerPanel from '../Properties/FontManagerPanel';
import MinimalLayerInspector from '../Properties/MinimalLayerInspector';
import VariableBindingPanel from '../Variables/VariableBindingPanel';
import LayersPanel from '../Layers/LayersPanel';
import PublishedResultsPanel from '../Results/PublishedResultsPanel';
import TemplatesPanel from '../Templates/TemplatesPanel';
import AssetsPanel from '../Assets/AssetsPanel';
import UploadsLibraryPanel from '../Assets/UploadsLibraryPanel';
import type { DockPanelType } from '../index';

interface ControlDockProps {
  activePanel: DockPanelType;
  onClose: () => void;
  onSelectPanel?: (panel: DockPanelType) => void;
  festivalId: string;
  tenantId: string;
  currentTemplateId: string;
  setCurrentTemplateId: (id: string) => void;
  setShowCreateModal: (show: boolean) => void;
  mobile?: boolean;
  hideHeader?: boolean;
}

const TEXT_STYLE_PRESETS = [
  {
    id: 'heading',
    label: 'Add a heading',
    preview: 'Competition Result',
    fontFamily: 'Outfit',
    fontSize: 56,
    fontWeight: 800,
    fill: '#0F172A',
    width: 620,
    height: 76,
    previewSize: 18,
  },
  {
    id: 'subheading',
    label: 'Add a subheading',
    preview: 'Category · Sub-Junior',
    fontFamily: 'Outfit',
    fontSize: 34,
    fontWeight: 600,
    fill: '#334155',
    width: 520,
    height: 52,
    previewSize: 14,
  },
  {
    id: 'body',
    label: 'Add body text',
    preview: 'Venue, Date & Team Name',
    fontFamily: 'Outfit',
    fontSize: 26,
    fontWeight: 400,
    fill: '#475569',
    width: 480,
    height: 44,
    previewSize: 12,
  },
  {
    id: 'malayalam',
    label: 'Add Malayalam text',
    preview: 'കലോത്സവം ഫലം',
    fontFamily: 'Noto Sans Malayalam',
    fontSize: 40,
    fontWeight: 700,
    fill: '#0F172A',
    width: 540,
    height: 62,
    previewSize: 15,
  },
] as const;

export function normalizePanelKey(panel: DockPanelType): Exclude<DockPanelType, 'assets'> {
  if (panel === 'assets') return 'elements';
  return panel;
}

export function getPanelTitle(panel: DockPanelType): string {
  switch (normalizePanelKey(panel)) {
    case 'templates':
      return 'Templates';
    case 'uploads':
      return 'Uploads';
    case 'text':
      return 'Text';
    case 'elements':
      return 'Elements';
    case 'results':
      return 'Results';
    case 'properties':
      return 'Edit Element';
    case 'layers':
      return 'Layers';
    case 'background':
      return 'Canvas & Background';
    default:
      return 'Editor';
  }
}

export default function ControlDock({
  activePanel,
  onClose,
  onSelectPanel,
  festivalId,
  tenantId,
  currentTemplateId,
  setCurrentTemplateId,
  setShowCreateModal,
  mobile = false,
  hideHeader = false,
}: ControlDockProps) {
  const { selectedIds, layers, updateLayer } = useLayerStore();
  const { variables, activeTemplate } = useTemplateStore();
  const selectedLayer = selectedIds.length === 1 ? layers.find((l) => l.id === selectedIds[0]) || null : null;
  const [showFontManager, setShowFontManager] = useState(false);

  const normalizedPanel = normalizePanelKey(activePanel);
  if (!normalizedPanel) return null;

  const addStyledTextBox = (preset: {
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
    const boxW = Math.min(preset.width, Math.round(canvasW * 0.82));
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
      align: 'center',
      lineHeight: 1.2,
      letterSpacing: 0,
      zIndex: ls.length > 0 ? Math.max(...ls.map((l) => l.zIndex)) + 1 : 1,
      isVisible: true,
      isLocked: false,
      lockProfile: 'editable',
    });
    setSelectedIds([newId]);
    useTemplateStore.getState().markUnsaved();
  };

  const handleSelectCustomFont = (family: string) => {
    if (selectedLayer && selectedLayer.type === 'text') {
      useHistoryStore.getState().push(useLayerStore.getState().layers);
      updateLayer(selectedLayer.id, { fontFamily: family });
      useTemplateStore.getState().markUnsaved();
    } else {
      addStyledTextBox({
        preview: family,
        fontFamily: family,
        fontSize: 48,
        fontWeight: 700,
        fill: '#0F172A',
        width: 520,
        height: 68,
      });
    }
    setShowFontManager(false);
  };

  const handleOpenUploads = () => {
    if (onSelectPanel) {
      onSelectPanel('uploads');
    }
  };

  return (
    <>
      <div style={{ ...styles.dockContainer, ...(mobile ? styles.mobileDockContainer : {}) }}>
        {!hideHeader && (
          <div style={styles.dockHeader}>
            <h3 style={styles.dockTitle}>{getPanelTitle(normalizedPanel)}</h3>
            <button
              type="button"
              onClick={onClose}
              style={styles.closeBtn}
              title={mobile ? 'Close drawer' : 'Collapse sidebar'}
              aria-label={mobile ? 'Close drawer' : 'Collapse sidebar'}
            >
              {mobile ? <X size={18} /> : <ChevronLeft size={18} />}
            </button>
          </div>
        )}

        <div style={styles.dockContent}>
          {normalizedPanel === 'templates' && (
            <TemplatesPanel
              festivalId={festivalId}
              tenantId={tenantId}
              currentTemplateId={currentTemplateId}
              onSelectTemplate={setCurrentTemplateId}
              onCreateNew={() => setShowCreateModal(true)}
            />
          )}

          {normalizedPanel === 'uploads' && (
            <UploadsLibraryPanel festivalId={festivalId} tenantId={tenantId} />
          )}

          {normalizedPanel === 'text' && (
            <div style={styles.textPanelWrap}>
              {selectedLayer && selectedLayer.type === 'text' && (
                <div style={styles.selectedCard}>
                  <div style={styles.selectedCardHeading}>Selected Text</div>
                  <MinimalLayerInspector
                    layer={selectedLayer}
                    festivalId={festivalId}
                    tenantId={tenantId}
                    onOpenUploads={handleOpenUploads}
                  />
                </div>
              )}

              <button
                type="button"
                onClick={() =>
                  addStyledTextBox({
                    preview: 'Add your text',
                    fontFamily: 'Outfit',
                    fontSize: 42,
                    fontWeight: 700,
                    fill: '#0F172A',
                    width: 480,
                    height: 60,
                  })
                }
                style={styles.primaryCtaBtn}
              >
                + Add a text box
              </button>

              <div style={styles.sectionLabel}>Text styles</div>
              <div style={styles.presetList}>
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
                        fontSize: preset.previewSize,
                        fontWeight: preset.fontWeight,
                        color: '#0F172A',
                        lineHeight: 1.25,
                      }}
                    >
                      {preset.preview}
                    </span>
                    <span style={styles.presetSub}>
                      {preset.label} · {preset.fontFamily}
                    </span>
                  </button>
                ))}
              </div>

              <div style={styles.customFontCard}>
                <div style={styles.customFontHeader}>
                  <Type size={14} color="#4F46E5" />
                  <span style={styles.customFontTitle}>Custom Fonts (.ttf, .otf, .woff2)</span>
                </div>
                <p style={styles.customFontDesc}>
                  Upload English or Malayalam fonts once and reuse them across festival posters.
                </p>
                <button
                  type="button"
                  onClick={() => setShowFontManager(true)}
                  style={styles.secondaryBtn}
                >
                  <Upload size={14} /> Manage Custom Fonts
                </button>
              </div>
            </div>
          )}

          {normalizedPanel === 'elements' && (
            <div style={styles.elementsWrap}>
              {selectedLayer && (selectedLayer.type === 'shape' || selectedLayer.type === 'image') && (
                <div style={{ padding: '12px 14px 0' }}>
                  <div style={styles.selectedCard}>
                    <div style={styles.selectedCardHeading}>Selected Element</div>
                    <MinimalLayerInspector
                      layer={selectedLayer}
                      festivalId={festivalId}
                      tenantId={tenantId}
                      onOpenUploads={handleOpenUploads}
                    />
                  </div>
                </div>
              )}
              <AssetsPanel
                festivalId={festivalId}
                tenantId={tenantId}
                onOpenUploads={handleOpenUploads}
              />
            </div>
          )}

          {normalizedPanel === 'results' && (
            <PublishedResultsPanel festivalId={festivalId} tenantId={tenantId} />
          )}

          {normalizedPanel === 'properties' && (
            <div style={styles.propertiesWrap}>
              {selectedLayer ? (
                <>
                  <MinimalLayerInspector
                    layer={selectedLayer}
                    festivalId={festivalId}
                    tenantId={tenantId}
                    onOpenUploads={handleOpenUploads}
                  />
                  {selectedLayer.type === 'text' && (
                    <div style={styles.bindingSection}>
                      <VariableBindingPanel variables={variables} />
                    </div>
                  )}
                </>
              ) : (
                <div style={styles.emptySelection}>
                  Tap or click any text, icon, image, or shape on the canvas to edit its style, size, opacity, and position.
                </div>
              )}
            </div>
          )}

          {normalizedPanel === 'layers' && <LayersPanel />}

          {normalizedPanel === 'background' && (
            <div style={{ display: 'flex', flexDirection: 'column' }}>
              <CanvasSizeBlock />
              <UploadsLibraryPanel festivalId={festivalId} tenantId={tenantId} />
            </div>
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

const styles: Record<string, React.CSSProperties> = {
  dockContainer: {
    width: 320,
    flexShrink: 0,
    backgroundColor: '#FFFFFF',
    borderRight: '1px solid #E2E8F0',
    display: 'flex',
    flexDirection: 'column',
    zIndex: 30,
    minHeight: 0,
  },
  mobileDockContainer: {
    width: '100%',
    height: '100%',
    borderRight: 'none',
    backgroundColor: '#FFFFFF',
  },
  dockHeader: {
    display: 'flex',
    alignItems: 'center',
    justifyContent: 'space-between',
    padding: '10px 14px',
    borderBottom: '1px solid #E2E8F0',
    flexShrink: 0,
  },
  dockTitle: {
    fontSize: 13,
    fontWeight: 700,
    color: '#0F172A',
    margin: 0,
    letterSpacing: '0.01em',
  },
  closeBtn: {
    display: 'inline-flex',
    alignItems: 'center',
    justifyContent: 'center',
    minWidth: 36,
    minHeight: 36,
    borderRadius: 8,
    border: '1px solid transparent',
    backgroundColor: 'transparent',
    color: '#64748B',
    cursor: 'pointer',
  },
  dockContent: {
    flex: 1,
    overflowY: 'auto',
    display: 'flex',
    flexDirection: 'column',
    minHeight: 0,
  },
  textPanelWrap: {
    padding: 14,
    display: 'flex',
    flexDirection: 'column',
    gap: 12,
  },
  elementsWrap: {
    display: 'flex',
    flexDirection: 'column',
    gap: 4,
  },
  propertiesWrap: {
    display: 'flex',
    flexDirection: 'column',
  },
  selectedCard: {
    borderRadius: 10,
    border: '1px solid #E2E8F0',
    backgroundColor: '#F8FAFC',
    overflow: 'hidden',
  },
  selectedCardHeading: {
    padding: '8px 12px',
    fontSize: 11,
    fontWeight: 700,
    color: '#4F46E5',
    backgroundColor: '#EEF2FF',
    borderBottom: '1px solid #E2E8F0',
    textTransform: 'uppercase',
    letterSpacing: '0.05em',
  },
  primaryCtaBtn: {
    width: '100%',
    minHeight: 44,
    padding: '10px 14px',
    borderRadius: 8,
    border: 'none',
    backgroundColor: '#4F46E5',
    color: '#FFFFFF',
    fontSize: 13,
    fontWeight: 700,
    cursor: 'pointer',
    touchAction: 'manipulation',
  },
  sectionLabel: {
    fontSize: 11,
    fontWeight: 700,
    color: '#64748B',
    textTransform: 'uppercase',
    letterSpacing: '0.05em',
    marginTop: 2,
  },
  presetList: {
    display: 'flex',
    flexDirection: 'column',
    gap: 8,
  },
  textPresetBtn: {
    width: '100%',
    minHeight: 54,
    display: 'flex',
    flexDirection: 'column',
    alignItems: 'flex-start',
    justifyContent: 'center',
    gap: 3,
    padding: '10px 12px',
    borderRadius: 8,
    border: '1px solid #E2E8F0',
    backgroundColor: '#F8FAFC',
    cursor: 'pointer',
    textAlign: 'left',
    touchAction: 'manipulation',
  },
  presetSub: {
    fontSize: 11,
    color: '#64748B',
  },
  customFontCard: {
    padding: 12,
    borderRadius: 10,
    backgroundColor: '#F8FAFC',
    border: '1px solid #E2E8F0',
    display: 'flex',
    flexDirection: 'column',
    gap: 8,
  },
  customFontHeader: {
    display: 'flex',
    alignItems: 'center',
    gap: 6,
  },
  customFontTitle: {
    fontSize: 12,
    fontWeight: 700,
    color: '#0F172A',
  },
  customFontDesc: {
    margin: 0,
    fontSize: 11,
    color: '#475569',
    lineHeight: 1.45,
  },
  secondaryBtn: {
    width: '100%',
    minHeight: 40,
    display: 'inline-flex',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
    padding: '8px 12px',
    borderRadius: 8,
    border: '1px solid #CBD5E1',
    backgroundColor: '#FFFFFF',
    color: '#0F172A',
    fontSize: 12,
    fontWeight: 700,
    cursor: 'pointer',
    touchAction: 'manipulation',
  },
  bindingSection: {
    borderTop: '1px solid #E2E8F0',
    marginTop: 4,
  },
  emptySelection: {
    padding: 20,
    fontSize: 13,
    color: '#64748B',
    lineHeight: 1.5,
  },
};
