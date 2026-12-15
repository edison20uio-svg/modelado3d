import { Router } from 'express';
import { db } from '../db.js';
import { type AuthenticatedRequest, requireAuth } from '../utils/auth.js';
import { logActivity } from '../utils/activity.js';
import type {
  ModelLayer,
  SuggestionCategory,
  SuggestionItem,
} from '../../../shared/types.js';

interface SuggestionRow {
  id: number;
  title: string;
  category: SuggestionCategory;
  description: string;
  prompt: string;
  dimensions_label: string;
  suggested_layers_json: string;
  preview_layers_json: string;
  created_by: number | null;
  created_at: string;
}

const VALID_CATEGORIES: SuggestionCategory[] = [
  'Cimentaciones',
  'Estructuras',
  'Prefabricados',
  'Uniones Metálicas',
  'Muros y Fachadas',
  'Instalaciones',
];

function safeParseJson<T>(raw: string, fallback: T): T {
  try {
    return JSON.parse(raw) as T;
  } catch {
    return fallback;
  }
}

function mapSuggestionRow(row: SuggestionRow): SuggestionItem {
  const previewLayers = safeParseJson<ModelLayer[]>(row.preview_layers_json, []);
  return {
    id: row.id,
    title: row.title,
    category: row.category,
    description: row.description,
    prompt: row.prompt,
    dimensionsLabel: row.dimensions_label,
    suggestedLayers: safeParseJson<string[]>(row.suggested_layers_json, []),
    previewLayers: previewLayers.length > 0 ? previewLayers : undefined,
    createdBy: row.created_by ?? undefined,
    createdAt: row.created_at,
  };
}

export const suggestionsRouter = Router();

suggestionsRouter.use(requireAuth);

suggestionsRouter.get('/', (req, res) => {
  const category =
    typeof req.query.category === 'string' ? req.query.category.trim() : '';
  const search =
    typeof req.query.search === 'string'
      ? req.query.search.trim().toLowerCase()
      : '';

  const rows = db
    .prepare('SELECT * FROM suggestions ORDER BY id DESC')
    .all() as unknown as SuggestionRow[];

  let items = rows.map(mapSuggestionRow);

  if (category && category !== 'Todas') {
    items = items.filter((item) => item.category === category);
  }

  if (search) {
    items = items.filter(
      (item) =>
        item.title.toLowerCase().includes(search) ||
        item.description.toLowerCase().includes(search) ||
        item.prompt.toLowerCase().includes(search) ||
        item.category.toLowerCase().includes(search)
    );
  }

  res.json({ suggestions: items });
});

suggestionsRouter.post('/', (req: AuthenticatedRequest, res) => {
  const {
    title,
    category,
    description,
    prompt,
    dimensionsLabel,
    suggestedLayers,
    previewLayers,
  } = req.body as {
    title?: string;
    category?: SuggestionCategory;
    description?: string;
    prompt?: string;
    dimensionsLabel?: string;
    suggestedLayers?: string[];
    previewLayers?: ModelLayer[];
  };

  if (!title?.trim() || !prompt?.trim()) {
    res
      .status(400)
      .json({ error: 'El título y el prompt técnico son obligatorios.' });
    return;
  }

  const validCategory: SuggestionCategory =
    category && VALID_CATEGORIES.includes(category) ? category : 'Estructuras';
  const now = new Date().toISOString();

  const info = db
    .prepare(
      `INSERT INTO suggestions (
        title, category, description, prompt, dimensions_label,
        suggested_layers_json, preview_layers_json, created_by, created_at
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`
    )
    .run(
      title.trim(),
      validCategory,
      description?.trim() || 'Plantilla constructiva personalizada.',
      prompt.trim(),
      dimensionsLabel?.trim() || 'Escala paramétrica',
      JSON.stringify(Array.isArray(suggestedLayers) ? suggestedLayers : []),
      JSON.stringify(Array.isArray(previewLayers) ? previewLayers : []),
      req.user!.id,
      now
    );

  const created = db
    .prepare('SELECT * FROM suggestions WHERE id = ?')
    .get(Number(info.lastInsertRowid)) as unknown as SuggestionRow;

  logActivity(
    req.user!.id,
    req.user!.name,
    'SUGGESTION_CREATED',
    'suggestion',
    `Creó la sugerencia "${created.title}" (${created.category})`
  );

  res.status(201).json({ suggestion: mapSuggestionRow(created) });
});

suggestionsRouter.delete('/:id', (req: AuthenticatedRequest, res) => {
  const suggestionId = Number(req.params.id);
  if (!Number.isInteger(suggestionId) || suggestionId <= 0) {
    res.status(400).json({ error: 'ID de sugerencia inválido.' });
    return;
  }

  const existing = db
    .prepare('SELECT id, title, created_by FROM suggestions WHERE id = ?')
    .get(suggestionId) as
    | { id: number; title: string; created_by: number | null }
    | undefined;

  if (!existing) {
    res.status(404).json({ error: 'Sugerencia no encontrada.' });
    return;
  }

  if (
    req.user!.role !== 'SUPER_ADMIN' &&
    existing.created_by !== req.user!.id
  ) {
    res
      .status(403)
      .json({ error: 'Solo el Super Admin o el autor puede eliminar esta sugerencia.' });
    return;
  }

  db.prepare('DELETE FROM suggestions WHERE id = ?').run(suggestionId);

  logActivity(
    req.user!.id,
    req.user!.name,
    'SUGGESTION_DELETED',
    'suggestion',
    `Eliminó la sugerencia "${existing.title}"`
  );

  res.json({ ok: true, id: suggestionId });
});
