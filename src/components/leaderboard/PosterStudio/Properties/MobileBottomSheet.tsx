import React, { useState, useEffect, useRef, useCallback } from 'react';
import { ChevronDown, ChevronUp, X } from 'lucide-react';
import type { LayerData } from '../Stores/layerStore';
import type { DockPanelType } from '../index';
import ControlDock, { getPanelTitle } from '../ControlDock/ControlDock';
import MinimalLayerInspector from './MinimalLayerInspector';
import VariableBindingPanel from '../Variables/VariableBindingPanel';
import { useTemplateStore } from '../Stores/templateStore';

interface MobileBottomSheetProps {
  selectedLayer: LayerData | null;
  activeTab: DockPanelType;
  isOpen: boolean;
  onClose: () => void;
  onSelectTab: (panel: DockPanelType) => void;
  festivalId: string;
  tenantId: string;
  currentTemplateId: string;
  setCurrentTemplateId: (id: string) => void;
  setShowCreateModal: (show: boolean) => void;
}

const DEFAULT_SHEET_HEIGHT_VH = 46;
const EXPANDED_SHEET_HEIGHT_VH = 76;
const BOTTOM_NAV_OFFSET_PX = 64;

export default function MobileBottomSheet({
  selectedLayer,
  activeTab,
  isOpen,
  onClose,
  onSelectTab,
  festivalId,
  tenantId,
  currentTemplateId,
  setCurrentTemplateId,
  setShowCreateModal,
}: MobileBottomSheetProps) {
  const { variables } = useTemplateStore();
  const [sheetHeight, setSheetHeight] = useState(DEFAULT_SHEET_HEIGHT_VH);
  const [isDragging, setIsDragging] = useState(false);
  const [startY, setStartY] = useState(0);
  const [startHeight, setStartHeight] = useState(DEFAULT_SHEET_HEIGHT_VH);
  const [showBinding, setShowBinding] = useState(false);
  const sheetRef = useRef<HTMLDivElement>(null);

  const showingLayerInspector = Boolean(selectedLayer && !activeTab);
  const shouldRender = isOpen && (Boolean(activeTab) || Boolean(selectedLayer));

  useEffect(() => {
    if (shouldRender) {
      setSheetHeight(DEFAULT_SHEET_HEIGHT_VH);
      setShowBinding(false);
    }
  }, [shouldRender, activeTab, selectedLayer?.id]);

  // Keep sheet clear of soft keyboard on mobile browsers
  useEffect(() => {
    if (typeof window === 'undefined') return;
    const vv = window.visualViewport;
    if (!vv) return;
    const handleResize = () => {
      const keyboardHeight = Math.max(0, window.innerHeight - (vv.height + vv.offsetTop));
      if (sheetRef.current) {
        sheetRef.current.style.bottom = `calc(${BOTTOM_NAV_OFFSET_PX + keyboardHeight}px + env(safe-area-inset-bottom))`;
      }
    };
    vv.addEventListener('resize', handleResize);
    return () => vv.removeEventListener('resize', handleResize);
  }, []);

  const handleTouchStart = useCallback(
    (e: React.TouchEvent) => {
      setIsDragging(true);
      setStartY(e.touches[0].clientY);
      setStartHeight(sheetHeight);
    },
    [sheetHeight],
  );

  const handleTouchMove = useCallback(
    (e: React.TouchEvent) => {
      if (!isDragging) return;
      const delta = startY - e.touches[0].clientY;
      const nextHeight = Math.min(82, Math.max(24, startHeight + (delta / window.innerHeight) * 100));
      setSheetHeight(nextHeight);
    },
    [isDragging, startY, startHeight],
  );

  const handleTouchEnd = useCallback(() => {
    setIsDragging(false);
    if (sheetHeight < 30) {
      onClose();
    } else if (sheetHeight > 60) {
      setSheetHeight(EXPANDED_SHEET_HEIGHT_VH);
    } else {
      setSheetHeight(DEFAULT_SHEET_HEIGHT_VH);
    }
  }, [sheetHeight, onClose]);

  if (!shouldRender) return null;

  const isExpanded = sheetHeight >= 60;
  const headerTitle = showingLayerInspector
    ? selectedLayer?.name || 'Edit Element'
    : getPanelTitle(activeTab);

  return (
    <div
      ref={sheetRef}
      role="dialog"
      aria-modal="false"
      aria-label={headerTitle}
      style={{
        ...styles.sheet,
        height: `${sheetHeight}vh`,
        bottom: `calc(${BOTTOM_NAV_OFFSET_PX}px + env(safe-area-inset-bottom))`,
        transition: isDragging ? 'none' : 'height 0.24s cubic-bezier(0.22, 1, 0.36, 1)',
      }}
    >
      {/* Drag Handle Strip */}
      <div
        style={styles.handleZone}
        onTouchStart={handleTouchStart}
        onTouchMove={handleTouchMove}
        onTouchEnd={handleTouchEnd}
      >
        <div style={styles.handleBar} />
      </div>

      {/* Sheet Header */}
      <div style={styles.headerRow}>
        <div style={styles.titleBlock}>
          <span style={styles.titleText}>{headerTitle}</span>
          {showingLayerInspector && selectedLayer?.type === 'text' && (
            <button
              type="button"
              onClick={() => setShowBinding((prev) => !prev)}
              style={{
                ...styles.headerChipBtn,
                ...(showBinding ? styles.headerChipBtnActive : {}),
              }}
            >
              {showBinding ? 'Style' : 'Bind Field'}
            </button>
          )}
        </div>

        <div style={styles.headerActions}>
          <button
            type="button"
            onClick={() => setSheetHeight(isExpanded ? DEFAULT_SHEET_HEIGHT_VH : EXPANDED_SHEET_HEIGHT_VH)}
            style={styles.iconBtn}
            aria-label={isExpanded ? 'Collapse sheet' : 'Expand sheet'}
            title={isExpanded ? 'Collapse sheet' : 'Expand sheet'}
          >
            {isExpanded ? <ChevronDown size={18} /> : <ChevronUp size={18} />}
          </button>
          <button
            type="button"
            onClick={onClose}
            style={styles.iconBtn}
            aria-label="Close bottom sheet"
            title="Close"
          >
            <X size={18} />
          </button>
        </div>
      </div>

      {/* Sheet Body */}
      <div style={styles.content}>
        {showingLayerInspector && selectedLayer ? (
          showBinding && selectedLayer.type === 'text' ? (
            <VariableBindingPanel variables={variables} />
          ) : (
            <MinimalLayerInspector
              layer={selectedLayer}
              festivalId={festivalId}
              tenantId={tenantId}
              onOpenUploads={() => onSelectTab('uploads')}
            />
          )
        ) : (
          <ControlDock
            mobile
            hideHeader
            activePanel={activeTab}
            onClose={onClose}
            onSelectPanel={onSelectTab}
            festivalId={festivalId}
            tenantId={tenantId}
            currentTemplateId={currentTemplateId}
            setCurrentTemplateId={setCurrentTemplateId}
            setShowCreateModal={setShowCreateModal}
          />
        )}
      </div>
    </div>
  );
}

const styles: Record<string, React.CSSProperties> = {
  sheet: {
    position: 'fixed',
    left: 0,
    right: 0,
    maxHeight: 'calc(100dvh - 130px - env(safe-area-inset-bottom))',
    zIndex: 8800,
    backgroundColor: '#FFFFFF',
    borderTopLeftRadius: 18,
    borderTopRightRadius: 18,
    borderTop: '1px solid #E2E8F0',
    boxShadow: '0 -10px 34px rgba(15, 23, 42, 0.14)',
    display: 'flex',
    flexDirection: 'column',
    overflow: 'hidden',
  },
  handleZone: {
    display: 'flex',
    justifyContent: 'center',
    alignItems: 'center',
    paddingTop: 10,
    paddingBottom: 6,
    cursor: 'grab',
    touchAction: 'none',
    flexShrink: 0,
  },
  handleBar: {
    width: 40,
    height: 4,
    borderRadius: 2,
    backgroundColor: '#CBD5E1',
  },
  headerRow: {
    display: 'flex',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 8,
    padding: '0 10px 6px 14px',
    borderBottom: '1px solid #E2E8F0',
    flexShrink: 0,
  },
  titleBlock: {
    display: 'flex',
    alignItems: 'center',
    gap: 8,
    minWidth: 0,
    flex: 1,
  },
  titleText: {
    fontSize: 14,
    fontWeight: 700,
    color: '#0F172A',
    whiteSpace: 'nowrap',
    overflow: 'hidden',
    textOverflow: 'ellipsis',
  },
  headerChipBtn: {
    minHeight: 34,
    padding: '4px 10px',
    borderRadius: 6,
    border: '1px solid #CBD5E1',
    backgroundColor: '#F8FAFC',
    color: '#334155',
    fontSize: 11,
    fontWeight: 700,
    cursor: 'pointer',
    touchAction: 'manipulation',
    whiteSpace: 'nowrap',
  },
  headerChipBtnActive: {
    borderColor: '#4F46E5',
    backgroundColor: '#EEF2FF',
    color: '#4F46E5',
  },
  headerActions: {
    display: 'flex',
    alignItems: 'center',
    gap: 2,
    flexShrink: 0,
  },
  iconBtn: {
    display: 'inline-flex',
    alignItems: 'center',
    justifyContent: 'center',
    minWidth: 44,
    minHeight: 44,
    borderRadius: 8,
    border: 'none',
    backgroundColor: 'transparent',
    color: '#475569',
    cursor: 'pointer',
    touchAction: 'manipulation',
  },
  content: {
    flex: 1,
    overflowY: 'auto',
    minHeight: 0,
    WebkitOverflowScrolling: 'touch',
  },
};
