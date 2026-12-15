import { Router } from 'express';
import bcrypt from 'bcryptjs';
import { db } from '../db.js';
import {
  type AuthenticatedRequest,
  mapUserRow,
  requireAuth,
  requireRole,
} from '../utils/auth.js';
import { logActivity } from '../utils/activity.js';
import type { UserRole } from '../../../shared/types.js';

interface UserRow {
  id: number;
  name: string;
  email: string;
  role: UserRole;
  active: number;
  created_at: string;
  last_login_at: string | null;
}

const VALID_ROLES: UserRole[] = ['SUPER_ADMIN', 'ARCHITECT', 'VIEWER'];

export const usersRouter = Router();

usersRouter.use(requireAuth, requireRole('SUPER_ADMIN'));

usersRouter.get('/', (_req, res) => {
  const rows = db
    .prepare(
      `SELECT id, name, email, role, active, created_at, last_login_at
       FROM users ORDER BY id ASC`
    )
    .all() as unknown as UserRow[];

  res.json({ users: rows.map(mapUserRow) });
});

usersRouter.post('/', (req: AuthenticatedRequest, res) => {
  const { name, email, password, role, active } = req.body as {
    name?: string;
    email?: string;
    password?: string;
    role?: UserRole;
    active?: boolean;
  };

  if (!name?.trim() || !email?.trim() || !password?.trim()) {
    res
      .status(400)
      .json({ error: 'Nombre, correo y contraseña inicial son obligatorios.' });
    return;
  }

  if (password.trim().length < 6) {
    res
      .status(400)
      .json({ error: 'La contraseña debe tener al menos 6 caracteres.' });
    return;
  }

  const targetRole: UserRole =
    role && VALID_ROLES.includes(role) ? role : 'ARCHITECT';
  const normalizedEmail = email.trim().toLowerCase();

  const existing = db
    .prepare('SELECT id FROM users WHERE lower(email) = ?')
    .get(normalizedEmail) as { id: number } | undefined;

  if (existing) {
    res
      .status(409)
      .json({ error: 'Ya existe un usuario registrado con ese correo.' });
    return;
  }

  const now = new Date().toISOString();
  const hash = bcrypt.hashSync(password.trim(), 10);
  const isActive = active === false ? 0 : 1;

  const info = db
    .prepare(
      `INSERT INTO users (name, email, password_hash, role, active, created_at)
       VALUES (?, ?, ?, ?, ?, ?)`
    )
    .run(name.trim(), normalizedEmail, hash, targetRole, isActive, now);

  const created = db
    .prepare(
      `SELECT id, name, email, role, active, created_at, last_login_at
       FROM users WHERE id = ?`
    )
    .get(Number(info.lastInsertRowid)) as unknown as UserRow;

  logActivity(
    req.user!.id,
    req.user!.name,
    'USER_CREATED',
    'user',
    `Creó al usuario ${created.name} (${created.email}) con rol ${created.role}`
  );

  res.status(201).json({ user: mapUserRow(created) });
});

const updateUserHandler = (req: AuthenticatedRequest, res: import('express').Response) => {
  const userId = Number(req.params.id);
  if (!Number.isInteger(userId) || userId <= 0) {
    res.status(400).json({ error: 'ID de usuario inválido.' });
    return;
  }

  const existing = db
    .prepare(
      `SELECT id, name, email, role, active, created_at, last_login_at
       FROM users WHERE id = ?`
    )
    .get(userId) as UserRow | undefined;

  if (!existing) {
    res.status(404).json({ error: 'Usuario no encontrado.' });
    return;
  }

  const { name, email, password, role, active } = req.body as {
    name?: string;
    email?: string;
    password?: string;
    role?: UserRole;
    active?: boolean;
  };

  if (userId === req.user!.id && active === false) {
    res
      .status(400)
      .json({ error: 'No puedes desactivar tu propia cuenta de Super Admin.' });
    return;
  }

  if (userId === req.user!.id && role && role !== 'SUPER_ADMIN') {
    res
      .status(400)
      .json({ error: 'No puedes cambiar tu propio rol de Super Admin.' });
    return;
  }

  const nextName = name?.trim() || existing.name;
  const nextEmail = email?.trim().toLowerCase() || existing.email;
  const nextRole: UserRole =
    role && VALID_ROLES.includes(role) ? role : existing.role;
  const nextActive = typeof active === 'boolean' ? (active ? 1 : 0) : existing.active;

  if (nextEmail !== existing.email) {
    const dup = db
      .prepare('SELECT id FROM users WHERE lower(email) = ? AND id != ?')
      .get(nextEmail, userId) as { id: number } | undefined;
    if (dup) {
      res.status(409).json({ error: 'Ese correo ya está en uso por otro usuario.' });
      return;
    }
  }

  if (password && password.trim().length > 0) {
    if (password.trim().length < 6) {
      res
        .status(400)
        .json({ error: 'La nueva contraseña debe tener al menos 6 caracteres.' });
      return;
    }
    const newHash = bcrypt.hashSync(password.trim(), 10);
    db.prepare(
      `UPDATE users
       SET name = ?, email = ?, role = ?, active = ?, password_hash = ?
       WHERE id = ?`
    ).run(nextName, nextEmail, nextRole, nextActive, newHash, userId);
  } else {
    db.prepare(
      `UPDATE users
       SET name = ?, email = ?, role = ?, active = ?
       WHERE id = ?`
    ).run(nextName, nextEmail, nextRole, nextActive, userId);
  }

  const updated = db
    .prepare(
      `SELECT id, name, email, role, active, created_at, last_login_at
       FROM users WHERE id = ?`
    )
    .get(userId) as unknown as UserRow;

  logActivity(
    req.user!.id,
    req.user!.name,
    'USER_UPDATED',
    'user',
    `Actualizó al usuario ${updated.name} (rol: ${updated.role}, activo: ${Boolean(updated.active)})`
  );

  res.json({ user: mapUserRow(updated) });
};

usersRouter.patch('/:id', updateUserHandler);
usersRouter.put('/:id', updateUserHandler);

usersRouter.delete('/:id', (req: AuthenticatedRequest, res) => {
  const userId = Number(req.params.id);
  if (!Number.isInteger(userId) || userId <= 0) {
    res.status(400).json({ error: 'ID de usuario inválido.' });
    return;
  }

  if (userId === req.user!.id) {
    res
      .status(400)
      .json({ error: 'No puedes eliminar tu propia cuenta de Super Admin.' });
    return;
  }

  const existing = db
    .prepare('SELECT id, name, email FROM users WHERE id = ?')
    .get(userId) as { id: number; name: string; email: string } | undefined;

  if (!existing) {
    res.status(404).json({ error: 'Usuario no encontrado.' });
    return;
  }

  db.prepare('DELETE FROM users WHERE id = ?').run(userId);

  logActivity(
    req.user!.id,
    req.user!.name,
    'USER_DELETED',
    'user',
    `Eliminó al usuario ${existing.name} (${existing.email})`
  );

  res.json({ ok: true, id: userId });
});
