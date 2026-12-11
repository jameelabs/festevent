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

  if (publicFeaturesLoading) return <View style={{ flex: 1, minHeight: '100vh' as any, backgroundColor: '#F6F7FB', alignItems: 'center', justifyContent: 'center' }}><ActivityIndicator size="large" color="#0073EA" /></View>;
  if (!participantResultsEnabled) return <PublicUnavailableScreen title="Participant results unavailable." message="The festival administrator has disabled participant results." />;

  return (
    <div style={{ flex: 1, width: "100%", minHeight: "100vh", overflowY: "auto", overflowX: "hidden", backgroundColor: "#F6F7FB", color: "#181B34" }} className="bg-festevent-bg text-festevent-body font-body-md antialiased">
      <Head>
        <title>Search Results · Festevent</title>
        <meta name="description" content="Search published competition results and standings on Festevent." />
      </Head>
      
      {/* TopNavBar */}
      <nav className="bg-white border-b border-festevent-border sticky top-0 z-50 shadow-sm w-full">
        <div className="flex items-center px-gutter py-3.5 max-w-container-max mx-auto">
          <TouchableOpacity onPress={() => router.back()} className="mr-4 text-festevent-primary flex flex-row items-center gap-1 hover:opacity-80">
            <ArrowLeft size={20} color="#0073EA" />
            <Text className="text-festevent-primary font-title-md font-semibold">Back</Text>
          </TouchableOpacity>
          <a className="font-headline-lg text-headline-lg font-black text-festevent-heading tracking-tight flex items-center gap-2" href={`/leaderboard?tenant_id=${tenantId}&bypass_html=true`}>
            <span className="text-xl font-bold tracking-tight" style={{ color: "#181B34" }}>Festevent</span>
          </a>
        </div>
      </nav>

      <main className="px-gutter py-12 max-w-4xl mx-auto">
        <div className="text-center mb-10">
          <h1 className="font-headline-lg text-headline-lg text-festevent-heading mb-2">Search Results</h1>
          <p className="font-body-lg text-body-lg text-festevent-body">
            Showing results for <span className="font-bold text-festevent-primary">"{query}"</span>
          </p>
        </div>

        {publishedResultsQuery.isLoading || settingsQuery.isLoading ? (
          <div className="flex justify-center py-20">
            <ActivityIndicator size="large" color="#0073EA" />
          </div>
        ) : matchingResults.length === 0 ? (
          <div className="bg-white rounded-xl border border-festevent-border p-12 text-center shadow-sm flex flex-col items-center">
            <span className="material-symbols-outlined text-festevent-body mb-4" style={{fontFamily:"'Material Symbols Outlined'", fontSize: 48}}>search_off</span>
            <h3 className="font-title-md text-title-md text-festevent-heading font-bold mb-2">No results found</h3>
            <p className="text-festevent-body">We couldn't find any published results matching that chest number or name.</p>
          </div>
        ) : (
          <div className="space-y-5">
            {matchingResults.map((result, idx) => (
              <div key={idx} className="bg-white rounded-xl border border-festevent-border border-l-4 border-l-[#0073EA] overflow-hidden shadow-sm hover:shadow-md transition-shadow">
                <div className="bg-[#FAFBFD] px-6 py-4 border-b border-festevent-border flex justify-between items-center">
                  <div>
                    <h3 className="font-title-md text-title-md text-festevent-heading font-bold">{result.item_name}</h3>
                    <p className="font-label-sm text-label-sm text-festevent-primary uppercase tracking-wider mt-1">
                      {result.participant_category_code} {result.festival_level ? `• ${result.festival_level}` : ''}
                    </p>
                  </div>
                  <div className="text-right text-xs text-festevent-body font-label-sm">
                    {result.published_at ? new Date(result.published_at).toLocaleDateString() : ''}
                  </div>
                </div>
                <div className="p-6">
                  {(result as any).matchedParticipants.map((p: any, pIdx: number) => (
                    <div key={pIdx} className="flex items-center justify-between border-b border-festevent-border last:border-0 py-3 last:pb-0 first:pt-0">
                      <div>
                        <Text className="font-body-lg text-body-lg text-festevent-heading font-bold">{p.name || 'Unknown'}</Text>
                        <Text className="font-body-md text-body-md text-festevent-body">Chest No: {p.chest_no}</Text>
                        <Text className="font-body-md text-body-md text-festevent-body text-sm mt-1">{p.team_name}</Text>
                      </div>
                      <div className="flex flex-col items-end gap-1">
                        {p.position && (
                          <div className="bg-amber-100 text-amber-800 px-3 py-1 rounded-full flex flex-row items-center gap-1">
                            <Medal size={14} color="#b45309" />
                            <Text className="text-amber-800 text-xs font-bold uppercase tracking-wider">{p.position}{p.position === 1 ? 'st' : p.position === 2 ? 'nd' : p.position === 3 ? 'rd' : 'th'} Place</Text>
                          </div>
                        )}
                        {p.grade && (
                          <div className="bg-green-100 text-green-800 px-3 py-1 rounded-full flex flex-row items-center gap-1">
                            <Award size={14} color="#166534" />
                            <Text className="text-green-800 text-xs font-bold uppercase tracking-wider">{p.grade} Grade</Text>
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

