import React, { useEffect, useMemo, useState } from 'react';
import {
  ActivityIndicator,
  Platform,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  TouchableOpacity,
  View,
} from 'react-native';
import {
  AlertTriangle,
  Check,
  CheckCircle2,
  Download,
  FileSpreadsheet,
  Layers,
  Plus,
  Search,
  Sparkles,
  Trash2,
  Upload,
  X,
} from 'lucide-react-native';
import { Modal } from '@/components/ui/CoreModal';
import { ui } from '@/constants/designSystem';
import {
  SAMPLE_BULK_CSV,
  groupFestivalResultsIntoDrafts,
  makeEntryId,
  normalizeWinnerEntries,
  parseBulkResultsInput,
  summarizeProgramEntries,
  type StagedProgramDraft,
  type StagedProgramResult,
  type StagedWinnerEntry,
} from '@/core/utils/resultTallyEngine';
import type { FestivalResult } from '@/services/resultVisibilityService';

export type PreSaveModalTab = 'single' | 'bulk' | 'festival';

export interface FestivalItemOption {
  id: string;
  item_code: string;
  item_name: string;
  item_name_ml?: string;
  category_name: string;
  is_group: boolean;
}

export interface OrganisationOption {
  id: string;
  name: string;
}

interface PreSaveResultsModalProps {
  visible: boolean;
  initialTab: PreSaveModalTab;
  editingProgram: StagedProgramResult | null;
  festivalItems: FestivalItemOption[];
  organisations: OrganisationOption[];
  festivalResults: FestivalResult[];
  existingItemNames: Set<string>;
  saving: boolean;
  onClose: () => void;
  onSaveBatch: (drafts: StagedProgramDraft[], keepOpen?: boolean) => Promise<void>;
  onUpdateProgram: (id: string, draft: StagedProgramDraft) => Promise<void>;
}

const DEFAULT_GRADE_POINTS: Record<string, number> = {
  'A+': 6,
  A: 4,
  B: 3,
  C: 1,
};

const DEFAULT_RANK_POINTS: Record<number, number> = {
  1: 5,
  2: 3,
  3: 1,
};

function createStarterRows(): StagedWinnerEntry[] {
  return [
    { id: makeEntryId('w'), rank: 1, participant_name: '', chest_number: '', organisation_id: null, organisation_name: '', grade: 'A+', points: 11 },
    { id: makeEntryId('w'), rank: 2, participant_name: '', chest_number: '', organisation_id: null, organisation_name: '', grade: 'A', points: 7 },
    { id: makeEntryId('w'), rank: 3, participant_name: '', chest_number: '', organisation_id: null, organisation_name: '', grade: 'B', points: 4 },
  ];
}

export function PreSaveResultsModal({
  visible,
  initialTab,
  editingProgram,
  festivalItems,
  organisations,
  festivalResults,
  existingItemNames,
  saving,
  onClose,
  onSaveBatch,
  onUpdateProgram,
}: PreSaveResultsModalProps) {
  const [activeTab, setActiveTab] = useState<PreSaveModalTab>(initialTab);

  // Single / Rapid entry state
  const [selectedItemId, setSelectedItemId] = useState<string | null>(null);
  const [itemPickerSearch, setItemPickerSearch] = useState('');
  const [showItemPicker, setShowItemPicker] = useState(false);
  const [itemCode, setItemCode] = useState('');
  const [itemName, setItemName] = useState('');
  const [itemNameMl, setItemNameMl] = useState('');
  const [categoryName, setCategoryName] = useState('General');
  const [isGroup, setIsGroup] = useState(false);
  const [batchLabel, setBatchLabel] = useState('');
  const [notes, setNotes] = useState('');
  const [entries, setEntries] = useState<StagedWinnerEntry[]>(() => createStarterRows());
  const [formError, setFormError] = useState<string | null>(null);
  const [savedCountInSession, setSavedCountInSession] = useState(0);

  // Bulk import state
  const [bulkText, setBulkText] = useState('');
  const [bulkBatchLabel, setBulkBatchLabel] = useState('');
  const [bulkError, setBulkError] = useState<string | null>(null);

  // Festival results import state
  const [festivalSearch, setFestivalSearch] = useState('');
  const [selectedFestivalKeys, setSelectedFestivalKeys] = useState<Set<string>>(new Set());

  useEffect(() => {
    if (!visible) return;
    setFormError(null);
    setBulkError(null);
    setSavedCountInSession(0);

    if (editingProgram) {
      setActiveTab('single');
      setSelectedItemId(editingProgram.item_id);
      setItemCode(editingProgram.item_code || '');
      setItemName(editingProgram.item_name || '');
      setItemNameMl(editingProgram.item_name_ml || '');
      setCategoryName(editingProgram.category_name || 'General');
      setIsGroup(Boolean(editingProgram.is_group));
      setBatchLabel(editingProgram.batch_label || '');
      setNotes(editingProgram.reconciliation_notes || '');
      setEntries(
        editingProgram.entries_json.length > 0
          ? editingProgram.entries_json.map((e) => ({ ...e }))
          : createStarterRows(),
      );
    } else {
      setActiveTab(initialTab);
      setSelectedItemId(null);
      setItemCode('');
      setItemName('');
      setItemNameMl('');
      setCategoryName('General');
      setIsGroup(false);
      setBatchLabel('');
      setNotes('');
      setEntries(createStarterRows());
      setBulkText('');
      setBulkBatchLabel('');
      setFestivalSearch('');
      setSelectedFestivalKeys(new Set());
    }
  }, [visible, initialTab, editingProgram]);

  const filteredFestivalItems = useMemo(() => {
    const q = itemPickerSearch.trim().toLowerCase();
    if (!q) return festivalItems.slice(0, 40);
    return festivalItems
      .filter(
        (it) =>
          it.item_name.toLowerCase().includes(q) ||
          it.item_code.toLowerCase().includes(q) ||
          it.category_name.toLowerCase().includes(q),
      )
      .slice(0, 40);
  }, [festivalItems, itemPickerSearch]);

  const bulkParsed = useMemo(() => {
    if (!bulkText.trim()) return null;
    return parseBulkResultsInput(bulkText, bulkBatchLabel);
  }, [bulkText, bulkBatchLabel]);

  const festivalDrafts = useMemo(() => {
    return groupFestivalResultsIntoDrafts(festivalResults);
  }, [festivalResults]);

  const filteredFestivalDrafts = useMemo(() => {
    const q = festivalSearch.trim().toLowerCase();
    if (!q) return festivalDrafts;
    return festivalDrafts.filter(
      (d) =>
        d.item_name.toLowerCase().includes(q) ||
        d.item_code.toLowerCase().includes(q) ||
        d.category_name.toLowerCase().includes(q),
    );
  }, [festivalDrafts, festivalSearch]);

  const handleSelectFestivalItem = (it: FestivalItemOption) => {
    setSelectedItemId(it.id);
    setItemCode(it.item_code);
    setItemName(it.item_name);
    setItemNameMl(it.item_name_ml || '');
    setCategoryName(it.category_name || 'General');
    setIsGroup(it.is_group);
    setShowItemPicker(false);
    setFormError(null);
  };

  const updateEntry = (id: string, patch: Partial<StagedWinnerEntry>) => {
    setEntries((prev) =>
      prev.map((row) => {
        if (row.id !== id) return row;
        const next = { ...row, ...patch };
        if (patch.grade !== undefined && patch.points === undefined) {
          const rankPts = DEFAULT_RANK_POINTS[next.rank] ?? 0;
          const gradePts = DEFAULT_GRADE_POINTS[String(patch.grade).toUpperCase()] ?? 0;
          next.points = rankPts + gradePts;
        }
        return next;
      }),
    );
  };

  const addEntryRow = () => {
    setEntries((prev) => [
      ...prev,
      {
        id: makeEntryId('w'),
        rank: prev.length < 3 ? prev.length + 1 : 0,
        participant_name: '',
        chest_number: '',
        organisation_id: null,
        organisation_name: '',
        grade: 'A',
        points: 4,
      },
    ]);
  };

  const removeEntryRow = (id: string) => {
    setEntries((prev) => prev.filter((row) => row.id !== id));
  };

  const resetSingleFormForNext = () => {
    setSelectedItemId(null);
    setItemCode('');
    setItemName('');
    setItemNameMl('');
    setNotes('');
    setEntries(createStarterRows());
    setFormError(null);
  };

  const handleSingleSubmit = async (addAnother: boolean) => {
    setFormError(null);
    if (!itemName.trim()) {
      setFormError('Program Name is required before saving to the vault.');
      return;
    }
    const normalized = normalizeWinnerEntries(entries);
    if (normalized.length === 0) {
      setFormError('Add at least one winner or grade entry with a name or unit.');
      return;
    }

    const draft: StagedProgramDraft = {
      item_id: selectedItemId,
      item_code: itemCode.trim(),
      item_name: itemName.trim(),
      item_name_ml: itemNameMl.trim(),
      category_name: categoryName.trim() || 'General',
      is_group: isGroup,
      entries: normalized,
      source_type: editingProgram ? editingProgram.source_type : 'manual',
      batch_label: batchLabel.trim(),
      reconciliation_notes: notes.trim(),
    };

    try {
      if (editingProgram) {
        await onUpdateProgram(editingProgram.id, draft);
        onClose();
      } else {
        await onSaveBatch([draft], addAnother);
        if (addAnother) {
          setSavedCountInSession((c) => c + 1);
          resetSingleFormForNext();
        } else {
          onClose();
        }
      }
    } catch (err: any) {
      setFormError(err?.message || 'Could not save program result.');
    }
  };

  const handleBulkSave = async () => {
    setBulkError(null);
    if (!bulkParsed || bulkParsed.programs.length === 0) {
      setBulkError('Paste valid CSV, spreadsheet rows, or JSON with at least one program.');
      return;
    }
    try {
      await onSaveBatch(bulkParsed.programs, false);
      onClose();
    } catch (err: any) {
      setBulkError(err?.message || 'Failed to pre-save imported programs.');
    }
  };

  const handleWebFileUpload = () => {
    if (Platform.OS !== 'web' || typeof document === 'undefined') return;
    const input = document.createElement('input');
    input.type = 'file';
    input.accept = '.csv,.tsv,.txt,.json';
    input.onchange = () => {
      const file = input.files?.[0];
      if (!file) return;
      const reader = new FileReader();
      reader.onload = () => {
        if (typeof reader.result === 'string') {
          setBulkText(reader.result);
          if (!bulkBatchLabel.trim()) {
            setBulkBatchLabel(file.name.replace(/\.[^.]+$/, ''));
          }
          setBulkError(null);
        }
      };
      reader.readAsText(file);
    };
    input.click();
  };

  const handleDownloadSampleCsv = () => {
    if (Platform.OS !== 'web' || typeof window === 'undefined') return;
    const blob = new Blob([SAMPLE_BULK_CSV], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = 'festevent-pre-save-results-template.csv';
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    URL.revokeObjectURL(url);
  };

  const toggleFestivalKey = (key: string) => {
    setSelectedFestivalKeys((prev) => {
      const next = new Set(prev);
      if (next.has(key)) next.delete(key);
      else next.add(key);
      return next;
    });
  };

  const selectAllFilteredFestivalDrafts = () => {
    setSelectedFestivalKeys((prev) => {
      const next = new Set(prev);
      for (const d of filteredFestivalDrafts) {
        next.add(`${d.item_code}::${d.item_name}`);
      }
      return next;
    });
  };

  const handleImportFestivalResults = async () => {
    const selected = festivalDrafts.filter((d) =>
      selectedFestivalKeys.has(`${d.item_code}::${d.item_name}`),
    );
    if (selected.length === 0) return;
    try {
      await onSaveBatch(selected, false);
      onClose();
    } catch (err: any) {
      setFormError(err?.message || 'Failed to import festival results.');
    }
  };

  const entrySummary = useMemo(() => {
    return summarizeProgramEntries(normalizeWinnerEntries(entries));
  }, [entries]);

  return (
    <Modal visible={visible} transparent animationType="fade" onRequestClose={onClose}>
      <View style={styles.backdrop}>
        <View style={styles.dialog}>
          {/* Header */}
          <View style={styles.header}>
            <View style={{ flex: 1 }}>
              <Text style={styles.title}>
                {editingProgram ? 'Edit Pre-Saved Program Result' : 'Pre-Save Program Results to Vault'}
              </Text>
              <Text style={styles.subtitle}>
                {editingProgram
                  ? 'Update winners, units, grades, or points without affecting public results.'
                  : 'Store program results in advance so you can selectively pick them one by one for tallying later.'}
              </Text>
            </View>
            <TouchableOpacity
              accessibilityRole="button"
              accessibilityLabel="Close pre-save modal"
              onPress={onClose}
              style={styles.closeBtn}
            >
              <X size={18} color={ui.colors.textMuted} />
            </TouchableOpacity>
          </View>

          {/* Mode Tabs (hidden when editing existing item) */}
          {!editingProgram && (
            <View style={styles.tabRow}>
              <TouchableOpacity
                accessibilityRole="tab"
                accessibilityState={{ selected: activeTab === 'single' }}
                onPress={() => setActiveTab('single')}
                style={[styles.tabBtn, activeTab === 'single' && styles.tabBtnActive]}
              >
                <Plus size={15} color={activeTab === 'single' ? ui.colors.primary : ui.colors.textMuted} />
                <Text style={[styles.tabText, activeTab === 'single' && styles.tabTextActive]}>
                  Single / Rapid Pre-Save
                </Text>
              </TouchableOpacity>

              <TouchableOpacity
                accessibilityRole="tab"
                accessibilityState={{ selected: activeTab === 'bulk' }}
                onPress={() => setActiveTab('bulk')}
                style={[styles.tabBtn, activeTab === 'bulk' && styles.tabBtnActive]}
              >
                <FileSpreadsheet size={15} color={activeTab === 'bulk' ? ui.colors.primary : ui.colors.textMuted} />
                <Text style={[styles.tabText, activeTab === 'bulk' && styles.tabTextActive]}>
                  Bulk Paste / CSV Import
                </Text>
              </TouchableOpacity>

              <TouchableOpacity
                accessibilityRole="tab"
                accessibilityState={{ selected: activeTab === 'festival' }}
                onPress={() => setActiveTab('festival')}
                style={[styles.tabBtn, activeTab === 'festival' && styles.tabBtnActive]}
              >
                <Layers size={15} color={activeTab === 'festival' ? ui.colors.primary : ui.colors.textMuted} />
                <Text style={[styles.tabText, activeTab === 'festival' && styles.tabTextActive]}>
                  Pull Festival Results ({festivalDrafts.length})
                </Text>
              </TouchableOpacity>
            </View>
          )}

          {/* Body */}
          <ScrollView style={styles.body} contentContainerStyle={styles.bodyContent}>
            {activeTab === 'single' && (
              <View style={{ gap: 14 }}>
                {savedCountInSession > 0 && (
                  <View style={styles.successBanner}>
                    <CheckCircle2 size={16} color="#15803D" />
                    <Text style={styles.successBannerText}>
                      Saved {savedCountInSession} {savedCountInSession === 1 ? 'program' : 'programs'} to the Pre-Saved Vault. Ready for the next program.
                    </Text>
                  </View>
                )}

                {formError && (
                  <View style={styles.errorBanner}>
                    <AlertTriangle size={16} color="#B91C1C" />
                    <Text style={styles.errorBannerText}>{formError}</Text>
                  </View>
                )}

                {/* Quick Pick from Festival Programs */}
                {festivalItems.length > 0 && !editingProgram && (
                  <View style={styles.pickerBox}>
                    <TouchableOpacity
                      accessibilityRole="button"
                      onPress={() => setShowItemPicker((s) => !s)}
                      style={styles.pickerToggle}
                    >
                      <Text style={styles.pickerToggleText}>
                        {selectedItemId ? `Linked Festival Program: ${itemCode ? `${itemCode} · ` : ''}${itemName}` : 'Optional: Pick from existing festival programs'}
                      </Text>
                      <Text style={styles.pickerToggleLink}>{showItemPicker ? 'Hide list' : 'Browse'}</Text>
                    </TouchableOpacity>
                    {showItemPicker && (
                      <View style={{ marginTop: 10, gap: 8 }}>
                        <TextInput
                          value={itemPickerSearch}
                          onChangeText={setItemPickerSearch}
                          placeholder="Search festival programs by name or code..."
                          placeholderTextColor={ui.colors.textMuted}
                          style={styles.input}
                        />
                        <ScrollView style={{ maxHeight: 150 }} nestedScrollEnabled>
                          {filteredFestivalItems.map((it) => (
                            <TouchableOpacity
                              key={it.id}
                              accessibilityRole="button"
                              onPress={() => handleSelectFestivalItem(it)}
                              style={styles.pickerItem}
                            >
                              <Text style={styles.pickerItemTitle}>
                                {it.item_code ? `${it.item_code} · ` : ''}{it.item_name}
                              </Text>
                              <Text style={styles.pickerItemMeta}>
                                {it.category_name} · {it.is_group ? 'Group' : 'Individual'}
                              </Text>
                            </TouchableOpacity>
                          ))}
                        </ScrollView>
                      </View>
                    )}
                  </View>
                )}

                {/* Program Details Grid */}
                <View style={styles.formRow}>
                  <View style={{ width: 120 }}>
                    <Text style={styles.label}>Program Code</Text>
                    <TextInput
                      accessibilityLabel="Program Code"
                      value={itemCode}
                      onChangeText={setItemCode}
                      placeholder="e.g. SJ-01"
                      placeholderTextColor={ui.colors.textMuted}
                      style={styles.input}
                    />
                  </View>
                  <View style={{ flex: 1, minWidth: 200 }}>
                    <Text style={styles.label}>Program Name *</Text>
                    <TextInput
                      accessibilityLabel="Program Name"
                      value={itemName}
                      onChangeText={(val) => {
                        setItemName(val);
                        if (formError) setFormError(null);
                      }}
                      placeholder="e.g. Pencil Drawing"
                      placeholderTextColor={ui.colors.textMuted}
                      style={styles.input}
                    />
                  </View>
                  <View style={{ width: 160 }}>
                    <Text style={styles.label}>Category</Text>
                    <TextInput
                      accessibilityLabel="Category"
                      value={categoryName}
                      onChangeText={setCategoryName}
                      placeholder="Sub Junior"
                      placeholderTextColor={ui.colors.textMuted}
                      style={styles.input}
                    />
                  </View>
                </View>

                <View style={styles.formRow}>
                  <View style={{ flex: 1, minWidth: 180 }}>
                    <Text style={styles.label}>Batch / Sheet Label (Optional)</Text>
                    <TextInput
                      accessibilityLabel="Batch Label"
                      value={batchLabel}
                      onChangeText={setBatchLabel}
                      placeholder="e.g. Day 1 Off-Stage Packet"
                      placeholderTextColor={ui.colors.textMuted}
                      style={styles.input}
                    />
                  </View>
                  <View style={{ width: 160 }}>
                    <Text style={styles.label}>Event Format</Text>
                    <View style={styles.segmentedRow}>
                      <TouchableOpacity
                        accessibilityRole="button"
                        onPress={() => setIsGroup(false)}
                        style={[styles.segBtn, !isGroup && styles.segBtnActive]}
                      >
                        <Text style={[styles.segText, !isGroup && styles.segTextActive]}>Single</Text>
                      </TouchableOpacity>
                      <TouchableOpacity
                        accessibilityRole="button"
                        onPress={() => setIsGroup(true)}
                        style={[styles.segBtn, isGroup && styles.segBtnActive]}
                      >
                        <Text style={[styles.segText, isGroup && styles.segTextActive]}>Group</Text>
                      </TouchableOpacity>
                    </View>
                  </View>
                </View>

                {/* Quick Unit Chips if Organisations Loaded */}
                {organisations.length > 0 && (
                  <View style={{ gap: 6 }}>
                    <Text style={styles.helperHint}>
                      Units in this festival (click to auto-fill empty unit fields):
                    </Text>
                    <View style={styles.chipWrap}>
                      {organisations.slice(0, 12).map((org) => (
                        <TouchableOpacity
                          key={org.id}
                          accessibilityRole="button"
                          onPress={() => {
                            setEntries((prev) => {
                              const idx = prev.findIndex((r) => !r.organisation_name.trim());
                              if (idx === -1) return prev;
                              return prev.map((r, i) =>
                                i === idx ? { ...r, organisation_id: org.id, organisation_name: org.name } : r,
                              );
                            });
                          }}
                          style={styles.unitQuickChip}
                        >
                          <Text style={styles.unitQuickChipText}>{org.name}</Text>
                        </TouchableOpacity>
                      ))}
                    </View>
                  </View>
                )}

                {/* Winners Table */}
                <View style={styles.entriesSection}>
                  <View style={styles.entriesHeader}>
                    <View>
                      <Text style={styles.sectionTitle}>Winners & Grade Entries</Text>
                      <Text style={styles.helperHint}>
                        {entrySummary.winner_count} valid entries · {entrySummary.total_points} total points
                      </Text>
                    </View>
                    <TouchableOpacity
                      accessibilityRole="button"
                      accessibilityLabel="Add winner row"
                      onPress={addEntryRow}
                      style={styles.addRowBtn}
                    >
                      <Plus size={14} color={ui.colors.primary} />
                      <Text style={styles.addRowBtnText}>Add Row</Text>
                    </TouchableOpacity>
                  </View>

                  {entries.map((entry, idx) => (
                    <View key={entry.id} style={styles.entryCard}>
                      <View style={styles.entryRowTop}>
                        <View style={{ width: 64 }}>
                          <Text style={styles.miniLabel}>Rank</Text>
                          <TextInput
                            accessibilityLabel={`Row ${idx + 1} Rank`}
                            value={entry.rank > 0 ? String(entry.rank) : ''}
                            onChangeText={(val) => updateEntry(entry.id, { rank: Number(val.replace(/\D/g, '')) || 0 })}
                            placeholder="1"
                            keyboardType="numeric"
                            placeholderTextColor={ui.colors.textMuted}
                            style={styles.compactInput}
                          />
                        </View>
                        <View style={{ flex: 1.4, minWidth: 140 }}>
                          <Text style={styles.miniLabel}>Participant / Team</Text>
                          <TextInput
                            accessibilityLabel={`Row ${idx + 1} Participant`}
                            value={entry.participant_name}
                            onChangeText={(val) => updateEntry(entry.id, { participant_name: val })}
                            placeholder="Winner name"
                            placeholderTextColor={ui.colors.textMuted}
                            style={styles.compactInput}
                          />
                        </View>
                        <View style={{ flex: 1.1, minWidth: 120 }}>
                          <Text style={styles.miniLabel}>Unit / Campus</Text>
                          <TextInput
                            accessibilityLabel={`Row ${idx + 1} Unit`}
                            value={entry.organisation_name}
                            onChangeText={(val) => updateEntry(entry.id, { organisation_name: val, organisation_id: null })}
                            placeholder="e.g. Isfahan"
                            placeholderTextColor={ui.colors.textMuted}
                            style={styles.compactInput}
                          />
                        </View>
                        <View style={{ width: 74 }}>
                          <Text style={styles.miniLabel}>Chest #</Text>
                          <TextInput
                            accessibilityLabel={`Row ${idx + 1} Chest Number`}
                            value={entry.chest_number || ''}
                            onChangeText={(val) => updateEntry(entry.id, { chest_number: val })}
                            placeholder="101"
                            placeholderTextColor={ui.colors.textMuted}
                            style={styles.compactInput}
                          />
                        </View>
                        <View style={{ width: 72 }}>
                          <Text style={styles.miniLabel}>Grade</Text>
                          <TextInput
                            accessibilityLabel={`Row ${idx + 1} Grade`}
                            value={entry.grade}
                            onChangeText={(val) => updateEntry(entry.id, { grade: val.toUpperCase() })}
                            placeholder="A+"
                            placeholderTextColor={ui.colors.textMuted}
                            style={styles.compactInput}
                          />
                        </View>
                        <View style={{ width: 76 }}>
                          <Text style={styles.miniLabel}>Points</Text>
                          <TextInput
                            accessibilityLabel={`Row ${idx + 1} Points`}
                            value={String(entry.points)}
                            onChangeText={(val) =>
                              updateEntry(entry.id, { points: Number(val.replace(/[^0-9.]/g, '')) || 0 })
                            }
                            keyboardType="numeric"
                            placeholder="11"
                            placeholderTextColor={ui.colors.textMuted}
                            style={styles.compactInput}
                          />
                        </View>
                        <TouchableOpacity
                          accessibilityRole="button"
                          accessibilityLabel={`Remove winner row ${idx + 1}`}
                          onPress={() => removeEntryRow(entry.id)}
                          style={styles.trashBtn}
                        >
                          <Trash2 size={15} color="#B91C1C" />
                        </TouchableOpacity>
                      </View>
                    </View>
                  ))}
                </View>

                <View>
                  <Text style={styles.label}>Notes (Optional)</Text>
                  <TextInput
                    accessibilityLabel="Reconciliation Notes"
                    value={notes}
                    onChangeText={setNotes}
                    placeholder="Paper sheet reference, judge packet #, or verification memo..."
                    placeholderTextColor={ui.colors.textMuted}
                    style={styles.input}
                  />
                </View>
              </View>
            )}

            {activeTab === 'bulk' && (
              <View style={{ gap: 14 }}>
                {bulkError && (
                  <View style={styles.errorBanner}>
                    <AlertTriangle size={16} color="#B91C1C" />
                    <Text style={styles.errorBannerText}>{bulkError}</Text>
                  </View>
                )}

                <View style={styles.bulkActionBar}>
                  <View style={{ flex: 1, minWidth: 200 }}>
                    <Text style={styles.label}>Batch Label (Optional)</Text>
                    <TextInput
                      accessibilityLabel="Bulk Batch Label"
                      value={bulkBatchLabel}
                      onChangeText={setBulkBatchLabel}
                      placeholder="e.g. Day 1 Off-Stage Bulk Upload"
                      placeholderTextColor={ui.colors.textMuted}
                      style={styles.input}
                    />
                  </View>
                  <View style={styles.bulkQuickButtons}>
                    <TouchableOpacity
                      accessibilityRole="button"
                      accessibilityLabel="Load Sample 4 Programs"
                      onPress={() => {
                        setBulkText(SAMPLE_BULK_CSV);
                        if (!bulkBatchLabel.trim()) setBulkBatchLabel('Sample Pre-Saved Batch');
                        setBulkError(null);
                      }}
                      style={styles.secondaryBtn}
                    >
                      <Sparkles size={14} color={ui.colors.primary} />
                      <Text style={styles.secondaryBtnText}>Load Sample CSV</Text>
                    </TouchableOpacity>
                    {Platform.OS === 'web' && (
                      <TouchableOpacity
                        accessibilityRole="button"
                        accessibilityLabel="Upload CSV or JSON file"
                        onPress={handleWebFileUpload}
                        style={styles.secondaryBtn}
                      >
                        <Upload size={14} color={ui.colors.text} />
                        <Text style={[styles.secondaryBtnText, { color: ui.colors.text }]}>Upload File</Text>
                      </TouchableOpacity>
                    )}
                    {Platform.OS === 'web' && (
                      <TouchableOpacity
                        accessibilityRole="button"
                        accessibilityLabel="Download CSV Template"
                        onPress={handleDownloadSampleCsv}
                        style={styles.secondaryBtn}
                      >
                        <Download size={14} color={ui.colors.textMuted} />
                        <Text style={[styles.secondaryBtnText, { color: ui.colors.textMuted }]}>Template</Text>
                      </TouchableOpacity>
                    )}
                  </View>
                </View>

                <View>
                  <Text style={styles.label}>
                    Paste CSV, Excel/Sheets rows (TSV), or JSON Array
                  </Text>
                  <Text style={styles.helperHint}>
                    Columns: Program Code, Program Name, Category, Rank, Participant, Chest No, Unit, Grade, Points. Multiple rows with the same program are grouped automatically.
                  </Text>
                  <TextInput
                    accessibilityLabel="Bulk CSV or TSV Input"
                    value={bulkText}
                    onChangeText={(val) => {
                      setBulkText(val);
                      setBulkError(null);
                    }}
                    multiline
                    numberOfLines={7}
                    placeholder={SAMPLE_BULK_CSV}
                    placeholderTextColor="#94A3B8"
                    style={styles.bulkTextarea}
                  />
                </View>

                {bulkParsed && (
                  <View style={styles.previewBox}>
                    <View style={styles.previewHeader}>
                      <Text style={styles.sectionTitle}>
                        Parsed Preview: {bulkParsed.programs.length} Programs ({bulkParsed.rowCount} rows)
                      </Text>
                      {bulkParsed.errors.length > 0 && (
                        <Text style={{ color: '#B91C1C', fontFamily: 'Outfit_700Bold', fontSize: 12 }}>
                          {bulkParsed.errors.length} row warnings
                        </Text>
                      )}
                    </View>
                    {bulkParsed.errors.slice(0, 4).map((err, i) => (
                      <Text key={i} style={{ color: '#B91C1C', fontFamily: 'Outfit_400Regular', fontSize: 12 }}>
                        • {err}
                      </Text>
                    ))}
                    <View style={{ gap: 6, marginTop: 6 }}>
                      {bulkParsed.programs.slice(0, 10).map((prog, idx) => {
                        const summary = summarizeProgramEntries(prog.entries);
                        return (
                          <View key={`${prog.item_code}-${prog.item_name}-${idx}`} style={styles.previewItem}>
                            <View style={{ flex: 1 }}>
                              <Text style={styles.previewItemTitle}>
                                {prog.item_code ? `${prog.item_code} · ` : ''}{prog.item_name}
                              </Text>
                              <Text style={styles.previewItemMeta}>
                                {prog.category_name} · {summary.winner_count} winners · {summary.total_points} pts
                              </Text>
                            </View>
                            <View style={styles.previewBadge}>
                              <Text style={styles.previewBadgeText}>Ready</Text>
                            </View>
                          </View>
                        );
                      })}
                      {bulkParsed.programs.length > 10 && (
                        <Text style={styles.helperHint}>
                          + {bulkParsed.programs.length - 10} more programs ready to pre-save
                        </Text>
                      )}
                    </View>
                  </View>
                )}
              </View>
            )}

            {activeTab === 'festival' && (
              <View style={{ gap: 12 }}>
                <View style={styles.festivalToolbar}>
                  <View style={styles.searchWrap}>
                    <Search size={15} color={ui.colors.textMuted} />
                    <TextInput
                      accessibilityLabel="Search festival results to import"
                      value={festivalSearch}
                      onChangeText={setFestivalSearch}
                      placeholder="Filter festival results by program or category..."
                      placeholderTextColor={ui.colors.textMuted}
                      style={styles.searchInput}
                    />
                  </View>
                  <TouchableOpacity
                    accessibilityRole="button"
                    onPress={selectAllFilteredFestivalDrafts}
                    style={styles.secondaryBtn}
                  >
                    <Text style={styles.secondaryBtnText}>Select All ({filteredFestivalDrafts.length})</Text>
                  </TouchableOpacity>
                </View>

                {filteredFestivalDrafts.length === 0 ? (
                  <View style={styles.emptyBox}>
                    <Text style={styles.emptyTitle}>No existing festival results found</Text>
                    <Text style={styles.emptySub}>
                      Use Single / Rapid Pre-Save or Bulk Paste / CSV Import to store results in advance.
                    </Text>
                  </View>
                ) : (
                  <View style={{ gap: 8 }}>
                    {filteredFestivalDrafts.map((draft) => {
                      const key = `${draft.item_code}::${draft.item_name}`;
                      const checked = selectedFestivalKeys.has(key);
                      const alreadySaved = existingItemNames.has(draft.item_name.trim().toLowerCase());
                      const summary = summarizeProgramEntries(draft.entries);
                      return (
                        <TouchableOpacity
                          key={key}
                          accessibilityRole="checkbox"
                          accessibilityState={{ checked }}
                          onPress={() => toggleFestivalKey(key)}
                          style={[styles.festivalRow, checked && styles.festivalRowChecked]}
                        >
                          <View style={[styles.checkbox, checked && styles.checkboxChecked]}>
                            {checked && <Check size={13} color="#FFFFFF" />}
                          </View>
                          <View style={{ flex: 1 }}>
                            <Text style={styles.previewItemTitle}>
                              {draft.item_code ? `${draft.item_code} · ` : ''}{draft.item_name}
                            </Text>
                            <Text style={styles.previewItemMeta}>
                              {draft.category_name} · {summary.winner_count} winners · {summary.total_points} pts
                              {alreadySaved ? ' · Already in Vault' : ''}
                            </Text>
                          </View>
                        </TouchableOpacity>
                      );
                    })}
                  </View>
                )}
              </View>
            )}
          </ScrollView>

          {/* Footer */}
          <View style={styles.footer}>
            <TouchableOpacity
              accessibilityRole="button"
              onPress={onClose}
              style={styles.cancelBtn}
            >
              <Text style={styles.cancelBtnText}>Cancel</Text>
            </TouchableOpacity>

            <View style={{ flexDirection: 'row', gap: 10 }}>
              {activeTab === 'single' && !editingProgram && (
                <TouchableOpacity
                  accessibilityRole="button"
                  accessibilityLabel="Save to Vault and Add Next"
                  disabled={saving}
                  onPress={() => void handleSingleSubmit(true)}
                  style={styles.secondaryPrimaryBtn}
                >
                  <Plus size={15} color={ui.colors.primary} />
                  <Text style={styles.secondaryPrimaryBtnText}>Save & Add Next</Text>
                </TouchableOpacity>
              )}

              {activeTab === 'single' && (
                <TouchableOpacity
                  accessibilityRole="button"
                  accessibilityLabel={editingProgram ? 'Update Program Result' : 'Save to Vault'}
                  disabled={saving}
                  onPress={() => void handleSingleSubmit(false)}
                  style={styles.primaryBtn}
                >
                  {saving ? (
                    <ActivityIndicator size="small" color="#FFFFFF" />
                  ) : (
                    <Check size={15} color="#FFFFFF" />
                  )}
                  <Text style={styles.primaryBtnText}>
                    {editingProgram ? 'Save Changes' : 'Save to Vault'}
                  </Text>
                </TouchableOpacity>
              )}

              {activeTab === 'bulk' && (
                <TouchableOpacity
                  accessibilityRole="button"
                  accessibilityLabel="Pre-Save All to Vault"
                  disabled={saving || !bulkParsed || bulkParsed.programs.length === 0}
                  onPress={() => void handleBulkSave()}
                  style={[
                    styles.primaryBtn,
                    (!bulkParsed || bulkParsed.programs.length === 0) && styles.primaryBtnDisabled,
                  ]}
                >
                  {saving ? (
                    <ActivityIndicator size="small" color="#FFFFFF" />
                  ) : (
                    <Check size={15} color="#FFFFFF" />
                  )}
                  <Text style={styles.primaryBtnText}>
                    Pre-Save {bulkParsed?.programs.length || 0} Programs to Vault
                  </Text>
                </TouchableOpacity>
              )}

              {activeTab === 'festival' && (
                <TouchableOpacity
                  accessibilityRole="button"
                  accessibilityLabel="Import Selected Festival Results"
                  disabled={saving || selectedFestivalKeys.size === 0}
                  onPress={() => void handleImportFestivalResults()}
                  style={[
                    styles.primaryBtn,
                    selectedFestivalKeys.size === 0 && styles.primaryBtnDisabled,
                  ]}
                >
                  {saving ? (
                    <ActivityIndicator size="small" color="#FFFFFF" />
                  ) : (
                    <Layers size={15} color="#FFFFFF" />
                  )}
                  <Text style={styles.primaryBtnText}>
                    Import {selectedFestivalKeys.size} Selected to Vault
                  </Text>
                </TouchableOpacity>
              )}
            </View>
          </View>
        </View>
      </View>
    </Modal>
  );
}

const styles = StyleSheet.create({
  backdrop: {
    flex: 1,
    backgroundColor: 'rgba(15, 23, 42, 0.56)',
    justifyContent: 'center',
    alignItems: 'center',
    padding: 16,
  },
  dialog: {
    width: '100%',
    maxWidth: 880,
    maxHeight: '90%',
    backgroundColor: '#FFFFFF',
    borderRadius: 16,
    borderWidth: 1,
    borderColor: '#E2E8F0',
    overflow: 'hidden',
  },
  header: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    justifyContent: 'space-between',
    paddingHorizontal: 20,
    paddingVertical: 16,
    borderBottomWidth: 1,
    borderBottomColor: '#E6E9EF',
    gap: 12,
  },
  title: {
    fontFamily: 'Outfit_700Bold',
    fontSize: 18,
    color: '#181B34',
  },
  subtitle: {
    fontFamily: 'Outfit_400Regular',
    fontSize: 13,
    color: '#676879',
    marginTop: 2,
  },
  closeBtn: {
    width: 34,
    height: 34,
    borderRadius: 10,
    backgroundColor: '#F6F7FB',
    alignItems: 'center',
    justifyContent: 'center',
  },
  tabRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 8,
    paddingHorizontal: 20,
    paddingVertical: 10,
    backgroundColor: '#F8FAFC',
    borderBottomWidth: 1,
    borderBottomColor: '#E6E9EF',
  },
  tabBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 7,
    paddingHorizontal: 12,
    paddingVertical: 8,
    borderRadius: 10,
    borderWidth: 1,
    borderColor: 'transparent',
  },
  tabBtnActive: {
    backgroundColor: '#FFFFFF',
    borderColor: '#CBD5E1',
  },
  tabText: {
    fontFamily: 'Outfit_700Bold',
    fontSize: 13,
    color: '#676879',
  },
  tabTextActive: {
    color: ui.colors.primary,
  },
  body: {
    flexShrink: 1,
  },
  bodyContent: {
    padding: 20,
  },
  formRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 12,
  },
  label: {
    fontFamily: 'Outfit_700Bold',
    fontSize: 12,
    color: '#334155',
    marginBottom: 5,
  },
  miniLabel: {
    fontFamily: 'Outfit_700Bold',
    fontSize: 11,
    color: '#64748B',
    marginBottom: 4,
  },
  helperHint: {
    fontFamily: 'Outfit_400Regular',
    fontSize: 12,
    color: '#64748B',
    marginBottom: 4,
  },
  input: {
    height: 40,
    borderRadius: 10,
    borderWidth: 1,
    borderColor: '#CBD5E1',
    backgroundColor: '#FFFFFF',
    paddingHorizontal: 12,
    fontFamily: 'Outfit_400Regular',
    fontSize: 13,
    color: '#181B34',
  },
  compactInput: {
    height: 36,
    borderRadius: 8,
    borderWidth: 1,
    borderColor: '#CBD5E1',
    backgroundColor: '#FFFFFF',
    paddingHorizontal: 10,
    fontFamily: 'Outfit_400Regular',
    fontSize: 13,
    color: '#181B34',
  },
  segmentedRow: {
    flexDirection: 'row',
    height: 40,
    borderRadius: 10,
    borderWidth: 1,
    borderColor: '#CBD5E1',
    backgroundColor: '#F8FAFC',
    padding: 3,
    gap: 4,
  },
  segBtn: {
    flex: 1,
    borderRadius: 7,
    alignItems: 'center',
    justifyContent: 'center',
  },
  segBtnActive: {
    backgroundColor: ui.colors.primary,
  },
  segText: {
    fontFamily: 'Outfit_700Bold',
    fontSize: 12,
    color: '#64748B',
  },
  segTextActive: {
    color: '#FFFFFF',
  },
  pickerBox: {
    backgroundColor: '#F8FAFC',
    borderWidth: 1,
    borderColor: '#E2E8F0',
    borderRadius: 12,
    padding: 12,
  },
  pickerToggle: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 8,
  },
  pickerToggleText: {
    fontFamily: 'Outfit_700Bold',
    fontSize: 13,
    color: '#1E293B',
    flex: 1,
  },
  pickerToggleLink: {
    fontFamily: 'Outfit_700Bold',
    fontSize: 12,
    color: ui.colors.primary,
  },
  pickerItem: {
    paddingVertical: 8,
    paddingHorizontal: 10,
    borderBottomWidth: 1,
    borderBottomColor: '#E2E8F0',
  },
  pickerItemTitle: {
    fontFamily: 'Outfit_700Bold',
    fontSize: 13,
    color: '#181B34',
  },
  pickerItemMeta: {
    fontFamily: 'Outfit_400Regular',
    fontSize: 11,
    color: '#64748B',
  },
  chipWrap: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 6,
  },
  unitQuickChip: {
    paddingHorizontal: 10,
    paddingVertical: 5,
    borderRadius: 8,
    backgroundColor: '#EEF6FF',
    borderWidth: 1,
    borderColor: '#BFDBFE',
  },
  unitQuickChipText: {
    fontFamily: 'Outfit_700Bold',
    fontSize: 12,
    color: '#1D4ED8',
  },
  entriesSection: {
    gap: 10,
    paddingTop: 4,
  },
  entriesHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 10,
  },
  sectionTitle: {
    fontFamily: 'Outfit_700Bold',
    fontSize: 14,
    color: '#181B34',
  },
  addRowBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    paddingHorizontal: 12,
    paddingVertical: 7,
    borderRadius: 8,
    borderWidth: 1,
    borderColor: '#BFDBFE',
    backgroundColor: '#EFF6FF',
  },
  addRowBtnText: {
    fontFamily: 'Outfit_700Bold',
    fontSize: 12,
    color: ui.colors.primary,
  },
  entryCard: {
    backgroundColor: '#F8FAFC',
    borderWidth: 1,
    borderColor: '#E2E8F0',
    borderRadius: 10,
    padding: 10,
  },
  entryRowTop: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    alignItems: 'flex-end',
    gap: 8,
  },
  trashBtn: {
    width: 36,
    height: 36,
    borderRadius: 8,
    backgroundColor: '#FEF2F2',
    borderWidth: 1,
    borderColor: '#FECACA',
    alignItems: 'center',
    justifyContent: 'center',
  },
  bulkActionBar: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    alignItems: 'flex-end',
    gap: 10,
  },
  bulkQuickButtons: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 8,
  },
  secondaryBtn: {
    height: 40,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    paddingHorizontal: 12,
    borderRadius: 10,
    borderWidth: 1,
    borderColor: '#CBD5E1',
    backgroundColor: '#FFFFFF',
  },
  secondaryBtnText: {
    fontFamily: 'Outfit_700Bold',
    fontSize: 12,
    color: ui.colors.primary,
  },
  bulkTextarea: {
    minHeight: 165,
    borderRadius: 10,
    borderWidth: 1,
    borderColor: '#CBD5E1',
    backgroundColor: '#F8FAFC',
    padding: 12,
    fontFamily: Platform.OS === 'web' ? 'monospace' : 'Outfit_400Regular',
    fontSize: 12,
    color: '#181B34',
    textAlignVertical: 'top',
  },
  previewBox: {
    backgroundColor: '#F8FAFC',
    borderWidth: 1,
    borderColor: '#E2E8F0',
    borderRadius: 12,
    padding: 12,
    gap: 6,
  },
  previewHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 8,
  },
  previewItem: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    backgroundColor: '#FFFFFF',
    borderWidth: 1,
    borderColor: '#E2E8F0',
    borderRadius: 8,
    paddingHorizontal: 10,
    paddingVertical: 8,
  },
  previewItemTitle: {
    fontFamily: 'Outfit_700Bold',
    fontSize: 13,
    color: '#181B34',
  },
  previewItemMeta: {
    fontFamily: 'Outfit_400Regular',
    fontSize: 12,
    color: '#64748B',
    marginTop: 1,
  },
  previewBadge: {
    backgroundColor: '#DCFCE7',
    borderRadius: 6,
    paddingHorizontal: 8,
    paddingVertical: 3,
  },
  previewBadgeText: {
    fontFamily: 'Outfit_700Bold',
    fontSize: 11,
    color: '#15803D',
  },
  festivalToolbar: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    alignItems: 'center',
    gap: 10,
  },
  searchWrap: {
    flex: 1,
    minWidth: 200,
    height: 40,
    borderRadius: 10,
    borderWidth: 1,
    borderColor: '#CBD5E1',
    backgroundColor: '#FFFFFF',
    paddingHorizontal: 12,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  searchInput: {
    flex: 1,
    fontFamily: 'Outfit_400Regular',
    fontSize: 13,
    color: '#181B34',
  },
  festivalRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    padding: 12,
    borderRadius: 10,
    borderWidth: 1,
    borderColor: '#E2E8F0',
    backgroundColor: '#FFFFFF',
  },
  festivalRowChecked: {
    borderColor: ui.colors.primary,
    backgroundColor: '#F0F7FF',
  },
  checkbox: {
    width: 20,
    height: 20,
    borderRadius: 6,
    borderWidth: 1.5,
    borderColor: '#94A3B8',
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: '#FFFFFF',
  },
  checkboxChecked: {
    borderColor: ui.colors.primary,
    backgroundColor: ui.colors.primary,
  },
  emptyBox: {
    padding: 28,
    alignItems: 'center',
    backgroundColor: '#F8FAFC',
    borderRadius: 12,
    borderWidth: 1,
    borderColor: '#E2E8F0',
  },
  emptyTitle: {
    fontFamily: 'Outfit_700Bold',
    fontSize: 14,
    color: '#181B34',
  },
  emptySub: {
    fontFamily: 'Outfit_400Regular',
    fontSize: 12,
    color: '#64748B',
    marginTop: 4,
    textAlign: 'center',
  },
  successBanner: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    backgroundColor: '#ECFDF5',
    borderWidth: 1,
    borderColor: '#A7F3D0',
    borderRadius: 10,
    paddingHorizontal: 12,
    paddingVertical: 10,
  },
  successBannerText: {
    fontFamily: 'Outfit_700Bold',
    fontSize: 12,
    color: '#15803D',
    flex: 1,
  },
  errorBanner: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    backgroundColor: '#FEF2F2',
    borderWidth: 1,
    borderColor: '#FECACA',
    borderRadius: 10,
    paddingHorizontal: 12,
    paddingVertical: 10,
  },
  errorBannerText: {
    fontFamily: 'Outfit_700Bold',
    fontSize: 12,
    color: '#B91C1C',
    flex: 1,
  },
  footer: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 20,
    paddingVertical: 14,
    borderTopWidth: 1,
    borderTopColor: '#E6E9EF',
    backgroundColor: '#F8FAFC',
    gap: 10,
  },
  cancelBtn: {
    height: 40,
    paddingHorizontal: 16,
    borderRadius: 10,
    borderWidth: 1,
    borderColor: '#CBD5E1',
    backgroundColor: '#FFFFFF',
    justifyContent: 'center',
  },
  cancelBtnText: {
    fontFamily: 'Outfit_700Bold',
    fontSize: 13,
    color: '#475569',
  },
  secondaryPrimaryBtn: {
    height: 40,
    paddingHorizontal: 14,
    borderRadius: 10,
    borderWidth: 1,
    borderColor: '#93C5FD',
    backgroundColor: '#EFF6FF',
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
  secondaryPrimaryBtnText: {
    fontFamily: 'Outfit_700Bold',
    fontSize: 13,
    color: ui.colors.primary,
  },
  primaryBtn: {
    height: 40,
    paddingHorizontal: 16,
    borderRadius: 10,
    backgroundColor: ui.colors.primary,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 7,
  },
  primaryBtnDisabled: {
    opacity: 0.45,
  },
  primaryBtnText: {
    fontFamily: 'Outfit_700Bold',
    fontSize: 13,
    color: '#FFFFFF',
  },
});
