import React, { useEffect, useRef, useState } from "react";
import { AccessibilityInfo, Animated, Easing, Platform, StyleSheet, Text, View } from "react-native";
import { FesteventLogo } from "@/components/ui/FesteventLogo";

const SPECTRUM_PILLS = [
  { color: "#0B70B8", delay: 0 },
  { color: "#0C8B69", delay: 110 },
  { color: "#F2A723", delay: 220 },
  { color: "#E85A28", delay: 330 },
  { color: "#F3B5C2", delay: 440 },
] as const;

function SpectrumPill({ color, delay, reducedMotion }: { color: string; delay: number; reducedMotion: boolean }) {
  const anim = useRef(new Animated.Value(0.35)).current;

  useEffect(() => {
    if (reducedMotion) {
      anim.setValue(1);
      return;
    }
    const loop = Animated.loop(
      Animated.sequence([
        Animated.delay(delay),
        Animated.timing(anim, {
          toValue: 1,
          duration: 380,
          easing: Easing.bezier(0.22, 1, 0.36, 1),
          useNativeDriver: false,
        }),
        Animated.timing(anim, {
          toValue: 0.35,
          duration: 420,
          easing: Easing.inOut(Easing.quad),
          useNativeDriver: false,
        }),
      ]),
    );
    loop.start();
    return () => loop.stop();
  }, [anim, delay, reducedMotion]);

  return (
    <Animated.View
      style={{
        width: 18,
        height: 6,
        borderRadius: 999,
        backgroundColor: color,
        opacity: anim,
        transform: [{ scaleY: anim.interpolate({ inputRange: [0.35, 1], outputRange: [0.85, 1.15] }) }],
      }}
    />
  );
}

export function FesteventLoadingScreen({ inline = false, size = 64 }: { inline?: boolean; size?: number } = {}) {
  const [reducedMotion, setReducedMotion] = useState(false);

  useEffect(() => {
    let active = true;
    const updatePreference = (value: boolean) => {
      if (active) setReducedMotion(value);
    };

    if (Platform.OS === "web") {
      if (typeof window === "undefined" || !window.matchMedia) {
        return () => { active = false; };
      }
      const media = window.matchMedia("(prefers-reduced-motion: reduce)");
      updatePreference(media.matches);
      const onChange = (event: MediaQueryListEvent) => updatePreference(event.matches);
      media.addEventListener?.("change", onChange);
      return () => {
        active = false;
        media.removeEventListener?.("change", onChange);
      };
    }

    AccessibilityInfo.isReduceMotionEnabled().then(updatePreference).catch(() => {});
    const subscription = AccessibilityInfo.addEventListener("reduceMotionChanged", updatePreference);
    return () => {
      active = false;
      subscription.remove();
    };
  }, []);

  return (
    <View
      accessibilityRole="progressbar"
      accessibilityLabel="Loading Festevent"
      style={[
        styles.screen,
        inline ? styles.inlineScreen : Platform.OS === "web" ? styles.webScreen : styles.nativeScreen,
      ]}
    >
      <View style={styles.card}>
        <FesteventLogo size={Math.min(76, Math.max(52, size))} borderRadius={18} />
        <View style={styles.brandRow}>
          <Text style={styles.brand}>festevent</Text>
          <View style={styles.badge}>
            <Text style={styles.badgeText}>26</Text>
          </View>
        </View>
        <View style={styles.dotsRow}>
          {SPECTRUM_PILLS.map((pill) => (
            <SpectrumPill key={pill.color} color={pill.color} delay={pill.delay} reducedMotion={reducedMotion} />
          ))}
        </View>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  screen: {
    alignItems: "center",
    justifyContent: "center",
    backgroundColor: "#ECE7E8",
    zIndex: 99999,
    elevation: 99999,
  },
  webScreen: {
    position: "fixed" as any,
    top: 0,
    right: 0,
    bottom: 0,
    left: 0,
    width: "100vw" as any,
    height: "100vh" as any,
  },
  inlineScreen: {
    backgroundColor: "transparent",
    zIndex: 0,
    elevation: 0,
  },
  nativeScreen: {
    ...StyleSheet.absoluteFillObject,
  },
  card: {
    alignItems: "center",
    justifyContent: "center",
    gap: 14,
  },
  brandRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: 6,
  },
  brand: {
    fontSize: 18,
    fontWeight: "800",
    color: "#1D1E20",
    letterSpacing: -0.4,
  },
  badge: {
    backgroundColor: "#F3B5C2",
    paddingHorizontal: 7,
    paddingVertical: 2,
    borderRadius: 999,
  },
  badgeText: {
    fontSize: 10,
    fontWeight: "800",
    color: "#1D1E20",
  },
  dotsRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: 6,
  },
});
