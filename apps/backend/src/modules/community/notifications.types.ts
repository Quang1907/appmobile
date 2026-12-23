import { z } from 'zod';

const TimeRegex = /^([01]\d|2[0-3]):[0-5]\d$/;

export const UpdateNotificationPrefsSchema = z.object({
  dailyReminderEnabled: z.boolean().optional(),
  dueReviewEnabled: z.boolean().optional(),
  overdueAlertEnabled: z.boolean().optional(),
  weakClusterEnabled: z.boolean().optional(),
  goalReminderEnabled: z.boolean().optional(),
  weeklyReportEnabled: z.boolean().optional(),
  reminderTime: z.string().regex(TimeRegex, 'Định dạng giờ phải là HH:mm').optional(),
  reminderDays: z
    .array(z.enum(['mon', 'tue', 'wed', 'thu', 'fri', 'sat', 'sun']))
    .min(1)
    .max(7)
    .optional(),
  frequency: z.enum(['daily', 'weekdays', 'smart_adaptive']).optional(),
  quietStart: z.string().regex(TimeRegex, 'Định dạng giờ yên lặng phải là HH:mm').optional(),
  quietEnd: z.string().regex(TimeRegex, 'Định dạng giờ yên lặng phải là HH:mm').optional(),
  timezone: z.string().min(2).max(64).optional(),
});

export type UpdateNotificationPrefsInput = z.infer<typeof UpdateNotificationPrefsSchema>;
