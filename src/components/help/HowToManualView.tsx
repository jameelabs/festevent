import React, { useEffect, useMemo, useState } from 'react';
import {
  Modal,
  Platform,
  Pressable,
  ScrollView,
  Text,
  TextInput,
  TouchableOpacity,
  View,
  useWindowDimensions,
} from 'react-native';
import { useRouter } from 'expo-router';
import {
  ArrowRight,
  BookOpen,
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  Clock,
  Compass,
  ExternalLink,
  Film,
  Languages,
  Lightbulb,
  Link2,
  Play,
  Plus,
  Search,
  Sparkles,
  Trash2,
  Video,
  X,
} from 'lucide-react-native';
import { ui } from '@/constants/designSystem';
import { coreColor } from '@/constants/coreTheme';
import {
  DEFAULT_VIDEO_TUTORIALS,
  MANUAL_UI_COPY,
  USER_MANUAL_CHAPTERS,
  filterManualChapters,
  type ManualChapter,
  type ManualLanguage,
  type ManualRole,
  type VideoTutorialItem,
} from '@/data/userManualContent';
import { parseSafeVideoEmbed } from '@/core/utils/videoEmbed';
import { toggleToolTourMode } from '@/components/ui/RichTooltip';

const LANG_STORAGE_KEY = 'festevent-manual-lang-v1';

function videoStorageKey(tenantId?: string | null) {
  return `festevent-manual-videos-v1:${tenantId || 'default'}`;
}

interface StoredVideoState {
  overrides: Record<string, string>;
  custom: VideoTutorialItem[];
}

function readStoredLanguage(): ManualLanguage {
  if (Platform.OS !== 'web' || typeof window === 'undefined') return 'en';
  try {
    return window.localStorage.getItem(LANG_STORAGE_KEY) === 'ml' ? 'ml' : 'en';
  } catch {
    return 'en';
  }
}

function writeStoredLanguage(lang: ManualLanguage) {
  if (Platform.OS !== 'web' || typeof window === 'undefined') return;
  try {
    window.localStorage.setItem(LANG_STORAGE_KEY, lang);
  } catch {
    // Keep session preference.
  }
}

function readStoredVideos(tenantId?: string | null): StoredVideoState {
  if (Platform.OS !== 'web' || typeof window === 'undefined') {
    return { overrides: {}, custom: [] };
  }
  try {
    const raw = window.localStorage.getItem(videoStorageKey(tenantId));
    if (!raw) return { overrides: {}, custom: [] };
    const parsed = JSON.parse(raw);
    return {
      overrides: parsed && typeof parsed.overrides === 'object' ? parsed.overrides : {},
      custom: Array.isArray(parsed?.custom) ? parsed.custom : [],
    };
  } catch {
    return { overrides: {}, custom: [] };
  }
}

function writeStoredVideos(tenantId: string | null | undefined, state: StoredVideoState) {
  if (Platform.OS !== 'web' || typeof window === 'undefined') return;
  try {
    window.localStorage.setItem(videoStorageKey(tenantId), JSON.stringify(state));
  } catch {
    // Ignore storage quota errors.
  }
}

export interface HowToManualViewProps {
  portal?: 'admin' | 'team';
  tenantId?: string | null;
  initialSection?: string;
  initialTab?: 'guides' | 'videos';
  onClose?: () => void;
}

export function HowToManualView({
  portal = 'admin',
  tenantId,
  initialSection,
  initialTab = 'guides',
  onClose,
}: HowToManualViewProps) {
  const router = useRouter();
  const { width } = useWindowDimensions();
  const isWide = Platform.OS === 'web' && width >= 960;

  const [lang, setLang] = useState<ManualLanguage>(readStoredLanguage);
  const [activeTab, setActiveTab] = useState<'guides' | 'videos'>(initialTab);
  const [roleFilter, setRoleFilter] = useState<ManualRole>(portal === 'team' ? 'team' : 'all');
  const [search, setSearch] = useState('');
  const [selectedChapterId, setSelectedChapterId] = useState<string>(
    initialSection && USER_MANUAL_CHAPTERS.some((c) => c.id === initialSection)
      ? initialSection
      : portal === 'team'
        ? 'team-portal'
        : 'categories',
  );

  // Stored custom video links & overrides
  const [videoState, setVideoState] = useState<StoredVideoState>(() => readStoredVideos(tenantId));
  useEffect(() => {
    setVideoState(readStoredVideos(tenantId));
  }, [tenantId]);

  useEffect(() => {
    if (initialSection && USER_MANUAL_CHAPTERS.some((c) => c.id === initialSection)) {
      setSelectedChapterId(initialSection);
      setActiveTab('guides');
    }
  }, [initialSection]);

  const handleLanguageSwitch = (nextLang: ManualLanguage) => {
    setLang(nextLang);
    writeStoredLanguage(nextLang);
  };

  const filteredChapters = useMemo(
    () => filterManualChapters(USER_MANUAL_CHAPTERS, search, roleFilter),
    [search, roleFilter],
  );

  const selectedChapter: ManualChapter | null = useMemo(() => {
    if (filteredChapters.length === 0) return null;
    return filteredChapters.find((c) => c.id === selectedChapterId) ?? filteredChapters[0];
  }, [filteredChapters, selectedChapterId]);

  const allVideos = useMemo<VideoTutorialItem[]>(() => {
    const builtIns = DEFAULT_VIDEO_TUTORIALS.map((item) => ({
      ...item,
      videoUrl: videoState.overrides[item.id] ?? item.videoUrl,
    }));
    return [...builtIns, ...videoState.custom];
  }, [videoState]);

  const filteredVideos = useMemo(() => {
    const q = search.trim().toLowerCase();
    return allVideos.filter((video) => {
      if (roleFilter !== 'all' && video.role !== roleFilter) return false;
      if (!q) return true;
      const haystack = [
        video.title.en,
        video.title.ml,
        video.description.en,
        video.description.ml,
        ...video.topics.flatMap((t) => [t.en, t.ml]),
      ]
        .join(' ')
        .toLowerCase();
      return haystack.includes(q);
    });
  }, [allVideos, roleFilter, search]);

  // Video player & guided lesson modal state
  const [activeVideoModal, setActiveVideoModal] = useState<VideoTutorialItem | null>(null);
  const [lessonStepIndex, setLessonStepIndex] = useState(0);

  // Admin custom video add / attach modal state
  const [videoEditorOpen, setVideoEditorOpen] = useState(false);
  const [editingBuiltInId, setEditingBuiltInId] = useState<string | null>(null);
  const [draftTitleEn, setDraftTitleEn] = useState('');
  const [draftTitleMl, setDraftTitleMl] = useState('');
  const [draftDescEn, setDraftDescEn] = useState('');
  const [draftDescMl, setDraftDescMl] = useState('');
  const [draftDuration, setDraftDuration] = useState('03:00');
  const [draftRole, setDraftRole] = useState<'admin' | 'team'>('admin');
  const [draftVideoUrl, setDraftVideoUrl] = useState('');
  const [draftError, setDraftError] = useState<string | null>(null);

  const openAttachVideoForBuiltIn = (item: VideoTutorialItem) => {
    setEditingBuiltInId(item.id);
    setDraftTitleEn(item.title.en);
    setDraftTitleMl(item.title.ml);
    setDraftDescEn(item.description.en);
    setDraftDescMl(item.description.ml);
    setDraftDuration(item.duration);
    setDraftRole(item.role);
    setDraftVideoUrl(item.videoUrl || '');
    setDraftError(null);
    setVideoEditorOpen(true);
  };

  const openAddNewVideoModal = () => {
    setEditingBuiltInId(null);
    setDraftTitleEn('');
    setDraftTitleMl('');
    setDraftDescEn('');
    setDraftDescMl('');
    setDraftDuration('03:00');
    setDraftRole('admin');
    setDraftVideoUrl('');
    setDraftError(null);
    setVideoEditorOpen(true);
  };

  const handleSaveVideoLink = () => {
    const parsed = parseSafeVideoEmbed(draftVideoUrl);
    if (!parsed.ok) {
      setDraftError(parsed.error);
      return;
    }

    if (editingBuiltInId) {
      const nextState: StoredVideoState = {
        ...videoState,
        overrides: {
          ...videoState.overrides,
          [editingBuiltInId]: draftVideoUrl.trim(),
        },
      };
      setVideoState(nextState);
      writeStoredVideos(tenantId, nextState);
      setVideoEditorOpen(false);
      return;
    }

    if (!draftTitleEn.trim()) {
      setDraftError('Please enter a video title.');
      return;
    }

    const newItem: VideoTutorialItem = {
      id: `custom-${Date.now()}`,
      chapterId: 'getting-started',
      role: draftRole,
      duration: draftDuration.trim() || '03:00',
      title: {
        en: draftTitleEn.trim(),
        ml: draftTitleMl.trim() || draftTitleEn.trim(),
      },
      description: {
        en: draftDescEn.trim() || 'Custom festival training video.',
        ml: draftDescMl.trim() || draftDescEn.trim() || 'കസ്റ്റം ഫെസ്റ്റിവൽ ട്രെയിനിംഗ് വീഡിയോ.',
      },
      topics: [{ en: 'Custom Tutorial', ml: 'കസ്റ്റം ട്യൂട്ടോറിയൽ' }],
      videoUrl: draftVideoUrl.trim(),
      isCustom: true,
    };
    const nextState: StoredVideoState = {
      ...videoState,
      custom: [newItem, ...videoState.custom],
    };
    setVideoState(nextState);
    writeStoredVideos(tenantId, nextState);
    setVideoEditorOpen(false);
  };

  const handleRemoveCustomVideo = (id: string) => {
    const nextState: StoredVideoState = {
      ...videoState,
      custom: videoState.custom.filter((item) => item.id !== id),
    };
    setVideoState(nextState);
    writeStoredVideos(tenantId, nextState);
  };

  const handleOpenVideoModal = (item: VideoTutorialItem) => {
    setLessonStepIndex(0);
    setActiveVideoModal(item);
  };

  const activeVideoParsed = useMemo(() => {
    if (!activeVideoModal?.videoUrl) return null;
    const result = parseSafeVideoEmbed(activeVideoModal.videoUrl);
    return result.ok ? result : null;
  }, [activeVideoModal]);

  const activeVideoChapter = useMemo(() => {
    if (!activeVideoModal) return null;
    return USER_MANUAL_CHAPTERS.find((c) => c.id === activeVideoModal.chapterId) ?? null;
  }, [activeVideoModal]);

  const navigateToRoute = (route: string) => {
    if (onClose) onClose();
    router.push(route as any);
  };

  const relatedVideo = useMemo(() => {
    if (!selectedChapter) return null;
    return allVideos.find((v) => v.chapterId === selectedChapter.id) ?? null;
  }, [selectedChapter, allVideos]);

  return (
    <ScrollView
      className="flex-1 bg-ssf-bg"
      contentContainerStyle={{
        padding: isWide ? 28 : 16,
        paddingBottom: 96,
        maxWidth: 1180,
        width: '100%',
        alignSelf: 'center',
      }}
    >
      {/* Top Header with Bilingual EN / മലയാളം Switch */}
      <View className="mb-5 rounded-2xl border border-ssf-border bg-core-surface-white p-5">
        <View className="flex-row flex-wrap items-start justify-between gap-4">
          <View className="flex-1 min-w-[240px]">
            <View className="flex-row items-center gap-2">
              <View className="h-9 w-9 items-center justify-center rounded-xl bg-core-success-soft-emerald-50">
                <BookOpen size={18} color={ui.colors.primary} />
              </View>
              <Text className="font-poppins-bold text-xl text-ssf-text">
                {MANUAL_UI_COPY.pageTitle[lang]}
              </Text>
            </View>
            <Text className="mt-2 font-poppins text-sm leading-6 text-ssf-text-muted">
              {MANUAL_UI_COPY.pageSubtitle[lang]}
            </Text>
          </View>

          <View className="flex-row flex-wrap items-center gap-2.5">
            {/* Prominent English / മലയാളം Toggle Switch */}
            <View
              accessibilityRole="radiogroup"
              accessibilityLabel="Manual Language Switch"
              className="flex-row items-center rounded-xl border border-ssf-border bg-ssf-bg p-1"
            >
              <View className="px-2">
                <Languages size={15} color={ui.colors.textMuted} />
              </View>
              <Pressable
                accessibilityRole="radio"
                accessibilityState={{ checked: lang === 'en' }}
                onPress={() => handleLanguageSwitch('en')}
                className={`rounded-lg px-3 py-1.5 ${
                  lang === 'en' ? 'bg-core-surface-white' : ''
                }`}
                style={lang === 'en' ? ui.shadow : undefined}
              >
                <Text
                  className={`font-poppins-bold text-xs ${
                    lang === 'en' ? 'text-ssf-text' : 'text-ssf-text-muted'
                  }`}
                >
                  English
                </Text>
              </Pressable>
              <Pressable
                accessibilityRole="radio"
                accessibilityState={{ checked: lang === 'ml' }}
                onPress={() => handleLanguageSwitch('ml')}
                className={`rounded-lg px-3 py-1.5 ${
                  lang === 'ml' ? 'bg-core-surface-white' : ''
                }`}
                style={lang === 'ml' ? ui.shadow : undefined}
              >
                <Text
                  className={`font-poppins-bold text-xs ${
                    lang === 'ml' ? 'text-ssf-text' : 'text-ssf-text-muted'
                  }`}
                >
                  മലയാളം
                </Text>
              </Pressable>
            </View>

            {Platform.OS === 'web' && (
              <TouchableOpacity
                onPress={() => {
                  if (onClose) onClose();
                  toggleToolTourMode();
                }}
                className="flex-row items-center rounded-xl border border-ssf-border bg-core-surface-white px-3.5 py-2"
              >
                <Compass size={15} color={ui.colors.primary} />
                <Text className="ml-1.5 font-poppins-bold text-xs text-ssf-text">
                  {MANUAL_UI_COPY.startTourButton[lang]}
                </Text>
              </TouchableOpacity>
            )}

            {onClose && (
              <TouchableOpacity
                onPress={onClose}
                accessibilityLabel="Close How To Manual"
                className="h-9 w-9 items-center justify-center rounded-xl border border-ssf-border bg-core-surface-white"
              >
                <X size={18} color={ui.colors.textMuted} />
              </TouchableOpacity>
            )}
          </View>
        </View>

        {/* Search + Tabs + Role Filter Bar */}
        <View className="mt-4 flex-row flex-wrap items-center justify-between gap-3 border-t border-ssf-border pt-4">
          {/* Primary Tabs: User Manual vs Video Tutorials */}
          <View className="flex-row rounded-xl border border-ssf-border bg-ssf-bg p-1">
            <Pressable
              onPress={() => setActiveTab('guides')}
              className={`flex-row items-center rounded-lg px-3.5 py-2 ${
                activeTab === 'guides' ? 'bg-core-surface-white' : ''
              }`}
              style={activeTab === 'guides' ? ui.shadow : undefined}
            >
              <BookOpen
                size={15}
                color={activeTab === 'guides' ? ui.colors.primary : ui.colors.textMuted}
              />
              <Text
                className={`ml-1.5 font-poppins-bold text-xs ${
                  activeTab === 'guides' ? 'text-ssf-text' : 'text-ssf-text-muted'
                }`}
              >
                {MANUAL_UI_COPY.guidesTab[lang]} ({USER_MANUAL_CHAPTERS.length})
              </Text>
            </Pressable>

            <Pressable
              onPress={() => setActiveTab('videos')}
              className={`flex-row items-center rounded-lg px-3.5 py-2 ${
                activeTab === 'videos' ? 'bg-core-surface-white' : ''
              }`}
              style={activeTab === 'videos' ? ui.shadow : undefined}
            >
              <Video
                size={15}
                color={activeTab === 'videos' ? ui.colors.primary : ui.colors.textMuted}
              />
              <Text
                className={`ml-1.5 font-poppins-bold text-xs ${
                  activeTab === 'videos' ? 'text-ssf-text' : 'text-ssf-text-muted'
                }`}
              >
                {MANUAL_UI_COPY.videosTab[lang]} ({allVideos.length})
              </Text>
            </Pressable>
          </View>

          {/* Search Input */}
          <View className="min-w-[220px] flex-1 flex-row items-center rounded-xl border border-ssf-border bg-ssf-bg px-3 py-2">
            <Search size={15} color={ui.colors.textMuted} />
            <TextInput
              value={search}
              onChangeText={setSearch}
              placeholder={MANUAL_UI_COPY.searchPlaceholder[lang]}
              placeholderTextColor={ui.colors.textMuted}
              className="ml-2 flex-1 font-poppins text-xs text-ssf-text"
            />
            {search.length > 0 && (
              <TouchableOpacity onPress={() => setSearch('')} accessibilityLabel="Clear search">
                <X size={14} color={ui.colors.textMuted} />
              </TouchableOpacity>
            )}
          </View>

          {/* Role Filter */}
          {portal === 'admin' && (
            <View className="flex-row items-center gap-1.5">
              {(
                [
                  { id: 'all', label: MANUAL_UI_COPY.allRoles[lang] },
                  { id: 'admin', label: MANUAL_UI_COPY.adminRole[lang] },
                  { id: 'team', label: MANUAL_UI_COPY.teamRole[lang] },
                ] as const
              ).map((option) => (
                <Pressable
                  key={option.id}
                  onPress={() => setRoleFilter(option.id)}
                  className={`rounded-lg border px-2.5 py-1.5 ${
                    roleFilter === option.id
                      ? 'border-core-success-emerald-700 bg-core-success-soft-emerald-50'
                      : 'border-ssf-border bg-core-surface-white'
                  }`}
                >
                  <Text
                    className={`font-poppins-bold text-[11px] ${
                      roleFilter === option.id ? 'text-core-success-emerald-800' : 'text-ssf-text-muted'
                    }`}
                  >
                    {option.label}
                  </Text>
                </Pressable>
              ))}
            </View>
          )}
        </View>
      </View>

      {/* TAB 1: BILINGUAL USER MANUAL */}
      {activeTab === 'guides' && (
        filteredChapters.length === 0 ? (
          <View className="items-center rounded-2xl border border-dashed border-ssf-border bg-core-surface-white p-10">
            <Search size={28} color={ui.colors.textMuted} />
            <Text className="mt-3 font-poppins-bold text-base text-ssf-text">
              {MANUAL_UI_COPY.noResultsTitle[lang]}
            </Text>
            <Text className="mt-1 text-center font-poppins text-xs text-ssf-text-muted">
              {MANUAL_UI_COPY.noResultsBody[lang]}
            </Text>
          </View>
        ) : (
          <View className={isWide ? 'flex-row items-start gap-5' : 'gap-4'}>
            {/* Chapter Outline List */}
            <View className={isWide ? 'w-[310px]' : 'w-full'}>
              <View className="rounded-2xl border border-ssf-border bg-core-surface-white p-3">
                {filteredChapters.map((chapter) => {
                  const isSelected = selectedChapter?.id === chapter.id;
                  return (
                    <TouchableOpacity
                      key={chapter.id}
                      onPress={() => setSelectedChapterId(chapter.id)}
                      className={`mb-1.5 rounded-xl border p-3 ${
                        isSelected
                          ? 'border-core-success-soft-emerald-300 bg-core-success-soft-emerald-50'
                          : 'border-transparent bg-transparent'
                      }`}
                    >
                      <View className="flex-row items-center justify-between gap-2">
                        <Text
                          className={`font-poppins-bold text-[11px] ${
                            isSelected ? 'text-core-success-emerald-800' : 'text-ssf-text-muted'
                          }`}
                        >
                          {String(chapter.order).padStart(2, '0')} · {chapter.badge[lang]}
                        </Text>
                        <View className="flex-row items-center gap-1">
                          <Clock size={11} color={ui.colors.textMuted} />
                          <Text className="font-poppins text-[10px] text-ssf-text-muted">
                            {chapter.readMinutes}m
                          </Text>
                        </View>
                      </View>
                      <Text
                        className={`mt-1 font-poppins-bold text-xs leading-5 ${
                          isSelected ? 'text-ssf-text' : 'text-ssf-text'
                        }`}
                        numberOfLines={2}
                      >
                        {chapter.title[lang]}
                      </Text>
                    </TouchableOpacity>
                  );
                })}
              </View>
            </View>

            {/* Selected Chapter Detail View */}
            {selectedChapter && (
              <View className="flex-1 rounded-2xl border border-ssf-border bg-core-surface-white p-6">
                <View className="flex-row flex-wrap items-start justify-between gap-3 border-b border-ssf-border pb-4">
                  <View className="flex-1 min-w-[220px]">
                    <View className="flex-row items-center gap-2">
                      <View className="rounded-md bg-core-success-soft-emerald-100 px-2.5 py-0.5">
                        <Text className="font-poppins-bold text-[11px] text-core-success-emerald-800">
                          {selectedChapter.badge[lang]}
                        </Text>
                      </View>
                      <Text className="font-poppins text-xs text-ssf-text-muted">
                        {selectedChapter.readMinutes} min read
                      </Text>
                    </View>
                    <Text className="mt-2 font-poppins-bold text-xl leading-8 text-ssf-text">
                      {selectedChapter.title[lang]}
                    </Text>
                    <Text className="mt-1 font-poppins text-sm leading-6 text-ssf-text-muted">
                      {selectedChapter.summary[lang]}
                    </Text>
                  </View>

                  {portal === 'admin' && selectedChapter.actionRoute && selectedChapter.actionLabel && (
                    <TouchableOpacity
                      onPress={() => navigateToRoute(selectedChapter.actionRoute!)}
                      className="flex-row items-center rounded-xl bg-core-success-emerald-700 px-4 py-2.5"
                    >
                      <Text className="font-poppins-bold text-xs text-white">
                        {selectedChapter.actionLabel[lang]}
                      </Text>
                      <ArrowRight size={14} color="#FFFFFF" style={{ marginLeft: 6 }} />
                    </TouchableOpacity>
                  )}
                </View>

                {/* Numbered Steps */}
                <Text className="mb-3 mt-5 font-poppins-bold text-xs uppercase tracking-wider text-ssf-text-muted">
                  {MANUAL_UI_COPY.stepsHeading[lang]}
                </Text>

                <View className="gap-3">
                  {selectedChapter.steps.map((step, index) => (
                    <View
                      key={`${selectedChapter.id}-step-${index}`}
                      className="flex-row items-start rounded-xl border border-ssf-border bg-ssf-bg p-4"
                    >
                      <View className="mr-3 mt-0.5 h-6 w-6 items-center justify-center rounded-full bg-core-surface-white border border-ssf-border">
                        <CheckCircle2 size={14} color={coreColor('#047857', 'success')} />
                      </View>
                      <View className="flex-1">
                        <Text className="font-poppins-bold text-sm leading-6 text-ssf-text">
                          {step.title[lang]}
                        </Text>
                        <Text className="mt-1 font-poppins text-xs leading-6 text-ssf-text-muted">
                          {step.description[lang]}
                        </Text>
                      </View>
                    </View>
                  ))}
                </View>

                {/* Pro Tip Callout */}
                <View className="mt-5 flex-row items-start rounded-xl border border-amber-200 bg-amber-50 p-4">
                  <Lightbulb size={18} color="#B45309" style={{ marginTop: 2 }} />
                  <View className="ml-3 flex-1">
                    <Text className="font-poppins-bold text-xs text-amber-900">
                      {MANUAL_UI_COPY.proTipLabel[lang]}
                    </Text>
                    <Text className="mt-1 font-poppins text-xs leading-5 text-amber-900">
                      {selectedChapter.proTip[lang]}
                    </Text>
                  </View>
                </View>

                {/* Related Video Tutorial Banner */}
                {relatedVideo && (
                  <View className="mt-5 flex-row flex-wrap items-center justify-between gap-3 rounded-xl border border-ssf-border bg-ssf-bg p-4">
                    <View className="flex-1 flex-row items-center gap-3 min-w-[220px]">
                      <View className="h-11 w-11 items-center justify-center rounded-xl bg-core-surface-white border border-ssf-border">
                        <Play size={18} color={ui.colors.primary} />
                      </View>
                      <View className="flex-1">
                        <Text className="font-poppins-bold text-xs text-ssf-text">
                          {relatedVideo.title[lang]}
                        </Text>
                        <Text className="mt-0.5 font-poppins text-[11px] text-ssf-text-muted">
                          {relatedVideo.duration} · {relatedVideo.videoUrl ? (lang === 'ml' ? 'വീഡിയോ തയ്യാർ' : 'Video ready') : (lang === 'ml' ? 'ഇന്ററാക്ടീവ് പാഠം' : 'Interactive guided walkthrough')}
                        </Text>
                      </View>
                    </View>
                    <TouchableOpacity
                      onPress={() => handleOpenVideoModal(relatedVideo)}
                      className="flex-row items-center rounded-xl border border-ssf-border bg-core-surface-white px-3.5 py-2"
                    >
                      <Play size={13} color={ui.colors.primary} />
                      <Text className="ml-1.5 font-poppins-bold text-xs text-ssf-text">
                        {relatedVideo.videoUrl
                          ? MANUAL_UI_COPY.watchTutorial[lang]
                          : MANUAL_UI_COPY.openInteractiveWalkthrough[lang]}
                      </Text>
                    </TouchableOpacity>
                  </View>
                )}
              </View>
            )}
          </View>
        )
      )}

      {/* TAB 2: VIDEO TUTORIALS */}
      {activeTab === 'videos' && (
        <View>
          {portal === 'admin' && (
            <View className="mb-4 flex-row flex-wrap items-center justify-between gap-3 rounded-2xl border border-ssf-border bg-core-surface-white p-4">
              <View className="flex-1 min-w-[220px]">
                <Text className="font-poppins-bold text-sm text-ssf-text">
                  {lang === 'ml' ? 'വീഡിയോ ട്യൂട്ടോറിയൽ ലൈബ്രറി' : 'Video Tutorial Library'}
                </Text>
                <Text className="mt-0.5 font-poppins text-xs text-ssf-text-muted">
                  {lang === 'ml'
                    ? 'നിങ്ങളുടെ സ്വന്തം YouTube / Vimeo / MP4 മലയാളം അല്ലെങ്കിൽ ഇംഗ്ലീഷ് വീഡിയോ ലിങ്കുകൾ ചേർക്കാം.'
                    : 'Watch guided lessons or attach your organization’s own YouTube, Vimeo, or MP4 walkthrough videos for volunteers.'}
                </Text>
              </View>
              <TouchableOpacity
                onPress={openAddNewVideoModal}
                className="flex-row items-center rounded-xl bg-core-success-emerald-700 px-4 py-2.5"
              >
                <Plus size={15} color="#FFFFFF" />
                <Text className="ml-1.5 font-poppins-bold text-xs text-white">
                  {MANUAL_UI_COPY.addCustomVideo[lang]}
                </Text>
              </TouchableOpacity>
            </View>
          )}

          <View className="flex-row flex-wrap gap-4">
            {filteredVideos.map((video) => {
              const parsed = video.videoUrl ? parseSafeVideoEmbed(video.videoUrl) : null;
              const hasRealVideo = Boolean(parsed && parsed.ok);

              return (
                <View
                  key={video.id}
                  style={{ width: isWide ? '48.8%' : '100%' }}
                  className="overflow-hidden rounded-2xl border border-ssf-border bg-core-surface-white"
                >
                  {/* Video Preview Header */}
                  <Pressable
                    onPress={() => handleOpenVideoModal(video)}
                    className="relative h-40 items-center justify-center bg-slate-900 p-4"
                  >
                    <View className="h-14 w-14 items-center justify-center rounded-full bg-white/95">
                      <Play size={22} color="#0F172A" style={{ marginLeft: 2 }} />
                    </View>
                    <View className="absolute left-3 top-3 rounded-lg bg-black/65 px-2.5 py-1">
                      <Text className="font-poppins-bold text-[10px] text-white">
                        {hasRealVideo
                          ? parsed && parsed.ok
                            ? parsed.provider.toUpperCase()
                            : 'VIDEO'
                          : lang === 'ml'
                            ? 'ഇന്ററാക്ടീവ് പാഠം'
                            : 'GUIDED LESSON'}
                      </Text>
                    </View>
                    <View className="absolute bottom-3 right-3 rounded-lg bg-black/75 px-2 py-0.5">
                      <Text className="font-poppins-bold text-[11px] text-white">{video.duration}</Text>
                    </View>
                  </Pressable>

                  {/* Card Body */}
                  <View className="p-4">
                    <Text className="font-poppins-bold text-base leading-6 text-ssf-text">
                      {video.title[lang]}
                    </Text>
                    <Text className="mt-1 font-poppins text-xs leading-5 text-ssf-text-muted">
                      {video.description[lang]}
                    </Text>

                    <View className="mt-3 flex-row flex-wrap gap-1.5">
                      {video.topics.map((topic, idx) => (
                        <View key={`${video.id}-topic-${idx}`} className="rounded-md bg-ssf-bg px-2 py-1">
                          <Text className="font-poppins text-[10px] text-ssf-text-muted">{topic[lang]}</Text>
                        </View>
                      ))}
                    </View>

                    <View className="mt-4 flex-row flex-wrap items-center justify-between gap-2 border-t border-ssf-border pt-3">
                      <TouchableOpacity
                        onPress={() => handleOpenVideoModal(video)}
                        className="flex-row items-center rounded-xl bg-core-success-emerald-700 px-3.5 py-2"
                      >
                        <Play size={13} color="#FFFFFF" />
                        <Text className="ml-1.5 font-poppins-bold text-xs text-white">
                          {hasRealVideo
                            ? MANUAL_UI_COPY.watchTutorial[lang]
                            : MANUAL_UI_COPY.openInteractiveWalkthrough[lang]}
                        </Text>
                      </TouchableOpacity>

                      <View className="flex-row items-center gap-1.5">
                        {portal === 'admin' && !video.isCustom && (
                          <TouchableOpacity
                            onPress={() => openAttachVideoForBuiltIn(video)}
                            className="flex-row items-center rounded-xl border border-ssf-border px-2.5 py-2"
                          >
                            <Link2 size={13} color={ui.colors.textMuted} />
                            <Text className="ml-1 font-poppins-bold text-[11px] text-ssf-text-muted">
                              {hasRealVideo
                                ? lang === 'ml'
                                  ? 'ലിങ്ക് മാറ്റുക'
                                  : 'Edit Link'
                                : lang === 'ml'
                                  ? 'വീഡിയോ ലിങ്ക് ചേർക്കുക'
                                  : 'Attach Video'}
                            </Text>
                          </TouchableOpacity>
                        )}
                        {portal === 'admin' && video.isCustom && (
                          <TouchableOpacity
                            onPress={() => handleRemoveCustomVideo(video.id)}
                            accessibilityLabel="Remove custom video"
                            className="rounded-xl border border-ssf-border p-2"
                          >
                            <Trash2 size={14} color={ui.colors.destructive} />
                          </TouchableOpacity>
                        )}
                      </View>
                    </View>
                  </View>
                </View>
              );
            })}
          </View>
        </View>
      )}

      {/* EMBEDDED VIDEO PLAYER / INTERACTIVE LESSON MODAL */}
      <Modal
        visible={!!activeVideoModal}
        transparent
        animationType="fade"
        onRequestClose={() => setActiveVideoModal(null)}
      >
        <View className="flex-1 items-center justify-center bg-black/60 p-4">
          <View className="max-h-[90%] w-full max-w-[820px] overflow-hidden rounded-2xl border border-ssf-border bg-core-surface-white">
            {/* Modal Header */}
            <View className="flex-row items-center justify-between border-b border-ssf-border px-5 py-4">
              <View className="flex-1 pr-3">
                <Text className="font-poppins-bold text-base text-ssf-text">
                  {activeVideoModal?.title[lang]}
                </Text>
                <Text className="mt-0.5 font-poppins text-xs text-ssf-text-muted">
                  {activeVideoModal?.duration} · {lang === 'ml' ? 'മലയാളം / English' : 'English / മലയാളം'}
                </Text>
              </View>
              <View className="flex-row items-center gap-2">
                <Pressable
                  onPress={() => handleLanguageSwitch(lang === 'en' ? 'ml' : 'en')}
                  className="rounded-lg border border-ssf-border px-2.5 py-1.5"
                >
                  <Text className="font-poppins-bold text-xs text-ssf-text">
                    {lang === 'en' ? 'മലയാളം' : 'English'}
                  </Text>
                </Pressable>
                <TouchableOpacity
                  onPress={() => setActiveVideoModal(null)}
                  accessibilityLabel="Close tutorial modal"
                  className="rounded-lg p-1.5"
                >
                  <X size={20} color={ui.colors.textMuted} />
                </TouchableOpacity>
              </View>
            </View>

            <ScrollView contentContainerStyle={{ padding: 20 }}>
              {activeVideoParsed && Platform.OS === 'web' ? (
                <View>
                  {activeVideoParsed.provider === 'direct' ? (
                    <View className="overflow-hidden rounded-xl bg-black">
                      {React.createElement('video', {
                        src: activeVideoParsed.embedUrl,
                        controls: true,
                        style: { width: '100%', maxHeight: 420, display: 'block' },
                      })}
                    </View>
                  ) : (
                    <View
                      className="overflow-hidden rounded-xl bg-black"
                      style={{ width: '100%', aspectRatio: 16 / 9 }}
                    >
                      {React.createElement('iframe', {
                        src: activeVideoParsed.embedUrl,
                        title: activeVideoModal?.title.en || 'Tutorial Video',
                        allow:
                          'accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture; fullscreen',
                        allowFullScreen: true,
                        style: { width: '100%', height: '100%', border: '0' },
                      })}
                    </View>
                  )}
                  <Text className="mt-4 font-poppins text-xs leading-6 text-ssf-text-muted">
                    {activeVideoModal?.description[lang]}
                  </Text>
                </View>
              ) : activeVideoChapter ? (
                /* Interactive Step-by-Step Visual Lesson Player when no external URL is attached yet */
                <View>
                  <View className="rounded-2xl border border-core-success-soft-emerald-200 bg-core-success-soft-emerald-50 p-5">
                    <View className="flex-row items-center justify-between">
                      <View className="flex-row items-center gap-2">
                        <Sparkles size={16} color={coreColor('#047857', 'success')} />
                        <Text className="font-poppins-bold text-xs text-core-success-emerald-800">
                          {lang === 'ml'
                            ? `ഘട്ടം ${lessonStepIndex + 1} / ${activeVideoChapter.steps.length}`
                            : `Step ${lessonStepIndex + 1} of ${activeVideoChapter.steps.length}`}
                        </Text>
                      </View>
                      <Text className="font-poppins text-[11px] text-core-success-emerald-800">
                        {activeVideoChapter.badge[lang]}
                      </Text>
                    </View>

                    {/* Progress Dots */}
                    <View className="mt-3 flex-row gap-1.5">
                      {activeVideoChapter.steps.map((_, idx) => (
                        <View
                          key={`progress-${idx}`}
                          className={`h-1.5 flex-1 rounded-full ${
                            idx <= lessonStepIndex ? 'bg-core-success-emerald-700' : 'bg-core-success-soft-emerald-200'
                          }`}
                        />
                      ))}
                    </View>

                    <Text className="mt-5 font-poppins-bold text-lg leading-7 text-ssf-text">
                      {activeVideoChapter.steps[lessonStepIndex]?.title[lang]}
                    </Text>
                    <Text className="mt-2 font-poppins text-sm leading-6 text-ssf-text">
                      {activeVideoChapter.steps[lessonStepIndex]?.description[lang]}
                    </Text>

                    <View className="mt-5 flex-row items-center justify-between gap-2">
                      <TouchableOpacity
                        disabled={lessonStepIndex === 0}
                        onPress={() => setLessonStepIndex((i) => Math.max(0, i - 1))}
                        className={`flex-row items-center rounded-xl border border-ssf-border bg-core-surface-white px-3.5 py-2 ${
                          lessonStepIndex === 0 ? 'opacity-40' : ''
                        }`}
                      >
                        <ChevronLeft size={15} color={ui.colors.text} />
                        <Text className="ml-1 font-poppins-bold text-xs text-ssf-text">
                          {lang === 'ml' ? 'മുമ്പത്തേത്' : 'Previous'}
                        </Text>
                      </TouchableOpacity>

                      {lessonStepIndex < activeVideoChapter.steps.length - 1 ? (
                        <TouchableOpacity
                          onPress={() =>
                            setLessonStepIndex((i) => Math.min(activeVideoChapter.steps.length - 1, i + 1))
                          }
                          className="flex-row items-center rounded-xl bg-core-success-emerald-700 px-4 py-2"
                        >
                          <Text className="mr-1 font-poppins-bold text-xs text-white">
                            {lang === 'ml' ? 'അടുത്ത ഘട്ടം' : 'Next Step'}
                          </Text>
                          <ChevronRight size={15} color="#FFFFFF" />
                        </TouchableOpacity>
                      ) : portal === 'admin' && activeVideoChapter.actionRoute ? (
                        <TouchableOpacity
                          onPress={() => {
                            const target = activeVideoChapter.actionRoute!;
                            setActiveVideoModal(null);
                            navigateToRoute(target);
                          }}
                          className="flex-row items-center rounded-xl bg-core-success-emerald-700 px-4 py-2"
                        >
                          <Text className="mr-1 font-poppins-bold text-xs text-white">
                            {activeVideoChapter.actionLabel?.[lang] || 'Open Screen'}
                          </Text>
                          <ExternalLink size={14} color="#FFFFFF" />
                        </TouchableOpacity>
                      ) : (
                        <TouchableOpacity
                          onPress={() => setActiveVideoModal(null)}
                          className="rounded-xl bg-core-success-emerald-700 px-4 py-2"
                        >
                          <Text className="font-poppins-bold text-xs text-white">
                            {lang === 'ml' ? 'പൂർത്തിയായി' : 'Done'}
                          </Text>
                        </TouchableOpacity>
                      )}
                    </View>
                  </View>

                  {portal === 'admin' && activeVideoModal && (
                    <View className="mt-4 flex-row flex-wrap items-center justify-between gap-2 rounded-xl border border-ssf-border bg-ssf-bg p-3.5">
                      <View className="flex-1 flex-row items-center gap-2 min-w-[200px]">
                        <Film size={15} color={ui.colors.textMuted} />
                        <Text className="flex-1 font-poppins text-xs text-ssf-text-muted">
                          {lang === 'ml'
                            ? 'നിങ്ങളുടെ YouTube / Vimeo വീഡിയോ ഉണ്ടോ? ഇവിടെ ലിങ്ക് ചേർക്കാം.'
                            : 'Have your own YouTube or Vimeo walkthrough? Attach it directly to this lesson.'}
                        </Text>
                      </View>
                      <TouchableOpacity
                        onPress={() => {
                          const target = activeVideoModal;
                          setActiveVideoModal(null);
                          openAttachVideoForBuiltIn(target);
                        }}
                        className="rounded-lg border border-ssf-border bg-core-surface-white px-3 py-1.5"
                      >
                        <Text className="font-poppins-bold text-xs text-ssf-text">
                          {lang === 'ml' ? 'വീഡിയോ ലിങ്ക് ചേർക്കുക' : 'Attach Video URL'}
                        </Text>
                      </TouchableOpacity>
                    </View>
                  )}
                </View>
              ) : (
                <Text className="font-poppins text-sm text-ssf-text-muted">
                  {activeVideoModal?.description[lang]}
                </Text>
              )}
            </ScrollView>
          </View>
        </View>
      </Modal>

      {/* ADMIN ADD / ATTACH VIDEO MODAL */}
      <Modal
        visible={videoEditorOpen}
        transparent
        animationType="fade"
        onRequestClose={() => setVideoEditorOpen(false)}
      >
        <View className="flex-1 items-center justify-center bg-black/60 p-4">
          <View className="max-h-[90%] w-full max-w-[540px] rounded-2xl border border-ssf-border bg-core-surface-white p-5">
            <View className="mb-3 flex-row items-center justify-between">
              <Text className="font-poppins-bold text-base text-ssf-text">
                {editingBuiltInId
                  ? lang === 'ml'
                    ? 'ട്യൂട്ടോറിയൽ വീഡിയോ ലിങ്ക് ചേർക്കുക'
                    : 'Attach Tutorial Video Link'
                  : lang === 'ml'
                    ? 'പുതിയ വീഡിയോ ട്യൂട്ടോറിയൽ ചേർക്കുക'
                    : 'Add Custom Tutorial Video'}
              </Text>
              <TouchableOpacity onPress={() => setVideoEditorOpen(false)} className="p-1">
                <X size={18} color={ui.colors.textMuted} />
              </TouchableOpacity>
            </View>

            <ScrollView>
              <Text className="mb-1 font-poppins-bold text-xs text-ssf-text">
                Video URL (YouTube, Vimeo, or HTTPS MP4) *
              </Text>
              <TextInput
                value={draftVideoUrl}
                onChangeText={(value) => {
                  setDraftVideoUrl(value);
                  setDraftError(null);
                }}
                autoCapitalize="none"
                placeholder="https://www.youtube.com/watch?v=..."
                placeholderTextColor={ui.colors.textMuted}
                className="mb-3 rounded-xl border border-ssf-border bg-ssf-bg p-3 font-poppins text-xs text-ssf-text"
              />

              {!editingBuiltInId && (
                <>
                  <Text className="mb-1 font-poppins-bold text-xs text-ssf-text">Title (English) *</Text>
                  <TextInput
                    value={draftTitleEn}
                    onChangeText={setDraftTitleEn}
                    placeholder="e.g. How to Setup Stage Check-in"
                    placeholderTextColor={ui.colors.textMuted}
                    className="mb-3 rounded-xl border border-ssf-border bg-ssf-bg p-3 font-poppins text-xs text-ssf-text"
                  />

                  <Text className="mb-1 font-poppins-bold text-xs text-ssf-text">Title (മലയാളം — optional)</Text>
                  <TextInput
                    value={draftTitleMl}
                    onChangeText={setDraftTitleMl}
                    placeholder="ഉദാ: സ്റ്റേജ് ചെക്ക്-ഇൻ ചെയ്യുന്ന വിധം"
                    placeholderTextColor={ui.colors.textMuted}
                    className="mb-3 rounded-xl border border-ssf-border bg-ssf-bg p-3 font-poppins text-xs text-ssf-text"
                  />

                  <Text className="mb-1 font-poppins-bold text-xs text-ssf-text">Description (English)</Text>
                  <TextInput
                    value={draftDescEn}
                    onChangeText={setDraftDescEn}
                    placeholder="Short explanation of what this video covers"
                    placeholderTextColor={ui.colors.textMuted}
                    className="mb-3 rounded-xl border border-ssf-border bg-ssf-bg p-3 font-poppins text-xs text-ssf-text"
                  />

                  <Text className="mb-1 font-poppins-bold text-xs text-ssf-text">Description (മലയാളം — optional)</Text>
                  <TextInput
                    value={draftDescMl}
                    onChangeText={setDraftDescMl}
                    placeholder="വീഡിയോയുടെ ചെറിയ വിവരണം"
                    placeholderTextColor={ui.colors.textMuted}
                    className="mb-3 rounded-xl border border-ssf-border bg-ssf-bg p-3 font-poppins text-xs text-ssf-text"
                  />

                  <View className="mb-3 flex-row gap-3">
                    <View className="flex-1">
                      <Text className="mb-1 font-poppins-bold text-xs text-ssf-text">Duration</Text>
                      <TextInput
                        value={draftDuration}
                        onChangeText={setDraftDuration}
                        placeholder="03:30"
                        placeholderTextColor={ui.colors.textMuted}
                        className="rounded-xl border border-ssf-border bg-ssf-bg p-3 font-poppins text-xs text-ssf-text"
                      />
                    </View>
                    <View className="flex-1">
                      <Text className="mb-1 font-poppins-bold text-xs text-ssf-text">Audience</Text>
                      <View className="flex-row gap-1.5 pt-1">
                        {(['admin', 'team'] as const).map((r) => (
                          <Pressable
                            key={r}
                            onPress={() => setDraftRole(r)}
                            className={`flex-1 items-center rounded-xl border py-2.5 ${
                              draftRole === r
                                ? 'border-core-success-emerald-700 bg-core-success-soft-emerald-50'
                                : 'border-ssf-border bg-ssf-bg'
                            }`}
                          >
                            <Text className="font-poppins-bold text-xs capitalize text-ssf-text">{r}</Text>
                          </Pressable>
                        ))}
                      </View>
                    </View>
                  </View>
                </>
              )}

              {draftError && (
                <View className="mb-3 rounded-xl border border-core-danger-red-200 bg-core-danger-red-50 p-3">
                  <Text className="font-poppins text-xs text-core-danger-red-700">{draftError}</Text>
                </View>
              )}

              <View className="mt-2 flex-row justify-end gap-2">
                <TouchableOpacity
                  onPress={() => setVideoEditorOpen(false)}
                  className="rounded-xl border border-ssf-border px-4 py-2.5"
                >
                  <Text className="font-poppins-bold text-xs text-ssf-text-muted">Cancel</Text>
                </TouchableOpacity>
                <TouchableOpacity
                  onPress={handleSaveVideoLink}
                  className="rounded-xl bg-core-success-emerald-700 px-4 py-2.5"
                >
                  <Text className="font-poppins-bold text-xs text-white">Save Video</Text>
                </TouchableOpacity>
              </View>
            </ScrollView>
          </View>
        </View>
      </Modal>
    </ScrollView>
  );
}
