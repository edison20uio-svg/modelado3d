import { Router } from 'express';
import { db } from '../db.js';
import {
  type AuthenticatedRequest,
  requireAuth,
  requireRole,
} from '../utils/auth.js';
import { decryptSecret, encryptSecret, maskApiKey } from '../utils/crypto.js';
import { logActivity } from '../utils/activity.js';
import { testProviderConnection } from '../services/aiAgent.js';
import type {
  AIProviderConfig,
  AIProviderName,
  UpdateAIProviderPayload,
} from '../../../shared/types.js';

interface AISettingRow {
  provider: AIProviderName;
  model: string;
  api_key_encrypted: string;
  is_active: number;
  updated_at: string;
}

const VALID_PROVIDERS: AIProviderName[] = ['claude', 'gemini', 'openrouter'];

function mapProviderRow(row: AISettingRow): AIProviderConfig {
  const plainKey = decryptSecret(row.api_key_encrypted);
  return {
    provider: row.provider,
    model: row.model,
    hasApiKey: plainKey.length > 0,
    maskedApiKey: maskApiKey(plainKey),
    isActive: Boolean(row.is_active),
    updatedAt: row.updated_at,
  };
}

export const settingsRouter = Router();

settingsRouter.get('/ai', requireAuth, (_req, res) => {
  const rows = db
    .prepare('SELECT * FROM ai_settings ORDER BY provider ASC')
    .all() as unknown as AISettingRow[];

  res.json({ providers: rows.map(mapProviderRow) });
});

settingsRouter.put(
  '/ai',
  requireAuth,
  requireRole('SUPER_ADMIN'),
  (req: AuthenticatedRequest, res) => {
    const body = req.body as Partial<UpdateAIProviderPayload>;

    if (!body.provider || !VALID_PROVIDERS.includes(body.provider)) {
      res.status(400).json({
        error: 'Proveedor de IA inválido. Usa claude, gemini u openrouter.',
      });
      return;
    }

    if (!body.model?.trim()) {
      res.status(400).json({ error: 'El nombre del modelo es obligatorio.' });
      return;
    }

    const existing = db
      .prepare('SELECT * FROM ai_settings WHERE provider = ?')
      .get(body.provider) as AISettingRow | undefined;

    const now = new Date().toISOString();

    let nextEncrypted = existing?.api_key_encrypted || '';
    if (typeof body.apiKey === 'string') {
      const trimmed = body.apiKey.trim();
      nextEncrypted = trimmed ? encryptSecret(trimmed) : '';
    }

    if (body.isActive === true) {
      db.prepare('UPDATE ai_settings SET is_active = 0').run();
    }

    const nextActive =
      typeof body.isActive === 'boolean'
        ? body.isActive
          ? 1
          : 0
        : existing?.is_active ?? 0;

    if (existing) {
      db.prepare(
        `UPDATE ai_settings
         SET model = ?, api_key_encrypted = ?, is_active = ?, updated_at = ?
         WHERE provider = ?`
      ).run(body.model.trim(), nextEncrypted, nextActive, now, body.provider);
    } else {
      db.prepare(
        `INSERT INTO ai_settings (provider, model, api_key_encrypted, is_active, updated_at)
         VALUES (?, ?, ?, ?, ?)`
      ).run(body.provider, body.model.trim(), nextEncrypted, nextActive, now);
    }

    logActivity(
      req.user!.id,
      req.user!.name,
      'AI_CONFIG_UPDATED',
      'ai_settings',
      `Actualizó proveedor ${body.provider} (modelo: ${body.model.trim()}, activo: ${Boolean(nextActive)})`
    );

    const rows = db
      .prepare('SELECT * FROM ai_settings ORDER BY provider ASC')
      .all() as unknown as AISettingRow[];

    const providers = rows.map(mapProviderRow);
    const updatedProvider =
      providers.find((p) => p.provider === body.provider) || providers[0];
    res.json({ provider: updatedProvider, providers });
  }
);

settingsRouter.post(
  '/ai/test',
  requireAuth,
  requireRole('SUPER_ADMIN'),
  async (req: AuthenticatedRequest, res) => {
    const { provider, apiKey, model } = req.body as {
      provider?: AIProviderName;
      apiKey?: string;
      model?: string;
    };

    if (!provider || !VALID_PROVIDERS.includes(provider)) {
      res.status(400).json({ error: 'Proveedor de IA inválido.' });
      return;
    }

    const existing = db
      .prepare('SELECT * FROM ai_settings WHERE provider = ?')
      .get(provider) as AISettingRow | undefined;

    const resolvedKey =
      apiKey?.trim() || (existing ? decryptSecret(existing.api_key_encrypted) : '');
    const resolvedModel = model?.trim() || existing?.model || '';

    if (!resolvedModel) {
      res.status(400).json({ error: 'Debes indicar el modelo a probar.' });
      return;
    }

    const result = await testProviderConnection(
      provider,
      resolvedKey,
      resolvedModel
    );

    logActivity(
      req.user!.id,
      req.user!.name,
      'AI_CONNECTION_TEST',
      'ai_settings',
      `Prueba de conexión ${provider} (${resolvedModel}): ${result.ok ? 'OK' : 'ERROR'}`
    );

    res.json(result);
  }
);
