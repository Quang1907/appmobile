import { useRouter } from 'expo-router';
import React, { useEffect } from 'react';
import { Image, StyleSheet, Text, View } from 'react-native';
import Animated, {
  Easing,
  useAnimatedStyle,
  useSharedValue,
  withSpring,
  withTiming,
} from 'react-native-reanimated';
import { useAppStore } from '../../../store/useAppStore';
import { useSakuraTheme } from '../../../theme/sakuraTheme';

export default function SplashScreenView() {
  const router = useRouter();
  const theme = useSakuraTheme();
  const hydrated = useAppStore((s) => s.hydrated);
  const hasCompletedOnboarding = useAppStore((s) => s.hasCompletedOnboarding);
  const accessToken = useAppStore((s) => s.accessToken);

  const scale = useSharedValue(0.7);
  const opacity = useSharedValue(0);

  useEffect(() => {
    scale.value = withSpring(1, { damping: 12, stiffness: 120 });
    opacity.value = withTiming(1, { duration: 600, easing: Easing.out(Easing.cubic) });
  }, [scale, opacity]);

  useEffect(() => {
    const timer = setTimeout(() => {
      if (accessToken || hasCompletedOnboarding) {
        router.replace('/(tabs)');
      } else {
        router.replace('/onboarding');
      }
    }, hydrated ? 900 : 1200);
    return () => clearTimeout(timer);
  }, [hydrated, hasCompletedOnboarding, accessToken, router]);

  const animStyle = useAnimatedStyle(() => ({
    opacity: opacity.value,
    transform: [{ scale: scale.value }],
  }));

  return (
    <View style={[styles.container, { backgroundColor: theme.bg }]}>
      <Animated.View style={[styles.center, animStyle]}>
        <Image source={require('../../../../assets/icon.png')} style={styles.logo} />
        <Text style={[styles.title, { color: theme.primary }]}>SAKURA JAPANESE</Text>
        <Text style={[styles.jpSub, { color: theme.secondary }]}>桜日本語 · JLPT N5 → N1</Text>
        <Text style={[styles.tagline, { color: theme.textSecondary }]}>
          Hiểu loại từ · Chia đúng thể · Tự tạo câu tiếng Nhật tự nhiên
        </Text>
      </Animated.View>
    </View>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, alignItems: 'center', justifyContent: 'center', padding: 24 },
  center: { alignItems: 'center' },
  logo: { width: 124, height: 124, borderRadius: 30, marginBottom: 20 },
  title: { fontSize: 28, fontWeight: '900', letterSpacing: 1.2 },
  jpSub: { fontSize: 16, fontWeight: '700', marginTop: 6 },
  tagline: { fontSize: 14, textAlign: 'center', marginTop: 12, maxWidth: 300, lineHeight: 20 },
});
