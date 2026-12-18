import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  Animated,
  Easing,
  Image,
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
  Check,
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
  Maximize2,
  Pause,
  Play,
  Plus,
  RotateCcw,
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
  MANUAL_CATEGORIES,
  MANUAL_UI_COPY,
  USER_MANUAL_CHAPTERS,
  filterManualChapters,
  type ManualCategory,
  type ManualChapter,
  type ManualLanguage,
  type ManualRole,
  type VideoTutorialItem,
} from '@/data/userManualContent';
import { parseSafeVideoEmbed } from '@/core/utils/videoEmbed';
import { toggleToolTourMode } from '@/components/ui/RichTooltip';

const LANG_STORAGE_KEY = 'festevent-manual-lang-v1';
const COMPLETED_STORAGE_KEY = 'festevent-manual-completed-v2';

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

function readCompletedIds(): string[] {
  if (Platform.OS !== 'web' || typeof window === 'undefined') return [];
  try {
    const raw = window.localStorage.getItem(COMPLETED_STORAGE_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed.filter((id) => typeof id === 'string') : [];
  } catch {
    return [];
  }
}

function writeCompletedIds(ids: string[]) {
  if (Platform.OS !== 'web' || typeof window === 'undefined') return;
  try {
    window.localStorage.setItem(COMPLETED_STORAGE_KEY, JSON.stringify(ids));
  } catch {
    // Ignore storage quota errors.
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

interface UserFlowWalkthroughPlayerProps {
  chapter: ManualChapter;
  lang: ManualLanguage;
  autoStart?: boolean;
  onZoomScreenshot?: (url: string, caption: string) => void;
  attachedVideoUrl?: string;
  onOpenAttachedVideo?: () => void;
}

function UserFlowWalkthroughPlayer({
  chapter,
  lang,
  autoStart = false,
  onZoomScreenshot,
  attachedVideoUrl,
  onOpenAttachedVideo,
}: UserFlowWalkthroughPlayerProps) {
  const frames = chapter.flowFrames;
  const [frameIndex, setFrameIndex] = useState(0);
  const [isPlaying, setIsPlaying] = useState(autoStart);
  const [imageError, setImageError] = useState(false);

  const pulseAnim = useRef(new Animated.Value(0)).current;
  const progressAnim = useRef(new Animated.Value(0)).current;

  // Reset when switching chapters
  useEffect(() => {
    setFrameIndex(0);
    setIsPlaying(autoStart);
    setImageError(false);
  }, [chapter.id, autoStart]);

  // Subtle pulsing hotspot indicator
  useEffect(() => {
    const loop = Animated.loop(
      Animated.sequence([
        Animated.timing(pulseAnim, {
          toValue: 1,
          duration: 1100,
          easing: Easing.out(Easing.ease),
          useNativeDriver: false,
        }),
        Animated.timing(pulseAnim, {
          toValue: 0,
          duration: 900,
          easing: Easing.in(Easing.ease),
          useNativeDriver: false,
        }),
      ]),
    );
    loop.start();
    return () => loop.stop();
  }, [pulseAnim]);

  // Auto-advance timer & animated progress bar per frame
  useEffect(() => {
    progressAnim.setValue(0);
    if (!isPlaying || frames.length <= 1) return;

    const durationMs = 4200;
    const barAnim = Animated.timing(progressAnim, {
      toValue: 1,
      duration: durationMs,
      easing: Easing.linear,
      useNativeDriver: false,
    });
    barAnim.start();

    const timer = setTimeout(() => {
      setFrameIndex((prev) => (prev + 1) % frames.length);
    }, durationMs);

    return () => {
      clearTimeout(timer);
      barAnim.stop();
    };
  }, [isPlaying, frameIndex, frames.length, progressAnim]);

  const activeFrame = frames[frameIndex] ?? frames[0];
  const ringScale = pulseAnim.interpolate({ inputRange: [0, 1], outputRange: [1, 1.55] });
  const ringOpacity = pulseAnim.interpolate({ inputRange: [0, 1], outputRange: [0.65, 0] });

  if (!activeFrame) return null;

  return (
    <View className="mt-4 overflow-hidden rounded-2xl border border-ssf-border bg-slate-950">
      {/* Visual Screen Stage (16:9) */}
      <View className="relative w-full overflow-hidden bg-slate-900" style={{ aspectRatio: 16 / 9 }}>
        {!imageError ? (
          <Image
            source={{ uri: chapter.screenshotUrl }}
            resizeMode="cover"
            onError={() => setImageError(true)}
            style={{ width: '100%', height: '100%' }}
          />
        ) : (
          <View className="h-full w-full items-center justify-center bg-slate-800 p-6">
            <BookOpen size={32} color="#94A3B8" />
            <Text className="mt-2 text-center font-poppins-bold text-xs text-slate-300">
              {chapter.screenshotCaption[lang]}
            </Text>
          </View>
        )}

        {/* Subtle bottom vignette for legibility */}
        <View
          pointerEvents="none"
          style={{
            position: 'absolute',
            left: 0,
            right: 0,
            bottom: 0,
            height: 76,
            backgroundColor: 'rgba(15, 23, 42, 0.58)',
          }}
        />

        {/* Top-left walkthrough badge */}
        <View className="absolute left-3 top-3 flex-row items-center gap-1.5 rounded-lg bg-slate-950/80 px-2.5 py-1.5">
          <View
            className="h-2 w-2 rounded-full"
            style={{ backgroundColor: isPlaying ? '#10B981' : '#F59E0B' }}
          />
          <Text className="font-poppins-bold text-[10px] uppercase tracking-wider text-white">
            {isPlaying
              ? lang === 'ml'
                ? 'പ്ലേ ചെയ്യുന്നു'
                : 'PLAYING FLOW'
              : lang === 'ml'
                ? 'വിഷ്വൽ ഫ്ലോ'
                : 'USER FLOW'}
          </Text>
          <Text
            className="font-poppins text-[10px] text-slate-300"
            style={Platform.OS === 'web' ? ({ fontVariantNumeric: 'tabular-nums' } as any) : undefined}
          >
            {frameIndex + 1}/{frames.length}
          </Text>
        </View>

        {/* Top-right Zoom & Attached Video actions */}
        <View className="absolute right-3 top-3 flex-row items-center gap-1.5">
          {attachedVideoUrl && onOpenAttachedVideo && (
            <TouchableOpacity
              onPress={onOpenAttachedVideo}
              className="flex-row items-center rounded-lg bg-emerald-600/95 px-2.5 py-1.5"
            >
              <Video size={12} color="#FFFFFF" />
              <Text className="ml-1 font-poppins-bold text-[10px] text-white">
                {lang === 'ml' ? 'വീഡിയോ' : 'Video'}
              </Text>
            </TouchableOpacity>
          )}
          {onZoomScreenshot && !imageError && (
            <TouchableOpacity
              onPress={() => onZoomScreenshot(chapter.screenshotUrl, chapter.screenshotCaption[lang])}
              accessibilityLabel="Zoom screenshot"
              className="h-7 w-7 items-center justify-center rounded-lg bg-slate-950/80"
            >
              <Maximize2 size={13} color="#FFFFFF" />
            </TouchableOpacity>
          )}
        </View>

        {/* Animated Hotspot Marker over Screenshot */}
        <View
          pointerEvents="none"
          style={{
            position: 'absolute',
            left: `${activeFrame.hotspot.xPct}%`,
            top: `${activeFrame.hotspot.yPct}%`,
            transform: [{ translateX: -18 }, { translateY: -18 }],
            alignItems: 'center',
            justifyContent: 'center',
          }}
        >
          <Animated.View
            style={{
              position: 'absolute',
              width: 44,
              height: 44,
              borderRadius: 22,
              backgroundColor: '#10B981',
              opacity: ringOpacity,
              transform: [{ scale: ringScale }],
            }}
          />
          <View
            style={{
              width: 34,
              height: 34,
              borderRadius: 17,
              backgroundColor: '#047857',
              borderWidth: 2.5,
              borderColor: '#FFFFFF',
              alignItems: 'center',
              justifyContent: 'center',
              shadowColor: '#000',
              shadowOpacity: 0.35,
              shadowRadius: 8,
              elevation: 4,
            }}
          >
            <Text className="font-poppins-bold text-[11px] text-white">
              {activeFrame.hotspot.tag}
            </Text>
          </View>
        </View>

        {/* Bottom Caption Overlay */}
        <View className="absolute bottom-2.5 left-3 right-3 flex-row items-end justify-between gap-2">
          <View className="flex-1">
            <Text className="font-poppins-bold text-xs text-white" numberOfLines={1}>
              {activeFrame.label[lang]}
            </Text>
            <Text className="font-poppins text-[11px] text-slate-200" numberOfLines={1}>
              {chapter.screenshotCaption[lang]}
            </Text>
          </View>
          <View className="rounded-md bg-slate-950/80 px-2 py-0.5">
            <Text
              className="font-poppins-bold text-[10px] text-slate-200"
              style={Platform.OS === 'web' ? ({ fontVariantNumeric: 'tabular-nums' } as any) : undefined}
            >
              {chapter.durationLabel}
            </Text>
          </View>
        </View>
      </View>

      {/* Segmented Scrubber Timeline */}
      <View className="flex-row gap-1 bg-slate-950 px-3 pt-2.5">
        {frames.map((frame, idx) => {
          const isPast = idx < frameIndex;
          const isCurrent = idx === frameIndex;
          return (
            <Pressable
              key={frame.id}
              onPress={() => setFrameIndex(idx)}
              accessibilityLabel={`Step ${idx + 1}: ${frame.label.en}`}
              className="h-1.5 flex-1 overflow-hidden rounded-full bg-slate-800"
            >
              {isPast ? (
                <View className="h-full w-full bg-emerald-500" />
              ) : isCurrent ? (
                isPlaying ? (
                  <Animated.View
                    style={{
                      height: '100%',
                      backgroundColor: '#10B981',
                      width: progressAnim.interpolate({
                        inputRange: [0, 1],
                        outputRange: ['0%', '100%'],
                      }),
                    }}
                  />
                ) : (
                  <View className="h-full w-full bg-emerald-500" />
                )
              ) : null}
            </Pressable>
          );
        })}
      </View>

      {/* Synchronized Narration + Playback Controls */}
      <View className="bg-slate-950 px-4 py-3.5">
        <View className="flex-row flex-wrap items-center justify-between gap-3">
          <View className="min-w-[200px] flex-1">
            <View className="flex-row items-center gap-2">
              <Text className="font-poppins-bold text-[11px] uppercase tracking-wider text-emerald-400">
                {lang === 'ml'
                  ? `ഘട്ടം ${activeFrame.hotspot.tag}`
                  : `STEP ${activeFrame.hotspot.tag}`}
              </Text>
              <Text className="font-poppins-bold text-xs text-white" numberOfLines={1}>
                {activeFrame.label[lang]}
              </Text>
            </View>
            <Text className="mt-1 font-poppins text-xs leading-5 text-slate-300">
              {activeFrame.narration[lang]}
            </Text>
          </View>

          <View className="flex-row items-center gap-1.5">
            <TouchableOpacity
              onPress={() => {
                setIsPlaying(false);
                setFrameIndex((prev) => (prev - 1 + frames.length) % frames.length);
              }}
              accessibilityLabel="Previous step"
              className="h-9 w-9 items-center justify-center rounded-xl border border-slate-700 bg-slate-900"
            >
              <ChevronLeft size={16} color="#E2E8F0" />
            </TouchableOpacity>

            <TouchableOpacity
              onPress={() => setIsPlaying((p) => !p)}
              className="flex-row items-center rounded-xl bg-emerald-600 px-3.5 py-2"
            >
              {isPlaying ? (
                <Pause size={14} color="#FFFFFF" />
              ) : (
                <Play size={14} color="#FFFFFF" />
              )}
              <Text className="ml-1.5 font-poppins-bold text-xs text-white">
                {isPlaying
                  ? lang === 'ml'
                    ? 'നിർത്തുക'
                    : 'Pause'
                  : lang === 'ml'
                    ? 'പ്ലേ ചെയ്യുക'
                    : 'Play Flow'}
              </Text>
            </TouchableOpacity>

            <TouchableOpacity
              onPress={() => {
                setIsPlaying(false);
                setFrameIndex((prev) => (prev + 1) % frames.length);
              }}
              accessibilityLabel="Next step"
              className="h-9 w-9 items-center justify-center rounded-xl border border-slate-700 bg-slate-900"
            >
              <ChevronRight size={16} color="#E2E8F0" />
            </TouchableOpacity>

            <TouchableOpacity
              onPress={() => {
                setFrameIndex(0);
                setIsPlaying(true);
              }}
              accessibilityLabel="Replay walkthrough"
              className="h-9 w-9 items-center justify-center rounded-xl border border-slate-700 bg-slate-900"
            >
              <RotateCcw size={14} color="#94A3B8" />
            </TouchableOpacity>
          </View>
        </View>
      </View>
    </View>
  );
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
  const isWide = Platform.OS === 'web' && width >= 980;
  const isCompactPhone = width < 480;

  const [lang, setLang] = useState<ManualLanguage>(readStoredLanguage);
  const [activeTab, setActiveTab] = useState<'guides' | 'videos'>(initialTab);
  const [roleFilter, setRoleFilter] = useState<ManualRole>(portal === 'team' ? 'team' : 'all');
  const [categoryFilter, setCategoryFilter] = useState<ManualCategory>('all');
  const [search, setSearch] = useState('');
  const [completedIds, setCompletedIds] = useState<string[]>(readCompletedIds);
  const [selectedChapterId, setSelectedChapterId] = useState<string>(
    initialSection && USER_MANUAL_CHAPTERS.some((c) => c.id === initialSection)
      ? initialSection
      : portal === 'team'
        ? 'team-portal'
        : 'getting-started',
  );

  // Screenshot zoom lightbox modal
  const [zoomedImage, setZoomedImage] = useState<{ url: string; caption: string } | null>(null);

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

  const toggleChapterCompleted = (chapterId: string) => {
    setCompletedIds((prev) => {
      const next = prev.includes(chapterId)
        ? prev.filter((id) => id !== chapterId)
        : [...prev, chapterId];
      writeCompletedIds(next);
      return next;
    });
  };

  const filteredChapters = useMemo(
    () => filterManualChapters(USER_MANUAL_CHAPTERS, search, roleFilter, categoryFilter),
    [search, roleFilter, categoryFilter],
  );

  const selectedChapter: ManualChapter | null = useMemo(() => {
    if (filteredChapters.length === 0) return null;
    return filteredChapters.find((c) => c.id === selectedChapterId) ?? filteredChapters[0];
  }, [filteredChapters, selectedChapterId]);

  const selectedIndexInFiltered = useMemo(() => {
    if (!selectedChapter) return -1;
    return filteredChapters.findIndex((c) => c.id === selectedChapter.id);
  }, [filteredChapters, selectedChapter]);

  const nextChapter =
    selectedIndexInFiltered >= 0 && selectedIndexInFiltered < filteredChapters.length - 1
      ? filteredChapters[selectedIndexInFiltered + 1]
      : null;

  const prevChapter =
    selectedIndexInFiltered > 0 ? filteredChapters[selectedIndexInFiltered - 1] : null;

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
      if (categoryFilter !== 'all') {
        const linked = USER_MANUAL_CHAPTERS.find((c) => c.id === video.chapterId);
        if (linked && linked.category !== categoryFilter) return false;
      }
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
  }, [allVideos, roleFilter, categoryFilter, search]);

  // Video player & interactive flow modal state
  const [activeVideoModal, setActiveVideoModal] = useState<VideoTutorialItem | null>(null);
  const [modalMode, setModalMode] = useState<'flow' | 'video'>('flow');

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
      thumbnailUrl: '/images/howto/workspace-categories.jpg',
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

  const handleOpenVideoModal = (item: VideoTutorialItem, preferredMode?: 'flow' | 'video') => {
    const hasEmbed = Boolean(item.videoUrl && parseSafeVideoEmbed(item.videoUrl).ok);
    setModalMode(preferredMode ?? (hasEmbed ? 'video' : 'flow'));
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

  const totalChaptersCount = USER_MANUAL_CHAPTERS.length;
  const completedCount = completedIds.filter((id) =>
    USER_MANUAL_CHAPTERS.some((c) => c.id === id),
  ).length;
  const completionPct = Math.round((completedCount / Math.max(1, totalChaptersCount)) * 100);

  return (
    <ScrollView
      className="flex-1 bg-ssf-bg"
      contentContainerStyle={{
        padding: isWide ? 28 : isCompactPhone ? 12 : 16,
        paddingBottom: 112,
        maxWidth: 1240,
        width: '100%',
        alignSelf: 'center',
      }}
    >
      {/* Top Header with Bilingual Switch + Progress Bar */}
      <View className="mb-4 rounded-2xl border border-ssf-border bg-core-surface-white p-4 sm:p-5">
        <View className="flex-row flex-wrap items-start justify-between gap-4">
          <View className="min-w-[220px] flex-1">
            <View className="flex-row items-center gap-2.5">
              <View className="h-9 w-9 items-center justify-center rounded-xl bg-core-success-soft-emerald-50">
                <BookOpen size={18} color={ui.colors.primary} />
              </View>
              <Text className="flex-1 font-poppins-bold text-lg text-ssf-text sm:text-xl">
                {MANUAL_UI_COPY.pageTitle[lang]}
              </Text>
            </View>
            <Text className="mt-2 font-poppins text-xs leading-5 text-ssf-text-muted sm:text-sm sm:leading-6">
              {MANUAL_UI_COPY.pageSubtitle[lang]}
            </Text>
          </View>

          <View className="flex-row flex-wrap items-center gap-2">
            {/* English / മലയാളം Toggle */}
            <View
              accessibilityRole="radiogroup"
              accessibilityLabel="Manual Language Switch"
              className="flex-row items-center rounded-xl border border-ssf-border bg-ssf-bg p-1"
            >
              <View className="px-2">
                <Languages size={14} color={ui.colors.textMuted} />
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
                  if (onClose) {
                    onClose();
                    window.setTimeout(() => toggleToolTourMode(true), 120);
                  } else {
                    toggleToolTourMode(true);
                  }
                }}
                className="flex-row items-center rounded-xl border border-ssf-border bg-core-surface-white px-3 py-2"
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

        {/* Unboxed Progress Bar Strip */}
        <View className="mt-4 flex-row flex-wrap items-center justify-between gap-3 border-t border-ssf-border pt-3.5">
          <View className="min-w-[200px] flex-1">
            <View className="flex-row items-center justify-between">
              <Text className="font-poppins-bold text-[11px] uppercase tracking-wider text-ssf-text-muted">
                {MANUAL_UI_COPY.progressLabel[lang]}
              </Text>
              <Text
                className="font-poppins-bold text-xs text-ssf-text"
                style={Platform.OS === 'web' ? ({ fontVariantNumeric: 'tabular-nums' } as any) : undefined}
              >
                {completedCount}/{totalChaptersCount} · {completionPct}%
              </Text>
            </View>
            <View className="mt-1.5 h-2 w-full overflow-hidden rounded-full bg-ssf-bg">
              <View
                className="h-full rounded-full bg-core-success-emerald-700"
                style={{ width: `${completionPct}%` }}
              />
            </View>
          </View>

          {/* Primary Mode Switch: Visual Manual vs User-Flow Videos */}
          <View className="flex-row rounded-xl border border-ssf-border bg-ssf-bg p-1">
            <Pressable
              onPress={() => setActiveTab('guides')}
              className={`flex-row items-center rounded-lg px-3 py-1.5 ${
                activeTab === 'guides' ? 'bg-core-surface-white' : ''
              }`}
              style={activeTab === 'guides' ? ui.shadow : undefined}
            >
              <BookOpen
                size={14}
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
              className={`flex-row items-center rounded-lg px-3 py-1.5 ${
                activeTab === 'videos' ? 'bg-core-surface-white' : ''
              }`}
              style={activeTab === 'videos' ? ui.shadow : undefined}
            >
              <Video
                size={14}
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
        </View>

        {/* Search + Role Filter + Module Category Tabs */}
        <View className="mt-3.5 gap-2.5">
          <View className="flex-row flex-wrap items-center gap-2.5">
            <View className="min-w-[210px] flex-1 flex-row items-center rounded-xl border border-ssf-border bg-ssf-bg px-3 py-2">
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

          {/* Horizontal Category Filter Bar */}
          <ScrollView horizontal showsHorizontalScrollIndicator={false}>
            <View className="flex-row items-center gap-1.5 py-0.5">
              {MANUAL_CATEGORIES.map((cat) => {
                const active = categoryFilter === cat.id;
                return (
                  <Pressable
                    key={cat.id}
                    onPress={() => setCategoryFilter(cat.id)}
                    className={`rounded-lg border px-3 py-1.5 ${
                      active
                        ? 'border-ssf-text bg-ssf-text'
                        : 'border-ssf-border bg-ssf-bg'
                    }`}
                  >
                    <Text
                      className={`font-poppins-bold text-[11px] ${
                        active ? 'text-white' : 'text-ssf-text-muted'
                      }`}
                    >
                      {cat.label[lang]}
                    </Text>
                  </Pressable>
                );
              })}
            </View>
          </ScrollView>
        </View>
      </View>

      {/* TAB 1: VISUAL BILINGUAL USER MANUAL */}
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
            <TouchableOpacity
              onPress={() => {
                setSearch('');
                setCategoryFilter('all');
                setRoleFilter(portal === 'team' ? 'team' : 'all');
              }}
              className="mt-4 rounded-xl border border-ssf-border bg-ssf-bg px-4 py-2"
            >
              <Text className="font-poppins-bold text-xs text-ssf-text">
                {lang === 'ml' ? 'ഫിൽട്ടറുകൾ മാറ്റുക' : 'Reset Filters'}
              </Text>
            </TouchableOpacity>
          </View>
        ) : (
          <View className={isWide ? 'flex-row items-start gap-5' : 'gap-4'}>
            {/* Chapter Outline: Desktop Left Rail OR Mobile Horizontal Strip */}
            {isWide ? (
              <View className="w-[320px]">
                <View className="rounded-2xl border border-ssf-border bg-core-surface-white p-2.5">
                  {filteredChapters.map((chapter) => {
                    const isSelected = selectedChapter?.id === chapter.id;
                    const isDone = completedIds.includes(chapter.id);
                    return (
                      <TouchableOpacity
                        key={chapter.id}
                        onPress={() => setSelectedChapterId(chapter.id)}
                        className={`mb-1 rounded-xl border p-3 ${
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
                            style={
                              Platform.OS === 'web'
                                ? ({ fontVariantNumeric: 'tabular-nums' } as any)
                                : undefined
                            }
                          >
                            {String(chapter.order).padStart(2, '0')} · {chapter.badge[lang]}
                          </Text>
                          <View className="flex-row items-center gap-1.5">
                            {isDone && (
                              <CheckCircle2 size={13} color={coreColor('#047857', 'success')} />
                            )}
                            <Text className="font-poppins text-[10px] text-ssf-text-muted">
                              {chapter.readMinutes}m
                            </Text>
                          </View>
                        </View>
                        <Text
                          className="mt-1 font-poppins-bold text-xs leading-5 text-ssf-text"
                          numberOfLines={2}
                        >
                          {chapter.title[lang]}
                        </Text>
                      </TouchableOpacity>
                    );
                  })}
                </View>
              </View>
            ) : (
              /* Mobile / Tablet Horizontal Scrollable Chapter Strip */
              <ScrollView horizontal showsHorizontalScrollIndicator={false}>
                <View className="flex-row gap-2 py-0.5">
                  {filteredChapters.map((chapter) => {
                    const isSelected = selectedChapter?.id === chapter.id;
                    const isDone = completedIds.includes(chapter.id);
                    return (
                      <TouchableOpacity
                        key={chapter.id}
                        onPress={() => setSelectedChapterId(chapter.id)}
                        style={{ width: 215 }}
                        className={`rounded-xl border p-3 ${
                          isSelected
                            ? 'border-core-success-emerald-700 bg-core-success-soft-emerald-50'
                            : 'border-ssf-border bg-core-surface-white'
                        }`}
                      >
                        <View className="flex-row items-center justify-between">
                          <Text
                            className={`font-poppins-bold text-[10px] ${
                              isSelected ? 'text-core-success-emerald-800' : 'text-ssf-text-muted'
                            }`}
                          >
                            {String(chapter.order).padStart(2, '0')} · {chapter.badge[lang]}
                          </Text>
                          {isDone && (
                            <CheckCircle2 size={13} color={coreColor('#047857', 'success')} />
                          )}
                        </View>
                        <Text
                          className="mt-1 font-poppins-bold text-xs leading-4 text-ssf-text"
                          numberOfLines={2}
                        >
                          {chapter.title[lang]}
                        </Text>
                      </TouchableOpacity>
                    );
                  })}
                </View>
              </ScrollView>
            )}

            {/* Selected Chapter Detail Workspace */}
            {selectedChapter && (
              <View className="flex-1 rounded-2xl border border-ssf-border bg-core-surface-white p-4 sm:p-6">
                <View className="flex-row flex-wrap items-start justify-between gap-3 border-b border-ssf-border pb-4">
                  <View className="min-w-[200px] flex-1">
                    <View className="flex-row flex-wrap items-center gap-2">
                      <Text
                        className="font-poppins-bold text-[11px] uppercase tracking-wider text-core-success-emerald-800"
                        style={
                          Platform.OS === 'web'
                            ? ({ fontVariantNumeric: 'tabular-nums' } as any)
                            : undefined
                        }
                      >
                        {String(selectedChapter.order).padStart(2, '0')} · {selectedChapter.badge[lang]}
                      </Text>
                      <Text className="font-poppins text-xs text-ssf-text-muted">·</Text>
                      <View className="flex-row items-center gap-1">
                        <Clock size={12} color={ui.colors.textMuted} />
                        <Text className="font-poppins text-xs text-ssf-text-muted">
                          {selectedChapter.readMinutes} min · {selectedChapter.flowFrames.length}{' '}
                          {lang === 'ml' ? 'സ്ക്രീൻ ഘട്ടങ്ങൾ' : 'visual steps'}
                        </Text>
                      </View>
                    </View>
                    <Text className="mt-1.5 font-poppins-bold text-lg leading-7 text-ssf-text sm:text-xl sm:leading-8">
                      {selectedChapter.title[lang]}
                    </Text>
                    <Text className="mt-1 font-poppins text-xs leading-5 text-ssf-text-muted sm:text-sm sm:leading-6">
                      {selectedChapter.summary[lang]}
                    </Text>
                  </View>

                  <View className="flex-row flex-wrap items-center gap-2">
                    <TouchableOpacity
                      onPress={() => toggleChapterCompleted(selectedChapter.id)}
                      className={`flex-row items-center rounded-xl border px-3 py-2 ${
                        completedIds.includes(selectedChapter.id)
                          ? 'border-core-success-emerald-700 bg-core-success-soft-emerald-50'
                          : 'border-ssf-border bg-ssf-bg'
                      }`}
                    >
                      <Check
                        size={14}
                        color={
                          completedIds.includes(selectedChapter.id)
                            ? coreColor('#047857', 'success')
                            : ui.colors.textMuted
                        }
                      />
                      <Text
                        className={`ml-1.5 font-poppins-bold text-xs ${
                          completedIds.includes(selectedChapter.id)
                            ? 'text-core-success-emerald-800'
                            : 'text-ssf-text'
                        }`}
                      >
                        {completedIds.includes(selectedChapter.id)
                          ? MANUAL_UI_COPY.completedBadge[lang]
                          : MANUAL_UI_COPY.markComplete[lang]}
                      </Text>
                    </TouchableOpacity>

                    {portal === 'admin' && selectedChapter.actionRoute && selectedChapter.actionLabel && (
                      <TouchableOpacity
                        onPress={() => navigateToRoute(selectedChapter.actionRoute!)}
                        className="flex-row items-center rounded-xl bg-core-success-emerald-700 px-3.5 py-2"
                      >
                        <Text className="font-poppins-bold text-xs text-white">
                          {selectedChapter.actionLabel[lang]}
                        </Text>
                        <ArrowRight size={14} color="#FFFFFF" style={{ marginLeft: 6 }} />
                      </TouchableOpacity>
                    )}
                  </View>
                </View>

                {/* Embedded Interactive Screenshot & User-Flow Walkthrough Player */}
                <UserFlowWalkthroughPlayer
                  chapter={selectedChapter}
                  lang={lang}
                  onZoomScreenshot={(url, caption) => setZoomedImage({ url, caption })}
                  attachedVideoUrl={relatedVideo?.videoUrl || undefined}
                  onOpenAttachedVideo={
                    relatedVideo
                      ? () => handleOpenVideoModal(relatedVideo, 'video')
                      : undefined
                  }
                />

                {/* Numbered Written Instructions */}
                <Text className="mb-3 mt-6 font-poppins-bold text-xs uppercase tracking-wider text-ssf-text-muted">
                  {MANUAL_UI_COPY.stepsHeading[lang]}
                </Text>

                <View className="gap-3">
                  {selectedChapter.steps.map((step, index) => (
                    <View
                      key={`${selectedChapter.id}-step-${index}`}
                      className="flex-row items-start rounded-xl border border-ssf-border bg-ssf-bg p-3.5 sm:p-4"
                    >
                      <View className="mr-3 mt-0.5 h-6 w-6 items-center justify-center rounded-full border border-ssf-border bg-core-surface-white">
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

                {/* Related Video Tutorial Action Bar */}
                {relatedVideo && (
                  <View className="mt-4 flex-row flex-wrap items-center justify-between gap-3 rounded-xl border border-ssf-border bg-ssf-bg p-4">
                    <View className="min-w-[200px] flex-1 flex-row items-center gap-3">
                      <View className="h-10 w-10 items-center justify-center rounded-xl border border-ssf-border bg-core-surface-white">
                        <Film size={17} color={ui.colors.primary} />
                      </View>
                      <View className="flex-1">
                        <Text className="font-poppins-bold text-xs text-ssf-text">
                          {relatedVideo.title[lang]}
                        </Text>
                        <Text className="mt-0.5 font-poppins text-[11px] text-ssf-text-muted">
                          {relatedVideo.duration} ·{' '}
                          {relatedVideo.videoUrl
                            ? lang === 'ml'
                              ? 'വീഡിയോ അറ്റാച്ച് ചെയ്തിട്ടുണ്ട്'
                              : 'Custom video attached'
                            : lang === 'ml'
                              ? 'ആനിമേറ്റഡ് യൂസർ-ഫ്ലോ തയ്യാർ'
                              : 'Interactive user-flow walkthrough'}
                        </Text>
                      </View>
                    </View>
                    <View className="flex-row flex-wrap items-center gap-2">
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
                      {portal === 'admin' && !relatedVideo.isCustom && (
                        <TouchableOpacity
                          onPress={() => openAttachVideoForBuiltIn(relatedVideo)}
                          className="flex-row items-center rounded-xl border border-ssf-border bg-core-surface-white px-3 py-2"
                        >
                          <Link2 size={13} color={ui.colors.textMuted} />
                          <Text className="ml-1 font-poppins-bold text-xs text-ssf-text-muted">
                            {lang === 'ml' ? 'വീഡിയോ ചേർക്കുക' : 'Attach URL'}
                          </Text>
                        </TouchableOpacity>
                      )}
                    </View>
                  </View>
                )}

                {/* Previous / Next Chapter Navigation Footer */}
                <View className="mt-6 flex-row flex-wrap items-center justify-between gap-2 border-t border-ssf-border pt-4">
                  {prevChapter ? (
                    <TouchableOpacity
                      onPress={() => setSelectedChapterId(prevChapter.id)}
                      className="flex-row items-center rounded-xl border border-ssf-border bg-ssf-bg px-3.5 py-2"
                    >
                      <ChevronLeft size={15} color={ui.colors.text} />
                      <Text className="ml-1 font-poppins-bold text-xs text-ssf-text" numberOfLines={1}>
                        {String(prevChapter.order).padStart(2, '0')}. {prevChapter.badge[lang]}
                      </Text>
                    </TouchableOpacity>
                  ) : (
                    <View />
                  )}

                  {nextChapter && (
                    <TouchableOpacity
                      onPress={() => {
                        if (!completedIds.includes(selectedChapter.id)) {
                          toggleChapterCompleted(selectedChapter.id);
                        }
                        setSelectedChapterId(nextChapter.id);
                      }}
                      className="flex-row items-center rounded-xl bg-ssf-text px-4 py-2"
                    >
                      <Text className="mr-1.5 font-poppins-bold text-xs text-white" numberOfLines={1}>
                        {lang === 'ml' ? 'അടുത്തത്:' : 'Next:'} {String(nextChapter.order).padStart(2, '0')}.{' '}
                        {nextChapter.badge[lang]}
                      </Text>
                      <ChevronRight size={15} color="#FFFFFF" />
                    </TouchableOpacity>
                  )}
                </View>
              </View>
            )}
          </View>
        )
      )}

      {/* TAB 2: INTERACTIVE USER-FLOW VIDEOS & CUSTOM VIDEO LIBRARY */}
      {activeTab === 'videos' && (
        <View>
          {portal === 'admin' && (
            <View className="mb-4 flex-row flex-wrap items-center justify-between gap-3 rounded-2xl border border-ssf-border bg-core-surface-white p-4">
              <View className="min-w-[220px] flex-1">
                <Text className="font-poppins-bold text-sm text-ssf-text">
                  {lang === 'ml'
                    ? 'ഇന്ററാക്ടീവ് യൂസർ-ഫ്ലോ & വീഡിയോ ലൈബ്രറി'
                    : 'Interactive User-Flow & Video Library'}
                </Text>
                <Text className="mt-0.5 font-poppins text-xs text-ssf-text-muted">
                  {lang === 'ml'
                    ? 'ഓരോ വിഭാഗത്തിനും സ്ക്രീൻഷോട്ട് യൂസർ-ഫ്ലോ പ്ലേ ചെയ്യാം അല്ലെങ്കിൽ YouTube / Vimeo / MP4 ലിങ്ക് ചേർക്കാം.'
                    : 'Play built-in visual user-flow walkthroughs immediately, or attach your own YouTube, Vimeo, or MP4 recordings for volunteers.'}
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
                  {/* Visual Screenshot Thumbnail Header */}
                  <Pressable
                    onPress={() => handleOpenVideoModal(video)}
                    className="relative w-full overflow-hidden bg-slate-900"
                    style={{ aspectRatio: 16 / 9 }}
                  >
                    <Image
                      source={{ uri: video.thumbnailUrl }}
                      resizeMode="cover"
                      style={{ width: '100%', height: '100%', opacity: 0.88 }}
                    />
                    <View
                      style={{
                        position: 'absolute',
                        inset: 0,
                        backgroundColor: 'rgba(15, 23, 42, 0.32)',
                        alignItems: 'center',
                        justifyContent: 'center',
                      }}
                    >
                      <View className="h-14 w-14 items-center justify-center rounded-full bg-white/95 shadow-lg">
                        <Play size={22} color="#0F172A" style={{ marginLeft: 2 }} />
                      </View>
                    </View>
                    <View className="absolute left-3 top-3 rounded-lg bg-slate-950/80 px-2.5 py-1">
                      <Text className="font-poppins-bold text-[10px] text-white">
                        {hasRealVideo
                          ? parsed && parsed.ok
                            ? parsed.provider.toUpperCase()
                            : 'VIDEO'
                          : lang === 'ml'
                            ? 'ഇന്ററാക്ടീവ് ഫ്ലോ'
                            : 'INTERACTIVE FLOW'}
                      </Text>
                    </View>
                    <View className="absolute bottom-3 right-3 rounded-lg bg-slate-950/80 px-2 py-0.5">
                      <Text
                        className="font-poppins-bold text-[11px] text-white"
                        style={
                          Platform.OS === 'web'
                            ? ({ fontVariantNumeric: 'tabular-nums' } as any)
                            : undefined
                        }
                      >
                        {video.duration}
                      </Text>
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
                          <Text className="font-poppins text-[10px] text-ssf-text-muted">
                            {topic[lang]}
                          </Text>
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
                                  ? 'വീഡിയോ ചേർക്കുക'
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

      {/* EMBEDDED VIDEO / ANIMATED USER-FLOW WALKTHROUGH MODAL */}
      <Modal
        visible={!!activeVideoModal}
        transparent
        animationType="fade"
        onRequestClose={() => setActiveVideoModal(null)}
      >
        <View className="flex-1 items-center justify-center bg-black/65 p-3 sm:p-4">
          <View className="max-h-[92%] w-full max-w-[860px] overflow-hidden rounded-2xl border border-ssf-border bg-core-surface-white">
            {/* Modal Header */}
            <View className="flex-row flex-wrap items-center justify-between gap-2 border-b border-ssf-border px-4 py-3.5 sm:px-5">
              <View className="min-w-[180px] flex-1 pr-2">
                <Text className="font-poppins-bold text-sm text-ssf-text sm:text-base">
                  {activeVideoModal?.title[lang]}
                </Text>
                <Text className="mt-0.5 font-poppins text-xs text-ssf-text-muted">
                  {activeVideoModal?.duration} · {lang === 'ml' ? 'മലയാളം / English' : 'English / മലയാളം'}
                </Text>
              </View>
              <View className="flex-row items-center gap-2">
                {activeVideoParsed && activeVideoChapter && (
                  <View className="flex-row rounded-lg border border-ssf-border bg-ssf-bg p-0.5">
                    <Pressable
                      onPress={() => setModalMode('flow')}
                      className={`rounded-md px-2.5 py-1 ${
                        modalMode === 'flow' ? 'bg-core-surface-white' : ''
                      }`}
                    >
                      <Text className="font-poppins-bold text-[11px] text-ssf-text">Flow</Text>
                    </Pressable>
                    <Pressable
                      onPress={() => setModalMode('video')}
                      className={`rounded-md px-2.5 py-1 ${
                        modalMode === 'video' ? 'bg-core-surface-white' : ''
                      }`}
                    >
                      <Text className="font-poppins-bold text-[11px] text-ssf-text">Video</Text>
                    </Pressable>
                  </View>
                )}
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

            <ScrollView contentContainerStyle={{ padding: isCompactPhone ? 14 : 20 }}>
              {modalMode === 'video' && activeVideoParsed && Platform.OS === 'web' ? (
                <View>
                  {activeVideoParsed.provider === 'direct' ? (
                    <View className="overflow-hidden rounded-xl bg-black">
                      {React.createElement('video', {
                        src: activeVideoParsed.embedUrl,
                        controls: true,
                        style: { width: '100%', maxHeight: 440, display: 'block' },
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
                <View>
                  <UserFlowWalkthroughPlayer
                    chapter={activeVideoChapter}
                    lang={lang}
                    autoStart
                    onZoomScreenshot={(url, caption) => setZoomedImage({ url, caption })}
                  />

                  <View className="mt-4 flex-row flex-wrap items-center justify-between gap-2">
                    <View className="flex-row items-center gap-1.5">
                      <Sparkles size={14} color={coreColor('#047857', 'success')} />
                      <Text className="font-poppins text-xs text-ssf-text-muted">
                        {lang === 'ml'
                          ? 'ഓരോ ഘട്ടവും തനിയെ മാറും, അല്ലെങ്കിൽ അമ്പടയാളം ഉപയോഗിക്കാം.'
                          : 'Frames auto-advance smoothly, or scrub any step along the timeline.'}
                      </Text>
                    </View>

                    {portal === 'admin' && activeVideoChapter.actionRoute && (
                      <TouchableOpacity
                        onPress={() => {
                          const target = activeVideoChapter.actionRoute!;
                          setActiveVideoModal(null);
                          navigateToRoute(target);
                        }}
                        className="flex-row items-center rounded-xl bg-core-success-emerald-700 px-3.5 py-2"
                      >
                        <Text className="mr-1.5 font-poppins-bold text-xs text-white">
                          {activeVideoChapter.actionLabel?.[lang] || 'Open Screen'}
                        </Text>
                        <ExternalLink size={13} color="#FFFFFF" />
                      </TouchableOpacity>
                    )}
                  </View>

                  {portal === 'admin' && activeVideoModal && (
                    <View className="mt-4 flex-row flex-wrap items-center justify-between gap-2 rounded-xl border border-ssf-border bg-ssf-bg p-3.5">
                      <View className="min-w-[200px] flex-1 flex-row items-center gap-2">
                        <Film size={15} color={ui.colors.textMuted} />
                        <Text className="flex-1 font-poppins text-xs text-ssf-text-muted">
                          {lang === 'ml'
                            ? 'നിങ്ങളുടെ YouTube / Vimeo / MP4 വീഡിയോ ലിങ്ക് ഉണ്ടെങ്കിൽ ഇവിടെ ചേർക്കാം.'
                            : 'Have your own YouTube, Vimeo, or MP4 walkthrough? Attach it directly to this lesson.'}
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

      {/* FULLSCREEN SCREENSHOT LIGHTBOX MODAL */}
      <Modal
        visible={!!zoomedImage}
        transparent
        animationType="fade"
        onRequestClose={() => setZoomedImage(null)}
      >
        <View className="flex-1 items-center justify-center bg-black/85 p-4">
          <View className="w-full max-w-[1040px] overflow-hidden rounded-2xl border border-slate-700 bg-slate-950">
            <View className="flex-row items-center justify-between border-b border-slate-800 px-4 py-3">
              <Text className="flex-1 pr-3 font-poppins-bold text-xs text-white sm:text-sm" numberOfLines={1}>
                {zoomedImage?.caption}
              </Text>
              <TouchableOpacity
                onPress={() => setZoomedImage(null)}
                accessibilityLabel="Close screenshot preview"
                className="rounded-lg bg-slate-800 p-1.5"
              >
                <X size={18} color="#FFFFFF" />
              </TouchableOpacity>
            </View>
            {zoomedImage && (
              <View className="w-full bg-slate-900" style={{ aspectRatio: 16 / 9 }}>
                <Image
                  source={{ uri: zoomedImage.url }}
                  resizeMode="contain"
                  style={{ width: '100%', height: '100%' }}
                />
              </View>
            )}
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
                  <Text className="mb-1 font-poppins-bold text-xs text-ssf-text">
                    Title (English) *
                  </Text>
                  <TextInput
                    value={draftTitleEn}
                    onChangeText={(value) => {
                      setDraftTitleEn(value);
                      setDraftError(null);
                    }}
                    placeholder="e.g. How to print Chest Numbers"
                    placeholderTextColor={ui.colors.textMuted}
                    className="mb-3 rounded-xl border border-ssf-border bg-ssf-bg p-3 font-poppins text-xs text-ssf-text"
                  />

                  <Text className="mb-1 font-poppins-bold text-xs text-ssf-text">
                    Title (മലയാളം - Optional)
                  </Text>
                  <TextInput
                    value={draftTitleMl}
                    onChangeText={setDraftTitleMl}
                    placeholder="ഉദാ: ചെസ്റ്റ് നമ്പർ പ്രിന്റ് ചെയ്യുന്ന വിധം"
                    placeholderTextColor={ui.colors.textMuted}
                    className="mb-3 rounded-xl border border-ssf-border bg-ssf-bg p-3 font-poppins text-xs text-ssf-text"
                  />

                  <Text className="mb-1 font-poppins-bold text-xs text-ssf-text">
                    Short Description (English)
                  </Text>
                  <TextInput
                    value={draftDescEn}
                    onChangeText={setDraftDescEn}
                    placeholder="What volunteers will learn from this tutorial"
                    placeholderTextColor={ui.colors.textMuted}
                    className="mb-3 rounded-xl border border-ssf-border bg-ssf-bg p-3 font-poppins text-xs text-ssf-text"
                  />

                  <Text className="mb-1 font-poppins-bold text-xs text-ssf-text">
                    Short Description (മലയാളം - Optional)
                  </Text>
                  <TextInput
                    value={draftDescMl}
                    onChangeText={setDraftDescMl}
                    placeholder="ഈ വീഡിയോയിൽ ഉൾപ്പെടുത്തിയ കാര്യങ്ങൾ"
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
                            <Text
                              className={`font-poppins-bold text-xs ${
                                draftRole === r ? 'text-core-success-emerald-800' : 'text-ssf-text-muted'
                              }`}
                            >
                              {r === 'admin' ? 'Admin' : 'Team'}
                            </Text>
                          </Pressable>
                        ))}
                      </View>
                    </View>
                  </View>
                </>
              )}

              {draftError && (
                <View className="mb-3 rounded-xl border border-red-200 bg-red-50 px-3 py-2">
                  <Text className="font-poppins text-xs text-red-700">{draftError}</Text>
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
                  className="rounded-xl bg-core-success-emerald-700 px-5 py-2.5"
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
