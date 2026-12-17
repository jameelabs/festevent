import React, { useMemo } from 'react';
import Head from 'expo-router/head';
import { View, Text, StyleSheet, TouchableOpacity, ScrollView, ActivityIndicator } from 'react-native';
import { useLocalSearchParams, useRouter } from 'expo-router';
import { useAuthStore } from '../../core/store/authStore';
import { useGetPublicLeaderboardSettings } from '../../core/hooks/useLeaderboardSettings';
import { usePublicPublishedResults } from '../../core/hooks/useLeaderboard';
import { useTenantFeatures } from '../../core/hooks/useTenantFeatures';
import { PublicUnavailableScreen } from '../../components/publicLanding/PublicUnavailableScreen';
import { ArrowLeft, Award, Medal } from 'lucide-react-native';

export default function ParticipantResultPage() {
  const router = useRouter();
  const { tenant_id: queryTenantId, query: searchQueryParam } = useLocalSearchParams<{ tenant_id?: string, query?: string }>();
  const { tenant_id: authTenantId } = useAuthStore();
  const tenantId = (Array.isArray(queryTenantId) ? queryTenantId[0] : queryTenantId) || authTenantId || 'f87172d1-ed27-4db4-842c-cc00d3d56de2';
  const query = Array.isArray(searchQueryParam) ? searchQueryParam[0] : (searchQueryParam || '');
  const { settings: publicFeatures, isLoading: publicFeaturesLoading } = useTenantFeatures(tenantId, true);
  const participantResultsEnabled = publicFeatures.modules.public_page
    && publicFeatures.sections.public_page.results
    && publicFeatures.sections.public_page.participant_results;

  const settingsQuery = useGetPublicLeaderboardSettings(tenantId);
  const festivalId = settingsQuery.data?.festival_id;

  const publishedResultsQuery = usePublicPublishedResults(
    tenantId, festivalId, !publicFeaturesLoading && participantResultsEnabled && !!tenantId && !!festivalId,
    true, 'participant_results',
  );

  const matchingResults = useMemo(() => {
    if (!publishedResultsQuery.data || !query.trim()) return [];
    const lowerQuery = query.toLowerCase().trim();
    
    return publishedResultsQuery.data.filter(r => {
      const participants = (r as any).participants ?? [{ name: r.participant_name, chest_no: r.chest_number }];
      return participants.some((p: any) =>
        (p.chest_no && p.chest_no.toLowerCase().includes(lowerQuery)) || 
        (p.name && p.name.toLowerCase().includes(lowerQuery))
      );
    }).map(r => {
      const participants = (r as any).participants ?? [{ name: r.participant_name, chest_no: r.chest_number }];
      const matches = participants.filter((p: any) =>
        (p.chest_no && p.chest_no.toLowerCase().includes(lowerQuery)) || 
        (p.name && p.name.toLowerCase().includes(lowerQuery))
      );
      return { ...r, matchedParticipants: matches };
    });
  }, [publishedResultsQuery.data, query]);

  if (publicFeaturesLoading) return <View style={{ flex: 1, minHeight: '100dvh' as any, backgroundColor: '#ECE7E8', alignItems: 'center', justifyContent: 'center' }}><ActivityIndicator size="large" color="#0B70B8" /></View>;
  if (!participantResultsEnabled) return <PublicUnavailableScreen title="Participant results unavailable." message="The festival administrator has disabled participant results." />;

  return (
    <div style={{ flex: 1, width: "100%", height: "100%", minHeight: "100dvh", overflowY: "auto", overflowX: "hidden", WebkitOverflowScrolling: "touch", backgroundColor: "#ECE7E8", color: "#1D1E20" }} className="antialiased">
      <Head>
        <title>Search Results · Festevent</title>
        <meta name="description" content="Search published competition results and standings on Festevent." />
      </Head>

      <div style={{ height: 4, width: '100%', background: 'linear-gradient(90deg, #0B70B8 0%, #0C8B69 25%, #F2A723 50%, #E85A28 75%, #F3B5C2 100%)' }} />

      {/* Apple Liquid Glass Sticky Nav */}
      <nav style={{ position: 'sticky', top: 0, zIndex: 50, padding: '12px 14px' }}>
        <div style={{ maxWidth: 1120, margin: '0 auto', display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 12, padding: '10px 16px', borderRadius: 999, background: 'rgba(236, 231, 232, 0.78)', backdropFilter: 'blur(22px) saturate(180%)', WebkitBackdropFilter: 'blur(22px) saturate(180%)', border: '1px solid rgba(29, 30, 32, 0.1)', boxShadow: '0 14px 34px -18px rgba(29, 30, 32, 0.22)' }}>
          <TouchableOpacity onPress={() => router.back()} className="flex flex-row items-center gap-1.5 min-h-[36px] hover:opacity-80">
            <ArrowLeft size={18} color="#1D1E20" />
            <Text style={{ color: '#1D1E20', fontWeight: '700', fontSize: 14 }}>Back</Text>
          </TouchableOpacity>
          <a style={{ display: 'flex', alignItems: 'center', gap: 8, textDecoration: 'none', minWidth: 0 }} href={`/leaderboard?tenant_id=${tenantId}&bypass_html=true`}>
            <img src="/brand/festevent-icon-192.png" alt="Festevent" style={{ width: 26, height: 26, borderRadius: 7 }} />
            <span style={{ color: '#1D1E20', fontWeight: 800, fontSize: 16, letterSpacing: '-0.03em' }}>festevent</span>
            <span style={{ background: '#F3B5C2', color: '#1D1E20', fontSize: 11, fontWeight: 800, padding: '2px 7px', borderRadius: 999 }}>26</span>
          </a>
        </div>
      </nav>

      <main className="px-4 sm:px-6 py-8 sm:py-10 max-w-4xl mx-auto">
        <div className="text-center mb-10">
          <span style={{ display: 'inline-block', background: '#F3B5C2', color: '#1D1E20', fontSize: 11, fontWeight: 800, letterSpacing: '0.12em', textTransform: 'uppercase', padding: '5px 12px', borderRadius: 999, marginBottom: 12 }}>Official Lookup</span>
          <h1 style={{ color: '#1D1E20', fontSize: 'clamp(1.8rem, 4vw, 2.75rem)', fontWeight: 800, letterSpacing: '-0.04em', marginBottom: 6 }}>Search Results</h1>
          <p style={{ color: '#5C5B5D', fontSize: 15 }}>
            Showing results for <span style={{ fontWeight: 800, color: '#0B70B8' }}>&ldquo;{query}&rdquo;</span>
          </p>
        </div>

        {publishedResultsQuery.isLoading || settingsQuery.isLoading ? (
          <div className="flex justify-center py-20">
            <ActivityIndicator size="large" color="#0B70B8" />
          </div>
        ) : matchingResults.length === 0 ? (
          <div style={{ background: 'rgba(255,255,255,0.82)', borderRadius: 24, border: '1px solid rgba(29,30,32,0.1)', padding: 48, textAlign: 'center', backdropFilter: 'blur(20px)' }} className="flex flex-col items-center">
            <span className="material-symbols-outlined mb-4" style={{ fontFamily: "'Material Symbols Outlined'", fontSize: 48, color: '#5C5B5D' }}>search_off</span>
            <h3 style={{ color: '#1D1E20', fontWeight: 800, fontSize: 18, marginBottom: 6 }}>No results found</h3>
            <p style={{ color: '#5C5B5D', fontSize: 14 }}>We couldn&apos;t find any published results matching that chest number or name.</p>
          </div>
        ) : (
          <div className="space-y-5">
            {matchingResults.map((result, idx) => (
              <div key={idx} style={{ background: 'rgba(255,255,255,0.86)', borderRadius: 22, border: '1px solid rgba(29,30,32,0.1)', borderLeft: '5px solid #0B70B8', overflow: 'hidden', boxShadow: '0 14px 30px -20px rgba(29,30,32,0.18)' }}>
                <div style={{ background: '#F2EDEE', padding: '14px 18px', borderBottom: '1px solid rgba(29,30,32,0.08)', display: 'flex', flexWrap: 'wrap', justifyContent: 'space-between', alignItems: 'center', gap: 8 }}>
                  <div className="min-w-0 flex-1">
                    <h3 style={{ color: '#1D1E20', fontWeight: 800, fontSize: 17, margin: 0, overflowWrap: 'anywhere' }}>{result.item_name}</h3>
                    <p style={{ color: '#0B70B8', fontWeight: 700, fontSize: 11, textTransform: 'uppercase', letterSpacing: '0.08em', marginTop: 4 }}>
                      {result.participant_category_code} {result.festival_level ? `• ${result.festival_level}` : ''}
                    </p>
                  </div>
                  <div style={{ color: '#5C5B5D', fontSize: 12, fontWeight: 600 }}>
                    {result.published_at ? new Date(result.published_at).toLocaleDateString() : ''}
                  </div>
                </div>
                <div className="px-4 py-4 sm:px-6 sm:py-5">
                  {(result as any).matchedParticipants.map((p: any, pIdx: number) => (
                    <div key={pIdx} style={{ borderBottom: '1px solid rgba(29,30,32,0.08)' }} className="flex flex-wrap sm:flex-nowrap items-start sm:items-center justify-between gap-3 last:border-0 py-3 last:pb-0 first:pt-0">
                      <div className="min-w-0 flex-1">
                        <Text style={{ color: '#1D1E20', fontSize: 15.5, fontWeight: '800' }}>{p.name || 'Unknown'}</Text>
                        <Text style={{ color: '#5C5B5D', fontSize: 13 }}>Chest No: {p.chest_no}</Text>
                        <Text style={{ color: '#5C5B5D', fontSize: 12.5, marginTop: 2 }}>{p.team_name}</Text>
                      </div>
                      <div className="flex flex-row sm:flex-col flex-wrap items-end gap-1.5 shrink-0">
                        {p.position && (
                          <div style={{ background: 'rgba(242, 167, 35, 0.2)', padding: '4px 10px', borderRadius: 999 }} className="flex flex-row items-center gap-1">
                            <Medal size={14} color="#92400E" />
                            <Text style={{ color: '#92400E', fontSize: 11, fontWeight: '800', textTransform: 'uppercase' }}>{p.position}{p.position === 1 ? 'st' : p.position === 2 ? 'nd' : p.position === 3 ? 'rd' : 'th'} Place</Text>
                          </div>
                        )}
                        {p.grade && (
                          <div style={{ background: 'rgba(12, 139, 105, 0.16)', padding: '4px 10px', borderRadius: 999 }} className="flex flex-row items-center gap-1">
                            <Award size={14} color="#065F46" />
                            <Text style={{ color: '#065F46', fontSize: 11, fontWeight: '800', textTransform: 'uppercase' }}>{p.grade} Grade</Text>
                          </div>
                        )}
                      </div>
                    </div>
                  ))}
                </div>
              </div>
            ))}
          </div>
        )}
      </main>
    </div>
  );
}

