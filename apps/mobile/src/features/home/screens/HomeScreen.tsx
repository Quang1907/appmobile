import { Ionicons } from '@expo/vector-icons';
import { useQuery } from '@tanstack/react-query';
import { useRouter } from 'expo-router';
import React from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { ChibiMascot } from '../../../components/ChibiMascot';
import {
  SakuraButton,
  SakuraCard,
  SakuraScreen,
  SectionHeader,
} from '../../../components/SakuraPrimitives';
import { apiRequest } from '../../../lib/api';
import { useAppStore } from '../../../store/useAppStore';
import { useSakuraTheme } from '../../../theme/sakuraTheme';

const PRACTICE_TILES: Array<{
  title: string;
  subtitle: string;
  icon: keyof typeof Ionicons.glyphMap;
  route: string;
  color: string;
}> = [
  { title: 'Chủ đề Kiến thức (17 nhóm)', subtitle: 'Số đếm · Giờ · Lượng từ · Bảng chuẩn', icon: 'library', route: '/topics', color: '#E91E63' },
  { title: 'Sơ đồ tư duy từ vựng', subtitle: 'Kanji gốc · Mạng ngữ nghĩa · Tree', icon: 'git-network', route: '/mindmap', color: '#0284C7' },
  { title: 'AI Goal Brain', subtitle: 'Lập kế hoạch · Phê duyệt · Tự điều chỉnh', icon: 'flag', route: '/goal-brain', color: '#E11D48' },
  { title: 'Trung tâm Thông minh', subtitle: 'FSRS · Gom nhóm lỗi · AI Advisor', icon: 'analytics', route: '/learning-center', color: '#7C3AED' },
  { title: 'Ghép Từ + Ngữ pháp', subtitle: 'Chọn ngữ pháp → chia thể → đặt câu', icon: 'git-merge', route: '/practice/grammar-vocab', color: '#E85D88' },
  { title: 'Luyện chia thể', subtitle: 'Nhóm 1, 2, 3 · Tính từ い/な', icon: 'swap-horizontal', route: '/practice/conjugation', color: '#DB2777' },
  { title: 'Tạo câu tiếng Nhật', subtitle: 'Ghép thẻ từ & kiểm tra trật tự', icon: 'extension-puzzle', route: '/practice/sentence-builder', color: '#8B6CE8' },
  { title: 'AI Teacher Sensei', subtitle: 'Tạo ví dụ, sửa câu & giải thích', icon: 'sparkles', route: '/ai-teacher', color: '#6366F1' },
  { title: 'Luyện nghe', subtitle: 'Tốc độ 0.65x–1.2x · Điền từ', icon: 'headset', route: '/practice/listening', color: '#0EA5E9' },
  { title: 'Luyện nói', subtitle: 'Nhận diện giọng nói & chấm âm', icon: 'mic', route: '/practice/speaking', color: '#10B981' },
  { title: 'Luyện đọc hiểu', subtitle: 'Đoạn văn N5–N2 + Furigana', icon: 'reader', route: '/practice/reading', color: '#F59E0B' },
  { title: 'Luyện viết câu', subtitle: 'Tập viết câu & AI sửa lỗi', icon: 'create', route: '/practice/writing', color: '#EC4899' },
  { title: 'Flashcards SRS', subtitle: 'Lật thẻ từ vựng & Kanji nhanh', icon: 'albums', route: '/practice/flashcards', color: '#A855F7' },
  { title: 'Sakura Mini-Game', subtitle: 'Thử thách phản xạ nhận XP', icon: 'game-controller', route: '/practice/minigame', color: '#F43F5E' },
  { title: 'Bộ thủ Kanji', subtitle: '214 bộ thủ cốt lõi & mẹo nhớ', icon: 'grid', route: '/radicals', color: '#0891B2' },
  { title: 'Offline & Đồng bộ', subtitle: 'Tải gói N5–N1 học không mạng', icon: 'cloud-download', route: '/offline', color: '#14B8A6' },
  { title: 'Tìm kiếm tổng hợp', subtitle: 'Tra nhanh TV, Kanji, Ngữ pháp, Bài học', icon: 'search', route: '/search', color: '#2563EB' },
  { title: 'Góp ý & Báo lỗi', subtitle: 'Đề xuất cải tiến & theo dõi phản hồi', icon: 'chatbox-ellipses', route: '/feedback', color: '#D97706' },
];

export default function HomeDashboardScreen() {
  const router = useRouter();
  const theme = useSakuraTheme();
  const user = useAppStore((s) => s.user);
  const accessToken = useAppStore((s) => s.accessToken);
  const isOfflineMode = useAppStore((s) => s.isOfflineMode);

  const summaryQuery = useQuery({
    queryKey: ['progress-summary'],
    enabled: Boolean(accessToken),
    queryFn: () =>
      apiRequest<{
        overview: {
          xp: number;
          streakDays: number;
          targetJlpt: string;
          plan: string;
          overallAccuracy: number;
          dueReviewCount: number;
        };
      }>('/progress/summary'),
  });

  const ov = summaryQuery.data?.overview;
  const xp = ov?.xp ?? user?.xp ?? 0;
  const streak = ov?.streakDays ?? user?.streakDays ?? 0;
  const due = ov?.dueReviewCount ?? 0;

  return (
    <SakuraScreen>
      {/* Top Header Bar */}
      <View style={styles.topBar}>
        <View>
          <Text style={[styles.brandSmall, { color: theme.primary }]}>🌸 SAKURA JAPANESE</Text>
          <Text style={[styles.greeting, { color: theme.text }]}>
            {user ? `Konnichiwa, ${user.displayName}!` : 'Konnichiwa, Bạn mới!'}
          </Text>
        </View>
        <View style={styles.topActions}>
          {user?.role === 'admin' && (
            <Pressable
              onPress={() => router.push('/admin')}
              style={[styles.iconCircle, { backgroundColor: theme.primarySoft, borderColor: theme.primary }]}
            >
              <Ionicons name="construct" size={19} color={theme.primary} />
            </Pressable>
          )}
          <Pressable
            onPress={() => router.push('/search')}
            style={[styles.iconCircle, { backgroundColor: theme.card, borderColor: theme.border }]}
          >
            <Ionicons name="search" size={19} color={theme.primary} />
          </Pressable>
          <Pressable
            onPress={() => router.push('/feedback')}
            style={[styles.iconCircle, { backgroundColor: theme.card, borderColor: theme.border }]}
          >
            <Ionicons name="chatbox-ellipses-outline" size={19} color={theme.warning} />
          </Pressable>
          <Pressable
            onPress={() => router.push('/stats')}
            style={[styles.iconCircle, { backgroundColor: theme.card, borderColor: theme.border }]}
          >
            <Ionicons name="stats-chart" size={20} color={theme.secondary} />
          </Pressable>
          <Pressable
            onPress={() => router.push('/settings')}
            style={[styles.iconCircle, { backgroundColor: theme.card, borderColor: theme.border }]}
          >
            <Ionicons name="settings-outline" size={20} color={theme.primary} />
          </Pressable>
        </View>
      </View>

      {/* Global Unified Search Bar (Vocabulary · Kanji · Grammar · Lessons) */}
      <SakuraCard style={{ marginBottom: 12, padding: 11 }}>
        <Pressable
          onPress={() => router.push('/search')}
          style={[styles.globalSearchBar, { backgroundColor: theme.bgSoft, borderColor: theme.borderStrong }]}
        >
          <Ionicons name="search" size={18} color={theme.primary} />
          <Text style={{ fontSize: 13.5, color: theme.textMuted, flex: 1 }} numberOfLines={1}>
            Tìm kiếm nhanh Từ vựng, Kanji, Ngữ pháp, Bài học...
          </Text>
          <Ionicons name="arrow-forward-circle" size={20} color={theme.primary} />
        </Pressable>
        <View style={styles.quickScopeRow}>
          {[
            { label: '🔤 Từ vựng', scope: 'vocabulary' },
            { label: '漢 Kanji', scope: 'kanji' },
            { label: '🧩 Ngữ pháp', scope: 'grammar' },
            { label: '📚 Bài học', scope: 'lessons' },
          ].map((sc) => (
            <Pressable
              key={sc.scope}
              onPress={() => router.push(`/search?scope=${sc.scope}` as never)}
              style={[styles.quickScopeChip, { backgroundColor: theme.primarySoft, borderColor: theme.primary + '44' }]}
            >
              <Text style={{ fontSize: 11.5, fontWeight: '800', color: theme.primary }}>{sc.label}</Text>
            </Pressable>
          ))}
        </View>
      </SakuraCard>

      {isOfflineMode && (
        <SakuraCard style={{ backgroundColor: theme.warningSoft, borderColor: theme.warning, marginBottom: 12, padding: 12 }}>
          <Text style={{ color: theme.text, fontSize: 13, fontWeight: '700' }}>
            ✈️ Đang ở chế độ Offline — Dữ liệu tải về vẫn hoạt động và tiến độ sẽ tự động đồng bộ khi có mạng.
          </Text>
        </SakuraCard>
      )}

      {/* Chibi Mascot Welcome Card */}
      <SakuraCard style={{ marginBottom: 14 }}>
        <ChibiMascot
          mood={streak >= 3 ? 'cheer' : 'guide'}
          showOutfitBadge={Boolean(user)}
          message={
            user
              ? `Hôm nay cùng chinh phục mục tiêu ${user.targetJlpt} nhé! Bạn đang có ${xp} XP, chuỗi ${streak} ngày và ${due} thẻ cần ôn tập.`
              : 'Hãy thử ngay tính năng cốt lõi "Ghép Từ Vựng + Ngữ Pháp" để thực hành chia thể và tự tạo câu tiếng Nhật chuẩn xác!'
          }
        />

        {/* Quick Stats Strip */}
        <View style={styles.statRow}>
          <View style={[styles.statBox, { backgroundColor: theme.primarySoft }]}>
            <Text style={[styles.statVal, { color: theme.primary }]}>{xp}</Text>
            <Text style={[styles.statLbl, { color: theme.textSecondary }]}>Điểm XP</Text>
          </View>
          <View style={[styles.statBox, { backgroundColor: theme.secondarySoft }]}>
            <Text style={[styles.statVal, { color: theme.secondary }]}>🔥 {streak}</Text>
            <Text style={[styles.statLbl, { color: theme.textSecondary }]}>Chuỗi ngày</Text>
          </View>
          <View style={[styles.statBox, { backgroundColor: theme.skySoft }]}>
            <Text style={[styles.statVal, { color: theme.sky }]}>{user?.plan ?? 'GUEST'}</Text>
            <Text style={[styles.statLbl, { color: theme.textSecondary }]}>Gói học</Text>
          </View>
        </View>

        {!user && (
          <View style={{ flexDirection: 'row', gap: 10, marginTop: 12 }}>
            <SakuraButton title="Đăng nhập" icon="log-in" onPress={() => router.push('/(auth)/login')} style={{ flex: 1 }} />
            <SakuraButton title="Đăng ký" variant="outline" onPress={() => router.push('/(auth)/register')} style={{ flex: 1 }} />
          </View>
        )}
      </SakuraCard>

      {/* Flagship Feature Hero */}
      <SakuraCard
        onPress={() => router.push('/practice/grammar-vocab')}
        style={[
          styles.flagshipCard,
          { backgroundColor: theme.isDark ? '#32173B' : '#FFE8F0', borderColor: theme.primary },
        ]}
      >
        <View style={styles.flagshipHeader}>
          <View style={[styles.flagshipTag, { backgroundColor: theme.primary }]}>
            <Text style={{ color: '#FFF', fontSize: 11, fontWeight: '800' }}>★ CHỨC NĂNG TRUNG TÂM</Text>
          </View>
          <Ionicons name="arrow-forward-circle" size={28} color={theme.primary} />
        </View>
        <Text style={[styles.flagshipTitle, { color: theme.text }]}>
          Học Ngữ Pháp Kết Hợp Từ Vựng (～たあとで, ～たい, ～ながら...)
        </Text>
        <Text style={[styles.flagshipDesc, { color: theme.textSecondary }]}>
          Chọn ngữ pháp → Lọc đúng từ vựng tương thích → Tự nhập dạng chia thể → Kiểm tra & giải thích quy tắc → AI tạo câu ví dụ & luyện nghe nói!
        </Text>
      </SakuraCard>

      {/* Featured: Japanese Learning Topics (17 Categories) */}
      <SakuraCard
        onPress={() => router.push('/topics')}
        style={{
          marginBottom: 14,
          backgroundColor: theme.isDark ? '#1E293B' : '#F3E8FF',
          borderColor: theme.secondary,
          borderWidth: 1.5,
        }}
      >
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 12 }}>
          <View
            style={{
              width: 46,
              height: 46,
              borderRadius: 14,
              backgroundColor: theme.secondary,
              alignItems: 'center',
              justifyContent: 'center',
            }}
          >
            <Ionicons name="library" size={23} color="#FFF" />
          </View>
          <View style={{ flex: 1 }}>
            <Text style={{ fontSize: 15.5, fontWeight: '900', color: theme.text }}>
              🌸 Chủ đề Kiến thức Tiếng Nhật (17 nhóm)
            </Text>
            <Text style={{ fontSize: 12.5, color: theme.textSecondary, marginTop: 2 }}>
              Số đếm · Thời gian · Ngày tháng · Lượng từ · Vị trí · Gia đình · Màu sắc... (55 bài & 17 bảng)
            </Text>
          </View>
          <Ionicons name="chevron-forward" size={20} color={theme.secondary} />
        </View>
      </SakuraCard>

      {/* Study by Taxonomy Quick Access (Topics, Word Types, Verb Groups, Transitivity) */}
      <SectionHeader
        title="Học từ vựng theo phân loại"
        subtitle="Chủ đề thực tế · 17 loại từ · Nhóm động từ 1–2–3 · Tự/Tha ĐT"
        actionLabel="Mở tất cả"
        onAction={() => router.push('/(tabs)/vocabulary?mode=hub' as never)}
      />
      <View style={styles.grid}>
        {[
          {
            title: 'Theo Chủ đề',
            subtitle: '10 chủ đề: Ẩm thực, Công việc, Du lịch, Đời sống...',
            icon: 'pricetags' as const,
            color: '#E85D88',
            route: '/(tabs)/vocabulary?mode=hub&section=topics',
          },
          {
            title: 'Theo Loại từ',
            subtitle: '17 loại: Danh, Động, Tính từ い/な, Trạng, Trợ từ...',
            icon: 'color-palette' as const,
            color: '#2563EB',
            route: '/(tabs)/vocabulary?mode=hub&section=wordTypes',
          },
          {
            title: 'Nhóm động từ',
            subtitle: 'Nhóm 1 (五段) · Nhóm 2 (一段) · Nhóm 3 (する/来る)',
            icon: 'git-branch' as const,
            color: '#DB2777',
            route: '/(tabs)/vocabulary?mode=hub&section=verbGroups',
          },
          {
            title: 'Tự & Tha động từ',
            subtitle: 'Phân biệt 自動詞 (～が) và 他動詞 (～を) kèm luyện tập',
            icon: 'swap-horizontal' as const,
            color: '#0EA5E9',
            route: '/(tabs)/vocabulary?mode=list&transitivity=transitive',
          },
        ].map((cat) => (
          <SakuraCard
            key={cat.title}
            onPress={() => router.push(cat.route as never)}
            style={[styles.gridItem, { borderLeftWidth: 3.5, borderLeftColor: cat.color }]}
          >
            <View style={[styles.tileIcon, { backgroundColor: `${cat.color}20` }]}>
              <Ionicons name={cat.icon} size={21} color={cat.color} />
            </View>
            <Text style={[styles.tileTitle, { color: theme.text }]} numberOfLines={1}>
              {cat.title}
            </Text>
            <Text style={[styles.tileSub, { color: theme.textSecondary }]} numberOfLines={2}>
              {cat.subtitle}
            </Text>
          </SakuraCard>
        ))}
      </View>

      {/* Complete Practice Hub Grid */}
      <SectionHeader
        title="Phòng luyện tập toàn diện"
        subtitle="Đủ 4 kỹ năng Nghe – Nói – Đọc – Viết & AI Teacher"
        actionLabel="Thống kê"
        onAction={() => router.push('/stats')}
      />

      <View style={styles.grid}>
        {PRACTICE_TILES.map((tile) => (
          <SakuraCard
            key={tile.route}
            onPress={() => router.push(tile.route as never)}
            style={styles.gridItem}
          >
            <View style={[styles.tileIcon, { backgroundColor: `${tile.color}20` }]}>
              <Ionicons name={tile.icon} size={22} color={tile.color} />
            </View>
            <Text style={[styles.tileTitle, { color: theme.text }]} numberOfLines={1}>
              {tile.title}
            </Text>
            <Text style={[styles.tileSub, { color: theme.textSecondary }]} numberOfLines={2}>
              {tile.subtitle}
            </Text>
          </SakuraCard>
        ))}
      </View>
    </SakuraScreen>
  );
}

const styles = StyleSheet.create({
  topBar: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', marginBottom: 14 },
  brandSmall: { fontSize: 12, fontWeight: '900', letterSpacing: 1 },
  greeting: { fontSize: 21, fontWeight: '800', marginTop: 2 },
  topActions: { flexDirection: 'row', gap: 6 },
  iconCircle: { width: 38, height: 38, borderRadius: 19, borderWidth: 1, alignItems: 'center', justifyContent: 'center' },
  globalSearchBar: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    borderWidth: 1.5,
    borderRadius: 12,
    paddingHorizontal: 12,
    paddingVertical: 10,
  },
  quickScopeRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 6,
    marginTop: 8,
  },
  quickScopeChip: {
    paddingHorizontal: 10,
    paddingVertical: 4.5,
    borderRadius: 999,
    borderWidth: 1,
  },
  statRow: { flexDirection: 'row', gap: 10, marginTop: 14 },
  statBox: { flex: 1, borderRadius: 12, paddingVertical: 10, alignItems: 'center' },
  statVal: { fontSize: 17, fontWeight: '900' },
  statLbl: { fontSize: 11.5, fontWeight: '600', marginTop: 2 },
  flagshipCard: { borderWidth: 1.5, marginBottom: 8 },
  flagshipHeader: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginBottom: 8 },
  flagshipTag: { paddingHorizontal: 10, paddingVertical: 4, borderRadius: 999 },
  flagshipTitle: { fontSize: 16.5, fontWeight: '800', lineHeight: 23 },
  flagshipDesc: { fontSize: 13, lineHeight: 19, marginTop: 6 },
  grid: { flexDirection: 'row', flexWrap: 'wrap', gap: 10 },
  gridItem: { width: '48.2%', padding: 14 },
  tileIcon: { width: 40, height: 40, borderRadius: 12, alignItems: 'center', justifyContent: 'center', marginBottom: 8 },
  tileTitle: { fontSize: 14.5, fontWeight: '800' },
  tileSub: { fontSize: 12, marginTop: 3, lineHeight: 17 },
});
