import { coreColor } from '@/constants/coreTheme';
import { ui } from '@/constants/designSystem';
import React, { useEffect, useMemo, useState } from 'react';
import {
  ActivityIndicator,
  Platform,
  Pressable,
  ScrollView,
  Switch,
  Text,
  TextInput,
  TouchableOpacity,
  View,
  useWindowDimensions,
} from 'react-native';
import { useRouter } from 'expo-router';
import {
  AlertCircle,
  Archive,
  ArrowLeft,
  BookOpen,
  CheckCircle2,
  Layers,
  Pencil,
  Plus,
  RotateCcw,
  Sparkles,
  Tag,
  Trash2,
  X,
} from 'lucide-react-native';
import { SsfButton } from '../../../components/ui/SsfButton';
import { SsfCard } from '../../../components/ui/SsfCard';
import { useFestival } from '../../../core/hooks/useFestival';
import { useFestivalCategories } from '../../../core/hooks/useFestivalCategories';
import {
  CATEGORY_PRESET_PACKS,
  isGeneralCategoryCode,
  isGeneralCategoryEnabled,
  validateCategoryDraft,
  type CategoryPresetPack,
} from '../../../core/utils/generalCategory';
import { generateCategoryCode } from '../../../services/festivalCategoryService';
import type { FestivalCategory } from '../../../types/festivalCategory';

type FeedbackBanner = {
  tone: 'success' | 'error' | 'info';
  title: string;
  message: string;
};

export default function FestivalCategoriesScreen() {
  const router = useRouter();
  const { width } = useWindowDimensions();
  const isWide = Platform.OS === 'web' && width >= 960;

  const { useActiveFestival, useUpdateFestival } = useFestival();
  const { data: festival, isLoading: festivalLoading } = useActiveFestival();
  const {
    data = [],
    isLoading,
    error,
    create,
    update,
    setActive,
    remove,
  } = useFestivalCategories(festival?.id);
  const updateFestival = useUpdateFestival();

  const [editing, setEditing] = useState<FestivalCategory | null>(null);
  const [name, setName] = useState('');
  const [code, setCode] = useState('');
  const [sortOrder, setSortOrder] = useState('1');
  const [codeTouched, setCodeTouched] = useState(false);
  const [desiredActive, setDesiredActive] = useState(true);
  const [generalCategoryEnabled, setGeneralCategoryEnabled] = useState(false);
  const [generalBusy, setGeneralBusy] = useState(false);
  const [confirmDisableGeneral, setConfirmDisableGeneral] = useState(false);
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);
  const [applyingPackId, setApplyingPackId] = useState<string | null>(null);
  const [filterMode, setFilterMode] = useState<'all' | 'active' | 'archived'>('all');
  const [banner, setBanner] = useState<FeedbackBanner | null>(null);

  const generalCategory = useMemo(
    () => data.find((category) => isGeneralCategoryCode(category.code)),
    [data],
  );
  const customCategories = useMemo(
    () =>
      data
        .filter((category) => !isGeneralCategoryCode(category.code))
        .slice()
        .sort((a, b) => a.sort_order - b.sort_order || a.name.localeCompare(b.name)),
    [data],
  );

  const nextSortOrder = useMemo(() => {
    const maxOrder = customCategories.reduce(
      (max, item) => (item.sort_order > max ? item.sort_order : max),
      0,
    );
    return String(maxOrder + 1);
  }, [customCategories]);

  useEffect(() => {
    if (festival) {
      setGeneralCategoryEnabled(isGeneralCategoryEnabled(festival));
    }
  }, [festival]);

  useEffect(() => {
    if (!editing && !codeTouched) {
      setCode(generateCategoryCode(name));
    }
  }, [name, editing, codeTouched]);

  useEffect(() => {
    if (!editing && name === '' && code === '') {
      setSortOrder(nextSortOrder);
    }
  }, [editing, name, code, nextSortOrder]);

  const activeCustomCount = customCategories.filter((c) => c.is_active).length;
  const totalActiveCount = activeCustomCount + (generalCategoryEnabled ? 1 : 0);

  const filteredCustomCategories = useMemo(() => {
    if (filterMode === 'active') return customCategories.filter((c) => c.is_active);
    if (filterMode === 'archived') return customCategories.filter((c) => !c.is_active);
    return customCategories;
  }, [customCategories, filterMode]);

  const draftValidation = useMemo(
    () =>
      validateCategoryDraft({
        name,
        code,
        sortOrder,
        existing: data,
        editingId: editing?.id ?? null,
      }),
    [name, code, sortOrder, data, editing?.id],
  );

  const showBanner = (tone: FeedbackBanner['tone'], title: string, message: string) => {
    setBanner({ tone, title, message });
  };

  const resetForm = () => {
    setEditing(null);
    setName('');
    setCode('');
    setSortOrder(nextSortOrder);
    setCodeTouched(false);
    setDesiredActive(true);
  };

  const beginEdit = (category: FestivalCategory) => {
    setEditing(category);
    setName(category.name);
    setCode(category.code);
    setSortOrder(String(category.sort_order));
    setCodeTouched(true);
    setDesiredActive(Boolean(category.is_active));
    setConfirmDeleteId(null);
    setBanner(null);
  };

  const enableGeneralCategoryNow = async () => {
    if (!festival || generalBusy) return;
    setGeneralBusy(true);
    setConfirmDisableGeneral(false);
    try {
      const targetName = generalCategory?.name?.trim() || 'General';
      const saved = generalCategory
        ? await update.mutateAsync({
            id: generalCategory.id,
            input: { name: targetName, code: 'gn', sort_order: 0 },
          })
        : await create.mutateAsync({
            tenantId: festival.tenant_id,
            input: { name: 'General', code: 'gn', sort_order: 0 },
          });
      if (!saved.is_active) {
        await setActive.mutateAsync({ id: saved.id, isActive: true });
      }
      await updateFestival.mutateAsync({
        id: festival.id,
        general_category_enabled: true,
      });
      setGeneralCategoryEnabled(true);
      showBanner(
        'success',
        'General Category Enabled',
        'General (GN) is now active and available for items, points, and cross-category registrations.',
      );
    } catch (enableError) {
      showBanner(
        'error',
        'Could not enable General Category',
        enableError instanceof Error ? enableError.message : 'Please try again.',
      );
    } finally {
      setGeneralBusy(false);
    }
  };

  const disableGeneralCategoryNow = async () => {
    if (!festival || generalBusy) return;
    setGeneralBusy(true);
    try {
      await updateFestival.mutateAsync({
        id: festival.id,
        general_category_enabled: false,
      });
      if (generalCategory && generalCategory.is_active) {
        await setActive.mutateAsync({ id: generalCategory.id, isActive: false });
      }
      setGeneralCategoryEnabled(false);
      setConfirmDisableGeneral(false);
      showBanner(
        'info',
        'General Category Turned Off',
        'General (GN) is hidden for new items. Existing registrations, schedules, marks, and results remain untouched.',
      );
    } catch (disableError) {
      showBanner(
        'error',
        'Could not disable General Category',
        disableError instanceof Error ? disableError.message : 'Please try again.',
      );
    } finally {
      setGeneralBusy(false);
    }
  };

  const handleGeneralToggle = (nextValue: boolean) => {
    setBanner(null);
    if (nextValue) {
      void enableGeneralCategoryNow();
    } else {
      setConfirmDisableGeneral(true);
    }
  };

  const handleSaveCategory = async () => {
    if (!festival) return;
    if (!draftValidation.valid) {
      showBanner('error', 'Check category details', draftValidation.error || 'Please check the fields.');
      return;
    }

    try {
      const input = {
        name: name.trim(),
        code: draftValidation.normalizedCode,
        sort_order: draftValidation.parsedSortOrder,
      };
      const saved = editing
        ? await update.mutateAsync({ id: editing.id, input })
        : await create.mutateAsync({ tenantId: festival.tenant_id, input });

      if (Boolean(saved.is_active) !== desiredActive) {
        await setActive.mutateAsync({ id: saved.id, isActive: desiredActive });
      }

      if (isGeneralCategoryCode(saved.code)) {
        await updateFestival.mutateAsync({
          id: festival.id,
          general_category_enabled: desiredActive,
        });
        setGeneralCategoryEnabled(desiredActive);
      }

      showBanner(
        'success',
        editing ? 'Category Updated' : 'Category Added',
        `"${saved.name}" (${saved.code.toUpperCase()}) is ready to use.`,
      );
      resetForm();
    } catch (saveError) {
      showBanner(
        'error',
        'Unable to save category',
        saveError instanceof Error ? saveError.message : 'Please try again.',
      );
    }
  };

  const handleApplyPresetPack = async (pack: CategoryPresetPack) => {
    if (!festival || applyingPackId) return;
    setApplyingPackId(pack.id);
    setBanner(null);
    const existingCodes = new Set(data.map((item) => item.code.trim().toLowerCase()));
    const existingNames = new Set(data.map((item) => item.name.trim().toLowerCase()));

    let addedCount = 0;
    let skippedCount = 0;
    let firstError: string | null = null;

    for (const item of pack.items) {
      if (existingCodes.has(item.code.toLowerCase()) || existingNames.has(item.name.toLowerCase())) {
        skippedCount += 1;
        continue;
      }
      try {
        await create.mutateAsync({
          tenantId: festival.tenant_id,
          input: item,
        });
        existingCodes.add(item.code.toLowerCase());
        existingNames.add(item.name.toLowerCase());
        addedCount += 1;
      } catch (packError) {
        if (!firstError) {
          firstError = packError instanceof Error ? packError.message : 'Some categories could not be added.';
        }
      }
    }

    setApplyingPackId(null);

    if (addedCount > 0) {
      showBanner(
        'success',
        `${pack.title} Applied`,
        `Added ${addedCount} ${addedCount === 1 ? 'category' : 'categories'}${skippedCount > 0 ? ` (${skippedCount} already existed and were kept).` : '.'}`,
      );
    } else if (firstError) {
      showBanner('error', 'Preset pack failed', firstError);
    } else {
      showBanner(
        'info',
        'Already Set Up',
        `All categories from "${pack.title}" already exist in this festival.`,
      );
    }
  };

  const handleToggleCategoryActive = async (category: FestivalCategory) => {
    setBanner(null);
    if (isGeneralCategoryCode(category.code)) {
      handleGeneralToggle(!generalCategoryEnabled);
      return;
    }
    try {
      const nextActive = !category.is_active;
      await setActive.mutateAsync({ id: category.id, isActive: nextActive });
      showBanner(
        'info',
        nextActive ? 'Category Restored' : 'Category Archived',
        nextActive
          ? `"${category.name}" is active again for new entries.`
          : `"${category.name}" was archived. Existing registrations remain safe.`,
      );
    } catch (toggleError) {
      showBanner(
        'error',
        'Unable to update status',
        toggleError instanceof Error ? toggleError.message : 'Please try again.',
      );
    }
  };

  const handleConfirmDelete = async (category: FestivalCategory) => {
    setBanner(null);
    try {
      await remove.mutateAsync(category.id);
      if (isGeneralCategoryCode(category.code) && festival) {
        await updateFestival.mutateAsync({
          id: festival.id,
          general_category_enabled: false,
        });
        setGeneralCategoryEnabled(false);
        setConfirmDisableGeneral(false);
      }
      if (editing?.id === category.id) {
        resetForm();
      }
      setConfirmDeleteId(null);
      showBanner(
        'success',
        'Category Deleted',
        `"${category.name}" was removed permanently.`,
      );
    } catch (deleteError) {
      setConfirmDeleteId(null);
      showBanner(
        'error',
        'Cannot Delete Category',
        deleteError instanceof Error
          ? deleteError.message
          : 'This category is currently in use. Archive it instead to preserve history.',
      );
    }
  };

  if (festivalLoading) {
    return (
      <View className="flex-1 items-center justify-center bg-ssf-bg">
        <ActivityIndicator />
      </View>
    );
  }

  if (!festival) {
    return (
      <View className="flex-1 items-center justify-center bg-ssf-bg p-6">
        <Text className="font-poppins-bold text-base text-ssf-text">No active festival found.</Text>
        <Text className="mt-1 font-poppins text-sm text-ssf-text-muted">
          Create or activate a festival from Festival Calendar first.
        </Text>
      </View>
    );
  }

  const isMutating = create.isPending || update.isPending || setActive.isPending || updateFestival.isPending || generalBusy;

  return (
    <ScrollView
      className="flex-1 bg-ssf-bg"
      contentContainerStyle={{
        padding: isWide ? 28 : 18,
        paddingBottom: 96,
        maxWidth: 1120,
        width: '100%',
        alignSelf: 'center',
      }}
    >
      {/* Top Bar */}
      <View className="mb-5 flex-row flex-wrap items-center justify-between gap-3">
        <TouchableOpacity
          onPress={() => router.back()}
          accessibilityRole="button"
          className="flex-row items-center rounded-lg px-2 py-1.5"
        >
          <ArrowLeft size={18} color={ui.colors.primary} />
          <Text className="ml-2 font-poppins-bold text-sm text-ssf-text">Back</Text>
        </TouchableOpacity>

        <View className="flex-row flex-wrap items-center gap-2">
          <TouchableOpacity
            onPress={() => router.push('/(admin)/settings/items' as any)}
            className="flex-row items-center rounded-xl border border-ssf-border bg-core-surface-white px-3 py-2"
          >
            <Layers size={15} color={ui.colors.primary} />
            <Text className="ml-1.5 font-poppins-bold text-xs text-ssf-text">Item Activation</Text>
          </TouchableOpacity>
          <TouchableOpacity
            onPress={() => router.push('/(admin)/how-to?section=categories' as any)}
            className="flex-row items-center rounded-xl border border-ssf-border bg-core-surface-white px-3 py-2"
          >
            <BookOpen size={15} color={ui.colors.primary} />
            <Text className="ml-1.5 font-poppins-bold text-xs text-ssf-text">How To Guide</Text>
          </TouchableOpacity>
        </View>
      </View>

      {/* Page Header */}
      <View className="mb-5">
        <Text className="font-poppins-bold text-2xl text-ssf-text">Festival Categories</Text>
        <Text className="mt-1 font-poppins text-sm text-ssf-text-muted">
          Set up age groups or divisions (LP, UP, HS, HSS, Junior, Senior) and control the General Category (GN) for{' '}
          <Text className="font-poppins-bold text-ssf-text">{festival.name}</Text>.
        </Text>
      </View>

      {/* Live Feedback Banner */}
      {banner && (
        <View
          className={`mb-5 flex-row items-start justify-between rounded-2xl border p-4 ${
            banner.tone === 'success'
              ? 'border-core-success-soft-emerald-200 bg-core-success-soft-emerald-50'
              : banner.tone === 'error'
                ? 'border-core-danger-red-200 bg-core-danger-red-50'
                : 'border-ssf-border bg-core-surface-white'
          }`}
        >
          <View className="flex-1 flex-row items-start pr-3">
            {banner.tone === 'success' ? (
              <CheckCircle2 size={18} color={coreColor('#047857', 'success')} style={{ marginTop: 2 }} />
            ) : (
              <AlertCircle
                size={18}
                color={banner.tone === 'error' ? ui.colors.destructive : ui.colors.primary}
                style={{ marginTop: 2 }}
              />
            )}
            <View className="ml-2.5 flex-1">
              <Text className="font-poppins-bold text-sm text-ssf-text">{banner.title}</Text>
              <Text className="mt-0.5 font-poppins text-xs text-ssf-text-muted">{banner.message}</Text>
            </View>
          </View>
          <TouchableOpacity onPress={() => setBanner(null)} accessibilityLabel="Dismiss message" className="p-1">
            <X size={16} color={ui.colors.textMuted} />
          </TouchableOpacity>
        </View>
      )}

      {/* Summary KPI Strip */}
      <View className={`mb-5 ${isWide ? 'flex-row gap-4' : 'gap-3'}`}>
        <SsfCard className="flex-1 p-4">
          <Text className="font-poppins text-xs text-ssf-text-muted">Active Categories</Text>
          <Text className="mt-1 font-poppins-bold text-2xl text-ssf-text">{totalActiveCount}</Text>
          <Text className="mt-0.5 font-poppins text-xs text-ssf-text-muted">
            {activeCustomCount} custom + {generalCategoryEnabled ? 'General (GN) ON' : 'General OFF'}
          </Text>
        </SsfCard>

        <SsfCard className="flex-1 p-4">
          <Text className="font-poppins text-xs text-ssf-text-muted">General Category (GN)</Text>
          <View className="mt-1 flex-row items-center gap-2">
            <View
              className={`h-2.5 w-2.5 rounded-full ${
                generalCategoryEnabled ? 'bg-core-success-emerald-600' : 'bg-ssf-border'
              }`}
            />
            <Text className="font-poppins-bold text-lg text-ssf-text">
              {generalCategoryEnabled ? 'Active & Available' : 'Turned Off'}
            </Text>
          </View>
          <Text className="mt-0.5 font-poppins text-xs text-ssf-text-muted">
            Allows open items across all participant categories
          </Text>
        </SsfCard>
      </View>

      {/* General Category ON/OFF Control Card */}
      <SsfCard className="mb-5 p-5">
        <View className="flex-row items-center justify-between gap-4">
          <View className="flex-1">
            <View className="flex-row items-center gap-2">
              <Text className="font-poppins-bold text-base text-ssf-text">General Category (GN)</Text>
              <View
                className={`rounded-md px-2 py-0.5 ${
                  generalCategoryEnabled
                    ? 'bg-core-success-soft-emerald-100'
                    : 'bg-ssf-bg'
                }`}
              >
                <Text
                  className={`font-poppins-bold text-[11px] ${
                    generalCategoryEnabled ? 'text-core-success-emerald-800' : 'text-ssf-text-muted'
                  }`}
                >
                  {generalCategoryEnabled ? 'ON' : 'OFF'}
                </Text>
              </View>
            </View>
            <Text className="mt-1 font-poppins text-xs text-ssf-text-muted">
              Turn ON to allow open / cross-category competitions (code GN) where participants from any category can compete together.
            </Text>
          </View>

          <View className="flex-row items-center gap-2">
            {generalBusy && <ActivityIndicator size="small" color={ui.colors.primary} />}
            <Switch
              value={generalCategoryEnabled}
              disabled={generalBusy}
              onValueChange={handleGeneralToggle}
              accessibilityLabel="Toggle General Category"
            />
          </View>
        </View>

        {/* Quick ON/OFF explicit buttons for effortless clickability on all browsers */}
        <View className="mt-4 flex-row flex-wrap items-center gap-2">
          <Pressable
            disabled={generalBusy || generalCategoryEnabled}
            onPress={() => handleGeneralToggle(true)}
            className={`rounded-xl border px-3.5 py-2 ${
              generalCategoryEnabled
                ? 'border-core-success-soft-emerald-300 bg-core-success-soft-emerald-50'
                : 'border-ssf-border bg-core-surface-white'
            }`}
          >
            <Text
              className={`font-poppins-bold text-xs ${
                generalCategoryEnabled ? 'text-core-success-emerald-800' : 'text-ssf-text'
              }`}
            >
              {generalCategoryEnabled ? 'General ON' : 'Turn General ON'}
            </Text>
          </Pressable>

          <Pressable
            disabled={generalBusy || !generalCategoryEnabled}
            onPress={() => handleGeneralToggle(false)}
            className={`rounded-xl border px-3.5 py-2 ${
              !generalCategoryEnabled
                ? 'border-ssf-border bg-ssf-bg'
                : 'border-ssf-border bg-core-surface-white'
            }`}
          >
            <Text
              className={`font-poppins-bold text-xs ${
                !generalCategoryEnabled ? 'text-ssf-text-muted' : 'text-ssf-text'
              }`}
            >
              {!generalCategoryEnabled ? 'General OFF' : 'Turn General OFF'}
            </Text>
          </Pressable>
        </View>

        {/* Inline Non-Blocking Confirmation when Turning OFF */}
        {confirmDisableGeneral && (
          <View className="mt-4 rounded-xl border border-amber-300 bg-amber-50 p-4">
            <Text className="font-poppins-bold text-sm text-amber-900">Disable General Category?</Text>
            <Text className="mt-1 font-poppins text-xs text-amber-800">
              This hides General (GN) when creating new items. Existing registrations, schedules, marks, and results will NOT be affected.
            </Text>
            <View className="mt-3 flex-row flex-wrap gap-2">
              <SsfButton
                label={generalBusy ? 'Disabling…' : 'Confirm Turn Off'}
                onPress={() => void disableGeneralCategoryNow()}
                disabled={generalBusy}
              />
              <SsfButton
                label="Keep Enabled"
                variant="outline"
                onPress={() => setConfirmDisableGeneral(false)}
                disabled={generalBusy}
              />
            </View>
          </View>
        )}
      </SsfCard>

      {/* Main Workspace: 2-column on desktop, stacked on mobile */}
      <View className={isWide ? 'flex-row items-start gap-5' : 'gap-5'}>
        {/* Left Column: Quick Presets + Add / Edit Category Form */}
        <View className={isWide ? 'w-[420px]' : 'w-full'}>
          {/* One-Click Preset Packs */}
          <SsfCard className="mb-5 p-5">
            <View className="mb-2 flex-row items-center gap-2">
              <Sparkles size={16} color={ui.colors.primary} />
              <Text className="font-poppins-bold text-sm text-ssf-text">Quick Starter Packs</Text>
            </View>
            <Text className="mb-3 font-poppins text-xs text-ssf-text-muted">
              Add a standard set of categories in one click. Existing categories are never overwritten.
            </Text>
            <View className="gap-2.5">
              {CATEGORY_PRESET_PACKS.map((pack) => {
                const busyThisPack = applyingPackId === pack.id;
                const existingCodes = new Set(data.map((c) => c.code.trim().toLowerCase()));
                const missingCount = pack.items.filter((i) => !existingCodes.has(i.code.toLowerCase())).length;

                return (
                  <TouchableOpacity
                    key={pack.id}
                    disabled={!!applyingPackId || missingCount === 0}
                    onPress={() => void handleApplyPresetPack(pack)}
                    className={`flex-row items-center justify-between rounded-xl border p-3 ${
                      missingCount === 0
                        ? 'border-ssf-border bg-ssf-bg opacity-70'
                        : 'border-ssf-border bg-core-surface-white'
                    }`}
                  >
                    <View className="flex-1 pr-3">
                      <Text className="font-poppins-bold text-xs text-ssf-text">{pack.title}</Text>
                      <Text className="mt-0.5 font-poppins text-[11px] text-ssf-text-muted">{pack.subtitle}</Text>
                    </View>
                    <View className="rounded-lg bg-ssf-bg px-2.5 py-1.5">
                      <Text className="font-poppins-bold text-[11px] text-ssf-text">
                        {busyThisPack ? 'Adding…' : missingCount === 0 ? 'Added' : `+ Add (${missingCount})`}
                      </Text>
                    </View>
                  </TouchableOpacity>
                );
              })}
            </View>
          </SsfCard>

          {/* Add / Edit Category Form */}
          <SsfCard className="p-5">
            <View className="mb-1 flex-row items-center justify-between">
              <Text className="font-poppins-bold text-base text-ssf-text">
                {editing ? `Edit "${editing.name}"` : 'Add New Category'}
              </Text>
              {editing && (
                <TouchableOpacity onPress={resetForm} className="rounded-lg px-2 py-1">
                  <Text className="font-poppins-bold text-xs text-ssf-text-muted">Cancel Edit</Text>
                </TouchableOpacity>
              )}
            </View>
            <Text className="mb-4 font-poppins text-xs text-ssf-text-muted">
              Type a category name and we will auto-generate its short code for CSV import and item setup.
            </Text>

            <Text className="mb-1 font-poppins-bold text-xs text-ssf-text">Category Name *</Text>
            <TextInput
              value={name}
              onChangeText={setName}
              placeholder="e.g. High School, Senior, Sub-Junior"
              placeholderTextColor={ui.colors.textMuted}
              className="mb-3 rounded-xl border border-ssf-border bg-core-surface-white p-3 font-poppins text-sm text-ssf-text"
            />

            <View className="mb-3 flex-row gap-3">
              <View className="flex-1">
                <Text className="mb-1 font-poppins-bold text-xs text-ssf-text">Category Code *</Text>
                <TextInput
                  value={code}
                  autoCapitalize="none"
                  editable={!editing || !isGeneralCategoryCode(editing.code)}
                  placeholder="e.g. hs, senior"
                  placeholderTextColor={ui.colors.textMuted}
                  onChangeText={(value) => {
                    setCode(value);
                    setCodeTouched(true);
                  }}
                  className="rounded-xl border border-ssf-border bg-core-surface-white p-3 font-poppins text-sm text-ssf-text"
                />
              </View>

              <View className="w-24">
                <Text className="mb-1 font-poppins-bold text-xs text-ssf-text">Order</Text>
                <TextInput
                  value={sortOrder}
                  keyboardType="number-pad"
                  onChangeText={setSortOrder}
                  className="rounded-xl border border-ssf-border bg-core-surface-white p-3 font-poppins text-sm text-ssf-text"
                />
              </View>
            </View>

            {/* Live Code Preview / Validation Feedback */}
            {(name.trim().length > 0 || code.trim().length > 0) && (
              <View
                className={`mb-4 rounded-xl border px-3 py-2 ${
                  draftValidation.valid
                    ? 'border-core-success-soft-emerald-200 bg-core-success-soft-emerald-50'
                    : 'border-core-danger-red-200 bg-core-danger-red-50'
                }`}
              >
                <Text
                  className={`font-poppins text-xs ${
                    draftValidation.valid ? 'text-core-success-emerald-800' : 'text-core-danger-red-700'
                  }`}
                >
                  {draftValidation.valid
                    ? `Ready: code "${draftValidation.normalizedCode.toUpperCase()}" · display order #${draftValidation.parsedSortOrder}`
                    : draftValidation.error}
                </Text>
              </View>
            )}

            <View className="mb-4 flex-row items-center justify-between rounded-xl border border-ssf-border p-3">
              <View className="flex-1 pr-3">
                <Text className="font-poppins-bold text-xs text-ssf-text">Active Status</Text>
                <Text className="font-poppins text-[11px] text-ssf-text-muted">
                  Archived categories stay hidden for new participants while preserving past records.
                </Text>
              </View>
              <Switch value={desiredActive} onValueChange={setDesiredActive} />
            </View>

            <View className="flex-row gap-2">
              <SsfButton
                label={
                  create.isPending || update.isPending
                    ? 'Saving…'
                    : editing
                      ? 'Save Changes'
                      : 'Add Category'
                }
                onPress={() => void handleSaveCategory()}
                disabled={isMutating || !draftValidation.valid}
                className="flex-1"
              />
              {editing && <SsfButton label="Cancel" variant="outline" onPress={resetForm} />}
            </View>
          </SsfCard>
        </View>

        {/* Right Column: Created Categories Directory */}
        <View className="flex-1">
          <View className="mb-3 flex-row flex-wrap items-center justify-between gap-2">
            <View className="flex-row items-center gap-2">
              <Tag size={16} color={ui.colors.primary} />
              <Text className="font-poppins-bold text-base text-ssf-text">
                Festival Categories ({customCategories.length + (generalCategory ? 1 : 0)})
              </Text>
            </View>

            <View className="flex-row rounded-xl border border-ssf-border bg-core-surface-white p-1">
              {(['all', 'active', 'archived'] as const).map((tab) => (
                <Pressable
                  key={tab}
                  onPress={() => setFilterMode(tab)}
                  className={`rounded-lg px-2.5 py-1 ${filterMode === tab ? 'bg-ssf-bg' : ''}`}
                >
                  <Text
                    className={`font-poppins-bold text-[11px] capitalize ${
                      filterMode === tab ? 'text-ssf-text' : 'text-ssf-text-muted'
                    }`}
                  >
                    {tab}
                  </Text>
                </Pressable>
              ))}
            </View>
          </View>

          {/* Pinned General Category Card (if record exists) */}
          {generalCategory && (
            <SsfCard className="mb-3 border border-core-success-soft-emerald-200 p-4">
              <View className="flex-row items-center justify-between gap-2">
                <View className="flex-1">
                  <View className="flex-row flex-wrap items-center gap-2">
                    <Text className="font-poppins-bold text-base text-ssf-text">{generalCategory.name}</Text>
                    <View className="rounded-md bg-core-success-soft-emerald-100 px-2 py-0.5">
                      <Text className="font-poppins-bold text-[11px] text-core-success-emerald-800">
                        {generalCategory.code.toUpperCase()}
                      </Text>
                    </View>
                    <View className="rounded-md bg-ssf-bg px-2 py-0.5">
                      <Text className="font-poppins text-[11px] text-ssf-text-muted">
                        {generalCategoryEnabled ? 'Active' : 'Turned Off'}
                      </Text>
                    </View>
                  </View>
                  <Text className="mt-1 font-poppins text-xs text-ssf-text-muted">
                    Open cross-category division · Order {generalCategory.sort_order}
                  </Text>
                </View>

                <View className="flex-row items-center gap-1">
                  <TouchableOpacity
                    onPress={() => beginEdit(generalCategory)}
                    accessibilityLabel="Edit General Category"
                    className="rounded-lg p-2"
                  >
                    <Pencil size={16} color={ui.colors.primary} />
                  </TouchableOpacity>
                  <TouchableOpacity
                    disabled={generalBusy}
                    onPress={() => handleGeneralToggle(!generalCategoryEnabled)}
                    accessibilityLabel={generalCategoryEnabled ? 'Disable General Category' : 'Enable General Category'}
                    className="rounded-lg p-2"
                  >
                    {generalCategoryEnabled ? (
                      <Archive size={16} color={coreColor('#B45309', 'warning')} />
                    ) : (
                      <RotateCcw size={16} color={coreColor('#047857', 'success')} />
                    )}
                  </TouchableOpacity>
                </View>
              </View>
            </SsfCard>
          )}

          {isLoading ? (
            <View className="items-center py-10">
              <ActivityIndicator />
              <Text className="mt-2 font-poppins text-xs text-ssf-text-muted">Loading categories…</Text>
            </View>
          ) : error ? (
            <SsfCard className="p-5">
              <Text className="font-poppins-bold text-sm text-core-danger-red-700">
                Unable to load categories right now.
              </Text>
              <Text className="mt-1 font-poppins text-xs text-ssf-text-muted">
                Check your connection and refresh the page.
              </Text>
            </SsfCard>
          ) : filteredCustomCategories.length === 0 ? (
            <View className="items-center rounded-2xl border border-dashed border-ssf-border bg-core-surface-white p-8">
              <Plus size={26} color={ui.colors.textMuted} />
              <Text className="mt-2 font-poppins-bold text-sm text-ssf-text">
                {customCategories.length === 0
                  ? 'No custom categories yet'
                  : `No ${filterMode} categories`}
              </Text>
              <Text className="mt-1 text-center font-poppins text-xs text-ssf-text-muted">
                {customCategories.length === 0
                  ? 'Pick a Quick Starter Pack on the left (like LP / UP / HS / HSS) or add your first custom category.'
                  : 'Switch the filter above to view all categories.'}
              </Text>
            </View>
          ) : (
            filteredCustomCategories.map((category) => {
              const isConfirmingDelete = confirmDeleteId === category.id;
              return (
                <SsfCard key={category.id} className="mb-3 p-4">
                  <View className="flex-row items-center justify-between gap-2">
                    <View className="flex-1">
                      <View className="flex-row flex-wrap items-center gap-2">
                        <Text className="font-poppins-bold text-base text-ssf-text">{category.name}</Text>
                        <View className="rounded-md bg-ssf-bg px-2 py-0.5">
                          <Text className="font-poppins-bold text-[11px] text-ssf-text">
                            {category.code.toUpperCase()}
                          </Text>
                        </View>
                        <View
                          className={`rounded-md px-2 py-0.5 ${
                            category.is_active ? 'bg-core-success-soft-emerald-100' : 'bg-amber-100'
                          }`}
                        >
                          <Text
                            className={`font-poppins-bold text-[10px] ${
                              category.is_active ? 'text-core-success-emerald-800' : 'text-amber-800'
                            }`}
                          >
                            {category.is_active ? 'Active' : 'Archived'}
                          </Text>
                        </View>
                      </View>
                      <Text className="mt-1 font-poppins text-xs text-ssf-text-muted">
                        Display Order #{category.sort_order}
                      </Text>
                    </View>

                    <View className="flex-row items-center gap-1">
                      <TouchableOpacity
                        onPress={() => beginEdit(category)}
                        accessibilityLabel={`Edit ${category.name}`}
                        className="rounded-lg p-2"
                      >
                        <Pencil size={16} color={ui.colors.primary} />
                      </TouchableOpacity>
                      <TouchableOpacity
                        disabled={setActive.isPending}
                        onPress={() => void handleToggleCategoryActive(category)}
                        accessibilityLabel={category.is_active ? `Archive ${category.name}` : `Restore ${category.name}`}
                        className="rounded-lg p-2"
                      >
                        {category.is_active ? (
                          <Archive size={16} color={coreColor('#B45309', 'warning')} />
                        ) : (
                          <RotateCcw size={16} color={coreColor('#047857', 'success')} />
                        )}
                      </TouchableOpacity>
                      <TouchableOpacity
                        disabled={remove.isPending}
                        onPress={() => setConfirmDeleteId(isConfirmingDelete ? null : category.id)}
                        accessibilityLabel={`Delete ${category.name}`}
                        className="rounded-lg p-2"
                      >
                        <Trash2 size={16} color={ui.colors.destructive} />
                      </TouchableOpacity>
                    </View>
                  </View>

                  {isConfirmingDelete && (
                    <View className="mt-3 rounded-xl border border-core-danger-red-200 bg-core-danger-red-50 p-3">
                      <Text className="font-poppins-bold text-xs text-core-danger-red-800">
                        {`Delete "${category.name}" permanently?`}
                      </Text>
                      <Text className="mt-0.5 font-poppins text-[11px] text-core-danger-red-700">
                        Allowed only if no participants or items use it. Archive it instead to preserve history.
                      </Text>
                      <View className="mt-2.5 flex-row gap-2">
                        <SsfButton
                          label={remove.isPending ? 'Deleting…' : 'Confirm Delete'}
                          onPress={() => void handleConfirmDelete(category)}
                          disabled={remove.isPending}
                        />
                        <SsfButton
                          label="Cancel"
                          variant="outline"
                          onPress={() => setConfirmDeleteId(null)}
                          disabled={remove.isPending}
                        />
                      </View>
                    </View>
                  )}
                </SsfCard>
              );
            })
          )}
        </View>
      </View>
    </ScrollView>
  );
}
