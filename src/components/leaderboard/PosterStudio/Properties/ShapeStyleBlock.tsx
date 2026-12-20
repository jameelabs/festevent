import { coreColor } from '@/constants/coreTheme';
import React, { useRef, useState } from 'react';
import Accordion from './Accordion';
import ColorField from './fields/ColorField';
import SliderField from './fields/SliderField';
import { useLayerStore, type LayerData } from '../Stores/layerStore';
import { useHistoryStore } from '../Stores/historyStore';
import { uploadService } from '../../../../services/storage/uploadService';
import { Upload } from 'lucide-react';

interface ShapeStyleBlockProps {
  layer: LayerData;
  festivalId: string;
  tenantId: string;
}

const FESTIVAL_SWATCHES = [
  '#0B2154',
  '#21386C',
  '#3E5BF6',
  '#F7E117',
  '#FFFFFF',
  '#B81D1D',
  '#0F766E',
  '#111827',
];

const SHAPE_OPTIONS: { value: NonNullable<LayerData['shapeKind']>; label: string }[] = [
  { value: 'rect', label: 'Rectangle' },
  { value: 'rounded-rect', label: 'Rounded Badge' },
  { value: 'circle', label: 'Solid Circle' },
  { value: 'ring', label: 'Outline Ring' },
  { value: 'concentric-2', label: '2nd Rank Marker' },
  { value: 'concentric-3', label: '3rd Rank Marker' },
  { value: 'line', label: 'Divider Bar' },
  { value: 'star', label: 'Star' },
  { value: 'triangle', label: 'Triangle' },
  { value: 'badge', label: 'Award Seal' },
  { value: 'ribbon', label: 'Banner Ribbon' },
  { value: 'fountain-pen', label: 'Fountain Pen Nib' },
  { value: 'trophy', label: 'Festival Trophy' },
  { value: 'mic', label: 'Stage Microphone' },
];

function fileToDataUrl(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result || ''));
    reader.onerror = () => reject(new Error('Could not read the selected image file.'));
    reader.readAsDataURL(file);
  });
}

export default function ShapeStyleBlock({ layer, festivalId, tenantId }: ShapeStyleBlockProps) {
  const { updateLayer, layers } = useLayerStore();
  const history = useHistoryStore();
  const replaceInputRef = useRef<HTMLInputElement>(null);
  const [replacing, setReplacing] = useState(false);
  const [replaceError, setReplaceError] = useState('');

  if (layer.type !== 'shape' && layer.type !== 'image') return null;

  const commit = (patch: Partial<LayerData>) => {
    history.push(layers);
    updateLayer(layer.id, patch);
  };

  const handleReplaceImage = async (event: React.ChangeEvent<HTMLInputElement>) => {
    const file = event.currentTarget.files?.[0];
    event.currentTarget.value = '';
    if (!file) return;
    setReplaceError('');
    setReplacing(true);
    try {
      const ext = file.name.split('.').pop()?.toLowerCase() || 'png';
      let nextSrc = '';
      if (['jpg', 'jpeg', 'png', 'webp'].includes(ext)) {
        try {
          const uploaded = await uploadService.uploadTemplate(
            file,
            festivalId,
            tenantId,
            'graphics',
            ext === 'jpeg' ? 'jpg' : ext,
          );
          nextSrc = `b2://${uploaded.object_key}`;
        } catch {
          nextSrc = await fileToDataUrl(file);
        }
      } else {
        nextSrc = await fileToDataUrl(file);
      }
      commit({ src: nextSrc, name: file.name.replace(/\.[^.]+$/, '') || layer.name });
    } catch (err) {
      setReplaceError(err instanceof Error ? err.message : 'Failed to replace image.');
    } finally {
      setReplacing(false);
    }
  };

  if (layer.type === 'image') {
    return (
      <Accordion title="Image Style">
        <input
          ref={replaceInputRef}
          type="file"
          accept="image/jpeg,image/png,image/webp,image/svg+xml"
          onChange={handleReplaceImage}
          style={{ display: 'none' }}
          aria-label="Replace selected image"
        />
        <button
          type="button"
          onClick={() => replaceInputRef.current?.click()}
          disabled={replacing}
          style={styles.replaceBtn}
        >
          <Upload size={14} />
          {replacing ? 'Replacing image…' : 'Replace Image'}
        </button>
        {replaceError ? <div style={styles.errorText}>{replaceError}</div> : null}

        <SliderField
          label="Corner Radius"
          value={layer.cornerRadius ?? 0}
          min={0}
          max={Math.round(Math.min(layer.width, layer.height) / 2)}
          step={1}
          onChange={(v) => commit({ cornerRadius: v })}
        />
      </Accordion>
    );
  }

  return (
    <Accordion title="Element Style">
      <div>
        <label style={styles.smallLabel}>Element Shape</label>
        <select
          value={layer.shapeKind || 'rect'}
          onChange={(e) => commit({ shapeKind: e.target.value as LayerData['shapeKind'] })}
          style={styles.select}
          aria-label="Element shape"
        >
          {SHAPE_OPTIONS.map((option) => (
            <option key={option.value} value={option.value}>
              {option.label}
            </option>
          ))}
        </select>
      </div>

      <ColorField
        label="Fill Color"
        value={layer.fill || '#CBD5E1'}
        onChange={(v) => commit({ fill: v })}
      />

      <div>
        <label style={styles.smallLabel}>Festival Swatches</label>
        <div style={styles.swatchRow}>
          {FESTIVAL_SWATCHES.map((hex) => (
            <button
              key={hex}
              type="button"
              onClick={() => commit({ fill: hex })}
              title={`Set color ${hex}`}
              aria-label={`Set color ${hex}`}
              style={{
                ...styles.swatch,
                backgroundColor: hex,
                outline:
                  (layer.fill || '').toLowerCase() === hex.toLowerCase()
                    ? '2px solid #38BDF8'
                    : '1px solid rgba(148,163,184,0.45)',
              }}
            />
          ))}
        </div>
      </div>

      {(layer.shapeKind === 'rect' || layer.shapeKind === 'rounded-rect' || !layer.shapeKind) && (
        <SliderField
          label="Corner Radius"
          value={layer.cornerRadius ?? 0}
          min={0}
          max={Math.max(40, Math.round(Math.min(layer.width, layer.height) / 2))}
          step={1}
          onChange={(v) => commit({ cornerRadius: v })}
        />
      )}
    </Accordion>
  );
}

const styles: Record<string, React.CSSProperties> = {
  smallLabel: {
    fontSize: 10,
    color: coreColor('#94A3B8', 'textSubtle'),
    fontFamily: 'Outfit_400Regular',
    fontWeight: 600,
    textTransform: 'uppercase',
    letterSpacing: '0.5px',
    display: 'block',
    marginBottom: 4,
  },
  select: {
    width: '100%',
    padding: '7px 8px',
    borderRadius: 8,
    border: `1px solid ${coreColor('#2a2a2a', 'border')}`,
    backgroundColor: coreColor('#171717', 'surfaceStrong'),
    color: coreColor('#E2E8F0', 'text'),
    fontSize: 12,
    fontFamily: 'Outfit_400Regular',
    outline: 'none',
  },
  swatchRow: {
    display: 'flex',
    flexWrap: 'wrap',
    gap: 8,
    marginTop: 4,
  },
  swatch: {
    width: 24,
    height: 24,
    borderRadius: 12,
    border: 'none',
    cursor: 'pointer',
    padding: 0,
  },
  replaceBtn: {
    width: '100%',
    display: 'flex',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
    padding: '8px 12px',
    borderRadius: 8,
    border: `1px solid ${coreColor('#334155', 'border')}`,
    backgroundColor: coreColor('#1e293b', 'surfaceStrong'),
    color: coreColor('#E2E8F0', 'text'),
    fontSize: 12,
    fontWeight: 600,
    cursor: 'pointer',
  },
  errorText: {
    fontSize: 11,
    color: '#EF4444',
    marginTop: 4,
  },
};
