import { Ionicons } from "@expo/vector-icons";
import { useQuery } from "@tanstack/react-query";
import { useRouter } from "expo-router";
import React, { useCallback, useEffect, useState } from "react";
import {
  Pressable,
  StyleSheet,
  Switch,
  Text,
  View,
} from "react-native";
import {
  SakuraButton,
  SakuraCard,
  SakuraChip,
  SakuraScreen,
  SectionHeader,
} from "../../../components/SakuraPrimitives";
import { apiRequest } from "../../../lib/api";
import {
  getAvailableJapaneseVoices,
  speakJapanese,
  type JapaneseVoiceOption,
} from "../../../lib/speech";
import { sakuraAlert } from "../../../store/useAlertStore";
import { useAppStore } from "../../../store/useAppStore";
import { useSakuraTheme } from "../../../theme/sakuraTheme";

export default function SettingsScreen() {
  const router = useRouter();
  const theme = useSakuraTheme();
  const user = useAppStore((s) => s.user);
  const accessToken = useAppStore((s) => s.accessToken);
  const settings = useAppStore((s) => s.settings);
  const updateSettings = useAppStore((s) => s.updateSettings);
  const updateUser = useAppStore((s) => s.updateUser);
  const logout = useAppStore((s) => s.logout);

  const [statusMsg, setStatusMsg] = useState<string | null>(null);
  const [upgrading, setUpgrading] = useState(false);
  const [voices, setVoices] = useState<JapaneseVoiceOption[]>([]);
  const [loadingVoices, setLoadingVoices] = useState(false);

  const loadVoices = useCallback(async (showHintIfEmpty = false) => {
    setLoadingVoices(true);
    try {
      const list = await getAvailableJapaneseVoices();
      setVoices(list);
      if (showHintIfEmpty && list.length === 0) {
        sakuraAlert.info(
          "Đang dùng giọng Nhật mặc định",
          "Thiết bị hiện dùng bộ phát âm tiếng Nhật mặc định (ja-JP). Bạn có thể cài thêm giọng Nhật chất lượng cao trong phần Cài đặt Trợ năng / Chuyển văn bản thành giọng nói của iOS hoặc Android."
        );
      }
    } finally {
      setLoadingVoices(false);
    }
  }, []);

  useEffect(() => {
    loadVoices();
  }, [loadVoices]);

  const devicesQuery = useQuery({
    queryKey: ["user-devices", Boolean(accessToken)],
    enabled: Boolean(accessToken),
    queryFn: () =>
      apiRequest<{
        devices: Array<{
          id: number;
          device_uid: string;
          device_name: string;
          platform: string;
          last_active_at: string;
        }>;
      }>("/auth/devices"),
  });

  const persistSetting = (patch: Partial<typeof settings>) => {
    updateSettings(patch);
    if (accessToken) {
      apiRequest("/auth/settings", { method: "PUT", body: patch }).catch(
        () => {},
      );
    }
  };

  const togglePlan = async (targetPlan: "FREE" | "PRO") => {
    if (!accessToken) {
      sakuraAlert.confirm(
        "Cần đăng nhập tài khoản",
        "Hãy đăng nhập để thay đổi gói dịch vụ SAKURA FREE / PRO và đồng bộ quyền lợi trên mọi thiết bị.",
        () => router.push("/(auth)/login"),
        { primaryLabel: "Đăng nhập ngay", secondaryLabel: "Để sau" }
      );
      return;
    }
    sakuraAlert.confirm(
      targetPlan === "PRO" ? "Nâng cấp lên SAKURA PRO?" : "Chuyển về gói SAKURA FREE?",
      targetPlan === "PRO"
        ? "Mở khóa toàn bộ gói Offline JLPT N5–N1, 250 lượt AI Teacher mỗi ngày và luyện phát âm nâng cao."
        : "Tài khoản sẽ chuyển về gói FREE (Offline N5 và 15 lượt AI Teacher/ngày). Tiến độ học của bạn vẫn được giữ nguyên.",
      async () => {
        setUpgrading(true);
        try {
          const res = await apiRequest<{ plan: "FREE" | "PRO"; message: string }>(
            "/auth/subscription/upgrade",
            {
              method: "POST",
              body: { plan: targetPlan },
            },
          );
          updateUser({ plan: res.plan });
          setStatusMsg(res.message);
          sakuraAlert.success(
            res.plan === "PRO" ? "Chào mừng thành viên PRO!" : "Đã cập nhật gói dịch vụ",
            res.message,
            { badge: `SAKURA ${res.plan}` }
          );
        } catch (e) {
          sakuraAlert.error("Không thể cập nhật gói dịch vụ", (e as Error).message);
        } finally {
          setUpgrading(false);
        }
      },
      {
        primaryLabel: targetPlan === "PRO" ? "Nâng cấp PRO" : "Chuyển về FREE",
        secondaryLabel: "Hủy",
      }
    );
  };

  const revokeDevice = (deviceId: number, deviceName?: string) => {
    sakuraAlert.confirm(
      "Gỡ thiết bị liên kết?",
      `Thiết bị "${deviceName || `#${deviceId}`}" sẽ bị ngắt kết nối đồng bộ khỏi tài khoản Sakura của bạn.`,
      async () => {
        try {
          await apiRequest(`/auth/devices/${deviceId}`, { method: "DELETE" });
          await devicesQuery.refetch();
          sakuraAlert.success("Đã gỡ thiết bị", "Thiết bị đã được xóa khỏi danh sách đồng bộ.");
        } catch (e) {
          sakuraAlert.error("Không thể gỡ thiết bị", (e as Error).message);
        }
      },
      { destructive: true, primaryLabel: "Gỡ thiết bị", secondaryLabel: "Hủy" }
    );
  };

  const handleLogoutConfirm = () => {
    sakuraAlert.confirm(
      "Đăng xuất khỏi Sakura Japanese?",
      "Tiến độ đã đồng bộ trên máy chủ vẫn được giữ an toàn. Bạn có chắc muốn đăng xuất trên thiết bị này không?",
      () => {
        logout();
        router.replace("/(auth)/login");
      },
      { destructive: true, primaryLabel: "Đăng xuất", secondaryLabel: "Ở lại" }
    );
  };

  return (
    <SakuraScreen>
      {statusMsg && (
        <SakuraCard
          style={{
            marginBottom: 12,
            backgroundColor: theme.successSoft,
            borderColor: theme.success,
          }}
        >
          <Text style={{ color: theme.text, fontWeight: "700" }}>
            ✅ {statusMsg}
          </Text>
        </SakuraCard>
      )}

      {/* Account & FREE / PRO Plan */}
      <SectionHeader title="Tài khoản & Gói dịch vụ" />
      <SakuraCard>
        {user ? (
          <>
            <Text
              style={{ fontSize: 18, fontWeight: "900", color: theme.text }}
            >
              {user.displayName}
            </Text>
            <Text style={{ fontSize: 13.5, color: theme.textSecondary }}>
              {user.email} · Vai trò: {user.role.toUpperCase()}
            </Text>
            <View
              style={[
                styles.planBox,
                {
                  backgroundColor:
                    user.plan === "PRO"
                      ? theme.secondarySoft
                      : theme.primarySoft,
                },
              ]}
            >
              <Text
                style={{
                  fontSize: 15,
                  fontWeight: "900",
                  color: user.plan === "PRO" ? theme.secondary : theme.primary,
                }}
              >
                Gói hiện tại: SAKURA {user.plan}
              </Text>
              <Text
                style={{
                  fontSize: 12.5,
                  color: theme.textSecondary,
                  marginTop: 4,
                }}
              >
                {user.plan === "PRO"
                  ? "Đã mở khóa toàn bộ gói Offline N5–N1, 250 lượt AI Teacher/ngày và luyện phát âm nâng cao."
                  : "Gói FREE bao gồm học cơ bản N5–N1, gói Offline N5 và 15 lượt AI Teacher/ngày."}
              </Text>
            </View>
            <View style={{ flexDirection: "row", gap: 10, marginTop: 12 }}>
              {user.plan === "FREE" ? (
                <SakuraButton
                  title="Nâng cấp SAKURA PRO"
                  icon="diamond"
                  loading={upgrading}
                  onPress={() => togglePlan("PRO")}
                  style={{ flex: 1 }}
                />
              ) : (
                <SakuraButton
                  title="Chuyển về FREE"
                  variant="outline"
                  loading={upgrading}
                  onPress={() => togglePlan("FREE")}
                  style={{ flex: 1 }}
                />
              )}
              <SakuraButton
                title="Đăng xuất"
                icon="log-out-outline"
                variant="danger"
                onPress={handleLogoutConfirm}
                style={{ flex: 1 }}
              />
            </View>
          </>
        ) : (
          <View style={{ gap: 10 }}>
            <Text style={{ color: theme.textSecondary }}>
              Bạn đang dùng ở chế độ khách. Đăng nhập để đồng bộ tiến độ giữa
              iOS, Android và Web.
            </Text>
            <SakuraButton
              title="Đăng nhập / Đăng ký"
              icon="log-in"
              onPress={() => router.push("/(auth)/login")}
            />
          </View>
        )}
      </SakuraCard>

      {/* Theme & Sakura Animations */}
      <SectionHeader title="Giao diện Sakura & Hiệu ứng" />
      <SakuraCard>
        <Text
          style={{
            fontSize: 13.5,
            fontWeight: "700",
            color: theme.text,
            marginBottom: 8,
          }}
        >
          Chế độ hiển thị (Light / Dark Mode):
        </Text>
        <View style={{ flexDirection: "row", flexWrap: "wrap" }}>
          {[
            { k: "light", l: "☀️ Light Mode (Sakura Pastel)" },
            { k: "dark", l: "🌙 Dark Mode (Đêm Hoa Đào)" },
            { k: "system", l: "📱 Theo hệ thống" },
          ].map((m) => (
            <SakuraChip
              key={m.k}
              label={m.l}
              active={settings.themeMode === m.k}
              onPress={() =>
                persistSetting({
                  themeMode: m.k as "light" | "dark" | "system",
                })
              }
            />
          ))}
        </View>

        <View style={styles.switchRow}>
          <View style={{ flex: 1 }}>
            <Text
              style={{ fontSize: 14, fontWeight: "700", color: theme.text }}
            >
              Hiệu ứng cánh hoa anh đào bay
            </Text>
            <Text style={{ fontSize: 12, color: theme.textMuted }}>
              Tắt nếu muốn tối ưu tối đa độ tập trung khi đọc dài
            </Text>
          </View>
          <Switch
            value={settings.enableSakuraAnimation}
            onValueChange={(v) => persistSetting({ enableSakuraAnimation: v })}
            trackColor={{ true: theme.primary }}
          />
        </View>

        <Text
          style={{
            fontSize: 13.5,
            fontWeight: "700",
            color: theme.text,
            marginTop: 12,
            marginBottom: 6,
          }}
        >
          Tốc độ đọc phát âm mặc định:
        </Text>
        <View style={{ flexDirection: "row", flexWrap: "wrap" }}>
          {[0.7, 0.85, 1.0, 1.15].map((sp) => (
            <SakuraChip
              key={sp}
              label={`${sp}x`}
              color={theme.secondary}
              active={Math.abs(settings.audioSpeed - sp) < 0.05}
              onPress={() => persistSetting({ audioSpeed: sp })}
            />
          ))}
        </View>

        <View
          style={{
            flexDirection: "row",
            justifyContent: "space-between",
            alignItems: "center",
            marginTop: 14,
            marginBottom: 6,
          }}
        >
          <Text
            style={{ fontSize: 13.5, fontWeight: "700", color: theme.text }}
          >
            Giọng đọc tiếng Nhật ({voices.length} giọng có sẵn):
          </Text>
          <Pressable
            onPress={() => loadVoices(true)}
            style={{ flexDirection: "row", alignItems: "center", gap: 4 }}
          >
            <Ionicons name="refresh" size={14} color={theme.primary} />
            <Text
              style={{ fontSize: 12, fontWeight: "700", color: theme.primary }}
            >
              {loadingVoices ? "Đang tải..." : "Tải lại"}
            </Text>
          </Pressable>
        </View>

        <View style={{ gap: 6 }}>
          <Pressable
            onPress={() => {
              persistSetting({ audioVoiceId: null });
              speakJapanese("こんにちは！桜ジャパニーズへようこそ。", {
                voiceId: null,
                rate: settings.audioSpeed,
              });
            }}
            style={[
              styles.voiceRow,
              {
                backgroundColor: !settings.audioVoiceId
                  ? theme.primarySoft
                  : theme.cardElevated,
                borderColor: !settings.audioVoiceId
                  ? theme.primary
                  : theme.border,
              },
            ]}
          >
            <View style={{ flex: 1 }}>
              <Text
                style={{ fontSize: 13.5, fontWeight: "800", color: theme.text }}
              >
                🌸 Tự động (Giọng Nhật mặc định hệ thống)
              </Text>
              <Text style={{ fontSize: 11.5, color: theme.textMuted }}>
                Tự chọn giọng ja-JP tốt nhất trên thiết bị / trình duyệt
              </Text>
            </View>
            {!settings.audioVoiceId && (
              <Ionicons
                name="checkmark-circle"
                size={18}
                color={theme.primary}
              />
            )}
          </Pressable>

          {voices.map((v) => {
            const active = settings.audioVoiceId === v.id;
            return (
              <View
                key={v.id}
                style={[
                  styles.voiceRow,
                  {
                    backgroundColor: active
                      ? theme.primarySoft
                      : theme.cardElevated,
                    borderColor: active ? theme.primary : theme.border,
                  },
                ]}
              >
                <Pressable
                  onPress={() => {
                    persistSetting({ audioVoiceId: v.id });
                    speakJapanese(
                      "こんにちは！桜ジャパニーズで楽しく勉強しましょう。",
                      {
                        voiceId: v.id,
                        rate: settings.audioSpeed,
                      },
                    );
                  }}
                  style={{ flex: 1 }}
                >
                  <Text
                    style={{
                      fontSize: 13.5,
                      fontWeight: "800",
                      color: active ? theme.primaryDark : theme.text,
                    }}
                  >
                    {v.name}
                  </Text>
                  <Text style={{ fontSize: 11.5, color: theme.textMuted }}>
                    {v.lang}
                    {v.quality ? ` · ${v.quality}` : ""}
                  </Text>
                </Pressable>
                <Pressable
                  onPress={() =>
                    speakJapanese("こんにちは！桜ジャパニーズへようこそ。", {
                      voiceId: v.id,
                      rate: settings.audioSpeed,
                    })
                  }
                  style={[
                    styles.previewVoiceBtn,
                    {
                      backgroundColor: theme.secondarySoft,
                      borderColor: theme.secondary,
                    },
                  ]}
                >
                  <Ionicons
                    name="volume-high"
                    size={14}
                    color={theme.secondary}
                  />
                  <Text
                    style={{
                      fontSize: 11.5,
                      fontWeight: "800",
                      color: theme.secondary,
                      marginLeft: 4,
                    }}
                  >
                    Nghe thử
                  </Text>
                </Pressable>
                {active && (
                  <Ionicons
                    name="checkmark-circle"
                    size={18}
                    color={theme.primary}
                    style={{ marginLeft: 6 }}
                  />
                )}
              </View>
            );
          })}

          {!loadingVoices && voices.length === 0 && (
            <Text
              style={{ fontSize: 12, color: theme.textMuted, marginTop: 2 }}
            >
              Thiết bị đang dùng giọng đọc tiếng Nhật mặc định (ja-JP). Bạn có
              thể cài thêm giọng Nhật trong Cài đặt Trợ năng / TTS của iOS hoặc
              Android.
            </Text>
          )}
        </View>
      </SakuraCard>

      {/* Offline Shortcut */}
      <SectionHeader title="Dữ liệu Offline & Thiết bị đồng bộ" />
      <SakuraCard>
        <SakuraButton
          title="Mở Trình quản lý tải Offline N5–N1 & Đồng bộ"
          icon="cloud-download"
          onPress={() => router.push("/offline")}
        />

        {(devicesQuery.data?.devices ?? []).length > 0 && (
          <View style={{ marginTop: 14 }}>
            <Text
              style={{
                fontSize: 13,
                fontWeight: "800",
                color: theme.textSecondary,
                marginBottom: 8,
              }}
            >
              Thiết bị đang liên kết tài khoản:
            </Text>
            {devicesQuery.data!.devices.map((d) => (
              <View
                key={d.id}
                style={[styles.devRow, { borderColor: theme.border }]}
              >
                <View style={{ flex: 1 }}>
                  <Text
                    style={{
                      fontSize: 14,
                      fontWeight: "800",
                      color: theme.text,
                    }}
                  >
                    {d.device_name} ({d.platform.toUpperCase()})
                  </Text>
                  <Text style={{ fontSize: 11.5, color: theme.textMuted }}>
                    UID: {d.device_uid}
                  </Text>
                </View>
                <SakuraButton
                  title="Gỡ"
                  variant="ghost"
                  onPress={() => revokeDevice(d.id, d.device_name)}
                  style={{ paddingVertical: 5, paddingHorizontal: 10 }}
                />
              </View>
            ))}
          </View>
        )}
      </SakuraCard>

      {/* Community Feedback & Unified Search Shortcuts */}
      <SectionHeader title="Hiển thị nội dung học & Bài đọc hiểu" />
      <SakuraCard>
        <Text style={{ fontSize: 12.5, color: theme.textSecondary, marginBottom: 4, lineHeight: 18 }}>
          Tùy chỉnh hiển thị phụ đề Hiragana, bản dịch Tiếng Việt, Romaji và Hán Việt cho Từ vựng, Ngữ pháp và Câu hỏi / Đáp án Đọc hiểu:
        </Text>
        <View style={styles.switchRow}>
          <View style={{ flex: 1, paddingRight: 10 }}>
            <Text style={{ fontSize: 14, fontWeight: "700", color: theme.text }}>
              あ Hiển thị Hiragana (Furigana)
            </Text>
            <Text style={{ fontSize: 12, color: theme.textMuted }}>
              Hiện phiên âm Hiragana dưới đoạn văn, câu hỏi & đáp án bài đọc hiểu
            </Text>
          </View>
          <Switch
            value={settings.showHiragana}
            onValueChange={(v) => persistSetting({ showHiragana: v })}
            trackColor={{ true: theme.primary }}
          />
        </View>

        <View style={styles.switchRow}>
          <View style={{ flex: 1, paddingRight: 10 }}>
            <Text style={{ fontSize: 14, fontWeight: "700", color: theme.text }}>
              🇻🇳 Hiển thị dịch Tiếng Việt
            </Text>
            <Text style={{ fontSize: 12, color: theme.textMuted }}>
              Hiện nghĩa tiếng Việt dưới bài đọc, câu hỏi & danh sách đáp án (tắt để luyện đọc thuần tiếng Nhật)
            </Text>
          </View>
          <Switch
            value={settings.showMeaningVi}
            onValueChange={(v) => persistSetting({ showMeaningVi: v })}
            trackColor={{ true: theme.primary }}
          />
        </View>

        <View style={styles.switchRow}>
          <View style={{ flex: 1, paddingRight: 10 }}>
            <Text style={{ fontSize: 14, fontWeight: "700", color: theme.text }}>
              Aa Hiển thị Romaji
            </Text>
            <Text style={{ fontSize: 12, color: theme.textMuted }}>
              Hiện phiên âm Latin cho người mới bắt đầu
            </Text>
          </View>
          <Switch
            value={settings.showRomaji}
            onValueChange={(v) => persistSetting({ showRomaji: v })}
            trackColor={{ true: theme.primary }}
          />
        </View>

        <View style={styles.switchRow}>
          <View style={{ flex: 1, paddingRight: 10 }}>
            <Text style={{ fontSize: 14, fontWeight: "700", color: theme.text }}>
              漢 Hiển thị Hán Việt
            </Text>
            <Text style={{ fontSize: 12, color: theme.textMuted }}>
              Hiện âm Hán Việt cho Từ vựng và chữ Kanji
            </Text>
          </View>
          <Switch
            value={settings.showHanViet}
            onValueChange={(v) => persistSetting({ showHanViet: v })}
            trackColor={{ true: theme.primary }}
          />
        </View>
      </SakuraCard>

      <SectionHeader title="Góp ý, Báo lỗi & Tra cứu nhanh" />
      <SakuraCard>
        <Text style={{ fontSize: 13, color: theme.textSecondary, lineHeight: 19, marginBottom: 12 }}>
          Gửi góp ý cải thiện nội dung từ vựng, Kanji, ngữ pháp, báo lỗi kỹ thuật hoặc theo dõi phản hồi từ Sakura Team.
        </Text>
        <View style={{ flexDirection: 'row', gap: 10 }}>
          <SakuraButton
            title="Gửi góp ý / Báo lỗi"
            icon="chatbox-ellipses"
            onPress={() => router.push('/feedback')}
            style={{ flex: 1, paddingVertical: 9 }}
          />
          <SakuraButton
            title="Tìm kiếm tổng hợp"
            icon="search"
            variant="outline"
            onPress={() => router.push('/search')}
            style={{ flex: 1, paddingVertical: 9 }}
          />
        </View>
      </SakuraCard>

      {/* About → Data Sources & Licenses (Public, Free & Pro) */}
      <SectionHeader title="About · Nguồn dữ liệu & Giấy phép" />
      <SakuraCard style={{ marginBottom: 14 }}>
        <Text style={{ fontSize: 13, color: theme.textSecondary, marginBottom: 10 }}>
          Công khai 14 nguồn dữ liệu tiếng Nhật, thông báo bản quyền, chính sách nội dung AI và điều khoản sử dụng.
        </Text>
        <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 10 }}>
          <SakuraButton
            title="Data Sources & Licenses"
            icon="document-text-outline"
            onPress={() => router.push('/about/licenses')}
            style={{ flex: 1, minWidth: 160, paddingVertical: 9 }}
          />
          <SakuraButton
            title="Privacy & Terms"
            icon="shield-checkmark-outline"
            variant="outline"
            onPress={() => router.push('/legal')}
            style={{ flex: 1, minWidth: 140, paddingVertical: 9 }}
          />
        </View>
      </SakuraCard>

      {/* Open-Source Data Attribution & Licenses */}
      {/* <SectionHeader title="Pháp lý, Quản trị & Bản quyền dữ liệu" />
      <SakuraCard>
        <View style={{ flexDirection: 'row', gap: 10, marginBottom: 14 }}>
          <SakuraButton
            title="Quyền riêng tư & Điều khoản"
            icon="shield-checkmark-outline"
            variant="outline"
            onPress={() => router.push('/legal')}
            style={{ flex: 1, paddingVertical: 9 }}
          />
          {user?.role === 'admin' && (
            <SakuraButton
              title="Bảng quản trị Admin"
              icon="construct"
              variant="secondary"
              onPress={() => router.push('/admin')}
              style={{ flex: 1, paddingVertical: 9 }}
            />
          )}
        </View>

        {(metaQuery.data?.dataSources ?? []).map((ds) => (
          <View key={ds.code} style={{ marginBottom: 10 }}>
            <Text style={{ fontSize: 13.5, fontWeight: '800', color: theme.text }}>
              {ds.name} · <Text style={{ color: theme.primary }}>{ds.license_name}</Text>
            </Text>
            <Text style={{ fontSize: 12, color: theme.textSecondary, marginTop: 2 }}>{ds.attribution_text}</Text>
          </View>
        ))}

        {user && user.role !== 'admin' && (
          <View style={{ marginTop: 14, paddingTop: 14, borderTopWidth: 1, borderTopColor: theme.border }}>
            {!showDeleteBox ? (
              <SakuraButton
                title="Xóa tài khoản & toàn bộ dữ liệu vĩnh viễn"
                icon="trash-outline"
                variant="ghost"
                onPress={() => setShowDeleteBox(true)}
              />
            ) : (
              <View style={{ gap: 8 }}>
                <Text style={{ fontSize: 13, fontWeight: '700', color: theme.danger }}>
                  ⚠️ Hành động này sẽ xóa vĩnh viễn tài khoản và toàn bộ tiến độ học tập. Nhập mật khẩu để xác nhận:
                </Text>
                <TextInput
                  value={deletePassword}
                  onChangeText={setDeletePassword}
                  secureTextEntry
                  placeholder="Nhập mật khẩu hiện tại"
                  placeholderTextColor={theme.textMuted}
                  style={{
                    borderWidth: 1.5,
                    borderColor: theme.danger,
                    borderRadius: 12,
                    paddingHorizontal: 12,
                    paddingVertical: 10,
                    color: theme.text,
                    backgroundColor: theme.inputBg,
                  }}
                />
                <View style={{ flexDirection: 'row', gap: 10 }}>
                  <SakuraButton title="Hủy" variant="outline" onPress={() => setShowDeleteBox(false)} style={{ flex: 1 }} />
                  <SakuraButton title="Xóa vĩnh viễn" variant="danger" loading={deleting} onPress={handleDeleteAccount} style={{ flex: 1 }} />
                </View>
              </View>
            )}
          </View>
        )}
      </SakuraCard> */}
    </SakuraScreen>
  );
}

const styles = StyleSheet.create({
  planBox: { padding: 12, borderRadius: 12, marginTop: 10 },
  switchRow: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    marginTop: 14,
  },
  devRow: {
    flexDirection: "row",
    alignItems: "center",
    paddingVertical: 8,
    borderBottomWidth: 1,
  },
  voiceRow: {
    flexDirection: "row",
    alignItems: "center",
    paddingHorizontal: 11,
    paddingVertical: 9,
    borderRadius: 12,
    borderWidth: 1.5,
  },
  previewVoiceBtn: {
    flexDirection: "row",
    alignItems: "center",
    paddingHorizontal: 9,
    paddingVertical: 5,
    borderRadius: 999,
    borderWidth: 1,
  },
});
