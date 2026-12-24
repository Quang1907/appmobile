import { z } from "zod";

export const RegisterSchema = z.object({
  email: z.string().email("Email không hợp lệ").max(255),
  password: z.string().min(6, "Mật khẩu tối thiểu 6 ký tự").max(128),
  displayName: z.string().min(2, "Tên hiển thị tối thiểu 2 ký tự").max(120),
  targetJlpt: z.enum(["N5", "N4", "N3", "N2", "N1"]).optional().default("N5"),
  deviceUid: z.string().max(128).optional(),
  deviceName: z.string().max(150).optional(),
  platform: z.enum(["ios", "android", "web"]).optional().default("web"),
});

export const LoginSchema = z.object({
  email: z.string().email(),
  password: z.string().min(1),
  deviceUid: z.string().max(128).optional(),
  deviceName: z.string().max(150).optional(),
  platform: z.enum(["ios", "android", "web"]).optional().default("web"),
});

export const RefreshTokenSchema = z.object({
  refreshToken: z.string().min(10),
  deviceUid: z.string().optional(),
});

export const ForgotPasswordSchema = z.object({
  email: z.string().email(),
});

export const ResetPasswordSchema = z.object({
  email: z.string().email(),
  resetCode: z.string().length(6),
  newPassword: z.string().min(6).max(128),
});

export const UpdateProfileSchema = z.object({
  displayName: z.string().min(2).max(120).optional(),
  targetJlpt: z.enum(["N5", "N4", "N3", "N2", "N1"]).optional(),
  chibiCharacter: z.string().max(40).optional(),
  chibiOutfit: z.string().max(40).optional(),
  chibiAccessory: z.string().max(40).optional(),
});

export const UpdateSettingsSchema = z.object({
  themeMode: z.enum(["light", "dark", "system"]).optional(),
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
});

export const UpgradeSubscriptionSchema = z.object({
  plan: z.enum(["FREE", "PRO"]),
});

export const DeleteAccountSchema = z.object({
  password: z
    .string()
    .min(1, "Vui lòng nhập mật khẩu để xác nhận xóa tài khoản."),
});
