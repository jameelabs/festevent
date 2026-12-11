import React, { useEffect, useRef, useState } from "react";
import { AccessibilityInfo, Animated, Easing, Platform, StyleSheet, Text, View } from "react-native";
import { FesteventLogo } from "@/components/ui/FesteventLogo";

const DOTS = [
  { color: "#E2445C", delay: 0 },
  { color: "#FDAB3D", delay: 160 },
  { color: "#00C875", delay: 320 },
  { color: "#0073EA", delay: 480 },
] as const;

function PulseDot({ color, delay, reducedMotion }: { color: string; delay: number; reducedMotion: boolean }) {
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
          duration: 420,
          easing: Easing.out(Easing.quad),
          useNativeDriver: false,
        }),
        Animated.timing(anim, {
          toValue: 0.35,
          duration: 420,
          easing: Easing.in(Easing.quad),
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
        width: 9,
        height: 9,
        borderRadius: 5,
        backgroundColor: color,
        opacity: anim,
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
        <FesteventLogo size={Math.min(72, Math.max(48, size))} borderRadius={16} />
        <Text style={styles.brand}>Festevent</Text>
        <View style={styles.dotsRow}>
          {DOTS.map((dot) => (
            <PulseDot key={dot.color} color={dot.color} delay={dot.delay} reducedMotion={reducedMotion} />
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
    backgroundColor: "#F6F7FB",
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
    gap: 12,
  },
  brand: {
    fontFamily: "Outfit_700Bold",
    fontSize: 16,
    color: "#181B34",
    letterSpacing: -0.2,
  },
  dotsRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: 7,
  },
});
