import type { NextFunction, Request, Response } from 'express';
import jwt from 'jsonwebtoken';
import { env } from '../config/env.js';
import { queryOne } from '../db/pool.js';

export interface AuthUser {
  id: number;
  email: string;
  displayName: string;
  role: 'user' | 'admin';
  plan: 'FREE' | 'PRO';
}

declare global {
  namespace Express {
    interface Request {
      user?: AuthUser;
    }
  }
}

export interface TokenPayload {
  sub: number;
  email: string;
  role: 'user' | 'admin';
}

export function signAccessToken(payload: TokenPayload): string {
  return jwt.sign(payload, env.JWT_SECRET, {
    expiresIn: env.JWT_EXPIRES_IN as jwt.SignOptions['expiresIn'],
  });
}

export function signRefreshToken(payload: TokenPayload): string {
  return jwt.sign(payload, env.JWT_REFRESH_SECRET, {
    expiresIn: env.JWT_REFRESH_EXPIRES_IN as jwt.SignOptions['expiresIn'],
  });
}

async function resolveUserFromToken(token: string): Promise<AuthUser | null> {
  try {
    const decoded = jwt.verify(token, env.JWT_SECRET) as unknown as TokenPayload;
    const row = await queryOne(
      'SELECT id, email, display_name, role, plan, is_active FROM users WHERE id = ?',
      [decoded.sub]
    );
    if (!row || !row.is_active) return null;
    return {
      id: Number(row.id),
      email: String(row.email),
      displayName: String(row.display_name),
      role: row.role as 'user' | 'admin',
      plan: row.plan as 'FREE' | 'PRO',
    };
  } catch {
    return null;
  }
}

export async function optionalAuth(req: Request, _res: Response, next: NextFunction) {
  const header = req.headers.authorization;
  if (header?.startsWith('Bearer ')) {
    const token = header.slice(7).trim();
    const user = await resolveUserFromToken(token);
    if (user) req.user = user;
  }
  next();
}

export async function requireAuth(req: Request, res: Response, next: NextFunction) {
  const header = req.headers.authorization;
  if (!header?.startsWith('Bearer ')) {
    res.status(401).json({ error: 'UNAUTHORIZED', message: 'Vui lòng đăng nhập để sử dụng tính năng này.' });
    return;
  }
  const token = header.slice(7).trim();
  const user = await resolveUserFromToken(token);
  if (!user) {
    res.status(401).json({ error: 'INVALID_TOKEN', message: 'Phiên đăng nhập đã hết hạn hoặc không hợp lệ.' });
    return;
  }
  req.user = user;
  next();
}

export function requireAdmin(req: Request, res: Response, next: NextFunction) {
  if (!req.user || req.user.role !== 'admin') {
    res.status(403).json({ error: 'FORBIDDEN', message: 'Chỉ quản trị viên mới có quyền truy cập.' });
    return;
  }
  next();
}

export function verifyAccessTokenForWs(token: string): Promise<AuthUser | null> {
  return resolveUserFromToken(token);
}
