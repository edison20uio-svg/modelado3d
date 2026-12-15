import { Router } from 'express';
import bcrypt from 'bcryptjs';
import { db } from '../db.js';
import {
  type AuthenticatedRequest,
  mapUserRow,
  requireAuth,
  signToken,
} from '../utils/auth.js';
import { logActivity } from '../utils/activity.js';
import type { AuthResponse, UserRole } from '../../../shared/types.js';

interface UserWithPasswordRow {
  id: number;
  name: string;
  email: string;
  password_hash: string;
  role: UserRole;
  active: number;
  created_at: string;
  last_login_at: string | null;
}

export const authRouter = Router();

authRouter.post('/login', (req, res) => {
  const { email, password } = req.body as {
    email?: string;
    password?: string;
  };

  if (!email || !password) {
    res.status(400).json({ error: 'Debes ingresar correo y contraseña.' });
    return;
  }

  const normalizedEmail = email.trim().toLowerCase();
  const row = db
    .prepare(
      `SELECT id, name, email, password_hash, role, active, created_at, last_login_at
       FROM users WHERE lower(email) = ?`
    )
    .get(normalizedEmail) as UserWithPasswordRow | undefined;

  if (!row || !bcrypt.compareSync(password, row.password_hash)) {
    res.status(401).json({ error: 'Credenciales inválidas.' });
    return;
  }

  if (!row.active) {
    res
      .status(403)
      .json({ error: 'Tu cuenta se encuentra desactivada. Contacta al administrador.' });
    return;
  }

  const now = new Date().toISOString();
  db.prepare('UPDATE users SET last_login_at = ? WHERE id = ?').run(now, row.id);

  const user = mapUserRow({ ...row, last_login_at: now });
  const token = signToken(user);

  logActivity(user.id, user.name, 'LOGIN', 'auth', `Inicio de sesión (${user.email})`);

  const payload: AuthResponse = { token, user };
  res.json(payload);
});

authRouter.get('/me', requireAuth, (req: AuthenticatedRequest, res) => {
  res.json({ user: req.user });
});
