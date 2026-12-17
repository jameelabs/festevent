import React, { useState, useEffect } from 'react';
import { View, Text, TouchableOpacity, ScrollView, Image, ActivityIndicator, Platform } from 'react-native';
import { useLocalSearchParams } from 'expo-router';
import { SahithyolsavLandingPage } from '../../../components/publicLanding/SahithyolsavLandingPage.web';
import { useQuery } from '@tanstack/react-query';
import { apiClient } from '../../../core/config/apiClient';
import { storageService } from '../../../services/storage/storageService';
import { Download, Play, X, Maximize2 } from 'lucide-react-native';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { useTenantFeatures } from '@/core/hooks/useTenantFeatures';
import { PublicUnavailableScreen } from '@/components/publicLanding/PublicUnavailableScreen';

type PublicMediaCard = {
  id: string;
  render_hash: string;
  event_name: string;
  created_at: string;
  download_url?: string;
  resolutions: Record<string, string | undefined>;
};

const DEFAULT_TENANT_ID = '45a0c1a0-bda0-4806-8477-f3fd3d6dfbbe';
const signedUrlCache = new Map<string, { url: string, expires: number }>();

export default function PublicMediaCenter() {
  const params = useLocalSearchParams();
  const rawTenantId = Array.isArray(params.tenant_id) ? params.tenant_id[0] : (params.tenant_id as string | undefined);
  const tenantId = rawTenantId || DEFAULT_TENANT_ID;
  const festivalIdParam = Array.isArray(params.festival_id) ? params.festival_id[0] : (params.festival_id as string | undefined);
  const { settings: publicFeatures, isLoading: publicFeaturesLoading } = useTenantFeatures(tenantId, true);
  const [isFullscreen, setIsFullscreen] = useState(false);
  const [activeSlide, setActiveSlide] = useState(0);

  const { data: festivalInfo } = useQuery({
    queryKey: ['public-tenant-festival', tenantId],
    queryFn: async () => {
      if (Platform.OS === 'web' || !tenantId) return null;
      const { data, error } = await apiClient
        .from('festival_calendar')
        .select('id, custom_name')
        .eq('tenant_id', tenantId)
        .eq('is_active', true)
        .single();
      if (error) return null;
      return data;
    },
    enabled: Platform.OS !== 'web' && !!tenantId && !publicFeaturesLoading && publicFeatures.modules.public_page && publicFeatures.sections.public_page.media
  });

  const { data: posters = [], isLoading } = useQuery<PublicMediaCard[]>({
    queryKey: ['public-generated-posters', tenantId, festivalIdParam || festivalInfo?.id || 'active'],
    queryFn: async (): Promise<PublicMediaCard[]> => {
      if (Platform.OS === 'web') {
        const qs = new URLSearchParams({ tenant_id: tenantId, section: 'media' });
        if (festivalIdParam) qs.set('festival_id', festivalIdParam);
        const res = await fetch(`/api/public-media?${qs.toString()}`, {
          cache: 'no-store',
          credentials: 'omit',
          headers: { Accept: 'application/json' },
        });
        if (!res.ok) throw new Error('Public media is unavailable');
        const payload = await res.json();
        if (payload?.enabled === false || !Array.isArray(payload?.items)) return [];
        return payload.items.map((item: any) => ({
          id: item.id,
          render_hash: item.render_hash,
          event_name: item.title || 'Event Media',
          created_at: item.created_at,
          download_url: item.original_download_path || item.download_url || item.image_url,
          resolutions: {
            hd: item.image_url,
            thumb: item.thumb_url || item.image_url,
          },
        }));
      }

      if (!festivalInfo?.id) return [];
      const { data, error } = await apiClient
        .from('generated_assets')
        .select(`
          *,
          item:items(item_name_en, item_name_ml, item_type),
          result:results(public_result_no, public_visible)
        `)
        .eq('festival_id', festivalInfo.id)
        .order('created_at', { ascending: false });
        
      if (error) throw error;
      
      const grouped = (data as any[]).reduce((acc, curr, idx) => {
        if (curr.is_current === false) return acc;
        if (curr.visibility_status && curr.visibility_status !== 'published') return acc;
        if (curr.result && curr.result.public_visible === false) return acc;
        const key = curr.render_hash || `_ungrouped_${idx}`;
        if (!acc[key]) {
          acc[key] = {
            id: curr.id,
            render_hash: key,
            event_name: curr.event_name || curr.item?.item_name_en || curr.item?.item_name_ml || 'Event Media',
            created_at: curr.created_at,
            resolutions: {}
          };
        }
        acc[key].resolutions[curr.resolution] = curr.public_url;
        return acc;
      }, {} as Record<string, any>);
      
      const resultAssets = Object.values(grouped) as any[];
      
      for (const asset of resultAssets) {
        for (const res of Object.keys(asset.resolutions)) {
          let url = asset.resolutions[res];
          if (url && (url.startsWith('b2://') || url.startsWith('r2://'))) {
            const objectKey = url.replace(/^(?:b2|r2):\/\//, '');
            try {
              const now = Date.now();
              const storageKey = `presigned_${objectKey}`;
              let cachedUrl = signedUrlCache.get(objectKey)?.url;
              
              if (!cachedUrl) {
                const persisted = await AsyncStorage.getItem(storageKey);
                if (persisted) {
                   const parsed = JSON.parse(persisted);
                   if (parsed.expires > now) {
                     cachedUrl = parsed.url;
                   }
                }
              }

              if (cachedUrl) {
                asset.resolutions[res] = cachedUrl;
              } else {
                const signedUrl = await storageService.getPresignedUrl(objectKey, 'image/jpeg', 'download');
                asset.resolutions[res] = signedUrl;
                const expires = now + 55 * 60 * 1000;
                signedUrlCache.set(objectKey, { url: signedUrl, expires });
                AsyncStorage.setItem(storageKey, JSON.stringify({ url: signedUrl, expires })).catch(console.error);
              }
            } catch (e) {
              console.error('Failed to presign URL', e);
            }
          }
        }
      }
      return resultAssets;
    },
    enabled: (Platform.OS === 'web' || !!festivalInfo?.id) && !publicFeaturesLoading && publicFeatures.modules.public_page && publicFeatures.sections.public_page.media,
  });

  useEffect(() => {
    let interval: NodeJS.Timeout;
    if (isFullscreen && posters.length > 0) {
      interval = setInterval(() => {
        setActiveSlide((prev) => (prev + 1) % posters.length);
      }, 5000);
    }
    return () => clearInterval(interval);
  }, [isFullscreen, posters.length]);

  if (publicFeaturesLoading) {
    return (
      <View style={{ flex: 1, alignItems: 'center', justifyContent: 'center', backgroundColor: '#FDF8F2' }}>
        <ActivityIndicator size="large" color="#1B1A19" />
      </View>
    );
  }
  if (!publicFeatures.modules.public_page || !publicFeatures.sections.public_page.media) {
    return <PublicUnavailableScreen title="Public media unavailable." message="The festival administrator has disabled the public media section." />;
  }

  const handleDownload = (url: string, filename: string) => {
    const a = document.createElement('a');
    a.href = url;
    a.download = filename;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
  };

  return (
    <>
      <SahithyolsavLandingPage page="media">
        <div className="w-full pb-12 relative z-10">
          <div className="flex flex-col sm:flex-row justify-between items-start sm:items-center mb-6 gap-4 bg-white p-5 rounded-[24px] border border-[#1B1A19]/10">
            <div>
              <h2
                className="text-xl font-extrabold text-[#1B1A19] tracking-tight"
                style={{ fontFamily: '"Bricolage Grotesque", sans-serif' }}
              >
                Official Posters &amp; Event Media
              </h2>
              <p className="text-[#5A5753] text-xs font-medium mt-0.5">
                {posters.length > 0
                  ? `${posters.length} published assets ready to download or present`
                  : 'Download and share official festival photos and winner posters'}
              </p>
            </div>

            {posters.length > 0 && (
              <button
                type="button"
                onClick={() => setIsFullscreen(true)}
                className="w-full sm:w-auto justify-center min-h-[44px] bg-[#FCD919] hover:brightness-95 text-[#1B1A19] px-5 py-2.5 rounded-full flex items-center gap-2 font-extrabold text-xs transition-all border border-[#1B1A19]/10"
              >
                <Play size={15} color="#1B1A19" fill="#1B1A19" />
                Start Presentation
              </button>
            )}
          </div>

          {isLoading ? (
            <div className="flex flex-col items-center justify-center py-20 gap-4">
              <ActivityIndicator size="large" color="#1B1A19" />
              <p className="text-[#5A5753] text-sm font-bold">Loading published media…</p>
            </div>
          ) : posters.length === 0 ? (
            <div className="text-center py-16 px-6 bg-white rounded-[26px] border border-dashed border-[#1B1A19]/20">
              <span className="material-symbols-outlined text-5xl text-[#5A5753]/45 mb-3 block">
                image_not_supported
              </span>
              <h3
                className="text-lg text-[#1B1A19] font-extrabold"
                style={{ fontFamily: '"Bricolage Grotesque", sans-serif' }}
              >
                No posters published yet
              </h3>
              <p className="text-xs text-[#5A5753] mt-1">
                Official congratulation posters and stage highlights will appear here automatically.
              </p>
            </div>
          ) : (
            <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 lg:grid-cols-4 gap-5">
              {posters.map((poster, idx) => {
                const thumbUrl =
                  poster.resolutions.thumb ||
                  poster.resolutions.hd ||
                  poster.resolutions.standard ||
                  poster.resolutions.share ||
                  (Object.values(poster.resolutions)[0] as string);
                const fullUrl =
                  poster.download_url || poster.resolutions.hd || poster.resolutions.standard || thumbUrl;
                return (
                  <article
                    key={poster.id || idx}
                    className="bg-white border border-[#1B1A19]/10 rounded-[24px] overflow-hidden group hover:-translate-y-0.5 transition-transform flex flex-col"
                  >
                    <button
                      type="button"
                      onClick={() => {
                        setActiveSlide(idx);
                        setIsFullscreen(true);
                      }}
                      className="aspect-square w-full relative bg-[#F6EFE6] overflow-hidden block"
                    >
                      {thumbUrl ? (
                        <img
                          src={thumbUrl}
                          alt={poster.event_name}
                          referrerPolicy="no-referrer"
                          className="w-full h-full object-cover group-hover:scale-[1.03] transition-transform duration-300"
                        />
                      ) : (
                        <div className="w-full h-full flex items-center justify-center text-[#5A5753] text-xs font-bold">
                          No Preview
                        </div>
                      )}
                    </button>
                    <div className="p-4 flex-1 flex flex-col justify-between gap-3">
                      <h4
                        className="text-[#1B1A19] font-extrabold text-sm line-clamp-2 leading-snug"
                        style={{ fontFamily: '"Bricolage Grotesque", sans-serif' }}
                      >
                        {poster.event_name}
                      </h4>
                      <button
                        type="button"
                        onClick={() => handleDownload(fullUrl, `${poster.event_name}_media.webp`)}
                        className="w-full bg-[#FDF8F2] hover:bg-[#FCD919] text-[#1B1A19] py-2.5 rounded-full flex items-center justify-center gap-2 transition-colors border border-[#1B1A19]/12 font-extrabold text-xs"
                      >
                        <Download size={14} />
                        <span>Download</span>
                      </button>
                    </div>
                  </article>
                );
              })}
            </div>
          )}
        </div>
      </SahithyolsavLandingPage>

      {isFullscreen && (
        <div className="fixed inset-0 z-[100] bg-[#1B1A19]/95 flex items-center justify-center">
          <div className="absolute top-4 right-4 sm:top-6 sm:right-6 z-[110] flex gap-3">
            <button
              type="button"
              onClick={() => setIsFullscreen(false)}
              aria-label="Close presentation"
              className="w-11 h-11 bg-white/15 hover:bg-white/25 rounded-full flex items-center justify-center backdrop-blur-md border border-white/15 transition-colors"
            >
              <X size={22} color="white" />
            </button>
          </div>

          <div className="w-full h-full flex items-center justify-center p-4 sm:p-8 pb-20 sm:pb-16">
            {posters.length > 0 && (() => {
              const activePoster = posters[activeSlide];
              const imgUrl =
                activePoster.resolutions.hd ||
                activePoster.resolutions.standard ||
                activePoster.resolutions.share ||
                (Object.values(activePoster.resolutions)[0] as string);
              return (
                <div className="relative w-full h-full flex items-center justify-center">
                  <img
                    key={activeSlide}
                    src={imgUrl}
                    alt={activePoster.event_name}
                    referrerPolicy="no-referrer"
                    className="max-w-full max-h-[78dvh] object-contain drop-shadow-2xl rounded-2xl"
                  />
                  <div className="absolute bottom-2 sm:bottom-6 left-1/2 -translate-x-1/2 max-w-[92vw] bg-[#FDF8F2] px-4 sm:px-6 py-2.5 sm:py-3 rounded-full border border-[#1B1A19]/15 shadow-lg">
                    <p
                      className="text-[#1B1A19] font-extrabold text-sm sm:text-base tracking-tight truncate"
                      style={{ fontFamily: '"Bricolage Grotesque", sans-serif' }}
                    >
                      {activePoster.event_name}
                    </p>
                  </div>
                </div>
              );
            })()}
          </div>
        </div>
      )}
    </>
  );
}




