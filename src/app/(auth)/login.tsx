import { coreColor } from '@/constants/coreTheme';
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
  ink: coreColor('#181B34', 'text'),
  surface: coreColor('#FFFFFF', 'surface'),
  background: coreColor('#F6F7FB', 'background'),
  line: coreColor('#E6E9EF', 'border'),
  lineStrong: coreColor('#D0D4E4', 'borderStrong'),
  muted: coreColor('#676879', 'textMuted'),
  primary: coreColor('#0073EA', 'primary'),
  primaryText: coreColor('#0073EA', 'primaryText'),
  onPrimary: coreColor('#FFFFFF', 'onPrimary'),
};

export default function LoginScreen() {
  React.useEffect(() => applyPortalPwaMetadata('admin'), []);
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
      style={styles.screen}
      contentContainerStyle={styles.scrollContent}
      keyboardShouldPersistTaps="handled"
      showsVerticalScrollIndicator={false}
    >
      <Head>
        <title>Sign In · Festevent Work OS</title>
        <meta name="description" content="Sign in to Festevent Work OS to manage festival participants, schedules, judges, and live results." />
      </Head>
      <View style={styles.shell}>
        <View style={{ alignItems: 'center', marginBottom: 14 }}>
          <FesteventLogo size={56} borderRadius={14} />
        </View>
        {Platform.OS === 'web' ? (
          <h1
            style={{
              margin: '0 0 6px 0',
              fontFamily: "'Poppins', 'Figtree', sans-serif",
              fontSize: 28,
              fontWeight: 700,
              letterSpacing: -0.6,
              color: '#181B34',
              textAlign: 'center',
            }}
          >
            Festevent
          </h1>
        ) : (
          <Text accessibilityRole="header" style={styles.brandTitle}>Festevent</Text>
        )}
        <Text style={styles.brandSubtitle}>Festival Operations Work OS</Text>

        <View style={styles.loginCard}>
          <View style={styles.loginHeader}>
            <Text accessibilityRole="header" style={styles.loginTitle}>Sign in to your workspace</Text>
            <Text style={styles.loginSub}>Enter your credentials to open your festival boards.</Text>
          </View>
          <Field
            id="login-email"
            label="User ID / Email"
            value={email}
            onChangeText={(value) => { setEmail(value); setErrorMsg(''); }}
            placeholder="Enter User ID or email"
            icon={UserRound}
            autoCapitalize="none"
          />
          <Field
            id="login-password"
            label="Password"
            value={password}
            onChangeText={(value) => { setPassword(value); setErrorMsg(''); }}
            placeholder="Enter password"
            icon={LockKeyhole}
            secureTextEntry={!showPassword}
            rightSlot={
              <TouchableOpacity
                testID="login-toggle-password"
                accessibilityRole="button"
                accessibilityLabel={showPassword ? 'Hide password' : 'Show password'}
                onPress={() => setShowPassword((current) => !current)}
                style={styles.eyeButton}
              >
                {showPassword ? <EyeOff size={18} color={palette.muted} /> : <Eye size={18} color={palette.muted} />}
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
            activeOpacity={0.86}
            onPress={handleLogin}
            disabled={loading}
            style={[styles.loginButton, loading && styles.loadingButton]}
          >
            {loading ? (
              <ActivityIndicator color={palette.onPrimary} />
            ) : (
              <>
                <Text style={styles.loginButtonText}>Sign in</Text>
                <ArrowRight size={17} color={palette.onPrimary} />
              </>
            )}
          </TouchableOpacity>
          <Link nativeID="login-team-link" href="/team/login" style={styles.teamPortalLink}>
            Team Leader? Open Team Leader workspace
          </Link>
        </View>
        <PortalInstallPrompt portal="main" />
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
}) {
  return (
    <View style={styles.fieldWrap}>
      <Text style={styles.fieldLabel}>{label}</Text>
      <View style={styles.inputShell}>
        <Icon size={17} color={palette.muted} />
        <TextInput
          nativeID={id}
          accessibilityLabel={label}
          autoCorrect={false}
          value={value}
          onChangeText={onChangeText}
          placeholder={placeholder}
          placeholderTextColor={coreColor('#9699A6', 'textSubtle')}
          secureTextEntry={secureTextEntry}
          autoCapitalize={autoCapitalize}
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
  brandTitle: { color: palette.ink, fontFamily: 'Outfit_700Bold', fontSize: 28, letterSpacing: -0.6, textAlign: 'center', marginBottom: 4 },
  brandSubtitle: { color: palette.muted, fontFamily: 'Outfit_500Medium', fontSize: 13, textAlign: 'center', marginBottom: 22 },
  loginCard: {
    backgroundColor: palette.surface,
    borderColor: palette.line,
    borderWidth: 1,
    borderRadius: 12,
    padding: 26,
    ...(Platform.OS === 'web' ? ({ boxShadow: '0 6px 24px rgba(24, 27, 52, 0.06)' } as any) : {}),
  },
  loginHeader: { marginBottom: 22 },
  loginTitle: { color: palette.ink, fontFamily: 'Outfit_700Bold', fontSize: 20, letterSpacing: -0.3 },
  loginSub: { color: palette.muted, fontFamily: 'Outfit_400Regular', fontSize: 13.5, lineHeight: 20, marginTop: 4 },
  fieldWrap: { marginBottom: 16 },
  fieldLabel: { color: palette.ink, fontFamily: 'Outfit_600SemiBold', fontSize: 12.5, marginBottom: 6 },
  inputShell: { minHeight: 42, borderWidth: 1, borderColor: palette.lineStrong, borderRadius: 6, backgroundColor: '#FFFFFF', flexDirection: 'row', alignItems: 'center', paddingLeft: 12, paddingRight: 4, gap: 10 },
  input: { flex: 1, minWidth: 0, height: 40, color: palette.ink, fontSize: 14, outlineStyle: 'none' as any },
  eyeButton: { width: 38, height: 38, alignItems: 'center', justifyContent: 'center' },
  errorBox: { borderRadius: 6, backgroundColor: coreColor('#FCE8EB', 'dangerSoft'), padding: 10, marginBottom: 16 },
  errorText: { color: coreColor('#C9324A', 'danger'), fontFamily: 'Outfit_500Medium', fontSize: 13, lineHeight: 19 },
  loginButton: { minHeight: 42, borderRadius: 6, backgroundColor: palette.primary, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 8 },
  loadingButton: { opacity: 0.7 },
  loginButtonText: { color: palette.onPrimary, fontFamily: 'Outfit_700Bold', fontSize: 14 },
  teamPortalLink: { color: palette.primaryText, fontFamily: 'Outfit_600SemiBold', fontSize: 13, textAlign: 'center', marginTop: 18 },
});
