import { useQuery } from '@tanstack/react-query';
import { useRouter } from 'expo-router';
import React, { useState } from 'react';
import { StyleSheet, Text, View } from 'react-native';
import { ChibiMascot } from '../../../components/ChibiMascot';
import {
  SakuraButton,
  SakuraCard,
  SakuraChip,
  SakuraScreen,
  SakuraStateView,
  SectionHeader,
} from '../../../components/SakuraPrimitives';
import { apiRequest } from '../../../lib/api';
import { sakuraAlert } from '../../../store/useAlertStore';
import { useAppStore } from '../../../store/useAppStore';
import { useSakuraTheme } from '../../../theme/sakuraTheme';

const SKILL_LABELS: Record<string, string> = {
  vocabulary: '🔤 Từ vựng',
  kanji: '漢 Kanji & Viết nét',
  grammar: '🧩 Ngữ pháp',
  conjugation: '⚡ Chia thể',
  sentence: '📝 Tạo câu',
  listening: '🎧 Nghe hiểu',
  speaking: '🎙️ Phát âm & Nói',
  reading: '📖 Đọc hiểu',
  writing: '✍️ Viết câu',
};

export default function StatsAndChibiScreen() {
  const router = useRouter();
  const theme = useSakuraTheme();
  const accessToken = useAppStore((s) => s.accessToken);
  const updateUser = useAppStore((s) => s.updateUser);
  const [savingWardrobe, setSavingWardrobe] = useState(false);

  const { data, isLoading, error, refetch } = useQuery({
    queryKey: ['stats-full', Boolean(accessToken)],
    enabled: Boolean(accessToken),
    queryFn: () =>
      apiRequest<{
        overview: {
          xp: number;
          streakDays: number;
          targetJlpt: string;
          overallAccuracy: number;
          totalAttempts: number;
          dueReviewCount: number;
        };
        skills: Array<{ domain: string; studied: number; correctCount: number; wrongCount: number; accuracy: number }>;
        weakItems: {
          vocabulary: Array<{ id: number; kanji: string | null; hiragana: string; primary_meaning_vi: string; wrong_count: number }>;
          kanji: Array<{ id: number; character_ja: string; han_viet: string; best_writing_score: number }>;
          grammar: Array<{ id: number; title_ja: string; meaning_vi: string; sentences_built: number }>;
        };
        chibiWardrobe: {
          selectedCharacter: string;
          selectedOutfit: string;
          selectedAccessory: string;
          characters: Array<{ id: string; nameVi: string; unlockXp: number; unlocked: boolean }>;
          outfits: Array<{ id: string; nameVi: string; unlockXp: number; unlocked: boolean }>;
          accessories: Array<{ id: string; nameVi: string; unlockXp: number; unlocked: boolean }>;
        };
      }>('/progress/summary'),
  });

  if (!accessToken) {
    return (
      <SakuraScreen>
        <ChibiMascot
          mood="guide"
          message="Đăng nhập để theo dõi biểu đồ tiến độ riêng cho 9 kỹ năng và mở khóa trang phục Chibi theo điểm XP của bạn!"
        />
        <SakuraButton title="Đăng nhập ngay" icon="log-in" onPress={() => router.push('/(auth)/login')} style={{ marginTop: 16 }} />
      </SakuraScreen>
    );
  }

  const equipItem = async (
    patch: { chibiCharacter?: string; chibiOutfit?: string; chibiAccessory?: string },
    labelVi: string
  ) => {
    setSavingWardrobe(true);
    try {
      await apiRequest('/auth/profile', { method: 'PATCH', body: patch });
      updateUser(patch);
      refetch();
      sakuraAlert.success('Đã thay trang phục Chibi!', `Nhân vật Sakura của bạn đã mặc "${labelVi}".`);
    } catch (e) {
      sakuraAlert.error('Không thể đổi trang phục', (e as Error).message);
    } finally {
      setSavingWardrobe(false);
    }
  };

  return (
    <SakuraScreen>
      <SakuraStateView loading={isLoading} error={error ? (error as Error).message : null} onRetry={() => refetch()}>
        {data && (
          <>
            <SakuraCard>
              <ChibiMascot
                mood="celebrate"
                showOutfitBadge
                message={`Bạn đang có ${data.overview.xp} XP, chuỗi ${data.overview.streakDays} ngày học liên tiếp và độ chính xác trung bình ${data.overview.overallAccuracy}%!`}
              />

              <View style={styles.kpiRow}>
                <View style={[styles.kpi, { backgroundColor: theme.primarySoft }]}>
                  <Text style={[styles.kpiVal, { color: theme.primary }]}>{data.overview.totalAttempts}</Text>
                  <Text style={[styles.kpiLbl, { color: theme.textSecondary }]}>Lượt luyện</Text>
                </View>
                <View style={[styles.kpi, { backgroundColor: theme.successSoft }]}>
                  <Text style={[styles.kpiVal, { color: theme.success }]}>{data.overview.overallAccuracy}%</Text>
                  <Text style={[styles.kpiLbl, { color: theme.textSecondary }]}>Chính xác</Text>
                </View>
                <View style={[styles.kpi, { backgroundColor: theme.secondarySoft }]}>
                  <Text style={[styles.kpiVal, { color: theme.secondary }]}>{data.overview.dueReviewCount}</Text>
                  <Text style={[styles.kpiLbl, { color: theme.textSecondary }]}>Cần ôn SRS</Text>
                </View>
              </View>
            </SakuraCard>

            <SectionHeader title="Tiến độ 9 kỹ năng học tập" />
            <SakuraCard>
              {data.skills.map((sk) => (
                <View key={sk.domain} style={styles.skillRow}>
                  <View style={{ flexDirection: 'row', justifyContent: 'space-between', marginBottom: 4 }}>
                    <Text style={{ fontSize: 13.5, fontWeight: '800', color: theme.text }}>
                      {SKILL_LABELS[sk.domain] || sk.domain}
                    </Text>
                    <Text style={{ fontSize: 12.5, fontWeight: '700', color: theme.primary }}>
                      {sk.accuracy}% ({sk.correctCount} đúng / {sk.wrongCount} sai)
                    </Text>
                  </View>
                  <View style={[styles.barTrack, { backgroundColor: theme.bgSoft }]}>
                    <View style={[styles.barFill, { backgroundColor: theme.primary, width: `${Math.max(3, sk.accuracy)}%` }]} />
                  </View>
                </View>
              ))}
            </SakuraCard>

            <SectionHeader title="Tủ đồ & Nhân vật Chibi" subtitle="Tự động mở khóa theo tiến độ XP học tập" />
            <SakuraCard>
              <Text style={{ fontSize: 13, fontWeight: '800', color: theme.secondary, marginBottom: 6 }}>Trang phục Chibi:</Text>
              <View style={{ flexDirection: 'row', flexWrap: 'wrap' }}>
                {data.chibiWardrobe.outfits.map((o) => (
                  <SakuraChip
                    key={o.id}
                    label={o.unlocked ? `👘 ${o.nameVi}` : `🔒 ${o.nameVi} (${o.unlockXp} XP)`}
                    active={data.chibiWardrobe.selectedOutfit === o.id}
                    onPress={() => {
                      if (savingWardrobe) return;
                      if (!o.unlocked) {
                        sakuraAlert.info(
                          'Trang phục Chibi chưa mở khóa',
                          `Bạn cần đạt ${o.unlockXp} XP (hiện có ${data.overview.xp} XP) để mở khóa trang phục "${o.nameVi}". Hãy tiếp tục luyện chia thể, viết Kanji và ôn SRS nhé!`,
                          { badge: `Cần ${o.unlockXp} XP` }
                        );
                        return;
                      }
                      equipItem({ chibiOutfit: o.id }, o.nameVi);
                    }}
                  />
                ))}
              </View>

              <Text style={{ fontSize: 13, fontWeight: '800', color: theme.primary, marginTop: 10, marginBottom: 6 }}>Phụ kiện Chibi:</Text>
              <View style={{ flexDirection: 'row', flexWrap: 'wrap' }}>
                {data.chibiWardrobe.accessories.map((a) => (
                  <SakuraChip
                    key={a.id}
                    label={a.unlocked ? `✨ ${a.nameVi}` : `🔒 ${a.nameVi} (${a.unlockXp} XP)`}
                    color={theme.secondary}
                    active={data.chibiWardrobe.selectedAccessory === a.id}
                    onPress={() => {
                      if (savingWardrobe) return;
                      if (!a.unlocked) {
                        sakuraAlert.info(
                          'Phụ kiện Chibi chưa mở khóa',
                          `Bạn cần đạt ${a.unlockXp} XP (hiện có ${data.overview.xp} XP) để mở khóa phụ kiện "${a.nameVi}".`,
                          { badge: `Cần ${a.unlockXp} XP` }
                        );
                        return;
                      }
                      equipItem({ chibiAccessory: a.id }, a.nameVi);
                    }}
                  />
                ))}
              </View>
            </SakuraCard>

            {(data.weakItems.vocabulary.length > 0 || data.weakItems.grammar.length > 0) && (
              <>
                <SectionHeader title="Nội dung cần ôn ưu tiên" actionLabel="Vào ôn SRS" onAction={() => router.push('/(tabs)/review')} />
                {data.weakItems.vocabulary.map((v) => (
                  <SakuraCard key={v.id} onPress={() => router.push(`/vocabulary/${v.id}`)} style={{ marginBottom: 8, padding: 12 }}>
                    <Text style={{ fontSize: 16, fontWeight: '800', color: theme.text }}>
                      {v.kanji || v.hiragana} ({v.hiragana}) — {v.primary_meaning_vi}
                    </Text>
                    <Text style={{ fontSize: 12, color: theme.danger, marginTop: 2 }}>Sai {v.wrong_count} lần · Chạm để xem lại chia thể</Text>
                  </SakuraCard>
                ))}
              </>
            )}
          </>
        )}
      </SakuraStateView>
    </SakuraScreen>
  );
}

const styles = StyleSheet.create({
  kpiRow: { flexDirection: 'row', gap: 10, marginTop: 14 },
  kpi: { flex: 1, borderRadius: 12, paddingVertical: 10, alignItems: 'center' },
  kpiVal: { fontSize: 18, fontWeight: '900' },
  kpiLbl: { fontSize: 11.5, fontWeight: '700', marginTop: 2 },
  skillRow: { marginBottom: 12 },
  barTrack: { height: 8, borderRadius: 4, overflow: 'hidden' },
  barFill: { height: '100%', borderRadius: 4 },
});
