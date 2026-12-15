import type { NextFunction, Request, Response } from 'express';
import jwt from 'jsonwebtoken';
import { db } from '../db.js';
import type { User, UserRole } from '../../../shared/types.js';

const JWT_SECRET =
  process.env.JWT_SECRET || 'construct3d-studio-jwt-secret-2026-key';

export interface AuthenticatedRequest extends Request {
  user?: User;
}

interface JwtPayload {
  sub: number;
  email: string;
  role: UserRole;
}

interface UserRow {
  id: number;
  name: string;
  email: string;
  role: UserRole;
  active: number;
  created_at: string;
  last_login_at: string | null;
}

export function mapUserRow(row: UserRow): User {
  return {
    id: row.id,
    name: row.name,
    email: row.email,
    role: row.role,
    active: Boolean(row.active),
    createdAt: row.created_at,
    lastLoginAt: row.last_login_at,
  };
}

export function signToken(user: User): string {
  const payload: JwtPayload = {
    sub: user.id,
    email: user.email,
    role: user.role,
  };
  return jwt.sign(payload, JWT_SECRET, { expiresIn: '7d' });
}

export function verifyToken(token: string): JwtPayload | null {
  try {
    const decoded = jwt.verify(token, JWT_SECRET) as unknown as JwtPayload;
    if (typeof decoded?.sub !== 'number') return null;
    return decoded;
  } catch {
    return null;
  }
}

export function requireAuth(
  req: AuthenticatedRequest,
  res: Response,
  next: NextFunction
): void {
  const authHeader = req.headers.authorization;
  if (!authHeader || !authHeader.startsWith('Bearer ')) {
    res.status(401).json({ error: 'Token de autenticación requerido.' });
    return;
  }

  const token = authHeader.slice(7).trim();
  const payload = verifyToken(token);
  if (!payload) {
    res.status(401).json({ error: 'Token inválido o expirado.' });
    return;
  }

  const row = db
    .prepare(
      `SELECT id, name, email, role, active, created_at, last_login_at
       FROM users WHERE id = ?`
    )
    .get(payload.sub) as UserRow | undefined;

  if (!row || !row.active) {
    res.status(401).json({ error: 'Usuario inactivo o no encontrado.' });
    return;
  }

  req.user = mapUserRow(row);
  next();
}

export function requireRole(...roles: UserRole[]) {
  return (
    req: AuthenticatedRequest,
    res: Response,
    next: NextFunction
  ): void => {
    if (!req.user) {
      res.status(401).json({ error: 'No autenticado.' });
      return;
    }
    if (!roles.includes(req.user.role)) {
      res.status(403).json({
        error: 'No tienes permisos suficientes para realizar esta acción.',
      });
      return;
    }
    next();
  };
}
