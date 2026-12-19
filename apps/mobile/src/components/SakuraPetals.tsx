import React, { useEffect } from 'react';
import { Dimensions, StyleSheet, View } from 'react-native';
import Animated, {
  Easing,
  useAnimatedStyle,
  useSharedValue,
  withDelay,
  withRepeat,
  withTiming,
} from 'react-native-reanimated';
import { useAppStore } from '../store/useAppStore';

const PETALS = [
  { leftPct: 8, size: 11, delay: 0, duration: 9200, drift: 26 },
  { leftPct: 24, size: 14, delay: 1400, duration: 10800, drift: -22 },
  { leftPct: 45, size: 10, delay: 2600, duration: 8600, drift: 30 },
  { leftPct: 68, size: 13, delay: 800, duration: 11400, drift: -28 },
  { leftPct: 86, size: 12, delay: 3200, duration: 9800, drift: 20 },
  { leftPct: 58, size: 9, delay: 4400, duration: 10200, drift: -18 },
];

function SinglePetal({
  leftPct,
  size,
  delay,
  duration,
  drift,
  screenHeight,
}: {
  leftPct: number;
  size: number;
  delay: number;
  duration: number;
  drift: number;
  screenHeight: number;
}) {
  const progress = useSharedValue(0);

  useEffect(() => {
    progress.value = withDelay(
      delay,
      withRepeat(withTiming(1, { duration, easing: Easing.linear }), -1, false)
    );
  }, [delay, duration, progress]);

  const animStyle = useAnimatedStyle(() => {
    const translateY = -30 + progress.value * (screenHeight + 60);
    const translateX = Math.sin(progress.value * Math.PI * 2) * drift;
    const rotate = `${progress.value * 360}deg`;
    const opacity = progress.value < 0.1 ? progress.value * 6 : progress.value > 0.85 ? (1 - progress.value) * 4 : 0.55;
    return {
      opacity,
      transform: [{ translateY }, { translateX }, { rotate }],
    };
  });

  return (
    <Animated.View
      style={[
        styles.petal,
        {
          left: `${leftPct}%`,
          width: size,
          height: size * 1.35,
          borderRadius: size,
        },
        animStyle,
      ]}
    />
  );
}

export function SakuraPetalsOverlay() {
  const enabled = useAppStore((s) => s.settings.enableSakuraAnimation);
  if (!enabled) return null;
  const height = Dimensions.get('window').height || 800;

  return (
    <View pointerEvents="none" style={styles.overlay}>
      {PETALS.map((p, idx) => (
        <SinglePetal key={idx} {...p} screenHeight={height} />
      ))}
    </View>
  );
}

const styles = StyleSheet.create({
  overlay: {
    position: 'absolute',
    top: 0,
    left: 0,
    right: 0,
    bottom: 0,
    overflow: 'hidden',
    zIndex: 5,
  },
  petal: {
    position: 'absolute',
    top: 0,
    backgroundColor: '#FFB3C6',
    borderTopLeftRadius: 12,
    borderBottomRightRadius: 12,
    borderTopRightRadius: 3,
    borderBottomLeftRadius: 10,
  },
});
