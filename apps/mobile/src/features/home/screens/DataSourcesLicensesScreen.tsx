import { Ionicons } from '@expo/vector-icons';
import { useQuery } from '@tanstack/react-query';
import { useRouter } from 'expo-router';
import { Linking, Pressable, StyleSheet, Text, View } from 'react-native';
import {
  SakuraButton,
  SakuraCard,
  SakuraScreen,
  SakuraStateView,
  SectionHeader,
} from '../../../components/SakuraPrimitives';
import { apiRequest } from '../../../lib/api';
import { useSakuraTheme } from '../../../theme/sakuraTheme';

interface DataSourceListItem {
  id: number;
  code: string;
  name: string;
  sourceType: string;
  copyrightHolder: string | null;
  licenseName: string;
  licenseVersion: string | null;
  licenseUrl: string | null;
  sourceUrl: string | null;
  datasetVersion: string | null;
  dataScopeVi: string | null;
  verificationStatus: 'VERIFIED' | 'PENDING_VERIFICATION' | 'RESTRICTED';
  provenanceRecordCount: number;
}

interface LicensesListResponse {
  total: number;
  verifiedCount: number;
  pendingVerificationCount: number;
  aiContentPolicy: {
    title: string;
    summaryVi: string;
    principles: string[];
  };
  sources: DataSourceListItem[];
}

const SOURCE_TYPE_LABELS: Record<string, string> = {
  dictionary: 'Từ điển từ vựng',
  kanji: 'Từ điển Kanji',
  strokes: 'Thứ tự nét SVG',
  sentences: 'Kho câu ví dụ',
  grammar: 'Ngữ pháp JLPT',
  nlp: 'Phân tích ngôn ngữ',
  curated: 'Biên soạn nội bộ',
  media: 'Âm thanh / Media',
};

export default function DataSourcesLicensesScreen() {
  const router = useRouter();
  const theme = useSakuraTheme();

  const { data, isLoading, error, refetch } = useQuery({
    queryKey: ['about-data-sources-licenses'],
    queryFn: () => apiRequest<LicensesListResponse>('/licenses'),
  });

  const openExternal = (url: string | null) => {
    if (!url) return;
    Linking.openURL(url).catch(() => {});
  };

  return (
    <SakuraScreen>
      {/* Top Navigation Back */}
      <View style={styles.topRow}>
        <SakuraButton
          title="Quay lại"
          icon="arrow-back"
          variant="outline"
          onPress={() => (router.canGoBack() ? router.back() : router.replace('/settings'))}
          style={{ paddingVertical: 7, paddingHorizontal: 12 }}
        />
        <Text style={{ fontSize: 12, fontWeight: '800', color: theme.textMuted }}>
          About · Data Attribution
        </Text>
      </View>

      {/* Section A: Introduction */}
      <SakuraCard style={{ marginBottom: 14, borderLeftWidth: 4, borderLeftColor: theme.primary }}>
        <Text style={{ fontSize: 22, fontWeight: '900', color: theme.text }}>
          Data Sources & Licenses
        </Text>
        <Text style={{ fontSize: 13.5, color: theme.textSecondary, marginTop: 6, lineHeight: 20 }}>
          Japanese Learning System sử dụng các bộ dữ liệu ngôn ngữ, từ điển, Kanji, ngữ pháp và ngữ liệu từ nhiều dự án và cộng đồng đóng góp. Chúng tôi tôn trọng quyền tác giả và các điều kiện cấp phép của từng nguồn dữ liệu.
        </Text>
        {data && (
          <View style={styles.statsRow}>
            <View style={[styles.statPill, { backgroundColor: theme.primarySoft }]}>
              <Text style={{ fontSize: 12, fontWeight: '800', color: theme.primary }}>
                📚 {data.total} nguồn dữ liệu
              </Text>
            </View>
            <View style={[styles.statPill, { backgroundColor: theme.successSoft }]}>
              <Text style={{ fontSize: 12, fontWeight: '800', color: theme.success }}>
                ✓ {data.verifiedCount} đã xác minh giấy phép
              </Text>
            </View>
            {data.pendingVerificationCount > 0 && (
              <View style={[styles.statPill, { backgroundColor: '#FEF3C7' }]}>
                <Text style={{ fontSize: 12, fontWeight: '800', color: '#B45309' }}>
                  ⏳ {data.pendingVerificationCount} đang chờ xác minh
                </Text>
              </View>
            )}
          </View>
        )}
      </SakuraCard>

      {/* Section B: 14 Data Sources List */}
      <SectionHeader
        title={`Danh sách nguồn dữ liệu (${data?.total ?? 0})`}
        subtitle="Nhấn 'View License Details' để xem đầy đủ 20 trường bản quyền, nghĩa vụ & lịch sử thay đổi"
      />

      <SakuraStateView
        loading={isLoading}
        error={error ? (error as Error).message : null}
        empty={!isLoading && (data?.sources.length ?? 0) === 0}
        onRetry={() => refetch()}
      >
        {(data?.sources ?? []).map((src) => {
          const isPending = src.verificationStatus !== 'VERIFIED';
          return (
            <SakuraCard key={src.id} style={{ marginBottom: 10, padding: 14 }}>
              <View style={styles.cardHeader}>
                <View style={{ flex: 1 }}>
                  <Text style={{ fontSize: 15.5, fontWeight: '900', color: theme.text }}>
                    {src.name}
                  </Text>
                  <Text style={{ fontSize: 12, color: theme.textMuted, marginTop: 2 }}>
                    Mã nguồn: {src.code} · {SOURCE_TYPE_LABELS[src.sourceType] ?? src.sourceType}
                    {src.provenanceRecordCount > 0 ? ` · ${src.provenanceRecordCount.toLocaleString()} bản ghi truy xuất` : ''}
                  </Text>
                </View>
                <View
                  style={[
                    styles.licenseBadge,
                    { backgroundColor: isPending ? '#FEF3C7' : theme.secondarySoft },
                  ]}
                >
                  <Text
                    style={{
                      fontSize: 11.5,
                      fontWeight: '800',
                      color: isPending ? '#B45309' : theme.secondary,
                    }}
                  >
                    {src.licenseName}
                  </Text>
                </View>
              </View>

              <Text style={{ fontSize: 12.5, color: theme.textSecondary, marginTop: 6 }}>
                <Text style={{ fontWeight: '800' }}>Tác giả / Chủ sở hữu: </Text>
                {src.copyrightHolder || 'Chưa xác minh – Pending Verification'}
              </Text>

              {isPending && (
                <Text style={{ fontSize: 12, fontWeight: '800', color: '#B45309', marginTop: 4 }}>
                  ⚠️ Trạng thái: Chưa xác minh – Pending Verification
                </Text>
              )}

              <View style={styles.cardActions}>
                <SakuraButton
                  title="View License Details"
                  icon="document-text-outline"
                  onPress={() => router.push(`/about/licenses/${src.code}`)}
                  style={{ flex: 1, paddingVertical: 8 }}
                />
                {src.sourceUrl ? (
                  <Pressable
                    onPress={() => openExternal(src.sourceUrl)}
                    style={[styles.extBtn, { borderColor: theme.border, backgroundColor: theme.bg }]}
                  >
                    <Ionicons name="open-outline" size={16} color={theme.primary} />
                    <Text style={{ fontSize: 12.5, fontWeight: '800', color: theme.primary }}>
                      Nguồn gốc
                    </Text>
                  </Pressable>
                ) : null}
              </View>
            </SakuraCard>
          );
        })}
      </SakuraStateView>

      {/* Section D: AI-Generated & AI-Reviewed Content */}
      {data?.aiContentPolicy && (
        <>
          <SectionHeader title={data.aiContentPolicy.title} />
          <SakuraCard style={{ marginBottom: 14, borderLeftWidth: 4, borderLeftColor: theme.secondary }}>
            <Text style={{ fontSize: 13.5, fontWeight: '700', color: theme.text, lineHeight: 20 }}>
              {data.aiContentPolicy.summaryVi}
            </Text>
            <View style={{ marginTop: 10, gap: 6 }}>
              {data.aiContentPolicy.principles.map((p, idx) => (
                <Text key={idx} style={{ fontSize: 12.5, color: theme.textSecondary, lineHeight: 18 }}>
                  • {p}
                </Text>
              ))}
            </View>
          </SakuraCard>
        </>
      )}

      {/* Third-party Notices & Offline Notice */}
      <SectionHeader title="Third-party Notices & Offline Compliance" />
      <SakuraCard style={{ marginBottom: 24 }}>
        <Text style={{ fontSize: 12.5, color: theme.textSecondary, lineHeight: 19 }}>
          • Trang Data Sources & Licenses luôn mở miễn phí cho mọi người dùng (FREE & PRO), không đặt sau paywall.{'\n'}
          • Các gói dữ liệu Offline chứa dữ liệu bên thứ ba luôn bảo toàn thông tin nguồn gốc & thông báo bản quyền tương ứng.{'\n'}
          • Các nguồn đánh dấu "Chưa xác minh – Pending Verification" đang trong quá trình rà soát tài liệu bản quyền gốc và không tự động tuyên bố đã tuân thủ đầy đủ.
        </Text>
      </SakuraCard>
    </SakuraScreen>
  );
}

const styles = StyleSheet.create({
  topRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: 10,
  },
  statsRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 8,
    marginTop: 10,
  },
  statPill: {
    paddingHorizontal: 10,
    paddingVertical: 5,
    borderRadius: 999,
  },
  cardHeader: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    justifyContent: 'space-between',
    gap: 10,
  },
  licenseBadge: {
    paddingHorizontal: 10,
    paddingVertical: 4,
    borderRadius: 999,
  },
  cardActions: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    marginTop: 12,
  },
  extBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    paddingHorizontal: 12,
    paddingVertical: 9,
    borderRadius: 12,
    borderWidth: 1,
  },
});
