import AsyncStorage from '@react-native-async-storage/async-storage';
import { Platform } from 'react-native';

export interface NotificationPrefsDto {
  dailyReminderEnabled: boolean;
  dueReviewEnabled: boolean;
  overdueAlertEnabled: boolean;
  weakClusterEnabled: boolean;
  goalReminderEnabled: boolean;
  weeklyReportEnabled: boolean;
  reminderTime: string; // HH:mm
  reminderDays: string[];
  frequency: 'daily' | 'weekdays' | 'smart_adaptive';
  quietStart: string; // HH:mm
  quietEnd: string; // HH:mm
  timezone: string;
  lastNotifiedAt: string | null;
}

const LAST_NOTIF_KEY = 'sakura_last_reminder_dedup_key_v1';

function parseHHMM(hhmm: string): number {
  const [h, m] = hhmm.split(':').map((n) => parseInt(n, 10));
  if (Number.isNaN(h) || Number.isNaN(m)) return 0;
  return h * 60 + m;
}

export function isWithinQuietHours(prefs: Pick<NotificationPrefsDto, 'quietStart' | 'quietEnd'>, now = new Date()): boolean {
  const cur = now.getHours() * 60 + now.getMinutes();
  const start = parseHHMM(prefs.quietStart);
  const end = parseHHMM(prefs.quietEnd);
  if (start <= end) {
    return cur >= start && cur < end;
  }
  // Overnight quiet window (e.g., 22:30 -> 07:00)
  return cur >= start || cur < end;
}

export function isAllowedReminderDay(prefs: Pick<NotificationPrefsDto, 'reminderDays' | 'frequency'>, now = new Date()): boolean {
  const dayKeys = ['sun', 'mon', 'tue', 'wed', 'thu', 'fri', 'sat'];
  const todayKey = dayKeys[now.getDay()] ?? 'mon';
  if (prefs.frequency === 'weekdays' && (todayKey === 'sat' || todayKey === 'sun')) {
    return false;
  }
  return prefs.reminderDays.includes(todayKey);
}

export async function requestBrowserNotificationPermission(): Promise<'granted' | 'denied' | 'unsupported'> {
  if (Platform.OS !== 'web' || typeof window === 'undefined' || !('Notification' in window)) {
    return 'unsupported';
  }
  if (window.Notification.permission === 'granted') return 'granted';
  try {
    const res = await window.Notification.requestPermission();
    return res === 'granted' ? 'granted' : 'denied';
  } catch {
    return 'denied';
  }
}

/**
 * Evaluates reminder preferences + live overdue/due/weak cluster state and delivers
 * at most ONE deduplicated reminder per day/slot while respecting quiet hours.
 */
export async function triggerSmartReminderIfEligible(params: {
  prefs: NotificationPrefsDto;
  overdueCount: number;
  dueCount: number;
  topClusterTitle?: string | null;
}): Promise<{ sent: boolean; channel: 'web_notification' | 'in_app_ready' | 'skipped'; reason: string; title?: string; body?: string }> {
  const { prefs, overdueCount, dueCount, topClusterTitle } = params;
  const now = new Date();

  if (!prefs.dailyReminderEnabled && !prefs.dueReviewEnabled && !prefs.overdueAlertEnabled) {
    return { sent: false, channel: 'skipped', reason: 'Người dùng đang tắt nhắc nhở.' };
  }
  if (isWithinQuietHours(prefs, now)) {
    return { sent: false, channel: 'skipped', reason: 'Đang trong khung giờ yên lặng.' };
  }
  if (!isAllowedReminderDay(prefs, now)) {
    return { sent: false, channel: 'skipped', reason: 'Không nằm trong ngày nhắc đã chọn.' };
  }

  let title = '🌸 Đã đến giờ học Sakura Japanese!';
  let body = 'Dành 10 phút hôm nay để giữ vững chuỗi ngày học tiếng Nhật nhé.';
  let slotType = 'daily';

  if (overdueCount > 0 && prefs.overdueAlertEnabled) {
    title = `⏰ Bạn có ${overdueCount} kiến thức quá hạn ôn!`;
    body = 'Ôn ngay trong Trung tâm Học tập Thông minh để khôi phục trí nhớ trước khi quên.';
    slotType = 'overdue';
  } else if (dueCount > 0 && prefs.dueReviewEnabled) {
    title = `📚 ${dueCount} thẻ đến hạn ôn hôm nay`;
    body = topClusterTitle
      ? `Ưu tiên củng cố nhóm "${topClusterTitle}" và hoàn thành lịch ôn hôm nay.`
      : 'Hoàn thành lịch ôn SRS hôm nay để duy trì độ ghi nhớ >90%.';
    slotType = 'due';
  } else if (topClusterTitle && prefs.weakClusterEnabled) {
    title = `🎯 Gợi ý khắc phục điểm yếu`;
    body = `Hãy làm nhanh 5 câu bài tập cá nhân hóa cho nhóm "${topClusterTitle}".`;
    slotType = 'weak_cluster';
  }

  const dedupKey = `${now.toISOString().slice(0, 10)}_${slotType}_${prefs.reminderTime}`;
  const lastKey = await AsyncStorage.getItem(LAST_NOTIF_KEY).catch(() => null);
  if (lastKey === dedupKey) {
    return { sent: false, channel: 'skipped', reason: 'Đã gửi nhắc nhở cho khung giờ này (chống trùng lặp).' };
  }

  await AsyncStorage.setItem(LAST_NOTIF_KEY, dedupKey).catch(() => {});

  if (
    Platform.OS === 'web' &&
    typeof window !== 'undefined' &&
    'Notification' in window &&
    window.Notification.permission === 'granted'
  ) {
    try {
      new window.Notification(title, { body });
      return { sent: true, channel: 'web_notification', reason: 'Đã gửi Web Notification.', title, body };
    } catch {
      // fall through to in-app ready
    }
  }

  return { sent: true, channel: 'in_app_ready', reason: 'Sẵn sàng hiển thị nhắc nhở trong ứng dụng.', title, body };
}
