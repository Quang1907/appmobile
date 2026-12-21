import type { JlptCode } from '@sakura/shared';
import { useRouter } from 'expo-router';
import React, { useState } from 'react';
import { Platform, StyleSheet, Text, TextInput, View } from 'react-native';
import { ChibiMascot } from '../../src/components/ChibiMascot';
import { SakuraButton, SakuraCard, SakuraChip, SakuraScreen } from '../../src/components/SakuraPrimitives';
import { apiRequest } from '../../src/services/api';
import { sakuraAlert } from '../../src/store/useAlertStore';
import { useAppStore, type AppSettings, type UserProfile } from '../../src/store/useAppStore';
import { useSakuraTheme } from '../../src/theme/sakuraTheme';

export default function RegisterScreen() {
  const router = useRouter();
  const theme = useSakuraTheme();
  const setSession = useAppStore((s) => s.setSession);

  const [displayName, setDisplayName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [targetJlpt, setTargetJlpt] = useState<JlptCode>('N5');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const handleRegister = async () => {
    setError(null);
    setLoading(true);
    try {
      const res = await apiRequest<{
        accessToken: string;
        refreshToken: string;
        deviceUid: string;
        user: UserProfile;
        settings: Partial<AppSettings> | null;
      }>('/auth/register', {
        method: 'POST',
        auth: false,
        body: {
          displayName: displayName.trim(),
          email: email.trim(),
          password,
          targetJlpt,
          platform: Platform.OS === 'ios' ? 'ios' : Platform.OS === 'android' ? 'android' : 'web',
          deviceName: `Sakura ${Platform.OS.toUpperCase()}`,
        },
      });
      setSession(res);
      sakuraAlert.success(
        'Tạo tài khoản thành công!',
        `Chào mừng ${res.user.displayName} đến với Sakura Japanese! Tiến độ học ${targetJlpt} của bạn sẽ được tự động lưu và đồng bộ.`,
        {
          badge: `Mục tiêu ${targetJlpt}`,
          primaryLabel: 'Bắt đầu học ngay',
          onConfirm: () => router.replace('/(tabs)'),
        }
      );
    } catch (e) {
      const msg = (e as Error).message;
      setError(msg);
      sakuraAlert.error('Đăng ký chưa thành công', msg);
    } finally {
      setLoading(false);
    }
  };

  return (
    <SakuraScreen>
      <ChibiMascot
        mood="cheer"
        message="Tạo tài khoản Sakura miễn phí để lưu tiến độ 9 kỹ năng, mở khóa trang phục Chibi và đồng bộ trên iOS, Android, Web!"
      />

      <SakuraCard style={{ marginTop: 16 }}>
        <Text style={[styles.label, { color: theme.text }]}>Tên hiển thị</Text>
        <TextInput
          value={displayName}
          onChangeText={setDisplayName}
          placeholder="Ví dụ: Minh Anh"
          placeholderTextColor={theme.textMuted}
          style={[styles.input, { backgroundColor: theme.inputBg, borderColor: theme.border, color: theme.text }]}
        />

        <Text style={[styles.label, { color: theme.text, marginTop: 12 }]}>Email</Text>
        <TextInput
          value={email}
          onChangeText={setEmail}
          autoCapitalize="none"
          keyboardType="email-address"
          placeholder="ban@example.com"
          placeholderTextColor={theme.textMuted}
          style={[styles.input, { backgroundColor: theme.inputBg, borderColor: theme.border, color: theme.text }]}
        />

        <Text style={[styles.label, { color: theme.text, marginTop: 12 }]}>Mật khẩu (tối thiểu 6 ký tự)</Text>
        <TextInput
          value={password}
          onChangeText={setPassword}
          secureTextEntry
          placeholder="••••••••"
          placeholderTextColor={theme.textMuted}
          style={[styles.input, { backgroundColor: theme.inputBg, borderColor: theme.border, color: theme.text }]}
        />

        <Text style={[styles.label, { color: theme.text, marginTop: 14 }]}>Mục tiêu JLPT</Text>
        <View style={{ flexDirection: 'row', flexWrap: 'wrap' }}>
          {(['N5', 'N4', 'N3', 'N2', 'N1'] as JlptCode[]).map((lvl) => (
            <SakuraChip key={lvl} label={lvl} active={targetJlpt === lvl} onPress={() => setTargetJlpt(lvl)} />
          ))}
        </View>

        {error && <Text style={{ color: theme.danger, marginTop: 10, fontWeight: '600' }}>⚠️ {error}</Text>}

        <SakuraButton
          title="Đăng ký tài khoản"
          icon="person-add"
          loading={loading}
          onPress={handleRegister}
          style={{ marginTop: 16 }}
        />

        <SakuraButton
          title="Đã có tài khoản? Đăng nhập"
          variant="ghost"
          onPress={() => router.replace('/(auth)/login')}
          style={{ marginTop: 8 }}
        />
      </SakuraCard>
    </SakuraScreen>
  );
}

const styles = StyleSheet.create({
  label: { fontSize: 13.5, fontWeight: '700', marginBottom: 6 },
  input: { borderWidth: 1, borderRadius: 12, paddingHorizontal: 14, paddingVertical: 11, fontSize: 15 },
});
