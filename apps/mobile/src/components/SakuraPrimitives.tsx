import { Ionicons } from '@expo/vector-icons';
import React, { useEffect, useRef, useState } from 'react';
import {
  ActivityIndicator,
  Dimensions,
  Keyboard,
  KeyboardAvoidingView,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  View,
  type StyleProp,
  type ViewStyle,
} from 'react-native';
import { SafeAreaView, useSafeAreaInsets } from 'react-native-safe-area-context';
import { speakJapanese } from '../services/speech';
import { useAppStore } from '../store/useAppStore';
import { useSakuraTheme } from '../theme/sakuraTheme';

export function SakuraScreen({
  children,
  scroll = true,
  scrollEnabled = true,
  avoidKeyboard,
  contentStyle,
  maxWidth = 960,
  keyboardVerticalOffset,
}: {
  children: React.ReactNode;
  scroll?: boolean;
  scrollEnabled?: boolean;
  avoidKeyboard?: boolean;
  contentStyle?: StyleProp<ViewStyle>;
  maxWidth?: number;
  keyboardVerticalOffset?: number;
}) {
  const theme = useSakuraTheme();
  const insets = useSafeAreaInsets();
  const [androidExtraKbPadding, setAndroidExtraKbPadding] = useState(0);
  const [iosKeyboardVisible, setIosKeyboardVisible] = useState(false);
  const baselineWindowHeightRef = useRef(Dimensions.get('window').height);

  // Track keyboard state cleanly:
  // - iOS: reduce bottom safe-area padding when keyboard opens so focused inputs sit snug above keyboard.
  // - Android: apply ONLY uncompensated keyboard height when edge-to-edge doesn't shrink window height.
  useEffect(() => {
    if (Platform.OS === 'ios') {
      const onShow = Keyboard.addListener('keyboardWillShow', () => setIosKeyboardVisible(true));
      const onHide = Keyboard.addListener('keyboardWillHide', () => setIosKeyboardVisible(false));
      return () => {
        onShow.remove();
        onHide.remove();
      };
    }
    if (Platform.OS !== 'android') return;
    const onShow = Keyboard.addListener('keyboardDidShow', (evt) => {
      const currentH = Dimensions.get('window').height;
      const shrunk = Math.max(0, baselineWindowHeightRef.current - currentH);
      const kbH = evt.endCoordinates?.height ?? 0;
      const uncompensated = Math.max(0, Math.round(kbH - shrunk));
      setAndroidExtraKbPadding(uncompensated > 16 ? uncompensated : 0);
    });
    const onHide = Keyboard.addListener('keyboardDidHide', () => {
      baselineWindowHeightRef.current = Dimensions.get('window').height;
      setAndroidExtraKbPadding(0);
    });
    return () => {
      onShow.remove();
      onHide.remove();
    };
  }, []);

  const bottomPad =
    Platform.OS === 'ios' && iosKeyboardVisible
      ? 16
      : Math.max(24, insets.bottom + 12) + androidExtraKbPadding;

  if (scroll) {
    // On iOS, native ScrollView automaticallyAdjustKeyboardInsets positions the focused TextInput
    // snugly right above the keyboard without stacking a second KeyboardAvoidingView offset.
    return (
      <SafeAreaView style={[styles.safe, { backgroundColor: theme.bg }]} edges={['top']}>
        <ScrollView
          style={styles.flex}
          scrollEnabled={scrollEnabled}
          contentContainerStyle={[styles.scrollContent, { paddingBottom: bottomPad }, contentStyle]}
          showsVerticalScrollIndicator={false}
          keyboardShouldPersistTaps="handled"
          keyboardDismissMode={Platform.OS === 'ios' ? 'interactive' : 'on-drag'}
          automaticallyAdjustKeyboardInsets={Platform.OS === 'ios'}
        >
          <View style={[styles.maxWidthWrap, { maxWidth }]}>{children}</View>
        </ScrollView>
      </SafeAreaView>
    );
  }

  const shouldAvoidKeyboard = avoidKeyboard ?? false;
  const content = (
    <View
      style={[
        styles.flex,
        styles.maxWidthWrap,
        { maxWidth, paddingBottom: androidExtraKbPadding },
        contentStyle,
      ]}
    >
      {children}
    </View>
  );

  return (
    <SafeAreaView style={[styles.safe, { backgroundColor: theme.bg }]} edges={['top']}>
      {shouldAvoidKeyboard && Platform.OS === 'ios' ? (
        <KeyboardAvoidingView
          style={styles.flex}
          behavior="padding"
          keyboardVerticalOffset={keyboardVerticalOffset ?? 0}
        >
          {content}
        </KeyboardAvoidingView>
      ) : (
        content
      )}
    </SafeAreaView>
  );
}

export function SakuraCard({
  children,
  style,
  onPress,
}: {
  children: React.ReactNode;
  style?: StyleProp<ViewStyle>;
  onPress?: () => void;
}) {
  const theme = useSakuraTheme();
  const cardStyle: StyleProp<ViewStyle> = [
    styles.card,
    {
      backgroundColor: theme.card,
      borderColor: theme.border,
      shadowColor: theme.isDark ? '#000' : '#E85D88',
    },
    style,
  ];
  if (onPress) {
    return (
      <Pressable
        onPress={onPress}
        style={({ pressed }) => [cardStyle, pressed && { opacity: 0.9, transform: [{ scale: 0.99 }] }]}
      >
        {children}
      </Pressable>
    );
  }
  return <View style={cardStyle}>{children}</View>;
}

export function SakuraButton({
  title,
  onPress,
  variant = 'primary',
  icon,
  disabled = false,
  loading = false,
  style,
}: {
  title: string;
  onPress: () => void;
  variant?: 'primary' | 'secondary' | 'outline' | 'ghost' | 'danger';
  icon?: keyof typeof Ionicons.glyphMap;
  disabled?: boolean;
  loading?: boolean;
  style?: StyleProp<ViewStyle>;
}) {
  const theme = useSakuraTheme();
  const bg =
    variant === 'primary'
      ? theme.primary
      : variant === 'secondary'
        ? theme.secondary
        : variant === 'danger'
          ? theme.danger
          : variant === 'outline'
            ? theme.card
            : 'transparent';
  const textColor =
    variant === 'outline' || variant === 'ghost' ? theme.primary : '#FFFFFF';
  const borderColor = variant === 'outline' ? theme.primary : 'transparent';

  return (
    <Pressable
      onPress={onPress}
      disabled={disabled || loading}
      style={({ pressed }) => [
        styles.button,
        {
          backgroundColor: bg,
          borderColor,
          borderWidth: variant === 'outline' ? 1.5 : 0,
          opacity: disabled ? 0.5 : pressed ? 0.85 : 1,
        },
        style,
      ]}
    >
      {loading ? (
        <ActivityIndicator color={textColor} size="small" />
      ) : (
        <>
          {icon && <Ionicons name={icon} size={18} color={textColor} style={{ marginRight: 6 }} />}
          <Text style={[styles.buttonText, { color: textColor }]}>{title}</Text>
        </>
      )}
    </Pressable>
  );
}

export function SakuraChip({
  label,
  active = false,
  onPress,
  color,
}: {
  label: string;
  active?: boolean;
  onPress?: () => void;
  color?: string;
}) {
  const theme = useSakuraTheme();
  const activeColor = color || theme.primary;
  return (
    <Pressable
      onPress={onPress}
      style={[
        styles.chip,
        {
          backgroundColor: active ? activeColor : theme.card,
          borderColor: active ? activeColor : theme.border,
        },
      ]}
    >
      <Text style={{ fontSize: 13, fontWeight: '600', color: active ? '#FFFFFF' : theme.textSecondary }}>
        {label}
      </Text>
    </Pressable>
  );
}

export function SpeakButton({
  text,
  rate,
  label,
  size = 'md',
}: {
  text: string;
  rate?: number;
  label?: string;
  size?: 'sm' | 'md';
}) {
  const theme = useSakuraTheme();
  const defaultSpeed = useAppStore((s) => s.settings.audioSpeed);
  const handlePress = () => speakJapanese(text, { rate: rate ?? defaultSpeed });

  return (
    <Pressable
      onPress={handlePress}
      style={({ pressed }) => [
        styles.speakBtn,
        {
          backgroundColor: theme.primarySoft,
          borderColor: theme.borderStrong,
          paddingHorizontal: size === 'sm' ? 8 : 12,
          paddingVertical: size === 'sm' ? 5 : 7,
          opacity: pressed ? 0.75 : 1,
        },
      ]}
    >
      <Ionicons name="volume-high" size={size === 'sm' ? 15 : 18} color={theme.primary} />
      {label && (
        <Text style={{ marginLeft: 5, fontSize: 12, fontWeight: '700', color: theme.primary }}>
          {label}
        </Text>
      )}
    </Pressable>
  );
}

export function SakuraStateView({
  loading,
  error,
  empty,
  emptyTitle = 'Chưa có dữ liệu',
  emptySubtitle = 'Hãy thử thay đổi bộ lọc hoặc tìm kiếm khác.',
  onRetry,
  children,
}: {
  loading?: boolean;
  error?: string | null;
  empty?: boolean;
  emptyTitle?: string;
  emptySubtitle?: string;
  onRetry?: () => void;
  children?: React.ReactNode;
}) {
  const theme = useSakuraTheme();

  if (loading) {
    return (
      <View style={styles.stateBox}>
        <ActivityIndicator size="large" color={theme.primary} />
        <Text style={[styles.stateTitle, { color: theme.textSecondary, marginTop: 12 }]}>
          Đang tải dữ liệu Sakura Japanese...
        </Text>
      </View>
    );
  }

  if (error) {
    return (
      <SakuraCard style={{ alignItems: 'center', padding: 24, marginVertical: 12 }}>
        <Ionicons name="cloud-offline" size={38} color={theme.danger} />
        <Text style={[styles.stateTitle, { color: theme.text, marginTop: 10 }]}>Đã có lỗi xảy ra</Text>
        <Text style={[styles.stateSub, { color: theme.textSecondary }]}>{error}</Text>
        {onRetry && (
          <SakuraButton title="Thử lại" icon="refresh" onPress={onRetry} style={{ marginTop: 14 }} />
        )}
      </SakuraCard>
    );
  }

  if (empty) {
    return (
      <SakuraCard style={{ alignItems: 'center', padding: 24, marginVertical: 12 }}>
        <Ionicons name="flower-outline" size={38} color={theme.primary} />
        <Text style={[styles.stateTitle, { color: theme.text, marginTop: 10 }]}>{emptyTitle}</Text>
        <Text style={[styles.stateSub, { color: theme.textSecondary }]}>{emptySubtitle}</Text>
      </SakuraCard>
    );
  }

  return <>{children}</>;
}

export function SectionHeader({
  title,
  subtitle,
  actionLabel,
  onAction,
}: {
  title: string;
  subtitle?: string;
  actionLabel?: string;
  onAction?: () => void;
}) {
  const theme = useSakuraTheme();
  return (
    <View style={styles.sectionHeader}>
      <View style={{ flex: 1 }}>
        <Text style={[styles.sectionTitle, { color: theme.text }]}>{title}</Text>
        {subtitle && <Text style={{ fontSize: 13, color: theme.textSecondary, marginTop: 2 }}>{subtitle}</Text>}
      </View>
      {actionLabel && onAction && (
        <Pressable onPress={onAction}>
          <Text style={{ fontSize: 13, fontWeight: '700', color: theme.primary }}>{actionLabel} →</Text>
        </Pressable>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  safe: { flex: 1 },
  flex: { flex: 1 },
  scrollContent: { paddingHorizontal: 16, paddingBottom: 24, paddingTop: 8 },
  maxWidthWrap: { width: '100%', maxWidth: 960, alignSelf: 'center' },
  card: {
    borderRadius: 18,
    borderWidth: 1,
    padding: 16,
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.08,
    shadowRadius: 12,
    elevation: 2,
  },
  button: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    paddingVertical: 12,
    paddingHorizontal: 18,
    borderRadius: 14,
  },
  buttonText: { fontSize: 15, fontWeight: '700' },
  chip: {
    paddingHorizontal: 13,
    paddingVertical: 7,
    borderRadius: 999,
    borderWidth: 1,
    marginRight: 8,
    marginBottom: 8,
  },
  speakBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    borderRadius: 999,
    borderWidth: 1,
  },
  stateBox: { alignItems: 'center', justifyContent: 'center', paddingVertical: 48 },
  stateTitle: { fontSize: 16, fontWeight: '700', textAlign: 'center' },
  stateSub: { fontSize: 13, textAlign: 'center', marginTop: 6, lineHeight: 19 },
  sectionHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginTop: 18,
    marginBottom: 10,
  },
  sectionTitle: { fontSize: 18, fontWeight: '800' },
});
