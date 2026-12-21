import { useRouter } from 'expo-router';
import React, { useState } from 'react';
import { StyleSheet, Text, TextInput } from 'react-native';
import { SakuraButton, SakuraCard, SakuraScreen } from '../../src/components/SakuraPrimitives';
import { apiRequest } from '../../src/services/api';
import { sakuraAlert } from '../../src/store/useAlertStore';
import { useSakuraTheme } from '../../src/theme/sakuraTheme';

export default function ForgotPasswordScreen() {
  const router = useRouter();
  const theme = useSakuraTheme();

  const [email, setEmail] = useState('');
  const [resetCode, setResetCode] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [step, setStep] = useState<'request' | 'reset'>('request');
  const [message, setMessage] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);

  const requestCode = async () => {
    setError(null);
    setLoading(true);
    try {
      const res = await apiRequest<{ message: string; devResetCode?: string }>('/auth/forgot-password', {
        method: 'POST',
        auth: false,
        body: { email: email.trim() },
      });
      const msg = res.devResetCode ? `${res.message} (Mã test dev: ${res.devResetCode})` : res.message;
      setMessage(msg);
      if (res.devResetCode) setResetCode(res.devResetCode);
      setStep('reset');
      sakuraAlert.success('Đã gửi mã khôi phục', msg);
    } catch (e) {
      const msg = (e as Error).message;
      setError(msg);
      sakuraAlert.error('Không thể gửi mã khôi phục', msg);
    } finally {
      setLoading(false);
    }
  };

  const confirmReset = async () => {
    setError(null);
    setLoading(true);
    try {
      const res = await apiRequest<{ message: string }>('/auth/reset-password', {
        method: 'POST',
        auth: false,
        body: { email: email.trim(), resetCode: resetCode.trim(), newPassword },
      });
      setMessage(res.message);
      sakuraAlert.success('Đổi mật khẩu thành công!', res.message, {
        primaryLabel: 'Về màn hình đăng nhập',
        onConfirm: () => router.replace('/(auth)/login'),
      });
    } catch (e) {
      const msg = (e as Error).message;
      setError(msg);
      sakuraAlert.error('Đặt lại mật khẩu thất bại', msg);
    } finally {
      setLoading(false);
    }
  };

  return (
    <SakuraScreen>
      <SakuraCard>
        <Text style={[styles.title, { color: theme.text }]}>Đặt lại mật khẩu</Text>
        <Text style={{ fontSize: 13.5, color: theme.textSecondary, marginBottom: 14 }}>
          {step === 'request'
            ? 'Nhập email đã đăng ký để nhận mã xác thực 6 chữ số.'
            : 'Nhập mã xác thực 6 số và mật khẩu mới.'}
        </Text>

        <Text style={[styles.label, { color: theme.text }]}>Email</Text>
        <TextInput
          value={email}
          onChangeText={setEmail}
          autoCapitalize="none"
          keyboardType="email-address"
          placeholder="ban@example.com"
          placeholderTextColor={theme.textMuted}
          style={[styles.input, { backgroundColor: theme.inputBg, borderColor: theme.border, color: theme.text }]}
        />

        {step === 'reset' && (
          <>
            <Text style={[styles.label, { color: theme.text, marginTop: 12 }]}>Mã xác thực 6 số</Text>
            <TextInput
              value={resetCode}
              onChangeText={setResetCode}
              keyboardType="number-pad"
              placeholder="123456"
              placeholderTextColor={theme.textMuted}
              style={[styles.input, { backgroundColor: theme.inputBg, borderColor: theme.border, color: theme.text }]}
            />
            <Text style={[styles.label, { color: theme.text, marginTop: 12 }]}>Mật khẩu mới</Text>
            <TextInput
              value={newPassword}
              onChangeText={setNewPassword}
              secureTextEntry
              placeholder="Tối thiểu 6 ký tự"
              placeholderTextColor={theme.textMuted}
              style={[styles.input, { backgroundColor: theme.inputBg, borderColor: theme.border, color: theme.text }]}
            />
          </>
        )}

        {message && <Text style={{ color: theme.success, marginTop: 10, fontWeight: '600' }}>✅ {message}</Text>}
        {error && <Text style={{ color: theme.danger, marginTop: 10, fontWeight: '600' }}>⚠️ {error}</Text>}

        <SakuraButton
          title={step === 'request' ? 'Gửi mã khôi phục' : 'Xác nhận đổi mật khẩu'}
          loading={loading}
          onPress={step === 'request' ? requestCode : confirmReset}
          style={{ marginTop: 16 }}
        />
      </SakuraCard>
    </SakuraScreen>
  );
}

const styles = StyleSheet.create({
  title: { fontSize: 19, fontWeight: '800', marginBottom: 6 },
  label: { fontSize: 13.5, fontWeight: '700', marginBottom: 6 },
  input: { borderWidth: 1, borderRadius: 12, paddingHorizontal: 14, paddingVertical: 11, fontSize: 15 },
});
