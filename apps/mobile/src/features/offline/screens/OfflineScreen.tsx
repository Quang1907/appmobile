import { useQuery } from '@tanstack/react-query';
import { useRouter } from 'expo-router';
import React, { useEffect, useState } from 'react';
import { Platform, StyleSheet, Text, View } from 'react-native';
import { JlptBadge } from '../../../components/PosBadge';
import {
  SakuraButton,
  SakuraCard,
  SakuraScreen,
  SakuraStateView,
  SectionHeader,
} from '../../../components/SakuraPrimitives';
import { apiRequest, syncPendingMutationsNow } from '../../../lib/api';
import {
  offlineDb,
  type DownloadedPackageRecord,
  type OfflineBundleData,
} from '../../../lib/offlineDb';
import { sakuraAlert } from '../../../store/useAlertStore';
import { useAppStore } from '../../../store/useAppStore';
import { useSakuraTheme } from '../../../theme/sakuraTheme';

interface ServerPackage {
  id: number;
  packageCode: string;
  jlptCode: string;
  titleVi: string;
  version: string;
  vocabCount: number;
  kanjiCount: number;
  grammarCount: number;
  sentenceCount: number;
  sizeBytes: number;
  checksumSha256: string;
  isProOnly: boolean;
  canDownload: boolean;
}

function formatBytes(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
}

export default function OfflineManagerScreen() {
  const router = useRouter();
  const theme = useSakuraTheme();
  const accessToken = useAppStore((s) => s.accessToken);

  const [downloaded, setDownloaded] = useState<DownloadedPackageRecord[]>([]);
  const [totalBytes, setTotalBytes] = useState(0);
  const [pendingSyncCount, setPendingSyncCount] = useState(0);
  const [downloadingCode, setDownloadingCode] = useState<string | null>(null);
  const [downloadProgress, setDownloadProgress] = useState(0);
  const [syncing, setSyncing] = useState(false);
  const [notice, setNotice] = useState<string | null>(null);

  const refreshLocalState = async () => {
    const [pkgs, bytes, pending] = await Promise.all([
      offlineDb.listDownloadedPackages(),
      offlineDb.getTotalStorageBytes(),
      offlineDb.listPendingSyncMutations(),
    ]);
    setDownloaded(pkgs);
    setTotalBytes(bytes);
    setPendingSyncCount(pending.length);
  };

  useEffect(() => {
    refreshLocalState();
  }, []);

  const packagesQuery = useQuery({
    queryKey: ['offline-packages', Boolean(accessToken)],
    queryFn: () => apiRequest<{ userPlan: string; packages: ServerPackage[] }>('/offline/packages'),
  });

  const handleDownload = async (pkg: ServerPackage) => {
    if (!pkg.canDownload) {
      sakuraAlert.show({
        tone: 'info',
        badge: 'SAKURA PRO',
        title: `Mở khóa gói Offline JLPT ${pkg.jlptCode}`,
        message: `Gói dữ liệu Offline ${pkg.jlptCode} dành cho thành viên SAKURA PRO. Nâng cấp trong mục Cài đặt để học không cần Internet toàn bộ N5–N1!`,
        primaryLabel: 'Mở Cài đặt nâng cấp',
        secondaryLabel: 'Để sau',
        onConfirm: () => router.push('/settings'),
      });
      return;
    }
    setNotice(null);
    setDownloadingCode(pkg.jlptCode);
    setDownloadProgress(25);
    try {
      const res = await apiRequest<{ sizeBytes: number; bundle: OfflineBundleData }>(
        `/offline/packages/${pkg.jlptCode}/download`
      );
      setDownloadProgress(75);
      await offlineDb.savePackageBundle(
        {
          jlptCode: pkg.jlptCode,
          packageCode: pkg.packageCode,
          titleVi: pkg.titleVi,
          version: pkg.version,
          sizeBytes: res.sizeBytes,
          checksumSha256: pkg.checksumSha256,
          vocabCount: pkg.vocabCount,
          kanjiCount: pkg.kanjiCount,
          grammarCount: pkg.grammarCount,
          downloadedAt: new Date().toISOString(),
        },
        res.bundle
      );
      setDownloadProgress(100);
      await refreshLocalState();
      const targetStorage = Platform.OS === 'web' ? 'IndexedDB (PWA)' : 'SQLite thiết bị';
      const successMsg = `Đã tải thành công gói JLPT ${pkg.jlptCode} (${formatBytes(res.sizeBytes)}) vào ${targetStorage}!`;
      setNotice(`✅ ${successMsg}`);
      sakuraAlert.success(`Tải gói JLPT ${pkg.jlptCode} thành công!`, successMsg, {
        badge: formatBytes(res.sizeBytes),
        details: [
          `🔤 ${pkg.vocabCount} từ vựng & bảng chia thể`,
          `漢 ${pkg.kanjiCount} chữ KanjiVG kèm thứ tự nét`,
          `🧩 ${pkg.grammarCount} mẫu ngữ pháp tương thích`,
          `💬 ${pkg.sentenceCount} câu ví dụ Nhật – Việt`,
        ],
      });
    } catch (e) {
      const msg = (e as Error).message;
      setNotice(`⚠️ ${msg}`);
      sakuraAlert.error(`Không thể tải gói ${pkg.jlptCode}`, msg);
    } finally {
      setDownloadingCode(null);
      setDownloadProgress(0);
    }
  };

  const handleDelete = (jlptCode: string) => {
    sakuraAlert.confirm(
      `Xóa gói Offline JLPT ${jlptCode}?`,
      `Dữ liệu Offline của ${jlptCode} sẽ bị xóa khỏi thiết bị để giải phóng bộ nhớ. Bạn có thể tải lại bất cứ lúc nào khi có mạng.`,
      async () => {
        await offlineDb.deletePackage(jlptCode);
        await refreshLocalState();
        const msg = `Đã xóa gói Offline JLPT ${jlptCode} để giải phóng dung lượng.`;
        setNotice(`🗑️ ${msg}`);
        sakuraAlert.success('Đã xóa gói Offline', msg);
      },
      { destructive: true, primaryLabel: 'Xóa gói', secondaryLabel: 'Hủy' }
    );
  };

  const handleSyncNow = async () => {
    if (!accessToken) {
      sakuraAlert.confirm(
        'Cần đăng nhập để đồng bộ',
        'Đăng nhập tài khoản Sakura để đẩy tiến độ học Offline lên máy chủ và đồng bộ trên iOS, Android, Web.',
        () => router.push('/(auth)/login'),
        { primaryLabel: 'Đăng nhập', secondaryLabel: 'Để sau' }
      );
      return;
    }
    setSyncing(true);
    try {
      const res = await syncPendingMutationsNow();
      await apiRequest('/sync/pull');
      await refreshLocalState();
      const msg = `Đã đẩy ${res.synced} bản ghi tiến độ và tải dữ liệu mới nhất giữa các thiết bị.`;
      setNotice(`🔄 Đồng bộ đa thiết bị thành công! ${msg}`);
      sakuraAlert.success('Đồng bộ hoàn tất!', msg, { badge: `${res.synced} bản ghi` });
    } catch (e) {
      const msg = (e as Error).message;
      setNotice(`⚠️ Lỗi đồng bộ: ${msg}`);
      sakuraAlert.error('Đồng bộ thất bại', msg);
    } finally {
      setSyncing(false);
    }
  };

  const downloadedMap = new Map(downloaded.map((d) => [d.jlptCode, d]));

  return (
    <SakuraScreen>
      {/* Storage & Sync Overview */}
      <SakuraCard>
        <Text style={{ fontSize: 16.5, fontWeight: '900', color: theme.text }}>
          Bộ nhớ Offline ({Platform.OS === 'web' ? 'IndexedDB + PWA' : 'SQLite Nội bộ'})
        </Text>
        <Text style={{ fontSize: 13, color: theme.textSecondary, marginTop: 4 }}>
          Đã tải {downloaded.length}/5 gói JLPT · Dung lượng sử dụng: <Text style={{ fontWeight: '900', color: theme.primary }}>{formatBytes(totalBytes)}</Text>
        </Text>
        <View style={[styles.barTrack, { backgroundColor: theme.bgSoft }]}>
          <View
            style={[
              styles.barFill,
              { backgroundColor: theme.primary, width: `${Math.min(100, Math.max(4, (downloaded.length / 5) * 100))}%` },
            ]}
          />
        </View>

        <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginTop: 14 }}>
          <Text style={{ fontSize: 13, fontWeight: '700', color: theme.textSecondary }}>
            Tiến độ chờ đồng bộ: <Text style={{ color: theme.secondary }}>{pendingSyncCount}</Text>
          </Text>
          <SakuraButton title="Đồng bộ ngay" icon="sync" loading={syncing} onPress={handleSyncNow} style={{ paddingVertical: 8, paddingHorizontal: 14 }} />
        </View>
      </SakuraCard>

      {notice && (
        <SakuraCard style={{ marginTop: 12, backgroundColor: theme.primarySoft, borderColor: theme.primary }}>
          <Text style={{ color: theme.text, fontWeight: '700', fontSize: 13.5 }}>{notice}</Text>
        </SakuraCard>
      )}

      <SectionHeader
        title="Gói dữ liệu Offline JLPT N5–N1"
        subtitle="Gồm đầy đủ Từ vựng, Chia thể, KanjiVG nét viết, Bộ thủ & Ngữ pháp tương thích"
      />

      <SakuraStateView
        loading={packagesQuery.isLoading}
        error={packagesQuery.error ? (packagesQuery.error as Error).message : null}
        onRetry={() => packagesQuery.refetch()}
      >
        {(packagesQuery.data?.packages ?? []).map((pkg) => {
          const local = downloadedMap.get(pkg.jlptCode);
          const isDownloading = downloadingCode === pkg.jlptCode;
          return (
            <SakuraCard key={pkg.packageCode} style={{ marginBottom: 12 }}>
              <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' }}>
                <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
                  <JlptBadge level={pkg.jlptCode} />
                  <Text style={{ fontSize: 13, fontWeight: '800', color: pkg.isProOnly ? theme.secondary : theme.success }}>
                    {pkg.isProOnly ? 'PRO' : 'MIỄN PHÍ'}
                  </Text>
                </View>
                <Text style={{ fontSize: 12, fontWeight: '700', color: theme.textMuted }}>
                  v{pkg.version} · ~{formatBytes(local?.sizeBytes ?? pkg.sizeBytes)}
                </Text>
              </View>

              <Text style={{ fontSize: 15.5, fontWeight: '800', color: theme.text, marginTop: 8 }}>{pkg.titleVi}</Text>
              <Text style={{ fontSize: 12.5, color: theme.textSecondary, marginTop: 4 }}>
                🔤 {pkg.vocabCount} từ · 漢 {pkg.kanjiCount} KanjiVG · 🧩 {pkg.grammarCount} ngữ pháp · 💬 {pkg.sentenceCount} câu
              </Text>

              {isDownloading && (
                <View style={{ marginTop: 10 }}>
                  <Text style={{ fontSize: 12, color: theme.primary, fontWeight: '700', marginBottom: 4 }}>
                    Đang tải xuống gói {pkg.jlptCode}... {downloadProgress}%
                  </Text>
                  <View style={[styles.barTrack, { backgroundColor: theme.bgSoft }]}>
                    <View style={[styles.barFill, { backgroundColor: theme.primary, width: `${downloadProgress}%` }]} />
                  </View>
                </View>
              )}

              <View style={{ flexDirection: 'row', gap: 10, marginTop: 12 }}>
                {local ? (
                  <>
                    <SakuraButton
                      title="Cập nhật lại"
                      icon="refresh"
                      variant="outline"
                      loading={isDownloading}
                      onPress={() => handleDownload(pkg)}
                      style={{ flex: 1, paddingVertical: 9 }}
                    />
                    <SakuraButton
                      title="Xóa gói"
                      icon="trash-outline"
                      variant="danger"
                      onPress={() => handleDelete(pkg.jlptCode)}
                      style={{ flex: 1, paddingVertical: 9 }}
                    />
                  </>
                ) : (
                  <SakuraButton
                    title={pkg.canDownload ? `Tải gói ${pkg.jlptCode} Offline` : `Mở khóa ${pkg.jlptCode} (PRO)`}
                    icon={pkg.canDownload ? 'cloud-download' : 'lock-closed'}
                    variant={pkg.canDownload ? 'primary' : 'secondary'}
                    loading={isDownloading}
                    onPress={() => handleDownload(pkg)}
                    style={{ flex: 1, paddingVertical: 9 }}
                  />
                )}
              </View>
            </SakuraCard>
          );
        })}
      </SakuraStateView>
    </SakuraScreen>
  );
}

const styles = StyleSheet.create({
  barTrack: { height: 8, borderRadius: 4, overflow: 'hidden', marginTop: 8 },
  barFill: { height: '100%', borderRadius: 4 },
});
