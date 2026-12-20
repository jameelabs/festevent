import React, { useRef, useState } from 'react';
import { useLayerStore, LayerData } from '../Stores/layerStore';
import { useTemplateStore } from '../Stores/templateStore';
import { useHistoryStore } from '../Stores/historyStore';
import {
  Award,
  Circle,
  Feather,
  Image as ImageIcon,
  Mic,
  Minus,
  Ribbon,
  Sparkles,
  Square,
  Star,
  Triangle,
  Trophy,
  Type,
  Upload,
} from 'lucide-react';
import { uploadService } from '../../../../services/storage/uploadService';

interface AssetsPanelProps {
  festivalId: string;
  tenantId: string;
}

interface UploadedLibraryItem {
  id: string;
  name: string;
  src: string;
  previewUrl: string;
  width: number;
  height: number;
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
    id: 'fountain-pen',
    label: 'Fountain Pen',
    shapeKind: 'fountain-pen',
    width: 300,
    height: 314,
    fill: '#F9E31B',
    stroke: '#0B2154',
    strokeWidth: 3,
    icon: Feather,
  },
  {
    id: 'trophy',
    label: 'Trophy',
    shapeKind: 'trophy',
    width: 220,
    height: 220,
    fill: '#F7E117',
    icon: Trophy,
  },
  {
    id: 'badge',
    label: 'Award Seal',
    shapeKind: 'badge',
    width: 180,
    height: 180,
    fill: '#F7E117',
    stroke: '#0B2154',
    strokeWidth: 2,
    icon: Award,
  },
  {
    id: 'ribbon',
    label: 'Banner Ribbon',
    shapeKind: 'ribbon',
    width: 360,
    height: 96,
    fill: '#3E5BF6',
    icon: Ribbon,
  },
  {
    id: 'mic',
    label: 'Stage Mic',
    shapeKind: 'mic',
    width: 180,
    height: 180,
    fill: '#F7E117',
    icon: Mic,
  },
  {
    id: 'concentric-2',
    label: 'Rank Ring',
    shapeKind: 'concentric-2',
    width: 56,
    height: 56,
    fill: '#FFFFFF',
    stroke: '#FFFFFF',
    strokeWidth: 2.5,
    icon: Sparkles,
  },
];

const BASIC_SHAPES: readonly ElementPreset[] = [
  {
    id: 'rect',
    label: 'Rectangle',
    shapeKind: 'rect',
    width: 260,
    height: 160,
    fill: '#21386C',
    cornerRadius: 0,
    icon: Square,
  },
  {
    id: 'rounded-rect',
    label: 'Badge Card',
    shapeKind: 'rounded-rect',
    width: 160,
    height: 160,
    fill: '#FFFFFF',
    cornerRadius: 18,
    icon: Square,
  },
  {
    id: 'circle',
    label: 'Circle',
    shapeKind: 'circle',
    width: 140,
    height: 140,
    fill: '#F7E117',
    cornerRadius: 70,
    icon: Circle,
  },
  {
    id: 'ring',
    label: 'Outline Ring',
    shapeKind: 'ring',
    width: 140,
    height: 140,
    fill: '#FFFFFF',
    stroke: '#FFFFFF',
    strokeWidth: 8,
    icon: Circle,
  },
  {
    id: 'line',
    label: 'Divider Bar',
    shapeKind: 'line',
    width: 480,
    height: 12,
    fill: '#3E5BF6',
    cornerRadius: 6,
    icon: Minus,
  },
  {
    id: 'star',
    label: 'Star',
    shapeKind: 'star',
    width: 140,
    height: 140,
    fill: '#F7E117',
    icon: Star,
  },
  {
    id: 'triangle',
    label: 'Triangle',
    shapeKind: 'triangle',
    width: 160,
    height: 150,
    fill: '#3E5BF6',
    icon: Triangle,
  },
];

const DYNAMIC_CHIPS = [
  { label: 'Result No', binding: 'result_no', text: '{result_no}', fontSize: 64, fontWeight: 800 },
  { label: 'Category', binding: 'category_name', text: '{category_name}', fontSize: 36, fontWeight: 700 },
  { label: 'Event Name', binding: 'event_name', text: '{event_name}', fontSize: 44, fontWeight: 800 },
  { label: '1st Winner', binding: 'name_1', text: '{name_1}', fontSize: 32, fontWeight: 700 },
  { label: '1st Unit', binding: 'unit_1', text: '({unit_1})', fontSize: 24, fontWeight: 500 },
] as const;

function readFileAsDataUrl(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result || ''));
    reader.onerror = () => reject(new Error('Could not read the selected image file.'));
    reader.readAsDataURL(file);
  });
}

function measureImageDimensions(src: string): Promise<{ width: number; height: number }> {
  return new Promise((resolve) => {
    const img = new window.Image();
    img.onload = () => {
      const maxDim = Math.max(img.naturalWidth || 300, img.naturalHeight || 300, 1);
      const scale = Math.min(1, 360 / maxDim);
      resolve({
        width: Math.max(40, Math.round((img.naturalWidth || 300) * scale)),
        height: Math.max(40, Math.round((img.naturalHeight || 300) * scale)),
      });
    };
    img.onerror = () => resolve({ width: 280, height: 280 });
    img.src = src;
  });
}

export default function AssetsPanel({ festivalId, tenantId }: AssetsPanelProps) {
  const { addLayer, layers, setSelectedIds } = useLayerStore();
  const { activeTemplate } = useTemplateStore();
  const pushHistory = useHistoryStore((s) => s.push);
  const imageInputRef = useRef<HTMLInputElement>(null);
  const [isUploadingImage, setIsUploadingImage] = useState(false);
  const [imageUploadError, setImageUploadError] = useState('');
  const [imageUploadNotice, setImageUploadNotice] = useState('');
  const [recentImages, setRecentImages] = useState<UploadedLibraryItem[]>([]);

  const canvasW = activeTemplate?.width || 1080;
  const canvasH = activeTemplate?.height || 1440;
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

  const insertImageLayer = (name: string, src: string, width: number, height: number) => {
    pushHistory(layers);
    const timestamp = Date.now();
    const newLayer: LayerData = {
      id: `image_${timestamp}`,
      type: 'image',
      version: '1.0',
      name,
      x: Math.max(20, Math.round((canvasW - width) / 2)),
      y: Math.max(20, Math.round((canvasH - height) / 2)),
      width,
      height,
      rotation: 0,
      scaleX: 1,
      scaleY: 1,
      isVisible: true,
      isLocked: false,
      lockProfile: 'editable',
      zIndex: nextZ(),
      opacity: 1,
      src,
    };
    addLayer(newLayer);
    setSelectedIds([newLayer.id]);
  };

  const handleImageFileChange = async (event: React.ChangeEvent<HTMLInputElement>) => {
    const file = event.currentTarget.files?.[0];
    event.currentTarget.value = '';
    if (!file) return;

    const extensionByType: Record<string, string> = {
      'image/jpeg': 'jpg',
      'image/png': 'png',
      'image/webp': 'webp',
      'image/svg+xml': 'svg',
    };
    const extension = extensionByType[file.type.toLowerCase()];
    if (!extension) {
      setImageUploadError('Choose a PNG, JPG, WEBP, or SVG image.');
      return;
    }

    setImageUploadError('');
    setImageUploadNotice('');
    setIsUploadingImage(true);
    try {
      const dataUrl = await readFileAsDataUrl(file);
      const dims = await measureImageDimensions(dataUrl);
      const cleanName = file.name.replace(/\.[^.]+$/, '') || 'Custom Image';

      let storedSrc = dataUrl;
      if (extension !== 'svg') {
        try {
          const metadata = await uploadService.uploadTemplate(file, festivalId, tenantId, 'graphics', extension);
          storedSrc = `b2://${metadata.object_key}`;
          setImageUploadNotice(`Added "${cleanName}" and saved to festival media.`);
        } catch {
          // Graceful embedded fallback so users can still add logos/footer banners offline
          storedSrc = dataUrl;
          setImageUploadNotice(`Added "${cleanName}" directly onto the poster.`);
        }
      } else {
        setImageUploadNotice(`Added SVG graphic "${cleanName}" onto the poster.`);
      }

      insertImageLayer(cleanName, storedSrc, dims.width, dims.height);
      setRecentImages((prev) => [
        {
          id: `img_${Date.now()}`,
          name: cleanName,
          src: storedSrc,
          previewUrl: dataUrl,
          width: dims.width,
          height: dims.height,
        },
        ...prev.slice(0, 7),
      ]);
    } catch (error) {
      setImageUploadError(error instanceof Error ? error.message : 'Image upload failed.');
    } finally {
      setIsUploadingImage(false);
    }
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
      fill: '#F7E117',
      align: 'left',
      overflowMode: 'auto-shrink',
      maxLines: 2,
    };
    addLayer(newLayer);
    setSelectedIds([newLayer.id]);
  };

  const handleAddText = () => {
    pushHistory(layers);
    const timestamp = Date.now();
    const newLayer: LayerData = {
      id: `text_${timestamp}`,
      type: 'text',
      version: '1.0',
      name: 'Text Layer',
      x: Math.round(canvasW / 2 - 200),
      y: Math.round(canvasH / 2 - 40),
      width: 400,
      height: 80,
      rotation: 0,
      scaleX: 1,
      scaleY: 1,
      isVisible: true,
      isLocked: false,
      lockProfile: 'editable',
      zIndex: nextZ(),
      opacity: 1,
      text: 'Double click to edit',
      fontFamily: 'Outfit',
      fontSize: 44,
      fontWeight: 700,
      fill: '#FFFFFF',
      align: 'center',
    };
    addLayer(newLayer);
    setSelectedIds([newLayer.id]);
  };

  return (
    <div style={styles.root}>
      <input
        ref={imageInputRef}
        type="file"
        accept="image/jpeg,image/png,image/webp,image/svg+xml"
        onChange={handleImageFileChange}
        style={{ display: 'none' }}
        aria-label="Choose an image to upload"
      />

      {/* Upload Custom Image / Logo / Footer Graphic */}
      <div style={styles.section}>
        <h3 style={styles.sectionTitle}>Custom Images &amp; Logos</h3>
        <button
          type="button"
          style={styles.uploadPrimaryBtn}
          onClick={() => imageInputRef.current?.click()}
          disabled={isUploadingImage}
          aria-busy={isUploadingImage}
        >
          <Upload size={16} />
          <span>{isUploadingImage ? 'Adding image…' : 'Upload Image / Logo / Footer'}</span>
        </button>
        <p style={styles.hintText}>
          Supports PNG (transparent logos), JPG, WEBP, or SVG. Drag and resize anywhere on the poster.
        </p>

        {imageUploadError && (
          <div role="alert" style={styles.errorBanner}>
            {imageUploadError}
          </div>
        )}
        {imageUploadNotice && (
          <div role="status" style={styles.okBanner}>
            {imageUploadNotice}
          </div>
        )}

        {recentImages.length > 0 && (
          <div style={styles.recentGrid}>
            {recentImages.map((item) => (
              <button
                key={item.id}
                type="button"
                onClick={() => insertImageLayer(item.name, item.src, item.width, item.height)}
                style={styles.recentThumbBtn}
                title={`Add ${item.name} again`}
              >
                <img src={item.previewUrl} alt={item.name} style={styles.recentThumbImg} />
                <span style={styles.recentThumbLabel}>{item.name}</span>
              </button>
            ))}
          </div>
        )}
      </div>

      {/* Festival & Poster Vector Graphics */}
      <div style={styles.section}>
        <h3 style={styles.sectionTitle}>Festival &amp; Poster Graphics</h3>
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
                <Icon size={22} color="#38BDF8" />
                <span style={styles.assetLabel}>{preset.label}</span>
              </button>
            );
          })}
        </div>
      </div>

      {/* Shapes & Dividers */}
      <div style={styles.section}>
        <h3 style={styles.sectionTitle}>Shapes &amp; Dividers</h3>
        <div style={styles.grid}>
          <button type="button" style={styles.assetBtn} onClick={handleAddText}>
            <Type size={22} color="var(--ps-muted)" />
            <span style={styles.assetLabel}>Text Box</span>
          </button>
          {BASIC_SHAPES.map((preset) => {
            const Icon = preset.icon;
            return (
              <button
                key={preset.id}
                type="button"
                style={styles.assetBtn}
                onClick={() => handleAddElement(preset)}
              >
                <Icon size={22} color="var(--ps-muted)" />
                <span style={styles.assetLabel}>{preset.label}</span>
              </button>
            );
          })}
        </div>
      </div>

      {/* Dynamic Result Fields */}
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

      <div style={styles.infoBox}>
        <div style={{ display: 'flex', alignItems: 'center', gap: 6, marginBottom: 4 }}>
          <ImageIcon size={13} color="var(--ps-accent)" />
          <strong style={{ fontSize: 11, color: 'var(--ps-text)' }}>Pro tip</strong>
        </div>
        <p style={styles.infoText}>
          Select any added shape or image and open Properties to change colors, festival swatches, corner radius, shadows, or replace the image.
        </p>
      </div>
    </div>
  );
}

const styles: Record<string, React.CSSProperties> = {
  root: {
    flex: 1,
    overflowY: 'auto',
    padding: '16px',
    display: 'flex',
    flexDirection: 'column',
    gap: 20,
  },
  section: {
    display: 'flex',
    flexDirection: 'column',
    gap: 10,
  },
  sectionTitle: {
    fontSize: 11,
    fontWeight: 700,
    color: 'var(--ps-text)',
    textTransform: 'uppercase',
    letterSpacing: '0.06em',
    margin: 0,
  },
  uploadPrimaryBtn: {
    width: '100%',
    display: 'flex',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
    padding: '11px 14px',
    backgroundColor: '#0EA5E9',
    color: '#0F172A',
    border: 'none',
    borderRadius: 8,
    fontSize: 12,
    fontWeight: 700,
    cursor: 'pointer',
  },
  hintText: {
    fontSize: 11,
    color: 'var(--ps-muted)',
    lineHeight: 1.45,
    margin: 0,
  },
  errorBanner: {
    padding: '8px 10px',
    borderRadius: 6,
    backgroundColor: '#FEF2F2',
    color: '#B91C1C',
    fontSize: 11,
    border: '1px solid #FECACA',
  },
  okBanner: {
    padding: '8px 10px',
    borderRadius: 6,
    backgroundColor: '#ECFDF5',
    color: '#047857',
    fontSize: 11,
    border: '1px solid #A7F3D0',
  },
  recentGrid: {
    display: 'grid',
    gridTemplateColumns: 'repeat(3, 1fr)',
    gap: 8,
  },
  recentThumbBtn: {
    display: 'flex',
    flexDirection: 'column',
    alignItems: 'center',
    gap: 4,
    padding: 6,
    borderRadius: 8,
    border: '1px solid var(--ps-border)',
    backgroundColor: 'var(--ps-surface-muted)',
    cursor: 'pointer',
    overflow: 'hidden',
  },
  recentThumbImg: {
    width: '100%',
    height: 46,
    objectFit: 'contain',
    borderRadius: 4,
  },
  recentThumbLabel: {
    fontSize: 10,
    color: 'var(--ps-muted)',
    maxWidth: '100%',
    overflow: 'hidden',
    textOverflow: 'ellipsis',
    whiteSpace: 'nowrap',
  },
  grid: {
    display: 'grid',
    gridTemplateColumns: 'repeat(2, 1fr)',
    gap: 8,
  },
  assetBtn: {
    display: 'flex',
    flexDirection: 'column',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
    padding: '14px 10px',
    backgroundColor: 'var(--ps-surface-muted)',
    border: '1px solid var(--ps-border)',
    borderRadius: 8,
    cursor: 'pointer',
    transition: 'all 0.15s ease',
  },
  assetLabel: {
    fontSize: 11,
    color: 'var(--ps-text)',
    fontWeight: 600,
    textAlign: 'center',
  },
  chipWrap: {
    display: 'flex',
    flexWrap: 'wrap',
    gap: 6,
  },
  dataChipBtn: {
    padding: '6px 10px',
    borderRadius: 6,
    border: '1px solid var(--ps-border)',
    backgroundColor: 'var(--ps-surface-muted)',
    color: 'var(--ps-text)',
    fontSize: 11,
    fontWeight: 600,
    cursor: 'pointer',
  },
  infoBox: {
    padding: '12px',
    backgroundColor: 'var(--ps-accent-soft)',
    border: '1px solid var(--ps-border)',
    borderRadius: 8,
  },
  infoText: {
    fontSize: 11,
    color: 'var(--ps-muted)',
    lineHeight: 1.5,
    margin: 0,
  },
};
