import React, { useEffect, useRef } from 'react';
import {
  Circle as KonvaCircle,
  Ellipse,
  Group,
  Image as KonvaImage,
  Line,
  Path,
  Rect,
  RegularPolygon,
  Star,
  Text,
  Transformer,
} from 'react-konva';
import useImage from 'use-image';
import type { LayerData } from '../Stores/layerStore';
import { useResolvedImageUrl } from '../../../../core/hooks/useResolvedImageUrl';

interface EditableVisualNodeProps {
  layer: LayerData;
  isSelected?: boolean;
  interactive?: boolean;
  onSelect?: (event: any) => void;
  onDragEnd?: (id: string, x: number, y: number) => void;
  onTransformEnd?: (id: string, node: any, activeAnchor?: string) => void;
  onContextMenu?: (event: any) => void;
  resolvedSource?: string;
  onAssetStatus?: (id: string, status: 'loading' | 'loaded' | 'failed') => void;
}

function renderVectorShape(
  layer: LayerData,
  effectProps: {
    shadowColor?: string;
    shadowBlur: number;
    shadowOffsetX: number;
    shadowOffsetY: number;
  },
) {
  const w = Math.max(4, layer.width);
  const h = Math.max(4, layer.height);
  const fill = layer.fill || '#CBD5E1';
  const stroke = layer.stroke || undefined;
  const strokeWidth = layer.strokeWidth || 0;
  const kind = layer.shapeKind || 'rect';

  switch (kind) {
    case 'circle':
      return (
        <Ellipse
          x={w / 2}
          y={h / 2}
          radiusX={Math.max(1, w / 2)}
          radiusY={Math.max(1, h / 2)}
          fill={fill}
          stroke={stroke}
          strokeWidth={strokeWidth}
          {...effectProps}
        />
      );

    case 'ring': {
      const ringStroke = Math.max(2, strokeWidth || Math.round(Math.min(w, h) * 0.1));
      return (
        <Ellipse
          x={w / 2}
          y={h / 2}
          radiusX={Math.max(2, w / 2 - ringStroke / 2)}
          radiusY={Math.max(2, h / 2 - ringStroke / 2)}
          fill="rgba(0,0,0,0)"
          stroke={stroke || fill}
          strokeWidth={ringStroke}
          {...effectProps}
        />
      );
    }

    case 'concentric-2':
    case 'concentric-3': {
      const outerStroke = Math.max(1.5, strokeWidth || Math.min(w, h) * 0.055);
      const outerR = Math.max(2, Math.min(w, h) / 2 - outerStroke / 2);
      const innerFactor = kind === 'concentric-2' ? 0.72 : 0.48;
      return (
        <>
          <KonvaCircle
            x={w / 2}
            y={h / 2}
            radius={outerR}
            fill="rgba(0,0,0,0)"
            stroke={stroke || fill}
            strokeWidth={outerStroke}
            {...effectProps}
          />
          <KonvaCircle
            x={w / 2}
            y={h / 2}
            radius={Math.max(2, outerR * innerFactor)}
            fill={fill}
          />
        </>
      );
    }

    case 'line':
      return (
        <Rect
          x={0}
          y={Math.max(0, h / 2 - Math.max(2, h) / 2)}
          width={w}
          height={Math.max(2, h)}
          fill={fill}
          cornerRadius={layer.cornerRadius ?? Math.round(Math.min(w, h) / 2)}
          {...effectProps}
        />
      );

    case 'star': {
      const outerR = Math.max(4, Math.min(w, h) / 2);
      return (
        <Star
          x={w / 2}
          y={h / 2}
          numPoints={5}
          innerRadius={outerR * 0.44}
          outerRadius={outerR}
          fill={fill}
          stroke={stroke}
          strokeWidth={strokeWidth}
          {...effectProps}
        />
      );
    }

    case 'triangle': {
      const radius = Math.max(4, Math.min(w, h) / 2);
      return (
        <RegularPolygon
          x={w / 2}
          y={h * 0.58}
          sides={3}
          radius={radius}
          fill={fill}
          stroke={stroke}
          strokeWidth={strokeWidth}
          {...effectProps}
        />
      );
    }

    case 'badge': {
      const outerR = Math.max(6, Math.min(w, h) / 2);
      return (
        <>
          <Star
            x={w / 2}
            y={h / 2}
            numPoints={12}
            innerRadius={outerR * 0.82}
            outerRadius={outerR}
            fill={fill}
            stroke={stroke}
            strokeWidth={strokeWidth}
            {...effectProps}
          />
          <KonvaCircle
            x={w / 2}
            y={h / 2}
            radius={outerR * 0.64}
            fill="rgba(255,255,255,0.16)"
            stroke={stroke || '#FFFFFF'}
            strokeWidth={Math.max(1.5, outerR * 0.04)}
          />
        </>
      );
    }

    case 'ribbon': {
      const sx = w / 240;
      const sy = h / 72;
      return (
        <Group scaleX={sx} scaleY={sy}>
          <Path
            data="M 0 12 L 240 12 L 222 36 L 240 60 L 0 60 L 18 36 Z"
            fill={fill}
            stroke={stroke}
            strokeWidth={strokeWidth}
            {...effectProps}
          />
        </Group>
      );
    }

    case 'fountain-pen': {
      // Normalized 240 x 250 vector fountain pen nib + sweeping ink flourish
      // faithfully matching the Royal Result Editorial poster graphic.
      const sx = w / 240;
      const sy = h / 250;
      const detailColor = stroke || '#0B2154';
      return (
        <Group scaleX={sx} scaleY={sy}>
          {/* Sweeping calligraphy flourish stroke beneath the nib */}
          <Path
            data="M 38 175 C 24 196, 52 212, 96 196 C 144 178, 198 142, 224 140 C 234 140, 232 152, 212 168"
            stroke={fill}
            strokeWidth={5.5}
            lineCap="round"
            fill="rgba(0,0,0,0)"
            {...effectProps}
          />
          {/* Nib ferrule / rectangular collar at top-right */}
          <Path
            data="M 122 24 L 154 0 L 200 32 L 169 57 Z"
            fill={fill}
            stroke={detailColor}
            strokeWidth={2}
            lineJoin="round"
            {...effectProps}
          />
          {/* Main flared golden fountain pen nib pointing down-left */}
          <Path
            data="M 118 34 L 166 68 C 145 96, 134 114, 134 134 C 102 146, 68 158, 30 178 C 46 136, 57 98, 54 68 C 78 60, 99 49, 118 34 Z"
            fill={fill}
            stroke={detailColor}
            strokeWidth={2}
            lineJoin="round"
            {...effectProps}
          />
          {/* Ink slit from nib tip to breather hole */}
          <Line
            points={[32, 175, 102, 106]}
            stroke={detailColor}
            strokeWidth={4.5}
            lineCap="round"
          />
          {/* Central breather hole */}
          <KonvaCircle
            x={106}
            y={102}
            radius={12}
            fill={detailColor}
          />
        </Group>
      );
    }

    case 'trophy': {
      const sx = w / 200;
      const sy = h / 200;
      return (
        <Group scaleX={sx} scaleY={sy}>
          {/* Trophy handles */}
          <Path
            data="M 52 38 C 20 38, 18 82, 46 96 C 54 100, 62 98, 66 94"
            stroke={fill}
            strokeWidth={11}
            lineCap="round"
            fill="rgba(0,0,0,0)"
            {...effectProps}
          />
          <Path
            data="M 148 38 C 180 38, 182 82, 154 96 C 146 100, 138 98, 134 94"
            stroke={fill}
            strokeWidth={11}
            lineCap="round"
            fill="rgba(0,0,0,0)"
            {...effectProps}
          />
          {/* Trophy cup body */}
          <Path
            data="M 50 22 L 150 22 L 142 86 C 138 114, 120 130, 100 130 C 80 130, 62 114, 58 86 Z"
            fill={fill}
            stroke={stroke}
            strokeWidth={strokeWidth}
            {...effectProps}
          />
          {/* Stem + Pedestal */}
          <Rect x={90} y={128} width={20} height={32} fill={fill} />
          <Rect x={62} y={156} width={76} height={14} cornerRadius={4} fill={fill} />
          <Rect x={48} y={170} width={104} height={16} cornerRadius={6} fill={fill} />
        </Group>
      );
    }

    case 'mic': {
      const sx = w / 200;
      const sy = h / 200;
      return (
        <Group scaleX={sx} scaleY={sy}>
          {/* Mic capsule */}
          <Rect
            x={72}
            y={18}
            width={56}
            height={92}
            cornerRadius={28}
            fill={fill}
            stroke={stroke}
            strokeWidth={strokeWidth}
            {...effectProps}
          />
          {/* Cradle U-arc */}
          <Path
            data="M 52 86 C 52 126, 74 140, 100 140 C 126 140, 148 126, 148 86"
            stroke={fill}
            strokeWidth={10}
            lineCap="round"
            fill="rgba(0,0,0,0)"
          />
          {/* Stand */}
          <Rect x={94} y={140} width={12} height={34} fill={fill} />
          <Rect x={62} y={172} width={76} height={12} cornerRadius={6} fill={fill} />
        </Group>
      );
    }

    case 'rounded-rect':
    case 'rect':
    default:
      return (
        <Rect
          width={w}
          height={h}
          fill={fill}
          stroke={stroke}
          strokeWidth={strokeWidth}
          cornerRadius={layer.cornerRadius ?? (kind === 'rounded-rect' ? 16 : 0)}
          {...effectProps}
        />
      );
  }
}

export function EditableVisualNode({
  layer,
  isSelected = false,
  interactive = false,
  onSelect,
  onDragEnd,
  onTransformEnd,
  onContextMenu,
  resolvedSource,
  onAssetStatus,
}: EditableVisualNodeProps) {
  const nodeRef = useRef<any>(null);
  const transformerRef = useRef<any>(null);
  const resolvedByHook = useResolvedImageUrl(!resolvedSource && layer.type === 'image' ? layer.src : undefined);
  const source = resolvedSource || resolvedByHook;
  const [image, imageStatus] = useImage(source || '', 'anonymous');
  const canEdit = interactive && !layer.isLocked && layer.lockProfile !== 'fully-locked' && layer.lockProfile !== 'semi-locked';
  const commonProps = {
    x: layer.x,
    y: layer.y,
    width: layer.width,
    height: layer.height,
    rotation: layer.rotation || 0,
    scaleX: layer.scaleX || 1,
    scaleY: layer.scaleY || 1,
    opacity: layer.opacity ?? 1,
    visible: layer.isVisible !== false,
    draggable: canEdit,
    onClick: interactive ? onSelect : undefined,
    onTap: interactive ? onSelect : undefined,
    onDragEnd: interactive ? (event: any) => onDragEnd?.(layer.id, event.target.x(), event.target.y()) : undefined,
    onTransformEnd: interactive ? () => onTransformEnd?.(layer.id, nodeRef.current, transformerRef.current?.getActiveAnchor()) : undefined,
    onContextMenu: interactive ? (event: any) => {
      event.cancelBubble = true;
      onContextMenu?.(event.evt);
    } : undefined,
  };
  const effectProps = {
    shadowColor: layer.shadowColor || undefined,
    shadowBlur: layer.shadowBlur || 0,
    shadowOffsetX: layer.shadowOffsetX || 0,
    shadowOffsetY: layer.shadowOffsetY || 0,
  };

  useEffect(() => {
    if (layer.type === 'image') {
      onAssetStatus?.(layer.id, !source ? 'loading' : imageStatus === 'loaded' ? 'loaded' : imageStatus === 'failed' ? 'failed' : 'loading');
    }
  }, [imageStatus, layer.id, layer.type, onAssetStatus, source]);

  useEffect(() => {
    if (!isSelected || !canEdit || !transformerRef.current || !nodeRef.current) return;
    transformerRef.current.nodes([nodeRef.current]);
    transformerRef.current.getLayer()?.batchDraw();
  }, [isSelected, canEdit, layer.width, layer.height, image]);

  const renderer = layer.type === 'shape' ? (
    <Group ref={nodeRef} {...commonProps}>
      {renderVectorShape(layer, effectProps)}
    </Group>
  ) : image ? (
    <Group
      ref={nodeRef}
      {...commonProps}
      clipFunc={(context) => {
        const radius = Math.min(Math.max(0, layer.cornerRadius || 0), layer.width / 2, layer.height / 2);
        context.beginPath();
        context.moveTo(radius, 0);
        context.lineTo(layer.width - radius, 0);
        context.arcTo(layer.width, 0, layer.width, radius, radius);
        context.lineTo(layer.width, layer.height - radius);
        context.arcTo(layer.width, layer.height, layer.width - radius, layer.height, radius);
        context.lineTo(radius, layer.height);
        context.arcTo(0, layer.height, 0, layer.height - radius, radius);
        context.lineTo(0, radius);
        context.arcTo(0, 0, radius, 0, radius);
        context.closePath();
      }}
    >
      <KonvaImage image={image} width={layer.width} height={layer.height} {...effectProps} />
      {layer.stroke && layer.strokeWidth ? (
        <Rect
          width={layer.width}
          height={layer.height}
          cornerRadius={layer.cornerRadius || 0}
          fillEnabled={false}
          stroke={layer.stroke}
          strokeWidth={layer.strokeWidth}
          listening={false}
        />
      ) : null}
    </Group>
  ) : interactive && layer.isVisible !== false ? (
    <Group
      ref={nodeRef}
      {...commonProps}
      onClick={onSelect}
      onTap={onSelect}
    >
      <Rect width={layer.width} height={layer.height} fill="#F1F5F9" stroke="#94A3B8" dash={[6, 4]} />
      <Text width={layer.width} height={layer.height} text="Image unavailable" fontSize={14} align="center" verticalAlign="middle" fill="#475569" listening={false} />
    </Group>
  ) : null;

  if (!renderer) return null;

  return (
    <>
      {renderer}
      {interactive && isSelected && canEdit && (
        <Transformer
          ref={transformerRef}
          rotateEnabled
          keepRatio={layer.type === 'image'}
          borderStroke="#0EA5E9"
          borderStrokeWidth={2}
          anchorSize={10}
          anchorCornerRadius={5}
          anchorStroke="#0EA5E9"
          anchorFill="#FFFFFF"
          padding={4}
          boundBoxFunc={(oldBox, newBox) => newBox.width < 8 || newBox.height < 8 ? oldBox : newBox}
        />
      )}
    </>
  );
}

interface GroupSelectionNodeProps {
  group: LayerData;
  bounds: { x: number; y: number; width: number; height: number };
  isSelected: boolean;
  onSelect: (event: any) => void;
  onDragEnd: (id: string, x: number, y: number, width: number, height: number) => void;
  onTransformEnd: (id: string, x: number, y: number, width: number, height: number) => void;
}

export function GroupSelectionNode({ group, bounds, isSelected, onSelect, onDragEnd, onTransformEnd }: GroupSelectionNodeProps) {
  const nodeRef = useRef<any>(null);
  const transformerRef = useRef<any>(null);
  const canEdit = !group.isLocked && group.lockProfile === 'editable';

  useEffect(() => {
    if (!isSelected || !canEdit || !nodeRef.current || !transformerRef.current) return;
    transformerRef.current.nodes([nodeRef.current]);
    transformerRef.current.getLayer()?.batchDraw();
  }, [isSelected, canEdit, bounds.x, bounds.y, bounds.width, bounds.height]);

  return (
    <>
      <Rect
        ref={nodeRef}
        x={bounds.x}
        y={bounds.y}
        width={Math.max(1, bounds.width)}
        height={Math.max(1, bounds.height)}
        fill="rgba(255,255,255,0.008)"
        stroke={isSelected ? '#0EA5E9' : 'rgba(14,165,233,0.45)'}
        dash={isSelected ? undefined : [5, 4]}
        strokeWidth={isSelected ? 1.5 : 1}
        listening
        draggable={canEdit}
        onClick={onSelect}
        onTap={onSelect}
        onDragEnd={(event) => onDragEnd(group.id, event.target.x(), event.target.y(), bounds.width, bounds.height)}
        onTransformEnd={() => {
          const node = nodeRef.current;
          if (!node) return;
          onTransformEnd(group.id, node.x(), node.y(), node.width() * node.scaleX(), node.height() * node.scaleY());
          node.scaleX(1);
          node.scaleY(1);
        }}
      />
      {isSelected && canEdit && (
        <Transformer
          ref={transformerRef}
          rotateEnabled={false}
          keepRatio={false}
          borderStroke="#0EA5E9"
          borderStrokeWidth={2}
          anchorSize={10}
          anchorCornerRadius={5}
          anchorStroke="#0EA5E9"
          anchorFill="#FFFFFF"
          padding={4}
          boundBoxFunc={(oldBox, newBox) => newBox.width < 12 || newBox.height < 12 ? oldBox : newBox}
        />
      )}
    </>
  );
}
