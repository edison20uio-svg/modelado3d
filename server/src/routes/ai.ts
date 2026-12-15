import { Router } from 'express';
import { type AuthenticatedRequest, requireAuth } from '../utils/auth.js';
import { logActivity } from '../utils/activity.js';
import { generateConstructionModel } from '../services/aiAgent.js';
import type { AIGenerateRequest } from '../../../shared/types.js';

export const aiRouter = Router();

aiRouter.post('/generate', requireAuth, async (req: AuthenticatedRequest, res) => {
  const body = req.body as Partial<AIGenerateRequest>;

  if (!body.prompt || !body.prompt.trim()) {
    res.status(400).json({ error: 'El prompt de diseño es obligatorio.' });
    return;
  }

  const mode = body.mode === 'layer' ? 'layer' : 'full';
  const requestPayload: AIGenerateRequest = {
    projectId: body.projectId,
    prompt: body.prompt.trim(),
    imageBase64: body.imageBase64,
    imageMimeType: body.imageMimeType,
    mode,
    targetLayerId: body.targetLayerId,
    targetLayerName: body.targetLayerName,
    existingLayers: Array.isArray(body.existingLayers) ? body.existingLayers : [],
    providerOverride: body.providerOverride,
  };

  try {
    const result = await generateConstructionModel(requestPayload);

    logActivity(
      req.user!.id,
      req.user!.name,
      mode === 'layer' ? 'AI_GENERATE_LAYER' : 'AI_GENERATE_MODEL',
      'ai',
      `Generación 3D (${result.providerUsed}) en modo ${mode}: "${requestPayload.prompt.slice(0, 70)}"`
    );

    res.json(result);
  } catch (err) {
    console.error('[routes/ai] Error generando modelo:', err);
    res.status(500).json({
      error: 'Ocurrió un error inesperado al generar el modelo 3D.',
    });
  }
});
