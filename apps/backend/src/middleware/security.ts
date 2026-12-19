import type { NextFunction, Request, Response } from 'express';
import rateLimit from 'express-rate-limit';
import { ZodError } from 'zod';
import { env } from '../config/env.js';

export const globalRateLimiter = rateLimit({
  windowMs: 60 * 1000,
  max: env.NODE_ENV === 'test' ? 1000 : 240,
  standardHeaders: true,
  legacyHeaders: false,
  message: {
    error: 'RATE_LIMITED',
    message: 'Bạn gửi quá nhiều yêu cầu, vui lòng thử lại sau giây lát.',
  },
});

export const authRateLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  max: env.NODE_ENV === 'test' ? 500 : 40,
  standardHeaders: true,
  legacyHeaders: false,
  message: {
    error: 'AUTH_RATE_LIMITED',
    message: 'Quá nhiều lần đăng nhập/đăng ký, vui lòng thử lại sau ít phút.',
  },
});

export const aiRateLimiter = rateLimit({
  windowMs: 60 * 1000,
  max: env.NODE_ENV === 'test' ? 200 : 30,
  standardHeaders: true,
  legacyHeaders: false,
  message: {
    error: 'AI_RATE_LIMITED',
    message: 'Bạn đang gửi yêu cầu AI quá nhanh, vui lòng đợi vài giây.',
  },
});

export function errorHandler(err: unknown, _req: Request, res: Response, _next: NextFunction) {
  if (err instanceof ZodError) {
    const details = err.errors.map((e) => ({ path: e.path.join('.'), message: e.message }));
    const first = details[0];
    res.status(400).json({
      error: 'VALIDATION_ERROR',
      message: first ? `Dữ liệu không hợp lệ (${first.path || 'input'}): ${first.message}` : 'Dữ liệu đầu vào không hợp lệ.',
      details,
    });
    return;
  }

  const sqlCode = (err as { code?: string })?.code;
  if (sqlCode === 'ER_DUP_ENTRY') {
    res.status(409).json({
      error: 'DUPLICATE',
      message: 'Dữ liệu bị trùng khóa duy nhất (mã, email, slug hoặc cặp liên kết đã tồn tại).',
    });
    return;
  }
  if (sqlCode === 'ER_ROW_IS_REFERENCED_2' || sqlCode === 'ER_ROW_IS_REFERENCED') {
    res.status(409).json({
      error: 'FOREIGN_KEY_RESTRICT',
      message: 'Không thể xóa vì bản ghi này đang được dữ liệu khác tham chiếu tới.',
    });
    return;
  }
  if (sqlCode === 'ER_NO_REFERENCED_ROW_2' || sqlCode === 'ER_NO_REFERENCED_ROW') {
    res.status(400).json({
      error: 'INVALID_REFERENCE',
      message: 'Mã liên kết (Foreign Key) không tồn tại trong bảng dữ liệu gốc.',
    });
    return;
  }
  if (sqlCode === 'ER_DATA_TOO_LONG') {
    res.status(400).json({
      error: 'DATA_TOO_LONG',
      message: 'Một trường văn bản vượt quá độ dài tối đa cho phép trong cơ sở dữ liệu.',
    });
    return;
  }

  const status = (err as { status?: number })?.status ?? 500;
  const message =
    err instanceof Error ? err.message : 'Đã xảy ra lỗi hệ thống, vui lòng thử lại.';

  if (status >= 500 && env.NODE_ENV !== 'test') {
    console.error('[Sakura Backend Error]', err);
  }

  res.status(status).json({
    error: status >= 500 ? 'INTERNAL_SERVER_ERROR' : 'REQUEST_ERROR',
    message,
  });
}
