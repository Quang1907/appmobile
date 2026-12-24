import crypto from 'node:crypto';
import bcrypt from 'bcryptjs';
import jwt from 'jsonwebtoken';
import type { z } from 'zod';
import { env } from '../../config/env.js';
import { signAccessToken, signRefreshToken, type TokenPayload } from '../../middlewares/auth.middleware.js';
import { AppError } from '../../shared/errors/AppError.js';
import { authRepository } from './auth.repository.js';
import type {
  LoginSchema,
  RefreshTokenSchema,
  RegisterSchema,
  ResetPasswordSchema,
  UpdateProfileSchema,
  UpdateSettingsSchema,
} from './auth.types.js';

function mapSettings(settings: Record<string, unknown> | null) {
  if (!settings) return null;
  return {
    themeMode: settings.theme_mode,
    enableSakuraAnimation: Boolean(settings.enable_sakura_animation),
    showKanji: Boolean(settings.show_kanji),
    showHiragana: Boolean(settings.show_hiragana),
    showKatakana: Boolean(settings.show_katakana),
    showRomaji: Boolean(settings.show_romaji),
    showHanViet: Boolean(settings.show_han_viet),
    showMeaningVi: Boolean(settings.show_meaning_vi),
    showAudio: Boolean(settings.show_audio),
    showExample: Boolean(settings.show_example),
    audioSpeed: Number(settings.audio_speed),
    dailyGoalMinutes: Number(settings.daily_goal_minutes),
    reminderEnabled: Boolean(settings.reminder_enabled),
    reminderTime: settings.reminder_time,
  };
}

function mapUser(user: Record<string, unknown>) {
  return {
    id: Number(user.id),
    email: user.email,
    displayName: user.display_name,
    avatarUrl: user.avatar_url,
    role: user.role,
    plan: user.plan,
    planExpiresAt: user.plan_expires_at,
    targetJlpt: user.target_jlpt,
    xp: Number(user.xp),
    streakDays: Number(user.streak_days),
    chibiCharacter: user.chibi_character,
    chibiOutfit: user.chibi_outfit,
    chibiAccessory: user.chibi_accessory,
  };
}

async function issueSessionForUser(
  userId: number,
  device?: { deviceUid?: string; deviceName?: string; platform?: 'ios' | 'android' | 'web' }
) {
  const [user, settings] = await Promise.all([
    authRepository.findUserProfileById(userId),
    authRepository.findSettingsByUserId(userId),
  ]);

  const payload: TokenPayload = {
    sub: Number(user!.id),
    email: String(user!.email),
    role: user!.role as 'user' | 'admin',
  };
  const accessToken = signAccessToken(payload);
  const refreshToken = signRefreshToken(payload);

  const uid = device?.deviceUid || `dev_${crypto.randomBytes(6).toString('hex')}`;
  const refreshHash = crypto.createHash('sha256').update(refreshToken).digest('hex');

  await authRepository.upsertDevice(
    userId,
    uid,
    device?.deviceName || 'Sakura Device',
    device?.platform || 'web',
    refreshHash
  );

  return {
    accessToken,
    refreshToken,
    deviceUid: uid,
    user: mapUser(user!),
    settings: mapSettings(settings),
  };
}

export const authService = {
  async register(body: z.infer<typeof RegisterSchema>) {
    const emailLower = body.email.toLowerCase();
    const existing = await authRepository.findUserIdByEmail(emailLower);
    if (existing) {
      throw AppError.conflict('Email này đã được đăng ký tài khoản.', 'EMAIL_EXISTS');
    }

    const passwordHash = await bcrypt.hash(body.password, 10);
    const result = await authRepository.createUser(emailLower, passwordHash, body.displayName, body.targetJlpt);
    const userId = Number(result.insertId);
    await authRepository.createDefaultSettings(userId);
    return issueSessionForUser(userId, body);
  },

  async login(body: z.infer<typeof LoginSchema>) {
    const user = await authRepository.findUserByEmail(body.email.toLowerCase());
    if (!user || !user.is_active) {
      throw AppError.unauthorized('INVALID_CREDENTIALS', 'Email hoặc mật khẩu không chính xác.');
    }
    const ok = await bcrypt.compare(body.password, String(user.password_hash));
    if (!ok) {
      throw AppError.unauthorized('INVALID_CREDENTIALS', 'Email hoặc mật khẩu không chính xác.');
    }
    return issueSessionForUser(Number(user.id), body);
  },

  async refresh(body: z.infer<typeof RefreshTokenSchema>) {
    try {
      const decoded = jwt.verify(body.refreshToken, env.JWT_REFRESH_SECRET) as unknown as TokenPayload;
      const hash = crypto.createHash('sha256').update(body.refreshToken).digest('hex');
      const dev = await authRepository.findDeviceByRefreshHash(decoded.sub, hash);
      if (!dev) {
        throw AppError.unauthorized('INVALID_REFRESH', 'Refresh token không hợp lệ.');
      }
      return issueSessionForUser(decoded.sub, {
        deviceUid: body.deviceUid ?? String(dev.device_uid),
        deviceName: String(dev.device_name),
        platform: dev.platform as 'ios' | 'android' | 'web',
      });
    } catch (err) {
      if (err instanceof AppError) throw err;
      throw AppError.unauthorized('INVALID_REFRESH', 'Phiên đăng nhập đã hết hạn.');
    }
  },

  async forgotPassword(email: string) {
    const user = await authRepository.findUserIdByEmail(email.toLowerCase());
    if (!user) {
      return { message: 'Nếu email tồn tại, mã đặt lại mật khẩu đã được tạo.' };
    }
    const resetCode = String(Math.floor(100000 + Math.random() * 900000));
    const hash = crypto.createHash('sha256').update(resetCode).digest('hex');
    const expires = new Date(Date.now() + 15 * 60 * 1000);
    await authRepository.insertPasswordReset(Number(user.id), hash, expires);

    return {
      message: 'Mã khôi phục mật khẩu 6 số đã được gửi (hiệu lực 15 phút).',
      ...(env.NODE_ENV !== 'production' ? { devResetCode: resetCode } : {}),
    };
  },

  async resetPassword(body: z.infer<typeof ResetPasswordSchema>) {
    const user = await authRepository.findUserIdByEmail(body.email.toLowerCase());
    if (!user) {
      throw AppError.badRequest('INVALID_RESET', 'Thông tin đặt lại mật khẩu không hợp lệ.');
    }
    const hash = crypto.createHash('sha256').update(body.resetCode).digest('hex');
    const reset = await authRepository.findValidPasswordReset(Number(user.id), hash);
    if (!reset) {
      throw AppError.badRequest('INVALID_RESET', 'Mã xác nhận không đúng hoặc đã hết hạn.');
    }
    const newHash = await bcrypt.hash(body.newPassword, 10);
    await Promise.all([
      authRepository.updatePasswordHash(Number(user.id), newHash),
      authRepository.markPasswordResetUsed(Number(reset.id)),
    ]);
    return { message: 'Đặt lại mật khẩu thành công! Bạn có thể đăng nhập ngay.' };
  },

  async getMe(userId: number) {
    const [user, settings] = await Promise.all([
      authRepository.findUserProfileById(userId),
      authRepository.findSettingsByUserId(userId),
    ]);
    return { user: mapUser(user!), settings: mapSettings(settings) };
  },

  async updateProfile(userId: number, body: z.infer<typeof UpdateProfileSchema>) {
    const fields: string[] = [];
    const values: unknown[] = [];
    if (body.displayName !== undefined) { fields.push('display_name = ?'); values.push(body.displayName); }
    if (body.targetJlpt !== undefined) { fields.push('target_jlpt = ?'); values.push(body.targetJlpt); }
    if (body.chibiCharacter !== undefined) { fields.push('chibi_character = ?'); values.push(body.chibiCharacter); }
    if (body.chibiOutfit !== undefined) { fields.push('chibi_outfit = ?'); values.push(body.chibiOutfit); }
    if (body.chibiAccessory !== undefined) { fields.push('chibi_accessory = ?'); values.push(body.chibiAccessory); }

    if (fields.length > 0) {
      await authRepository.updateUserFields(userId, fields, values);
    }
    const updated = await authRepository.findCompactProfileById(userId);
    return {
      user: {
        id: Number(updated!.id),
        displayName: updated!.display_name,
        targetJlpt: updated!.target_jlpt,
        chibiCharacter: updated!.chibi_character,
        chibiOutfit: updated!.chibi_outfit,
        chibiAccessory: updated!.chibi_accessory,
        xp: Number(updated!.xp),
        plan: updated!.plan,
      },
    };
  },

  async updateSettings(userId: number, body: z.infer<typeof UpdateSettingsSchema>) {
    const map: Record<string, string> = {
      themeMode: 'theme_mode',
      enableSakuraAnimation: 'enable_sakura_animation',
      showKanji: 'show_kanji',
      showHiragana: 'show_hiragana',
      showKatakana: 'show_katakana',
      showRomaji: 'show_romaji',
      showHanViet: 'show_han_viet',
      showMeaningVi: 'show_meaning_vi',
      showAudio: 'show_audio',
      showExample: 'show_example',
      audioSpeed: 'audio_speed',
      dailyGoalMinutes: 'daily_goal_minutes',
      reminderEnabled: 'reminder_enabled',
      reminderTime: 'reminder_time',
    };

    const sets: string[] = [];
    const vals: unknown[] = [];
    for (const [k, col] of Object.entries(map)) {
      const val = (body as Record<string, unknown>)[k];
      if (val !== undefined) {
        sets.push(`${col} = ?`);
        vals.push(typeof val === 'boolean' ? (val ? 1 : 0) : val);
      }
    }
    if (sets.length > 0) {
      await authRepository.updateSettingsFields(userId, sets, vals);
    }
    const updated = await authRepository.findSettingsByUserId(userId);
    return { settings: mapSettings(updated) };
  },

  async listDevices(userId: number) {
    const devices = await authRepository.findDevicesByUserId(userId);
    return { devices };
  },

  async deleteDevice(deviceId: number, userId: number) {
    await authRepository.deleteDevice(deviceId, userId);
    return { deleted: true };
  },

  async upgradeSubscription(userId: number, plan: 'FREE' | 'PRO') {
    const expires = plan === 'PRO' ? new Date(Date.now() + 365 * 24 * 60 * 60 * 1000) : null;
    await authRepository.updatePlan(userId, plan, expires);
    return {
      plan,
      planExpiresAt: expires,
      message:
        plan === 'PRO'
          ? 'Chào mừng bạn đến với Sakura PRO! Toàn bộ gói Offline N5–N1 & AI Teacher nâng cao đã mở khóa.'
          : 'Đã chuyển về gói FREE.',
    };
  },

  async deleteAccount(userId: number, password: string) {
    const user = await authRepository.findUserCredentialsById(userId);
    if (!user) throw AppError.notFound('Không tìm thấy tài khoản.');
    if (user.role === 'admin') {
      throw AppError.forbidden('ADMIN_PROTECTED', 'Tài khoản quản trị viên không thể tự xóa qua ứng dụng.');
    }
    const ok = await bcrypt.compare(password, String(user.password_hash));
    if (!ok) {
      throw AppError.unauthorized('INVALID_PASSWORD', 'Mật khẩu xác nhận không chính xác.');
    }
    await authRepository.deleteUserById(userId);
    return {
      deleted: true,
      message: 'Tài khoản và toàn bộ dữ liệu học tập cá nhân đã được xóa vĩnh viễn.',
    };
  },
};
