import { Ionicons } from '@expo/vector-icons';
import { Tabs, usePathname, useRouter } from 'expo-router';
import React, { useEffect, useRef, useState } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useSakuraTheme } from '../../src/theme/sakuraTheme';

type TabKey = 'index' | 'jlpt' | 'vocabulary' | 'kanji' | 'grammar' | 'review';

const TAB_META: Record<TabKey, { label: string; route: string }> = {
  index: { label: 'Trang chủ', route: '/(tabs)' },
  jlpt: { label: 'JLPT N5–N1', route: '/(tabs)/jlpt' },
  vocabulary: { label: 'Từ vựng', route: '/(tabs)/vocabulary' },
  kanji: { label: 'Kanji', route: '/(tabs)/kanji' },
  grammar: { label: 'Ngữ pháp', route: '/(tabs)/grammar' },
  review: { label: 'Ôn tập', route: '/(tabs)/review' },
};

function pathnameToTabKey(pathname: string): TabKey | null {
  const clean = pathname.replace(/\/+$/, '') || '/';
  if (clean === '/' || clean === '/(tabs)' || clean === '/(tabs)/index' || clean === '/index') {
    return 'index';
  }
  if (clean.endsWith('/jlpt')) return 'jlpt';
  if (clean.endsWith('/vocabulary')) return 'vocabulary';
  if (clean.endsWith('/kanji')) return 'kanji';
  if (clean.endsWith('/grammar')) return 'grammar';
  if (clean.endsWith('/review')) return 'review';
  return null;
}

export default function TabsLayout() {
  const theme = useSakuraTheme();
  const router = useRouter();
  const pathname = usePathname();
  const insets = useSafeAreaInsets();

  const [tabHistory, setTabHistory] = useState<TabKey[]>(() => {
    const initial = pathnameToTabKey(pathname) ?? 'index';
    return [initial];
  });
  const isNavigatingBackRef = useRef(false);

  useEffect(() => {
    const currentTab = pathnameToTabKey(pathname);
    if (!currentTab) return;

    if (isNavigatingBackRef.current) {
      isNavigatingBackRef.current = false;
      return;
    }

    setTabHistory((prev) => {
      const last = prev[prev.length - 1];
      if (last === currentTab) return prev;
      const next = [...prev, currentTab];
      return next.length > 25 ? next.slice(next.length - 25) : next;
    });
  }, [pathname]);

  const currentTab = pathnameToTabKey(pathname) ?? tabHistory[tabHistory.length - 1] ?? 'index';
  const previousTab: TabKey | null =
    tabHistory.length > 1
      ? tabHistory[tabHistory.length - 2]!
      : currentTab !== 'index'
        ? 'index'
        : null;

  const handleGoBackTab = () => {
    if (tabHistory.length > 1) {
      const targetTab = tabHistory[tabHistory.length - 2]!;
      isNavigatingBackRef.current = true;
      setTabHistory((prev) => prev.slice(0, -1));
      router.navigate(TAB_META[targetTab].route as never);
      return;
    }
    if (currentTab !== 'index') {
      isNavigatingBackRef.current = true;
      setTabHistory(['index']);
      router.navigate(TAB_META.index.route as never);
    }
  };

  return (
    <Tabs
      backBehavior="history"
      screenOptions={({ route }) => {
        const routeKey = (route.name in TAB_META ? route.name : 'index') as TabKey;
        const showBackHeader = previousTab !== null;
        return {
          headerShown: showBackHeader,
          header: showBackHeader
            ? () => (
                <View
                  style={[
                    styles.headerWrap,
                    {
                      paddingTop: Math.max(8, insets.top + 4),
                      backgroundColor: theme.card,
                      borderBottomColor: theme.border,
                    },
                  ]}
                >
                  <Pressable
                    onPress={handleGoBackTab}
                    hitSlop={10}
                    accessibilityRole="button"
                    accessibilityLabel={`Quay lại ${TAB_META[previousTab].label}`}
                    style={({ pressed }) => [
                      styles.backBtn,
                      {
                        backgroundColor: theme.primarySoft,
                        borderColor: theme.borderStrong,
                        opacity: pressed ? 0.72 : 1,
                      },
                    ]}
                  >
                    <Ionicons name="chevron-back" size={20} color={theme.primary} />
                  </Pressable>

                  <Text style={[styles.currentTitle, { color: theme.text }]} numberOfLines={1}>
                    {TAB_META[routeKey].label}
                  </Text>
                  <View style={styles.headerSpacer} />
                </View>
              )
            : undefined,
          tabBarActiveTintColor: theme.primary,
          tabBarInactiveTintColor: theme.textMuted,
          tabBarStyle: {
            backgroundColor: theme.tabBar,
            borderTopColor: theme.border,
            height: 64,
            paddingBottom: 8,
            paddingTop: 6,
          },
          tabBarLabelStyle: {
            fontSize: 11,
            fontWeight: '700',
          },
        };
      }}
    >
      <Tabs.Screen
        name="index"
        options={{
          title: 'Trang chủ',
          tabBarIcon: ({ color, size }) => (
            <Ionicons name="flower" size={size} color={typeof color === 'string' ? color : undefined} />
          ),
        }}
      />
      <Tabs.Screen
        name="jlpt"
        options={{
          title: 'JLPT N5–N1',
          tabBarIcon: ({ color, size }) => (
            <Ionicons name="school" size={size} color={typeof color === 'string' ? color : undefined} />
          ),
        }}
      />
      <Tabs.Screen
        name="vocabulary"
        options={{
          title: 'Từ vựng',
          tabBarIcon: ({ color, size }) => (
            <Ionicons name="book" size={size} color={typeof color === 'string' ? color : undefined} />
          ),
        }}
      />
      <Tabs.Screen
        name="kanji"
        options={{
          title: 'Kanji',
          tabBarIcon: ({ color, size }) => (
            <Ionicons name="brush" size={size} color={typeof color === 'string' ? color : undefined} />
          ),
        }}
      />
      <Tabs.Screen
        name="grammar"
        options={{
          title: 'Ngữ pháp',
          tabBarIcon: ({ color, size }) => (
            <Ionicons name="git-merge" size={size} color={typeof color === 'string' ? color : undefined} />
          ),
        }}
      />
      <Tabs.Screen
        name="review"
        options={{
          title: 'Ôn tập',
          tabBarIcon: ({ color, size }) => (
            <Ionicons name="sparkles" size={size} color={typeof color === 'string' ? color : undefined} />
          ),
        }}
      />
    </Tabs>
  );
}

const styles = StyleSheet.create({
  headerWrap: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 14,
    paddingBottom: 9,
    borderBottomWidth: 1,
    gap: 10,
  },
  backBtn: {
    width: 36,
    height: 36,
    borderRadius: 18,
    alignItems: 'center',
    justifyContent: 'center',
    borderWidth: 1,
  },
  headerSpacer: {
    width: 36,
  },
  currentTitle: {
    fontSize: 15.5,
    fontWeight: '900',
    textAlign: 'center',
    flex: 1,
  },
});
