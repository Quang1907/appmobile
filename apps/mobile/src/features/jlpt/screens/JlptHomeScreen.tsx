import { Ionicons } from '@expo/vector-icons';
import { JLPT_COLORS, type JlptCode } from '@sakura/shared';
import { useQuery } from '@tanstack/react-query';
import { useRouter } from 'expo-router';
import React from 'react';
import { StyleSheet, Text, View } from 'react-native';
import {
  SakuraButton,
  SakuraCard,
  SakuraScreen,
  SakuraStateView,
} from '../../../components/SakuraPrimitives';
import { apiRequest } from '../../../lib/api';
import { useSakuraTheme } from '../../../theme/sakuraTheme';

interface JlptLevelApi {
  id: number;
  code: JlptCode;
  nameVi: string;
  nameJa: string;
  descriptionVi: string;
  lessonCount: number;
  vocabCount: number;
  kanjiCount: number;
  grammarCount: number;
  userProgress: {
    vocabLearned: number;
    kanjiLearned: number;
    grammarLearned: number;
    percent: number;
  };
}

export default function JlptLevelsScreen() {
  const router = useRouter();
  const theme = useSakuraTheme();

  const { data, isLoading, error, refetch } = useQuery({
    queryKey: ['jlpt-levels'],
    queryFn: () => apiRequest<{ levels: JlptLevelApi[] }>('/jlpt/levels'),
  });

  return (
    <SakuraScreen>
      <Text style={[styles.header, { color: theme.text }]}>Lộ trình JLPT N5 → N1</Text>
      <Text style={{ fontSize: 13.5, color: theme.textSecondary, marginBottom: 14 }}>
        Mỗi cấp độ kết hợp bài học theo giáo trình, từ vựng phân loại chuẩn, KanjiVG, ngữ pháp tương thích và kiểm tra chia thể.
      </Text>

      <SakuraCard
        onPress={() => router.push('/topics')}
        style={{
          marginBottom: 14,
          backgroundColor: theme.primarySoft,
          borderColor: theme.primary,
          borderWidth: 1.5,
        }}
      >
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 12 }}>
          <View
            style={{
              width: 44,
              height: 44,
              borderRadius: 14,
              backgroundColor: theme.primary,
              alignItems: 'center',
              justifyContent: 'center',
            }}
          >
            <Ionicons name="library" size={22} color="#FFF" />
          </View>
          <View style={{ flex: 1 }}>
            <Text style={{ fontSize: 15.5, fontWeight: '900', color: theme.primary }}>
              🌸 Chủ đề Kiến thức Tiếng Nhật (17 nhóm)
            </Text>
            <Text style={{ fontSize: 12.5, color: theme.textSecondary, marginTop: 2 }}>
              Số đếm · Thời gian · Ngày tháng · Lượng từ · Vị trí · Gia đình · Màu sắc...
            </Text>
          </View>
          <Ionicons name="chevron-forward" size={20} color={theme.primary} />
        </View>
      </SakuraCard>

      <SakuraStateView
        loading={isLoading}
        error={error ? (error as Error).message : null}
        empty={!isLoading && (data?.levels.length ?? 0) === 0}
        onRetry={() => refetch()}
      >
        {(data?.levels ?? []).map((lvl) => {
          const badge = JLPT_COLORS[lvl.code];
          return (
            <SakuraCard
              key={lvl.code}
              onPress={() => router.push(`/lessons/${lvl.code}`)}
              style={{ marginBottom: 12 }}
            >
              <View style={styles.topRow}>
                <View style={[styles.levelBadge, { backgroundColor: badge.bg, borderColor: badge.accent }]}>
                  <Text style={{ fontSize: 18, fontWeight: '900', color: badge.text }}>{lvl.code}</Text>
                </View>
                <View style={{ flex: 1 }}>
                  <Text style={[styles.levelTitle, { color: theme.text }]}>{lvl.nameVi}</Text>
                  <Text style={{ fontSize: 12.5, color: theme.textMuted }}>{lvl.nameJa}</Text>
                </View>
                <Text style={{ fontSize: 14, fontWeight: '800', color: theme.primary }}>
                  {lvl.userProgress.percent}%
                </Text>
              </View>

              <Text style={{ fontSize: 13, color: theme.textSecondary, marginTop: 10, lineHeight: 19 }}>
                {lvl.descriptionVi}
              </Text>

              {/* Progress bar */}
              <View style={[styles.barTrack, { backgroundColor: theme.bgSoft }]}>
                <View
                  style={[
                    styles.barFill,
                    { backgroundColor: badge.accent, width: `${Math.max(4, lvl.userProgress.percent)}%` },
                  ]}
                />
              </View>

              <View style={styles.countsRow}>
                <Text style={[styles.countItem, { color: theme.textSecondary }]}>📘 {lvl.lessonCount} bài học</Text>
                <Text style={[styles.countItem, { color: theme.textSecondary }]}>🔤 {lvl.vocabCount} từ vựng</Text>
                <Text style={[styles.countItem, { color: theme.textSecondary }]}>漢 {lvl.kanjiCount} Kanji</Text>
                <Text style={[styles.countItem, { color: theme.textSecondary }]}>🧩 {lvl.grammarCount} ngữ pháp</Text>
              </View>

              <View style={styles.actionRow}>
                <SakuraButton
                  title="Xem bài học"
                  icon="list"
                  onPress={() => router.push(`/lessons/${lvl.code}`)}
                  style={{ flex: 1, paddingVertical: 9 }}
                />
                <SakuraButton
                  title="Tải Offline"
                  icon="cloud-download-outline"
                  variant="outline"
                  onPress={() => router.push('/offline')}
                  style={{ flex: 1, paddingVertical: 9 }}
                />
              </View>
            </SakuraCard>
          );
        })}
      </SakuraStateView>
    </SakuraScreen>
  );
}

const styles = StyleSheet.create({
  header: { fontSize: 23, fontWeight: '900', marginBottom: 4 },
  topRow: { flexDirection: 'row', alignItems: 'center', gap: 12 },
  levelBadge: { width: 52, height: 52, borderRadius: 16, borderWidth: 1.5, alignItems: 'center', justifyContent: 'center' },
  levelTitle: { fontSize: 16.5, fontWeight: '800' },
  barTrack: { height: 8, borderRadius: 4, overflow: 'hidden', marginTop: 12 },
  barFill: { height: '100%', borderRadius: 4 },
  countsRow: { flexDirection: 'row', flexWrap: 'wrap', gap: 10, marginTop: 10 },
  countItem: { fontSize: 12, fontWeight: '700' },
  actionRow: { flexDirection: 'row', gap: 10, marginTop: 12 },
});
