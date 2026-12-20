import { coreColor } from '@/constants/coreTheme';
import { Modal } from '@/components/ui/CoreModal';
import { ui } from '@/constants/designSystem';
import { isFestivalGeneralCategory, isGeneralCategoryEnabled } from '@/core/utils/generalCategory';
import React, { useState, useEffect, useMemo } from 'react';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { View, Text, ScrollView, Alert, TextInput, TouchableOpacity, useWindowDimensions, Platform } from 'react-native';
import { useFestival } from '../../../core/hooks/useFestival';
import { useFestivalCategories } from '../../../core/hooks/useFestivalCategories';
import { useAuthStore } from '../../../core/store/authStore';
import { HANDBOOK_ITEMS } from '../../../constants/items';
import { useRouter } from 'expo-router';
import { Search, CheckCircle, Circle, Pencil, Trash2, ListChecks, BookOpen, AlertTriangle } from 'lucide-react-native';
import { Card, CardContent } from '../../../components/ui/shadcn/card';
import { Button } from '../../../components/ui/shadcn/button';
import { Input } from '../../../components/ui/shadcn/input';
import { Label } from '../../../components/ui/shadcn/label';
import { createRequestId } from '../../../core/utils/requestId';
import {
  filterCompetitions,
  getAddedCompetitions,
  getCompetitionCategoryCounts,
  mergeAvailableCompetitions,
  summarizeAddedCompetitions,
} from '../../../core/utils/competitionsList';
import {
  countZeroLimitItems,
  formatItemLimitSummary,
  hasZeroTeamLimit,
  validateItemLimitsInput,
} from '../../../core/utils/itemLimitUtils';
import { getResponsiveModalLayout } from '../../../core/utils/responsiveWidget';

export default function ItemActivationSettings() {
  const router = useRouter();
  const { width, height } = useWindowDimensions();
  const isDesktop = Platform.OS === 'web' && width >= 1024;
  const itemModalLayout = getResponsiveModalLayout(width, height, 'formMedium', { allowBottomSheetOnPhone: true });
  const { useActiveFestival, useActiveItems, useSelectableItems, useApplyItemChanges, useUpdateCompetitionItem, useBulkUpdateItemLimits } = useFestival();
  const { tenant_id: currentTenantId } = useAuthStore();
  const { data: festival } = useActiveFestival();
  const isCollegeFest = festival?.festival_template === 'college_fest';
  const { data: collegeCategories = [], isLoading: categoriesLoading } = useFestivalCategories(
    festival?.id,
    true,
  );
  const generalEnabled = isGeneralCategoryEnabled(festival);
  const itemCategoryOptions = useMemo(() => {
    if (!generalEnabled) {
      return collegeCategories.filter(category => !isFestivalGeneralCategory(category));
    }
    return collegeCategories;
  }, [collegeCategories, generalEnabled]);
  const { data: activeCodes, isLoading, error: activeItemsError, refetch: retryActiveItems } = useActiveItems(festival?.id);
  const { data: persistedItems = [], isLoading: persistedItemsLoading, error: selectableItemsError, refetch: retrySelectableItems } = useSelectableItems(festival?.id);
  const applyItemChanges = useApplyItemChanges(festival?.id);
  const updateCompetitionItem = useUpdateCompetitionItem(festival?.id);
  const bulkUpdateItemLimits = useBulkUpdateItemLimits(festival?.id);

  const [search, setSearch] = useState('');
  const [activeTab, setActiveTab] = useState<'added' | 'catalog'>('added');
  const [selectedCategory, setSelectedCategory] = useState<string>('ALL');
  const [selectedCodes, setSelectedCodes] = useState<string[]>([]);
  const [selectionBase, setSelectionBase] = useState<string[]>([]);
  const [draftFestivalId, setDraftFestivalId] = useState<string | null>(null);
  const [customItems, setCustomItems] = useState<any[]>([]);
  const [isAddModalOpen, setIsAddModalOpen] = useState(false);
  const [customForm, setCustomForm] = useState({
    code: 'CUST-', name: '', cat: 'GN', type: 'individual', groupMin: '2', groupMax: '5',
    itemType: null as 'stage' | 'offstage' | null,
    participantLimitMode: 'limited' as 'unlimited' | 'limited',
    maxParticipantsPerTeam: '2',
  });
  const [categoryMenuOpen, setCategoryMenuOpen] = useState(false);
  const [editingItem, setEditingItem] = useState<any | null>(null);
  const [editForm, setEditForm] = useState({
    name: '', categoryText: '', categoryCodes: [] as string[], groupMin: '1', groupMax: '1',
    participationType: 'individual' as 'individual' | 'group',
    itemType: null as 'stage' | 'offstage' | null,
    participantLimitMode: 'unlimited' as 'unlimited' | 'limited',
    maxParticipantsPerTeam: '',
  });
  const [bulkLimitMode, setBulkLimitMode] = useState<'limited' | 'unlimited'>('limited');
  const [bulkLimitValue, setBulkLimitValue] = useState('2');
  const [bulkFeedback, setBulkFeedback] = useState<{ tone: 'ok' | 'err'; text: string } | null>(null);
  const tenantFilterStorageKey = `items-show-tenant-only:${currentTenantId || 'unknown'}`;
  const [showTenantItemsOnly, setShowTenantItemsOnly] = useState(() => {
    if (Platform.OS === 'web' && typeof window !== 'undefined') {
      return window.localStorage.getItem(`items-show-tenant-only:${currentTenantId || 'unknown'}`) === 'true';
    }
    return false;
  });
  const [tenantFilterLoaded, setTenantFilterLoaded] = useState(false);

  useEffect(() => {
    if (Platform.OS === 'web') {
      setShowTenantItemsOnly(typeof window !== 'undefined' && window.localStorage.getItem(tenantFilterStorageKey) === 'true');
      setTenantFilterLoaded(true);
      return;
    }
    let cancelled = false;
    setTenantFilterLoaded(false);
    AsyncStorage.getItem(tenantFilterStorageKey).then(value => {
      if (!cancelled) {
        setShowTenantItemsOnly(value === 'true');
        setTenantFilterLoaded(true);
      }
    }).catch(() => {
      if (!cancelled) setTenantFilterLoaded(true);
    });
    return () => { cancelled = true; };
  }, [tenantFilterStorageKey]);

  useEffect(() => {
    if (tenantFilterLoaded) {
      AsyncStorage.setItem(tenantFilterStorageKey, String(showTenantItemsOnly)).catch(() => undefined);
    }
  }, [showTenantItemsOnly, tenantFilterLoaded, tenantFilterStorageKey]);

  useEffect(() => {
    if (isCollegeFest && itemCategoryOptions.length > 0) {
      setCustomForm(current => ({ ...current, cat: current.cat && current.cat.split(',').every(code => itemCategoryOptions.some(category => category.code === code))
        ? current.cat
        : itemCategoryOptions[0].code }));
    } else if (!isCollegeFest) {
      setCustomForm(current => ({ ...current, cat: 'GN' }));
    }
  }, [isCollegeFest, itemCategoryOptions]);

  useEffect(() => {
    if (festival?.id && activeCodes && draftFestivalId !== festival.id) {
      setSelectedCodes(activeCodes);
      setSelectionBase(activeCodes);
      setDraftFestivalId(festival.id);
      setCustomItems([]);
    }
  }, [activeCodes, festival?.id, draftFestivalId]);

  const allKnownItems = useMemo(
    () =>
      mergeAvailableCompetitions({
        handbookItems: HANDBOOK_ITEMS,
        persistedItems: Array.isArray(persistedItems) ? persistedItems : [],
        customItems,
        currentTenantId,
        showTenantItemsOnly: false,
      }),
    [currentTenantId, customItems, persistedItems],
  );

  const availableItems = useMemo(
    () =>
      mergeAvailableCompetitions({
        handbookItems: HANDBOOK_ITEMS,
        persistedItems: Array.isArray(persistedItems) ? persistedItems : [],
        customItems,
        currentTenantId,
        showTenantItemsOnly,
      }),
    [currentTenantId, customItems, persistedItems, showTenantItemsOnly],
  );

  const addedEntries = useMemo(
    () =>
      getAddedCompetitions({
        allKnownItems,
        selectedCodes,
        selectionBase,
        customItems,
      }),
    [allKnownItems, selectedCodes, selectionBase, customItems],
  );

  const addedSummary = useMemo(
    () =>
      summarizeAddedCompetitions(
        selectedCodes,
        selectionBase,
        addedEntries.map((entry) => entry.item),
      ),
    [selectedCodes, selectionBase, addedEntries],
  );

  const categoryCounts = useMemo(
    () =>
      getCompetitionCategoryCounts(
        activeTab === 'added'
          ? addedEntries.map((entry) => entry.item)
          : availableItems,
      ),
    [activeTab, addedEntries, availableItems],
  );

  const filteredAddedEntries = useMemo(() => {
    const allowedCodes = new Set(
      filterCompetitions(
        addedEntries.map((entry) => entry.item),
        { query: search, category: selectedCategory },
      ).map((item) => item.item_code),
    );
    return addedEntries.filter((entry) => allowedCodes.has(entry.item.item_code));
  }, [addedEntries, search, selectedCategory]);

  const allItems = useMemo(
    () => filterCompetitions(availableItems, { query: search, category: selectedCategory }),
    [availableItems, search, selectedCategory],
  );

  const groupedItems = useMemo(() => {
    const grouped: Record<string, typeof allItems> = {};
    allItems.forEach((item) => {
      const cat = item.category_codes?.[0] || 'Other';
      if (!grouped[cat]) grouped[cat] = [];
      grouped[cat].push(item);
    });
    return grouped;
  }, [allItems]);

  useEffect(() => {
    if (
      selectedCategory !== 'ALL' &&
      !categoryCounts.some((entry) => entry.code === selectedCategory)
    ) {
      setSelectedCategory('ALL');
    }
  }, [categoryCounts, selectedCategory]);

  const toggleItem = (code: string) => {
    setSelectedCodes(prev =>
      prev.includes(code) ? prev.filter(c => c !== code) : [...prev, code]
    );
  };

  const isDraftCustomItem = (item: any) => customItems.some(draft => draft.item_code === item.item_code);
  const canEditItem = (item: any) => isDraftCustomItem(item) || (
    !!currentTenantId && item.tenant_id === currentTenantId && item.festival_id === festival?.id
  );
  const getGroupMemberLabel = (item: any) => {
    if (item.participation_type !== 'group') return null;
    const min = Number(item.group_min_members);
    const max = Number(item.group_max_members);
    if (Number.isSafeInteger(min) && min > 0 && min === max) return `${min} members`;
    if (Number.isSafeInteger(min) && min > 0 && Number.isSafeInteger(max) && max >= min) return `${min}–${max} members`;
    if (Number.isSafeInteger(min) && min > 0) return `${min}+ members`;
    return 'Member count not set';
  };

  const beginEditItem = (item: any) => {
    const categories = Array.isArray(item.category_codes) ? item.category_codes : [];
    const currentMin = Number(item.group_min_members ?? 1);
    const currentMax = Number(item.group_max_members ?? Math.max(1, currentMin));
    const currentLimit = item.max_participants_per_team;
    const isZero = hasZeroTeamLimit(item);
    setEditingItem(item);
    setEditForm({
      name: String(item.item_name_ml ?? item.item_name_en ?? ''),
      categoryText: categories.join(', '),
      categoryCodes: categories,
      groupMin: String(currentMin > 0 ? currentMin : 1),
      groupMax: String(currentMax >= currentMin && currentMax > 0 ? currentMax : Math.max(1, currentMin)),
      participationType: item.participation_type === 'group' ? 'group' : 'individual',
      itemType: item.item_type === 'stage' || item.item_type === 'offstage' ? item.item_type : null,
      participantLimitMode: currentLimit === null || currentLimit === undefined ? 'unlimited' : 'limited',
      maxParticipantsPerTeam: currentLimit == null ? '' : isZero ? '2' : String(currentLimit),
    });
  };

  const handleSaveItemEdit = async () => {
    if (!editingItem) return;
    const categoryCodes = isCollegeFest
      ? editForm.categoryCodes.map(code => code.trim()).filter(Boolean)
      : editForm.categoryText.split(',').map(code => code.trim()).filter(Boolean);
    const uniqueCategoryCodes = [...new Set(categoryCodes)];
    if (!editForm.name.trim() || uniqueCategoryCodes.length === 0 || uniqueCategoryCodes.length !== categoryCodes.length) {
      Alert.alert('Error', 'Enter a name and one or more unique category codes.');
      return;
    }

    const validatedLimits = validateItemLimitsInput({
      participationType: editForm.participationType,
      participantLimitMode: editForm.participantLimitMode,
      maxParticipantsPerTeamRaw: editForm.maxParticipantsPerTeam,
      groupMinRaw: editForm.groupMin,
      groupMaxRaw: editForm.groupMax,
    });
    if (!validatedLimits.ok) {
      Alert.alert('Error', validatedLimits.error);
      return;
    }
    const { maxParticipantsPerTeam, groupMinMembers, groupMaxMembers } = validatedLimits.value;

    const cleanedName = editForm.name.trim();
    if (isDraftCustomItem(editingItem)) {
      setCustomItems(current => current.map(item => item.item_code !== editingItem.item_code ? item : {
        ...item,
        item_name_ml: cleanedName,
        item_name_en: !item.item_name_en || item.item_name_en === item.item_name_ml ? cleanedName : item.item_name_en,
        category_codes: uniqueCategoryCodes,
        participation_type: editForm.participationType,
        item_type: editForm.itemType,
        max_participants_per_team: maxParticipantsPerTeam,
        group_min_members: groupMinMembers ?? 1,
        group_max_members: groupMaxMembers ?? 1,
      }));
      setEditingItem(null);
      return;
    }

    if (!canEditItem(editingItem)) {
      Alert.alert('Error', 'Only competitions owned by this festival can be edited.');
      return;
    }
    try {
      await updateCompetitionItem.mutateAsync({
        itemId: editingItem.id,
        itemNameMl: cleanedName,
        itemNameEn: cleanedName,
        categoryCodes: uniqueCategoryCodes,
        groupMemberCount: groupMaxMembers,
        groupMinMembers,
        groupMaxMembers,
        itemType: editForm.itemType,
        maxParticipantsPerTeam,
        ...(editForm.participationType !== editingItem.participation_type ? { participationType: editForm.participationType } : {}),
        expectedUpdatedAt: editingItem.updated_at ?? null,
      });
      await retrySelectableItems();
      setBulkFeedback({ tone: 'ok', text: `Saved "${cleanedName}" changes to D1 SQL.` });
      setEditingItem(null);
    } catch (error: any) {
      Alert.alert('Error', error.message || 'Failed to update competition details.');
    }
  };

  const handleBulkFixLimits = async (mode: 'fix_zero_only' | 'all_active') => {
    if (!festival || bulkUpdateItemLimits.isPending) return;
    setBulkFeedback(null);
    let nextMax: number | null = null;
    if (bulkLimitMode === 'limited') {
      const trimmed = bulkLimitValue.trim();
      const parsed = Number(trimmed);
      if (!/^\d+$/.test(trimmed) || !Number.isSafeInteger(parsed) || parsed < 1 || parsed > 1000) {
        setBulkFeedback({ tone: 'err', text: 'Enter a whole number between 1 and 1000.' });
        return;
      }
      nextMax = parsed;
    }
    try {
      const res = await bulkUpdateItemLimits.mutateAsync({
        mode,
        maxParticipantsPerTeam: nextMax,
      });
      await retrySelectableItems();
      setBulkFeedback({
        tone: 'ok',
        text: `Updated ${res.updated_count} program(s) in D1 SQL to ${nextMax === null ? 'Unlimited' : `${nextMax} per team`}. Remaining zero-limit programs: ${res.remaining_zero_count}.`,
      });
    } catch (error: any) {
      setBulkFeedback({ tone: 'err', text: error?.message || 'Could not update program limits.' });
    }
  };

  const handleAddCustom = () => {
    if (!customForm.name || !customForm.cat) {
      Alert.alert('Error', 'Please fill in Name and Category');
      return;
    }
    const categories = [...new Set(customForm.cat.split(',').map(value => value.trim()).filter(Boolean))];
    if (!categories.length || (isCollegeFest && categories.some(code => !itemCategoryOptions.some(category => category.code === code)))) {
      Alert.alert('Error', 'Select valid categories.'); return;
    }
    const validatedLimits = validateItemLimitsInput({
      participationType: customForm.type === 'group' ? 'group' : 'individual',
      participantLimitMode: customForm.participantLimitMode,
      maxParticipantsPerTeamRaw: customForm.maxParticipantsPerTeam,
      groupMinRaw: customForm.groupMin,
      groupMaxRaw: customForm.groupMax,
    });
    if (!validatedLimits.ok) {
      Alert.alert('Error', validatedLimits.error);
      return;
    }
    const { maxParticipantsPerTeam, groupMinMembers, groupMaxMembers } = validatedLimits.value;
    const newItems = categories.map(category => {
      const id = createRequestId();
      return { id, item_code: `${category.toUpperCase()}-C${id.slice(0, 8).toUpperCase()}`,
        item_name_ml: customForm.name.trim(), item_name_en: customForm.name.trim(), category_codes: [category], participation_type: customForm.type, source: 'custom',
        item_type: customForm.itemType, max_participants_per_team: maxParticipantsPerTeam,
        group_min_members: customForm.type === 'group' ? (groupMinMembers ?? 2) : 1,
        group_max_members: customForm.type === 'group' ? (groupMaxMembers ?? 2) : 1 };
    });
    setCustomItems([...customItems, ...newItems]);
    setSelectedCodes([...selectedCodes, ...newItems.map(item => item.item_code)]);
    setIsAddModalOpen(false);
    setCategoryMenuOpen(false);
    setCustomForm({ code: '', name: '', cat: isCollegeFest ? (itemCategoryOptions[0]?.code || '') : 'GN', type: 'individual', groupMin: '2', groupMax: '5', itemType: null, participantLimitMode: 'limited', maxParticipantsPerTeam: '2' });
  };

  const handleSave = async () => {
    if (activeItemsError || selectableItemsError || !activeCodes || !draftFestivalId) return;
    try {
      const selectedSet = new Set(selectedCodes);
      const originalSet = new Set(selectionBase);
      const activateCodes = selectedCodes.filter(code => !originalSet.has(code));
      const deactivateCodes = selectionBase.filter(code => !selectedSet.has(code));
      const selectedRecords = [...HANDBOOK_ITEMS, ...customItems].filter(i =>
        activateCodes.includes(i.item_code)
      );
      await applyItemChanges.mutateAsync({
        activateCodes,
        deactivateCodes,
        itemRecords: selectedRecords
      });
      Alert.alert('Success', 'Item changes saved.');
      router.replace('/(admin)/settings' as any);
    } catch (e: any) {
      Alert.alert('Error', e.message || 'Failed to sync items');
    }
  };

  if (isLoading || persistedItemsLoading) {
    return (
      <View className="flex-1 bg-ssf-bg items-center justify-center">
        <Text className="font-poppins text-ui-text-muted">Loading...</Text>
      </View>
    );
  }

  if (activeItemsError || selectableItemsError) {
    return (
      <View className="flex-1 bg-ssf-bg items-center justify-center px-4">
        <Text className="font-poppins text-core-danger-red-700">Could not load item settings. Your selection was not changed.</Text>
        <Button variant="outline" size="sm" onPress={() => { void retryActiveItems(); void retrySelectableItems(); }}>Retry loading items</Button>
      </View>
    );
  }

  const formatStageLabel = (itemType?: string | null) => {
    if (itemType === 'stage') return 'On Stage';
    if (itemType === 'offstage') return 'Off Stage';
    return 'Unspecified';
  };

  const hasUnsavedChanges = addedSummary.unsavedAdditions > 0 || addedSummary.unsavedRemovals > 0;

  return (
    <View className="flex-1 bg-ssf-bg">
      <ScrollView className="flex-1 py-6 px-4" contentContainerStyle={{ paddingBottom: 124 }}>
        <View style={{ maxWidth: 1240, width: '100%', alignSelf: 'center' }}>
          {/* Page Header */}
          <View className="mb-5 flex-row flex-wrap items-start justify-between gap-3">
            <View className="flex-1 min-w-[240px]">
              <Text className="text-3xl font-poppins-black text-ui-text">Competitions</Text>
              <Text
                className="text-sm font-poppins text-ui-text-muted mt-1"
                style={Platform.OS === 'web' ? ({ fontVariantNumeric: 'tabular-nums' } as any) : undefined}
              >
                {addedSummary.totalAdded} added · {addedSummary.individualCount} Individual · {addedSummary.groupCount} Group
                {addedSummary.stageCount + addedSummary.offstageCount > 0
                  ? ` · ${addedSummary.stageCount} On Stage · ${addedSummary.offstageCount} Off Stage`
                  : ''}
              </Text>
            </View>
            <View className="flex-row items-center gap-2">
              <Button
                variant="outline"
                size="sm"
                onPress={() => setActiveTab((prev) => (prev === 'added' ? 'catalog' : 'added'))}
              >
                {activeTab === 'added' ? 'Browse Handbook' : `View Added (${addedSummary.totalAdded})`}
              </Button>
              <Button
                size="sm"
                disabled={isCollegeFest && (categoriesLoading || itemCategoryOptions.length === 0)}
                onPress={() => setIsAddModalOpen(true)}
              >
                + Custom Competition
              </Button>
            </View>
          </View>

          {/* Segmented View Switcher: All Added Competitions vs Handbook & Catalog */}
          <View
            accessibilityRole="tablist"
            className="mb-4 flex-row rounded-xl border border-ui-border bg-core-surface-white p-1 self-start"
          >
            <TouchableOpacity
              testID="competitions-tab-added"
              accessibilityRole="tab"
              accessibilityState={{ selected: activeTab === 'added' }}
              onPress={() => setActiveTab('added')}
              className={`flex-row items-center gap-2 rounded-lg px-4 py-2 ${
                activeTab === 'added' ? 'bg-ui-primary/10' : 'bg-transparent'
              }`}
            >
              <ListChecks
                size={15}
                color={activeTab === 'added' ? ui.colors.primaryText : ui.colors.textSubtle}
              />
              <Text
                className={`font-poppins-bold text-xs ${
                  activeTab === 'added' ? 'text-ui-primary-text' : 'text-ui-text-muted'
                }`}
                style={Platform.OS === 'web' ? ({ fontVariantNumeric: 'tabular-nums' } as any) : undefined}
              >
                All Added Competitions ({addedSummary.totalAdded})
              </Text>
            </TouchableOpacity>
            <TouchableOpacity
              testID="competitions-tab-catalog"
              accessibilityRole="tab"
              accessibilityState={{ selected: activeTab === 'catalog' }}
              onPress={() => setActiveTab('catalog')}
              className={`flex-row items-center gap-2 rounded-lg px-4 py-2 ${
                activeTab === 'catalog' ? 'bg-ui-primary/10' : 'bg-transparent'
              }`}
            >
              <BookOpen
                size={15}
                color={activeTab === 'catalog' ? ui.colors.primaryText : ui.colors.textSubtle}
              />
              <Text
                className={`font-poppins-bold text-xs ${
                  activeTab === 'catalog' ? 'text-ui-primary-text' : 'text-ui-text-muted'
                }`}
                style={Platform.OS === 'web' ? ({ fontVariantNumeric: 'tabular-nums' } as any) : undefined}
              >
                Handbook & Catalog ({availableItems.length})
              </Text>
            </TouchableOpacity>
          </View>

          {/* Search + Actions Bar */}
          <View className="flex-row flex-wrap items-center gap-3 mb-3">
            <View className="flex-1 min-w-[220px] flex-row items-center bg-core-surface-white border border-ui-border rounded-lg px-3 h-10">
              <Search size={16} color={ui.colors.textSubtle} />
              <TextInput
                testID="competitions-search-input"
                className="flex-1 ml-2 font-poppins text-sm text-ui-text"
                placeholder={
                  activeTab === 'added'
                    ? 'Search added competitions by name, code, or category...'
                    : 'Search handbook catalog by name, code, or category...'
                }
                placeholderTextColor={ui.colors.textSubtle}
                value={search}
                onChangeText={setSearch}
              />
            </View>
            {activeTab === 'catalog' && (
              <>
                <TouchableOpacity
                  className="flex-row items-center gap-2 rounded-lg border border-ui-border bg-core-surface-white px-3 h-10"
                  onPress={() => setShowTenantItemsOnly((current) => !current)}
                  accessibilityRole="checkbox"
                  accessibilityState={{ checked: showTenantItemsOnly }}
                >
                  {showTenantItemsOnly ? (
                    <CheckCircle size={16} color={coreColor('#0F766E', 'primaryText')} />
                  ) : (
                    <Circle size={16} color={ui.colors.textSubtle} />
                  )}
                  <Text className="font-poppins text-xs text-ui-text">
                    This tenant only
                  </Text>
                </TouchableOpacity>
                <Button
                  variant="ghost"
                  size="sm"
                  onPress={() => setSelectedCodes(availableItems.map((i) => i.item_code))}
                >
                  Select All
                </Button>
              </>
            )}
          </View>

          {/* Interactive Category Filter Row */}
          {categoryCounts.length > 0 && (
            <ScrollView
              horizontal
              showsHorizontalScrollIndicator={false}
              className="mb-4"
              contentContainerStyle={{ gap: 6, paddingVertical: 2 }}
            >
              <TouchableOpacity
                accessibilityRole="button"
                accessibilityState={{ selected: selectedCategory === 'ALL' }}
                onPress={() => setSelectedCategory('ALL')}
                className={`rounded-lg border px-3 py-1.5 ${
                  selectedCategory === 'ALL'
                    ? 'border-ui-primary bg-ui-primary/10'
                    : 'border-ui-border bg-core-surface-white'
                }`}
              >
                <Text
                  className={`font-poppins-bold text-xs ${
                    selectedCategory === 'ALL' ? 'text-ui-primary-text' : 'text-ui-text-muted'
                  }`}
                >
                  All Categories ({activeTab === 'added' ? addedEntries.length : availableItems.length})
                </Text>
              </TouchableOpacity>
              {categoryCounts.map((entry) => {
                const isSelectedCat = selectedCategory === entry.code;
                return (
                  <TouchableOpacity
                    key={entry.code}
                    accessibilityRole="button"
                    accessibilityState={{ selected: isSelectedCat }}
                    onPress={() => setSelectedCategory(entry.code)}
                    className={`rounded-lg border px-3 py-1.5 ${
                      isSelectedCat
                        ? 'border-ui-primary bg-ui-primary/10'
                        : 'border-ui-border bg-core-surface-white'
                    }`}
                  >
                    <Text
                      className={`font-poppins-bold text-xs ${
                        isSelectedCat ? 'text-ui-primary-text' : 'text-ui-text-muted'
                      }`}
                    >
                      {entry.code} ({entry.count})
                    </Text>
                  </TouchableOpacity>
                );
              })}
            </ScrollView>
          )}

          {/* TAB 1: ALL ADDED COMPETITIONS */}
          {activeTab === 'added' ? (
            <View testID="all-added-competitions-section">
              {(() => {
                const zeroCount = countZeroLimitItems(addedEntries.map((e) => e.item));
                if (zeroCount === 0 && !bulkFeedback) return null;
                return (
                  <View
                    testID="settings-zero-limit-banner"
                    className={`mb-4 rounded-xl border p-4 ${
                      zeroCount > 0
                        ? 'border-core-danger-soft-red-200 bg-core-danger-soft-red-50'
                        : 'border-emerald-200 bg-emerald-50'
                    }`}
                  >
                    {zeroCount > 0 && (
                      <>
                        <View className="flex-row items-start gap-2">
                          <AlertTriangle size={16} color={coreColor('#C83E14', 'danger')} />
                          <View className="flex-1">
                            <Text className="font-poppins-bold text-sm text-core-danger-red-700">
                              {zeroCount} competition(s) currently have Max per team = 0
                            </Text>
                            <Text className="mt-0.5 font-poppins text-xs text-core-danger-red-700">
                              Participants cannot be added to those competitions until Max per team is increased or set to Unlimited in D1 SQL.
                            </Text>
                          </View>
                        </View>
                        <View className="mt-3 flex-row flex-wrap items-center gap-2">
                          <Button size="sm" variant={bulkLimitMode === 'limited' ? 'default' : 'outline'} onPress={() => setBulkLimitMode('limited')}>
                            Set Max
                          </Button>
                          <Button size="sm" variant={bulkLimitMode === 'unlimited' ? 'default' : 'outline'} onPress={() => setBulkLimitMode('unlimited')}>
                            Unlimited
                          </Button>
                          {bulkLimitMode === 'limited' && (
                            <TextInput
                              value={bulkLimitValue}
                              onChangeText={setBulkLimitValue}
                              keyboardType="numeric"
                              placeholder="2"
                              className="h-9 w-20 rounded-md border border-ui-border bg-core-surface-white px-2 text-center font-poppins-bold text-xs text-ui-text outline-none"
                            />
                          )}
                          <Button size="sm" onPress={() => void handleBulkFixLimits('fix_zero_only')} disabled={bulkUpdateItemLimits.isPending}>
                            {bulkUpdateItemLimits.isPending ? 'Updating…' : `Fix ${zeroCount} Zero-Limit Programs`}
                          </Button>
                          <Button size="sm" variant="outline" onPress={() => void handleBulkFixLimits('all_active')} disabled={bulkUpdateItemLimits.isPending}>
                            Apply to All Active
                          </Button>
                        </View>
                      </>
                    )}
                    {bulkFeedback && (
                      <Text className={`mt-2 font-poppins-bold text-xs ${bulkFeedback.tone === 'ok' ? 'text-emerald-800' : 'text-core-danger-red-700'}`}>
                        {bulkFeedback.text}
                      </Text>
                    )}
                  </View>
                );
              })()}
              {addedEntries.length === 0 ? (
                <Card className="mb-6">
                  <CardContent className="py-12 px-6 items-center">
                    <ListChecks size={34} color={ui.colors.textSubtle} />
                    <Text className="mt-3 font-poppins-bold text-base text-ui-text">
                      No competitions added yet
                    </Text>
                    <Text className="mt-1 text-center font-poppins text-sm text-ui-text-muted max-w-md">
                      Enable competitions from the {HANDBOOK_ITEMS.length}-event handbook or create a custom competition for this festival.
                    </Text>
                    <View className="mt-5 flex-row flex-wrap items-center justify-center gap-3">
                      <Button size="sm" onPress={() => setActiveTab('catalog')}>
                        Browse Handbook Catalog
                      </Button>
                      <Button
                        variant="outline"
                        size="sm"
                        disabled={isCollegeFest && (categoriesLoading || itemCategoryOptions.length === 0)}
                        onPress={() => setIsAddModalOpen(true)}
                      >
                        + Add Custom Competition
                      </Button>
                    </View>
                  </CardContent>
                </Card>
              ) : isDesktop ? (
                <Card className="mb-6">
                  <CardContent className="p-0">
                    {/* Table Header */}
                    <View className="flex-row items-center bg-ui-muted px-4 py-3 border-b border-ui-border">
                      <View className="w-28">
                        <Text className="font-poppins-bold text-[10px] uppercase tracking-wider text-ui-text-muted">Code</Text>
                      </View>
                      <View className="flex-[2.2]">
                        <Text className="font-poppins-bold text-[10px] uppercase tracking-wider text-ui-text-muted">Competition Name</Text>
                      </View>
                      <View className="w-28">
                        <Text className="font-poppins-bold text-[10px] uppercase tracking-wider text-ui-text-muted">Category</Text>
                      </View>
                      <View className="w-36">
                        <Text className="font-poppins-bold text-[10px] uppercase tracking-wider text-ui-text-muted">Format</Text>
                      </View>
                      <View className="w-24">
                        <Text className="font-poppins-bold text-[10px] uppercase tracking-wider text-ui-text-muted">Stage</Text>
                      </View>
                      <View className="w-24 items-end">
                        <Text className="font-poppins-bold text-[10px] uppercase tracking-wider text-ui-text-muted">Actions</Text>
                      </View>
                    </View>

                    {filteredAddedEntries.map(({ item, isDraftCustom, isUnsavedAddition }, idx) => (
                      <View
                        key={item.item_code}
                        testID={`added-competition-row-${item.item_code}`}
                        className={`flex-row items-center px-4 py-3 border-b border-ui-border ${
                          idx % 2 === 0 ? 'bg-core-surface-white' : 'bg-ui-muted/30'
                        }`}
                      >
                        <View className="w-28 pr-2">
                          <Text className="font-poppins-bold text-xs text-ui-primary-text">
                            {item.item_code}
                          </Text>
                        </View>
                        <View className="flex-[2.2] pr-3">
                          <Text className="font-poppins-bold text-sm text-ui-text">
                            {item.item_name_ml}
                          </Text>
                          {(isDraftCustom || isUnsavedAddition) && (
                            <Text className="font-poppins text-[11px] text-ui-primary-text mt-0.5">
                              {isDraftCustom ? 'New custom draft · Save to activate' : 'Pending save'}
                            </Text>
                          )}
                        </View>
                        <View className="w-28 pr-2">
                          <Text className="font-poppins-bold text-xs text-ui-text">
                            {(item.category_codes || []).join(', ') || 'GN'}
                          </Text>
                        </View>
                        <View className="w-36 pr-2">
                          <Text className="font-poppins text-xs text-ui-text-muted">
                            {item.participation_type === 'group'
                              ? `Group · ${getGroupMemberLabel(item)}`
                              : 'Individual'}
                          </Text>
                          <Text
                            className={`mt-0.5 text-[11px] ${
                              hasZeroTeamLimit(item)
                                ? 'font-poppins-bold text-core-danger-red-700'
                                : 'font-poppins text-ui-text-muted'
                            }`}
                          >
                            {formatItemLimitSummary(item)}
                          </Text>
                        </View>
                        <View className="w-24 pr-2">
                          <Text className="font-poppins text-xs text-ui-text-muted">
                            {formatStageLabel(item.item_type)}
                          </Text>
                        </View>
                        <View className="w-24 flex-row items-center justify-end gap-2">
                          {canEditItem(item) && (
                            <TouchableOpacity
                              className="h-8 w-8 items-center justify-center rounded-md border border-ui-border bg-core-surface-white"
                              onPress={() => beginEditItem(item)}
                              accessibilityRole="button"
                              accessibilityLabel={`Edit ${item.item_name_ml}`}
                            >
                              <Pencil size={14} color={ui.colors.textSubtle} />
                            </TouchableOpacity>
                          )}
                          <TouchableOpacity
                            className="h-8 w-8 items-center justify-center rounded-md border border-ui-border bg-core-surface-white"
                            onPress={() => toggleItem(item.item_code)}
                            accessibilityRole="button"
                            accessibilityLabel={`Remove ${item.item_name_ml}`}
                          >
                            <Trash2 size={14} color="#DC2626" />
                          </TouchableOpacity>
                        </View>
                      </View>
                    ))}

                    {filteredAddedEntries.length === 0 && (
                      <View className="py-10 items-center">
                        <Text className="font-poppins text-sm text-ui-text-muted">
                          No added competitions match your search or category filter.
                        </Text>
                      </View>
                    )}
                  </CardContent>
                </Card>
              ) : (
                <View className="mb-6">
                  {filteredAddedEntries.map(({ item, isDraftCustom, isUnsavedAddition }) => (
                    <Card
                      key={item.item_code}
                      testID={`added-competition-card-${item.item_code}`}
                      className="mb-2.5"
                    >
                      <CardContent className="p-4 flex-row items-center gap-3">
                        <View className="flex-1 min-w-0">
                          <Text className="text-xs font-poppins-bold text-ui-primary-text">
                            {item.item_code} · {(item.category_codes || []).join(', ') || 'GN'}
                          </Text>
                          <Text className="text-base font-poppins-bold text-ui-text mt-0.5">
                            {item.item_name_ml}
                          </Text>
                          <Text className="text-xs font-poppins text-ui-text-muted mt-1">
                            {item.participation_type === 'group'
                              ? `Group · ${getGroupMemberLabel(item)}`
                              : 'Individual'}
                            {` · ${formatStageLabel(item.item_type)}`}
                            {` · ${formatItemLimitSummary(item)}`}
                            {isDraftCustom
                              ? ' · New custom draft'
                              : isUnsavedAddition
                                ? ' · Pending save'
                                : ''}
                          </Text>
                        </View>
                        <View className="flex-row items-center gap-2">
                          {canEditItem(item) && (
                            <TouchableOpacity
                              className="h-10 w-10 items-center justify-center rounded-md border border-ui-border bg-core-surface-white"
                              onPress={() => beginEditItem(item)}
                              accessibilityRole="button"
                              accessibilityLabel={`Edit ${item.item_name_ml}`}
                            >
                              <Pencil size={15} color={ui.colors.textSubtle} />
                            </TouchableOpacity>
                          )}
                          <TouchableOpacity
                            className="h-10 w-10 items-center justify-center rounded-md border border-ui-border bg-core-surface-white"
                            onPress={() => toggleItem(item.item_code)}
                            accessibilityRole="button"
                            accessibilityLabel={`Remove ${item.item_name_ml}`}
                          >
                            <Trash2 size={15} color="#DC2626" />
                          </TouchableOpacity>
                        </View>
                      </CardContent>
                    </Card>
                  ))}

                  {filteredAddedEntries.length === 0 && (
                    <Card>
                      <CardContent className="py-10 items-center">
                        <Text className="font-poppins text-sm text-ui-text-muted">
                          No added competitions match your search or category filter.
                        </Text>
                      </CardContent>
                    </Card>
                  )}
                </View>
              )}
            </View>
          ) : (
            /* TAB 2: FULL HANDBOOK & CATALOG */
            <View testID="handbook-catalog-section">
              {isDesktop ? (
                <Card className="mb-6">
                  <CardContent className="p-0">
                    {/* Table Header */}
                    <View className="flex-row bg-ui-muted px-4 py-3 border-b border-ui-border">
                      <View className="w-10" />
                      <View className="flex-1">
                        <Text className="font-poppins-bold text-[10px] uppercase tracking-wider text-ui-text-muted">Code</Text>
                      </View>
                      <View className="flex-[2]">
                        <Text className="font-poppins-bold text-[10px] uppercase tracking-wider text-ui-text-muted">Name</Text>
                      </View>
                      <View className="w-24">
                        <Text className="font-poppins-bold text-[10px] uppercase tracking-wider text-ui-text-muted">Category</Text>
                      </View>
                      <View className="w-32">
                        <Text className="font-poppins-bold text-[10px] uppercase tracking-wider text-ui-text-muted">Type</Text>
                      </View>
                      <View className="w-10" />
                    </View>

                    {/* Table Rows */}
                    {allItems.map((item, idx) => {
                      const isSelected = selectedCodes.includes(item.item_code);
                      return (
                        <View
                          key={item.item_code}
                          className={`flex-row items-center px-4 py-3 border-b border-ui-border ${
                            isSelected ? 'bg-core-success-soft-green-50' : idx % 2 === 0 ? 'bg-core-surface-white' : 'bg-ui-muted/30'
                          }`}
                        >
                          <TouchableOpacity
                            className="flex-1 flex-row items-center"
                            onPress={() => toggleItem(item.item_code)}
                            accessibilityRole="checkbox"
                            accessibilityState={{ checked: isSelected }}
                          >
                            <View className="w-10">
                              {isSelected ? (
                                <CheckCircle size={18} color={coreColor('#0F766E', 'primaryText')} />
                              ) : (
                                <Circle size={18} color={coreColor('#CBD5E1', 'text')} />
                              )}
                            </View>
                            <View className="flex-1">
                              <Text className="font-poppins-bold text-xs text-ui-primary-text">{item.item_code}</Text>
                            </View>
                            <View className="flex-[2]">
                              <Text className="font-poppins text-sm text-ui-text">{item.item_name_ml}</Text>
                            </View>
                            <View className="w-24">
                              <Text className="font-poppins-bold text-xs text-ui-text">
                                {(item.category_codes || []).join(', ') || 'GN'}
                              </Text>
                            </View>
                            <View className="w-32">
                              <Text className="font-poppins text-xs text-ui-text-muted">
                                {item.participation_type === 'individual' ? 'Individual' : `Group · ${getGroupMemberLabel(item)}`}
                              </Text>
                            </View>
                          </TouchableOpacity>
                          <View className="w-10 items-end">
                            {canEditItem(item) && (
                              <TouchableOpacity
                                className="h-9 w-9 items-center justify-center rounded-md border border-ui-border bg-core-surface-white"
                                onPress={() => beginEditItem(item)}
                                accessibilityRole="button"
                                accessibilityLabel={`Edit ${item.item_name_ml}`}
                              >
                                <Pencil size={15} color={ui.colors.textSubtle} />
                              </TouchableOpacity>
                            )}
                          </View>
                        </View>
                      );
                    })}

                    {allItems.length === 0 && (
                      <View className="py-12 items-center">
                        <Text className="font-poppins text-ui-text-muted">No items found</Text>
                      </View>
                    )}
                  </CardContent>
                </Card>
              ) : (
                /* Mobile: Card View */
                <View>
                  {Object.entries(groupedItems).map(([category, items]) => (
                    <View key={category} className="mb-4">
                      <Text className="font-poppins-bold text-ui-primary-text text-xs uppercase tracking-wider mb-2 px-1">
                        {category} Category
                      </Text>

                      {items.map((item) => {
                        const isSelected = selectedCodes.includes(item.item_code);
                        return (
                          <Card key={item.item_code} className={`mb-2 ${isSelected ? 'border-ui-primary/30 bg-core-success-soft-green-50' : ''}`}>
                            <CardContent className="p-0 flex-row items-center">
                              <TouchableOpacity
                                className="flex-1 flex-row items-center p-4"
                                onPress={() => toggleItem(item.item_code)}
                                accessibilityRole="checkbox"
                                accessibilityState={{ checked: isSelected }}
                              >
                                <View className="flex-1">
                                  <Text className="text-xs font-poppins-bold text-ui-primary-text mb-1">{item.item_code}</Text>
                                  <Text className="text-base font-poppins-bold text-ui-text">{item.item_name_ml}</Text>
                                  <Text className="text-xs text-ui-text-muted mt-1">
                                    {item.participation_type === 'individual' ? 'Individual match' : `Group match · ${getGroupMemberLabel(item)}`}
                                  </Text>
                                </View>
                                {isSelected ? (
                                  <CheckCircle size={22} color={coreColor('#0F766E', 'primaryText')} />
                                ) : (
                                  <Circle size={22} color={coreColor('#CBD5E1', 'text')} />
                                )}
                              </TouchableOpacity>
                              {canEditItem(item) && (
                                <TouchableOpacity
                                  className="h-11 w-11 mr-2 items-center justify-center rounded-md border border-ui-border bg-core-surface-white"
                                  onPress={() => beginEditItem(item)}
                                  accessibilityRole="button"
                                  accessibilityLabel={`Edit ${item.item_name_ml}`}
                                >
                                  <Pencil size={15} color={ui.colors.textSubtle} />
                                </TouchableOpacity>
                              )}
                            </CardContent>
                          </Card>
                        );
                      })}
                    </View>
                  ))}
                </View>
              )}
            </View>
          )}
        </View>
      </ScrollView>

      {/* Fixed Save Bar */}
      <View className="absolute bottom-0 left-0 right-0 bg-ssf-bg border-t border-ui-border px-4 py-3.5">
        <View
          style={{ maxWidth: 1240, width: '100%', alignSelf: 'center' }}
          className="flex-row items-center justify-between gap-3"
        >
          <View className="flex-1 min-w-0">
            <Text
              className="font-poppins-bold text-xs text-ui-text"
              style={Platform.OS === 'web' ? ({ fontVariantNumeric: 'tabular-nums' } as any) : undefined}
            >
              {addedSummary.totalAdded} competitions active
            </Text>
            <Text className="font-poppins text-[11px] text-ui-text-muted">
              {hasUnsavedChanges
                ? `${addedSummary.unsavedAdditions > 0 ? `+${addedSummary.unsavedAdditions} to add` : ''}${
                    addedSummary.unsavedAdditions > 0 && addedSummary.unsavedRemovals > 0 ? ' · ' : ''
                  }${addedSummary.unsavedRemovals > 0 ? `${addedSummary.unsavedRemovals} to remove` : ''}`
                : 'All competitions synced with this festival'}
            </Text>
          </View>
          <Button onPress={handleSave} disabled={applyItemChanges.isPending || !draftFestivalId}>
            {applyItemChanges.isPending ? 'Saving...' : `Save Changes (${selectedCodes.length})`}
          </Button>
        </View>
      </View>

      {/* Add Custom Item Modal */}
      <Modal visible={isAddModalOpen} transparent animationType={itemModalLayout.useBottomSheet ? 'slide' : 'fade'} onRequestClose={() => setIsAddModalOpen(false)}>
        <View
          style={{
            flex: 1,
            backgroundColor: 'rgba(15, 23, 42, 0.52)',
            justifyContent: itemModalLayout.useBottomSheet ? 'flex-end' : 'center',
            alignItems: 'center',
            padding: itemModalLayout.outerPadding,
          }}
        >
          <View
            testID="add-custom-item-dialog"
            style={{
              width: itemModalLayout.width,
              maxHeight: itemModalLayout.maxHeight,
              backgroundColor: ui.colors.surface,
              borderTopLeftRadius: itemModalLayout.borderRadius,
              borderTopRightRadius: itemModalLayout.borderRadius,
              borderBottomLeftRadius: itemModalLayout.useBottomSheet ? 0 : itemModalLayout.borderRadius,
              borderBottomRightRadius: itemModalLayout.useBottomSheet ? 0 : itemModalLayout.borderRadius,
              borderWidth: 1,
              borderColor: ui.colors.border,
              paddingHorizontal: itemModalLayout.bodyPaddingX,
              paddingVertical: itemModalLayout.bodyPaddingY,
              overflow: 'hidden',
            }}
          >
            <ScrollView keyboardShouldPersistTaps="handled" contentContainerStyle={{ paddingBottom: 8 }}>
            <Text className="text-xl font-poppins-bold text-ui-text mb-4">Add Custom Item</Text>

            <View className="mb-4">
              <Label>Item Name (Malayalam/English)</Label>
              <Input
                value={customForm.name}
                onChangeText={t => setCustomForm({...customForm, name: t})}
                placeholder="Enter item name"
              />
            </View>

            <View className="mb-4">
              <Label>{isCollegeFest ? 'Category' : 'Category (e.g. GN, GEN_A, LP, UP)'}</Label>
              {isCollegeFest ? (
                <View>
                  <TouchableOpacity
                    className="h-10 justify-center rounded-md border border-ui-border bg-core-surface-white px-3"
                    onPress={() => setCategoryMenuOpen(current => !current)}
                    accessibilityRole="button"
                    accessibilityLabel="Select item category"
                  >
                    <Text className="font-poppins text-sm text-ui-text">
                      {customForm.cat || 'Select categories'}
                    </Text>
                  </TouchableOpacity>
                  {categoryMenuOpen && (
                    <View className="mt-1 rounded-md border border-ui-border bg-core-surface-white">
                      {itemCategoryOptions.map(category => (
                        <TouchableOpacity
                          key={category.id}
                          className="border-b border-ui-border px-3 py-2.5 last:border-b-0"
                          onPress={() => {
                            setCustomForm(current => {
                              const selected = current.cat.split(',').filter(Boolean);
                              return { ...current, cat: (selected.includes(category.code) ? selected.filter(code => code !== category.code) : [...selected, category.code]).join(',') };
                            });
                          }}
                        >
                          <Text className="font-poppins text-sm text-ui-text">
                            {customForm.cat.split(',').includes(category.code) ? '✓ ' : ''}
                            {category.name} ({category.code.toUpperCase()}){isFestivalGeneralCategory(category) ? ' · General' : ''}
                          </Text>
                        </TouchableOpacity>
                      ))}
                    </View>
                  )}
                </View>
              ) : (
                <View>
                  <Input
                    value={customForm.cat}
                    onChangeText={t => setCustomForm({...customForm, cat: t})}
                    placeholder="Category codes, separated by commas"
                  />
                  {itemCategoryOptions.length > 0 && (
                    <View className="mt-2 flex-row flex-wrap gap-1.5">
                      {itemCategoryOptions.map(category => {
                        const upperCode = category.code.trim().toUpperCase();
                        const selectedList = customForm.cat.split(',').map(v => v.trim().toUpperCase()).filter(Boolean);
                        const isPicked = selectedList.includes(upperCode);
                        return (
                          <TouchableOpacity
                            key={category.id}
                            onPress={() => {
                              setCustomForm(current => {
                                const tokens = current.cat.split(',').map(v => v.trim()).filter(Boolean);
                                const exists = tokens.some(t => t.toUpperCase() === upperCode);
                                const next = exists
                                  ? tokens.filter(t => t.toUpperCase() !== upperCode)
                                  : [...tokens, upperCode];
                                return { ...current, cat: next.join(',') };
                              });
                            }}
                            className={`rounded-md border px-2 py-1 ${
                              isPicked
                                ? 'border-core-success-emerald-600 bg-core-success-soft-emerald-100'
                                : 'border-ui-border bg-ui-muted/40'
                            }`}
                          >
                            <Text className="font-poppins text-[11px] text-ui-text">
                              {isPicked ? '✓ ' : ''}{category.name} ({upperCode}){isFestivalGeneralCategory(category) ? ' · General' : ''}
                            </Text>
                          </TouchableOpacity>
                        );
                      })}
                    </View>
                  )}
                </View>
              )}
            </View>

            <View className="mb-6">
              <Label>Participation Type</Label>
              <View className="flex-row gap-2 mt-2">
                <Button
                  variant={customForm.type === 'individual' ? 'default' : 'outline'}
                  size="sm"
                  onPress={() => setCustomForm({...customForm, type: 'individual'})}
                >
                  Individual
                </Button>
                <Button
                  variant={customForm.type === 'group' ? 'default' : 'outline'}
                  size="sm"
                  onPress={() => setCustomForm({...customForm, type: 'group'})}
                >
                  Group
                </Button>
              </View>
            </View>

            {customForm.type === 'group' && (
              <View className="mb-6">
                <Label>Members per group (Min &amp; Max) *</Label>
                <View className="mt-2 flex-row gap-3">
                  <View className="flex-1">
                    <Text className="mb-1 font-poppins text-xs text-ui-text-muted">Min members</Text>
                    <Input
                      keyboardType="numeric"
                      value={customForm.groupMin}
                      onChangeText={groupMin => setCustomForm(current => ({ ...current, groupMin }))}
                      placeholder="e.g. 2"
                    />
                  </View>
                  <View className="flex-1">
                    <Text className="mb-1 font-poppins text-xs text-ui-text-muted">Max members</Text>
                    <Input
                      keyboardType="numeric"
                      value={customForm.groupMax}
                      onChangeText={groupMax => setCustomForm(current => ({ ...current, groupMax }))}
                      placeholder="e.g. 6"
                    />
                  </View>
                </View>
              </View>
            )}

            <View className="mb-5">
              <Label>Stage</Label>
              <View className="mt-2 flex-row gap-2">
                <Button variant={customForm.itemType === 'stage' ? 'default' : 'outline'} size="sm" onPress={() => setCustomForm(current => ({ ...current, itemType: 'stage' }))}>On Stage</Button>
                <Button variant={customForm.itemType === 'offstage' ? 'default' : 'outline'} size="sm" onPress={() => setCustomForm(current => ({ ...current, itemType: 'offstage' }))}>Off Stage</Button>
              </View>
            </View>
            <View className="mb-5">
              <Label>Max participants / entries per team</Label>
              <View className="mt-2 flex-row gap-2">
                <Button variant={customForm.participantLimitMode === 'unlimited' ? 'default' : 'outline'} size="sm" onPress={() => setCustomForm(current => ({ ...current, participantLimitMode: 'unlimited', maxParticipantsPerTeam: '' }))}>No Limit</Button>
                <Button variant={customForm.participantLimitMode === 'limited' ? 'default' : 'outline'} size="sm" onPress={() => setCustomForm(current => ({ ...current, participantLimitMode: 'limited', maxParticipantsPerTeam: current.maxParticipantsPerTeam || '2' }))}>Set Limit</Button>
              </View>
              {customForm.participantLimitMode === 'limited' && <Input className="mt-2" keyboardType="numeric" value={customForm.maxParticipantsPerTeam} onChangeText={maxParticipantsPerTeam => setCustomForm(current => ({ ...current, maxParticipantsPerTeam }))} placeholder="Maximum students/entries from one team" />}
            </View>

            <View className="gap-3">
              <Button onPress={handleAddCustom}>Add to List</Button>
              <Button variant="outline" onPress={() => setIsAddModalOpen(false)}>Cancel</Button>
            </View>
            </ScrollView>
          </View>
        </View>
      </Modal>

      <Modal
        visible={!!editingItem}
        transparent
        animationType={itemModalLayout.useBottomSheet ? 'slide' : 'fade'}
        onRequestClose={() => setEditingItem(null)}
      >
        <View
          style={{
            flex: 1,
            backgroundColor: 'rgba(15, 23, 42, 0.52)',
            justifyContent: itemModalLayout.useBottomSheet ? 'flex-end' : 'center',
            alignItems: 'center',
            padding: itemModalLayout.outerPadding,
          }}
        >
          <View
            testID="edit-competition-dialog"
            style={{
              width: itemModalLayout.width,
              maxHeight: itemModalLayout.maxHeight,
              backgroundColor: ui.colors.surface,
              borderTopLeftRadius: itemModalLayout.borderRadius,
              borderTopRightRadius: itemModalLayout.borderRadius,
              borderBottomLeftRadius: itemModalLayout.useBottomSheet ? 0 : itemModalLayout.borderRadius,
              borderBottomRightRadius: itemModalLayout.useBottomSheet ? 0 : itemModalLayout.borderRadius,
              borderWidth: 1,
              borderColor: ui.colors.border,
              paddingHorizontal: itemModalLayout.bodyPaddingX,
              paddingVertical: itemModalLayout.bodyPaddingY,
              overflow: 'hidden',
            }}
          >
            <ScrollView keyboardShouldPersistTaps="handled" contentContainerStyle={{ paddingBottom: 16 }}>
              <Text className="text-xl font-poppins-bold text-ui-text mb-1">Edit Competition</Text>
              <Text className="text-xs font-poppins text-ui-text-muted mb-5">{editingItem?.item_code}</Text>

              <View className="mb-4">
                <Label className="mb-1.5">Competition Name</Label>
                <Input
                  value={editForm.name}
                  onChangeText={name => setEditForm(current => ({ ...current, name }))}
                  placeholder="Enter competition name"
                />
              </View>

              <View className="mb-4">
                <Label className="mb-1.5">Category</Label>
                {isCollegeFest ? (
                  <View className="mt-2 rounded-md border border-ui-border bg-core-surface-white">
                    {[
                      ...itemCategoryOptions,
                      ...(Array.isArray(editingItem?.category_codes) ? editingItem.category_codes : [])
                        .filter((code: string) => !itemCategoryOptions.some(category => category.code === code))
                        .map((code: string) => ({ id: `existing-${code}`, code, name: code })),
                    ].map(category => {
                      const selected = editForm.categoryCodes.includes(category.code);
                      return (
                        <TouchableOpacity
                          key={category.id}
                          className="min-h-11 flex-row items-center border-b border-ui-border px-3 py-2 last:border-b-0"
                          onPress={() => setEditForm(current => ({
                            ...current,
                            categoryCodes: current.categoryCodes.includes(category.code)
                              ? current.categoryCodes.filter(code => code !== category.code)
                              : [...current.categoryCodes, category.code],
                          }))}
                          accessibilityRole="checkbox"
                          accessibilityState={{ checked: selected }}
                        >
                          <Text className="font-poppins text-sm text-ui-text">
                            {selected ? '✓ ' : ''}{category.name} ({category.code})
                          </Text>
                        </TouchableOpacity>
                      );
                    })}
                  </View>
                ) : (
                  <View>
                    <Input
                      value={editForm.categoryText}
                      onChangeText={categoryText => setEditForm(current => ({ ...current, categoryText }))}
                      placeholder="Category codes, separated by commas"
                    />
                    {itemCategoryOptions.length > 0 && (
                      <View className="mt-2 flex-row flex-wrap gap-1.5">
                        {itemCategoryOptions.map(category => {
                          const upperCode = category.code.trim().toUpperCase();
                          const tokens = editForm.categoryText.split(',').map(v => v.trim()).filter(Boolean);
                          const isPicked = tokens.some(t => t.toUpperCase() === upperCode);
                          return (
                            <TouchableOpacity
                              key={category.id}
                              onPress={() => {
                                setEditForm(current => {
                                  const existing = current.categoryText.split(',').map(v => v.trim()).filter(Boolean);
                                  const has = existing.some(t => t.toUpperCase() === upperCode);
                                  const next = has
                                    ? existing.filter(t => t.toUpperCase() !== upperCode)
                                    : [...existing, upperCode];
                                  return { ...current, categoryText: next.join(', ') };
                                });
                              }}
                              className={`rounded-md border px-2 py-1 ${
                                isPicked
                                  ? 'border-core-success-emerald-600 bg-core-success-soft-emerald-100'
                                  : 'border-ui-border bg-ui-muted/40'
                              }`}
                            >
                              <Text className="font-poppins text-[11px] text-ui-text">
                                {isPicked ? '✓ ' : ''}{category.name} ({upperCode}){isFestivalGeneralCategory(category) ? ' · General' : ''}
                              </Text>
                            </TouchableOpacity>
                          );
                        })}
                      </View>
                    )}
                  </View>
                )}
              </View>

              <View className="mb-5">
                <Label>Participation type</Label>
                <View className="mt-2 flex-row flex-wrap gap-2">
                  <Button variant={editForm.participationType === 'individual' ? 'default' : 'outline'} size="sm" onPress={() => setEditForm(current => ({ ...current, participationType: 'individual' }))}>Individual</Button>
                  <Button variant={editForm.participationType === 'group' ? 'default' : 'outline'} size="sm" onPress={() => setEditForm(current => ({ ...current, participationType: 'group' }))}>Group</Button>
                </View>
                {editingItem && editForm.participationType !== editingItem.participation_type && !isDraftCustomItem(editingItem) && (
                  <Text className="mt-1 font-poppins text-xs text-ui-text-muted">Type can change only before this item has registrations, schedules, or other linked records.</Text>
                )}
              </View>
              {editForm.participationType === 'group' && (
                <View className="mb-5">
                  <Label>Members per group (Min &amp; Max)</Label>
                  <View className="mt-2 flex-row gap-3">
                    <View className="flex-1">
                      <Text className="mb-1 font-poppins text-xs text-ui-text-muted">Min members</Text>
                      <Input
                        keyboardType="numeric"
                        value={editForm.groupMin}
                        onChangeText={groupMin => setEditForm(current => ({ ...current, groupMin }))}
                        placeholder="Min (e.g. 2)"
                        accessibilityLabel="Edit minimum group members"
                      />
                    </View>
                    <View className="flex-1">
                      <Text className="mb-1 font-poppins text-xs text-ui-text-muted">Max members</Text>
                      <Input
                        keyboardType="numeric"
                        value={editForm.groupMax}
                        onChangeText={groupMax => setEditForm(current => ({ ...current, groupMax }))}
                        placeholder="Max (e.g. 6)"
                        accessibilityLabel="Edit maximum group members"
                      />
                    </View>
                  </View>
                  {!!editingItem && (
                    <Text className="mt-1 font-poppins text-xs text-ui-text-muted">
                      Current setting: {getGroupMemberLabel(editingItem)}.
                    </Text>
                  )}
                </View>
              )}

              <View className="mb-5">
                <Label>Stage</Label>
                <View className="mt-2 flex-row gap-2">
                  <Button variant={editForm.itemType === 'stage' ? 'default' : 'outline'} size="sm" onPress={() => setEditForm(current => ({ ...current, itemType: 'stage' }))}>On Stage</Button>
                  <Button variant={editForm.itemType === 'offstage' ? 'default' : 'outline'} size="sm" onPress={() => setEditForm(current => ({ ...current, itemType: 'offstage' }))}>Off Stage</Button>
                </View>
                {editForm.itemType && <TouchableOpacity className="mt-2 min-h-9 self-start justify-center" onPress={() => setEditForm(current => ({ ...current, itemType: null }))}><Text className="font-poppins text-xs text-ui-text-muted">Clear stage setting</Text></TouchableOpacity>}
              </View>
              <View className="mb-5">
                <Label>Max participants / entries per team</Label>
                {editingItem && hasZeroTeamLimit(editingItem) && (
                  <Text className="mt-1 font-poppins-bold text-xs text-core-danger-red-700">
                    Currently set to 0 in D1 (blocks adding participants). Save a positive number or choose No Limit.
                  </Text>
                )}
                <View className="mt-2 flex-row gap-2">
                  <Button variant={editForm.participantLimitMode === 'unlimited' ? 'default' : 'outline'} size="sm" onPress={() => setEditForm(current => ({ ...current, participantLimitMode: 'unlimited', maxParticipantsPerTeam: '' }))}>No Limit</Button>
                  <Button variant={editForm.participantLimitMode === 'limited' ? 'default' : 'outline'} size="sm" onPress={() => setEditForm(current => ({ ...current, participantLimitMode: 'limited', maxParticipantsPerTeam: current.maxParticipantsPerTeam || '2' }))}>Set Limit</Button>
                </View>
                {editForm.participantLimitMode === 'limited' && (
                  <Input
                    className="mt-2"
                    keyboardType="numeric"
                    value={editForm.maxParticipantsPerTeam}
                    onChangeText={maxParticipantsPerTeam => setEditForm(current => ({ ...current, maxParticipantsPerTeam }))}
                    placeholder="Maximum students/entries from one team (e.g. 2)"
                    accessibilityLabel="Edit max participants per team"
                  />
                )}
              </View>

              <View className="gap-3">
                <Button onPress={handleSaveItemEdit} disabled={updateCompetitionItem.isPending}>
                  {updateCompetitionItem.isPending ? 'Saving...' : 'Save Changes'}
                </Button>
                <Button variant="outline" onPress={() => setEditingItem(null)}>Cancel</Button>
              </View>
            </ScrollView>
          </View>
        </View>
      </Modal>
    </View>
  );
}
