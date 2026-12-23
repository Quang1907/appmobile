import type { JlptCode } from '@sakura/shared';
import { useRouter } from 'expo-router';
import React, { useState } from 'react';
import { Image, StyleSheet, Text, View } from 'react-native';
import { SakuraButton, SakuraCard, SakuraChip, SakuraScreen } from '../../../components/SakuraPrimitives';
import { useAppStore } from '../../../store/useAppStore';
import { useSakuraTheme } from '../../../theme/sakuraTheme';

const SLIDES = [
  {
    title: 'Không chỉ học thuộc — Hãy tự đặt câu!',
    subtitle: 'Chọn ngữ pháp (vd ～たあとで) → Sakura chỉ lọc đúng từ vựng tương thích → Bạn tự chia thể → Kiểm tra quy tắc & chẩn đoán lỗi bằng tiếng Việt.',
    image: require('../../../../assets/chibi/sakura-guide.png'),
  },
  {
    title: 'KanjiVG chuẩn thứ tự nét & Bộ thủ',
    subtitle: 'Học 214/bộ thủ nền tảng, âm On/Kun, Hán Việt, viết trực tiếp bằng ngón tay hoặc chuột với bộ chấm điểm hình dạng và chiều nét viết.',
    image: require('../../../../assets/chibi/sakura-sensei.png'),
  },
  {
    title: 'AI Teacher, Nghe Nói & Học Offline N5–N1',
    subtitle: 'Tải gói JLPT N5–N1 học mọi lúc không cần Internet, đồng bộ tiến độ giữa iOS, Android và Website không lo mất dữ liệu.',
    image: require('../../../../assets/chibi/sakura-celebrate.png'),
  },
];

export default function OnboardingScreen() {
  const router = useRouter();
  const theme = useSakuraTheme();
  const completeOnboarding = useAppStore((s) => s.completeOnboarding);
  const [step, setStep] = useState(0);
  const [targetLevel, setTargetLevel] = useState<JlptCode>('N5');

  const slide = SLIDES[step]!;

  return (
    <SakuraScreen>
      <View style={styles.wrap}>
        <Text style={[styles.brand, { color: theme.primary }]}>🌸 SAKURA JAPANESE</Text>

        <SakuraCard style={styles.heroCard}>
          <Image source={slide.image} style={styles.chibi} resizeMode="cover" />
          <Text style={[styles.title, { color: theme.text }]}>{slide.title}</Text>
          <Text style={[styles.subtitle, { color: theme.textSecondary }]}>{slide.subtitle}</Text>

          <View style={styles.dots}>
            {SLIDES.map((_, idx) => (
              <View
                key={idx}
                style={[
                  styles.dot,
                  {
                    backgroundColor: idx === step ? theme.primary : theme.borderStrong,
                    width: idx === step ? 24 : 8,
                  },
                ]}
              />
            ))}
          </View>
        </SakuraCard>

        <SakuraCard style={{ marginTop: 14 }}>
          <Text style={[styles.goalLabel, { color: theme.text }]}>Chọn mục tiêu JLPT của bạn:</Text>
          <View style={styles.chipRow}>
            {(['N5', 'N4', 'N3', 'N2', 'N1'] as JlptCode[]).map((lvl) => (
              <SakuraChip
                key={lvl}
                label={lvl}
                active={targetLevel === lvl}
                onPress={() => setTargetLevel(lvl)}
              />
            ))}
          </View>
        </SakuraCard>

        <View style={styles.actions}>
          {step < SLIDES.length - 1 ? (
            <SakuraButton title="Tiếp theo" icon="arrow-forward" onPress={() => setStep((s) => s + 1)} />
          ) : (
            <SakuraButton
              title={`Bắt đầu học JLPT ${targetLevel}`}
              icon="sparkles"
              onPress={() => {
                completeOnboarding();
                router.replace('/(tabs)');
              }}
            />
          )}

          <View style={styles.authRow}>
            <SakuraButton
              title="Đăng nhập"
              variant="outline"
              onPress={() => {
                completeOnboarding();
                router.push('/(auth)/login');
              }}
              style={{ flex: 1 }}
            />
            <SakuraButton
              title="Đăng ký"
              variant="secondary"
              onPress={() => {
                completeOnboarding();
                router.push('/(auth)/register');
              }}
              style={{ flex: 1 }}
            />
          </View>

          <SakuraButton
            title="Khám phá ngay không cần đăng nhập"
            variant="ghost"
            onPress={() => {
              completeOnboarding();
              router.replace('/(tabs)');
            }}
          />
        </View>
      </View>
    </SakuraScreen>
  );
}

const styles = StyleSheet.create({
  wrap: { paddingVertical: 16 },
  brand: { fontSize: 20, fontWeight: '900', textAlign: 'center', marginBottom: 16 },
  heroCard: { alignItems: 'center', padding: 22 },
  chibi: { width: 170, height: 170, borderRadius: 85, marginBottom: 16 },
  title: { fontSize: 20, fontWeight: '800', textAlign: 'center' },
  subtitle: { fontSize: 14, textAlign: 'center', lineHeight: 21, marginTop: 10 },
  dots: { flexDirection: 'row', gap: 6, marginTop: 18 },
  dot: { height: 8, borderRadius: 4 },
  goalLabel: { fontSize: 14, fontWeight: '700', marginBottom: 10 },
  chipRow: { flexDirection: 'row', flexWrap: 'wrap' },
  actions: { marginTop: 16, gap: 10 },
  authRow: { flexDirection: 'row', gap: 10 },
});
