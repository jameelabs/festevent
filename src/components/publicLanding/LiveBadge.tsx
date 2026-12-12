import React from 'react';
import { Text, View } from 'react-native';
import Animated, {
  useAnimatedStyle,
  useSharedValue,
  withRepeat,
  withSequence,
  withTiming,
} from 'react-native-reanimated';

export function LiveBadge() {
  const pulse = useSharedValue(0);

  React.useEffect(() => {
    pulse.value = withRepeat(
      withSequence(withTiming(1, { duration: 950 }), withTiming(0, { duration: 950 })),
      -1,
      false,
    );
  }, [pulse]);

  const glowStyle = useAnimatedStyle(() => ({
    opacity: 0.35 + pulse.value * 0.45,
    transform: [{ scale: 1 + pulse.value * 0.18 }],
  }));

  return (
    <View
      className="mb-5 flex-row items-center self-start overflow-hidden rounded-full px-4 py-2"
      style={{ backgroundColor: '#F3B5C2', borderWidth: 1, borderColor: 'rgba(29,30,32,0.1)' }}
    >
      <View className="mr-2.5 h-3 w-3 items-center justify-center">
        <Animated.View className="absolute h-3 w-3 rounded-full bg-[#0C8B69]" style={glowStyle} />
        <View className="h-2 w-2 rounded-full bg-[#0C8B69]" />
      </View>
      <Text style={{ color: '#1D1E20', fontSize: 11, letterSpacing: 1.6, fontWeight: '800', textTransform: 'uppercase' }}>
        Live results are open
      </Text>
    </View>
  );
}
