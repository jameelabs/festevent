import React from 'react';
import { useLayerStore, type LayerData } from '../Stores/layerStore';
import { useTemplateStore } from '../Stores/templateStore';
import { useHistoryStore } from '../Stores/historyStore';
import {
  Award,
  Circle,
  Feather,
  Mic,
  Minus,
  Ribbon,
  Sparkles,
  Square,
  Star,
  Triangle,
  Trophy,
  Upload,
} from 'lucide-react';

interface AssetsPanelProps {
  festivalId: string;
  tenantId: string;
  onOpenUploads?: () => void;
}

interface ElementPreset {
  id: string;
  label: string;
  shapeKind: NonNullable<LayerData['shapeKind']>;
  width: number;
  height: number;
  fill: string;
  stroke?: string;
  strokeWidth?: number;
  cornerRadius?: number;
  icon: React.ComponentType<{ size?: number; color?: string }>;
}

const FESTIVAL_GRAPHICS: readonly ElementPreset[] = [
  {
    id: 'trophy',
    label: 'Trophy',
    shapeKind: 'trophy',
    width: 220,
    height: 220,
    fill: '#EAB308',
    icon: Trophy,
  },
  {
    id: 'badge',
    label: 'Award Seal',
    shapeKind: 'badge',
    width: 180,
    height: 180,
    fill: '#EAB308',
    stroke: '#1E293B',
    strokeWidth: 2,
    icon: Award,
  },
  {
    id: 'ribbon',
    label: 'Banner Ribbon',
    shapeKind: 'ribbon',
    width: 360,
    height: 96,
    fill: '#4F46E5',
    icon: Ribbon,
  },
  {
    id: 'fountain-pen',
    label: 'Calligraphy Nib',
    shapeKind: 'fountain-pen',
    width: 260,
    height: 272,
    fill: '#EAB308',
    stroke: '#1E293B',
    strokeWidth: 3,
    icon: Feather,
  },
  {
    id: 'mic',
    label: 'Stage Mic',
    shapeKind: 'mic',
    width: 180,
    height: 180,
    fill: '#0F766E',
    icon: Mic,
  },
  {
    id: 'concentric-2',
    label: 'Rank Ring',
    shapeKind: 'concentric-2',
    width: 64,
    height: 64,
    fill: '#4F46E5',
    stroke: '#4F46E5',
    strokeWidth: 2.5,
    icon: Sparkles,
  },
];

const BASIC_SHAPES: readonly ElementPreset[] = [
  {
    id: 'rect',
    label: 'Rectangle',
    shapeKind: 'rect',
    width: 280,
    height: 160,
    fill: '#1E293B',
    cornerRadius: 0,
    icon: Square,
  },
  {
    id: 'rounded-rect',
    label: 'Rounded Card',
    shapeKind: 'rounded-rect',
    width: 240,
    height: 160,
    fill: '#EEF2FF',
    cornerRadius: 18,
    icon: Square,
  },
  {
    id: 'circle',
    label: 'Circle',
    shapeKind: 'circle',
    width: 150,
    height: 150,
    fill: '#4F46E5',
    cornerRadius: 75,
    icon: Circle,
  },
  {
    id: 'ring',
    label: 'Outline Ring',
    shapeKind: 'ring',
    width: 150,
    height: 150,
    fill: '#4F46E5',
    stroke: '#4F46E5',
    strokeWidth: 8,
    icon: Circle,
  },
  {
    id: 'line',
    label: 'Divider Bar',
    shapeKind: 'line',
    width: 480,
    height: 10,
    fill: '#4F46E5',
    cornerRadius: 5,
    icon: Minus,
  },
  {
    id: 'star',
    label: 'Star',
    shapeKind: 'star',
    width: 140,
    height: 140,
    fill: '#EAB308',
    icon: Star,
  },
  {
    id: 'triangle',
    label: 'Triangle',
    shapeKind: 'triangle',
    width: 160,
    height: 150,
    fill: '#0F766E',
    icon: Triangle,
  },
];

const DYNAMIC_CHIPS = [
  { label: 'Result No', binding: 'result_no', text: '{result_no}', fontSize: 56, fontWeight: 800 },
  { label: 'Category', binding: 'category_name', text: '{category_name}', fontSize: 32, fontWeight: 700 },
  { label: 'Event Name', binding: 'event_name', text: '{event_name}', fontSize: 44, fontWeight: 800 },
  { label: '1st Winner', binding: 'name_1', text: '{name_1}', fontSize: 32, fontWeight: 700 },
  { label: '1st Team', binding: 'unit_1', text: '{unit_1}', fontSize: 24, fontWeight: 500 },
  { label: '2nd Winner', binding: 'name_2', text: '{name_2}', fontSize: 30, fontWeight: 700 },
  { label: '3rd Winner', binding: 'name_3', text: '{name_3}', fontSize: 28, fontWeight: 700 },
] as const;

export default function AssetsPanel({ onOpenUploads }: AssetsPanelProps) {
  const { addLayer, layers, setSelectedIds } = useLayerStore();
  const { activeTemplate } = useTemplateStore();
  const pushHistory = useHistoryStore((s) => s.push);

  const canvasW = activeTemplate?.width || 1080;
  const canvasH = activeTemplate?.height || 1080;
  const nextZ = () => Math.max(...layers.map((l) => l.zIndex), 0) + 1;

  const handleAddElement = (preset: ElementPreset) => {
    pushHistory(layers);
    const timestamp = Date.now();
    const newLayer: LayerData = {
      id: `shape_${preset.id}_${timestamp}`,
      type: 'shape',
      version: '1.0',
      name: preset.label,
      x: Math.max(20, Math.round((canvasW - preset.width) / 2)),
      y: Math.max(20, Math.round((canvasH - preset.height) / 2)),
      width: preset.width,
      height: preset.height,
      rotation: 0,
      scaleX: 1,
      scaleY: 1,
      isVisible: true,
      isLocked: false,
      lockProfile: 'editable',
      zIndex: nextZ(),
      opacity: 1,
      fill: preset.fill,
      stroke: preset.stroke,
      strokeWidth: preset.strokeWidth,
      cornerRadius: preset.cornerRadius ?? 0,
      shapeKind: preset.shapeKind,
    };
    addLayer(newLayer);
    setSelectedIds([newLayer.id]);
  };

  const handleAddDynamicText = (chip: (typeof DYNAMIC_CHIPS)[number]) => {
    pushHistory(layers);
    const timestamp = Date.now();
    const newLayer: LayerData = {
      id: `text_${chip.binding}_${timestamp}`,
      type: 'text',
      version: '1.0',
      name: chip.label,
      x: Math.round(canvasW * 0.12),
      y: Math.round(canvasH * 0.45),
      width: Math.round(canvasW * 0.76),
      height: Math.round(chip.fontSize * 1.6),
      rotation: 0,
      scaleX: 1,
      scaleY: 1,
      isVisible: true,
      isLocked: false,
      lockProfile: 'editable',
      zIndex: nextZ(),
      opacity: 1,
      text: chip.text,
      dynamicBinding: chip.binding,
      fontFamily: 'Outfit',
      fontSize: chip.fontSize,
      fontWeight: chip.fontWeight,
      fill: '#0F172A',
      align: 'center',
      overflowMode: 'auto-shrink',
      maxLines: 2,
    };
    addLayer(newLayer);
    setSelectedIds([newLayer.id]);
  };

  return (
    <div style={styles.root}>
      {onOpenUploads && (
        <button type="button" onClick={onOpenUploads} style={styles.uploadsShortcut}>
          <Upload size={15} />
          <span>Upload Custom Icons &amp; Logos (Media Library)</span>
        </button>
      )}

      {/* Shapes & Dividers */}
      <div style={styles.section}>
        <h3 style={styles.sectionTitle}>Shapes &amp; Dividers</h3>
        <div style={styles.grid}>
          {BASIC_SHAPES.map((preset) => {
            const Icon = preset.icon;
            return (
              <button
                key={preset.id}
                type="button"
                style={styles.assetBtn}
                onClick={() => handleAddElement(preset)}
              >
                <Icon size={20} color="#4F46E5" />
                <span style={styles.assetLabel}>{preset.label}</span>
              </button>
            );
          })}
        </div>
      </div>

      {/* Festival Graphics */}
      <div style={styles.section}>
        <h3 style={styles.sectionTitle}>Festival Graphics</h3>
        <div style={styles.grid}>
          {FESTIVAL_GRAPHICS.map((preset) => {
            const Icon = preset.icon;
            return (
              <button
                key={preset.id}
                type="button"
                style={styles.assetBtn}
                onClick={() => handleAddElement(preset)}
              >
                <Icon size={20} color="#0F766E" />
                <span style={styles.assetLabel}>{preset.label}</span>
              </button>
            );
          })}
        </div>
      </div>

      {/* Dynamic Result Data Fields */}
      <div style={styles.section}>
        <h3 style={styles.sectionTitle}>Result Data Fields</h3>
        <div style={styles.chipWrap}>
          {DYNAMIC_CHIPS.map((chip) => (
            <button
              key={chip.binding}
              type="button"
              style={styles.dataChipBtn}
              onClick={() => handleAddDynamicText(chip)}
            >
              + {chip.label}
            </button>
          ))}
        </div>
      </div>
    </div>
  );
}

const styles: Record<string, React.CSSProperties> = {
  root: {
    flex: 1,
    overflowY: 'auto',
    padding: '14px',
    display: 'flex',
    flexDirection: 'column',
    gap: 18,
    backgroundColor: '#FFFFFF',
  },
  uploadsShortcut: {
    width: '100%',
    minHeight: 44,
    display: 'flex',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
    padding: '10px 12px',
    borderRadius: 10,
    border: '1px dashed #94A3B8',
    backgroundColor: '#F8FAFC',
    color: '#1E293B',
    fontSize: 12,
    fontWeight: 700,
    cursor: 'pointer',
  },
  section: {
    display: 'flex',
    flexDirection: 'column',
    gap: 8,
  },
  sectionTitle: {
    fontSize: 11,
    fontWeight: 700,
    color: '#64748B',
    textTransform: 'uppercase',
    letterSpacing: '0.06em',
    margin: 0,
  },
  grid: {
    display: 'grid',
    gridTemplateColumns: 'repeat(2, minmax(0, 1fr))',
    gap: 8,
  },
  assetBtn: {
    minHeight: 68,
    display: 'flex',
    flexDirection: 'column',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
    padding: '12px 8px',
    backgroundColor: '#F8FAFC',
    border: '1px solid #E2E8F0',
    borderRadius: 10,
    cursor: 'pointer',
  },
  assetLabel: {
    fontSize: 11.5,
    color: '#0F172A',
    fontWeight: 600,
    textAlign: 'center',
  },
  chipWrap: {
    display: 'flex',
    flexWrap: 'wrap',
    gap: 6,
  },
  dataChipBtn: {
    minHeight: 38,
    padding: '6px 11px',
    borderRadius: 8,
    border: '1px solid #CBD5E1',
    backgroundColor: '#FFFFFF',
    color: '#0F172A',
    fontSize: 11.5,
    fontWeight: 600,
    cursor: 'pointer',
  },
};
