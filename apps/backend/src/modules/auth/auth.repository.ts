import { executeSql, queryOne, queryRows } from '../../db/pool.js';

export const authRepository = {
  findUserProfileById(userId: number) {
    return queryOne(
      `SELECT id, email, display_name, avatar_url, role, plan, plan_expires_at, target_jlpt, xp, streak_days,
              chibi_character, chibi_outfit, chibi_accessory, created_at
       FROM users WHERE id = ?`,
      [userId]
    );
  },

  findUserByEmail(email: string) {
    return queryOne('SELECT id, password_hash, is_active FROM users WHERE email = ?', [email]);
  },

  findUserIdByEmail(email: string) {
    return queryOne('SELECT id FROM users WHERE email = ?', [email]);
  },

  findUserCredentialsById(userId: number) {
    return queryOne('SELECT id, password_hash, role FROM users WHERE id = ?', [userId]);
  },

  findSettingsByUserId(userId: number) {
    return queryOne('SELECT * FROM user_settings WHERE user_id = ?', [userId]);
  },

  createUser(email: string, passwordHash: string, displayName: string, targetJlpt: string) {
    return executeSql(
      `INSERT INTO users (email, password_hash, display_name, target_jlpt, role, plan)
       VALUES (?, ?, ?, ?, 'user', 'FREE')`,
      [email, passwordHash, displayName, targetJlpt]
    );
  },

  createDefaultSettings(userId: number) {
    return executeSql('INSERT INTO user_settings (user_id) VALUES (?)', [userId]);
  },

  upsertDevice(userId: number, uid: string, deviceName: string, platform: string, refreshHash: string) {
    return executeSql(
      `INSERT INTO user_devices (user_id, device_uid, device_name, platform, app_version, refresh_token_hash, last_active_at)
       VALUES (?, ?, ?, ?, '1.0.0', ?, NOW())
       ON DUPLICATE KEY UPDATE device_name=VALUES(device_name), platform=VALUES(platform), refresh_token_hash=VALUES(refresh_token_hash), last_active_at=NOW()`,
      [userId, uid, deviceName, platform, refreshHash]
    );
  },

  findDeviceByRefreshHash(userId: number, refreshHash: string) {
    return queryOne(
      'SELECT id, device_uid, device_name, platform FROM user_devices WHERE user_id = ? AND refresh_token_hash = ?',
      [userId, refreshHash]
    );
  },

  insertPasswordReset(userId: number, codeHash: string, expiresAt: Date) {
    return executeSql(
      'INSERT INTO password_resets (user_id, reset_code_hash, expires_at) VALUES (?, ?, ?)',
      [userId, codeHash, expiresAt]
    );
  },

  findValidPasswordReset(userId: number, codeHash: string) {
    return queryOne(
      `SELECT id FROM password_resets
       WHERE user_id = ? AND reset_code_hash = ? AND used_at IS NULL AND expires_at > NOW()
       ORDER BY id DESC LIMIT 1`,
      [userId, codeHash]
    );
  },

  updatePasswordHash(userId: number, passwordHash: string) {
    return executeSql('UPDATE users SET password_hash = ? WHERE id = ?', [passwordHash, userId]);
  },

  markPasswordResetUsed(resetId: number) {
    return executeSql('UPDATE password_resets SET used_at = NOW() WHERE id = ?', [resetId]);
  },

  updateUserFields(userId: number, fields: string[], values: unknown[]) {
    return executeSql(`UPDATE users SET ${fields.join(', ')} WHERE id = ?`, [...values, userId]);
  },

  findCompactProfileById(userId: number) {
    return queryOne(
      'SELECT id, display_name, target_jlpt, chibi_character, chibi_outfit, chibi_accessory, xp, plan FROM users WHERE id = ?',
      [userId]
    );
  },

  updateSettingsFields(userId: number, sets: string[], values: unknown[]) {
    return executeSql(`UPDATE user_settings SET ${sets.join(', ')} WHERE user_id = ?`, [...values, userId]);
  },

  findDevicesByUserId(userId: number) {
    return queryRows(
      `SELECT id, device_uid, device_name, platform, app_version, last_sync_at, last_active_at, created_at
       FROM user_devices WHERE user_id = ? ORDER BY last_active_at DESC`,
      [userId]
    );
  },

  deleteDevice(deviceId: number, userId: number) {
    return executeSql('DELETE FROM user_devices WHERE id = ? AND user_id = ?', [deviceId, userId]);
  },

  updatePlan(userId: number, plan: 'FREE' | 'PRO', expiresAt: Date | null) {
    return executeSql('UPDATE users SET plan = ?, plan_expires_at = ? WHERE id = ?', [plan, expiresAt, userId]);
  },

  deleteUserById(userId: number) {
    return executeSql('DELETE FROM users WHERE id = ?', [userId]);
  },
};
