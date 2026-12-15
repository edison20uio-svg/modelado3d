import { Router } from 'express';
import { db } from '../db.js';
import { type AuthenticatedRequest, requireAuth } from '../utils/auth.js';
import { logActivity } from '../utils/activity.js';
import type {
  ChatMessage,
  ModelLayer,
  Project3D,
} from '../../../shared/types.js';

interface ProjectRow {
  id: number;
  name: string;
  description: string;
  category: string;
  layers_json: string;
  messages_json: string;
  created_by: number;
  created_by_name?: string | null;
  created_at: string;
  updated_at: string;
}

function safeParseJson<T>(raw: string, fallback: T): T {
  try {
    return JSON.parse(raw) as T;
  } catch {
    return fallback;
  }
}

function mapProjectRow(row: ProjectRow): Project3D {
  return {
    id: row.id,
    name: row.name,
    description: row.description,
    category: row.category,
    layers: safeParseJson<ModelLayer[]>(row.layers_json, []),
    messages: safeParseJson<ChatMessage[]>(row.messages_json, []),
    createdBy: row.created_by,
    createdByName: row.created_by_name || 'Usuario',
    createdAt: row.created_at,
    updatedAt: row.updated_at,
  };
}

export const projectsRouter = Router();

projectsRouter.use(requireAuth);

projectsRouter.get('/', (_req, res) => {
  const rows = db
    .prepare(
      `SELECT p.*, u.name as created_by_name
       FROM projects p
       LEFT JOIN users u ON u.id = p.created_by
       ORDER BY p.updated_at DESC`
    )
    .all() as unknown as ProjectRow[];

  res.json({ projects: rows.map(mapProjectRow) });
});

projectsRouter.post('/', (req: AuthenticatedRequest, res) => {
  const { name, description, category, layers, messages } = req.body as {
    name?: string;
    description?: string;
    category?: string;
    layers?: ModelLayer[];
    messages?: ChatMessage[];
  };

  if (!name?.trim()) {
    res.status(400).json({ error: 'El nombre del proyecto es obligatorio.' });
    return;
  }

  const now = new Date().toISOString();
  const safeLayers = Array.isArray(layers) ? layers : [];
  const safeMessages = Array.isArray(messages) ? messages : [];

  const info = db
    .prepare(
      `INSERT INTO projects (
        name, description, category, layers_json, messages_json,
        created_by, created_at, updated_at
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?)`
    )
    .run(
      name.trim(),
      description?.trim() || '',
      category?.trim() || 'Estructuras',
      JSON.stringify(safeLayers),
      JSON.stringify(safeMessages),
      req.user!.id,
      now,
      now
    );

  const created = db
    .prepare(
      `SELECT p.*, u.name as created_by_name
       FROM projects p
       LEFT JOIN users u ON u.id = p.created_by
       WHERE p.id = ?`
    )
    .get(Number(info.lastInsertRowid)) as unknown as ProjectRow;

  logActivity(
    req.user!.id,
    req.user!.name,
    'PROJECT_CREATED',
    'project',
    `Creó el proyecto 3D "${created.name}" con ${safeLayers.length} capa(s)`
  );

  res.status(201).json({ project: mapProjectRow(created) });
});

projectsRouter.get('/:id', (req, res) => {
  const projectId = Number(req.params.id);
  if (!Number.isInteger(projectId) || projectId <= 0) {
    res.status(400).json({ error: 'ID de proyecto inválido.' });
    return;
  }

  const row = db
    .prepare(
      `SELECT p.*, u.name as created_by_name
       FROM projects p
       LEFT JOIN users u ON u.id = p.created_by
       WHERE p.id = ?`
    )
    .get(projectId) as ProjectRow | undefined;

  if (!row) {
    res.status(404).json({ error: 'Proyecto no encontrado.' });
    return;
  }

  res.json({ project: mapProjectRow(row) });
});

projectsRouter.put('/:id', (req: AuthenticatedRequest, res) => {
  const projectId = Number(req.params.id);
  if (!Number.isInteger(projectId) || projectId <= 0) {
    res.status(400).json({ error: 'ID de proyecto inválido.' });
    return;
  }

  const existing = db
    .prepare('SELECT * FROM projects WHERE id = ?')
    .get(projectId) as ProjectRow | undefined;

  if (!existing) {
    res.status(404).json({ error: 'Proyecto no encontrado.' });
    return;
  }

  const { name, description, category, layers, messages } = req.body as {
    name?: string;
    description?: string;
    category?: string;
    layers?: ModelLayer[];
    messages?: ChatMessage[];
  };

  const nextName = name?.trim() || existing.name;
  const nextDescription =
    typeof description === 'string' ? description.trim() : existing.description;
  const nextCategory = category?.trim() || existing.category;
  const nextLayersJson = Array.isArray(layers)
    ? JSON.stringify(layers)
    : existing.layers_json;
  const nextMessagesJson = Array.isArray(messages)
    ? JSON.stringify(messages)
    : existing.messages_json;
  const now = new Date().toISOString();

  db.prepare(
    `UPDATE projects
     SET name = ?, description = ?, category = ?, layers_json = ?, messages_json = ?, updated_at = ?
     WHERE id = ?`
  ).run(
    nextName,
    nextDescription,
    nextCategory,
    nextLayersJson,
    nextMessagesJson,
    now,
    projectId
  );

  const updated = db
    .prepare(
      `SELECT p.*, u.name as created_by_name
       FROM projects p
       LEFT JOIN users u ON u.id = p.created_by
       WHERE p.id = ?`
    )
    .get(projectId) as unknown as ProjectRow;

  logActivity(
    req.user!.id,
    req.user!.name,
    'PROJECT_UPDATED',
    'project',
    `Guardó cambios en "${updated.name}"`
  );

  res.json({ project: mapProjectRow(updated) });
});

projectsRouter.delete('/:id', (req: AuthenticatedRequest, res) => {
  const projectId = Number(req.params.id);
  if (!Number.isInteger(projectId) || projectId <= 0) {
    res.status(400).json({ error: 'ID de proyecto inválido.' });
    return;
  }

  const existing = db
    .prepare('SELECT id, name FROM projects WHERE id = ?')
    .get(projectId) as { id: number; name: string } | undefined;

  if (!existing) {
    res.status(404).json({ error: 'Proyecto no encontrado.' });
    return;
  }

  db.prepare('DELETE FROM projects WHERE id = ?').run(projectId);

  logActivity(
    req.user!.id,
    req.user!.name,
    'PROJECT_DELETED',
    'project',
    `Eliminó el proyecto "${existing.name}"`
  );

  res.json({ ok: true, id: projectId });
});

projectsRouter.post('/:id/export', (req: AuthenticatedRequest, res) => {
  const projectId = Number(req.params.id);
  const { format, layerName } = (req.body || {}) as {
    format?: string;
    layerName?: string;
  };

  const project = Number.isInteger(projectId) && projectId > 0
    ? (db
        .prepare('SELECT id, name FROM projects WHERE id = ?')
        .get(projectId) as { id: number; name: string } | undefined)
    : undefined;

  const fmt = (format || 'GLB').toUpperCase();
  const targetLabel = project ? project.name : `Proyecto #${projectId || 'actual'}`;
  const scopeLabel = layerName ? ` (capa: ${layerName})` : ' (modelo completo)';

  logActivity(
    req.user!.id,
    req.user!.name,
    'EXPORT_3D',
    'export',
    `Exportó "${targetLabel}"${scopeLabel} en formato ${fmt}`
  );

  res.json({
    ok: true,
    format: fmt,
    exportedAt: new Date().toISOString(),
  });
});
