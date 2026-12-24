import type { NextFunction, Request, Response } from 'express';
import { authService } from './auth.service.js';
import {
  DeleteAccountSchema,
  ForgotPasswordSchema,
  LoginSchema,
  RefreshTokenSchema,
  RegisterSchema,
  ResetPasswordSchema,
  UpdateProfileSchema,
  UpdateSettingsSchema,
  UpgradeSubscriptionSchema,
} from './auth.types.js';

export const authController = {
  async register(req: Request, res: Response, next: NextFunction) {
    try {
      const body = RegisterSchema.parse(req.body);
      const session = await authService.register(body);
      res.status(201).json(session);
    } catch (err) {
      next(err);
    }
  },

  async login(req: Request, res: Response, next: NextFunction) {
    try {
      const body = LoginSchema.parse(req.body);
      const session = await authService.login(body);
      res.json(session);
    } catch (err) {
      next(err);
    }
  },

  async refresh(req: Request, res: Response, next: NextFunction) {
    try {
      const body = RefreshTokenSchema.parse(req.body);
      const session = await authService.refresh(body);
      res.json(session);
    } catch (err) {
      next(err);
    }
  },

  async forgotPassword(req: Request, res: Response, next: NextFunction) {
    try {
      const { email } = ForgotPasswordSchema.parse(req.body);
      const result = await authService.forgotPassword(email);
      res.json(result);
    } catch (err) {
      next(err);
    }
  },

  async resetPassword(req: Request, res: Response, next: NextFunction) {
    try {
      const body = ResetPasswordSchema.parse(req.body);
      const result = await authService.resetPassword(body);
      res.json(result);
    } catch (err) {
      next(err);
    }
  },

  async me(req: Request, res: Response, next: NextFunction) {
    try {
      const result = await authService.getMe(req.user!.id);
      res.json(result);
    } catch (err) {
      next(err);
    }
  },

  async updateProfile(req: Request, res: Response, next: NextFunction) {
    try {
      const body = UpdateProfileSchema.parse(req.body);
      const result = await authService.updateProfile(req.user!.id, body);
      res.json(result);
    } catch (err) {
      next(err);
    }
  },

  async updateSettings(req: Request, res: Response, next: NextFunction) {
    try {
      const body = UpdateSettingsSchema.parse(req.body);
      const result = await authService.updateSettings(req.user!.id, body);
      res.json(result);
    } catch (err) {
      next(err);
    }
  },

  async listDevices(req: Request, res: Response, next: NextFunction) {
    try {
      const result = await authService.listDevices(req.user!.id);
      res.json(result);
    } catch (err) {
      next(err);
    }
  },

  async deleteDevice(req: Request, res: Response, next: NextFunction) {
    try {
      const result = await authService.deleteDevice(Number(req.params.deviceId), req.user!.id);
      res.json(result);
    } catch (err) {
      next(err);
    }
  },

  async upgradeSubscription(req: Request, res: Response, next: NextFunction) {
    try {
      const { plan } = UpgradeSubscriptionSchema.parse(req.body);
      const result = await authService.upgradeSubscription(req.user!.id, plan);
      res.json(result);
    } catch (err) {
      next(err);
    }
  },

  async deleteAccount(req: Request, res: Response, next: NextFunction) {
    try {
      const { password } = DeleteAccountSchema.parse(req.body);
      const result = await authService.deleteAccount(req.user!.id, password);
      res.json(result);
    } catch (err) {
      next(err);
    }
  },
};
