import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { Stack } from 'expo-router';
import { StatusBar } from 'expo-status-bar';
import React, { useEffect } from 'react';
import { Platform, View } from 'react-native';
import { GestureHandlerRootView } from 'react-native-gesture-handler';
import { SakuraPetalsOverlay } from '../src/components/SakuraPetals';
import { syncPendingMutationsNow } from '../src/services/api';
import { connectSakuraSocket } from '../src/services/wsClient';
import { useAppStore } from '../src/store/useAppStore';
import { useSakuraTheme } from '../src/theme/sakuraTheme';

const queryClient = new QueryClient({
  defaultOptions: {
    queries: {
      retry: 1,
      staleTime: 30_000,
    },
  },
});

function AppShell() {
  const theme = useSakuraTheme();
  const accessToken = useAppStore((s) => s.accessToken);

  // Register PWA Service Worker on Web for real offline shell caching
  useEffect(() => {
    if (Platform.OS === 'web' && typeof navigator !== 'undefined' && 'serviceWorker' in navigator) {
      navigator.serviceWorker.register('/sw.js').catch(() => {
        // ignore in unsupported dev frames
      });
    }
  }, []);

  // Auto-sync any pending offline mutations & connect live WebSocket on auth
  useEffect(() => {
    if (!accessToken) return;
    syncPendingMutationsNow().catch(() => {});
    const disconnectWs = connectSakuraSocket(queryClient);
    let cleanupOnline: (() => void) | undefined;
    if (Platform.OS === 'web' && typeof window !== 'undefined') {
      const onOnline = () => {
        syncPendingMutationsNow().catch(() => {});
      };
      window.addEventListener('online', onOnline);
      cleanupOnline = () => window.removeEventListener('online', onOnline);
    }
    return () => {
      disconnectWs();
      cleanupOnline?.();
    };
  }, [accessToken]);

  return (
    <View style={{ flex: 1, backgroundColor: theme.bg }}>
      <StatusBar style={theme.isDark ? 'light' : 'dark'} />
      <SakuraPetalsOverlay />
      <Stack
        screenOptions={{
          headerStyle: { backgroundColor: theme.card },
          headerTintColor: theme.primary,
          headerTitleStyle: { fontWeight: '800', color: theme.text },
          headerShadowVisible: false,
          contentStyle: { backgroundColor: theme.bg },
        }}
      >
        <Stack.Screen name="index" options={{ headerShown: false }} />
        <Stack.Screen name="onboarding" options={{ headerShown: false }} />
        <Stack.Screen name="(auth)/login" options={{ title: 'Đăng nhập Sakura' }} />
        <Stack.Screen name="(auth)/register" options={{ title: 'Tạo tài khoản mới' }} />
        <Stack.Screen name="(auth)/forgot-password" options={{ title: 'Khôi phục mật khẩu' }} />
        <Stack.Screen name="(tabs)" options={{ headerShown: false }} />
        <Stack.Screen name="lessons/[level]" options={{ title: 'Danh sách bài học' }} />
        <Stack.Screen name="lessons/detail/[id]" options={{ title: 'Nội dung bài học' }} />
        <Stack.Screen name="vocabulary/[id]" options={{ title: 'Chi tiết từ vựng' }} />
        <Stack.Screen name="kanji/[id]" options={{ title: 'Chi tiết Kanji' }} />
        <Stack.Screen name="kanji/write/[id]" options={{ title: 'Luyện viết KanjiVG' }} />
        <Stack.Screen name="radicals/index" options={{ title: 'Bộ thủ Kanji' }} />
        <Stack.Screen name="radicals/[id]" options={{ title: 'Chi tiết bộ thủ' }} />
        <Stack.Screen name="grammar/[id]" options={{ title: 'Chi tiết ngữ pháp' }} />
        <Stack.Screen name="practice/conjugation" options={{ title: 'Luyện chia thể động từ & tính từ' }} />
        <Stack.Screen name="practice/grammar-vocab" options={{ title: 'Ghép Từ Vựng + Ngữ Pháp' }} />
        <Stack.Screen name="practice/sentence-builder" options={{ title: 'Tạo câu tiếng Nhật' }} />
        <Stack.Screen name="practice/listening" options={{ title: 'Luyện nghe & Điền từ' }} />
        <Stack.Screen name="practice/speaking" options={{ title: 'Luyện nói & Phát âm' }} />
        <Stack.Screen name="practice/reading" options={{ title: 'Luyện đọc hiểu JLPT' }} />
        <Stack.Screen name="practice/writing" options={{ title: 'Luyện viết câu & Sửa lỗi AI' }} />
        <Stack.Screen name="practice/flashcards" options={{ title: 'Flashcard Ghi Nhớ' }} />
        <Stack.Screen name="practice/minigame" options={{ title: 'Sakura Mini-Game' }} />
        <Stack.Screen name="ai-teacher" options={{ title: 'AI Teacher – Sakura Sensei' }} />
        <Stack.Screen name="stats" options={{ title: 'Thống kê & Tủ đồ Chibi' }} />
        <Stack.Screen name="settings" options={{ title: 'Cài đặt & Tài khoản' }} />
        <Stack.Screen name="offline" options={{ title: 'Quản lý Offline & Đồng bộ' }} />
        <Stack.Screen name="admin" options={{ title: 'Quản trị hệ thống (Admin)' }} />
        <Stack.Screen name="legal" options={{ title: 'Quyền riêng tư & Điều khoản' }} />
      </Stack>
    </View>
  );
}

export default function RootLayout() {
  return (
    <GestureHandlerRootView style={{ flex: 1 }}>
      <QueryClientProvider client={queryClient}>
        <AppShell />
      </QueryClientProvider>
    </GestureHandlerRootView>
  );
}
