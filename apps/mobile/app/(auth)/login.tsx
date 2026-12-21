import { useRouter } from 'expo-router';
import React, { useState } from 'react';
import { Platform, StyleSheet, Text, TextInput, View } from 'react-native';
import { ChibiMascot } from '../../src/components/ChibiMascot';
import { SakuraButton, SakuraCard, SakuraScreen } from '../../src/components/SakuraPrimitives';
import { apiRequest } from '../../src/services/api';
import { sakuraAlert } from '../../src/store/useAlertStore';
import { useAppStore, type AppSettings, type UserProfile } from '../../src/store/useAppStore';
import { useSakuraTheme } from '../../src/theme/sakuraTheme';

export default function LoginScreen() {
  const router = useRouter();
  const theme = useSakuraTheme();
  const setSession = useAppStore((s) => s.setSession);

  const [email, setEmail] = useState('learner@sakurajapanese.app');
  const [password, setPassword] = useState('Sakura123!');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const handleLogin = async () => {
    setError(null);
    setLoading(true);
    try {
      const res = await apiRequest<{
        accessToken: string;
        refreshToken: string;
        deviceUid: string;
        user: UserProfile;
        settings: Partial<AppSettings> | null;
      }>('/auth/login', {
        method: 'POST',
        auth: false,
        body: {
          email: email.trim(),
          password,
          platform: Platform.OS === 'ios' ? 'ios' : Platform.OS === 'android' ? 'android' : 'web',
          deviceName: `Sakura ${Platform.OS.toUpperCase()}`,
        },
      });
      setSession(res);
      router.replace('/(tabs)');
    } catch (e) {
      const msg = (e as Error).message;
      setError(msg);
      sakuraAlert.error('Đăng nhập chưa thành công', msg);
    } finally {
      setLoading(false);
    }
  };

  return (
    <SakuraScreen>
      <ChibiMascot
        mood="guide"
        message="Chào mừng bạn quay lại Sakura Japanese! Đăng nhập để đồng bộ tiến độ SRS, điểm XP và AI Teacher giữa các thiết bị nhé."
      />

      <SakuraCard style={{ marginTop: 16 }}>
        <Text style={[styles.label, { color: theme.text }]}>Email</Text>
        <TextInput
          value={email}
          onChangeText={setEmail}
          autoCapitalize="none"
          keyboardType="email-address"
          placeholder="nhapemail@example.com"
          placeholderTextColor={theme.textMuted}
          style={[styles.input, { backgroundColor: theme.inputBg, borderColor: theme.border, color: theme.text }]}
        />

        <Text style={[styles.label, { color: theme.text, marginTop: 12 }]}>Mật khẩu</Text>
        <TextInput
          value={password}
          onChangeText={setPassword}
          secureTextEntry
          placeholder="••••••••"
          placeholderTextColor={theme.textMuted}
          style={[styles.input, { backgroundColor: theme.inputBg, borderColor: theme.border, color: theme.text }]}
        />

        {error && <Text style={[styles.err, { color: theme.danger }]}>⚠️ {error}</Text>}

        <SakuraButton
          title="Đăng nhập"
          icon="log-in"
          loading={loading}
          onPress={handleLogin}
          style={{ marginTop: 16 }}
        />

        <View style={styles.footerRow}>
          <SakuraButton
            title="Quên mật khẩu?"
            variant="ghost"
            onPress={() => router.push('/(auth)/forgot-password')}
          />
          <SakuraButton
            title="Tạo tài khoản mới"
            variant="ghost"
            onPress={() => router.push('/(auth)/register')}
          />
        </View>
      </SakuraCard>

      <SakuraCard style={{ marginTop: 12 }}>
        <Text style={{ fontSize: 12.5, color: theme.textSecondary, lineHeight: 19 }}>
          💡 Tài khoản học viên có sẵn: <Text style={{ fontWeight: '800' }}>learner@sakurajapanese.app</Text> / <Text style={{ fontWeight: '800' }}>Sakura123!</Text> (hoặc bấm "Tạo tài khoản mới" để đăng ký tài khoản riêng).
        </Text>
      </SakuraCard>
    </SakuraScreen>
  );
}

const styles = StyleSheet.create({
  label: { fontSize: 13.5, fontWeight: '700', marginBottom: 6 },
  input: { borderWidth: 1, borderRadius: 12, paddingHorizontal: 14, paddingVertical: 11, fontSize: 15 },
  err: { fontSize: 13, fontWeight: '600', marginTop: 10 },
  footerRow: { flexDirection: 'row', justifyContent: 'space-between', marginTop: 10 },
});
