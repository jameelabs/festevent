import { coreColor } from '@/constants/coreTheme';
import React, { useEffect, useState } from 'react';
import { useTemplateStore } from '../Stores/templateStore';
import { useLayerStore } from '../Stores/layerStore';
import { useHistoryStore } from '../Stores/historyStore';
import { Monitor, Image as ImageIcon, Camera, SlidersHorizontal } from 'lucide-react';
import {
  INSTAGRAM_POSTER_PRESETS,
  OTHER_POSTER_PRESETS,
  PosterDimensionPreset,
  formatAspectRatio,
  resizeLayersForDimensions,
  validateCustomDimensions,
} from '../Utils/posterDimensions';

interface CanvasSizeBlockProps {
  onResized?: () => void;
}

function PresetRatioPreview({ width, height, active }: { width: number; height: number; active: boolean }) {
  const maxBox = 24;
  const ratio = width / Math.max(1, height);
  const w = ratio >= 1 ? maxBox : Math.max(10, Math.round(maxBox * ratio));
  const h = ratio <= 1 ? maxBox : Math.max(10, Math.round(maxBox / ratio));
  return (
    <div
      style={{
        width: 28,
        height: 28,
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'center',
      }}
    >
      <div
        style={{
          width: w,
          height: h,
          borderRadius: 3,
          border: `1.8px solid ${active ? '#2563EB' : '#64748B'}`,
          backgroundColor: active ? 'rgba(37, 99, 235, 0.14)' : 'rgba(100, 116, 139, 0.08)',
        }}
      />
    </div>
  );
}

export default function CanvasSizeBlock({ onResized }: CanvasSizeBlockProps) {
  const { activeTemplate, updateTemplateMeta } = useTemplateStore();
  const { layers, setLayers } = useLayerStore();
  const pushHistory = useHistoryStore((state) => state.push);

  const currentWidth = activeTemplate?.width || 1080;
  const currentHeight = activeTemplate?.height || 1440;
  const currentRatio = activeTemplate?.aspect_ratio || formatAspectRatio(currentWidth, currentHeight);

  const [customWidth, setCustomWidth] = useState(String(currentWidth));
  const [customHeight, setCustomHeight] = useState(String(currentHeight));
  const [customError, setCustomError] = useState<string | null>(null);

  useEffect(() => {
    setCustomWidth(String(currentWidth));
    setCustomHeight(String(currentHeight));
  }, [currentWidth, currentHeight]);

  const applyDimensions = (newWidth: number, newHeight: number, aspectRatio: string) => {
    if (currentWidth === newWidth && currentHeight === newHeight && currentRatio === aspectRatio) {
      onResized?.();
      return;
    }

    pushHistory(layers);

    const scaleX = newWidth / Math.max(1, currentWidth);
    const scaleY = newHeight / Math.max(1, currentHeight);
    const maxScale = Math.max(scaleX, scaleY);

    const resizedLayers = resizeLayersForDimensions(layers, currentWidth, currentHeight, newWidth, newHeight);
    setLayers(resizedLayers);

    const prevBg = activeTemplate?.background_transform || { scale: 1, x: 0, y: 0 };
    const nextBgTransform = {
      ...prevBg,
      scale: Number((prevBg.scale * maxScale).toFixed(4)),
      x: Math.round(prevBg.x * scaleX),
      y: Math.round(prevBg.y * scaleY),
    };

    updateTemplateMeta({
      width: newWidth,
      height: newHeight,
      aspect_ratio: aspectRatio,
      background_transform: nextBgTransform,
    });
    setCustomError(null);
    onResized?.();
  };

  const handlePresetClick = (preset: PosterDimensionPreset) => {
    applyDimensions(preset.width, preset.height, preset.aspectRatio);
  };

  const handleApplyCustom = () => {
    const parsedW = Number(customWidth);
    const parsedH = Number(customHeight);
    const validation = validateCustomDimensions(parsedW, parsedH);
    if (!validation.valid) {
      setCustomError(validation.error);
      return;
    }
    const ratio = formatAspectRatio(validation.width, validation.height);
    applyDimensions(validation.width, validation.height, ratio);
  };

  const renderPresetCard = (preset: PosterDimensionPreset) => {
    const isActive = currentWidth === preset.width && currentHeight === preset.height;
    return (
      <button
        key={preset.id}
        type="button"
        onClick={() => handlePresetClick(preset)}
        data-testid={`dimension-preset-${preset.id}`}
        style={{
          display: 'flex',
          flexDirection: 'column',
          alignItems: 'center',
          justifyContent: 'center',
          gap: 3,
          padding: '10px 8px',
          background: isActive ? '#EFF6FF' : '#FFFFFF',
          border: isActive ? '1.5px solid #2563EB' : '1px solid #CBD5E1',
          borderRadius: 8,
          cursor: 'pointer',
          transition: 'all 0.15s ease',
          color: isActive ? '#1D4ED8' : '#334155',
          textAlign: 'center',
        }}
      >
        <PresetRatioPreview width={preset.width} height={preset.height} active={isActive} />
        <div style={{ fontSize: 11, fontWeight: 700, lineHeight: 1.2 }}>{preset.label}</div>
        <div style={{ fontSize: 10, fontWeight: 600, color: isActive ? '#2563EB' : '#64748B' }}>
          {preset.aspectRatio} · {preset.width}×{preset.height}
        </div>
      </button>
    );
  };

  return (
    <div style={{ padding: 14, background: '#F8FAFC', borderBottom: `1px solid ${coreColor('#E2E8F0', 'border')}`, color: '#0F172A' }}>
      <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: 10 }}>
        <div style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
          <ImageIcon size={15} color="#475569" />
          <h3 style={{ fontSize: 12, fontWeight: 800, color: '#0F172A', margin: 0, letterSpacing: '0.04em' }}>
            POSTER DIMENSIONS
          </h3>
        </div>
        <span style={{ fontSize: 10, fontWeight: 700, color: '#1D4ED8', background: '#DBEAFE', padding: '2px 7px', borderRadius: 5 }}>
          {currentRatio} · {currentWidth}×{currentHeight}
        </span>
      </div>

      {/* Instagram Poster Sizes */}
      <div style={{ display: 'flex', alignItems: 'center', gap: 5, marginBottom: 7 }}>
        <Camera size={13} color="#E1306C" />
        <span style={{ fontSize: 11, fontWeight: 700, color: '#334155' }}>Instagram Poster Sizes</span>
      </div>
      <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 7, marginBottom: 12 }}>
        {INSTAGRAM_POSTER_PRESETS.map(renderPresetCard)}
      </div>

      {/* Other & Print Sizes */}
      <div style={{ display: 'flex', alignItems: 'center', gap: 5, marginBottom: 7 }}>
        <Monitor size={13} color="#475569" />
        <span style={{ fontSize: 11, fontWeight: 700, color: '#334155' }}>Stage & Print</span>
      </div>
      <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 7, marginBottom: 12 }}>
        {OTHER_POSTER_PRESETS.map(renderPresetCard)}
      </div>

      {/* Custom W x H */}
      <div style={{ borderTop: '1px solid #E2E8F0', paddingTop: 10 }}>
        <div style={{ display: 'flex', alignItems: 'center', gap: 5, marginBottom: 6 }}>
          <SlidersHorizontal size={12} color="#475569" />
          <span style={{ fontSize: 11, fontWeight: 700, color: '#334155' }}>Custom Size (px)</span>
        </div>
        <div style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
          <input
            type="number"
            min={300}
            max={4096}
            aria-label="Custom width in pixels"
            value={customWidth}
            onChange={(e) => {
              setCustomWidth(e.target.value);
              setCustomError(null);
            }}
            style={{
              width: 78,
              padding: '6px 8px',
              borderRadius: 6,
              border: '1px solid #CBD5E1',
              background: '#FFFFFF',
              color: '#0F172A',
              fontSize: 12,
              fontWeight: 600,
            }}
          />
          <span style={{ fontSize: 12, color: '#64748B', fontWeight: 700 }}>×</span>
          <input
            type="number"
            min={300}
            max={4096}
            aria-label="Custom height in pixels"
            value={customHeight}
            onChange={(e) => {
              setCustomHeight(e.target.value);
              setCustomError(null);
            }}
            style={{
              width: 78,
              padding: '6px 8px',
              borderRadius: 6,
              border: '1px solid #CBD5E1',
              background: '#FFFFFF',
              color: '#0F172A',
              fontSize: 12,
              fontWeight: 600,
            }}
          />
          <button
            type="button"
            onClick={handleApplyCustom}
            style={{
              flex: 1,
              padding: '6px 10px',
              borderRadius: 6,
              border: 'none',
              background: '#0F172A',
              color: '#FFFFFF',
              fontSize: 11,
              fontWeight: 700,
              cursor: 'pointer',
            }}
          >
            Apply
          </button>
        </div>
        {customError && (
          <div style={{ marginTop: 6, fontSize: 11, color: '#DC2626', fontWeight: 600 }}>
            {customError}
          </div>
        )}
      </div>
    </div>
  );
}
