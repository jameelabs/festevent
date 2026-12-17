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
  Check,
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
  GENERAL_CATEGORY_PRESETS,
  getGeneralCategoryCoverageLabel,
  isFestivalGeneralCategory,
  isGeneralCategoryEnabled,
  isLegacyGeneralCategoryCode,
  normalizeEligibleCategoryCodes,
  validateCategoryDraft,
  type CategoryPresetItem,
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
  const [isGeneralDraft, setIsGeneralDraft] = useState(false);
  const [coverageMode, setCoverageMode] = useState<'all' | 'selected'>('selected');
  const [eligibleCategoryCodes, setEligibleCategoryCodes] = useState<string[]>([]);
  const [generalCategoryEnabled, setGeneralCategoryEnabled] = useState(false);
  const [generalBusy, setGeneralBusy] = useState(false);
  const [confirmDisableGeneral, setConfirmDisableGeneral] = useState(false);
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);
  const [applyingPackId, setApplyingPackId] = useState<string | null>(null);
  const [applyingGeneralPresetId, setApplyingGeneralPresetId] = useState<string | null>(null);
  const [filterMode, setFilterMode] = useState<'all' | 'active' | 'archived'>('all');
  const [banner, setBanner] = useState<FeedbackBanner | null>(null);

  const legacyGeneralCategory = useMemo(
    () => data.find((category) => isLegacyGeneralCategoryCode(category.code)),
    [data],
  );
  const customGeneralCategories = useMemo(
    () =>
      data
        .filter((category) => isFestivalGeneralCategory(category) && !isLegacyGeneralCategoryCode(category.code))
        .slice()
        .sort((a, b) => a.sort_order - b.sort_order || a.name.localeCompare(b.name)),
    [data],
  );
  const standardCategories = useMemo(
    () =>
      data
        .filter((category) => !isFestivalGeneralCategory(category))
        .slice()
        .sort((a, b) => a.sort_order - b.sort_order || a.name.localeCompare(b.name)),
    [data],
  );

  const nextSortOrder = useMemo(() => {
    const maxOrder = standardCategories.reduce(
      (max, item) => (item.sort_order > max ? item.sort_order : max),
      0,
    );
    return String(maxOrder + 1);
  }, [standardCategories]);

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
    if (!editing && name === '' && code === '' && !isGeneralDraft) {
      setSortOrder(nextSortOrder);
    }
  }, [editing, name, code, nextSortOrder, isGeneralDraft]);

  const activeStandardCount = standardCategories.filter((c) => c.is_active).length;
  const activeCustomGeneralCount = customGeneralCategories.filter((c) => c.is_active).length;
  const activeGeneralCount = activeCustomGeneralCount + (generalCategoryEnabled ? 1 : 0);
  const totalActiveCount = activeStandardCount + activeGeneralCount;

  const filteredCustomGenerals = useMemo(() => {
    if (filterMode === 'active') return customGeneralCategories.filter((c) => c.is_active);
    if (filterMode === 'archived') return customGeneralCategories.filter((c) => !c.is_active);
    return customGeneralCategories;
  }, [customGeneralCategories, filterMode]);

  const filteredStandardCategories = useMemo(() => {
    if (filterMode === 'active') return standardCategories.filter((c) => c.is_active);
    if (filterMode === 'archived') return standardCategories.filter((c) => !c.is_active);
    return standardCategories;
  }, [standardCategories, filterMode]);

  const draftValidation = useMemo(
    () =>
      validateCategoryDraft({
        name,
        code,
        sortOrder,
        existing: data,
        editingId: editing?.id ?? null,
        isGeneral: isGeneralDraft,
        coverageMode: isGeneralDraft ? coverageMode : undefined,
        eligibleCategoryCodes: isGeneralDraft && coverageMode === 'selected' ? eligibleCategoryCodes : [],
      }),
    [name, code, sortOrder, data, editing?.id, isGeneralDraft, coverageMode, eligibleCategoryCodes],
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
    setIsGeneralDraft(false);
    setCoverageMode('selected');
    setEligibleCategoryCodes([]);
  };

  const startNewGeneralCategory = () => {
    const nextLetter = String.fromCharCode(65 + Math.min(customGeneralCategories.length, 25));
    const suggestedName = `General Category ${nextLetter}`;
    const suggestedCode = `gen_${nextLetter.toLowerCase()}`;
    setEditing(null);
    setIsGeneralDraft(true);
    setCoverageMode(standardCategories.length > 0 ? 'selected' : 'all');
    setEligibleCategoryCodes([]);
    setName(suggestedName);
    setCode(suggestedCode);
    setCodeTouched(true);
    setSortOrder('0');
    setDesiredActive(true);
    setBanner(null);
  };

  const beginEdit = (category: FestivalCategory) => {
    const catIsGeneral = isFestivalGeneralCategory(category);
    const eligible = normalizeEligibleCategoryCodes(category.eligible_category_codes);
    setEditing(category);
    setName(category.name);
    setCode(category.code);
    setSortOrder(String(category.sort_order));
    setCodeTouched(true);
    setDesiredActive(Boolean(category.is_active));
    setIsGeneralDraft(catIsGeneral);
    setCoverageMode(eligible.length > 0 ? 'selected' : 'all');
    setEligibleCategoryCodes(eligible);
    setConfirmDeleteId(null);
    setBanner(null);
  };

  const toggleEligibleDivision = (divisionCode: string) => {
    const normalized = divisionCode.trim().toLowerCase();
    setEligibleCategoryCodes((prev) =>
      prev.includes(normalized) ? prev.filter((c) => c !== normalized) : [...prev, normalized],
    );
  };

  const syncFestivalGeneralFlag = async (categoriesSnapshot: FestivalCategory[], forceEnable?: boolean) => {
    if (!festival) return;
    const anyGeneralActive =
      typeof forceEnable === 'boolean'
        ? forceEnable
        : categoriesSnapshot.some((cat) => isFestivalGeneralCategory(cat) && cat.is_active);
    if (anyGeneralActive !== generalCategoryEnabled) {
      await updateFestival.mutateAsync({
        id: festival.id,
        general_category_enabled: anyGeneralActive,
      });
      setGeneralCategoryEnabled(anyGeneralActive);
    }
  };

  const enableGeneralCategoryNow = async () => {
    if (!festival || generalBusy) return;
    setGeneralBusy(true);
    setConfirmDisableGeneral(false);
    try {
      const targetName = legacyGeneralCategory?.name?.trim() || 'General';
      const existingEligible = normalizeEligibleCategoryCodes(legacyGeneralCategory?.eligible_category_codes);
      const saved = legacyGeneralCategory
        ? await update.mutateAsync({
            id: legacyGeneralCategory.id,
            input: {
              name: targetName,
              code: 'gn',
              sort_order: 0,
              is_general: true,
              eligible_category_codes: existingEligible,
            },
          })
        : await create.mutateAsync({
            tenantId: festival.tenant_id,
            input: {
              name: 'General',
              code: 'gn',
              sort_order: 0,
              is_general: true,
              eligible_category_codes: [],
            },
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
      const hasOtherActiveGeneral = customGeneralCategories.some((c) => c.is_active);
      if (!hasOtherActiveGeneral) {
        await updateFestival.mutateAsync({
          id: festival.id,
          general_category_enabled: false,
        });
        setGeneralCategoryEnabled(false);
      }
      if (legacyGeneralCategory && legacyGeneralCategory.is_active) {
        await setActive.mutateAsync({ id: legacyGeneralCategory.id, isActive: false });
      }
      setConfirmDisableGeneral(false);
      showBanner(
        'info',
        'General (GN) Turned Off',
        hasOtherActiveGeneral
          ? 'Classic General (GN) is hidden for new items. Your custom General Categories remain active.'
          : 'General (GN) is hidden for new items. Existing registrations, schedules, marks, and results remain untouched.',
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
      const effectiveEligible =
        isGeneralDraft && coverageMode === 'selected'
          ? normalizeEligibleCategoryCodes(eligibleCategoryCodes)
          : [];
      const input = {
        name: name.trim(),
        code: draftValidation.normalizedCode,
        sort_order: draftValidation.parsedSortOrder,
        is_general: isGeneralDraft,
        eligible_category_codes: effectiveEligible,
      };
      const saved = editing
        ? await update.mutateAsync({ id: editing.id, input })
        : await create.mutateAsync({ tenantId: festival.tenant_id, input });

      if (Boolean(saved.is_active) !== desiredActive) {
        await setActive.mutateAsync({ id: saved.id, isActive: desiredActive });
      }

      if (isFestivalGeneralCategory(saved)) {
        if (desiredActive && !generalCategoryEnabled) {
          await updateFestival.mutateAsync({
            id: festival.id,
            general_category_enabled: true,
          });
          setGeneralCategoryEnabled(true);
        } else if (!desiredActive && isLegacyGeneralCategoryCode(saved.code)) {
          const othersActive = customGeneralCategories.some((c) => c.id !== saved.id && c.is_active);
          if (!othersActive) {
            await updateFestival.mutateAsync({
              id: festival.id,
              general_category_enabled: false,
            });
            setGeneralCategoryEnabled(false);
          }
        }
      }

      showBanner(
        'success',
        editing
          ? `${isGeneralDraft ? 'General Category' : 'Category'} Updated`
          : `${isGeneralDraft ? 'General Category' : 'Category'} Added`,
        `"${saved.name}" (${saved.code.toUpperCase()}) is ready to use${
          isGeneralDraft
            ? ` · ${getGeneralCategoryCoverageLabel({ ...saved, eligible_category_codes: effectiveEligible }, standardCategories)}`
            : ''
        }.`,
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

  const handleApplyGeneralPreset = async (preset: {
    id: string;
    title: string;
    subtitle: string;
    item: CategoryPresetItem;
  }) => {
    if (!festival || applyingGeneralPresetId) return;
    const exists = data.find(
      (c) =>
        c.code.trim().toLowerCase() === preset.item.code.toLowerCase() ||
        c.name.trim().toLowerCase() === preset.item.name.toLowerCase(),
    );
    if (exists) {
      showBanner('info', 'Already Exists', `"${exists.name}" (${exists.code.toUpperCase()}) is already in this festival.`);
      return;
    }
    setApplyingGeneralPresetId(preset.id);
    setBanner(null);
    try {
      const created = await create.mutateAsync({
        tenantId: festival.tenant_id,
        input: preset.item,
      });
      if (!generalCategoryEnabled) {
        await updateFestival.mutateAsync({
          id: festival.id,
          general_category_enabled: true,
        });
        setGeneralCategoryEnabled(true);
      }
      showBanner(
        'success',
        `${created.name} Added`,
        `${created.name} (${created.code.toUpperCase()}) is active · ${getGeneralCategoryCoverageLabel(created, standardCategories)}.`,
      );
    } catch (presetError) {
      showBanner(
        'error',
        'Could not add General Category',
        presetError instanceof Error ? presetError.message : 'Please try again.',
      );
    } finally {
      setApplyingGeneralPresetId(null);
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
    if (isLegacyGeneralCategoryCode(category.code)) {
      handleGeneralToggle(!generalCategoryEnabled);
      return;
    }
    try {
      const nextActive = !category.is_active;
      const updated = await setActive.mutateAsync({ id: category.id, isActive: nextActive });
      const updatedSnapshot = data.map((c) => (c.id === updated.id ? updated : c));
      if (isFestivalGeneralCategory(updated)) {
        await syncFestivalGeneralFlag(updatedSnapshot, nextActive ? true : undefined);
      }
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
      if (isFestivalGeneralCategory(category) && festival) {
        const remainingGenerals = data.filter((c) => c.id !== category.id && isFestivalGeneralCategory(c) && c.is_active);
        if (remainingGenerals.length === 0) {
          await updateFestival.mutateAsync({
            id: festival.id,
            general_category_enabled: false,
          });
          setGeneralCategoryEnabled(false);
          setConfirmDisableGeneral(false);
        }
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
  const legacyGnIsActive = generalCategoryEnabled && (legacyGeneralCategory ? legacyGeneralCategory.is_active : true);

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
          Set up age groups or divisions (LP, UP, HS, HSS, Junior, Senior) and create one or multiple General Categories (e.g. General Category A for HS + HSS, General Category B for Junior + Senior) for{' '}
          <Text className="font-poppins-bold text-ssf-text">{festival.name || festival.custom_name || festival.level || 'this festival'}</Text>.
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
            {activeStandardCount} divisions + {activeGeneralCount} general
          </Text>
        </SsfCard>

        <SsfCard className="flex-1 p-4">
          <Text className="font-poppins text-xs text-ssf-text-muted">General Categories</Text>
          <View className="mt-1 flex-row items-center gap-2">
            <View
              className={`h-2.5 w-2.5 rounded-full ${
                activeGeneralCount > 0 ? 'bg-core-success-emerald-600' : 'bg-ssf-border'
              }`}
            />
            <Text className="font-poppins-bold text-lg text-ssf-text">
              {activeGeneralCount > 0 ? `${activeGeneralCount} Active` : 'Turned Off'}
            </Text>
          </View>
          <Text className="mt-0.5 font-poppins text-xs text-ssf-text-muted">
            Classic GN {legacyGnIsActive ? 'ON' : 'OFF'} · {customGeneralCategories.length} custom combined general{' '}
            {customGeneralCategories.length === 1 ? 'category' : 'categories'}
          </Text>
        </SsfCard>
      </View>

      {/* General Categories Control Card */}
      <SsfCard className="mb-5 p-5">
        <View className="flex-row items-center justify-between gap-4">
          <View className="flex-1">
            <View className="flex-row flex-wrap items-center gap-2">
              <Text className="font-poppins-bold text-base text-ssf-text">General Category (GN)</Text>
              <View
                className={`rounded-md px-2 py-0.5 ${
                  legacyGnIsActive
                    ? 'bg-core-success-soft-emerald-100'
                    : 'bg-ssf-bg'
                }`}
              >
                <Text
                  className={`font-poppins-bold text-[11px] ${
                    legacyGnIsActive ? 'text-core-success-emerald-800' : 'text-ssf-text-muted'
                  }`}
                >
                  {legacyGnIsActive ? 'ON' : 'OFF'}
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
              value={legacyGnIsActive}
              disabled={generalBusy}
              onValueChange={handleGeneralToggle}
              accessibilityLabel="Toggle General Category"
            />
          </View>
        </View>

        {/* Quick ON/OFF explicit buttons */}
        <View className="mt-4 flex-row flex-wrap items-center gap-2">
          <Pressable
            disabled={generalBusy || legacyGnIsActive}
            onPress={() => handleGeneralToggle(true)}
            className={`rounded-xl border px-3.5 py-2 ${
              legacyGnIsActive
                ? 'border-core-success-soft-emerald-300 bg-core-success-soft-emerald-50'
                : 'border-ssf-border bg-core-surface-white'
            }`}
          >
            <Text
              className={`font-poppins-bold text-xs ${
                legacyGnIsActive ? 'text-core-success-emerald-800' : 'text-ssf-text'
              }`}
            >
              {legacyGnIsActive ? 'General ON' : 'Turn General ON'}
            </Text>
          </Pressable>

          <Pressable
            disabled={generalBusy || !legacyGnIsActive}
            onPress={() => handleGeneralToggle(false)}
            className={`rounded-xl border px-3.5 py-2 ${
              !legacyGnIsActive
                ? 'border-ssf-border bg-ssf-bg'
                : 'border-ssf-border bg-core-surface-white'
            }`}
          >
            <Text
              className={`font-poppins-bold text-xs ${
                !legacyGnIsActive ? 'text-ssf-text-muted' : 'text-ssf-text'
              }`}
            >
              {!legacyGnIsActive ? 'General OFF' : 'Turn General OFF'}
            </Text>
          </Pressable>

          <Pressable
            onPress={startNewGeneralCategory}
            accessibilityRole="button"
            accessibilityLabel="Create Multiple General Category"
            className="flex-row items-center gap-1.5 rounded-xl border border-ui-primary/40 bg-ui-primary/10 px-3.5 py-2"
          >
            <Plus size={14} color={ui.colors.primary} />
            <Text className="font-poppins-bold text-xs text-ui-primary-text">
              Add General Category (A, B…)
            </Text>
          </Pressable>
        </View>

        {/* Inline Non-Blocking Confirmation when Turning OFF */}
        {confirmDisableGeneral && (
          <View className="mt-4 rounded-xl border border-amber-300 bg-amber-50 p-4">
            <Text className="font-poppins-bold text-sm text-amber-900">Disable General Category (GN)?</Text>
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

        {/* Multiple General Categories Quick Templates */}
        <View className="mt-5 border-t border-ssf-border pt-4">
          <View className="mb-1.5 flex-row items-center justify-between gap-2">
            <Text className="font-poppins-bold text-xs text-ssf-text">
              Combined General Categories (Multiple Groups)
            </Text>
            <Text className="font-poppins text-[11px] text-ssf-text-muted">
              1-click combined divisions
            </Text>
          </View>
          <Text className="mb-3 font-poppins text-xs text-ssf-text-muted">
            Run separate General pools—for example, General Category A for HS + HSS and General Category B for Junior + Senior.
          </Text>
          <View className={`gap-2 ${isWide ? 'flex-row flex-wrap' : ''}`}>
            {GENERAL_CATEGORY_PRESETS.map((preset) => {
              const alreadyAdded = data.some(
                (c) => c.code.trim().toLowerCase() === preset.item.code.toLowerCase(),
              );
              const busy = applyingGeneralPresetId === preset.id;
              return (
                <TouchableOpacity
                  key={preset.id}
                  disabled={!!applyingGeneralPresetId || alreadyAdded}
                  onPress={() => void handleApplyGeneralPreset(preset)}
                  className={`flex-row items-center justify-between rounded-xl border p-3 ${
                    isWide ? 'min-w-[280px] flex-1' : 'w-full'
                  } ${
                    alreadyAdded
                      ? 'border-core-success-soft-emerald-200 bg-core-success-soft-emerald-50/70'
                      : 'border-ssf-border bg-core-surface-white'
                  }`}
                >
                  <View className="flex-1 pr-3">
                    <Text className="font-poppins-bold text-xs text-ssf-text">{preset.title}</Text>
                    <Text className="mt-0.5 font-poppins text-[11px] text-ssf-text-muted">{preset.subtitle}</Text>
                  </View>
                  <View className="rounded-lg bg-ssf-bg px-2.5 py-1.5">
                    <Text className="font-poppins-bold text-[11px] text-ssf-text">
                      {busy ? 'Adding…' : alreadyAdded ? 'Added' : '+ Add'}
                    </Text>
                  </View>
                </TouchableOpacity>
              );
            })}
          </View>
        </View>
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
            <Text className="mb-3 font-poppins text-xs text-ssf-text-muted">
              Choose Standard Division or General Category, then enter a name and short code.
            </Text>

            {/* Category Type Switcher */}
            <Text className="mb-1.5 font-poppins-bold text-xs text-ssf-text">Category Type</Text>
            <View className="mb-3 flex-row rounded-xl border border-ssf-border bg-ssf-bg p-1">
              <Pressable
                disabled={!!editing && isLegacyGeneralCategoryCode(editing.code)}
                onPress={() => {
                  setIsGeneralDraft(false);
                  if (!editing && sortOrder === '0') setSortOrder(nextSortOrder);
                }}
                accessibilityRole="button"
                accessibilityLabel="Standard Division type"
                className={`flex-1 items-center rounded-lg py-2 ${!isGeneralDraft ? 'bg-core-surface-white' : ''}`}
              >
                <Text className={`font-poppins-bold text-xs ${!isGeneralDraft ? 'text-ssf-text' : 'text-ssf-text-muted'}`}>
                  Standard Division
                </Text>
              </Pressable>
              <Pressable
                onPress={() => {
                  setIsGeneralDraft(true);
                  if (!editing && sortOrder === nextSortOrder) setSortOrder('0');
                }}
                accessibilityRole="button"
                accessibilityLabel="General Category type"
                className={`flex-1 items-center rounded-lg py-2 ${isGeneralDraft ? 'bg-core-surface-white' : ''}`}
              >
                <Text className={`font-poppins-bold text-xs ${isGeneralDraft ? 'text-core-success-emerald-800' : 'text-ssf-text-muted'}`}>
                  General Category
                </Text>
              </Pressable>
            </View>

            <Text className="mb-1 font-poppins-bold text-xs text-ssf-text">Category Name *</Text>
            <TextInput
              value={name}
              onChangeText={setName}
              placeholder={
                isGeneralDraft
                  ? 'e.g. General Category A, General Category B'
                  : 'e.g. High School, Senior, Sub-Junior'
              }
              placeholderTextColor={ui.colors.textMuted}
              className="mb-3 rounded-xl border border-ssf-border bg-core-surface-white p-3 font-poppins text-sm text-ssf-text"
            />

            <View className="mb-3 flex-row gap-3">
              <View className="flex-1">
                <Text className="mb-1 font-poppins-bold text-xs text-ssf-text">Category Code *</Text>
                <TextInput
                  value={code}
                  autoCapitalize="none"
                  editable={!editing || !isLegacyGeneralCategoryCode(editing.code)}
                  placeholder={isGeneralDraft ? 'e.g. gen_a, gen_b' : 'e.g. hs, senior'}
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

            {/* General Category Coverage / Combined Divisions Picker */}
            {isGeneralDraft && (
              <View className="mb-3 rounded-xl border border-core-success-soft-emerald-200 bg-core-success-soft-emerald-50/50 p-3.5">
                <Text className="font-poppins-bold text-xs text-ssf-text">Eligible Divisions (Who can compete?)</Text>
                <Text className="mt-0.5 font-poppins text-[11px] text-ssf-text-muted">
                  Combine specific divisions (e.g. HS + HSS for General A) or keep it open to all divisions.
                </Text>

                <View className="mt-2.5 flex-row gap-2">
                  <Pressable
                    onPress={() => setCoverageMode('selected')}
                    className={`flex-1 items-center rounded-lg border px-2.5 py-2 ${
                      coverageMode === 'selected'
                        ? 'border-core-success-emerald-600 bg-core-surface-white'
                        : 'border-ssf-border bg-ssf-bg'
                    }`}
                  >
                    <Text
                      className={`font-poppins-bold text-[11px] ${
                        coverageMode === 'selected' ? 'text-core-success-emerald-800' : 'text-ssf-text-muted'
                      }`}
                    >
                      Selected Divisions
                    </Text>
                  </Pressable>
                  <Pressable
                    onPress={() => setCoverageMode('all')}
                    className={`flex-1 items-center rounded-lg border px-2.5 py-2 ${
                      coverageMode === 'all'
                        ? 'border-core-success-emerald-600 bg-core-surface-white'
                        : 'border-ssf-border bg-ssf-bg'
                    }`}
                  >
                    <Text
                      className={`font-poppins-bold text-[11px] ${
                        coverageMode === 'all' ? 'text-core-success-emerald-800' : 'text-ssf-text-muted'
                      }`}
                    >
                      All Categories (Open)
                    </Text>
                  </Pressable>
                </View>

                {coverageMode === 'selected' && (
                  <View className="mt-3">
                    {standardCategories.length === 0 && eligibleCategoryCodes.length === 0 ? (
                      <Text className="font-poppins text-[11px] text-amber-800">
                        Add your base divisions first (e.g. HS, HSS, Junior, Senior via Quick Starter Packs above), or choose &quot;All Categories (Open)&quot;.
                      </Text>
                    ) : (
                      <View className="flex-row flex-wrap gap-2">
                        {[
                          ...standardCategories.map((c) => ({
                            code: c.code.trim().toLowerCase(),
                            label: `${c.name} (${c.code.toUpperCase()})`,
                          })),
                          ...eligibleCategoryCodes
                            .filter(
                              (selectedCode) =>
                                !standardCategories.some(
                                  (c) => c.code.trim().toLowerCase() === selectedCode,
                                ),
                            )
                            .map((missingCode) => ({
                              code: missingCode,
                              label: missingCode.toUpperCase(),
                            })),
                        ].map((opt) => {
                          const selected = eligibleCategoryCodes.includes(opt.code);
                          return (
                            <Pressable
                              key={opt.code}
                              onPress={() => toggleEligibleDivision(opt.code)}
                              accessibilityRole="checkbox"
                              accessibilityState={{ checked: selected }}
                              className={`flex-row items-center gap-1.5 rounded-lg border px-2.5 py-1.5 ${
                                selected
                                  ? 'border-core-success-emerald-600 bg-core-success-soft-emerald-100'
                                  : 'border-ssf-border bg-core-surface-white'
                              }`}
                            >
                              {selected && <Check size={12} color={coreColor('#047857', 'success')} />}
                              <Text
                                className={`font-poppins-bold text-[11px] ${
                                  selected ? 'text-core-success-emerald-900' : 'text-ssf-text'
                                }`}
                              >
                                {opt.label}
                              </Text>
                            </Pressable>
                          );
                        })}
                      </View>
                    )}
                  </View>
                )}
              </View>
            )}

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
                    ? `Ready: code "${draftValidation.normalizedCode.toUpperCase()}" · order #${draftValidation.parsedSortOrder}${
                        isGeneralDraft
                          ? ` · ${
                              coverageMode === 'all'
                                ? 'All Categories (Open)'
                                : `Covers ${eligibleCategoryCodes.map((c) => c.toUpperCase()).join(' + ')}`
                            }`
                          : ''
                      }`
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
                      : isGeneralDraft
                        ? 'Add General Category'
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
                Festival Categories ({standardCategories.length + customGeneralCategories.length + (legacyGeneralCategory ? 1 : 0)})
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

          {/* Pinned Classic General Category Card (if record exists) */}
          {legacyGeneralCategory && (
            <SsfCard className="mb-3 border border-core-success-soft-emerald-200 p-4">
              <View className="flex-row items-center justify-between gap-2">
                <View className="flex-1">
                  <View className="flex-row flex-wrap items-center gap-2">
                    <Text className="font-poppins-bold text-base text-ssf-text">{legacyGeneralCategory.name}</Text>
                    <View className="rounded-md bg-core-success-soft-emerald-100 px-2 py-0.5">
                      <Text className="font-poppins-bold text-[11px] text-core-success-emerald-800">
                        {legacyGeneralCategory.code.toUpperCase()} · GENERAL
                      </Text>
                    </View>
                    <View className="rounded-md bg-ssf-bg px-2 py-0.5">
                      <Text className="font-poppins text-[11px] text-ssf-text-muted">
                        {legacyGnIsActive ? 'Active' : 'Turned Off'}
                      </Text>
                    </View>
                  </View>
                  <Text className="mt-1 font-poppins text-xs text-ssf-text-muted">
                    {getGeneralCategoryCoverageLabel(legacyGeneralCategory, standardCategories)} · Order {legacyGeneralCategory.sort_order}
                  </Text>
                </View>

                <View className="flex-row items-center gap-1">
                  <TouchableOpacity
                    onPress={() => beginEdit(legacyGeneralCategory)}
                    accessibilityLabel="Edit General Category"
                    className="rounded-lg p-2"
                  >
                    <Pencil size={16} color={ui.colors.primary} />
                  </TouchableOpacity>
                  <TouchableOpacity
                    disabled={generalBusy}
                    onPress={() => handleGeneralToggle(!legacyGnIsActive)}
                    accessibilityLabel={legacyGnIsActive ? 'Disable General Category' : 'Enable General Category'}
                    className="rounded-lg p-2"
                  >
                    {legacyGnIsActive ? (
                      <Archive size={16} color={coreColor('#B45309', 'warning')} />
                    ) : (
                      <RotateCcw size={16} color={coreColor('#047857', 'success')} />
                    )}
                  </TouchableOpacity>
                </View>
              </View>
            </SsfCard>
          )}

          {/* Custom / Combined General Categories */}
          {filteredCustomGenerals.map((category) => {
            const isConfirmingDelete = confirmDeleteId === category.id;
            return (
              <SsfCard key={category.id} className="mb-3 border border-core-success-soft-emerald-200 p-4">
                <View className="flex-row items-center justify-between gap-2">
                  <View className="flex-1">
                    <View className="flex-row flex-wrap items-center gap-2">
                      <Text className="font-poppins-bold text-base text-ssf-text">{category.name}</Text>
                      <View className="rounded-md bg-core-success-soft-emerald-100 px-2 py-0.5">
                        <Text className="font-poppins-bold text-[11px] text-core-success-emerald-800">
                          {category.code.toUpperCase()} · GENERAL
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
                      {getGeneralCategoryCoverageLabel(category, standardCategories)} · Order #{category.sort_order}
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
          })}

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
          ) : filteredStandardCategories.length === 0 && filteredCustomGenerals.length === 0 ? (
            <View className="items-center rounded-2xl border border-dashed border-ssf-border bg-core-surface-white p-8">
              <Plus size={26} color={ui.colors.textMuted} />
              <Text className="mt-2 font-poppins-bold text-sm text-ssf-text">
                {standardCategories.length === 0 && customGeneralCategories.length === 0
                  ? 'No custom categories yet'
                  : `No ${filterMode} categories`}
              </Text>
              <Text className="mt-1 text-center font-poppins text-xs text-ssf-text-muted">
                {standardCategories.length === 0 && customGeneralCategories.length === 0
                  ? 'Pick a Quick Starter Pack on the left (like LP / UP / HS / HSS) or add your first custom category.'
                  : 'Switch the filter above to view all categories.'}
              </Text>
            </View>
          ) : (
            filteredStandardCategories.map((category) => {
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
