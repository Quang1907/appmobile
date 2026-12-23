import crypto from 'node:crypto';
import bcrypt from 'bcryptjs';
import { Router } from 'express';
import jwt from 'jsonwebtoken';
import { z } from 'zod';
import { env } from '../../config/env.js';
import { executeSql, queryOne, queryRows } from '../../db/pool.js';
import {
  requireAuth,
  signAccessToken,
  signRefreshToken,
  type TokenPayload,
} from '../../middlewares/auth.middleware.js';
import { authRateLimiter } from '../../middlewares/security.middleware.js';

export const authRouter = Router();

const RegisterSchema = z.object({
  email: z.string().email('Email không hợp lệ').max(255),
  password: z.string().min(6, 'Mật khẩu tối thiểu 6 ký tự').max(128),
  displayName: z.string().min(2, 'Tên hiển thị tối thiểu 2 ký tự').max(120),
  targetJlpt: z.enum(['N5', 'N4', 'N3', 'N2', 'N1']).optional().default('N5'),
  deviceUid: z.string().max(128).optional(),
  deviceName: z.string().max(150).optional(),
  platform: z.enum(['ios', 'android', 'web']).optional().default('web'),
});

const LoginSchema = z.object({
  email: z.string().email(),
  password: z.string().min(1),
  deviceUid: z.string().max(128).optional(),
  deviceName: z.string().max(150).optional(),
  platform: z.enum(['ios', 'android', 'web']).optional().default('web'),
});

async function issueSessionForUser(
  userId: number,
  device?: { deviceUid?: string; deviceName?: string; platform?: 'ios' | 'android' | 'web' }
) {
  const user = await queryOne(
    `SELECT id, email, display_name, avatar_url, role, plan, plan_expires_at, target_jlpt, xp, streak_days,
            chibi_character, chibi_outfit, chibi_accessory, created_at
     FROM users WHERE id = ?`,
    [userId]
  );
  const settings = await queryOne('SELECT * FROM user_settings WHERE user_id = ?', [userId]);

  const payload: TokenPayload = {
    sub: Number(user!.id),
    email: String(user!.email),
    role: user!.role as 'user' | 'admin',
  };
  const accessToken = signAccessToken(payload);
  const refreshToken = signRefreshToken(payload);

  const uid = device?.deviceUid || `dev_${crypto.randomBytes(6).toString('hex')}`;
  const refreshHash = crypto.createHash('sha256').update(refreshToken).digest('hex');

  await executeSql(
    `INSERT INTO user_devices (user_id, device_uid, device_name, platform, app_version, refresh_token_hash, last_active_at)
     VALUES (?, ?, ?, ?, '1.0.0', ?, NOW())
     ON DUPLICATE KEY UPDATE device_name=VALUES(device_name), platform=VALUES(platform), refresh_token_hash=VALUES(refresh_token_hash), last_active_at=NOW()`,
    [userId, uid, device?.deviceName || 'Sakura Device', device?.platform || 'web', refreshHash]
  );

  return {
    accessToken,
    refreshToken,
    deviceUid: uid,
    user: {
      id: Number(user!.id),
      email: user!.email,
      displayName: user!.display_name,
      avatarUrl: user!.avatar_url,
      role: user!.role,
      plan: user!.plan,
      planExpiresAt: user!.plan_expires_at,
      targetJlpt: user!.target_jlpt,
      xp: Number(user!.xp),
      streakDays: Number(user!.streak_days),
      chibiCharacter: user!.chibi_character,
      chibiOutfit: user!.chibi_outfit,
      chibiAccessory: user!.chibi_accessory,
    },
    settings: settings
      ? {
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
        }
      : null,
  };
}

authRouter.post('/register', authRateLimiter, async (req, res, next) => {
  try {
    const body = RegisterSchema.parse(req.body);
    const existing = await queryOne('SELECT id FROM users WHERE email = ?', [body.email.toLowerCase()]);
    if (existing) {
      res.status(409).json({ error: 'EMAIL_EXISTS', message: 'Email này đã được đăng ký tài khoản.' });
      return;
    }

    const passwordHash = await bcrypt.hash(body.password, 10);
    const result = await executeSql(
      `INSERT INTO users (email, password_hash, display_name, target_jlpt, role, plan)
       VALUES (?, ?, ?, ?, 'user', 'FREE')`,
      [body.email.toLowerCase(), passwordHash, body.displayName, body.targetJlpt]
    );
    const userId = Number(result.insertId);
    await executeSql('INSERT INTO user_settings (user_id) VALUES (?)', [userId]);

    const session = await issueSessionForUser(userId, body);
    res.status(201).json(session);
  } catch (err) {
    next(err);
  }
});

authRouter.post('/login', authRateLimiter, async (req, res, next) => {
  try {
    const body = LoginSchema.parse(req.body);
    const user = await queryOne(
      'SELECT id, password_hash, is_active FROM users WHERE email = ?',
      [body.email.toLowerCase()]
    );
    if (!user || !user.is_active) {
      res.status(401).json({ error: 'INVALID_CREDENTIALS', message: 'Email hoặc mật khẩu không chính xác.' });
      return;
    }

    const ok = await bcrypt.compare(body.password, String(user.password_hash));
    if (!ok) {
      res.status(401).json({ error: 'INVALID_CREDENTIALS', message: 'Email hoặc mật khẩu không chính xác.' });
      return;
    }

    const session = await issueSessionForUser(Number(user.id), body);
    res.json(session);
  } catch (err) {
    next(err);
  }
});

authRouter.post('/refresh', async (req, res, next) => {
  try {
    const { refreshToken, deviceUid } = z
      .object({ refreshToken: z.string().min(10), deviceUid: z.string().optional() })
      .parse(req.body);

    const decoded = jwt.verify(refreshToken, env.JWT_REFRESH_SECRET) as unknown as TokenPayload;
    const hash = crypto.createHash('sha256').update(refreshToken).digest('hex');
    const dev = await queryOne(
      'SELECT id, device_uid, device_name, platform FROM user_devices WHERE user_id = ? AND refresh_token_hash = ?',
      [decoded.sub, hash]
    );
    if (!dev) {
      res.status(401).json({ error: 'INVALID_REFRESH', message: 'Refresh token không hợp lệ.' });
      return;
    }

    const session = await issueSessionForUser(decoded.sub, {
      deviceUid: deviceUid ?? String(dev.device_uid),
      deviceName: String(dev.device_name),
      platform: dev.platform as 'ios' | 'android' | 'web',
    });
    res.json(session);
  } catch {
    res.status(401).json({ error: 'INVALID_REFRESH', message: 'Phiên đăng nhập đã hết hạn.' });
  }
});

authRouter.post('/forgot-password', authRateLimiter, async (req, res, next) => {
  try {
    const { email } = z.object({ email: z.string().email() }).parse(req.body);
    const user = await queryOne('SELECT id FROM users WHERE email = ?', [email.toLowerCase()]);
    if (!user) {
      // Avoid account enumeration while returning helpful dev info
      res.json({ message: 'Nếu email tồn tại, mã đặt lại mật khẩu đã được tạo.' });
      return;
    }
    const resetCode = String(Math.floor(100000 + Math.random() * 900000));
    const hash = crypto.createHash('sha256').update(resetCode).digest('hex');
    const expires = new Date(Date.now() + 15 * 60 * 1000);

    await executeSql(
      'INSERT INTO password_resets (user_id, reset_code_hash, expires_at) VALUES (?, ?, ?)',
      [user.id, hash, expires]
    );

    res.json({
      message: 'Mã khôi phục mật khẩu 6 số đã được gửi (hiệu lực 15 phút).',
      ...(env.NODE_ENV !== 'production' ? { devResetCode: resetCode } : {}),
    });
  } catch (err) {
    next(err);
  }
});

authRouter.post('/reset-password', authRateLimiter, async (req, res, next) => {
  try {
    const body = z
      .object({
        email: z.string().email(),
        resetCode: z.string().length(6),
        newPassword: z.string().min(6).max(128),
      })
      .parse(req.body);

    const user = await queryOne('SELECT id FROM users WHERE email = ?', [body.email.toLowerCase()]);
    if (!user) {
      res.status(400).json({ error: 'INVALID_RESET', message: 'Thông tin đặt lại mật khẩu không hợp lệ.' });
      return;
    }
    const hash = crypto.createHash('sha256').update(body.resetCode).digest('hex');
    const reset = await queryOne(
      `SELECT id FROM password_resets
       WHERE user_id = ? AND reset_code_hash = ? AND used_at IS NULL AND expires_at > NOW()
       ORDER BY id DESC LIMIT 1`,
      [user.id, hash]
    );
    if (!reset) {
      res.status(400).json({ error: 'INVALID_RESET', message: 'Mã xác nhận không đúng hoặc đã hết hạn.' });
      return;
    }

    const newHash = await bcrypt.hash(body.newPassword, 10);
    await executeSql('UPDATE users SET password_hash = ? WHERE id = ?', [newHash, user.id]);
    await executeSql('UPDATE password_resets SET used_at = NOW() WHERE id = ?', [reset.id]);
    res.json({ message: 'Đặt lại mật khẩu thành công! Bạn có thể đăng nhập ngay.' });
  } catch (err) {
    next(err);
  }
});

authRouter.get('/me', requireAuth, async (req, res, next) => {
  try {
    const user = await queryOne(
      `SELECT id, email, display_name, avatar_url, role, plan, plan_expires_at, target_jlpt, xp, streak_days,
              chibi_character, chibi_outfit, chibi_accessory, created_at
       FROM users WHERE id = ?`,
      [req.user!.id]
    );
    const settings = await queryOne('SELECT * FROM user_settings WHERE user_id = ?', [req.user!.id]);
    res.json({
      user: {
        id: Number(user!.id),
        email: user!.email,
        displayName: user!.display_name,
        avatarUrl: user!.avatar_url,
        role: user!.role,
        plan: user!.plan,
        planExpiresAt: user!.plan_expires_at,
        targetJlpt: user!.target_jlpt,
        xp: Number(user!.xp),
        streakDays: Number(user!.streak_days),
        chibiCharacter: user!.chibi_character,
        chibiOutfit: user!.chibi_outfit,
        chibiAccessory: user!.chibi_accessory,
      },
      settings: settings
        ? {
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
          }
        : null,
    });
  } catch (err) {
    next(err);
  }
});

authRouter.patch('/profile', requireAuth, async (req, res, next) => {
  try {
    const body = z
      .object({
        displayName: z.string().min(2).max(120).optional(),
        targetJlpt: z.enum(['N5', 'N4', 'N3', 'N2', 'N1']).optional(),
        chibiCharacter: z.string().max(40).optional(),
        chibiOutfit: z.string().max(40).optional(),
        chibiAccessory: z.string().max(40).optional(),
      })
      .parse(req.body);

    const fields: string[] = [];
    const values: unknown[] = [];
    if (body.displayName !== undefined) { fields.push('display_name = ?'); values.push(body.displayName); }
    if (body.targetJlpt !== undefined) { fields.push('target_jlpt = ?'); values.push(body.targetJlpt); }
    if (body.chibiCharacter !== undefined) { fields.push('chibi_character = ?'); values.push(body.chibiCharacter); }
    if (body.chibiOutfit !== undefined) { fields.push('chibi_outfit = ?'); values.push(body.chibiOutfit); }
    if (body.chibiAccessory !== undefined) { fields.push('chibi_accessory = ?'); values.push(body.chibiAccessory); }

    if (fields.length > 0) {
      values.push(req.user!.id);
      await executeSql(`UPDATE users SET ${fields.join(', ')} WHERE id = ?`, values);
    }

    const updated = await queryOne(
      'SELECT id, display_name, target_jlpt, chibi_character, chibi_outfit, chibi_accessory, xp, plan FROM users WHERE id = ?',
      [req.user!.id]
    );
    res.json({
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
    });
  } catch (err) {
    next(err);
  }
});

authRouter.put('/settings', requireAuth, async (req, res, next) => {
  try {
    const body = z
      .object({
        themeMode: z.enum(['light', 'dark', 'system']).optional(),
        enableSakuraAnimation: z.boolean().optional(),
        showKanji: z.boolean().optional(),
        showHiragana: z.boolean().optional(),
        showKatakana: z.boolean().optional(),
        showRomaji: z.boolean().optional(),
        showHanViet: z.boolean().optional(),
        showMeaningVi: z.boolean().optional(),
        showAudio: z.boolean().optional(),
        showExample: z.boolean().optional(),
        audioSpeed: z.number().min(0.5).max(1.5).optional(),
        dailyGoalMinutes: z.number().int().min(5).max(240).optional(),
        reminderEnabled: z.boolean().optional(),
        reminderTime: z.string().max(8).optional(),
      })
      .parse(req.body);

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
      vals.push(req.user!.id);
      await executeSql(`UPDATE user_settings SET ${sets.join(', ')} WHERE user_id = ?`, vals);
    }

    const updated = await queryOne('SELECT * FROM user_settings WHERE user_id = ?', [req.user!.id]);
    res.json({
      settings: {
        themeMode: updated!.theme_mode,
        enableSakuraAnimation: Boolean(updated!.enable_sakura_animation),
        showKanji: Boolean(updated!.show_kanji),
        showHiragana: Boolean(updated!.show_hiragana),
        showKatakana: Boolean(updated!.show_katakana),
        showRomaji: Boolean(updated!.show_romaji),
        showHanViet: Boolean(updated!.show_han_viet),
        showMeaningVi: Boolean(updated!.show_meaning_vi),
        showAudio: Boolean(updated!.show_audio),
        showExample: Boolean(updated!.show_example),
        audioSpeed: Number(updated!.audio_speed),
        dailyGoalMinutes: Number(updated!.daily_goal_minutes),
        reminderEnabled: Boolean(updated!.reminder_enabled),
        reminderTime: updated!.reminder_time,
      },
    });
  } catch (err) {
    next(err);
  }
});

authRouter.get('/devices', requireAuth, async (req, res, next) => {
  try {
    const devices = await queryRows(
      `SELECT id, device_uid, device_name, platform, app_version, last_sync_at, last_active_at, created_at
       FROM user_devices WHERE user_id = ? ORDER BY last_active_at DESC`,
      [req.user!.id]
    );
    res.json({ devices });
  } catch (err) {
    next(err);
  }
});

authRouter.delete('/devices/:deviceId', requireAuth, async (req, res, next) => {
  try {
    const deviceId = Number(req.params.deviceId);
    await executeSql('DELETE FROM user_devices WHERE id = ? AND user_id = ?', [deviceId, req.user!.id]);
    res.json({ deleted: true });
  } catch (err) {
    next(err);
  }
});

authRouter.post('/subscription/upgrade', requireAuth, async (req, res, next) => {
  try {
    const { plan } = z.object({ plan: z.enum(['FREE', 'PRO']) }).parse(req.body);
    const expires = plan === 'PRO' ? new Date(Date.now() + 365 * 24 * 60 * 60 * 1000) : null;
    await executeSql('UPDATE users SET plan = ?, plan_expires_at = ? WHERE id = ?', [plan, expires, req.user!.id]);
    res.json({
      plan,
      planExpiresAt: expires,
      message: plan === 'PRO' ? 'Chào mừng bạn đến với Sakura PRO! Toàn bộ gói Offline N5–N1 & AI Teacher nâng cao đã mở khóa.' : 'Đã chuyển về gói FREE.',
    });
  } catch (err) {
    next(err);
  }
});

/**
 * Mandatory for Apple App Store (Guideline 5.1.1(v)) & Google Play Data Safety:
 * Allows authenticated users to permanently delete their account and all personal progress/data.
 */
authRouter.delete('/account', requireAuth, async (req, res, next) => {
  try {
    const body = z
      .object({
        password: z.string().min(1, 'Vui lòng nhập mật khẩu để xác nhận xóa tài khoản.'),
      })
      .parse(req.body);

    const user = await queryOne('SELECT id, password_hash, role FROM users WHERE id = ?', [req.user!.id]);
    if (!user) {
      res.status(404).json({ error: 'NOT_FOUND', message: 'Không tìm thấy tài khoản.' });
      return;
    }
    if (user.role === 'admin') {
      res.status(403).json({ error: 'ADMIN_PROTECTED', message: 'Tài khoản quản trị viên không thể tự xóa qua ứng dụng.' });
      return;
    }

    const ok = await bcrypt.compare(body.password, String(user.password_hash));
    if (!ok) {
      res.status(401).json({ error: 'INVALID_PASSWORD', message: 'Mật khẩu xác nhận không chính xác.' });
      return;
    }

    await executeSql('DELETE FROM users WHERE id = ?', [req.user!.id]);
    res.json({
      deleted: true,
      message: 'Tài khoản và toàn bộ dữ liệu học tập cá nhân đã được xóa vĩnh viễn.',
    });
  } catch (err) {
    next(err);
  }
});
