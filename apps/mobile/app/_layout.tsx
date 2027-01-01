import { Ionicons } from "@expo/vector-icons";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { Stack, useRouter } from "expo-router";
import { StatusBar } from "expo-status-bar";
import React, { useEffect } from "react";
import { Platform, Pressable, Text, View } from "react-native";
import { GestureHandlerRootView } from "react-native-gesture-handler";
import { KanjiHoverOverlay } from "../src/components/KanjiHoverOverlay";
import { SakuraAlertModal } from "../src/components/SakuraAlertModal";
import { SakuraPetalsOverlay } from "../src/components/SakuraPetals";
import {
  ensureDefaultOfflineBundle,
  syncPendingMutationsNow,
} from "../src/lib/api";
import { connectSakuraSocket } from "../src/lib/wsClient";
import { useAppStore } from "../src/store/useAppStore";
import { useSakuraTheme } from "../src/theme/sakuraTheme";

const queryClient = new QueryClient({
  defaultOptions: {
    queries: {
      networkMode: "always",
      retry: (failureCount, error) => {
        if (
          error &&
          typeof error === "object" &&
          "status" in error &&
          (error as { status?: number }).status === 0
        ) {
          return false;
        }
        return failureCount < 1;
      },
      staleTime: 30_000,
    },
    mutations: {
      networkMode: "always",
    },
  },
});

function AppShell() {
  const router = useRouter();
  const theme = useSakuraTheme();
  const accessToken = useAppStore((s) => s.accessToken);
  const isOfflineMode = useAppStore((s) => s.isOfflineMode);
  const setOfflineMode = useAppStore((s) => s.setOfflineMode);

  // Register PWA Service Worker on Web, bootstrap free N5 offline bundle, & sync browser online/offline status
  useEffect(() => {
    ensureDefaultOfflineBundle().catch(() => {});
    if (
      Platform.OS === "web" &&
      typeof navigator !== "undefined" &&
      "serviceWorker" in navigator
    ) {
      navigator.serviceWorker.register("/sw.js").catch(() => {
        // ignore in unsupported dev frames
      });
    }
    if (Platform.OS === "web" && typeof window !== "undefined") {
      if (typeof navigator !== "undefined" && navigator.onLine === false) {
        setOfflineMode(true);
      }
      const handleOffline = () => setOfflineMode(true);
      const handleOnline = () => {
        setOfflineMode(false);
        ensureDefaultOfflineBundle().catch(() => {});
        syncPendingMutationsNow().catch(() => {});
        queryClient.invalidateQueries().catch(() => {});
      };
      window.addEventListener("offline", handleOffline);
      window.addEventListener("online", handleOnline);
      return () => {
        window.removeEventListener("offline", handleOffline);
        window.removeEventListener("online", handleOnline);
      };
    }
  }, [setOfflineMode]);

  // Auto-sync any pending offline mutations & connect live WebSocket on auth
  useEffect(() => {
    if (!accessToken) return;
    syncPendingMutationsNow().catch(() => {});
    const disconnectWs = connectSakuraSocket(queryClient);
    return () => {
      disconnectWs();
    };
  }, [accessToken]);

  return (
    <View style={{ flex: 1, backgroundColor: theme.bg }}>
      <StatusBar style={theme.isDark ? "light" : "dark"} />
      <SakuraPetalsOverlay />
      {isOfflineMode && (
        <Pressable
          onPress={() => router.push("/offline")}
          style={{
            backgroundColor: theme.warningSoft,
            borderBottomWidth: 1,
            borderBottomColor: theme.warning,
            paddingHorizontal: 14,
            paddingVertical: 7,
            flexDirection: "row",
            alignItems: "center",
            justifyContent: "center",
            gap: 8,
          }}
        >
          <Text style={{ fontSize: 12, fontWeight: "800", color: theme.text }}>
            📡 Chế độ Offline — Đang dùng dữ liệu đã lưu trên máy · Quản lý gói
            ›
          </Text>
        </Pressable>
      )}
      <Stack
        screenOptions={{
          headerStyle: { backgroundColor: theme.card },
          headerTintColor: theme.primary,
          headerTitleStyle: { fontWeight: "800", color: theme.text },
          headerBackButtonDisplayMode: "minimal",
          headerLeft: ({ canGoBack }) => (
            <Pressable
              onPress={() => {
                if (canGoBack) {
                  router.back();
                } else {
                  router.replace("/(tabs)");
                }
              }}
              hitSlop={10}
              accessibilityRole="button"
              accessibilityLabel="Quay lại"
              style={({ pressed }) => ({
                width: 36,
                height: 36,
                borderRadius: 18,
                alignItems: "center",
                justifyContent: "center",
                backgroundColor: theme.primarySoft,
                borderWidth: 1,
                borderColor: theme.borderStrong,
                opacity: pressed ? 0.72 : 1,
                marginRight: Platform.OS === "android" ? 8 : 0,
              })}
            >
              <Ionicons name="chevron-back" size={20} color={theme.primary} />
            </Pressable>
          ),
          headerShadowVisible: false,
          contentStyle: { backgroundColor: theme.bg },
        }}
      >
        <Stack.Screen name="index" options={{ headerShown: false }} />
        <Stack.Screen name="onboarding" options={{ headerShown: false }} />
        <Stack.Screen
          name="(auth)/login"
          options={{ title: "Đăng nhập Sakura" }}
        />
        <Stack.Screen
          name="(auth)/register"
          options={{ title: "Tạo tài khoản mới" }}
        />
        <Stack.Screen
          name="(auth)/forgot-password"
          options={{ title: "Khôi phục mật khẩu" }}
        />
        <Stack.Screen name="(tabs)" options={{ headerShown: false }} />
        <Stack.Screen
          name="lessons/[level]"
          options={{ title: "Danh sách bài học" }}
        />
        <Stack.Screen
          name="lessons/detail/[id]"
          options={{ title: "Nội dung bài học" }}
        />
        <Stack.Screen
          name="topics/index"
          options={{ title: "Chủ đề Kiến thức Tiếng Nhật" }}
        />
        <Stack.Screen
          name="topics/tables"
          options={{ title: "Toàn bộ bảng kiến thức tiếng Nhật" }}
        />
        <Stack.Screen
          name="topics/review"
          options={{ title: "Ôn tập & Game Phản Xạ Chủ đề" }}
        />
        <Stack.Screen
          name="mindmap/index"
          options={{ title: "Sơ đồ tư duy từ vựng" }}
        />
        <Stack.Screen
          name="mindmap/[id]"
          options={{ title: "Chi tiết Sơ đồ tư duy" }}
        />
        <Stack.Screen
          name="topics/lesson/[id]"
          options={{ title: "Bài học theo chủ đề" }}
        />
        <Stack.Screen
          name="vocabulary/[id]"
          options={{ title: "Chi tiết từ vựng" }}
        />
        <Stack.Screen name="kanji/[id]" options={{ title: "Chi tiết Kanji" }} />
        <Stack.Screen
          name="kanji/write/[id]"
          options={{ title: "Luyện viết KanjiVG", gestureEnabled: false }}
        />
        <Stack.Screen
          name="radicals/index"
          options={{ title: "Bộ thủ Kanji" }}
        />
        <Stack.Screen
          name="radicals/[id]"
          options={{ title: "Chi tiết bộ thủ" }}
        />
        <Stack.Screen
          name="grammar/[id]"
          options={{ title: "Chi tiết ngữ pháp" }}
        />
        <Stack.Screen
          name="practice/conjugation"
          options={{ title: "Luyện chia thể động từ & tính từ" }}
        />
        <Stack.Screen
          name="practice/grammar-vocab"
          options={{ title: "Ghép Từ Vựng + Ngữ Pháp" }}
        />
        <Stack.Screen
          name="practice/sentence-builder"
          options={{ title: "Tạo câu tiếng Nhật" }}
        />
        <Stack.Screen
          name="practice/listening"
          options={{ title: "Luyện nghe & Điền từ" }}
        />
        <Stack.Screen
          name="practice/speaking"
          options={{ title: "Luyện nói & Phát âm" }}
        />
        <Stack.Screen
          name="practice/reading"
          options={{ title: "Luyện đọc hiểu JLPT" }}
        />
        <Stack.Screen
          name="practice/writing"
          options={{ title: "Luyện viết câu & Sửa lỗi AI" }}
        />
        <Stack.Screen
          name="practice/flashcards"
          options={{ title: "Flashcard Ghi Nhớ" }}
        />
        <Stack.Screen
          name="practice/minigame"
          options={{ title: "Sakura Mini-Game" }}
        />
        <Stack.Screen
          name="ai-teacher"
          options={{ title: "AI Teacher – Sakura Sensei" }}
        />
        <Stack.Screen
          name="goal-brain"
          options={{ title: "AI Goal Brain – Lộ trình Tự chủ" }}
        />
        <Stack.Screen
          name="learning-center"
          options={{ title: "Trung tâm Học tập Thông minh" }}
        />
        <Stack.Screen
          name="search"
          options={{ title: "Tìm kiếm Từ vựng · Kanji · Ngữ pháp" }}
        />
        <Stack.Screen name="feedback" options={{ title: "Góp ý & Báo lỗi" }} />
        <Stack.Screen
          name="stats"
          options={{ title: "Thống kê & Tủ đồ Chibi" }}
        />
        <Stack.Screen
          name="settings"
          options={{ title: "Cài đặt & Tài khoản" }}
        />
        <Stack.Screen
          name="offline"
          options={{ title: "Quản lý Offline & Đồng bộ" }}
        />
        <Stack.Screen
          name="admin"
          options={{ title: "Quản trị hệ thống (Admin)" }}
        />
        <Stack.Screen
          name="legal"
          options={{ title: "Quyền riêng tư & Điều khoản" }}
        />
      </Stack>
      <SakuraAlertModal />
      <KanjiHoverOverlay />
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
