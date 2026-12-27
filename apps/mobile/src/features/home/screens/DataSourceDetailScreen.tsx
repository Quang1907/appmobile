import { useQuery } from '@tanstack/react-query';
import { useLocalSearchParams, useRouter } from 'expo-router';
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

const PENDING_TEXT = 'Chưa xác minh – Pending Verification';

function fmtBool(v: boolean | null | undefined): string {
  if (v === null || v === undefined) return PENDING_TEXT;
  return v ? 'Có (Bắt buộc / Được phép)' : 'Không';
}

interface SourceDetailResp {
  source: {
    id: number;
    code: string;
    name: string;
    sourceType: string;
    copyrightHolder: string | null;
    licenseName: string;
    licenseVersion: string | null;
    licenseUrl: string | null;
    sourceUrl: string | null;
    repositoryUrl: string | null;
    datasetVersion: string | null;
    importDate: string | null;
    lastUpdated: string | null;
    dataScopeVi: string | null;
    isModified: boolean;
    modificationDescription: string | null;
    attributionText: string;
    verificationStatus: 'VERIFIED' | 'PENDING_VERIFICATION' | 'RESTRICTED';
    provenanceRecordCount: number;
    obligations: {
      requiresAttribution: boolean;
      requiresAuthorCredit: boolean;
      requiresLicenseNotice: boolean;
      requiresShareAlike: boolean;
      requiresChangeNotice: boolean;
      allowsCommercialUse: boolean | null;
      allowsModification: boolean | null;
      allowsRedistribution: boolean | null;
      obligationNotes: string;
    } | null;
    notices?: Array<{ id: number; noticeType: string; noticeContent: string; noticeLanguage: string }>;
    changeHistory?: Array<{ id: number; originalVersion: string | null; newVersion: string; changeDescription: string; changedAt: string | null }>;
    provenanceByEntity?: Array<{ entityType: string; count: number }>;
  };
}

export default function DataSourceDetailScreen() {
  const { code } = useLocalSearchParams<{ code: string }>();
  const router = useRouter();
  const theme = useSakuraTheme();

  const { data, isLoading, error, refetch } = useQuery({
    queryKey: ['about-license-detail', code],
    enabled: Boolean(code),
    queryFn: () => apiRequest<SourceDetailResp>(`/licenses/${code}`),
  });

  const s = data?.source;
  const openUrl = (u: string | null) => {
    if (u) Linking.openURL(u).catch(() => {});
  };

  const renderField = (label: string, value: string | null | undefined, linkUrl?: string | null) => (
    <View style={[styles.fieldRow, { borderBottomColor: theme.border }]}>
      <Text style={[styles.fieldLabel, { color: theme.textMuted }]}>{label}</Text>
      {linkUrl ? (
        <Pressable onPress={() => openUrl(linkUrl)} style={{ flex: 1 }}>
          <Text style={{ fontSize: 13.5, fontWeight: '700', color: theme.primary, textDecorationLine: 'underline' }}>
            {value || PENDING_TEXT}
          </Text>
        </Pressable>
      ) : (
        <Text style={{ flex: 1, fontSize: 13.5, fontWeight: '600', color: theme.text }}>
          {value && value.trim() ? value : PENDING_TEXT}
        </Text>
      )}
    </View>
  );

  return (
    <SakuraScreen>
      <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', marginBottom: 10 }}>
        <SakuraButton
          title="Danh sách nguồn"
          icon="arrow-back"
          variant="outline"
          onPress={() => (router.canGoBack() ? router.back() : router.replace('/about/licenses'))}
          style={{ paddingVertical: 7, paddingHorizontal: 12 }}
        />
        <Text style={{ fontSize: 12, fontWeight: '800', color: theme.textMuted }}>
          License Compliance Detail
        </Text>
      </View>

      <SakuraStateView
        loading={isLoading}
        error={error ? (error as Error).message : null}
        empty={!isLoading && !s}
        onRetry={() => refetch()}
      >
        {s && (
          <>
            <SakuraCard style={{ marginBottom: 12, borderLeftWidth: 4, borderLeftColor: s.verificationStatus === 'VERIFIED' ? theme.success : '#D97706' }}>
              <Text style={{ fontSize: 19, fontWeight: '900', color: theme.text }}>{s.name}</Text>
              <Text style={{ fontSize: 12.5, fontWeight: '800', color: s.verificationStatus === 'VERIFIED' ? theme.success : '#B45309', marginTop: 4 }}>
                Trạng thái xác minh: {s.verificationStatus === 'VERIFIED' ? 'Đã xác minh tài liệu giấy phép gốc (VERIFIED)' : PENDING_TEXT}
              </Text>
            </SakuraCard>

            <SectionHeader title="1. Thông tin bộ dữ liệu & Giấy phép (20 trường chuẩn)" />
            <SakuraCard style={{ marginBottom: 12 }}>
              {renderField('1. Tên bộ dữ liệu', s.name)}
              {renderField('2. Mã nguồn hệ thống', s.code)}
              {renderField('3. Tác giả / Tổ chức sở hữu', s.copyrightHolder)}
              {renderField('4. Tên giấy phép', s.licenseName)}
              {renderField('5. Phiên bản giấy phép', s.licenseVersion)}
              {renderField('6. Link giấy phép chính thức', s.licenseUrl, s.licenseUrl)}
              {renderField('7. Website dự án gốc', s.sourceUrl, s.sourceUrl)}
              {renderField('8. Repository / Nơi tải dữ liệu', s.repositoryUrl, s.repositoryUrl)}
              {renderField('9. Phiên bản dataset đã import', s.datasetVersion)}
              {renderField('10. Ngày import', s.importDate)}
              {renderField('11. Ngày cập nhật gần nhất', s.lastUpdated)}
              {renderField('12. Loại dữ liệu sử dụng', s.sourceType)}
              {renderField('13. Phạm vi dữ liệu đã sử dụng', s.dataScopeVi)}
              {renderField('14. Có chỉnh sửa dữ liệu không', s.isModified ? 'Có chỉnh sửa / chuẩn hóa' : 'Không chỉnh sửa')}
              {renderField('15. Mô tả thay đổi', s.modificationDescription)}
            </SakuraCard>

            <SectionHeader title="2. Nghĩa vụ giấy phép & Quyền sử dụng" />
            <SakuraCard style={{ marginBottom: 12 }}>
              {renderField('16. Nghĩa vụ Attribution (Ghi công)', fmtBool(s.obligations?.requiresAttribution))}
              {renderField('17. Nghĩa vụ ShareAlike', fmtBool(s.obligations?.requiresShareAlike))}
              {renderField('18. Giữ Copyright / License Notices', fmtBool(s.obligations?.requiresLicenseNotice))}
              {renderField('19. Quyền sử dụng thương mại', fmtBool(s.obligations?.allowsCommercialUse))}
              {renderField('20. Quyền phân phối lại', fmtBool(s.obligations?.allowsRedistribution))}
              {s.obligations?.obligationNotes ? (
                <Text style={{ fontSize: 12.5, color: theme.textSecondary, marginTop: 10, lineHeight: 19 }}>
                  📌 {s.obligations.obligationNotes}
                </Text>
              ) : null}
            </SakuraCard>

            {(s.notices?.length ?? 0) > 0 && (
              <>
                <SectionHeader title="3. Thông báo bản quyền (Copyright & Attribution Notice)" />
                <SakuraCard style={{ marginBottom: 12 }}>
                  {s.notices!.map((n) => (
                    <Text key={n.id} style={{ fontSize: 12.5, color: theme.text, lineHeight: 19 }}>
                      {n.noticeContent}
                    </Text>
                  ))}
                </SakuraCard>
              </>
            )}

            {(s.provenanceByEntity?.length ?? 0) > 0 && (
              <>
                <SectionHeader title={`4. Truy xuất bản ghi trong Database (${s.provenanceRecordCount.toLocaleString()})`} />
                <SakuraCard style={{ marginBottom: 24 }}>
                  {s.provenanceByEntity!.map((p) => (
                    <Text key={p.entityType} style={{ fontSize: 13, color: theme.textSecondary, marginBottom: 4 }}>
                      • {p.entityType}: <Text style={{ fontWeight: '800', color: theme.text }}>{p.count.toLocaleString()}</Text> bản ghi
                    </Text>
                  ))}
                </SakuraCard>
              </>
            )}
          </>
        )}
      </SakuraStateView>
    </SakuraScreen>
  );
}

const styles = StyleSheet.create({
  fieldRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    paddingVertical: 8,
    borderBottomWidth: StyleSheet.hairlineWidth,
    gap: 8,
  },
  fieldLabel: {
    width: 175,
    fontSize: 12.5,
    fontWeight: '800',
  },
});
