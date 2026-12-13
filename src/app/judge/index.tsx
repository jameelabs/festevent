import { ui } from '@/constants/designSystem';
import React, { useState, useRef, useEffect } from 'react';
import {
  View, Text, TextInput, TouchableOpacity,
  ActivityIndicator, Animated, Platform,
  KeyboardAvoidingView, ScrollView, StyleSheet, useWindowDimensions,
} from 'react-native';
import { useRouter, useLocalSearchParams } from 'expo-router';
import { LinearGradient } from 'expo-linear-gradient';
import { AlertCircle, ArrowLeft, ArrowRight, Camera, X } from 'lucide-react-native';
import { judgeTokenService } from '../../services/judgeTokenService';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { CameraView, useCameraPermissions } from 'expo-camera';
import * as Device from 'expo-device';
import { apiClient } from '../../core/config/apiClient';
import { FesteventLogo } from '@/components/ui/FesteventLogo';
import { applyPortalPwaMetadata } from '@/core/utils/portalPwaMetadata';

export default function JudgePortalLanding() {
  useEffect(() => applyPortalPwaMetadata('admin', 'Festevent Judge'), []);
  const router = useRouter();
  const params = useLocalSearchParams();
  
  const [code, setCode] = useState('');
  const [isLoading, setIsLoading] = useState(false);
  const [error, setError] = useState('');
  const [activeIndex, setActiveIndex] = useState(0);
  
  // New States for Scanner & Approval
  const [isScanning, setIsScanning] = useState(false);
  const [permission, requestPermission] = useCameraPermissions();
  const [waitingForApproval, setWaitingForApproval] = useState(false);
  const [currentTokenId, setCurrentTokenId] = useState<string | null>(null);
  const [tokenDataObj, setTokenDataObj] = useState<any>(null);

  const shakeAnim = useRef(new Animated.Value(0)).current;
  const inputRefs = useRef<(TextInput | null)[]>(Array(6).fill(null));

  // Auto-fill code from URL if present
  useEffect(() => {
    if (params.code && typeof params.code === 'string') {
      const formatted = params.code.replace(/[^A-Z0-9]/gi, '').toUpperCase().slice(0, 6);
      setCode(formatted);
      if (formatted.length === 6) {
        // We cannot auto-submit reliably without user interaction in some environments,
        // but since we are showing a UI, we can just pre-fill it.
      }
    }
  }, [params.code]);

  // Realtime subscription for Approval Wait
  useEffect(() => {
    if (!waitingForApproval || !currentTokenId) return;

    const channel = apiClient
      .channel(`judge_token_${currentTokenId}_${Math.random().toString(36).substring(7)}`)
      .on(
        'postgres_changes',
        {
          event: 'UPDATE',
          schema: 'public',
          table: 'judge_tokens',
          filter: `id=eq.${currentTokenId}`,
        },
        async (payload: any) => {
          const newStatus = payload.new.status;
          if (newStatus === 'approved') {
            await AsyncStorage.setItem('judge_session_token', code);
            await AsyncStorage.setItem('judge_session_data', JSON.stringify(tokenDataObj));
            router.replace('/judge/marks' as any);
          } else if (newStatus === 'rejected') {
            setWaitingForApproval(false);
            setCurrentTokenId(null);
            setError('Your login request was rejected by the administrator.');
            shake();
          }
        }
      )
      .subscribe();

    return () => {
      apiClient.removeChannel(channel);
    };
  }, [waitingForApproval, currentTokenId, code, tokenDataObj]);

  // Secure fallback when Realtime is unavailable or the anon role cannot read
  // table changes directly. The RPC returns only the status for this code.
  useEffect(() => {
    if (!waitingForApproval || !code || !tokenDataObj) return;

    let cancelled = false;
    const checkStatus = async () => {
      try {
        const status = await judgeTokenService.getLoginStatus(code);
        if (cancelled) return;

        if (status === 'approved') {
          await AsyncStorage.setItem('judge_session_token', code);
          await AsyncStorage.setItem('judge_session_data', JSON.stringify(tokenDataObj));
          router.replace('/judge/marks' as any);
        } else if (status === 'rejected' || status === 'expired' || status === 'used' || status === 'invalid') {
          setWaitingForApproval(false);
          setCurrentTokenId(null);
          setError(
            status === 'rejected'
              ? 'Your login request was rejected by the administrator.'
              : 'This access code is no longer valid.'
          );
        }
      } catch (statusError) {
        console.warn('Unable to refresh approval status:', statusError);
      }
    };

    checkStatus();
    const intervalId = setInterval(checkStatus, 2000);
    return () => {
      cancelled = true;
      clearInterval(intervalId);
    };
  }, [waitingForApproval, code, tokenDataObj, router]);

  const handleBoxChange = (text: string, index: number) => {
    setError('');
    
    const oldChar = code[index] !== ' ' && code[index] !== undefined ? code[index] : '';
    const isPaste = text.length > 1 && !(text.length === 2 && text.startsWith(oldChar));

    if (isPaste) {
      const pasted = text.replace(/[^A-Z0-9]/gi, '').toUpperCase().slice(0, 6);
      setCode(pasted);
      const nextIndex = Math.min(pasted.length, 5);
      setActiveIndex(nextIndex);
      inputRefs.current[nextIndex]?.focus();
      return;
    }

    let newChar = text.replace(/[^A-Z0-9]/gi, '').toUpperCase();
    if (newChar.length > 1) newChar = newChar.slice(-1);

    const codeArr = code.padEnd(6, ' ').split('');
    codeArr[index] = newChar || ' ';
    const newCode = codeArr.join('').trimEnd();
    setCode(newCode);

    if (newChar && index < 5) {
      setActiveIndex(index + 1);
      inputRefs.current[index + 1]?.focus();
    }
  };

  const handleKeyPress = (e: any, index: number) => {
    if (e.nativeEvent.key === 'Backspace') {
      const codeArr = code.padEnd(6, ' ').split('');
      if (codeArr[index] === ' ' && index > 0) {
        codeArr[index - 1] = ' ';
        setCode(codeArr.join('').trimEnd());
        setActiveIndex(index - 1);
        inputRefs.current[index - 1]?.focus();
      }
    }
  };

  const shake = () => {
    Animated.sequence([
      Animated.timing(shakeAnim, { toValue: 10, duration: 60, useNativeDriver: true }),
      Animated.timing(shakeAnim, { toValue: -10, duration: 60, useNativeDriver: true }),
      Animated.timing(shakeAnim, { toValue: 8, duration: 60, useNativeDriver: true }),
      Animated.timing(shakeAnim, { toValue: -8, duration: 60, useNativeDriver: true }),
      Animated.timing(shakeAnim, { toValue: 0, duration: 60, useNativeDriver: true }),
    ]).start();
  };

  const handleSubmit = async (codeToSubmit?: string | any) => {
    // If called from onPress, codeToSubmit might be an event object
    const finalCode = typeof codeToSubmit === 'string' ? codeToSubmit : code;
    if (finalCode.length < 6) {
      setError('Please enter a complete 6-character code.');
      shake();
      return;
    }
    setIsLoading(true);
    setError('');
    try {
      let deviceId = await AsyncStorage.getItem('judge_device_id');
      if (!deviceId) {
        deviceId = 'dev_' + Math.random().toString(36).substring(2, 15) + Math.random().toString(36).substring(2, 15);
        await AsyncStorage.setItem('judge_device_id', deviceId);
      }
      const osName = Device.osName || Platform.OS;
      const modelName = Device.modelName || 'Browser';
      const deviceInfo = `${modelName} (${osName})`;

      const tokenData = await judgeTokenService.validateToken(finalCode);
      // Instead of replacing router, we request login and wait for approval
      const request = await judgeTokenService.requestLogin(finalCode, deviceId, deviceInfo);
      if (request?.status === 'approved') {
        await AsyncStorage.setItem('judge_session_token', finalCode);
        await AsyncStorage.setItem('judge_session_data', JSON.stringify(tokenData));
        router.replace('/judge/marks' as any);
        return;
      }
      setTokenDataObj(tokenData);
      setCurrentTokenId(request?.id ?? tokenData.id);
      setWaitingForApproval(true);
    } catch (e: any) {
      setError(e.message ?? 'Invalid code. Please try again.');
      shake();
    } finally {
      setIsLoading(false);
    }
  };

  const handleBarCodeScanned = ({ type, data }: { type: string; data: string }) => {
    if (!isScanning) return;
    setIsScanning(false);
    // Data might be a URL: http://domain.com/judge?code=ABCDEF or just ABCDEF
    let extractedCode = data;
    try {
      if (data.includes('code=')) {
        const url = new URL(data);
        extractedCode = url.searchParams.get('code') || data;
      }
    } catch {
      // Not a URL, use raw data
    }
    const cleanCode = extractedCode.replace(/[^A-Z0-9]/gi, '').toUpperCase().slice(0, 6);
    if (cleanCode.length === 6) {
      setCode(cleanCode);
      handleSubmit(cleanCode);
    } else {
      setError('Invalid QR Code format.');
      shake();
    }
  };

  const startScanning = async () => {
    setError('');

    if (Platform.OS === 'web') {
      if (!window.isSecureContext) {
        setError('Camera requires HTTPS or localhost. Open the Judge Portal using localhost or a secure HTTPS link.');
        return;
      }
      if (!navigator.mediaDevices?.getUserMedia) {
        setError('Camera access is not supported by this browser. Enter the 6-character code manually.');
        return;
      }

      try {
        const stream = await navigator.mediaDevices.getUserMedia({
          video: { facingMode: { ideal: 'environment' } },
          audio: false,
        });
        stream.getTracks().forEach((track) => track.stop());
        setIsScanning(true);
      } catch (cameraError: any) {
        const blocked = cameraError?.name === 'NotAllowedError' || cameraError?.name === 'PermissionDeniedError';
        setError(
          blocked
            ? 'Camera is blocked. Click the camera/lock icon in the address bar, set Camera to Allow, then press Scan QR Code again.'
            : 'Unable to open the camera. Check whether another app is using it, or enter the code manually.'
        );
      }
      return;
    }

    if (!permission?.granted) {
      const result = await requestPermission();
      if (result.status !== 'granted') {
        setError(
          result.canAskAgain
            ? 'Camera permission is required. Tap Scan QR Code and choose Allow.'
            : 'Camera is blocked in device settings. Enable camera access for this app, then try again.'
        );
        return;
      }
    }
    setIsScanning(true);
  };

  const { width } = useWindowDimensions();
  const isMobile = width < 768;

  const handleBack = () => {
    if (router.canGoBack()) router.back();
    else router.replace('/(auth)/login' as any);
  };

  const renderBackButton = () => (
    <TouchableOpacity
      onPress={handleBack}
      accessibilityRole="button"
      accessibilityLabel="Go back"
      style={{ alignSelf: 'flex-start', minHeight: 38, flexDirection: 'row', alignItems: 'center', gap: 6, paddingHorizontal: 14, borderRadius: 999, backgroundColor: '#E8F2FF' }}
    >
      <ArrowLeft size={16} color="#007AFF" />
      <Text className="font-poppins-medium text-[13px] text-[#007AFF]">Back</Text>
    </TouchableOpacity>
  );

  const renderFormContent = () => (
    <>
      {waitingForApproval ? (
        <View className="items-center py-10">
          <ActivityIndicator size="large" color="#007AFF" />
          <Text className="text-2xl font-poppins-bold text-[#1D1D1F] text-center mt-6 mb-2 tracking-tight">
            Waiting for Approval
          </Text>
          <Text className="text-[#6E6E73] font-poppins text-center text-sm leading-5 mb-8">
            Your request has been sent to the administrator.{'\n'}Please wait while they confirm your login.
          </Text>
          {error ? (
            <Text className="font-poppins text-[#C83E14] text-sm text-center mb-6">{error}</Text>
          ) : null}
          <TouchableOpacity
            onPress={() => {
              setWaitingForApproval(false);
              setCurrentTokenId(null);
              setError('');
            }}
            className="border border-black/10 rounded-full px-8 py-3 bg-white"
          >
            <Text className="font-poppins-medium text-[#1D1D1F] text-sm">Cancel</Text>
          </TouchableOpacity>
        </View>
      ) : isScanning ? (
        <View className="w-full h-[400px] rounded-2xl overflow-hidden bg-[#1D1E20] relative shadow-lg">
          <CameraView
            style={{ flex: 1 }}
            facing="back"
            onBarcodeScanned={handleBarCodeScanned}
            barcodeScannerSettings={{ barcodeTypes: ['qr'] }}
          />
          <View className="absolute top-0 left-0 right-0 bottom-0 border-2 border-white/25 m-8 rounded-2xl" />
          <TouchableOpacity
            onPress={() => setIsScanning(false)}
            className="absolute top-4 right-4 bg-black/60 p-2.5 rounded-full"
          >
            <X color="#FFF" size={22} />
          </TouchableOpacity>
          <Text className="absolute bottom-6 left-0 right-0 text-center font-poppins-medium text-white text-sm bg-black/60 py-3">
            Point camera at QR Code
          </Text>
        </View>
      ) : (
        <View className="w-full">
          <View className="mb-7">
            <Text className="text-lg font-poppins-bold text-[#1D1D1F] mb-1 tracking-tight">Access Code</Text>
            <Text className="text-[13px] font-poppins text-[#6E6E73]">
              Enter the 6-character passkey provided by the event coordinator
            </Text>
          </View>

          <Animated.View style={{ transform: [{ translateX: shakeAnim }] }}>
            <View className="flex-row justify-between w-full mb-7 gap-x-2">
              {Array.from({ length: 6 }).map((_, i) => {
                const isActive = activeIndex === i;
                const val = code[i] !== ' ' ? code[i] : '';

                return (
                  <View
                    key={i}
                    style={{
                      flex: 1,
                      aspectRatio: 1,
                      maxWidth: isMobile ? 50 : 56,
                      backgroundColor: '#FFFFFF',
                      borderWidth: isActive ? 2 : 1,
                      borderColor: isActive ? '#007AFF' : 'rgba(0, 0, 0, 0.10)',
                      borderRadius: 14,
                      ...(Platform.OS === 'web' && isActive
                        ? ({ boxShadow: '0 0 0 4px rgba(0, 122, 255, 0.16)' } as any)
                        : {
                            shadowColor: '#000',
                            shadowOffset: { width: 0, height: 2 },
                            shadowOpacity: 0.04,
                            shadowRadius: 6,
                            elevation: 1,
                          }),
                    }}
                    className="items-center justify-center relative overflow-hidden"
                  >
                    <TextInput
                      ref={(ref) => { inputRefs.current[i] = ref; }}
                      value={val || ''}
                      onChangeText={(text) => handleBoxChange(text, i)}
                      onKeyPress={(e) => handleKeyPress(e, i)}
                      onFocus={() => setActiveIndex(i)}
                      onSubmitEditing={() => {
                        if (i === 5) handleSubmit();
                        else inputRefs.current[i + 1]?.focus();
                      }}
                      maxLength={6}
                      autoCapitalize="characters"
                      autoCorrect={false}
                      className="absolute w-full h-full text-center font-poppins-bold"
                      style={[
                        { zIndex: 10, fontSize: isMobile ? 22 : 24, color: isActive ? '#007AFF' : '#1D1D1F' },
                        Platform.OS === 'web' ? ({ outlineStyle: 'none', fontVariantNumeric: 'tabular-nums' } as any) : undefined,
                      ]}
                      cursorColor="#007AFF"
                    />
                  </View>
                );
              })}
            </View>
          </Animated.View>

          {error ? (
            <View className="flex-row items-center gap-x-2 mb-6 px-4 py-3 w-full bg-[#FDECE6] rounded-xl">
              <AlertCircle size={16} color="#C83E14" />
              <Text className="font-poppins text-[#C83E14] text-xs flex-1 leading-4">{error}</Text>
            </View>
          ) : null}

          <View className="flex-row items-center justify-between mb-5 px-3 py-2.5 rounded-xl bg-[#F5F5F7] border border-black/[0.06]">
            <Text className="font-poppins text-[11.5px] text-[#6E6E73]">Demo Judge Passkey:</Text>
            <TouchableOpacity
              onPress={() => {
                setError('');
                handleBoxChange('FE2026', 0);
              }}
              accessibilityRole="button"
              accessibilityLabel="Fill demo judge passkey FE2026"
              {...(Platform.OS === 'web'
                ? ({
                    dataSet: {
                      tourTitle: 'Demo Passkey Quick-Fill',
                      tourDesc: 'Fills active demo passkey FE2026 to open the digital judging desk right away.',
                      tourCategory: 'Judging',
                    },
                  } as any)
                : {})}
              className="px-3 py-1 rounded-full bg-white border border-[#007AFF]/25"
            >
              <Text className="font-poppins-bold text-[12px] text-[#007AFF]">Use Demo · FE2026</Text>
            </TouchableOpacity>
          </View>

          <TouchableOpacity
            onPress={handleSubmit}
            disabled={isLoading || code.length < 6}
            style={{ width: '100%' }}
            {...(Platform.OS === 'web'
              ? ({
                  dataSet: {
                    tourTitle: 'Open Judging Desk',
                    tourDesc: 'Validates your 6-character stage passkey and loads anonymous participant code letters for scoring.',
                    tourCategory: 'Judging',
                  },
                } as any)
              : {})}
          >
            <View
              className="rounded-full py-3.5 flex-row items-center justify-center gap-x-2"
              style={{
                backgroundColor: '#007AFF',
                opacity: code.length < 6 && !isLoading ? 0.45 : 1,
                ...(Platform.OS === 'web' ? ({ boxShadow: '0 4px 14px rgba(0, 122, 255, 0.25)' } as any) : {}),
              }}
            >
              {isLoading ? (
                <ActivityIndicator color="#FFFFFF" />
              ) : (
                <>
                  <Text className="font-poppins-bold text-[15px] text-white">Enter Portal</Text>
                  <ArrowRight size={17} color="#FFFFFF" />
                </>
              )}
            </View>
          </TouchableOpacity>
          
          <View className="flex-row items-center my-6">
            <View className="flex-1 h-[1px] bg-black/[0.08]" />
            <Text className="px-4 text-[10.5px] font-poppins-bold text-[#86868B] tracking-widest">OR</Text>
            <View className="flex-1 h-[1px] bg-black/[0.08]" />
          </View>

          <TouchableOpacity
            onPress={startScanning}
            style={{ width: '100%' }}
          >
            <View className="rounded-full py-3.5 flex-row items-center justify-center gap-x-2 border border-black/[0.08] bg-white">
              <Camera size={17} color="#1D1D1F" />
              <Text className="font-poppins-medium text-[14px] text-[#1D1D1F]">Scan QR Code</Text>
            </View>
          </TouchableOpacity>
        </View>
      )}
    </>
  );

  return (
    <KeyboardAvoidingView
      className="flex-1 bg-[#F5F5F7]"
      behavior={Platform.OS === 'ios' ? 'padding' : 'height'}
    >
      <ScrollView
        contentContainerStyle={{ flexGrow: 1, alignItems: 'center', justifyContent: 'center', paddingVertical: isMobile ? 0 : 40 }}
        keyboardShouldPersistTaps="handled"
      >
        
        {!isMobile ? (
          /* Desktop Layout — Apple Passkey Split Sheet */
          <View
            style={{
              width: '100%',
              maxWidth: 960,
              backgroundColor: 'rgba(255, 255, 255, 0.92)',
              borderRadius: 24,
              borderWidth: 1,
              borderColor: 'rgba(0, 0, 0, 0.06)',
              overflow: 'hidden',
              flexDirection: 'row',
              minHeight: 580,
              ...(Platform.OS === 'web'
                ? ({
                    backdropFilter: 'blur(24px) saturate(180%)',
                    WebkitBackdropFilter: 'blur(24px) saturate(180%)',
                    boxShadow: '0 24px 60px rgba(0, 0, 0, 0.07)',
                  } as any)
                : {}),
            }}
          >
            
            {/* Left Column (Brand & Info) */}
            <View style={{ flex: 1, padding: 52, position: 'relative', borderRightWidth: 1, borderRightColor: 'rgba(0, 0, 0, 0.06)', backgroundColor: '#ECE7E8' }}>
              {renderBackButton()}
              
              <View style={{ marginTop: 28 }}>
                <View style={{ width: 64, height: 64, backgroundColor: '#FFFFFF', borderRadius: 18, borderWidth: 1, borderColor: 'rgba(0,0,0,0.06)', justifyContent: 'center', alignItems: 'center', marginBottom: 28 }}>
                  <FesteventLogo size={56} borderRadius={15} />
                </View>
                <Text style={{ fontFamily: "Outfit_700Bold", fontSize: 42, color: '#1D1D1F', lineHeight: 46, letterSpacing: -1.2 }}>Judging</Text>
                <Text style={{ fontFamily: "Outfit_700Bold", fontSize: 42, color: '#007AFF', lineHeight: 46, letterSpacing: -1.2 }}>Portal</Text>
                <Text style={{ fontFamily: "Outfit_400Regular", fontSize: 15, color: '#6E6E73', marginTop: 16, maxWidth: 300, lineHeight: 22 }}>
                  Enter your one-time access code or scan your judge QR pass to score live events.
                </Text>
              </View>

              {/* Subtle 5-color Festevent spectrum accent */}
              <View style={{ position: 'absolute', bottom: 42, left: 52, right: 52, flexDirection: 'row', height: 4, borderRadius: 999, overflow: 'hidden' }}>
                {['#0B70B8', '#0C8B69', '#F2A723', '#E85A28', '#F3B5C2'].map((hex) => (
                  <View key={hex} style={{ flex: 1, backgroundColor: hex }} />
                ))}
              </View>
            </View>

            {/* Right Column (Form) */}
            <View style={{ flex: 1, padding: 56, justifyContent: 'center', backgroundColor: '#FFFFFF' }}>
              <View style={{ width: '100%', maxWidth: 380, alignSelf: 'center' }}>
                {renderFormContent()}
              </View>
              
              <View className="mt-14 items-center">
                <Text className="text-[#86868B] font-poppins-medium text-[11px] tracking-widest uppercase">Festevent Adjudication · JAMEE Labs</Text>
              </View>
            </View>

          </View>
        ) : (
          /* Mobile Layout */
          <View style={{ flex: 1, width: '100%', backgroundColor: '#ECE7E8' }}>
            
            {/* Top Header Section */}
            <View style={{ paddingHorizontal: 24, paddingTop: 24, paddingBottom: 34, alignItems: 'center' }}>
              <View style={{ alignSelf: 'stretch', marginBottom: 24 }}>
                {renderBackButton()}
              </View>
              
              <View style={{ width: 60, height: 60, backgroundColor: '#FFFFFF', borderRadius: 18, borderWidth: 1, borderColor: 'rgba(0,0,0,0.06)', justifyContent: 'center', alignItems: 'center', marginBottom: 20 }}>
                <FesteventLogo size={52} borderRadius={14} />
              </View>
              <Text style={{ fontFamily: "Outfit_700Bold", fontSize: 32, color: '#1D1D1F', lineHeight: 36, letterSpacing: -0.8, textAlign: 'center' }}>Judging Portal</Text>
              <Text style={{ fontFamily: "Outfit_400Regular", fontSize: 14, color: '#6E6E73', marginTop: 8, textAlign: 'center', paddingHorizontal: 20, lineHeight: 20 }}>
                Enter your one-time access code to continue
              </Text>
            </View>

            {/* Bottom Sheet Section */}
            <View style={{ flex: 1, backgroundColor: '#FFFFFF', borderTopLeftRadius: 28, borderTopRightRadius: 28, padding: 24, paddingTop: 32, alignItems: 'center', borderTopWidth: 1, borderTopColor: 'rgba(0,0,0,0.06)' }}>
              <View style={{ width: '100%', maxWidth: 400 }}>
                {renderFormContent()}
              </View>

              <View className="mt-10 mb-6 items-center">
                <Text className="text-[#86868B] font-poppins-medium text-[10px] tracking-widest uppercase">Festevent</Text>
              </View>
            </View>

          </View>
        )}

      </ScrollView>
    </KeyboardAvoidingView>
  );
}

