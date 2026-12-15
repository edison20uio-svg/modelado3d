import { Router } from 'express';
import { db } from '../db.js';
import { requireAuth } from '../utils/auth.js';
import { decryptSecret } from '../utils/crypto.js';
import type {
  ActivityLog,
  AIProviderName,
  DashboardStats,
  ModelLayer,
} from '../../../shared/types.js';

interface ProjectSummaryRow {
  id: number;
  name: string;
  category: string;
  layers_json: string;
  updated_at: string;
  created_by_name: string | null;
}

interface ActivityRow {
  id: number;
  user_id: number | null;
  user_name: string;
  action: string;
  entity_type: string;
  details: string;
  created_at: string;
}

interface AISettingRow {
  provider: AIProviderName;
  model: string;
  api_key_encrypted: string;
  is_active: number;
}

export const dashboardRouter = Router();

dashboardRouter.get('/', requireAuth, (_req, res) => {
  const projectRows = db
    .prepare(
      `SELECT p.id, p.name, p.category, p.layers_json, p.updated_at, u.name as created_by_name
       FROM projects p
       LEFT JOIN users u ON u.id = p.created_by
       ORDER BY p.updated_at DESC`
    )
    .all() as unknown as ProjectSummaryRow[];

  let totalLayers = 0;
  const recentProjects = projectRows.slice(0, 6).map((p) => {
    let layerCount = 0;
    try {
      const parsed = JSON.parse(p.layers_json) as ModelLayer[];
      layerCount = Array.isArray(parsed) ? parsed.length : 0;
    } catch {
      layerCount = 0;
    }
    return {
      id: p.id,
      name: p.name,
      category: p.category,
      layerCount,
      updatedAt: p.updated_at,
      createdByName: p.created_by_name || 'Usuario',
    };
  });

  for (const p of projectRows) {
    try {
      const parsed = JSON.parse(p.layers_json) as ModelLayer[];
      if (Array.isArray(parsed)) totalLayers += parsed.length;
    } catch {
      // ignore malformed
    }
  }

  const totalUsers = (
    db.prepare('SELECT COUNT(*) as count FROM users').get() as { count: number }
  ).count;

  const activeUsers = (
    db.prepare('SELECT COUNT(*) as count FROM users WHERE active = 1').get() as {
      count: number;
    }
  ).count;

  const totalSuggestions = (
    db.prepare('SELECT COUNT(*) as count FROM suggestions').get() as {
      count: number;
    }
  ).count;

  const totalExports = (
    db
      .prepare(
        "SELECT COUNT(*) as count FROM activity_logs WHERE action = 'EXPORT_3D'"
      )
      .get() as { count: number }
  ).count;

  const activeAiRow = db
    .prepare(
      'SELECT provider, model, api_key_encrypted, is_active FROM ai_settings WHERE is_active = 1 LIMIT 1'
    )
    .get() as AISettingRow | undefined;

  const hasConfiguredKey = activeAiRow
    ? decryptSecret(activeAiRow.api_key_encrypted).length > 0
    : false;

  const activeProvider: DashboardStats['activeProvider'] = activeAiRow
    ? {
        provider: hasConfiguredKey ? activeAiRow.provider : 'demo',
        model: hasConfiguredKey
          ? activeAiRow.model
          : `${activeAiRow.provider} (sin API key - modo paramétrico)`,
        configured: hasConfiguredKey,
      }
    : {
        provider: 'demo',
        model: 'construct3d-parametric-v1',
        configured: false,
      };

  const activityRows = db
    .prepare('SELECT * FROM activity_logs ORDER BY id DESC LIMIT 12')
    .all() as unknown as ActivityRow[];

  const recentActivities: ActivityLog[] = activityRows.map((a) => ({
    id: a.id,
    userId: a.user_id,
    userName: a.user_name,
    action: a.action,
    entityType: a.entity_type,
    details: a.details,
    createdAt: a.created_at,
  }));

  const stats: DashboardStats = {
    totalProjects: projectRows.length,
    totalLayers,
    totalUsers,
    activeUsers,
    totalSuggestions,
    totalExports,
    activeProvider,
    recentActivities,
    recentProjects,
  };

  res.json(stats);
});
