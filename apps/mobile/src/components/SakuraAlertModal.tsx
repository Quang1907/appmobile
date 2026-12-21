import { Ionicons } from '@expo/vector-icons';
import React, { useEffect, useState } from 'react';
import {
  ActivityIndicator,
  Modal,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  View,
} from 'react-native';
import { useAlertStore, type SakuraAlertTone } from '../store/useAlertStore';
import { useSakuraTheme, type SakuraPalette } from '../theme/sakuraTheme';

function getToneVisuals(tone: SakuraAlertTone, destructive: boolean, theme: SakuraPalette): {
  icon: keyof typeof Ionicons.glyphMap;
  accent: string;
  softBg: string;
} {
  if (destructive || tone === 'error') {
    return {
      icon: tone === 'confirm' ? 'warning' : 'alert-circle',
      accent: theme.danger,
      softBg: theme.dangerSoft,
    };
  }
  switch (tone) {
    case 'success':
      return {
        icon: 'checkmark-circle',
        accent: theme.success,
        softBg: theme.successSoft,
      };
    case 'warning':
      return {
        icon: 'warning',
        accent: theme.warning,
        softBg: theme.warningSoft,
      };
    case 'confirm':
      return {
        icon: 'help-circle',
        accent: theme.secondary,
        softBg: theme.secondarySoft,
      };
    case 'info':
    default:
      return {
        icon: 'flower',
        accent: theme.primary,
        softBg: theme.primarySoft,
      };
  }
}

export function SakuraAlertModal() {
  const theme = useSakuraTheme();
  const current = useAlertStore((s) => s.current);
  const close = useAlertStore((s) => s.close);
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    setBusy(false);
  }, [current?.id]);

  if (!current) return null;

  const visuals = getToneVisuals(current.tone, Boolean(current.destructive), theme);
  const hasSecondary = Boolean(current.secondaryLabel || current.tone === 'confirm' || current.onCancel);
  const primaryLabel = current.primaryLabel ?? (current.tone === 'confirm' ? 'Xác nhận' : 'Đã hiểu');
  const secondaryLabel = current.secondaryLabel ?? 'Đóng';

  const handleDismiss = () => {
    if (busy || !current.dismissible) return;
    const cancelCb = current.onCancel;
    close();
    cancelCb?.();
  };

  const handleCancel = () => {
    if (busy) return;
    const cancelCb = current.onCancel;
    close();
    cancelCb?.();
  };

  const handlePrimary = async () => {
    if (busy) return;
    const confirmCb = current.onConfirm;
    if (!confirmCb) {
      close();
      return;
    }
    try {
      const maybePromise = confirmCb();
      if (maybePromise && typeof (maybePromise as Promise<void>).then === 'function') {
        setBusy(true);
        await maybePromise;
      }
      setBusy(false);
      close();
    } catch {
      setBusy(false);
      close();
    }
  };

  return (
    <Modal
      visible
      transparent
      animationType="fade"
      statusBarTranslucent
      onRequestClose={handleDismiss}
    >
      <View style={styles.overlay}>
        <Pressable
          style={StyleSheet.absoluteFill}
          onPress={handleDismiss}
          accessibilityLabel="Đóng thông báo"
        />
        <View
          style={[
            styles.card,
            {
              backgroundColor: theme.card,
              borderColor: theme.borderStrong,
              shadowColor: theme.isDark ? '#000' : '#2B192E',
            },
          ]}
        >
          {/* Top accent ribbon */}
          <View style={[styles.topStrip, { backgroundColor: visuals.accent }]} />

          <View style={styles.body}>
            {/* Header icon + optional badge */}
            <View style={styles.headerRow}>
              <View style={[styles.iconCircle, { backgroundColor: visuals.softBg, borderColor: visuals.accent }]}>
                <Ionicons name={visuals.icon} size={26} color={visuals.accent} />
              </View>
              {current.badge ? (
                <View style={[styles.badgePill, { backgroundColor: visuals.softBg, borderColor: visuals.accent }]}>
                  <Text style={[styles.badgeText, { color: visuals.accent }]} numberOfLines={1}>
                    {current.badge}
                  </Text>
                </View>
              ) : null}
              {current.dismissible ? (
                <Pressable
                  onPress={handleDismiss}
                  hitSlop={10}
                  style={[styles.closeIconBtn, { backgroundColor: theme.bgSoft }]}
                  accessibilityLabel="Đóng"
                >
                  <Ionicons name="close" size={18} color={theme.textSecondary} />
                </Pressable>
              ) : null}
            </View>

            <Text style={[styles.title, { color: theme.text }]}>{current.title}</Text>
            <Text style={[styles.message, { color: theme.textSecondary }]}>{current.message}</Text>

            {current.details && current.details.length > 0 ? (
              <ScrollView
                style={[styles.detailsBox, { backgroundColor: theme.bgSoft, borderColor: theme.border }]}
                contentContainerStyle={styles.detailsContent}
                showsVerticalScrollIndicator
              >
                {current.details.map((line, idx) => (
                  <Text key={idx} style={[styles.detailLine, { color: theme.text }]}>
                    {line}
                  </Text>
                ))}
              </ScrollView>
            ) : null}

            {/* Action buttons */}
            <View style={[styles.actionsRow, hasSecondary ? styles.actionsDual : undefined]}>
              {hasSecondary ? (
                <Pressable
                  disabled={busy}
                  onPress={handleCancel}
                  style={({ pressed }) => [
                    styles.actionBtn,
                    styles.secondaryBtn,
                    {
                      backgroundColor: theme.cardElevated,
                      borderColor: theme.borderStrong,
                      opacity: busy ? 0.5 : pressed ? 0.85 : 1,
                    },
                  ]}
                >
                  <Text style={[styles.actionText, { color: theme.textSecondary }]} numberOfLines={1}>
                    {secondaryLabel}
                  </Text>
                </Pressable>
              ) : null}

              <Pressable
                disabled={busy}
                onPress={handlePrimary}
                style={({ pressed }) => [
                  styles.actionBtn,
                  styles.primaryBtn,
                  {
                    backgroundColor: visuals.accent,
                    opacity: busy ? 0.7 : pressed ? 0.88 : 1,
                  },
                ]}
              >
                {busy ? (
                  <ActivityIndicator size="small" color="#FFFFFF" />
                ) : (
                  <Text style={[styles.actionText, { color: '#FFFFFF' }]} numberOfLines={1}>
                    {primaryLabel}
                  </Text>
                )}
              </Pressable>
            </View>
          </View>
        </View>
      </View>
    </Modal>
  );
}

const styles = StyleSheet.create({
  overlay: {
    flex: 1,
    backgroundColor: 'rgba(20, 12, 28, 0.58)',
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: 20,
    paddingVertical: 24,
  },
  card: {
    width: '100%',
    maxWidth: 420,
    borderRadius: 22,
    borderWidth: 1.5,
    overflow: 'hidden',
    ...Platform.select({
      ios: {
        shadowOffset: { width: 0, height: 12 },
        shadowOpacity: 0.22,
        shadowRadius: 24,
      },
      android: {
        elevation: 12,
      },
      default: {
        shadowOffset: { width: 0, height: 12 },
        shadowOpacity: 0.2,
        shadowRadius: 24,
      },
    }),
  },
  topStrip: {
    height: 5,
    width: '100%',
  },
  body: {
    paddingHorizontal: 20,
    paddingTop: 18,
    paddingBottom: 18,
  },
  headerRow: {
    flexDirection: 'row',
    alignItems: 'center',
    marginBottom: 12,
    gap: 10,
  },
  iconCircle: {
    width: 44,
    height: 44,
    borderRadius: 22,
    borderWidth: 1.5,
    alignItems: 'center',
    justifyContent: 'center',
  },
  badgePill: {
    paddingHorizontal: 10,
    paddingVertical: 4,
    borderRadius: 999,
    borderWidth: 1,
    maxWidth: '62%',
  },
  badgeText: {
    fontSize: 12,
    fontWeight: '800',
  },
  closeIconBtn: {
    marginLeft: 'auto',
    width: 30,
    height: 30,
    borderRadius: 15,
    alignItems: 'center',
    justifyContent: 'center',
  },
  title: {
    fontSize: 18,
    fontWeight: '900',
    lineHeight: 24,
  },
  message: {
    fontSize: 14,
    lineHeight: 21,
    marginTop: 6,
  },
  detailsBox: {
    marginTop: 12,
    maxHeight: 210,
    borderRadius: 14,
    borderWidth: 1,
  },
  detailsContent: {
    padding: 12,
    gap: 6,
  },
  detailLine: {
    fontSize: 13,
    lineHeight: 19,
    fontWeight: '600',
  },
  actionsRow: {
    marginTop: 18,
    flexDirection: 'row',
    gap: 10,
  },
  actionsDual: {
    justifyContent: 'space-between',
  },
  actionBtn: {
    flex: 1,
    minHeight: 44,
    borderRadius: 14,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: 14,
    paddingVertical: 11,
  },
  primaryBtn: {},
  secondaryBtn: {
    borderWidth: 1.5,
  },
  actionText: {
    fontSize: 14.5,
    fontWeight: '800',
  },
});
