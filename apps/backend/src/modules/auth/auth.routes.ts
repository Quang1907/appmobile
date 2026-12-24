import { Router } from 'express';
import { requireAuth } from '../../middlewares/auth.middleware.js';
import { authRateLimiter } from '../../middlewares/security.middleware.js';
import { authController } from './auth.controller.js';

export const authRouter = Router();

authRouter.post('/register', authRateLimiter, authController.register);
authRouter.post('/login', authRateLimiter, authController.login);
authRouter.post('/refresh', authController.refresh);
authRouter.post('/forgot-password', authRateLimiter, authController.forgotPassword);
authRouter.post('/reset-password', authRateLimiter, authController.resetPassword);
authRouter.get('/me', requireAuth, authController.me);
authRouter.patch('/profile', requireAuth, authController.updateProfile);
authRouter.put('/settings', requireAuth, authController.updateSettings);
authRouter.get('/devices', requireAuth, authController.listDevices);
authRouter.delete('/devices/:deviceId', requireAuth, authController.deleteDevice);
authRouter.post('/subscription/upgrade', requireAuth, authController.upgradeSubscription);
authRouter.delete('/account', requireAuth, authController.deleteAccount);
