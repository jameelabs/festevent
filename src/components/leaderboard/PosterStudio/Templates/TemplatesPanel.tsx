import { coreColor, coreAlpha } from '@/constants/coreTheme';
import React, { useState } from 'react';
import { useQueryClient } from '@tanstack/react-query';
import { useGetPosterTemplates, useDeletePosterTemplate } from '../../../../core/hooks/useLeaderboardSettings';
import {
  LayoutTemplate,
  Plus,
  Search,
  Check,
  Trash2,
  SlidersHorizontal,
  Copy,
  Save,
  Sparkles,
  X,
} from 'lucide-react';
import { useTemplateStore } from '../Stores/templateStore';
import { useLayerStore } from '../Stores/layerStore';
import { apiClient } from '../../../../core/config/apiClient';
import { db } from '../Database/db';
import { ROYAL_RESULT_TEMPLATE_ID, STARTER_MINIMAL_TEMPLATE_ID } from './royalResultTemplate';
import {
  ALL_POSTER_DIMENSION_PRESETS,
  INSTAGRAM_POSTER_PRESETS,
  resizeLayersForDimensions,
} from '../Utils/posterDimensions';

interface TemplatesPanelProps {
  festivalId: string;
  tenantId?: string;
  currentTemplateId: string;
  onSelectTemplate: (id: string) => void;
  onCreateNew: () => void;
}

export default function TemplatesPanel({
  festivalId,
  tenantId = '',
  currentTemplateId,
  onSelectTemplate,
  onCreateNew,
}: TemplatesPanelProps) {
  const queryClient = useQueryClient();
  const { data: dbTemplates = [], isLoading } = useGetPosterTemplates(festivalId);
  const deleteTemplate = useDeletePosterTemplate(festivalId);
  const { activeTemplate } = useTemplateStore();

  const [searchQuery, setSearchQuery] = useState('');
  const [showSaveAsForm, setShowSaveAsForm] = useState(false);
  const [saveAsName, setSaveAsName] = useState('');
  const [isSavingAs, setIsSavingAs] = useState(false);

  const [editingTemplateId, setEditingTemplateId] = useState<string | null>(null);
  const [editName, setEditName] = useState('');
  const [editPresetId, setEditPresetId] = useState('ig-tall-3-4');
  const [isUpdatingSetup, setIsUpdatingSetup] = useState(false);

  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);
  const [feedback, setFeedback] = useState<{ type: 'ok' | 'err'; text: string } | null>(null);

  const normalizedQuery = searchQuery.trim().toLowerCase();
  const filtered = dbTemplates.filter((t: any) =>
    (t.name || '').toLowerCase().includes(normalizedQuery),
  );

  const activeId = currentTemplateId || activeTemplate?.id || '';

  const showRoyalBuiltIn =
    !normalizedQuery ||
    'royal result editorial zhelanie arts festival'.includes(normalizedQuery);
  const showStarterBuiltIn =
    !normalizedQuery || 'starter minimal template'.includes(normalizedQuery);

  const handleSaveCurrentAsTemplate = async () => {
    const trimmed = saveAsName.trim();
    if (!trimmed) {
      setFeedback({ type: 'err', text: 'Enter a template name first.' });
      return;
    }
    setIsSavingAs(true);
    setFeedback(null);
    try {
      const currentLayers = useLayerStore.getState().layers;
      const tpl = useTemplateStore.getState().activeTemplate;
      const newId = crypto.randomUUID();
      const width = tpl?.width || 1080;
      const height = tpl?.height || 1440;
      const aspectRatio = tpl?.aspect_ratio || '3:4';

      const { error } = await apiClient.from('poster_templates').insert({
        id: newId,
        tenant_id: tenantId,
        festival_id: festivalId,
        name: trimmed,
        background_url: tpl?.background_url || '',
        width,
        height,
        aspect_ratio: aspectRatio,
        layers: currentLayers,
        schema_version: '1.0',
        version: 1,
        is_active: true,
        status: 'draft',
      });

      if (error) throw new Error(error.message);

      useTemplateStore.getState().setActiveTemplate({
        id: newId,
        name: trimmed,
        background_url: tpl?.background_url || '',
        background_transform: tpl?.background_transform,
        width,
        height,
        aspect_ratio: aspectRatio,
        layers: currentLayers,
        schema_version: '1.0',
        template_version: 1,
        status: 'draft',
        isLocal: false,
        isPublishable: true,
      });
      onSelectTemplate(newId);
      queryClient.invalidateQueries({ queryKey: ['poster-templates', festivalId] });
      setSaveAsName('');
      setShowSaveAsForm(false);
      setFeedback({ type: 'ok', text: `Saved "${trimmed}" to festival templates.` });
    } catch (err: any) {
      setFeedback({ type: 'err', text: err?.message || 'Could not save template.' });
    } finally {
      setIsSavingAs(false);
    }
  };

  const openSetupEditor = (t: any) => {
    setConfirmDeleteId(null);
    setEditingTemplateId(t.id);
    setEditName(t.name || 'Untitled Template');
    const matched = ALL_POSTER_DIMENSION_PRESETS.find(
      (p) => p.width === t.width && p.height === t.height,
    );
    setEditPresetId(matched?.id || 'ig-tall-3-4');
  };

  const handleSaveTemplateSetup = async (t: any) => {
    const trimmed = editName.trim();
    if (!trimmed) {
      setFeedback({ type: 'err', text: 'Template name cannot be empty.' });
      return;
    }
    const preset =
      ALL_POSTER_DIMENSION_PRESETS.find((p) => p.id === editPresetId) ||
      INSTAGRAM_POSTER_PRESETS[0];

    setIsUpdatingSetup(true);
    setFeedback(null);
    try {
      const sourceLayers =
        t.id === activeId ? useLayerStore.getState().layers : Array.isArray(t.layers) ? t.layers : [];
      const resizedLayers = resizeLayersForDimensions(
        sourceLayers,
        t.width || 1080,
        t.height || 1440,
        preset.width,
        preset.height,
      );

      const { error } = await apiClient
        .from('poster_templates')
        .update({
          name: trimmed,
          width: preset.width,
          height: preset.height,
          aspect_ratio: preset.aspectRatio,
          layers: resizedLayers,
        })
        .eq('id', t.id);

      if (error) throw new Error(error.message);

      if (t.id === activeId) {
        useLayerStore.getState().setLayers(resizedLayers);
        useTemplateStore.getState().updateTemplateMeta({
          name: trimmed,
          width: preset.width,
          height: preset.height,
          aspect_ratio: preset.aspectRatio,
          layers: resizedLayers,
        });
        useTemplateStore.getState().markSaved();
      }

      await db.templates.delete(t.id).catch(() => {});
      queryClient.invalidateQueries({ queryKey: ['poster-templates', festivalId] });
      setEditingTemplateId(null);
      setFeedback({ type: 'ok', text: `Updated "${trimmed}" (${preset.shortLabel}).` });
    } catch (err: any) {
      setFeedback({ type: 'err', text: err?.message || 'Failed to update template setup.' });
    } finally {
      setIsUpdatingSetup(false);
    }
  };

  const handleDuplicateTemplate = async (t: any) => {
    setFeedback(null);
    try {
      const newId = crypto.randomUUID();
      const copyName = `${t.name || 'Template'} (Copy)`;
      const { error } = await apiClient.from('poster_templates').insert({
        id: newId,
        tenant_id: tenantId || t.tenant_id,
        festival_id: festivalId,
        name: copyName,
        background_url: t.background_url || '',
        width: t.width || 1080,
        height: t.height || 1440,
        aspect_ratio: t.aspect_ratio || '3:4',
        layers: Array.isArray(t.layers) ? t.layers : [],
        schema_version: t.schema_version || '1.0',
        version: 1,
        is_active: true,
        status: 'draft',
      });
      if (error) throw new Error(error.message);
      queryClient.invalidateQueries({ queryKey: ['poster-templates', festivalId] });
      setFeedback({ type: 'ok', text: `Duplicated as "${copyName}".` });
    } catch (err: any) {
      setFeedback({ type: 'err', text: err?.message || 'Could not duplicate template.' });
    }
  };

  const handleConfirmDelete = (t: any) => {
    const isSelected = t.id === activeId;
    deleteTemplate.mutate(t.id, {
      onSuccess: () => {
        db.templates.delete(t.id).catch(() => {});
        setConfirmDeleteId(null);
        setFeedback({ type: 'ok', text: `Deleted "${t.name || 'Template'}".` });
        if (isSelected) {
          useTemplateStore.getState().loadRoyalResultTemplate();
          onSelectTemplate(ROYAL_RESULT_TEMPLATE_ID);
        }
      },
      onError: (err: any) => {
        setFeedback({ type: 'err', text: err?.message || 'Failed to delete template.' });
      },
    });
  };

  return (
    <div style={styles.root}>
      <div style={styles.header}>
        <button type="button" onClick={onCreateNew} style={styles.createBtn}>
          <Plus size={15} />
          Setup New Template
        </button>
        <button
          type="button"
          onClick={() => {
            setShowSaveAsForm((prev) => !prev);
            setSaveAsName(
              activeTemplate?.name && !activeTemplate.isLocal
                ? `${activeTemplate.name} Copy`
                : 'Royal Result Poster',
            );
            setFeedback(null);
          }}
          style={styles.secondaryBtn}
        >
          <Save size={14} />
          Save Current Design as Template
        </button>

        {showSaveAsForm && (
          <div style={styles.saveAsBox}>
            <input
              type="text"
              value={saveAsName}
              onChange={(e) => setSaveAsName(e.target.value)}
              placeholder="Template name..."
              aria-label="New template name"
              style={styles.inlineInput}
            />
            <div style={{ display: 'flex', gap: 6, marginTop: 8 }}>
              <button
                type="button"
                disabled={isSavingAs}
                onClick={handleSaveCurrentAsTemplate}
                style={styles.inlinePrimaryBtn}
              >
                {isSavingAs ? 'Saving...' : 'Save Template'}
              </button>
              <button
                type="button"
                onClick={() => setShowSaveAsForm(false)}
                style={styles.inlineGhostBtn}
              >
                Cancel
              </button>
            </div>
          </div>
        )}

        {feedback && (
          <div
            style={{
              ...styles.feedbackBox,
              backgroundColor: feedback.type === 'ok' ? '#ECFDF5' : '#FEF2F2',
              borderColor: feedback.type === 'ok' ? '#A7F3D0' : '#FECACA',
              color: feedback.type === 'ok' ? '#047857' : '#B91C1C',
            }}
          >
            <span>{feedback.text}</span>
            <button
              type="button"
              onClick={() => setFeedback(null)}
              style={{ background: 'none', border: 'none', color: 'inherit', cursor: 'pointer', padding: 0 }}
              aria-label="Dismiss message"
            >
              <X size={12} />
            </button>
          </div>
        )}
      </div>

      <div style={styles.searchRow}>
        <Search size={14} color="#64748B" />
        <input
          type="text"
          placeholder="Search templates..."
          value={searchQuery}
          onChange={(e) => setSearchQuery(e.target.value)}
          style={styles.searchInput}
        />
      </div>

      <div style={styles.list}>
        {/* Built-in Ready Templates */}
        {(showRoyalBuiltIn || showStarterBuiltIn) && (
          <div style={styles.sectionLabel}>BUILT-IN TEMPLATES</div>
        )}

        {showRoyalBuiltIn && (
          <div
            style={{
              ...styles.item,
              borderColor: activeId === ROYAL_RESULT_TEMPLATE_ID ? '#2563EB' : '#E2E8F0',
              backgroundColor: activeId === ROYAL_RESULT_TEMPLATE_ID ? '#EFF6FF' : '#FFFFFF',
            }}
          >
            <button
              type="button"
              style={styles.selectItem}
              onClick={() => {
                useTemplateStore.getState().loadRoyalResultTemplate();
                onSelectTemplate(ROYAL_RESULT_TEMPLATE_ID);
              }}
            >
              <div
                style={{
                  ...styles.iconBox,
                  background: 'linear-gradient(180deg, #0B2154 68%, #FFFFFF 68%)',
                  border: '1px solid #3E5BF6',
                }}
              >
                <Sparkles size={14} color="#F7E117" />
              </div>
              <div style={{ flex: 1, overflow: 'hidden' }}>
                <div style={styles.name}>Royal Result Editorial</div>
                <div style={styles.sub}>IG 3:4 · 1080×1440 · Navy & Gold</div>
              </div>
              {activeId === ROYAL_RESULT_TEMPLATE_ID && <Check size={16} color="#2563EB" />}
            </button>
          </div>
        )}

        {showStarterBuiltIn && (
          <div
            style={{
              ...styles.item,
              borderColor: activeId === STARTER_MINIMAL_TEMPLATE_ID ? '#2563EB' : '#E2E8F0',
              backgroundColor: activeId === STARTER_MINIMAL_TEMPLATE_ID ? '#EFF6FF' : '#FFFFFF',
            }}
          >
            <button
              type="button"
              style={styles.selectItem}
              onClick={() => {
                useTemplateStore.getState().loadStarterTemplate();
                onSelectTemplate(STARTER_MINIMAL_TEMPLATE_ID);
              }}
            >
              <div style={styles.iconBox}>
                <LayoutTemplate size={16} color={activeId === STARTER_MINIMAL_TEMPLATE_ID ? '#2563EB' : '#64748B'} />
              </div>
              <div style={{ flex: 1, overflow: 'hidden' }}>
                <div style={styles.name}>Starter Minimal</div>
                <div style={styles.sub}>IG 1:1 · 1080×1080 · Clean Text</div>
              </div>
              {activeId === STARTER_MINIMAL_TEMPLATE_ID && <Check size={16} color="#2563EB" />}
            </button>
          </div>
        )}

        {/* Festival Saved Templates */}
        <div style={{ ...styles.sectionLabel, marginTop: 10 }}>
          SAVED TEMPLATES ({filtered.length})
        </div>

        {isLoading && <p style={styles.emptyText}>Loading templates...</p>}
        {!isLoading && filtered.length === 0 && (
          <p style={styles.emptyText}>
            {searchQuery
              ? 'No saved templates match your search.'
              : 'No saved templates yet. Click "Setup New Template" or save your current design above.'}
          </p>
        )}

        {filtered.map((t: any) => {
          const isSelected = t.id === activeId;
          const isEditing = editingTemplateId === t.id;
          const isConfirmingDelete = confirmDeleteId === t.id;

          return (
            <div
              key={t.id}
              style={{
                ...styles.itemCard,
                borderColor: isSelected ? '#2563EB' : '#E2E8F0',
                backgroundColor: isSelected ? '#EFF6FF' : '#FFFFFF',
              }}
            >
              <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 6 }}>
                <button
                  type="button"
                  style={styles.selectItem}
                  onClick={() => onSelectTemplate(t.id)}
                >
                  <div style={styles.iconBox}>
                    <LayoutTemplate size={15} color={isSelected ? '#2563EB' : '#64748B'} />
                  </div>
                  <div style={{ flex: 1, overflow: 'hidden' }}>
                    <div style={styles.name}>{t.name || 'Untitled Template'}</div>
                    <div style={styles.sub}>
                      {t.aspect_ratio || '3:4'} · {t.width}×{t.height}
                    </div>
                  </div>
                  {isSelected && <Check size={15} color="#2563EB" />}
                </button>

                <div style={{ display: 'flex', alignItems: 'center', gap: 2 }}>
                  <button
                    type="button"
                    onClick={() => (isEditing ? setEditingTemplateId(null) : openSetupEditor(t))}
                    style={styles.iconActionBtn}
                    title="Template Setup (Rename & Dimensions)"
                    aria-label={`Setup ${t.name || 'Template'}`}
                  >
                    <SlidersHorizontal size={13} />
                  </button>
                  <button
                    type="button"
                    onClick={() => handleDuplicateTemplate(t)}
                    style={styles.iconActionBtn}
                    title="Duplicate Template"
                    aria-label={`Duplicate ${t.name || 'Template'}`}
                  >
                    <Copy size={13} />
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setEditingTemplateId(null);
                      setConfirmDeleteId(isConfirmingDelete ? null : t.id);
                    }}
                    style={styles.deleteBtn}
                    title="Delete Template"
                    aria-label={`Delete ${t.name || 'Template'}`}
                  >
                    <Trash2 size={13} />
                  </button>
                </div>
              </div>

              {isEditing && (
                <div style={styles.inlinePanel}>
                  <label style={styles.miniLabel}>Template Name</label>
                  <input
                    type="text"
                    value={editName}
                    onChange={(e) => setEditName(e.target.value)}
                    style={styles.inlineInput}
                  />
                  <label style={{ ...styles.miniLabel, marginTop: 8 }}>Instagram / Poster Dimensions</label>
                  <select
                    value={editPresetId}
                    onChange={(e) => setEditPresetId(e.target.value)}
                    style={styles.inlineSelect}
                  >
                    {ALL_POSTER_DIMENSION_PRESETS.map((p) => (
                      <option key={p.id} value={p.id}>
                        {p.label} ({p.aspectRatio} · {p.width}×{p.height})
                      </option>
                    ))}
                  </select>
                  <div style={{ display: 'flex', gap: 6, marginTop: 8 }}>
                    <button
                      type="button"
                      disabled={isUpdatingSetup}
                      onClick={() => handleSaveTemplateSetup(t)}
                      style={styles.inlinePrimaryBtn}
                    >
                      {isUpdatingSetup ? 'Updating...' : 'Save Setup'}
                    </button>
                    <button
                      type="button"
                      onClick={() => setEditingTemplateId(null)}
                      style={styles.inlineGhostBtn}
                    >
                      Cancel
                    </button>
                  </div>
                </div>
              )}

              {isConfirmingDelete && (
                <div style={styles.deleteConfirmBar}>
                  <span style={{ fontSize: 11, color: '#B91C1C', fontWeight: 700 }}>
                    Delete this template?
                  </span>
                  <div style={{ display: 'flex', gap: 6 }}>
                    <button
                      type="button"
                      disabled={deleteTemplate.isPending}
                      onClick={() => handleConfirmDelete(t)}
                      style={styles.confirmDeleteBtn}
                    >
                      {deleteTemplate.isPending ? 'Deleting...' : 'Delete'}
                    </button>
                    <button
                      type="button"
                      onClick={() => setConfirmDeleteId(null)}
                      style={styles.inlineGhostBtn}
                    >
                      Cancel
                    </button>
                  </div>
                </div>
              )}
            </div>
          );
        })}
      </div>
    </div>
  );
}

const styles: Record<string, React.CSSProperties> = {
  root: {
    flex: 1,
    display: 'flex',
    flexDirection: 'column',
    overflow: 'hidden',
  },
  header: {
    padding: 14,
    borderBottom: `1px solid ${coreColor('#2a2a2a', 'border')}`,
    display: 'flex',
    flexDirection: 'column',
    gap: 8,
  },
  createBtn: {
    width: '100%',
    display: 'flex',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 7,
    padding: '10px',
    backgroundColor: '#0284C7',
    color: '#FFFFFF',
    border: 'none',
    borderRadius: 7,
    fontWeight: 700,
    fontSize: 13,
    cursor: 'pointer',
  },
  secondaryBtn: {
    width: '100%',
    display: 'flex',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 7,
    padding: '8px 10px',
    backgroundColor: '#FFFFFF',
    color: '#0F172A',
    border: '1px solid #CBD5E1',
    borderRadius: 7,
    fontWeight: 600,
    fontSize: 12,
    cursor: 'pointer',
  },
  saveAsBox: {
    padding: 10,
    borderRadius: 8,
    backgroundColor: '#FFFFFF',
    border: '1px solid #CBD5E1',
  },
  feedbackBox: {
    display: 'flex',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 8,
    padding: '7px 10px',
    borderRadius: 7,
    border: '1px solid',
    fontSize: 11,
    fontWeight: 600,
  },
  searchRow: {
    display: 'flex',
    alignItems: 'center',
    gap: 8,
    padding: '10px 14px',
    borderBottom: `1px solid ${coreColor('#2a2a2a', 'border')}`,
    backgroundColor: '#FFFFFF',
  },
  searchInput: {
    flex: 1,
    background: 'none',
    border: 'none',
    color: '#0F172A',
    fontSize: 13,
    outline: 'none',
  },
  list: {
    flex: 1,
    overflowY: 'auto',
    padding: '12px 14px 60px 14px',
    display: 'flex',
    flexDirection: 'column',
    gap: 8,
  },
  sectionLabel: {
    fontSize: 10,
    fontWeight: 700,
    color: '#64748B',
    letterSpacing: '0.07em',
    marginBottom: 2,
  },
  emptyText: {
    color: '#64748B',
    fontSize: 12,
    textAlign: 'center',
    marginTop: 8,
    lineHeight: 1.5,
  },
  item: {
    display: 'flex',
    alignItems: 'center',
    justifyContent: 'space-between',
    padding: '10px 11px',
    border: '1px solid',
    borderRadius: 8,
    transition: 'all 0.15s ease',
  },
  itemCard: {
    display: 'flex',
    flexDirection: 'column',
    gap: 8,
    padding: '10px 11px',
    border: '1px solid',
    borderRadius: 8,
    transition: 'all 0.15s ease',
  },
  selectItem: {
    display: 'flex',
    alignItems: 'center',
    gap: 10,
    flex: 1,
    minWidth: 0,
    minHeight: 38,
    padding: 0,
    border: 'none',
    background: 'transparent',
    color: 'inherit',
    textAlign: 'left',
    cursor: 'pointer',
  },
  iconBox: {
    width: 32,
    height: 32,
    borderRadius: 6,
    backgroundColor: '#F1F5F9',
    display: 'flex',
    alignItems: 'center',
    justifyContent: 'center',
    flexShrink: 0,
  },
  name: {
    fontSize: 13,
    fontWeight: 600,
    color: '#0F172A',
    whiteSpace: 'nowrap',
    overflow: 'hidden',
    textOverflow: 'ellipsis',
  },
  sub: {
    fontSize: 11,
    color: '#64748B',
  },
  iconActionBtn: {
    background: 'none',
    border: 'none',
    color: '#475569',
    padding: 6,
    cursor: 'pointer',
    borderRadius: 5,
    display: 'flex',
    alignItems: 'center',
    justifyContent: 'center',
  },
  deleteBtn: {
    background: 'none',
    border: 'none',
    color: '#DC2626',
    padding: 6,
    cursor: 'pointer',
    borderRadius: 5,
    display: 'flex',
    alignItems: 'center',
    justifyContent: 'center',
  },
  inlinePanel: {
    borderTop: '1px solid #E2E8F0',
    paddingTop: 8,
    display: 'flex',
    flexDirection: 'column',
  },
  miniLabel: {
    fontSize: 10,
    fontWeight: 700,
    color: '#475569',
    marginBottom: 4,
    textTransform: 'uppercase',
    letterSpacing: '0.05em',
  },
  inlineInput: {
    width: '100%',
    boxSizing: 'border-box',
    padding: '7px 9px',
    borderRadius: 6,
    border: '1px solid #CBD5E1',
    backgroundColor: '#FFFFFF',
    color: '#0F172A',
    fontSize: 12,
    outline: 'none',
  },
  inlineSelect: {
    width: '100%',
    padding: '7px 9px',
    borderRadius: 6,
    border: '1px solid #CBD5E1',
    backgroundColor: '#FFFFFF',
    color: '#0F172A',
    fontSize: 12,
    outline: 'none',
  },
  inlinePrimaryBtn: {
    flex: 1,
    padding: '7px 10px',
    borderRadius: 6,
    border: 'none',
    backgroundColor: '#0284C7',
    color: '#FFFFFF',
    fontSize: 11,
    fontWeight: 700,
    cursor: 'pointer',
  },
  inlineGhostBtn: {
    padding: '7px 10px',
    borderRadius: 6,
    border: '1px solid #CBD5E1',
    backgroundColor: '#FFFFFF',
    color: '#334155',
    fontSize: 11,
    fontWeight: 600,
    cursor: 'pointer',
  },
  deleteConfirmBar: {
    borderTop: '1px solid #FECACA',
    paddingTop: 8,
    display: 'flex',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 8,
  },
  confirmDeleteBtn: {
    padding: '6px 10px',
    borderRadius: 6,
    border: 'none',
    backgroundColor: '#DC2626',
    color: '#FFFFFF',
    fontSize: 11,
    fontWeight: 700,
    cursor: 'pointer',
  },
};
