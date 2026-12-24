import { z } from 'zod';

export const SyncMutationSchema = z.object({
  clientMutationId: z.string().min(4).max(128),
  entityType: z.enum(['review', 'settings', 'progress', 'learning_event', 'notification_pref']),
  entityId: z.string().max(64),
  operation: z.enum(['upsert', 'delete', 'review_submit', 'settings_update']),
  payload: z.record(z.unknown()),
  clientTimestamp: z.string().datetime(),
});

export const SyncPushSchema = z.object({
  deviceUid: z.string().min(2).max(128),
  mutations: z.array(SyncMutationSchema).max(200),
});

export type SyncPushInput = z.infer<typeof SyncPushSchema>;
