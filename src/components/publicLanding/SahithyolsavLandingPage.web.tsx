import React, { useState, useMemo, useEffect } from 'react';
import Head from 'expo-router/head';
import { View } from 'react-native';
import { useLocalSearchParams, useRouter, Link } from 'expo-router';
import { useAuthStore } from '../../core/store/authStore';
import { storageService } from '../../services/storage/storageService';
import { useGetPublicLeaderboardSettings } from '../../core/hooks/useLeaderboardSettings';
import { usePublicPublishedResults, usePublicLeaderboard } from '../../core/hooks/useLeaderboard';
import { usePublicSchedule } from '../../core/hooks/useSchedule';
import { Swirling } from '../loading-ui/swirling';
import { useQuery } from '@tanstack/react-query';
import { apiClient } from '../../core/config/apiClient';
import { getCategoryLabel } from '../../constants/categories';
import { formatScheduleTime } from '../../core/utils/scheduleTime';
import { useTenantFeatures } from '../../core/hooks/useTenantFeatures';
import { PublicUnavailableScreen } from './PublicUnavailableScreen';
import {
  buildTenantEditorialPalette,
  EDITORIAL_IMAGES,
} from '../../core/utils/publicEditorialTheme';
import {
  ScallopWaveDivider,
  EditorialCurvyRibbon,
  EditorialImageFrame,
} from './EditorialWavePrimitives';

const InitialLoader = ({ isReady, brandName }: { isReady: boolean; brandName: string }) => {
  const [shouldRender, setShouldRender] = useState(true);

  useEffect(() => {
    if (isReady) {
      const timer = setTimeout(() => setShouldRender(false), 380);
      return () => clearTimeout(timer);
    }
  }, [isReady]);

  if (!shouldRender) return null;

  return (
    <div
      className={`fixed inset-0 z-[100] flex flex-col items-center justify-center bg-[#FDF8F2] transition-opacity duration-500 ease-in-out ${
        isReady ? 'opacity-0 pointer-events-none' : 'opacity-100'
      }`}
    >
      <div className="flex flex-col items-center gap-5">
        <div className="flex items-center gap-2.5">
          <img
            src="/brand/festevent-icon-192.png"
            alt={brandName}
            referrerPolicy="no-referrer"
            className="w-10 h-10 rounded-xl border border-[#1B1A19]/10 object-cover"
          />
          <span
            className="text-2xl font-extrabold tracking-tight text-[#1B1A19]"
            style={{ fontFamily: '"Bricolage Grotesque", sans-serif' }}
          >
            {brandName}
          </span>
        </div>
        <Swirling className="w-10 h-10 text-[#1B1A19]" />
      </div>
    </div>
  );
};

function getScheduleStatusMeta(schedule: any): {
  label: string;
  title: string;
  description: string;
  accentBg: string;
  accentInk: string;
} {
  const schedStatus = String(schedule?.status || '').toLowerCase();
  const resStatus = String(schedule?.result_status || schedule?.items?.result_status || '').toLowerCase();
  const isPublished =
    schedule?.is_published === true ||
    schedule?.items?.result_published === true ||
    schedStatus === 'published' ||
    resStatus === 'published';
  const isPending =
    schedule?.has_results === true ||
    schedule?.has_marks === true ||
    ['mark submitted', 'checking pending', 'checking completed', 'mark_submitted', 'checking_pending', 'checking_completed'].includes(schedStatus) ||
    ['mark_submitted', 'checking_pending', 'checking_completed'].includes(resStatus);

  if (isPublished) {
    return {
      label: 'Published',
      title: 'Results Published',
      description: 'Official scores for this programme are verified and live on the public scoreboard.',
      accentBg: '#B1D577',
      accentInk: '#1B1A19',
    };
  }
  if (isPending) {
    return {
      label: 'Verifying',
      title: 'Results Under Verification',
      description: 'Judges have submitted marks; verification is in progress before publication.',
      accentBg: '#FCD919',
      accentInk: '#1B1A19',
    };
  }
  if (schedStatus === 'ongoing') {
    return {
      label: 'Live Now',
      title: 'Happening On Stage',
      description: 'This competition session is currently underway at the assigned hall.',
      accentBg: '#F06A8A',
      accentInk: '#FFFFFF',
    };
  }
  if (schedStatus === 'completed') {
    return {
      label: 'Completed',
      title: 'Session Concluded',
      description: 'Stage performances have finished and await final evaluation tally.',
      accentBg: '#EFE8F6',
      accentInk: '#1B1A19',
    };
  }
  return {
    label: schedule?.status || 'Scheduled',
    title: 'Upcoming Session',
    description: 'Scheduled on the official festival timetable.',
    accentBg: '#F6EFE6',
    accentInk: '#1B1A19',
  };
}

export function SahithyolsavLandingPage({
  page = 'landing',
  children,
}: {
  page?: 'landing' | 'schedule' | 'units' | 'items' | 'media';
  children?: React.ReactNode;
}) {
  const router = useRouter();
  const [searchTerm, setSearchTerm] = useState('');
  const [selectedCategory, setSelectedCategory] = useState<string | null>(null);
  const [searchQuery, setSearchQuery] = useState('');
  const [selectedSchedule, setSelectedSchedule] = useState<any>(null);
  const [lightboxPosterUrl, setLightboxPosterUrl] = useState<string | null>(null);
  const [activeFilter, setActiveFilter] = useState<string>('all');
  const [isMobileMenuOpen, setIsMobileMenuOpen] = useState(false);

  const { tenant_id: queryTenantId } = useLocalSearchParams<{ tenant_id?: string }>();
  const { tenant_id: authTenantId } = useAuthStore();
  const tenantId =
    (Array.isArray(queryTenantId) ? queryTenantId[0] : queryTenantId) ||
    authTenantId ||
    'f87172d1-ed27-4db4-842c-cc00d3d56de2';

  const { settings: publicFeatures, isLoading: publicFeaturesLoading } = useTenantFeatures(tenantId, true);
  const showPublicPage = publicFeatures.modules.public_page;
  const showPublicResults = showPublicPage && publicFeatures.sections.public_page.results;
  const showPublicBoard = showPublicResults && publicFeatures.modules.public_leaderboard;
  const showPublicSchedule = showPublicPage && publicFeatures.sections.public_page.schedule;
  const showPublicMedia = showPublicPage && publicFeatures.sections.public_page.media;

  const settingsQuery = useGetPublicLeaderboardSettings(tenantId);
  const festivalId = settingsQuery.data?.festival_id;

  const tenantBrandingQuery = useQuery({
    queryKey: ['public-tenant-branding', tenantId],
    queryFn: async () => {
      if (!tenantId) return null;
      const { data, error } = await apiClient
        .from('tenants')
        .select('id, name, site_accent_color, site_tagline, site_venue, site_logo_url')
        .eq('id', tenantId)
        .maybeSingle();
      if (error) return null;
      return data as {
        id?: string;
        name?: string | null;
        site_accent_color?: string | null;
        site_tagline?: string | null;
        site_venue?: string | null;
        site_logo_url?: string | null;
      } | null;
    },
    enabled: !!tenantId,
    staleTime: 1000 * 60 * 5,
  });

  const publishedResultsQuery = usePublicPublishedResults(
    tenantId,
    festivalId,
    !publicFeaturesLoading && showPublicResults && !!tenantId && !!festivalId,
    true,
  );
  const organisationQuery = usePublicLeaderboard(
    tenantId,
    festivalId,
    !publicFeaturesLoading && showPublicBoard && !!tenantId && !!festivalId,
  );
  const scheduleQuery = usePublicSchedule(festivalId, tenantId, !publicFeaturesLoading && showPublicSchedule);

  const { data: generatedPosters = [] } = useQuery({
    queryKey: ['public-generated-posters-item-results', festivalId],
    queryFn: async () => {
      if (!festivalId) return [];
      const { data, error } = await apiClient
        .from('generated_assets')
        .select('*, result:results(public_visible)')
        .eq('festival_id', festivalId)
        .order('created_at', { ascending: false });
      if (error || !data) return [];
      const visibleAssets = (data as any[]).filter((asset) => {
        if (asset.is_current === false) return false;
        if (asset.visibility_status && asset.visibility_status !== 'published') return false;
        if (asset.result && asset.result.public_visible === false) return false;
        return true;
      });
      for (const asset of visibleAssets) {
        if (asset.public_url && (asset.public_url.startsWith('b2://') || asset.public_url.startsWith('r2://'))) {
          const objectKey = asset.public_url.replace(/^(?:b2|r2):\/\//, '');
          try {
            asset.resolved_url = await storageService.getPresignedUrl(objectKey, 'image/jpeg', 'download');
          } catch {
            asset.resolved_url = asset.public_url;
          }
        } else {
          asset.resolved_url = asset.public_url;
        }
      }
      return visibleAssets;
    },
    enabled: !publicFeaturesLoading && showPublicResults && (page === 'items' || page === 'landing') && !!festivalId,
  });

  const palette = useMemo(
    () => buildTenantEditorialPalette(tenantBrandingQuery.data?.site_accent_color),
    [tenantBrandingQuery.data?.site_accent_color],
  );

  const festivalTitle =
    settingsQuery.data?.public_festival_name ||
    tenantBrandingQuery.data?.name ||
    'Festevent Festival';
  const festivalTagline =
    tenantBrandingQuery.data?.site_tagline ||
    'Follow live standings, verified competition results, and stage schedules in real time.';
  const festivalVenue = tenantBrandingQuery.data?.site_venue || 'Official Festival Grounds';
  const brandLogo = tenantBrandingQuery.data?.site_logo_url || '/brand/festevent-icon-192.png';

  const { availableCategories, filteredItemResults: groupedItemResults } = useMemo(() => {
    if (!publishedResultsQuery.data) return { availableCategories: [], filteredItemResults: [] };
    const grouped: Record<string, any> = {};
    const categories = new Set<string>();
    publishedResultsQuery.data.forEach((r: any) => {
      const key = r.item_id || r.item_name;
      const rawCategory = r.item_category_codes?.length ? r.item_category_codes[0] : r.participant_category_code;
      const category = rawCategory ? getCategoryLabel(rawCategory) : null;
      if (category) categories.add(category);
      if (!grouped[key]) {
        grouped[key] = {
          item_id: r.item_id,
          result_id: r.result_id,
          item_name: r.item_name,
          category,
          participants: [],
        };
      }
      if (r.rank) {
        grouped[key].participants.push({
          name: r.participant_name,
          chest_no: r.chest_number,
          position: r.rank,
          grade: r.grade,
          organisation_name: r.organisation_name,
        });
      }
    });
    const allItems = Object.values(grouped).sort((a: any, b: any) =>
      String(a.item_name || '').localeCompare(String(b.item_name || '')),
    );
    const filtered = allItems.filter((item: any) => {
      const matchesSearch = searchTerm
        ? String(item.item_name || '').toLowerCase().includes(searchTerm.toLowerCase())
        : true;
      const matchesCategory = selectedCategory ? item.category === selectedCategory : true;
      return matchesSearch && matchesCategory;
    });
    return {
      availableCategories: Array.from(categories).sort(),
      filteredItemResults: filtered,
    };
  }, [publishedResultsQuery.data, searchTerm, selectedCategory]);

  const [isAppReady, setIsAppReady] = useState(false);
  useEffect(() => {
    if (!settingsQuery.isLoading) {
      setIsAppReady(true);
    }
  }, [settingsQuery.isLoading]);

  const uniqueDates = useMemo(() => {
    const dates = new Set<string>();
    (scheduleQuery.data || []).forEach((s: any) => {
      if (s.start_time) dates.add(new Date(s.start_time).toDateString());
    });
    return Array.from(dates).sort((a, b) => new Date(a).getTime() - new Date(b).getTime());
  }, [scheduleQuery.data]);

  const filterTabs = useMemo(() => {
    const tabs = [
      { id: 'all', label: 'All' },
      { id: 'today', label: 'Today' },
      { id: 'tomorrow', label: 'Tomorrow' },
    ];
    uniqueDates.forEach((dateStr) => {
      const formatted = new Date(dateStr).toLocaleDateString([], { month: 'short', day: 'numeric' });
      const isToday = dateStr === new Date().toDateString();
      const isTomorrow = dateStr === new Date(Date.now() + 86400000).toDateString();
      if (!isToday && !isTomorrow) tabs.push({ id: dateStr, label: formatted });
    });
    return tabs;
  }, [uniqueDates]);

  const filteredSchedules = useMemo(() => {
    const schedules = scheduleQuery.data || [];
    if (page === 'landing') {
      const isFuture = (s: any) =>
        s.status === 'Ongoing' ||
        s.status === 'Upcoming' ||
        (s.start_time && new Date(s.start_time).getTime() > Date.now());
      const future = schedules
        .filter(isFuture)
        .sort((a: any, b: any) => new Date(a.start_time).getTime() - new Date(b.start_time).getTime());
      const past = schedules
        .filter((s: any) => !isFuture(s))
        .sort((a: any, b: any) => new Date(b.start_time).getTime() - new Date(a.start_time).getTime());
      return [...future, ...past].slice(0, 6);
    }
    if (activeFilter === 'all') return schedules;
    if (activeFilter === 'today') {
      return schedules.filter(
        (s: any) => s.start_time && new Date(s.start_time).toDateString() === new Date().toDateString(),
      );
    }
    if (activeFilter === 'tomorrow') {
      return schedules.filter(
        (s: any) =>
          s.start_time && new Date(s.start_time).toDateString() === new Date(Date.now() + 86400000).toDateString(),
      );
    }
    return schedules.filter(
      (s: any) => s.start_time && new Date(s.start_time).toDateString() === activeFilter,
    );
  }, [scheduleQuery.data, activeFilter, page]);

  const [resolvedPosters, setResolvedPosters] = useState<string[]>([]);
  const [activePosterIdx, setActivePosterIdx] = useState(0);
  const publicThemeConfig = (
    settingsQuery.data as unknown as { theme_config?: { team_point_posters?: string[] } } | undefined
  )?.theme_config;

  useEffect(() => {
    const rawPosters = showPublicMedia ? publicThemeConfig?.team_point_posters || [] : [];
    if (rawPosters.length === 0) {
      setResolvedPosters([]);
      return;
    }
    const resolveUrls = async () => {
      const urls = await Promise.all(
        rawPosters.map(async (p: string) => {
          if (p.startsWith('b2://') || p.startsWith('r2://')) {
            const key = p.replace(/^(?:b2|r2):\/\//, '');
            try {
              return await storageService.getPresignedUrl(key, 'image/jpeg', 'download');
            } catch {
              return p;
            }
          }
          return p;
        }),
      );
      setResolvedPosters(urls);
    };
    resolveUrls();
  }, [publicThemeConfig?.team_point_posters, showPublicMedia]);

  useEffect(() => {
    if (resolvedPosters.length > 1) {
      const timer = setInterval(() => {
        setActivePosterIdx((prev) => (prev + 1) % resolvedPosters.length);
      }, 4500);
      return () => clearInterval(timer);
    }
  }, [resolvedPosters.length]);

  const handleSearch = (e: React.FormEvent) => {
    e.preventDefault();
    if (searchQuery.trim()) {
      router.push(
        `/participant-result?tenant_id=${encodeURIComponent(tenantId)}&query=${encodeURIComponent(searchQuery.trim())}`,
      );
    }
  };

  const liveSchedules = useMemo(() => {
    if (!scheduleQuery.data) return [];
    return scheduleQuery.data
      .filter((s: any) => String(s.status || '').toLowerCase() === 'ongoing' || String(s.status || '').toLowerCase() === 'upcoming')
      .slice(0, 2);
  }, [scheduleQuery.data]);

  const topUnits = useMemo(() => {
    const data: any[] = organisationQuery.data || [];
    const maxPoints = Math.max(...data.map((r: any) => Number(r.total_points || 0)), 1);
    return [...data]
      .sort((a: any, b: any) => Number(b.total_points || 0) - Number(a.total_points || 0))
      .slice(0, page === 'units' ? undefined : 4)
      .map((unit: any, index: number) => ({
        ...unit,
        rank: index + 1,
        percentage: Math.max((Number(unit.total_points || 0) / maxPoints) * 100, 6),
      }));
  }, [organisationQuery.data, page]);

  const stats = useMemo(() => {
    const campuses = (organisationQuery.data || []).length;
    const publishedCount = groupedItemResults.length;
    const scheduleCount = (scheduleQuery.data || []).length;
    const uniqueParticipants = new Set<string>();
    (publishedResultsQuery.data || []).forEach((r: any) => {
      if (r.chest_number || r.participant_name) {
        uniqueParticipants.add(String(r.chest_number || r.participant_name));
      }
    });
    return {
      campuses,
      publishedCount,
      scheduleCount,
      competitors: uniqueParticipants.size,
    };
  }, [organisationQuery.data, groupedItemResults.length, scheduleQuery.data, publishedResultsQuery.data]);

  const isPageDataLoading = useMemo(() => {
    if (settingsQuery.isLoading) return true;
    if (page === 'schedule' && scheduleQuery.isLoading) return true;
    if (page === 'units' && organisationQuery.isLoading) return true;
    if (page === 'items' && publishedResultsQuery.isLoading) return true;
    return false;
  }, [
    page,
    settingsQuery.isLoading,
    scheduleQuery.isLoading,
    organisationQuery.isLoading,
    publishedResultsQuery.isLoading,
  ]);

  if (publicFeaturesLoading) {
    return (
      <View
        style={{
          flex: 1,
          minHeight: '100vh' as any,
          backgroundColor: '#FDF8F2',
          alignItems: 'center',
          justifyContent: 'center',
        }}
      >
        <Swirling className="w-12 h-12 text-[#1B1A19]" />
      </View>
    );
  }
  if (!showPublicPage) {
    return (
      <PublicUnavailableScreen
        title="Public page unavailable."
        message="The festival administrator has disabled the public page."
      />
    );
  }
  if (
    (page === 'schedule' && !showPublicSchedule) ||
    (page === 'units' && !showPublicBoard) ||
    (page === 'items' && !showPublicResults) ||
    (page === 'media' && !showPublicMedia)
  ) {
    return (
      <PublicUnavailableScreen
        title="This public section is unavailable."
        message="The festival administrator has disabled this public section."
      />
    );
  }

  const leadingTeam = topUnits[0];
  const liveStage = liveSchedules[0];
  const heroPhotoSrc = resolvedPosters[0] || generatedPosters[0]?.resolved_url || EDITORIAL_IMAGES.hero;
  const momentPhoto1 = resolvedPosters[0] || generatedPosters[0]?.resolved_url || EDITORIAL_IMAGES.stage;
  const momentPhoto2 = resolvedPosters[1] || generatedPosters[1]?.resolved_url || EDITORIAL_IMAGES.crowd;
  const latestBulletinResult = groupedItemResults[0];

  const subpageMeta: Record<string, { eyebrow: string; title: string; subtitle: string }> = {
    units: {
      eyebrow: 'Official Championship Standings',
      title: 'Team & House Rankings',
      subtitle: 'Live overall points tallied directly from verified published results.',
    },
    items: {
      eyebrow: 'Verified Verdicts',
      title: 'Published Competition Results',
      subtitle: 'Search by programme name or filter by category to inspect winners and grades.',
    },
    schedule: {
      eyebrow: 'Clash-Free Timetable',
      title: 'Festival Stage Schedule',
      subtitle: 'Track upcoming stage times, venues, and live verification status.',
    },
    media: {
      eyebrow: 'Official Press & Posters',
      title: 'Festival Media & Gallery',
      subtitle: 'Download high-resolution winner posters and stage photography.',
    },
  };

  return (
    <div
      style={{
        flex: 1,
        width: '100%',
        height: '100%',
        minHeight: '100dvh',
        overflowY: 'auto',
        overflowX: 'hidden',
        WebkitOverflowScrolling: 'touch',
        backgroundColor: palette.canvas,
        color: palette.ink,
        fontFamily: '"Plus Jakarta Sans", -apple-system, BlinkMacSystemFont, sans-serif',
      }}
      className="antialiased relative"
    >
      <InitialLoader isReady={isAppReady} brandName={festivalTitle} />

      <Head>
        <title>{festivalTitle} · Official Festival Portal</title>
        <link rel="preconnect" href="https://fonts.googleapis.com" />
        <link rel="preconnect" href="https://fonts.gstatic.com" crossOrigin="anonymous" />
        <link
          href="https://fonts.googleapis.com/css2?family=Bricolage+Grotesque:opsz,wght@12..96,600;12..96,700;12..96,800&family=Plus+Jakarta+Sans:wght@400;500;600;700;800&family=Material+Symbols+Outlined:wght,FILL@100..700,0..1&display=swap"
          rel="stylesheet"
        />
      </Head>

      {/* Clean 3-Zone Editorial Top Navigation */}
      <header
        className="sticky top-0 z-50 border-b border-[#1B1A19]/[0.06]"
        style={{
          backgroundColor: 'rgba(253, 248, 242, 0.9)',
          backdropFilter: 'blur(18px)',
          WebkitBackdropFilter: 'blur(18px)',
        }}
      >
        <div className="max-w-[1240px] mx-auto px-3.5 sm:px-5 lg:px-7 py-2.5 sm:py-3 flex items-center justify-between gap-2.5 sm:gap-4">
          <Link
            href={`/leaderboard?tenant_id=${tenantId}&bypass_html=true`}
            className="flex items-center gap-2 sm:gap-2.5 min-w-0 shrink"
          >
            <img
              src={brandLogo}
              alt={festivalTitle}
              referrerPolicy="no-referrer"
              className="h-9 w-9 rounded-xl border border-[#1B1A19]/10 object-cover bg-white shrink-0"
            />
            <span
              className="text-base sm:text-lg font-extrabold tracking-tight text-[#1B1A19] truncate max-w-[165px] sm:max-w-[260px] lg:max-w-[230px]"
              style={{ fontFamily: '"Bricolage Grotesque", sans-serif' }}
            >
              {festivalTitle}
            </span>
          </Link>

          <nav
            aria-label="Festival sections"
            className="hidden lg:flex items-center gap-1 p-1 rounded-full bg-white/85 border border-[#1B1A19]/10"
          >
            <Link
              href={`/leaderboard?tenant_id=${tenantId}&bypass_html=true`}
              className={`px-3.5 py-1.5 rounded-full text-sm font-bold whitespace-nowrap transition-colors ${
                page === 'landing' ? 'bg-[#FCD919] text-[#1B1A19]' : 'text-[#5A5753] hover:text-[#1B1A19]'
              }`}
            >
              Home
            </Link>
            {showPublicBoard && (
              <Link
                href={`/leaderboard/unit-rankings?tenant_id=${tenantId}`}
                className={`px-3.5 py-1.5 rounded-full text-sm font-bold whitespace-nowrap transition-colors ${
                  page === 'units' ? 'bg-[#FCD919] text-[#1B1A19]' : 'text-[#5A5753] hover:text-[#1B1A19]'
                }`}
              >
                Standings
              </Link>
            )}
            {showPublicResults && (
              <Link
                href={`/leaderboard/item-results?tenant_id=${tenantId}`}
                className={`px-3.5 py-1.5 rounded-full text-sm font-bold whitespace-nowrap transition-colors ${
                  page === 'items' ? 'bg-[#FCD919] text-[#1B1A19]' : 'text-[#5A5753] hover:text-[#1B1A19]'
                }`}
              >
                Results
              </Link>
            )}
            {showPublicSchedule && (
              <Link
                href={`/leaderboard/schedule?tenant_id=${tenantId}`}
                className={`px-3.5 py-1.5 rounded-full text-sm font-bold whitespace-nowrap transition-colors ${
                  page === 'schedule' ? 'bg-[#FCD919] text-[#1B1A19]' : 'text-[#5A5753] hover:text-[#1B1A19]'
                }`}
              >
                Schedule
              </Link>
            )}
            {showPublicMedia && (
              <Link
                href={`/leaderboard/media?tenant_id=${tenantId}`}
                className={`px-3.5 py-1.5 rounded-full text-sm font-bold whitespace-nowrap transition-colors ${
                  page === 'media' ? 'bg-[#FCD919] text-[#1B1A19]' : 'text-[#5A5753] hover:text-[#1B1A19]'
                }`}
              >
                Media
              </Link>
            )}
          </nav>

          <div className="flex items-center gap-2.5 shrink-0">
            <Link
              href="/login"
              className="hidden sm:inline-flex items-center justify-center h-10 px-5 rounded-full bg-[#1B1A19] text-[#FDF8F2] text-xs font-bold whitespace-nowrap hover:opacity-90 transition-opacity"
            >
              Portal Login
            </Link>
            <button
              type="button"
              onClick={() => setIsMobileMenuOpen(!isMobileMenuOpen)}
              aria-label="Toggle navigation menu"
              className="lg:hidden w-11 h-11 rounded-full bg-white border border-[#1B1A19]/10 text-[#1B1A19] flex items-center justify-center"
            >
              <span className="material-symbols-outlined text-xl">
                {isMobileMenuOpen ? 'close' : 'menu'}
              </span>
            </button>
          </div>
        </div>
      </header>

      {/* Mobile & Tablet Navigation Drawer */}
      {isMobileMenuOpen && (
        <div
          className="lg:hidden fixed inset-0 z-40 bg-[#FDF8F2] pt-20 sm:pt-24 px-4 sm:px-6 flex flex-col justify-between gap-6 overflow-y-auto"
          style={{ paddingBottom: 'max(2rem, env(safe-area-inset-bottom))' }}
        >
          <div className="flex flex-col gap-2">
            {[
              { label: 'Home', href: `/leaderboard?tenant_id=${tenantId}&bypass_html=true`, active: page === 'landing', show: true },
              { label: 'Team Standings', href: `/leaderboard/unit-rankings?tenant_id=${tenantId}`, active: page === 'units', show: showPublicBoard },
              { label: 'Individual Rankings', href: `/leaderboard/individual-rankings?tenant_id=${tenantId}`, active: false, show: showPublicBoard },
              { label: 'Published Results', href: `/leaderboard/item-results?tenant_id=${tenantId}`, active: page === 'items', show: showPublicResults },
              { label: 'Stage Schedule', href: `/leaderboard/schedule?tenant_id=${tenantId}`, active: page === 'schedule', show: showPublicSchedule },
              { label: 'Media & Posters', href: `/leaderboard/media?tenant_id=${tenantId}`, active: page === 'media', show: showPublicMedia },
            ]
              .filter((item) => item.show)
              .map((item) => (
                <Link
                  key={item.label}
                  href={item.href}
                  onPress={() => setIsMobileMenuOpen(false)}
                  onClick={() => setIsMobileMenuOpen(false)}
                  className={`px-5 py-3.5 sm:py-4 rounded-2xl text-lg sm:text-xl font-extrabold transition-colors ${
                    item.active ? 'bg-[#FCD919] text-[#1B1A19]' : 'bg-white text-[#1B1A19] border border-[#1B1A19]/10'
                  }`}
                  style={{ fontFamily: '"Bricolage Grotesque", sans-serif' }}
                >
                  {item.label}
                </Link>
              ))}
          </div>
          <div className="grid gap-2.5">
            <Link
              href={`/candidate-search?tenant_id=${tenantId}`}
              onPress={() => setIsMobileMenuOpen(false)}
              onClick={() => setIsMobileMenuOpen(false)}
              className="w-full min-h-[46px] flex items-center justify-center py-3 rounded-full bg-[#B1D577] text-[#1B1A19] text-center font-bold text-sm"
            >
              Candidate Finder
            </Link>
            <Link
              href="/login"
              onPress={() => setIsMobileMenuOpen(false)}
              onClick={() => setIsMobileMenuOpen(false)}
              className="w-full min-h-[46px] flex items-center justify-center py-3 rounded-full bg-[#1B1A19] text-[#FDF8F2] text-center font-bold text-sm"
            >
              Portal Login
            </Link>
          </div>
        </div>
      )}

      <main
        className="max-w-[1240px] mx-auto px-3.5 sm:px-5 lg:px-7 pt-3 sm:pt-4 overflow-x-clip"
        style={{ paddingBottom: 'max(3rem, env(safe-area-inset-bottom))' }}
      >
        {isPageDataLoading && page !== 'landing' ? (
          <div className="min-h-[60vh] flex flex-col items-center justify-center gap-4">
            <Swirling className="w-12 h-12 text-[#1B1A19]" />
            <p className="text-sm font-bold text-[#5A5753]">Loading live festival feed…</p>
          </div>
        ) : (
          <>
            {/* LANDING PAGE WIREFRAME */}
            {page === 'landing' && (
              <div className="space-y-12 md:space-y-16">
                {/* 1. Rounded Multi-Stop Tenant-Tinted Gradient Hero */}
                <section
                  className="relative rounded-t-[24px] sm:rounded-t-[32px] overflow-hidden shadow-[0_28px_64px_-32px_rgba(27,26,25,0.28)]"
                  style={{ background: palette.heroGradientCss }}
                >
                  <EditorialCurvyRibbon
                    idSuffix="react-hero"
                    phrases={[
                      'Live Standings',
                      'Verified Results',
                      'Stage Schedule',
                      'Cultural Moments',
                      'Official Scoreboard',
                    ]}
                  />

                  <div className="relative z-10 px-3.5 sm:px-8 md:px-12 pt-5 sm:pt-8 md:pt-12 pb-14 sm:pb-20 md:pb-24 grid grid-cols-1 lg:grid-cols-12 gap-4 sm:gap-6 lg:gap-x-8 lg:gap-y-5 items-start">
                    {/* First: Hero Visual */}
                    <div className="lg:col-span-5 lg:row-span-2 lg:self-stretch min-w-0">
                      <div className="rounded-[20px] sm:rounded-[28px] overflow-hidden aspect-[4/3] lg:aspect-auto lg:h-full lg:min-h-[340px] border-[3px] sm:border-4 border-[#FDF8F2]/95 shadow-[0_24px_52px_-22px_rgba(27,26,25,0.34)] bg-white/30">
                        <EditorialImageFrame
                          src={heroPhotoSrc}
                          alt={`${festivalTitle} sunlit pavilion and championship trophy`}
                          fallbackTitle={festivalTitle}
                          fallbackAccent={palette.brand}
                          className="w-full h-full object-cover block"
                        />
                      </div>
                    </div>

                    {/* Second: Official Live Festival Portal Widget */}
                    <div
                      className="lg:col-span-7 min-w-0 rounded-[20px] sm:rounded-[26px] p-4 sm:p-6 md:p-8 border border-white/75 shadow-[0_20px_44px_-26px_rgba(27,26,25,0.24)] space-y-4"
                      style={{
                        backgroundColor: 'rgba(253, 248, 242, 0.88)',
                        backdropFilter: 'blur(18px)',
                        WebkitBackdropFilter: 'blur(18px)',
                      }}
                    >
                      <p className="text-[11px] sm:text-xs font-extrabold uppercase tracking-[0.12em] text-[#5A5753] break-words">
                        Official Live Festival Portal &middot; {festivalVenue}
                      </p>
                      <h1
                        className="text-[1.7rem] sm:text-4xl md:text-5xl lg:text-[3.4rem] font-extrabold tracking-tight leading-[1.04] text-[#1B1A19] break-words text-balance"
                        style={{ fontFamily: '"Bricolage Grotesque", sans-serif' }}
                      >
                        {festivalTitle}
                      </h1>
                      <p className="text-sm sm:text-base text-[#443F3A] leading-relaxed max-w-xl">
                        {festivalTagline}
                      </p>

                      <form onSubmit={handleSearch} className="flex flex-col sm:flex-row gap-2.5 pt-1">
                        <input
                          type="search"
                          value={searchQuery}
                          onChange={(e) => setSearchQuery(e.target.value)}
                          placeholder="Search chest number or participant name…"
                          aria-label="Search participant"
                          className="w-full sm:flex-1 h-12 px-5 rounded-full bg-white border border-[#1B1A19]/15 text-base sm:text-sm text-[#1B1A19] placeholder:text-[#7A726A] focus:outline-none focus:border-[#1B1A19]"
                        />
                        <button
                          type="submit"
                          className="w-full sm:w-auto h-12 px-6 rounded-full bg-[#FCD919] text-[#1B1A19] font-extrabold text-sm whitespace-nowrap border border-[#1B1A19]/10 hover:brightness-95 transition-all"
                        >
                          Find Candidate &rarr;
                        </button>
                      </form>

                      <div className="flex flex-wrap items-center gap-x-4 sm:gap-x-5 gap-y-2 pt-1 text-xs font-bold text-[#443F3A]">
                        {showPublicBoard && (
                          <Link href={`/leaderboard/unit-rankings?tenant_id=${tenantId}`} className="py-1 hover:underline">
                            Team Standings &rarr;
                          </Link>
                        )}
                        {showPublicBoard && (
                          <Link href={`/leaderboard/individual-rankings?tenant_id=${tenantId}`} className="py-1 hover:underline">
                            Individual Champions &rarr;
                          </Link>
                        )}
                        {showPublicResults && (
                          <Link href={`/leaderboard/item-results?tenant_id=${tenantId}`} className="py-1 hover:underline">
                            Published Results &rarr;
                          </Link>
                        )}
                      </div>
                    </div>

                    {/* Third: Current #1 Leader Card (after Official Live Festival Portal) */}
                    <div className="lg:col-span-7 min-w-0 rounded-[20px] sm:rounded-[22px] bg-white p-3 sm:p-3.5 border border-[#1B1A19]/10 shadow-[0_20px_44px_-22px_rgba(27,26,25,0.3)] flex flex-col sm:flex-row items-stretch sm:items-center gap-3 sm:gap-3.5">
                      <div className="w-full h-28 sm:w-20 sm:h-20 rounded-2xl overflow-hidden shrink-0 bg-[#F6EFE6]">
                        <EditorialImageFrame
                          src={momentPhoto1}
                          alt="Gold championship trophies and stage instruments"
                          fallbackTitle="Live"
                          fallbackAccent={palette.brand}
                          className="w-full h-full object-cover block"
                        />
                      </div>
                      <div className="min-w-0 flex-1 space-y-1">
                        <span className="block text-[11px] font-extrabold uppercase tracking-[0.08em] text-[#5A5753]">
                          {leadingTeam ? 'Current #1 Leader' : liveStage ? 'On Stage Now' : 'Live Scoreboard'}
                        </span>
                        <p
                          className="text-base font-extrabold text-[#1B1A19] truncate"
                          style={{ fontFamily: '"Bricolage Grotesque", sans-serif' }}
                        >
                          {leadingTeam
                            ? leadingTeam.organisation_name || leadingTeam.name || 'Leading Team'
                            : liveStage
                              ? liveStage.items?.item_name_en || liveStage.items?.name || 'Active Session'
                              : festivalTitle}
                        </p>
                        <p className="text-xs font-semibold text-[#5A5753] tabular-nums">
                          {leadingTeam
                            ? `${Number(leadingTeam.total_points || 0)} pts · ${Number(leadingTeam.first_place_count || 0)} first places`
                            : liveStage
                              ? liveStage.venues?.name || 'Main Stage'
                              : 'Auto-synced verified scores'}
                        </p>
                        <button
                          type="button"
                          onClick={() =>
                            router.push(
                              showPublicBoard
                                ? `/leaderboard/unit-rankings?tenant_id=${tenantId}`
                                : `/leaderboard/item-results?tenant_id=${tenantId}`,
                            )
                          }
                          className="mt-1 inline-flex items-center justify-center min-h-[40px] px-4 py-2 rounded-full bg-[#FCD919] text-[#1B1A19] text-xs font-extrabold"
                        >
                          View Standings
                        </button>
                      </div>
                    </div>
                  </div>

                  <div className="absolute inset-x-0 bottom-[-1px] z-20">
                    <ScallopWaveDivider fill={palette.canvas} height={38} />
                  </div>
                </section>

                {/* 2. Centered Editorial Statement + Color-Block Bento Grid */}
                <section className="space-y-8">
                  <div className="max-w-2xl mx-auto text-center space-y-2.5">
                    <h2
                      className="text-3xl sm:text-4xl md:text-[2.6rem] font-extrabold tracking-tight leading-[1.1] text-[#1B1A19]"
                      style={{ fontFamily: '"Bricolage Grotesque", sans-serif' }}
                    >
                      Every stage, verdict, and celebration in one place{' '}
                      <span className="inline-block px-3.5 py-1 rounded-full bg-[#FCD919] text-[#1B1A19] text-sm sm:text-base font-extrabold align-middle -rotate-3">
                        live &amp; verified
                      </span>
                    </h2>
                    <p className="text-sm sm:text-base text-[#5A5753] leading-relaxed">
                      Real-time house points, verified grades, and clash-free schedules published directly from the official judging desk.
                    </p>
                  </div>

                  <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-12 gap-4">
                    {/* Sunshine Yellow Scoreboard Block */}
                    <div className="lg:col-span-5 rounded-[26px] p-5 sm:p-6 md:p-7 bg-[#FCD919] text-[#1B1A19] flex flex-col justify-between gap-5">
                      <div>
                        <span className="text-xs font-extrabold uppercase tracking-[0.08em] opacity-70">
                          Championship Race
                        </span>
                        <h3
                          className="text-2xl md:text-3xl font-extrabold tracking-tight mt-1"
                          style={{ fontFamily: '"Bricolage Grotesque", sans-serif' }}
                        >
                          Live Scoreboard
                        </h3>
                      </div>
                      <div className="grid grid-cols-2 gap-3 p-3.5 rounded-2xl bg-white/55">
                        <div>
                          <div
                            className="text-2xl sm:text-3xl font-extrabold tabular-nums"
                            style={{ fontFamily: '"Bricolage Grotesque", sans-serif' }}
                          >
                            {stats.campuses}
                          </div>
                          <div className="text-xs font-bold opacity-75">Competing Teams</div>
                        </div>
                        <div>
                          <div
                            className="text-2xl sm:text-3xl font-extrabold tabular-nums"
                            style={{ fontFamily: '"Bricolage Grotesque", sans-serif' }}
                          >
                            {stats.publishedCount}
                          </div>
                          <div className="text-xs font-bold opacity-75">Published Results</div>
                        </div>
                      </div>
                      <p className="text-sm leading-relaxed opacity-85">
                        Scores are tallied automatically the instant judges verify and publish each item.
                      </p>
                    </div>

                    {/* Photo Tile 1 */}
                    <div className="lg:col-span-4 rounded-[26px] overflow-hidden min-h-[200px] sm:min-h-[220px] aspect-[16/10] lg:aspect-auto bg-[#F6EFE6]">
                      <EditorialImageFrame
                        src={EDITORIAL_IMAGES.stage}
                        alt="Gold championship trophies and acoustic instruments"
                        fallbackTitle="Stage & Trophies"
                        fallbackAccent={palette.brand}
                        className="w-full h-full object-cover block"
                      />
                    </div>

                    {/* Tall Photo Tile 2 */}
                    <div className="lg:col-span-3 lg:row-span-2 rounded-[26px] overflow-hidden min-h-[200px] sm:min-h-[240px] aspect-[16/10] lg:aspect-auto bg-[#F6EFE6]">
                      <EditorialImageFrame
                        src={EDITORIAL_IMAGES.crowd}
                        alt="Open-air festival amphitheater with colorful canopy ribbons"
                        fallbackTitle="Festival Courtyard"
                        fallbackAccent={palette.plum}
                        className="w-full h-full object-cover block"
                      />
                    </div>

                    {/* Wide Photo Tile 3 */}
                    <div className="lg:col-span-5 rounded-[26px] overflow-hidden min-h-[200px] sm:min-h-[220px] aspect-[16/10] lg:aspect-auto bg-[#F6EFE6]">
                      <EditorialImageFrame
                        src={resolvedPosters[1] || EDITORIAL_IMAGES.hero}
                        alt="Sunlit festival pavilion with silk drapes and lanterns"
                        fallbackTitle="Festival Pavilion"
                        fallbackAccent={palette.brand}
                        className="w-full h-full object-cover block"
                      />
                    </div>

                    {/* Matcha Lime Schedule Block */}
                    <div className="md:col-span-2 lg:col-span-4 rounded-[26px] p-5 sm:p-6 md:p-7 bg-[#B1D577] text-[#1B1A19] flex flex-col justify-between gap-5">
                      <div>
                        <span className="text-xs font-extrabold uppercase tracking-[0.08em] opacity-70">
                          Across Every Hall
                        </span>
                        <h3
                          className="text-2xl md:text-3xl font-extrabold tracking-tight mt-1"
                          style={{ fontFamily: '"Bricolage Grotesque", sans-serif' }}
                        >
                          Active Programme
                        </h3>
                      </div>
                      <div className="grid grid-cols-2 gap-3 p-3.5 rounded-2xl bg-white/55">
                        <div>
                          <div
                            className="text-2xl sm:text-3xl font-extrabold tabular-nums"
                            style={{ fontFamily: '"Bricolage Grotesque", sans-serif' }}
                          >
                            {stats.scheduleCount}
                          </div>
                          <div className="text-xs font-bold opacity-75">Scheduled Slots</div>
                        </div>
                        <div>
                          <div
                            className="text-2xl sm:text-3xl font-extrabold tabular-nums"
                            style={{ fontFamily: '"Bricolage Grotesque", sans-serif' }}
                          >
                            {stats.competitors}
                          </div>
                          <div className="text-xs font-bold opacity-75">Ranked Entries</div>
                        </div>
                      </div>
                      <p className="text-sm leading-relaxed opacity-85">
                        Clash-free stage calls and real-time updates for participants and audiences.
                      </p>
                    </div>
                  </div>
                </section>

                {/* 3. Wavy-Edge Tenant-Tinted Gradient Band: Leading Teams Podium */}
                {showPublicBoard && (
                  <section
                    id="leaderboard"
                    className="relative -mx-3.5 sm:-mx-5 lg:-mx-7 xl:mx-0 xl:rounded-[32px] overflow-hidden"
                    style={{ background: palette.bandGradientCss }}
                  >
                    <ScallopWaveDivider fill={palette.canvas} flip height={36} />
                    <div className="max-w-[1184px] mx-auto px-4 sm:px-6 md:px-10 py-10 md:py-14 space-y-8">
                      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
                        <div style={{ color: palette.brandInk }}>
                          <p className="text-xs font-extrabold uppercase tracking-[0.12em] opacity-85">
                            Live Championship Podium
                          </p>
                          <h2
                            className="text-2xl sm:text-3xl md:text-4xl font-extrabold tracking-tight mt-1 text-balance"
                            style={{ fontFamily: '"Bricolage Grotesque", sans-serif' }}
                          >
                            Where Talent Meets The Podium
                          </h2>
                          <p className="text-sm opacity-90 mt-1">
                            Top teams leading the overall standings right now.
                          </p>
                        </div>
                        <button
                          type="button"
                          onClick={() => router.push(`/leaderboard/unit-rankings?tenant_id=${tenantId}`)}
                          className="w-full sm:w-auto min-h-[44px] px-5 rounded-full bg-white/95 text-[#1B1A19] text-xs font-extrabold shadow-sm hover:bg-white transition-colors shrink-0"
                        >
                          Full Standings &rarr;
                        </button>
                      </div>

                      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
                        {topUnits.length > 0 ? (
                          topUnits.map((unit: any, idx: number) => {
                            const rankColors = [
                              { bg: '#FCD919', ink: '#1B1A19', label: '1st' },
                              { bg: '#B1D577', ink: '#1B1A19', label: '2nd' },
                              { bg: '#9A7BB5', ink: '#FFFFFF', label: '3rd' },
                              { bg: '#F6EFE6', ink: '#1B1A19', label: `#${idx + 1}` },
                            ];
                            const badge = rankColors[idx] || rankColors[3];
                            return (
                              <button
                                key={unit.organisation_id || idx}
                                type="button"
                                onClick={() => router.push(`/leaderboard/unit-rankings?tenant_id=${tenantId}`)}
                                className="rounded-t-[56px] sm:rounded-t-[110px] rounded-b-[24px] bg-white/95 p-5 sm:p-6 text-center flex flex-col items-center gap-2.5 shadow-[0_20px_40px_-24px_rgba(27,26,25,0.34)] hover:-translate-y-1 transition-transform"
                              >
                                <span
                                  className="w-[52px] h-[52px] rounded-full flex items-center justify-center text-base font-extrabold tabular-nums"
                                  style={{
                                    backgroundColor: badge.bg,
                                    color: badge.ink,
                                    fontFamily: '"Bricolage Grotesque", sans-serif',
                                  }}
                                >
                                  {badge.label}
                                </span>
                                <span
                                  className="text-lg font-extrabold text-[#1B1A19] leading-tight line-clamp-2"
                                  style={{ fontFamily: '"Bricolage Grotesque", sans-serif' }}
                                >
                                  {unit.organisation_name || unit.name || `Team ${idx + 1}`}
                                </span>
                                <span
                                  className="text-3xl font-extrabold text-[#1B1A19] tabular-nums leading-none"
                                  style={{ fontFamily: '"Bricolage Grotesque", sans-serif' }}
                                >
                                  {Number(unit.total_points || 0)}
                                </span>
                                <span className="text-xs font-semibold text-[#5A5753] tabular-nums">
                                  pts &middot; {Number(unit.first_place_count || 0)} gold
                                </span>
                              </button>
                            );
                          })
                        ) : (
                          <div className="col-span-full rounded-[24px] bg-white/95 p-8 text-center text-sm font-semibold text-[#5A5753]">
                            Standings will appear here automatically once the first results are published.
                          </div>
                        )}
                      </div>
                    </div>
                    <ScallopWaveDivider fill={palette.canvas} height={36} />
                  </section>
                )}

                {/* 4. 3-Column Vertical Gallery & Live Moments Strip */}
                <section className="space-y-6">
                  <div className="max-w-xl mx-auto text-center space-y-2">
                    <h2
                      className="text-3xl md:text-4xl font-extrabold tracking-tight text-[#1B1A19]"
                      style={{ fontFamily: '"Bricolage Grotesque", sans-serif' }}
                    >
                      Captured, Shared, and Celebrated Live.
                    </h2>
                    <p className="text-sm text-[#5A5753]">
                      Official winner posters, stage moments, and live announcements straight from the venue.
                    </p>
                  </div>

                  <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
                    <div className="relative rounded-[26px] overflow-hidden min-h-[260px] sm:min-h-[320px] lg:min-h-[340px] border border-[#1B1A19]/10 bg-[#F6EFE6] flex flex-col justify-end">
                      <EditorialImageFrame
                        src={momentPhoto1}
                        alt="Gold trophies and festival stage instruments"
                        fallbackTitle="Stage & Trophies"
                        fallbackAccent={palette.brand}
                        className="absolute inset-0 w-full h-full object-cover"
                      />
                      <div className="relative z-10 p-5 bg-gradient-to-t from-black/80 via-black/35 to-transparent text-white">
                        <span className="text-[11px] font-bold uppercase tracking-wider opacity-85">
                          Festival Gallery
                        </span>
                        <h3
                          className="text-lg font-extrabold mt-0.5"
                          style={{ fontFamily: '"Bricolage Grotesque", sans-serif' }}
                        >
                          Stage &amp; Trophy Spotlight
                        </h3>
                      </div>
                    </div>

                    <div
                      className="rounded-[26px] p-5 sm:p-7 min-h-[240px] sm:min-h-[320px] lg:min-h-[340px] flex flex-col justify-between gap-4"
                      style={{
                        background: `linear-gradient(155deg, ${palette.heroStops[0]} 0%, ${palette.heroStops[1]} 54%, ${palette.plum} 100%)`,
                        color: palette.brandInk,
                      }}
                    >
                      <span className="text-xs font-extrabold uppercase tracking-[0.1em] opacity-90">
                        Live Festival Bulletin
                      </span>
                      <blockquote
                        className="text-lg sm:text-xl md:text-2xl font-bold leading-snug break-words"
                        style={{ fontFamily: '"Bricolage Grotesque", sans-serif' }}
                      >
                        {latestBulletinResult
                          ? `“${latestBulletinResult.participants?.[0]?.name || 'Winner'} claimed top honors in ${latestBulletinResult.item_name}.”`
                          : `“Celebrate ${festivalTitle} — transparent digital judging, instant standings, and clash-free stage timelines.”`}
                      </blockquote>
                      <div className="flex flex-wrap items-center justify-between gap-2 text-xs font-bold opacity-90">
                        <span>
                          {latestBulletinResult
                            ? `${latestBulletinResult.participants?.[0]?.organisation_name || festivalVenue} · Verified`
                            : `${festivalVenue} · Live Desk`}
                        </span>
                        {showPublicMedia && (
                          <Link href={`/leaderboard/media?tenant_id=${tenantId}`} className="underline">
                            Open Gallery &rarr;
                          </Link>
                        )}
                      </div>
                    </div>

                    <div className="md:col-span-2 lg:col-span-1 relative rounded-[26px] overflow-hidden min-h-[260px] sm:min-h-[300px] lg:min-h-[340px] border border-[#1B1A19]/10 bg-[#F6EFE6] flex flex-col justify-end">
                      <EditorialImageFrame
                        src={momentPhoto2}
                        alt="Decorated open-air festival amphitheater with lanterns"
                        fallbackTitle="Festival Courtyard"
                        fallbackAccent={palette.plum}
                        className="absolute inset-0 w-full h-full object-cover"
                      />
                      <div className="relative z-10 p-5 bg-gradient-to-t from-black/80 via-black/35 to-transparent text-white">
                        <span className="text-[11px] font-bold uppercase tracking-wider opacity-85">
                          Live Moments
                        </span>
                        <h3
                          className="text-lg font-extrabold mt-0.5"
                          style={{ fontFamily: '"Bricolage Grotesque", sans-serif' }}
                        >
                          Festival Amphitheater &amp; Venue
                        </h3>
                      </div>
                    </div>
                  </div>
                </section>

                {/* 5. Stage Schedule Preview Section */}
                {showPublicSchedule && (
                  <section id="live-schedule" className="space-y-6">
                    <div className="flex flex-wrap items-end justify-between gap-4">
                      <div>
                        <p className="text-xs font-extrabold uppercase tracking-[0.12em] text-[#5A5753]">
                          Stage Flow &amp; Timings
                        </p>
                        <h2
                          className="text-3xl md:text-4xl font-extrabold tracking-tight text-[#1B1A19] mt-1"
                          style={{ fontFamily: '"Bricolage Grotesque", sans-serif' }}
                        >
                          Upcoming Stages, Built For Clarity
                        </h2>
                      </div>
                      <Link
                        href={`/leaderboard/schedule?tenant_id=${tenantId}`}
                        className="h-10 px-5 rounded-full bg-white border border-[#1B1A19]/15 text-[#1B1A19] text-xs font-extrabold inline-flex items-center hover:border-[#1B1A19]"
                      >
                        Full Timetable &rarr;
                      </Link>
                    </div>

                    {filteredSchedules.length > 0 ? (
                      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
                        {filteredSchedules.map((schedule: any, idx: number) => {
                          const cardTints = ['#FFF5B8', '#E5F2CE', '#EFE8F6'];
                          const tint = cardTints[idx % cardTints.length];
                          const status = getScheduleStatusMeta(schedule);
                          const timeStr = schedule.start_time
                            ? `${formatScheduleTime(schedule.start_time)}${schedule.end_time ? ` – ${formatScheduleTime(schedule.end_time)}` : ''}`
                            : 'Time TBA';
                          return (
                            <button
                              key={schedule.id || idx}
                              type="button"
                              onClick={() => setSelectedSchedule(schedule)}
                              className="text-left rounded-[24px] p-5 border border-[#1B1A19]/10 flex flex-col justify-between gap-4 hover:-translate-y-0.5 transition-transform"
                              style={{ backgroundColor: tint }}
                            >
                              <div className="flex items-center justify-between gap-2 text-xs font-extrabold text-[#1B1A19]">
                                <span className="uppercase tracking-wider">{status.label}</span>
                                <span className="opacity-70 truncate">
                                  {schedule.venues?.name || `Stage ${idx + 1}`}
                                </span>
                              </div>
                              <div>
                                <h3
                                  className="text-xl font-extrabold text-[#1B1A19] leading-snug"
                                  style={{ fontFamily: '"Bricolage Grotesque", sans-serif' }}
                                >
                                  {schedule.items?.item_name_en || schedule.items?.name || 'Programme Session'}
                                </h3>
                                <p className="text-xs font-semibold text-[#443F3A] mt-1">
                                  {schedule.categories?.name || 'General Category'}
                                </p>
                              </div>
                              <div className="pt-3 border-t border-[#1B1A19]/10 flex flex-wrap items-center justify-between gap-2 text-xs font-bold text-[#1B1A19] tabular-nums">
                                <span>{timeStr}</span>
                                <span>Details &rarr;</span>
                              </div>
                            </button>
                          );
                        })}
                      </div>
                    ) : (
                      <div className="rounded-[24px] bg-white border border-dashed border-[#1B1A19]/20 p-10 text-center text-sm text-[#5A5753]">
                        Stage timings will appear here as soon as sessions are scheduled.
                      </div>
                    )}
                  </section>
                )}

                {/* 6. Soft Plum Split CTA */}
                <section className="grid grid-cols-1 md:grid-cols-2 gap-4">
                  <div className="rounded-[24px] sm:rounded-[28px] p-5 sm:p-7 md:p-9 bg-[#9A7BB5] text-white flex flex-col justify-between gap-5">
                    <div className="space-y-2">
                      <span className="text-xs font-extrabold uppercase tracking-[0.1em] opacity-90">
                        Organizers &amp; Team Leaders
                      </span>
                      <h2
                        className="text-2xl md:text-3xl font-extrabold tracking-tight leading-tight text-balance"
                        style={{ fontFamily: '"Bricolage Grotesque", sans-serif' }}
                      >
                        Manage Registrations, Judging &amp; Certificates
                      </h2>
                      <p className="text-sm opacity-90 leading-relaxed">
                        Sign in to enter candidate rosters, check stage calls, or publish official results.
                      </p>
                    </div>
                    <div className="flex flex-col sm:flex-row flex-wrap gap-2.5">
                      <Link
                        href="/login"
                        className="min-h-[44px] px-5 rounded-full bg-[#FCD919] text-[#1B1A19] text-xs font-extrabold inline-flex items-center justify-center"
                      >
                        Admin &amp; Judge Login
                      </Link>
                      <Link
                        href="/team/login"
                        className="min-h-[44px] px-5 rounded-full border border-white/60 text-white text-xs font-bold inline-flex items-center justify-center"
                      >
                        Team Leader Portal
                      </Link>
                    </div>
                  </div>

                  <div className="relative rounded-[24px] sm:rounded-[28px] overflow-hidden min-h-[240px] bg-[#F6EFE6]">
                    <EditorialImageFrame
                      src={EDITORIAL_IMAGES.crowd}
                      alt="Decorated open-air festival courtyard"
                      fallbackTitle="Candidate Finder"
                      fallbackAccent={palette.brand}
                      className="absolute inset-0 w-full h-full object-cover"
                    />
                    <div className="relative z-10 h-full p-5 sm:p-7 md:p-9 flex flex-col justify-end gap-2 bg-gradient-to-t from-black/80 via-black/35 to-transparent text-white">
                      <span className="text-xs font-bold opacity-85">Looking for a participant?</span>
                      <strong
                        className="text-xl sm:text-2xl font-extrabold leading-tight"
                        style={{ fontFamily: '"Bricolage Grotesque", sans-serif' }}
                      >
                        Verify Chest Numbers, Grades &amp; Certificates
                      </strong>
                      <Link
                        href={`/candidate-search?tenant_id=${tenantId}`}
                        className="mt-2 self-stretch sm:self-start min-h-[44px] px-5 rounded-full bg-[#FCD919] text-[#1B1A19] text-xs font-extrabold inline-flex items-center justify-center"
                      >
                        Open Candidate Finder &rarr;
                      </Link>
                    </div>
                  </div>
                </section>
              </div>
            )}

            {/* SUBPAGE HEADER BANNER (units, items, schedule, media) */}
            {page !== 'landing' && subpageMeta[page] && (
              <section
                className="relative rounded-t-[28px] overflow-hidden mb-8"
                style={{ background: palette.bandGradientCss }}
              >
                <div
                  className="px-4 sm:px-6 md:px-10 pt-7 md:pt-10 pb-12 sm:pb-14 flex flex-wrap items-end justify-between gap-4"
                  style={{ color: palette.brandInk }}
                >
                  <div className="space-y-1.5 max-w-2xl">
                    <p className="text-xs font-extrabold uppercase tracking-[0.12em] opacity-85">
                      {subpageMeta[page].eyebrow}
                    </p>
                    <h1
                      className="text-2xl sm:text-4xl md:text-5xl font-extrabold tracking-tight leading-[1.05] text-balance"
                      style={{ fontFamily: '"Bricolage Grotesque", sans-serif' }}
                    >
                      {subpageMeta[page].title}
                    </h1>
                    <p className="text-sm md:text-base opacity-90">{subpageMeta[page].subtitle}</p>
                  </div>
                  {page === 'units' && showPublicBoard && (
                    <Link
                      href={`/leaderboard/individual-rankings?tenant_id=${tenantId}`}
                      className="min-h-[42px] px-5 rounded-full bg-white text-[#1B1A19] text-xs font-extrabold inline-flex items-center shadow-sm"
                    >
                      Individual Rankings &rarr;
                    </Link>
                  )}
                </div>
                <div className="absolute inset-x-0 bottom-[-1px]">
                  <ScallopWaveDivider fill={palette.canvas} height={30} />
                </div>
              </section>
            )}

            {/* UNITS SUBPAGE */}
            {page === 'units' && showPublicBoard && (
              <section className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
                <div className="lg:col-span-8 space-y-3">
                  {topUnits.length > 0 ? (
                    topUnits.map((unit: any, idx: number) => {
                      const rankBg =
                        idx === 0 ? '#FCD919' : idx === 1 ? '#B1D577' : idx === 2 ? '#9A7BB5' : '#F6EFE6';
                      const rankInk = idx === 2 ? '#FFFFFF' : '#1B1A19';
                      return (
                        <div
                          key={unit.organisation_id || idx}
                          className="rounded-[20px] sm:rounded-[22px] bg-white border border-[#1B1A19]/10 p-3.5 sm:p-5 flex items-center justify-between gap-2.5 sm:gap-4"
                        >
                          <div className="flex items-center gap-3 sm:gap-4 min-w-0 flex-1">
                            <span
                              className="w-10 h-10 sm:w-11 sm:h-11 rounded-2xl flex items-center justify-center font-extrabold text-sm sm:text-base tabular-nums shrink-0"
                              style={{
                                backgroundColor: rankBg,
                                color: rankInk,
                                fontFamily: '"Bricolage Grotesque", sans-serif',
                              }}
                            >
                              {String(idx + 1).padStart(2, '0')}
                            </span>
                            <div className="min-w-0 flex-1">
                              <div
                                className="text-base sm:text-lg font-extrabold text-[#1B1A19] leading-snug line-clamp-2 sm:truncate"
                                style={{ fontFamily: '"Bricolage Grotesque", sans-serif' }}
                              >
                                {unit.organisation_name || unit.name || `Team ${idx + 1}`}
                              </div>
                              <div className="text-xs font-semibold text-[#5A5753] tabular-nums">
                                {Number(unit.first_place_count || 0)} 1st &middot;{' '}
                                {Number(unit.second_place_count || 0)} 2nd &middot;{' '}
                                {Number(unit.third_place_count || 0)} 3rd
                              </div>
                            </div>
                          </div>
                          <span
                            className="px-3 sm:px-4 py-1.5 rounded-full bg-[#FDF8F2] border border-[#1B1A19]/10 font-extrabold text-sm sm:text-base text-[#1B1A19] tabular-nums shrink-0"
                            style={{ fontFamily: '"Bricolage Grotesque", sans-serif' }}
                          >
                            {Number(unit.total_points || 0)} pts
                          </span>
                        </div>
                      );
                    })
                  ) : (
                    <div className="rounded-[24px] bg-white border border-dashed border-[#1B1A19]/20 p-10 text-center text-sm text-[#5A5753]">
                      Leaderboard standings will appear here once results are published.
                    </div>
                  )}
                </div>

                <aside className="lg:col-span-4 rounded-[26px] bg-white border border-[#1B1A19]/10 p-5 space-y-4">
                  <div>
                    <h2
                      className="text-lg font-extrabold text-[#1B1A19]"
                      style={{ fontFamily: '"Bricolage Grotesque", sans-serif' }}
                    >
                      Team Point Posters
                    </h2>
                    <p className="text-xs text-[#5A5753]">Latest verified graphics from the media desk</p>
                  </div>
                  <div className="relative aspect-square rounded-2xl overflow-hidden bg-[#F6EFE6] border border-[#1B1A19]/10">
                    {resolvedPosters.length > 0 ? (
                      <>
                        {resolvedPosters.map((url, idx) => (
                          <button
                            key={idx}
                            type="button"
                            onClick={() => setLightboxPosterUrl(url)}
                            className={`absolute inset-0 transition-opacity duration-700 ${
                              idx === activePosterIdx ? 'opacity-100 z-10' : 'opacity-0 z-0 pointer-events-none'
                            }`}
                          >
                            <img
                              src={url}
                              alt="Team point standings poster"
                              referrerPolicy="no-referrer"
                              className="w-full h-full object-cover"
                            />
                          </button>
                        ))}
                        {resolvedPosters.length > 1 && (
                          <div className="absolute bottom-3 left-1/2 -translate-x-1/2 z-20 flex gap-1.5 bg-white/90 px-3 py-1.5 rounded-full border border-[#1B1A19]/10">
                            {resolvedPosters.map((_, idx) => (
                              <button
                                key={idx}
                                type="button"
                                aria-label={`Show poster ${idx + 1}`}
                                onClick={() => setActivePosterIdx(idx)}
                                className={`h-2 rounded-full transition-all ${
                                  idx === activePosterIdx ? 'w-5 bg-[#1B1A19]' : 'w-2 bg-[#1B1A19]/30'
                                }`}
                              />
                            ))}
                          </div>
                        )}
                      </>
                    ) : (
                      <EditorialImageFrame
                        src={EDITORIAL_IMAGES.stage}
                        alt="Team point posters coming soon"
                        fallbackTitle="Posters will appear here"
                        fallbackAccent={palette.brand}
                        className="w-full h-full object-cover"
                      />
                    )}
                  </div>
                </aside>
              </section>
            )}

            {/* ITEMS RESULTS SUBPAGE */}
            {page === 'items' && showPublicResults && (
              <section id="item-results" className="space-y-6">
                <div className="flex flex-col md:flex-row gap-3 items-stretch md:items-center justify-between">
                  <div className="relative w-full md:max-w-md">
                    <span className="material-symbols-outlined absolute left-4 top-1/2 -translate-y-1/2 text-[#5A5753] text-lg">
                      search
                    </span>
                    <input
                      type="search"
                      placeholder="Search by item name…"
                      value={searchTerm}
                      onChange={(e) => setSearchTerm(e.target.value)}
                      className="w-full h-12 rounded-full bg-white border border-[#1B1A19]/15 pl-11 pr-4 text-base sm:text-sm text-[#1B1A19] placeholder:text-[#7A726A] focus:outline-none focus:border-[#1B1A19]"
                    />
                  </div>

                  {availableCategories.length > 0 && (
                    <div className="flex items-center gap-2 overflow-x-auto pb-1">
                      <button
                        type="button"
                        onClick={() => setSelectedCategory(null)}
                        className={`shrink-0 whitespace-nowrap min-h-[40px] px-4 py-2 rounded-full text-xs font-extrabold transition-colors ${
                          !selectedCategory
                            ? 'bg-[#1B1A19] text-white'
                            : 'bg-white border border-[#1B1A19]/15 text-[#5A5753] hover:text-[#1B1A19]'
                        }`}
                      >
                        All Categories
                      </button>
                      {availableCategories.map((cat: string) => (
                        <button
                          key={cat}
                          type="button"
                          onClick={() => setSelectedCategory(cat)}
                          className={`shrink-0 whitespace-nowrap min-h-[40px] px-4 py-2 rounded-full text-xs font-extrabold transition-colors ${
                            selectedCategory === cat
                              ? 'bg-[#FCD919] text-[#1B1A19]'
                              : 'bg-white border border-[#1B1A19]/15 text-[#5A5753] hover:text-[#1B1A19]'
                          }`}
                        >
                          {cat}
                        </button>
                      ))}
                    </div>
                  )}
                </div>

                <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
                  {groupedItemResults.length > 0 ? (
                    groupedItemResults.map((result: any, idx: number) => {
                      const poster = generatedPosters.find(
                        (p: any) =>
                          p.event_id === result.item_id ||
                          p.result_id === result.result_id ||
                          (p.event_name && p.event_name === result.item_name),
                      );
                      return (
                        <article
                          key={result.item_id || idx}
                          className="rounded-[22px] sm:rounded-[24px] bg-white border border-[#1B1A19]/10 p-4 sm:p-5 flex flex-col sm:flex-row gap-4 sm:gap-5 items-start"
                        >
                          <div className="flex-1 w-full min-w-0 space-y-3">
                            <div className="pb-3 border-b border-[#1B1A19]/[0.08]">
                              {result.category && (
                                <span className="text-[11px] font-extrabold uppercase tracking-[0.08em] text-[#5A5753]">
                                  {result.category}
                                </span>
                              )}
                              <h3
                                className="text-lg sm:text-xl font-extrabold text-[#1B1A19] leading-snug break-words"
                                style={{ fontFamily: '"Bricolage Grotesque", sans-serif' }}
                              >
                                {result.item_name}
                              </h3>
                            </div>
                            <div className="space-y-2">
                              {[...result.participants]
                                .sort((a: any, b: any) => a.position - b.position)
                                .map((p: any, pIdx: number) => {
                                  const badgeBg =
                                    p.position === 1
                                      ? '#FCD919'
                                      : p.position === 2
                                        ? '#B1D577'
                                        : p.position === 3
                                          ? '#9A7BB5'
                                          : '#F6EFE6';
                                  const badgeInk = p.position === 3 ? '#FFFFFF' : '#1B1A19';
                                  return (
                                    <div
                                      key={pIdx}
                                      className="flex items-center gap-3 p-2.5 rounded-2xl bg-[#FDF8F2]"
                                    >
                                      <span
                                        className="w-8 h-8 rounded-xl flex items-center justify-center font-extrabold text-xs tabular-nums shrink-0"
                                        style={{ backgroundColor: badgeBg, color: badgeInk }}
                                      >
                                        #{p.position}
                                      </span>
                                      <div className="min-w-0 flex-1">
                                        <div className="font-bold text-sm text-[#1B1A19] line-clamp-2 sm:truncate">
                                          {p.name || p.chest_no}
                                        </div>
                                        <div className="text-xs text-[#5A5753] line-clamp-1">
                                          {p.organisation_name || ''}
                                          {p.grade ? ` · Grade ${p.grade}` : ''}
                                        </div>
                                      </div>
                                    </div>
                                  );
                                })}
                            </div>
                          </div>

                          {poster && poster.resolved_url && (
                            <button
                              type="button"
                              onClick={() => setLightboxPosterUrl(poster.resolved_url)}
                              className="w-full max-w-[220px] sm:max-w-none mx-auto sm:mx-0 sm:w-36 shrink-0 flex flex-col items-center gap-2 group"
                            >
                              <img
                                src={poster.resolved_url}
                                alt={`${result.item_name} result poster`}
                                referrerPolicy="no-referrer"
                                className="w-full aspect-square rounded-2xl object-cover border border-[#1B1A19]/10 group-hover:scale-[1.02] transition-transform"
                              />
                              <span className="text-[11px] font-bold text-[#5A5753]">View Poster</span>
                            </button>
                          )}
                        </article>
                      );
                    })
                  ) : (
                    <div className="col-span-full rounded-[24px] bg-white border border-dashed border-[#1B1A19]/20 p-10 text-center text-sm text-[#5A5753]">
                      No published results match your current filter.
                    </div>
                  )}
                </div>
              </section>
            )}

            {/* SCHEDULE SUBPAGE */}
            {page === 'schedule' && showPublicSchedule && (
              <section id="live-schedule" className="space-y-6">
                <div className="flex flex-nowrap sm:flex-wrap gap-2 overflow-x-auto pb-1">
                  {filterTabs.map((tab) => (
                    <button
                      key={tab.id}
                      type="button"
                      onClick={() => setActiveFilter(tab.id)}
                      className={`shrink-0 whitespace-nowrap min-h-[40px] px-4 py-2 rounded-full text-xs font-extrabold transition-colors ${
                        activeFilter === tab.id
                          ? 'bg-[#1B1A19] text-white'
                          : 'bg-white border border-[#1B1A19]/15 text-[#5A5753] hover:text-[#1B1A19]'
                      }`}
                    >
                      {tab.label}
                    </button>
                  ))}
                </div>

                {filteredSchedules.length > 0 ? (
                  <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
                    {filteredSchedules.map((schedule: any, idx: number) => {
                      const status = getScheduleStatusMeta(schedule);
                      const timeStr = schedule.start_time
                        ? `${formatScheduleTime(schedule.start_time)}${schedule.end_time ? ` – ${formatScheduleTime(schedule.end_time)}` : ''}`
                        : 'Time TBA';
                      const dateLabel = schedule.start_time
                        ? new Date(schedule.start_time).toLocaleDateString([], { month: 'short', day: 'numeric' })
                        : 'TBA';
                      return (
                        <button
                          key={schedule.id || idx}
                          type="button"
                          onClick={() => setSelectedSchedule(schedule)}
                          className="text-left rounded-[24px] bg-white border border-[#1B1A19]/10 p-5 flex flex-col justify-between gap-4 hover:-translate-y-0.5 transition-transform"
                        >
                          <div className="flex items-center justify-between gap-2">
                            <span
                              className="px-3 py-1 rounded-full text-[11px] font-extrabold uppercase tracking-wider"
                              style={{ backgroundColor: status.accentBg, color: status.accentInk }}
                            >
                              {status.label}
                            </span>
                            <span className="text-xs font-bold text-[#5A5753] tabular-nums">{dateLabel}</span>
                          </div>
                          <div>
                            <h3
                              className="text-xl font-extrabold text-[#1B1A19] leading-snug"
                              style={{ fontFamily: '"Bricolage Grotesque", sans-serif' }}
                            >
                              {schedule.items?.item_name_en || schedule.items?.name || 'Programme Session'}
                            </h3>
                            <p className="text-xs font-semibold text-[#5A5753] mt-1">
                              {schedule.categories?.name || 'General Category'}
                            </p>
                          </div>
                          <div className="pt-3 border-t border-[#1B1A19]/[0.08] space-y-1 text-xs font-semibold text-[#443F3A] tabular-nums">
                            <div>Venue: {schedule.venues?.name || `Stage ${idx + 1}`}</div>
                            <div>Time: {timeStr}</div>
                          </div>
                        </button>
                      );
                    })}
                  </div>
                ) : (
                  <div className="rounded-[24px] bg-white border border-dashed border-[#1B1A19]/20 p-10 text-center text-sm text-[#5A5753]">
                    No scheduled sessions found for this date filter.
                  </div>
                )}
              </section>
            )}

            {/* MEDIA CHILDREN SLOT */}
            {children}
          </>
        )}

        {/* Tenant-Tinted Sunset Footer */}
        <footer
          className="mt-12 sm:mt-14 rounded-[24px] sm:rounded-[30px] p-5 sm:p-7 md:p-10 text-[#1B1A19]"
          style={{ background: palette.footerGradientCss }}
        >
          <div className="flex flex-col md:flex-row justify-between gap-7 sm:gap-8">
            <div className="space-y-2 max-w-md">
              <strong
                className="text-xl sm:text-2xl font-extrabold tracking-tight block"
                style={{ fontFamily: '"Bricolage Grotesque", sans-serif' }}
              >
                {festivalTitle}
              </strong>
              <p className="text-sm text-[#1B1A19]/75 leading-relaxed">{festivalTagline}</p>
            </div>
            <div className="grid grid-cols-2 sm:flex sm:flex-wrap gap-6 sm:gap-10 text-sm font-bold">
              <div className="flex flex-col gap-2">
                <span className="text-[11px] font-extrabold uppercase tracking-[0.1em] opacity-60">Explore</span>
                {showPublicBoard && (
                  <Link href={`/leaderboard/unit-rankings?tenant_id=${tenantId}`} className="py-0.5 hover:underline">
                    Team Standings
                  </Link>
                )}
                {showPublicResults && (
                  <Link href={`/leaderboard/item-results?tenant_id=${tenantId}`} className="py-0.5 hover:underline">
                    Published Results
                  </Link>
                )}
                {showPublicSchedule && (
                  <Link href={`/leaderboard/schedule?tenant_id=${tenantId}`} className="py-0.5 hover:underline">
                    Stage Schedule
                  </Link>
                )}
                {showPublicMedia && (
                  <Link href={`/leaderboard/media?tenant_id=${tenantId}`} className="py-0.5 hover:underline">
                    Media &amp; Posters
                  </Link>
                )}
              </div>
              <div className="flex flex-col gap-2">
                <span className="text-[11px] font-extrabold uppercase tracking-[0.1em] opacity-60">Portals</span>
                <Link href="/login" className="py-0.5 hover:underline">
                  Admin &amp; Judge Login
                </Link>
                <Link href="/team/login" className="py-0.5 hover:underline">
                  Team Portal
                </Link>
                <Link href={`/candidate-search?tenant_id=${tenantId}`} className="py-0.5 hover:underline">
                  Candidate Finder
                </Link>
              </div>
            </div>
          </div>
          <div className="mt-6 sm:mt-7 pt-4 border-t border-[#1B1A19]/12 flex flex-wrap justify-between gap-2 text-xs font-semibold text-[#1B1A19]/70">
            <span>&copy; {new Date().getFullYear()} {festivalTitle} &middot; Powered by Festevent</span>
            <span>Live standings &middot; Verified results &middot; Stage schedules</span>
          </div>
        </footer>
      </main>

      {/* Schedule Detail Modal */}
      {selectedSchedule && (
        <div className="fixed inset-0 z-[100] flex items-center justify-center p-3.5 sm:p-4">
          <div
            className="absolute inset-0 bg-[#1B1A19]/60 backdrop-blur-sm"
            onClick={() => setSelectedSchedule(null)}
          />
          <div className="relative bg-[#FDF8F2] border border-[#1B1A19]/15 rounded-[24px] sm:rounded-[28px] max-w-lg w-full max-h-[90dvh] overflow-y-auto p-5 sm:p-7 shadow-2xl space-y-5">
            <button
              type="button"
              onClick={() => setSelectedSchedule(null)}
              aria-label="Close schedule details"
              className="absolute top-4 right-4 sm:top-5 sm:right-5 w-10 h-10 rounded-full bg-white border border-[#1B1A19]/10 text-[#1B1A19] flex items-center justify-center"
            >
              <span className="material-symbols-outlined text-lg">close</span>
            </button>

            {(() => {
              const status = getScheduleStatusMeta(selectedSchedule);
              return (
                <>
                  <div className="pr-10 space-y-2">
                    <span
                      className="inline-block px-3 py-1 rounded-full text-[11px] font-extrabold uppercase tracking-wider"
                      style={{ backgroundColor: status.accentBg, color: status.accentInk }}
                    >
                      {status.label}
                    </span>
                    <h2
                      className="text-2xl font-extrabold text-[#1B1A19] leading-tight"
                      style={{ fontFamily: '"Bricolage Grotesque", sans-serif' }}
                    >
                      {selectedSchedule.items?.item_name_en || selectedSchedule.items?.name || 'Event Item'}
                    </h2>
                    {selectedSchedule.items?.category_name && (
                      <p className="text-xs font-extrabold uppercase tracking-wider text-[#5A5753]">
                        Category: {selectedSchedule.items.category_name}
                      </p>
                    )}
                  </div>

                  <div
                    className="rounded-2xl p-4"
                    style={{ backgroundColor: status.accentBg, color: status.accentInk }}
                  >
                    <div className="font-extrabold text-sm">{status.title}</div>
                    <div className="text-xs opacity-85 mt-1">{status.description}</div>
                  </div>
                </>
              );
            })()}

            <div className="rounded-2xl bg-white border border-[#1B1A19]/10 p-5 space-y-4">
              <div>
                <div className="text-[11px] font-extrabold uppercase tracking-wider text-[#5A5753]">Venue</div>
                <div className="text-base font-bold text-[#1B1A19] mt-0.5">
                  {selectedSchedule.venues?.name || 'TBA'}
                </div>
                {selectedSchedule.venues?.location && (
                  <div className="text-xs text-[#5A5753] mt-0.5">{selectedSchedule.venues.location}</div>
                )}
              </div>
              <div className="h-px bg-[#1B1A19]/10" />
              <div>
                <div className="text-[11px] font-extrabold uppercase tracking-wider text-[#5A5753]">
                  Time &amp; Date
                </div>
                <div className="text-base font-bold text-[#1B1A19] mt-0.5 tabular-nums">
                  {selectedSchedule.start_time ? formatScheduleTime(selectedSchedule.start_time) : 'TBA'}
                  {selectedSchedule.end_time ? ` – ${formatScheduleTime(selectedSchedule.end_time)}` : ''}
                </div>
                {selectedSchedule.start_time && (
                  <div className="text-xs text-[#5A5753] mt-0.5">
                    {new Date(selectedSchedule.start_time).toLocaleDateString([], {
                      weekday: 'long',
                      year: 'numeric',
                      month: 'long',
                      day: 'numeric',
                    })}
                  </div>
                )}
              </div>
              {selectedSchedule.judges && (
                <>
                  <div className="h-px bg-[#1B1A19]/10" />
                  <div>
                    <div className="text-[11px] font-extrabold uppercase tracking-wider text-[#5A5753]">
                      Assigned Judges
                    </div>
                    <div className="text-sm font-semibold text-[#1B1A19] mt-0.5">
                      {Array.isArray(selectedSchedule.judges)
                        ? selectedSchedule.judges.map((j: any) => j.name || j).join(', ')
                        : selectedSchedule.judges}
                    </div>
                  </div>
                </>
              )}
            </div>

            <button
              type="button"
              onClick={() => setSelectedSchedule(null)}
              className="w-full h-12 rounded-full bg-[#1B1A19] text-[#FDF8F2] font-bold text-sm"
            >
              Close Details
            </button>
          </div>
        </div>
      )}

      {/* In-App Poster Lightbox Modal */}
      {lightboxPosterUrl && (
        <div
          className="fixed inset-0 z-[110] flex items-center justify-center p-4 bg-[#1B1A19]/85 backdrop-blur-md"
          onClick={() => setLightboxPosterUrl(null)}
        >
          <div
            className="relative max-w-3xl w-full flex flex-col items-center gap-4"
            onClick={(e) => e.stopPropagation()}
          >
            <button
              type="button"
              onClick={() => setLightboxPosterUrl(null)}
              aria-label="Close poster preview"
              className="self-end h-10 px-4 rounded-full bg-white text-[#1B1A19] font-extrabold text-xs"
            >
              Close &times;
            </button>
            <img
              src={lightboxPosterUrl}
              alt="Published festival poster"
              referrerPolicy="no-referrer"
              className="max-h-[82dvh] max-w-full w-auto rounded-2xl shadow-2xl border border-white/20 object-contain"
            />
          </div>
        </div>
      )}
    </div>
  );
}
