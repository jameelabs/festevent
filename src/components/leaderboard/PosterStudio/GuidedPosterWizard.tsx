import React from 'react';
import {
  Check,
  ChevronRight,
  Download,
  Image as ImageIcon,
  Layers,
  LayoutTemplate,
  Palette,
  Plus,
  Save,
  Sparkles,
  Trophy,
  Type,
  Zap,
} from 'lucide-react';
import PublishedResultsPanel from './Results/PublishedResultsPanel';
import { useTemplateStore } from './Stores/templateStore';
import { useLayerStore } from './Stores/layerStore';
import { useHistoryStore } from './Stores/historyStore';
import {
  INSTAGRAM_POSTER_PRESETS,
  OTHER_POSTER_PRESETS,
  type PosterDimensionPreset,
  formatAspectRatio,
  resizeLayersForDimensions,
} from './Utils/posterDimensions';
import { ROYAL_RESULT_TEMPLATE_ID } from './Templates/royalResultTemplate';
import type { DockPanelType } from './index';

export type GuidedStep = 1 | 2 | 3;

interface GuidedPosterWizardProps {
  step: GuidedStep;
  onStepChange: (step: GuidedStep) => void;
  festivalId: string;
  tenantId: string;
  dbTemplates: any[];
  currentTemplateId: string;
  onSelectTemplate: (templateId: string) => void;
  onOpenCreateTemplate: () => void;
  onOpenSaveAsModal: () => void;
  onOpenCustomizePanel: (panel: DockPanelType) => void;
  onGeneratePoster: () => void;
  onQuickDownloadCanvas: () => void;
  isGenerating: boolean;
  isDesktop: boolean;
}

const QUICK_SIZE_PRESETS: readonly PosterDimensionPreset[] = [
  ...INSTAGRAM_POSTER_PRESETS,
  OTHER_POSTER_PRESETS[0],
];

function SizeRatioIcon({ width, height, active }: { width: number; height: number; active: boolean }) {
  const maxBox = 22;
  const ratio = width / Math.max(1, height);
  const w = ratio >= 1 ? maxBox : Math.max(9, Math.round(maxBox * ratio));
  const h = ratio <= 1 ? maxBox : Math.max(9, Math.round(maxBox / ratio));
  return (
    <div style={{ width: 26, height: 26, display: 'flex', alignItems: 'center', justifyContent: 'center', flexShrink: 0 }}>
      <div
        style={{
          width: w,
          height: h,
          borderRadius: 3,
          border: `1.8px solid ${active ? '#4F46E5' : '#64748B'}`,
          backgroundColor: active ? 'rgba(79, 70, 229, 0.14)' : 'rgba(100, 116, 139, 0.08)',
        }}
      />
    </div>
  );
}

export function GuidedPosterStepBar({
  step,
  onStepChange,
  hasProgram,
  programLabel,
  sizeLabel,
  studioMode,
  onToggleMode,
}: {
  step: GuidedStep;
  onStepChange: (step: GuidedStep) => void;
  hasProgram: boolean;
  programLabel: string;
  sizeLabel: string;
  studioMode: 'guided' | 'pro';
  onToggleMode: (mode: 'guided' | 'pro') => void;
}) {
  const steps: { num: GuidedStep; title: string; subtitle: string; complete: boolean }[] = [
    {
      num: 1,
      title: '1. Pick Program',
      subtitle: hasProgram ? programLabel : 'Choose published result',
      complete: hasProgram,
    },
    {
      num: 2,
      title: '2. Style & Instagram Size',
      subtitle: sizeLabel,
      complete: step > 2,
    },
    {
      num: 3,
      title: '3. Polish & Download',
      subtitle: 'Export PNG & share',
      complete: false,
    },
  ];

  return (
    <div
      data-testid="poster-guided-stepbar"
      style={{
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'space-between',
        gap: 12,
        padding: '8px 16px',
        backgroundColor: '#FFFFFF',
        borderBottom: '1px solid #E6E9F0',
        flexWrap: 'wrap',
      }}
    >
      <div style={{ display: 'flex', alignItems: 'center', gap: 8, flexWrap: 'wrap', flex: 1 }}>
        {steps.map((item, idx) => {
          const isActive = studioMode === 'guided' && step === item.num;
          return (
            <React.Fragment key={item.num}>
              <button
                type="button"
                data-testid={`poster-step-${item.num}`}
                onClick={() => {
                  if (studioMode !== 'guided') onToggleMode('guided');
                  onStepChange(item.num);
                }}
                style={{
                  display: 'flex',
                  alignItems: 'center',
                  gap: 9,
                  padding: '7px 12px',
                  borderRadius: 11,
                  border: `1.5px solid ${isActive ? '#4F46E5' : item.complete ? '#A7F3D0' : '#E6E9F0'}`,
                  backgroundColor: isActive ? '#EEF2FF' : item.complete ? '#ECFDF5' : '#F8FAFC',
                  cursor: 'pointer',
                  textAlign: 'left',
                }}
              >
                <span
                  style={{
                    width: 22,
                    height: 22,
                    borderRadius: 7,
                    display: 'inline-flex',
                    alignItems: 'center',
                    justifyContent: 'center',
                    fontSize: 11,
                    fontWeight: 800,
                    backgroundColor: isActive ? '#4F46E5' : item.complete ? '#059669' : '#E2E8F0',
                    color: isActive || item.complete ? '#FFFFFF' : '#475569',
                    flexShrink: 0,
                  }}
                >
                  {item.complete && !isActive ? <Check size={12} strokeWidth={3} /> : item.num}
                </span>
                <span style={{ display: 'flex', flexDirection: 'column', minWidth: 0 }}>
                  <span style={{ fontSize: 12, fontWeight: 700, color: isActive ? '#312E81' : '#111827', whiteSpace: 'nowrap' }}>
                    {item.title}
                  </span>
                  <span
                    style={{
                      fontSize: 10.5,
                      color: '#6B7280',
                      maxWidth: 150,
                      overflow: 'hidden',
                      textOverflow: 'ellipsis',
                      whiteSpace: 'nowrap',
                    }}
                  >
                    {item.subtitle}
                  </span>
                </span>
              </button>
              {idx < steps.length - 1 && <ChevronRight size={14} color="#CBD5E1" />}
            </React.Fragment>
          );
        })}
      </div>

      <div
        role="tablist"
        aria-label="Poster studio mode"
        style={{
          display: 'inline-flex',
          alignItems: 'center',
          backgroundColor: '#F1F5F9',
          borderRadius: 10,
          padding: 3,
          gap: 2,
          border: '1px solid #E2E8F0',
        }}
      >
        {([
          { id: 'guided', label: 'Guided 3-Step' },
          { id: 'pro', label: 'Pro Editor' },
        ] as const).map((tab) => {
          const active = studioMode === tab.id;
          return (
            <button
              key={tab.id}
              type="button"
              role="tab"
              aria-selected={active}
              data-testid={`poster-mode-${tab.id}`}
              onClick={() => onToggleMode(tab.id)}
              style={{
                padding: '6px 11px',
                borderRadius: 8,
                border: 'none',
                backgroundColor: active ? '#FFFFFF' : 'transparent',
                color: active ? '#4F46E5' : '#475569',
                fontSize: 12,
                fontWeight: active ? 700 : 600,
                cursor: 'pointer',
                boxShadow: active ? '0 1px 3px rgba(15, 23, 42, 0.08)' : 'none',
                whiteSpace: 'nowrap',
              }}
            >
              {tab.label}
            </button>
          );
        })}
      </div>
    </div>
  );
}

export default function GuidedPosterWizard({
  step,
  onStepChange,
  festivalId,
  tenantId,
  dbTemplates,
  currentTemplateId,
  onSelectTemplate,
  onOpenCreateTemplate,
  onOpenSaveAsModal,
  onOpenCustomizePanel,
  onGeneratePoster,
  onQuickDownloadCanvas,
  isGenerating,
  isDesktop,
}: GuidedPosterWizardProps) {
  const { activeTemplate, updateTemplateMeta, currentResultId, variables, loadRoyalResultTemplate } = useTemplateStore();
  const { layers, setLayers } = useLayerStore();
  const pushHistory = useHistoryStore((s) => s.push);

  const currentWidth = activeTemplate?.width || 1080;
  const currentHeight = activeTemplate?.height || 1440;
  const currentRatio = activeTemplate?.aspect_ratio || formatAspectRatio(currentWidth, currentHeight);
  const selectedProgramName = String((variables as any)?.item_name || (variables as any)?.program_name || '').trim();

  const applyDimensionPreset = (preset: PosterDimensionPreset) => {
    if (currentWidth === preset.width && currentHeight === preset.height) return;
    pushHistory(layers);
    const scaleX = preset.width / Math.max(1, currentWidth);
    const scaleY = preset.height / Math.max(1, currentHeight);
    const maxScale = Math.max(scaleX, scaleY);
    const resizedLayers = resizeLayersForDimensions(layers, currentWidth, currentHeight, preset.width, preset.height);
    setLayers(resizedLayers);
    const prevBg = activeTemplate?.background_transform || { scale: 1, x: 0, y: 0 };
    updateTemplateMeta({
      width: preset.width,
      height: preset.height,
      aspect_ratio: preset.aspectRatio,
      background_transform: {
        ...prevBg,
        scale: Number((prevBg.scale * maxScale).toFixed(4)),
        x: Math.round(prevBg.x * scaleX),
        y: Math.round(prevBg.y * scaleY),
      },
    });
  };

  return (
    <aside
      data-testid="poster-guided-panel"
      style={{
        width: isDesktop ? 344 : '100%',
        maxHeight: isDesktop ? '100%' : '42vh',
        flexShrink: 0,
        backgroundColor: '#FFFFFF',
        borderRight: isDesktop ? '1px solid #E6E9F0' : 'none',
        borderBottom: isDesktop ? 'none' : '1px solid #E6E9F0',
        display: 'flex',
        flexDirection: 'column',
        overflow: 'hidden',
        zIndex: 25,
      }}
    >
      {/* Step 1: Pick Published Program */}
      {step === 1 && (
        <div style={{ display: 'flex', flexDirection: 'column', flex: 1, minHeight: 0 }}>
          <div style={{ padding: '14px 16px 10px', borderBottom: '1px solid #F1F5F9' }}>
            <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
              <div style={{ width: 28, height: 28, borderRadius: 8, backgroundColor: '#EEF2FF', display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
                <Trophy size={15} color="#4F46E5" />
              </div>
              <div>
                <h3 style={{ margin: 0, fontSize: 14, fontWeight: 800, color: '#111827' }}>Step 1 · Pick a Published Program</h3>
                <p style={{ margin: '2px 0 0', fontSize: 11.5, color: '#6B7280' }}>
                  Winners, teams, and result number auto-fill onto your poster.
                </p>
              </div>
            </div>
          </div>

          <div style={{ flex: 1, minHeight: 0, overflowY: 'auto', padding: '8px 10px' }}>
            <PublishedResultsPanel festivalId={festivalId} tenantId={tenantId} />
          </div>

          <div style={{ padding: '10px 14px', borderTop: '1px solid #E6E9F0', backgroundColor: '#F8FAFC', display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 8 }}>
            <span style={{ fontSize: 11.5, color: '#475569', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
              {currentResultId ? `Selected: ${selectedProgramName || 'Program ready'}` : 'Or skip to style your base template'}
            </span>
            <button
              type="button"
              data-testid="poster-next-step-2"
              onClick={() => onStepChange(2)}
              style={{
                padding: '8px 13px',
                borderRadius: 9,
                border: 'none',
                backgroundColor: '#4F46E5',
                color: '#FFFFFF',
                fontSize: 12,
                fontWeight: 700,
                cursor: 'pointer',
                display: 'inline-flex',
                alignItems: 'center',
                gap: 5,
                flexShrink: 0,
              }}
            >
              Next: Style &amp; Size <ChevronRight size={14} />
            </button>
          </div>
        </div>
      )}

      {/* Step 2: Style & Instagram Size */}
      {step === 2 && (
        <div style={{ display: 'flex', flexDirection: 'column', flex: 1, minHeight: 0 }}>
          <div style={{ padding: '14px 16px 10px', borderBottom: '1px solid #F1F5F9' }}>
            <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
              <div style={{ width: 28, height: 28, borderRadius: 8, backgroundColor: '#EEF2FF', display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
                <LayoutTemplate size={15} color="#4F46E5" />
              </div>
              <div>
                <h3 style={{ margin: 0, fontSize: 14, fontWeight: 800, color: '#111827' }}>Step 2 · Pick Style &amp; Instagram Size</h3>
                <p style={{ margin: '2px 0 0', fontSize: 11.5, color: '#6B7280' }}>
                  Switch Instagram ratios or templates with one tap — text scales cleanly.
                </p>
              </div>
            </div>
          </div>

          <div style={{ flex: 1, minHeight: 0, overflowY: 'auto', padding: '14px 16px', display: 'flex', flexDirection: 'column', gap: 18 }}>
            {/* Instagram & Poster Sizes */}
            <div>
              <div style={{ fontSize: 11, fontWeight: 800, letterSpacing: '0.06em', textTransform: 'uppercase', color: '#6B7280', marginBottom: 8 }}>
                Instagram &amp; Display Dimensions
              </div>
              <div style={{ display: 'grid', gridTemplateColumns: 'repeat(2, minmax(0, 1fr))', gap: 8 }}>
                {QUICK_SIZE_PRESETS.map((preset) => {
                  const active = currentWidth === preset.width && currentHeight === preset.height;
                  return (
                    <button
                      key={preset.id}
                      type="button"
                      data-testid={`guided-size-${preset.id}`}
                      onClick={() => applyDimensionPreset(preset)}
                      style={{
                        display: 'flex',
                        alignItems: 'center',
                        gap: 8,
                        padding: '9px 10px',
                        borderRadius: 11,
                        border: `1.5px solid ${active ? '#4F46E5' : '#E6E9F0'}`,
                        backgroundColor: active ? '#EEF2FF' : '#FFFFFF',
                        cursor: 'pointer',
                        textAlign: 'left',
                      }}
                    >
                      <SizeRatioIcon width={preset.width} height={preset.height} active={active} />
                      <div style={{ minWidth: 0 }}>
                        <div style={{ fontSize: 12, fontWeight: 700, color: active ? '#312E81' : '#111827', whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>
                          {preset.shortLabel}
                        </div>
                        <div style={{ fontSize: 10.5, color: '#6B7280', fontVariantNumeric: 'tabular-nums' }}>
                          {preset.width}×{preset.height}
                        </div>
                      </div>
                    </button>
                  );
                })}
              </div>
            </div>

            {/* Templates Gallery */}
            <div>
              <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: 8 }}>
                <span style={{ fontSize: 11, fontWeight: 800, letterSpacing: '0.06em', textTransform: 'uppercase', color: '#6B7280' }}>
                  Poster Templates
                </span>
                <div style={{ display: 'flex', gap: 6 }}>
                  <button
                    type="button"
                    onClick={onOpenCreateTemplate}
                    style={{
                      padding: '4px 8px',
                      borderRadius: 7,
                      border: '1px solid #C7D2FE',
                      backgroundColor: '#EEF2FF',
                      color: '#4F46E5',
                      fontSize: 11,
                      fontWeight: 700,
                      cursor: 'pointer',
                      display: 'inline-flex',
                      alignItems: 'center',
                      gap: 4,
                    }}
                  >
                    <Plus size={12} /> New
                  </button>
                  <button
                    type="button"
                    onClick={() => onOpenCustomizePanel('templates')}
                    style={{
                      padding: '4px 8px',
                      borderRadius: 7,
                      border: '1px solid #E2E8F0',
                      backgroundColor: '#FFFFFF',
                      color: '#475569',
                      fontSize: 11,
                      fontWeight: 600,
                      cursor: 'pointer',
                    }}
                  >
                    Manage / Delete
                  </button>
                </div>
              </div>

              <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
                {/* Built-in Royal Result Template */}
                <button
                  type="button"
                  data-testid="guided-template-royal"
                  onClick={() => {
                    loadRoyalResultTemplate();
                    onSelectTemplate(ROYAL_RESULT_TEMPLATE_ID);
                  }}
                  style={{
                    display: 'flex',
                    alignItems: 'center',
                    gap: 10,
                    padding: '10px 12px',
                    borderRadius: 12,
                    border: `1.5px solid ${currentTemplateId === ROYAL_RESULT_TEMPLATE_ID ? '#4F46E5' : '#E6E9F0'}`,
                    backgroundColor: currentTemplateId === ROYAL_RESULT_TEMPLATE_ID ? '#EEF2FF' : '#FFFFFF',
                    cursor: 'pointer',
                    textAlign: 'left',
                  }}
                >
                  <div
                    style={{
                      width: 38,
                      height: 46,
                      borderRadius: 7,
                      background: 'linear-gradient(180deg, #0D2B66 0%, #0D2B66 72%, #FFFFFF 72%, #FFFFFF 100%)',
                      border: '1px solid #CBD5E1',
                      flexShrink: 0,
                      display: 'flex',
                      alignItems: 'center',
                      justifyContent: 'center',
                    }}
                  >
                    <Sparkles size={14} color="#FDE047" />
                  </div>
                  <div style={{ flex: 1, minWidth: 0 }}>
                    <div style={{ fontSize: 13, fontWeight: 700, color: '#111827' }}>Zhelanie Royal Result</div>
                    <div style={{ fontSize: 11, color: '#6B7280' }}>Navy &amp; Gold editorial result poster · Ready to publish</div>
                  </div>
                </button>

                {/* Saved Festival DB Templates */}
                {(dbTemplates ?? []).map((tpl: any) => {
                  const isActive = currentTemplateId === tpl.id;
                  return (
                    <button
                      key={tpl.id}
                      type="button"
                      onClick={() => onSelectTemplate(tpl.id)}
                      style={{
                        display: 'flex',
                        alignItems: 'center',
                        gap: 10,
                        padding: '10px 12px',
                        borderRadius: 12,
                        border: `1.5px solid ${isActive ? '#4F46E5' : '#E6E9F0'}`,
                        backgroundColor: isActive ? '#EEF2FF' : '#FFFFFF',
                        cursor: 'pointer',
                        textAlign: 'left',
                      }}
                    >
                      <div
                        style={{
                          width: 38,
                          height: 46,
                          borderRadius: 7,
                          backgroundColor: '#F1F5F9',
                          border: '1px solid #E2E8F0',
                          overflow: 'hidden',
                          flexShrink: 0,
                          display: 'flex',
                          alignItems: 'center',
                          justifyContent: 'center',
                        }}
                      >
                        {tpl.background_url ? (
                          <img src={tpl.background_url} alt="" style={{ width: '100%', height: '100%', objectFit: 'cover' }} />
                        ) : (
                          <LayoutTemplate size={15} color="#64748B" />
                        )}
                      </div>
                      <div style={{ flex: 1, minWidth: 0 }}>
                        <div style={{ fontSize: 13, fontWeight: 700, color: '#111827', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                          {tpl.name || 'Saved Template'}
                        </div>
                        <div style={{ fontSize: 11, color: '#6B7280', fontVariantNumeric: 'tabular-nums' }}>
                          {tpl.width || 1080}×{tpl.height || 1440} · {tpl.aspect_ratio || currentRatio}
                        </div>
                      </div>
                    </button>
                  );
                })}
              </div>
            </div>
          </div>

          <div style={{ padding: '10px 14px', borderTop: '1px solid #E6E9F0', backgroundColor: '#F8FAFC', display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 8 }}>
            <button
              type="button"
              onClick={() => onStepChange(1)}
              style={{
                padding: '8px 12px',
                borderRadius: 9,
                border: '1px solid #E2E8F0',
                backgroundColor: '#FFFFFF',
                color: '#374151',
                fontSize: 12,
                fontWeight: 600,
                cursor: 'pointer',
              }}
            >
              ← Back
            </button>
            <button
              type="button"
              data-testid="poster-next-step-3"
              onClick={() => onStepChange(3)}
              style={{
                padding: '8px 14px',
                borderRadius: 9,
                border: 'none',
                backgroundColor: '#4F46E5',
                color: '#FFFFFF',
                fontSize: 12,
                fontWeight: 700,
                cursor: 'pointer',
                display: 'inline-flex',
                alignItems: 'center',
                gap: 5,
              }}
            >
              Next: Download <ChevronRight size={14} />
            </button>
          </div>
        </div>
      )}

      {/* Step 3: Quick Polish & Download */}
      {step === 3 && (
        <div style={{ display: 'flex', flexDirection: 'column', flex: 1, minHeight: 0 }}>
          <div style={{ padding: '14px 16px 10px', borderBottom: '1px solid #F1F5F9' }}>
            <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
              <div style={{ width: 28, height: 28, borderRadius: 8, backgroundColor: '#ECFDF5', display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
                <Download size={15} color="#059669" />
              </div>
              <div>
                <h3 style={{ margin: 0, fontSize: 14, fontWeight: 800, color: '#111827' }}>Step 3 · Polish &amp; Download</h3>
                <p style={{ margin: '2px 0 0', fontSize: 11.5, color: '#6B7280' }}>
                  Download your poster right away, or fine-tune fonts, logos, and elements.
                </p>
              </div>
            </div>
          </div>

          <div style={{ flex: 1, minHeight: 0, overflowY: 'auto', padding: '16px', display: 'flex', flexDirection: 'column', gap: 16 }}>
            {/* Summary Box */}
            <div style={{ padding: 14, borderRadius: 14, backgroundColor: '#F8FAFC', border: '1px solid #E6E9F0', display: 'flex', flexDirection: 'column', gap: 6 }}>
              <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: 12 }}>
                <span style={{ color: '#6B7280' }}>Program</span>
                <strong style={{ color: '#111827', maxWidth: 185, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                  {currentResultId ? selectedProgramName || 'Selected Result' : 'Base Template Preview'}
                </strong>
              </div>
              <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: 12 }}>
                <span style={{ color: '#6B7280' }}>Poster Size</span>
                <strong style={{ color: '#4F46E5', fontVariantNumeric: 'tabular-nums' }}>
                  {currentWidth}×{currentHeight} ({currentRatio})
                </strong>
              </div>
              <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: 12 }}>
                <span style={{ color: '#6B7280' }}>Template</span>
                <strong style={{ color: '#111827', maxWidth: 185, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                  {activeTemplate?.name || 'Zhelanie Royal Result'}
                </strong>
              </div>
            </div>

            {/* Primary Export Actions */}
            <div style={{ display: 'flex', flexDirection: 'column', gap: 9 }}>
              {currentResultId ? (
                <button
                  type="button"
                  data-testid="guided-generate-publish-btn"
                  disabled={isGenerating}
                  onClick={onGeneratePoster}
                  style={{
                    width: '100%',
                    padding: '13px 16px',
                    borderRadius: 12,
                    border: 'none',
                    backgroundColor: '#4F46E5',
                    color: '#FFFFFF',
                    fontSize: 13.5,
                    fontWeight: 800,
                    cursor: isGenerating ? 'wait' : 'pointer',
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'center',
                    gap: 8,
                    opacity: isGenerating ? 0.7 : 1,
                  }}
                >
                  <Zap size={16} /> {isGenerating ? 'Generating HD Poster…' : 'Generate & Publish Result Poster'}
                </button>
              ) : (
                <button
                  type="button"
                  onClick={() => onStepChange(1)}
                  style={{
                    width: '100%',
                    padding: '12px 16px',
                    borderRadius: 12,
                    border: '1.5px solid #4F46E5',
                    backgroundColor: '#EEF2FF',
                    color: '#312E81',
                    fontSize: 13,
                    fontWeight: 700,
                    cursor: 'pointer',
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'center',
                    gap: 8,
                  }}
                >
                  <Trophy size={15} /> Pick a Program to Auto-Fill Winners
                </button>
              )}

              <button
                type="button"
                data-testid="guided-quick-download-btn"
                onClick={onQuickDownloadCanvas}
                style={{
                  width: '100%',
                  padding: '11px 16px',
                  borderRadius: 12,
                  border: '1px solid #A7F3D0',
                  backgroundColor: '#ECFDF5',
                  color: '#047857',
                  fontSize: 13,
                  fontWeight: 700,
                  cursor: 'pointer',
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'center',
                  gap: 8,
                }}
              >
                <Download size={15} /> Instant Download PNG
              </button>

              <button
                type="button"
                onClick={onOpenSaveAsModal}
                style={{
                  width: '100%',
                  padding: '10px 14px',
                  borderRadius: 11,
                  border: '1px solid #E2E8F0',
                  backgroundColor: '#FFFFFF',
                  color: '#374151',
                  fontSize: 12.5,
                  fontWeight: 600,
                  cursor: 'pointer',
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'center',
                  gap: 7,
                }}
              >
                <Save size={14} /> Save Design as Reusable Template
              </button>
            </div>

            {/* Optional Customize Drawer Shortcuts */}
            <div>
              <div style={{ fontSize: 11, fontWeight: 800, letterSpacing: '0.06em', textTransform: 'uppercase', color: '#6B7280', marginBottom: 8 }}>
                Optional Customize Tools
              </div>
              <div style={{ display: 'grid', gridTemplateColumns: 'repeat(2, minmax(0, 1fr))', gap: 8 }}>
                {[
                  { panel: 'text' as DockPanelType, label: 'Custom Fonts', icon: Type, color: '#4F46E5', bg: '#EEF2FF' },
                  { panel: 'assets' as DockPanelType, label: 'Images & Elements', icon: ImageIcon, color: '#7C3AED', bg: '#F5F3FF' },
                  { panel: 'background' as DockPanelType, label: 'Background', icon: Palette, color: '#059669', bg: '#ECFDF5' },
                  { panel: 'layers' as DockPanelType, label: 'Layers', icon: Layers, color: '#0EA5E9', bg: '#F0F9FF' },
                ].map((tool) => {
                  const Icon = tool.icon;
                  return (
                    <button
                      key={tool.panel}
                      type="button"
                      onClick={() => onOpenCustomizePanel(tool.panel)}
                      style={{
                        display: 'flex',
                        alignItems: 'center',
                        gap: 8,
                        padding: '10px 10px',
                        borderRadius: 11,
                        border: '1px solid #E6E9F0',
                        backgroundColor: '#FFFFFF',
                        cursor: 'pointer',
                        textAlign: 'left',
                      }}
                    >
                      <span style={{ width: 28, height: 28, borderRadius: 8, backgroundColor: tool.bg, display: 'inline-flex', alignItems: 'center', justifyContent: 'center', flexShrink: 0 }}>
                        <Icon size={14} color={tool.color} />
                      </span>
                      <span style={{ fontSize: 12, fontWeight: 600, color: '#111827' }}>{tool.label}</span>
                    </button>
                  );
                })}
              </div>
            </div>
          </div>

          <div style={{ padding: '10px 14px', borderTop: '1px solid #E6E9F0', backgroundColor: '#F8FAFC', display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 8 }}>
            <button
              type="button"
              onClick={() => onStepChange(2)}
              style={{
                padding: '8px 12px',
                borderRadius: 9,
                border: '1px solid #E2E8F0',
                backgroundColor: '#FFFFFF',
                color: '#374151',
                fontSize: 12,
                fontWeight: 600,
                cursor: 'pointer',
              }}
            >
              ← Back to Style
            </button>
            <button
              type="button"
              onClick={() => onStepChange(1)}
              style={{
                padding: '8px 12px',
                borderRadius: 9,
                border: '1px solid #C7D2FE',
                backgroundColor: '#EEF2FF',
                color: '#4F46E5',
                fontSize: 12,
                fontWeight: 700,
                cursor: 'pointer',
              }}
            >
              Next Program →
            </button>
          </div>
        </div>
      )}
    </aside>
  );
}
