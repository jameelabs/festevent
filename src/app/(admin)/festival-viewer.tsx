import React, { useCallback, useEffect, useState } from 'react';
import { ActivityIndicator, Linking, Platform, Pressable, StyleSheet, Text, TextInput, View } from 'react-native';
import { Check, Copy, ExternalLink, Globe, Palette, Save, Sparkles } from 'lucide-react-native';
import { FestivalReadonlyPortalAdmin } from '@/components/team/FestivalReadonlyPortalAdmin';
import { useFestival } from '@/core/hooks/useFestival';
import { useAuthStore } from '@/core/store/authStore';
import { apiClient } from '@/core/config/apiClient';
import { ui } from '@/constants/designSystem';
import { PortalManagementPage } from '@/components/layout/PortalManagementPage';
import { ColorPickerCircle } from '@/components/ui/ColorPickerCircle';

type TemplateThemeId = 'apple-editorial' | 'vibrant-stage' | 'classic-campus';

interface TenantSiteSettings {
  id: string;
  name?: string | null;
  subdomain: string;
  custom_domain?: string | null;
  template_theme: TemplateThemeId;
  site_tagline?: string | null;
  site_venue?: string | null;
  site_accent_color?: string | null;
  base_domain?: string | null;
  subdomain_url?: string | null;
  preview_url?: string | null;
}

const THEME_OPTIONS: { id: TemplateThemeId; label: string; hint: string; dot: string }[] = [
  { id: 'apple-editorial', label: 'Apple Editorial', hint: 'Crisp porcelain glass & bold editorial type', dot: '#007AFF' },
  { id: 'vibrant-stage', label: 'Vibrant Stage', hint: 'High-contrast spotlight palette for live nights', dot: '#AF52DE' },
  { id: 'classic-campus', label: 'Classic Campus', hint: 'Warm heritage paper with emerald accents', dot: '#0C8B69' },
];

const ACCENT_SWATCHES = ['#0B70B8', '#007AFF', '#0C8B69', '#AF52DE', '#C83E14', '#9A5700', '#1D1D1F'];

function normalizeSubdomainInput(value: string): string {
  return value.toLowerCase().replace(/[^a-z0-9-]/g, '').replace(/^-+/, '').slice(0, 48);
}

export default function FestivalViewerSettings() {
  const tenantId = useAuthStore(state => state.tenant_id);
  const { useActiveFestival } = useFestival();
  const { data: festival, isLoading, error, refetch } = useActiveFestival();

  const [siteLoading, setSiteLoading] = useState(false);
  const [siteSaving, setSiteSaving] = useState(false);
  const [siteError, setSiteError] = useState<string | null>(null);
  const [siteNotice, setSiteNotice] = useState<string | null>(null);
  const [copiedUrl, setCopiedUrl] = useState(false);

  const [subdomain, setSubdomain] = useState('festevent-2026');
  const [baseDomain, setBaseDomain] = useState('festevent.com');
  const [templateTheme, setTemplateTheme] = useState<TemplateThemeId>('apple-editorial');
  const [tagline, setTagline] = useState('');
  const [venue, setVenue] = useState('');
  const [accentColor, setAccentColor] = useState('#0B70B8');

  const loadSiteSettings = useCallback(async () => {
    if (!tenantId) return;
    setSiteLoading(true);
    setSiteError(null);
    try {
      const { data, error: rpcErr } = await apiClient.rpc<TenantSiteSettings>('get_tenant_site_settings', {
        p_tenant_id: tenantId,
      });
      if (rpcErr) throw rpcErr;
      if (data) {
        if (data.subdomain) setSubdomain(String(data.subdomain));
        if (data.base_domain) setBaseDomain(String(data.base_domain));
        if (data.template_theme && THEME_OPTIONS.some(t => t.id === data.template_theme)) {
          setTemplateTheme(data.template_theme);
        }
        setTagline(data.site_tagline ?? '');
        setVenue(data.site_venue ?? '');
        if (data.site_accent_color) setAccentColor(data.site_accent_color);
      }
    } catch (err: any) {
      setSiteError(err?.message || 'Unable to load tenant microsite settings.');
    } finally {
      setSiteLoading(false);
    }
  }, [tenantId]);

  useEffect(() => {
    void loadSiteSettings();
  }, [loadSiteSettings]);

  const effectiveSlug = normalizeSubdomainInput(subdomain) || 'festevent-2026';
  const subdomainUrl = `https://${baseDomain}/${effectiveSlug}`;
  const previewPath = `/${effectiveSlug}`;
  const previewFullUrl = Platform.OS === 'web' && typeof window !== 'undefined'
    ? `${window.location.origin}${previewPath}`
    : `https://${baseDomain}${previewPath}`;

  const handleSaveSiteSettings = async () => {
    if (!tenantId) return;
    const cleanedSlug = normalizeSubdomainInput(subdomain).replace(/-+$/, '');
    if (cleanedSlug.length < 3) {
      setSiteError('Festival URL slug must be at least 3 characters using lowercase letters, numbers, or hyphens.');
      return;
    }
    const cleanHex = /^#[0-9A-Fa-f]{6}$/.test(accentColor.trim()) ? accentColor.trim().toUpperCase() : '#0B70B8';

    setSiteSaving(true);
    setSiteError(null);
    setSiteNotice(null);
    try {
      const { data: updated, error: rpcErr } = await apiClient.rpc<TenantSiteSettings>('update_tenant_site_settings', {
        p_tenant_id: tenantId,
        p_subdomain: cleanedSlug,
        p_template_theme: templateTheme,
        p_site_tagline: tagline.trim() || null,
        p_site_venue: venue.trim() || null,
        p_site_accent_color: cleanHex,
      });
      if (rpcErr) throw rpcErr;
      if (updated?.subdomain) setSubdomain(updated.subdomain);
      if (updated?.site_accent_color) setAccentColor(updated.site_accent_color);
      setSiteNotice(`Published microsite settings for ${baseDomain}/${cleanedSlug}`);
    } catch (err: any) {
      setSiteError(err?.message || 'Failed to save microsite settings.');
    } finally {
      setSiteSaving(false);
    }
  };

  const handleCopyUrl = async () => {
    try {
      if (Platform.OS === 'web' && typeof navigator !== 'undefined' && navigator.clipboard?.writeText) {
        await navigator.clipboard.writeText(subdomainUrl);
        setCopiedUrl(true);
        setTimeout(() => setCopiedUrl(false), 1800);
      }
    } catch {
      setSiteNotice(`Public festival URL: ${subdomainUrl}`);
    }
  };

  const handleOpenPreview = () => {
    if (Platform.OS === 'web' && typeof window !== 'undefined') {
      window.open(previewPath, '_blank', 'noopener,noreferrer');
      return;
    }
    void Linking.openURL(previewFullUrl);
  };

  return <PortalManagementPage
    title="Festival Viewer"
    description="Configure your public festival website template and manage read-only viewer portals across festival teams."
    loading={isLoading}
  >
    <View style={styles.siteCard}>
      <View style={styles.siteHeader}>
        <View style={styles.siteHeaderLeft}>
          <View style={styles.siteIconWrap}>
            <Globe size={18} color={ui.colors.primary} />
          </View>
          <View style={{ flex: 1 }}>
            <Text style={styles.siteTitle}>Public Festival Website &amp; URL</Text>
            <Text style={styles.siteSubtitle}>
              JAMEE Labs hosts a dedicated live microsite for every festival tenant at {baseDomain}/{effectiveSlug}
            </Text>
          </View>
        </View>
        <View style={styles.headerActions}>
          <Pressable
            accessibilityRole="button"
            accessibilityLabel="Copy festival URL"
            onPress={() => void handleCopyUrl()}
            style={styles.secondaryBtn}
            {...(Platform.OS === 'web'
              ? ({
                  dataSet: {
                    tourTitle: 'Copy Festival URL',
                    tourDesc: 'Copies your festival’s public web address so you can share it in invites and posters.',
                    tourCategory: 'Website',
                  },
                } as any)
              : {})}
          >
            {copiedUrl ? <Check size={14} color={ui.colors.success} /> : <Copy size={14} color={ui.colors.text} />}
            <Text style={[styles.secondaryBtnText, copiedUrl && { color: ui.colors.success }]}>
              {copiedUrl ? 'Copied' : 'Copy URL'}
            </Text>
          </Pressable>
          <Pressable
            accessibilityRole="button"
            accessibilityLabel="Preview tenant microsite"
            onPress={handleOpenPreview}
            style={styles.previewBtn}
            {...(Platform.OS === 'web'
              ? ({
                  dataSet: {
                    tourTitle: 'Open Live Microsite',
                    tourDesc: 'Launches your tenant festival template page in a new tab with live standings, schedules, and results.',
                    tourCategory: 'Website',
                  },
                } as any)
              : {})}
          >
            <ExternalLink size={14} color={ui.colors.onPrimary} />
            <Text style={styles.previewBtnText}>Preview /{effectiveSlug}</Text>
          </Pressable>
        </View>
      </View>

      <View style={styles.urlBanner}>
        <Sparkles size={14} color={ui.colors.primary} />
        <Text style={styles.urlBannerText} numberOfLines={1}>
          Live URL: <Text style={styles.urlStrong}>{subdomainUrl}</Text>  ·  Instant Route: <Text style={styles.urlStrong}>{previewPath}</Text>
        </Text>
      </View>

      {siteLoading ? (
        <View style={styles.loadingRow}>
          <ActivityIndicator size="small" color={ui.colors.primary} />
          <Text style={styles.loadingText}>Loading microsite configuration…</Text>
        </View>
      ) : (
        <View style={styles.formGrid}>
          <View style={styles.fieldRow}>
            <View style={styles.fieldCol}>
              <Text style={styles.fieldLabel}>FESTIVAL URL SLUG</Text>
              <View style={styles.subdomainWrap}>
                <View style={styles.domainPrefix}>
                  <Text style={styles.domainPrefixText}>{baseDomain}/</Text>
                </View>
                <TextInput
                  accessibilityLabel="Festival URL slug"
                  value={subdomain}
                  onChangeText={val => setSubdomain(normalizeSubdomainInput(val))}
                  placeholder="your-festival"
                  placeholderTextColor={ui.colors.textSubtle}
                  autoCapitalize="none"
                  autoCorrect={false}
                  style={styles.subdomainInput}
                />
              </View>
            </View>

            <View style={styles.fieldCol}>
              <Text style={styles.fieldLabel}>FESTIVAL VENUE / CAMPUS</Text>
              <TextInput
                accessibilityLabel="Festival venue"
                value={venue}
                onChangeText={setVenue}
                placeholder="Main Campus Auditorium & Halls"
                placeholderTextColor={ui.colors.textSubtle}
                style={styles.textInput}
              />
            </View>
          </View>

          <View style={styles.fieldBlock}>
            <Text style={styles.fieldLabel}>WEBSITE TAGLINE</Text>
            <TextInput
              accessibilityLabel="Website tagline"
              value={tagline}
              onChangeText={setTagline}
              placeholder="Annual Campus Arts, Literature & Cultural Festival"
              placeholderTextColor={ui.colors.textSubtle}
              style={styles.textInput}
            />
          </View>

          <View style={styles.fieldBlock}>
            <Text style={styles.fieldLabel}>TEMPLATE PRESET</Text>
            <View style={styles.themeRow}>
              {THEME_OPTIONS.map(option => {
                const active = templateTheme === option.id;
                return (
                  <Pressable
                    key={option.id}
                    accessibilityRole="button"
                    accessibilityLabel={`Select ${option.label} template`}
                    onPress={() => setTemplateTheme(option.id)}
                    style={[styles.themePill, active && styles.themePillActive]}
                    {...(Platform.OS === 'web'
                      ? ({
                          dataSet: {
                            tourTitle: `${option.label} Theme`,
                            tourDesc: option.hint,
                            tourCategory: 'Website',
                          },
                        } as any)
                      : {})}
                  >
                    <View style={styles.themePillTop}>
                      <View style={[styles.themeDot, { backgroundColor: option.dot }]} />
                      <Text style={[styles.themePillLabel, active && styles.themePillLabelActive]}>{option.label}</Text>
                    </View>
                    <Text style={styles.themePillHint}>{option.hint}</Text>
                  </Pressable>
                );
              })}
            </View>
          </View>

          <View style={styles.accentAndSaveRow}>
            <View style={{ flex: 1, minWidth: 240 }}>
              <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6, marginBottom: 8 }}>
                <Palette size={13} color={ui.colors.textMuted} />
                <Text style={[styles.fieldLabel, { marginBottom: 0 }]}>ACCENT COLOR</Text>
              </View>
              <View style={styles.swatchRow}>
                {ACCENT_SWATCHES.map(hex => {
                  const active = accentColor.toUpperCase() === hex.toUpperCase();
                  return (
                    <Pressable
                      key={hex}
                      accessibilityRole="button"
                      accessibilityLabel={`Accent color ${hex}`}
                      onPress={() => setAccentColor(hex)}
                      style={[
                        styles.swatch,
                        { backgroundColor: hex },
                        active && styles.swatchActive,
                      ]}
                      {...(Platform.OS === 'web'
                        ? ({
                            dataSet: {
                              tourTitle: `Accent ${hex}`,
                              tourDesc: 'Applies this primary accent color to buttons, badges, and highlights on your tenant festival site.',
                              tourCategory: 'Website',
                            },
                          } as any)
                        : {})}
                    >
                      {active ? <Check size={12} color="#FFFFFF" /> : null}
                    </Pressable>
                  );
                })}
                <ColorPickerCircle
                  value={accentColor}
                  fallbackColor="#007AFF"
                  size={28}
                  accessibilityLabel="Pick custom accent color"
                  onChange={setAccentColor}
                />
                <TextInput
                  accessibilityLabel="Custom accent hex color"
                  value={accentColor}
                  onChangeText={setAccentColor}
                  maxLength={7}
                  autoCapitalize="characters"
                  style={styles.hexInput}
                />
              </View>
            </View>

            <Pressable
              accessibilityRole="button"
              accessibilityLabel="Save website settings"
              disabled={siteSaving}
              onPress={() => void handleSaveSiteSettings()}
              style={[styles.saveBtn, siteSaving && { opacity: 0.6 }]}
              {...(Platform.OS === 'web'
                ? ({
                    dataSet: {
                      tourTitle: 'Publish Microsite Changes',
                      tourDesc: 'Saves your festival URL slug, template preset, tagline, venue, and accent color to live edge D1.',
                      tourCategory: 'Website',
                    },
                  } as any)
                : {})}
            >
              {siteSaving ? <ActivityIndicator size="small" color={ui.colors.onPrimary} /> : <Save size={15} color={ui.colors.onPrimary} />}
              <Text style={styles.saveBtnText}>{siteSaving ? 'Saving…' : 'Save Website Settings'}</Text>
            </Pressable>
          </View>

          {siteError ? (
            <View style={styles.errorBanner}>
              <Text style={styles.errorText}>{siteError}</Text>
            </View>
          ) : null}

          {siteNotice ? (
            <View style={styles.noticeBanner}>
              <Text style={styles.noticeText}>{siteNotice}</Text>
            </View>
          ) : null}
        </View>
      )}
    </View>

    {error ?
      <Text accessibilityRole="button" onPress={() => void refetch()} style={{ color: ui.colors.danger, paddingVertical: 12 }}>Unable to load the active festival. Tap to retry.</Text> :
      <FestivalReadonlyPortalAdmin tenantId={tenantId} festivalId={festival?.id} />}
  </PortalManagementPage>;
}

const styles = StyleSheet.create({
  siteCard: {
    backgroundColor: ui.colors.surface,
    borderRadius: ui.radius.xl,
    borderWidth: 1,
    borderColor: ui.colors.border,
    padding: 20,
    marginBottom: 18,
    ...ui.shadow,
  },
  siteHeader: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    justifyContent: 'space-between',
    alignItems: 'center',
    gap: 12,
    marginBottom: 14,
  },
  siteHeaderLeft: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    flex: 1,
    minWidth: 250,
  },
  siteIconWrap: {
    width: 38,
    height: 38,
    borderRadius: 11,
    backgroundColor: ui.colors.primarySoft,
    alignItems: 'center',
    justifyContent: 'center',
  },
  siteTitle: {
    color: ui.colors.text,
    fontFamily: 'Outfit_700Bold',
    fontSize: 16,
  },
  siteSubtitle: {
    color: ui.colors.textMuted,
    fontFamily: 'Outfit_400Regular',
    fontSize: 12.5,
    marginTop: 2,
  },
  headerActions: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    alignItems: 'center',
    gap: 8,
  },
  secondaryBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    paddingHorizontal: 12,
    paddingVertical: 8,
    borderRadius: 999,
    borderWidth: 1,
    borderColor: ui.colors.borderStrong,
    backgroundColor: ui.colors.surfaceMuted,
  },
  secondaryBtnText: {
    color: ui.colors.text,
    fontFamily: 'Outfit_600SemiBold',
    fontSize: 12,
  },
  previewBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    paddingHorizontal: 14,
    paddingVertical: 8,
    borderRadius: 999,
    backgroundColor: ui.colors.primary,
  },
  previewBtnText: {
    color: ui.colors.onPrimary,
    fontFamily: 'Outfit_600SemiBold',
    fontSize: 12,
  },
  urlBanner: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    paddingHorizontal: 12,
    paddingVertical: 9,
    borderRadius: ui.radius.md,
    backgroundColor: ui.colors.primarySoft,
    marginBottom: 16,
  },
  urlBannerText: {
    color: ui.colors.primaryText,
    fontFamily: 'Outfit_500Medium',
    fontSize: 12,
    flex: 1,
  },
  urlStrong: {
    fontFamily: 'Outfit_700Bold',
    color: ui.colors.primary,
  },
  loadingRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    paddingVertical: 14,
  },
  loadingText: {
    color: ui.colors.textMuted,
    fontFamily: 'Outfit_500Medium',
    fontSize: 13,
  },
  formGrid: {
    gap: 14,
  },
  fieldRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 12,
  },
  fieldCol: {
    flex: 1,
    minWidth: 230,
  },
  fieldBlock: {
    width: '100%',
  },
  fieldLabel: {
    color: ui.colors.textMuted,
    fontFamily: 'Outfit_700Bold',
    fontSize: 10.5,
    letterSpacing: 0.6,
    marginBottom: 6,
  },
  subdomainWrap: {
    flexDirection: 'row',
    alignItems: 'center',
    borderRadius: ui.radius.md,
    borderWidth: 1,
    borderColor: ui.colors.borderStrong,
    backgroundColor: ui.colors.background,
    overflow: 'hidden',
  },
  subdomainInput: {
    flex: 1,
    minHeight: 40,
    paddingHorizontal: 12,
    color: ui.colors.text,
    fontFamily: 'Outfit_600SemiBold',
    fontSize: 13,
  },
  domainPrefix: {
    paddingHorizontal: 12,
    minHeight: 40,
    justifyContent: 'center',
    backgroundColor: ui.colors.surfaceMuted,
    borderRightWidth: 1,
    borderRightColor: ui.colors.border,
  },
  domainPrefixText: {
    color: ui.colors.textMuted,
    fontFamily: 'Outfit_600SemiBold',
    fontSize: 12.5,
  },
  textInput: {
    minHeight: 40,
    borderRadius: ui.radius.md,
    borderWidth: 1,
    borderColor: ui.colors.borderStrong,
    backgroundColor: ui.colors.background,
    paddingHorizontal: 12,
    color: ui.colors.text,
    fontFamily: 'Outfit_500Medium',
    fontSize: 13,
  },
  themeRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 10,
  },
  themePill: {
    flex: 1,
    minWidth: 185,
    padding: 12,
    borderRadius: ui.radius.md,
    borderWidth: 1,
    borderColor: ui.colors.border,
    backgroundColor: ui.colors.background,
  },
  themePillActive: {
    borderColor: ui.colors.primary,
    backgroundColor: ui.colors.primarySoft,
  },
  themePillTop: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 7,
    marginBottom: 4,
  },
  themeDot: {
    width: 9,
    height: 9,
    borderRadius: 99,
  },
  themePillLabel: {
    color: ui.colors.text,
    fontFamily: 'Outfit_700Bold',
    fontSize: 13,
  },
  themePillLabelActive: {
    color: ui.colors.primary,
  },
  themePillHint: {
    color: ui.colors.textMuted,
    fontFamily: 'Outfit_400Regular',
    fontSize: 11.5,
  },
  accentAndSaveRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    alignItems: 'flex-end',
    justifyContent: 'space-between',
    gap: 14,
    paddingTop: 4,
  },
  swatchRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    alignItems: 'center',
    gap: 8,
  },
  swatch: {
    width: 28,
    height: 28,
    borderRadius: 99,
    alignItems: 'center',
    justifyContent: 'center',
    borderWidth: 2,
    borderColor: 'transparent',
  },
  swatchActive: {
    borderColor: ui.colors.text,
  },
  hexInput: {
    width: 88,
    minHeight: 32,
    borderRadius: ui.radius.sm,
    borderWidth: 1,
    borderColor: ui.colors.borderStrong,
    backgroundColor: ui.colors.background,
    paddingHorizontal: 9,
    color: ui.colors.text,
    fontFamily: 'Outfit_600SemiBold',
    fontSize: 12,
  },
  saveBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    paddingHorizontal: 18,
    paddingVertical: 11,
    borderRadius: 999,
    backgroundColor: ui.colors.primary,
  },
  saveBtnText: {
    color: ui.colors.onPrimary,
    fontFamily: 'Outfit_700Bold',
    fontSize: 13,
  },
  errorBanner: {
    paddingHorizontal: 12,
    paddingVertical: 10,
    borderRadius: ui.radius.md,
    backgroundColor: ui.colors.dangerSoft,
  },
  errorText: {
    color: ui.colors.danger,
    fontFamily: 'Outfit_600SemiBold',
    fontSize: 12.5,
  },
  noticeBanner: {
    paddingHorizontal: 12,
    paddingVertical: 10,
    borderRadius: ui.radius.md,
    backgroundColor: ui.colors.successSoft,
  },
  noticeText: {
    color: ui.colors.success,
    fontFamily: 'Outfit_600SemiBold',
    fontSize: 12.5,
  },
});
