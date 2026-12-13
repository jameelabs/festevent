import { coreColor } from '@/constants/coreTheme';
import { useCoreAppearance } from '@/core/contexts/CoreAppearanceContext';
import React, { useState } from 'react';
import { ActivityIndicator, Platform, ScrollView, StyleSheet, Text, TextInput, TouchableOpacity, View } from 'react-native';
import { ArrowRight, Eye, EyeOff, LockKeyhole, UserRound } from 'lucide-react-native';
import { useAuthStore } from '../../core/store/authStore';
import { DevConfig } from '@/core/config/dev_config';
import { authService } from '@/services/authService';
import { FesteventLogo } from '@/components/ui/FesteventLogo';
import { applyPortalPwaMetadata } from '@/core/utils/portalPwaMetadata';
import { PortalInstallPrompt } from '@/components/pwa/PortalInstallPrompt';
import { Link } from 'expo-router';
import Head from 'expo-router/head';

const palette = {
  ink: coreColor('#1D1D1F', 'text'),
  surface: coreColor('#FFFFFF', 'surface'),
  background: coreColor('#F5F5F7', 'background'),
  line: coreColor('#E5E5EA', 'border'),
  lineStrong: coreColor('#D1D1D6', 'borderStrong'),
  muted: coreColor('#6E6E73', 'textMuted'),
  primary: coreColor('#007AFF', 'primary'),
  primaryText: coreColor('#0066CC', 'primaryText'),
  onPrimary: coreColor('#FFFFFF', 'onPrimary'),
};

const SPECTRUM_BAND = ['#0B70B8', '#0C8B69', '#F2A723', '#E85A28', '#F3B5C2'];

export default function LoginScreen() {
  React.useEffect(() => applyPortalPwaMetadata('admin'), []);
  const appearance = useCoreAppearance();
  const isDark = appearance?.isDark ?? false;
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [loading, setLoading] = useState(false);
  const [errorMsg, setErrorMsg] = useState('');
  const setUser = useAuthStore((state) => state.setUser);

  const handleLogin = async () => {
    setErrorMsg('');
    if (!email || !password) {
      setErrorMsg('Please enter both User ID and password.');
      return;
    }

    setLoading(true);

    if (DevConfig.isDevMode) {
      setTimeout(() => {
        setUser({ id: 'dev-user', email }, DevConfig.tenant_id, DevConfig.role);
        setLoading(false);
      }, 800);
      return;
    }

    try {
      const result = await authService.login(email, password);
      setUser(result.user, result.tenant_id, result.role, result.is_superadmin);
    } catch (error: any) {
      setErrorMsg(authService.friendlyError(error.message));
    } finally {
      setLoading(false);
    }
  };

  return (
    <ScrollView
      style={[
        styles.screen,
        Platform.OS === 'web'
          ? ({
              backgroundImage: isDark
                ? 'radial-gradient(circle at 20% 15%, rgba(10, 132, 255, 0.14), transparent 45%), radial-gradient(circle at 80% 85%, rgba(12, 139, 105, 0.10), transparent 45%)'
                : 'radial-gradient(circle at 18% 12%, rgba(243, 181, 194, 0.28), transparent 42%), radial-gradient(circle at 85% 82%, rgba(11, 112, 184, 0.10), transparent 46%)',
            } as any)
          : undefined,
      ]}
      contentContainerStyle={styles.scrollContent}
      keyboardShouldPersistTaps="handled"
      showsVerticalScrollIndicator={false}
    >
      <Head>
        <title>Sign In · Festevent</title>
        <meta name="description" content="Sign in to Festevent to manage festival participants, schedules, judges, and live results." />
      </Head>
      <View style={styles.shell}>
        <View style={{ alignItems: 'center', marginBottom: 14 }}>
          <View
            style={{
              padding: 4,
              borderRadius: 20,
              backgroundColor: isDark ? 'rgba(255,255,255,0.06)' : 'rgba(255,255,255,0.85)',
              borderWidth: 1,
              borderColor: isDark ? 'rgba(255,255,255,0.10)' : 'rgba(0,0,0,0.05)',
              ...(Platform.OS === 'web' ? ({ boxShadow: '0 8px 24px rgba(0, 0, 0, 0.06)' } as any) : {}),
            }}
          >
            <FesteventLogo size={58} borderRadius={16} />
          </View>
        </View>
        {Platform.OS === 'web' ? (
          <h1
            style={{
              margin: '0 0 4px 0',
              fontFamily: '-apple-system, BlinkMacSystemFont, "SF Pro Display", "Plus Jakarta Sans", sans-serif',
              fontSize: 30,
              fontWeight: 700,
              letterSpacing: '-0.028em',
              color: isDark ? '#F5F5F7' : '#1D1D1F',
              textAlign: 'center',
            }}
          >
            Festevent
          </h1>
        ) : (
          <Text accessibilityRole="header" style={styles.brandTitle}>Festevent</Text>
        )}
        <Text style={styles.brandSubtitle}>A JAMEE Labs Service · Sign in with your workspace ID</Text>

        <View
          {...(Platform.OS === 'web' ? ({ dataSet: { coreGlass: 'sheet' } } as any) : {})}
          style={[
            styles.loginCard,
            {
              backgroundColor: isDark ? 'rgba(28, 28, 30, 0.86)' : 'rgba(255, 255, 255, 0.88)',
              borderColor: isDark ? 'rgba(255, 255, 255, 0.10)' : 'rgba(0, 0, 0, 0.06)',
            },
            Platform.OS === 'web'
              ? ({
                  backdropFilter: 'blur(24px) saturate(180%)',
                  WebkitBackdropFilter: 'blur(24px) saturate(180%)',
                  boxShadow: isDark
                    ? '0 24px 60px rgba(0, 0, 0, 0.45)'
                    : '0 20px 50px rgba(0, 0, 0, 0.06)',
                } as any)
              : undefined,
          ]}
        >
          {/* Subtle 5-color Festevent spectrum hairline */}
          <View style={{ flexDirection: 'row', height: 3, borderRadius: 999, overflow: 'hidden', marginBottom: 22 }}>
            {SPECTRUM_BAND.map((hex) => (
              <View key={hex} style={{ flex: 1, backgroundColor: hex }} />
            ))}
          </View>

          <View style={styles.loginHeader}>
            <Text accessibilityRole="header" style={styles.loginTitle}>Sign in</Text>
            <Text style={styles.loginSub}>Enter your credentials to open your festival workspace.</Text>
          </View>
          <Field
            id="login-email"
            label="User ID / Email"
            value={email}
            onChangeText={(value) => { setEmail(value); setErrorMsg(''); }}
            placeholder="name@festival.org"
            icon={UserRound}
            autoCapitalize="none"
            isDark={isDark}
          />
          <Field
            id="login-password"
            label="Password"
            value={password}
            onChangeText={(value) => { setPassword(value); setErrorMsg(''); }}
            placeholder="Enter password"
            icon={LockKeyhole}
            secureTextEntry={!showPassword}
            isDark={isDark}
            onSubmitEditing={handleLogin}
            rightSlot={
              <TouchableOpacity
                testID="login-toggle-password"
                accessibilityRole="button"
                accessibilityLabel={showPassword ? 'Hide password' : 'Show password'}
                {...(Platform.OS === 'web'
                  ? ({
                      dataSet: {
                        tourTitle: showPassword ? 'Hide Password' : 'Show Password',
                        tourDesc: showPassword ? 'Mask your password characters for privacy.' : 'Temporarily reveal your typed password to double-check it.',
                        tourCategory: 'Security',
                      },
                    } as any)
                  : {})}
                onPress={() => setShowPassword((current) => !current)}
                style={styles.eyeButton}
              >
                {showPassword ? <EyeOff size={17} color={palette.muted} /> : <Eye size={17} color={palette.muted} />}
              </TouchableOpacity>
            }
          />
          {errorMsg ? (
            <View style={styles.errorBox}>
              <Text accessibilityRole="alert" style={styles.errorText}>{errorMsg}</Text>
            </View>
          ) : null}
          <TouchableOpacity
            testID="login-submit-btn"
            accessibilityRole="button"
            accessibilityState={{ disabled: loading, busy: loading }}
            {...(Platform.OS === 'web'
              ? ({
                  dataSet: {
                    tourTitle: 'Continue to Workspace',
                    tourDesc: 'Authenticate with your coordinator or superadmin credentials to open Festevent.',
                    tourCategory: 'Auth',
                  },
                } as any)
              : {})}
            activeOpacity={0.86}
            onPress={handleLogin}
            disabled={loading}
            {...(Platform.OS === 'web' ? ({ className: 'apple-pressable' } as any) : {})}
            style={[
              styles.loginButton,
              loading && styles.loadingButton,
              Platform.OS === 'web' ? ({ boxShadow: '0 4px 14px rgba(0, 122, 255, 0.25)' } as any) : undefined,
            ]}
          >
            {loading ? (
              <ActivityIndicator color={palette.onPrimary} />
            ) : (
              <>
                <Text style={styles.loginButtonText}>Continue</Text>
                <ArrowRight size={17} color={palette.onPrimary} />
              </>
            )}
          </TouchableOpacity>

          <View
            style={{
              marginTop: 14,
              backgroundColor: isDark ? 'rgba(255, 255, 255, 0.05)' : '#F5F5F7',
              borderRadius: 12,
              padding: 10,
              borderWidth: 1,
              borderColor: isDark ? 'rgba(255, 255, 255, 0.1)' : 'rgba(0, 0, 0, 0.06)',
              gap: 8,
            }}
          >
            <Text style={{ fontSize: 11, fontWeight: '600', color: palette.muted, letterSpacing: 0.3, textTransform: 'uppercase' }}>
              Live Demo Credentials (1-Tap Fill)
            </Text>
            <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>
              <TouchableOpacity
                disabled={loading}
                accessibilityRole="button"
                accessibilityLabel="Fill demo admin credentials"
                onPress={() => {
                  setEmail('admin@festevent.app');
                  setPassword('admin123');
                  setErrorMsg('');
                }}
                {...(Platform.OS === 'web'
                  ? ({
                      dataSet: {
                        tourTitle: 'Demo Festival Admin Login',
                        tourDesc: 'Fills admin@festevent.app / admin123 for full festival organizer & builder controls.',
                        tourCategory: 'Demo',
                      },
                    } as any)
                  : {})}
                style={{
                  backgroundColor: isDark ? 'rgba(0, 122, 255, 0.16)' : '#FFFFFF',
                  borderWidth: 1,
                  borderColor: 'rgba(0, 122, 255, 0.28)',
                  borderRadius: 999,
                  paddingHorizontal: 11,
                  paddingVertical: 5,
                }}
              >
                <Text style={{ fontSize: 12, fontWeight: '600', color: '#007AFF' }}>Admin Demo</Text>
              </TouchableOpacity>
              <TouchableOpacity
                disabled={loading}
                accessibilityRole="button"
                accessibilityLabel="Fill demo superadmin credentials"
                onPress={() => {
                  setEmail('superadmin@festevent.app');
                  setPassword('super123');
                  setErrorMsg('');
                }}
                {...(Platform.OS === 'web'
                  ? ({
                      dataSet: {
                        tourTitle: 'Demo Platform Superadmin Login',
                        tourDesc: 'Fills superadmin@festevent.app / super123 for JAMEE Labs multi-tenant control tower.',
                        tourCategory: 'Demo',
                      },
                    } as any)
                  : {})}
                style={{
                  backgroundColor: isDark ? 'rgba(90, 200, 250, 0.16)' : '#FFFFFF',
                  borderWidth: 1,
                  borderColor: 'rgba(0, 0, 0, 0.12)',
                  borderRadius: 999,
                  paddingHorizontal: 11,
                  paddingVertical: 5,
                }}
              >
                <Text style={{ fontSize: 12, fontWeight: '600', color: isDark ? '#F5F5F7' : '#1D1D1F' }}>Superadmin Demo</Text>
              </TouchableOpacity>
            </View>
          </View>

          <View style={styles.portalSwitchers}>
            <Link nativeID="login-team-link" href="/team/login" style={styles.teamPortalLink}>
              Team Leader? Open Team Portal
            </Link>
            <Link href="/judge" style={styles.judgePortalLink}>
              Judge Portal Access
            </Link>
          </View>
        </View>
        <Text style={{ marginTop: 14, fontSize: 11.5, color: palette.muted, textAlign: 'center', fontFamily: 'Outfit_500Medium' }}>
          Festevent · A JAMEE Labs Service
        </Text>
        <View style={{ marginTop: 14 }}>
          <PortalInstallPrompt portal="main" />
        </View>
      </View>
    </ScrollView>
  );
}

function Field({
  id,
  label,
  value,
  onChangeText,
  placeholder,
  icon: Icon,
  rightSlot,
  secureTextEntry,
  autoCapitalize,
  isDark,
  onSubmitEditing,
}: {
  id: string;
  label: string;
  value: string;
  onChangeText: (value: string) => void;
  placeholder: string;
  icon: React.ComponentType<any>;
  rightSlot?: React.ReactNode;
  secureTextEntry?: boolean;
  autoCapitalize?: 'none' | 'sentences' | 'words' | 'characters';
  isDark?: boolean;
  onSubmitEditing?: () => void;
}) {
  const [focused, setFocused] = useState(false);

  return (
    <View style={styles.fieldWrap}>
      <Text style={styles.fieldLabel}>{label}</Text>
      <View
        style={[
          styles.inputShell,
          {
            backgroundColor: isDark ? 'rgba(255, 255, 255, 0.06)' : '#F5F5F7',
            borderColor: focused
              ? '#007AFF'
              : isDark
                ? 'rgba(255, 255, 255, 0.12)'
                : 'rgba(0, 0, 0, 0.08)',
          },
          focused && Platform.OS === 'web'
            ? ({
                backgroundColor: isDark ? 'rgba(255, 255, 255, 0.09)' : '#FFFFFF',
                boxShadow: '0 0 0 4px rgba(0, 122, 255, 0.16)',
                transition: 'all 0.16s ease',
              } as any)
            : undefined,
        ]}
      >
        <Icon size={16.5} color={focused ? '#007AFF' : palette.muted} />
        <TextInput
          nativeID={id}
          accessibilityLabel={label}
          autoCorrect={false}
          value={value}
          onChangeText={onChangeText}
          placeholder={placeholder}
          placeholderTextColor={coreColor('#86868B', 'textSubtle')}
          secureTextEntry={secureTextEntry}
          autoCapitalize={autoCapitalize}
          onFocus={() => setFocused(true)}
          onBlur={() => setFocused(false)}
          onSubmitEditing={onSubmitEditing}
          style={styles.input}
        />
        {rightSlot}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: palette.background },
  scrollContent: { flexGrow: 1, justifyContent: 'center', paddingHorizontal: 20, paddingVertical: 32 },
  shell: { width: '100%', maxWidth: 420, alignSelf: 'center' },
  brandTitle: { color: palette.ink, fontFamily: 'Outfit_700Bold', fontSize: 30, letterSpacing: -0.8, textAlign: 'center', marginBottom: 4 },
  brandSubtitle: { color: palette.muted, fontFamily: 'Outfit_400Regular', fontSize: 13.5, textAlign: 'center', marginBottom: 24 },
  loginCard: {
    borderWidth: 1,
    borderRadius: 24,
    padding: 28,
  },
  loginHeader: { marginBottom: 20 },
  loginTitle: { color: palette.ink, fontFamily: 'Outfit_700Bold', fontSize: 21, letterSpacing: -0.4 },
  loginSub: { color: palette.muted, fontFamily: 'Outfit_400Regular', fontSize: 13.5, lineHeight: 20, marginTop: 4 },
  fieldWrap: { marginBottom: 16 },
  fieldLabel: { color: palette.ink, fontFamily: 'Outfit_600SemiBold', fontSize: 12.5, marginBottom: 7 },
  inputShell: { minHeight: 46, borderWidth: 1, borderRadius: 12, flexDirection: 'row', alignItems: 'center', paddingLeft: 13, paddingRight: 6, gap: 10 },
  input: { flex: 1, minWidth: 0, height: 44, color: palette.ink, fontSize: 14.5, outlineStyle: 'none' as any },
  eyeButton: { width: 36, height: 36, alignItems: 'center', justifyContent: 'center', borderRadius: 10 },
  errorBox: { borderRadius: 12, backgroundColor: coreColor('#FDECE6', 'dangerSoft'), padding: 12, marginBottom: 16 },
  errorText: { color: coreColor('#C83E14', 'danger'), fontFamily: 'Outfit_500Medium', fontSize: 13, lineHeight: 19 },
  loginButton: { minHeight: 46, borderRadius: 999, backgroundColor: palette.primary, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 8, marginTop: 4 },
  loadingButton: { opacity: 0.7 },
  loginButtonText: { color: palette.onPrimary, fontFamily: 'Outfit_600SemiBold', fontSize: 15 },
  portalSwitchers: { marginTop: 22, paddingTop: 18, borderTopWidth: 1, borderTopColor: palette.line, alignItems: 'center', gap: 10 },
  teamPortalLink: { color: palette.primaryText, fontFamily: 'Outfit_600SemiBold', fontSize: 13, textAlign: 'center' },
  judgePortalLink: { color: palette.muted, fontFamily: 'Outfit_500Medium', fontSize: 12.5, textAlign: 'center' },
});
