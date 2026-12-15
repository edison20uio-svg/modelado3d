import crypto from 'node:crypto';
import { db } from '../db.js';
import { decryptSecret } from '../utils/crypto.js';
import type {
  AIGenerateRequest,
  AIGenerateResponse,
  AIProviderName,
  ConstructionMaterial,
  GeometryPrimitive,
  ModelLayer,
  PrimitiveType,
} from '../../../shared/types.js';

interface AISettingRow {
  provider: AIProviderName;
  model: string;
  api_key_encrypted: string;
  is_active: number;
  updated_at: string;
}

const VALID_MATERIALS: ConstructionMaterial[] = [
  'concrete',
  'steel',
  'rebar',
  'brick',
  'wood',
  'glass',
  'aluminum',
  'asphalt',
  'insulation',
];

const VALID_PRIMITIVES: PrimitiveType[] = [
  'box',
  'cylinder',
  'cone',
  'sphere',
  'torus',
];

const LAYER_PALETTE = [
  '#94a3b8',
  '#f59e0b',
  '#38bdf8',
  '#10b981',
  '#c2410c',
  '#a855f7',
  '#ec4899',
];

const SYSTEM_PROMPT = `Eres Construct3D AI, un ingeniero estructural y modelador BIM/CAD experto en construcción civil y arquitectura.
Tu objetivo es generar modelos 3D precisos de piezas y sistemas constructivos divididos en CAPAS LÓGICAS (ModelLayer[]).

REGLAS TÉCNICAS ESTRICTAS:
1. Devuelve ÚNICAMENTE un objeto JSON válido con esta estructura exacta (sin texto adicional fuera del JSON):
{
  "summary": "Resumen técnico breve en español de lo diseñado y sus dimensiones principales",
  "notes": "Notas constructivas breves (materiales, normativa o recomendaciones)",
  "layers": [
    {
      "id": "layer-1",
      "name": "Nombre de la capa",
      "description": "Descripción breve de esta capa",
      "color": "#f59e0b",
      "visible": true,
      "locked": false,
      "order": 0,
      "primitives": [
        {
          "id": "prim-1",
          "name": "Nombre de la pieza",
          "type": "box",
          "dimensions": [2.0, 0.4, 2.0],
          "position": [0, 0.2, 0],
          "rotation": [0, 0, 0],
          "material": "concrete",
          "color": "#94a3b8",
          "opacity": 1
        }
      ]
    }
  ]
}

2. SISTEMA DE COORDENADAS Y UNIDADES:
   - Unidades en METROS (escala real de construcción).
   - Eje Y es la vertical (altura). El nivel de terreno está en y = 0.
   - Una caja ("box") de dimensiones [w, h, d] apoyada en el suelo tiene position[1] = h / 2.
   - Apila los elementos verticalmente con precisión matemática sin dejar huecos flotantes.
   - Centra el modelo alrededor de x = 0, z = 0.

3. TIPOS DE PRIMITIVAS PERMITIDAS ("type"):
   - "box": dimensions = [width, height, depth]
   - "cylinder": dimensions = [radiusTop, radiusBottom, height]
   - "cone": dimensions = [radius, height]
   - "sphere": dimensions = [radius]
   - "torus": dimensions = [radius, tube]

4. MATERIALES PERMITIDOS ("material"):
   "concrete", "steel", "rebar", "brick", "wood", "glass", "aluminum", "asphalt", "insulation"

5. DISEÑO POR CAPAS:
   - En modo "full": crea entre 2 y 5 capas constructivas bien organizadas (ej. Cimentación, Estructura, Acero/Armadura, Cerramiento/Acabados) con múltiples primitivas detalladas.
   - En modo "layer": modifica o genera ÚNICAMENTE la capa solicitada, manteniendo coherencia geométrica con las capas existentes que se te proporcionan en el contexto. Devuelve un array "layers" con esa única capa actualizada o creada.`;

function sanitizeNumber(val: unknown, fallback: number): number {
  const n = Number(val);
  return Number.isFinite(n) ? Number(n.toFixed(4)) : fallback;
}

function sanitizeTuple3(
  val: unknown,
  fallback: [number, number, number] = [0, 0, 0]
): [number, number, number] {
  if (!Array.isArray(val) || val.length < 3) return fallback;
  return [
    sanitizeNumber(val[0], fallback[0]),
    sanitizeNumber(val[1], fallback[1]),
    sanitizeNumber(val[2], fallback[2]),
  ];
}

function sanitizeDimensions(type: PrimitiveType, val: unknown): number[] {
  const arr = Array.isArray(val) ? val.map((v) => Math.abs(sanitizeNumber(v, 0.2))) : [];
  switch (type) {
    case 'box':
      return [
        Math.max(0.01, arr[0] ?? 1),
        Math.max(0.01, arr[1] ?? 1),
        Math.max(0.01, arr[2] ?? 1),
      ];
    case 'cylinder':
      return [
        Math.max(0.005, arr[0] ?? 0.2),
        Math.max(0.005, arr[1] ?? arr[0] ?? 0.2),
        Math.max(0.01, arr[2] ?? 1),
      ];
    case 'cone':
      return [Math.max(0.01, arr[0] ?? 0.5), Math.max(0.01, arr[1] ?? 1)];
    case 'sphere':
      return [Math.max(0.01, arr[0] ?? 0.3)];
    case 'torus':
      return [Math.max(0.02, arr[0] ?? 0.4), Math.max(0.005, arr[1] ?? 0.08)];
  }
}

function sanitizePrimitive(raw: unknown, idx: number): GeometryPrimitive | null {
  if (!raw || typeof raw !== 'object') return null;
  const obj = raw as Record<string, unknown>;
  const rawType = String(obj.type || 'box').toLowerCase() as PrimitiveType;
  const type: PrimitiveType = VALID_PRIMITIVES.includes(rawType) ? rawType : 'box';

  const rawMat = String(obj.material || 'concrete').toLowerCase() as ConstructionMaterial;
  const material: ConstructionMaterial = VALID_MATERIALS.includes(rawMat)
    ? rawMat
    : 'concrete';

  const opacity =
    obj.opacity !== undefined
      ? Math.min(1, Math.max(0.1, sanitizeNumber(obj.opacity, 1)))
      : undefined;

  return {
    id:
      typeof obj.id === 'string' && obj.id.trim()
        ? obj.id.trim()
        : `prim-${crypto.randomUUID().slice(0, 8)}-${idx}`,
    name:
      typeof obj.name === 'string' && obj.name.trim()
        ? obj.name.trim()
        : `Elemento ${idx + 1}`,
    type,
    dimensions: sanitizeDimensions(type, obj.dimensions),
    position: sanitizeTuple3(obj.position, [0, 0.5, 0]),
    rotation: sanitizeTuple3(obj.rotation, [0, 0, 0]),
    material,
    ...(typeof obj.color === 'string' && /^#[0-9a-fA-F]{3,8}$/.test(obj.color.trim())
      ? { color: obj.color.trim() }
      : {}),
    ...(opacity !== undefined && opacity < 1 ? { opacity } : {}),
    ...(obj.wireframe === true ? { wireframe: true } : {}),
  };
}

function sanitizeLayers(rawLayers: unknown): ModelLayer[] {
  if (!Array.isArray(rawLayers)) return [];
  const result: ModelLayer[] = [];

  rawLayers.forEach((raw, idx) => {
    if (!raw || typeof raw !== 'object') return;
    const obj = raw as Record<string, unknown>;
    const rawPrims = Array.isArray(obj.primitives) ? obj.primitives : [];
    const primitives = rawPrims
      .map((p, pIdx) => sanitizePrimitive(p, pIdx))
      .filter((p): p is GeometryPrimitive => p !== null);

    if (primitives.length === 0) return;

    result.push({
      id:
        typeof obj.id === 'string' && obj.id.trim()
          ? obj.id.trim()
          : `layer-${crypto.randomUUID().slice(0, 8)}`,
      name:
        typeof obj.name === 'string' && obj.name.trim()
          ? obj.name.trim()
          : `Capa ${idx + 1}`,
      description:
        typeof obj.description === 'string' ? obj.description.trim() : undefined,
      color:
        typeof obj.color === 'string' && /^#[0-9a-fA-F]{3,8}$/.test(obj.color.trim())
          ? obj.color.trim()
          : LAYER_PALETTE[idx % LAYER_PALETTE.length],
      visible: obj.visible !== false,
      locked: obj.locked === true,
      order: typeof obj.order === 'number' ? obj.order : idx,
      primitives,
    });
  });

  return result;
}

function extractJsonObject(text: string): Record<string, unknown> | null {
  const cleaned = text.trim();
  // Try markdown code fence first
  const fenceMatch = cleaned.match(/```(?:json)?\s*([\s\S]*?)```/i);
  const candidate = fenceMatch ? fenceMatch[1].trim() : cleaned;

  try {
    const parsed = JSON.parse(candidate);
    if (parsed && typeof parsed === 'object') return parsed as Record<string, unknown>;
  } catch {
    // Fallback: locate outermost braces
    const start = candidate.indexOf('{');
    const end = candidate.lastIndexOf('}');
    if (start !== -1 && end > start) {
      try {
        const parsed = JSON.parse(candidate.slice(start, end + 1));
        if (parsed && typeof parsed === 'object') return parsed as Record<string, unknown>;
      } catch {
        return null;
      }
    }
  }
  return null;
}

function buildUserPrompt(req: AIGenerateRequest): string {
  const parts: string[] = [];
  parts.push(`MODO DE OPERACIÓN: ${req.mode === 'layer' ? 'EDICIÓN/CREACIÓN DE CAPA INDIVIDUAL' : 'MODELO COMPLETO MULTI-CAPA'}`);
  if (req.mode === 'layer') {
    if (req.targetLayerId) {
      parts.push(`ID DE CAPA OBJETIVO: ${req.targetLayerId}`);
    }
    if (req.targetLayerName) {
      parts.push(`NOMBRE DE CAPA OBJETIVO: ${req.targetLayerName}`);
    }
  }
  if (req.existingLayers && req.existingLayers.length > 0) {
    const compactExisting = req.existingLayers.map((l) => ({
      id: l.id,
      name: l.name,
      primitives: l.primitives.map((p) => ({
        name: p.name,
        type: p.type,
        dimensions: p.dimensions,
        position: p.position,
        material: p.material,
      })),
    }));
    parts.push(`CAPAS ACTUALES EN ESCENA:\n${JSON.stringify(compactExisting)}`);
  }
  parts.push(`SOLICITUD DEL USUARIO:\n${req.prompt}`);
  if (req.imageBase64) {
    parts.push('NOTA: El usuario ha adjuntado una imagen/boceto/plano de referencia. Analízala cuidadosamente para extraer proporciones, geometría, niveles y materiales.');
  }
  return parts.join('\n\n');
}

function stripDataUrlPrefix(base64: string): { data: string; mimeType?: string } {
  const match = base64.match(/^data:([^;]+);base64,(.+)$/);
  if (match) {
    return { mimeType: match[1], data: match[2] };
  }
  return { data: base64 };
}

async function callClaude(
  apiKey: string,
  model: string,
  req: AIGenerateRequest
): Promise<string> {
  const userContent: Array<Record<string, unknown>> = [];

  if (req.imageBase64) {
    const parsed = stripDataUrlPrefix(req.imageBase64);
    userContent.push({
      type: 'image',
      source: {
        type: 'base64',
        media_type: req.imageMimeType || parsed.mimeType || 'image/png',
        data: parsed.data,
      },
    });
  }

  userContent.push({
    type: 'text',
    text: buildUserPrompt(req),
  });

  const response = await fetch('https://api.anthropic.com/v1/messages', {
    method: 'POST',
    headers: {
      'content-type': 'application/json',
      'x-api-key': apiKey,
      'anthropic-version': '2023-06-01',
    },
    body: JSON.stringify({
      model,
      max_tokens: 4096,
      temperature: 0.2,
      system: SYSTEM_PROMPT,
      messages: [{ role: 'user', content: userContent }],
    }),
  });

  if (!response.ok) {
    const errText = await response.text();
    throw new Error(`Claude API (${response.status}): ${errText.slice(0, 300)}`);
  }

  const data = (await response.json()) as {
    content?: Array<{ type: string; text?: string }>;
  };
  const textBlock = data.content?.find((c) => c.type === 'text');
  return textBlock?.text || '';
}

async function callGemini(
  apiKey: string,
  model: string,
  req: AIGenerateRequest
): Promise<string> {
  const parts: Array<Record<string, unknown>> = [];

  if (req.imageBase64) {
    const parsed = stripDataUrlPrefix(req.imageBase64);
    parts.push({
      inline_data: {
        mime_type: req.imageMimeType || parsed.mimeType || 'image/png',
        data: parsed.data,
      },
    });
  }

  parts.push({ text: buildUserPrompt(req) });

  const url = `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(
    model
  )}:generateContent?key=${encodeURIComponent(apiKey)}`;

  const response = await fetch(url, {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify({
      system_instruction: { parts: [{ text: SYSTEM_PROMPT }] },
      contents: [{ role: 'user', parts }],
      generationConfig: {
        temperature: 0.2,
        responseMimeType: 'application/json',
      },
    }),
  });

  if (!response.ok) {
    const errText = await response.text();
    throw new Error(`Gemini API (${response.status}): ${errText.slice(0, 300)}`);
  }

  const data = (await response.json()) as {
    candidates?: Array<{
      content?: { parts?: Array<{ text?: string }> };
    }>;
  };
  return data.candidates?.[0]?.content?.parts?.[0]?.text || '';
}

async function callOpenRouter(
  apiKey: string,
  model: string,
  req: AIGenerateRequest
): Promise<string> {
  const userContent: Array<Record<string, unknown>> = [
    { type: 'text', text: buildUserPrompt(req) },
  ];

  if (req.imageBase64) {
    const parsed = stripDataUrlPrefix(req.imageBase64);
    const mime = req.imageMimeType || parsed.mimeType || 'image/png';
    userContent.push({
      type: 'image_url',
      image_url: {
        url: `data:${mime};base64,${parsed.data}`,
      },
    });
  }

  const response = await fetch('https://openrouter.ai/api/v1/chat/completions', {
    method: 'POST',
    headers: {
      'content-type': 'application/json',
      authorization: `Bearer ${apiKey}`,
      'http-referer': 'https://construct3d.local',
      'x-title': 'Construct3D Studio',
    },
    body: JSON.stringify({
      model,
      temperature: 0.2,
      messages: [
        { role: 'system', content: SYSTEM_PROMPT },
        { role: 'user', content: userContent },
      ],
    }),
  });

  if (!response.ok) {
    const errText = await response.text();
    throw new Error(`OpenRouter API (${response.status}): ${errText.slice(0, 300)}`);
  }

  const data = (await response.json()) as {
    choices?: Array<{ message?: { content?: string } }>;
  };
  return data.choices?.[0]?.message?.content || '';
}

function mergeLayersForMode(
  mode: 'full' | 'layer',
  existingLayers: ModelLayer[],
  generatedLayers: ModelLayer[],
  targetLayerId?: string,
  targetLayerName?: string
): ModelLayer[] {
  if (mode === 'full') {
    return generatedLayers.map((l, idx) => ({ ...l, order: idx }));
  }

  const next = existingLayers.map((l) => ({ ...l }));
  const incoming = generatedLayers[0];
  if (!incoming) return next;

  const targetIdx = targetLayerId
    ? next.findIndex((l) => l.id === targetLayerId)
    : -1;

  if (targetIdx >= 0) {
    next[targetIdx] = {
      ...incoming,
      id: next[targetIdx].id,
      name: targetLayerName?.trim() || incoming.name || next[targetIdx].name,
      order: targetIdx,
    };
  } else {
    next.push({
      ...incoming,
      id: incoming.id || `layer-${crypto.randomUUID().slice(0, 8)}`,
      name: targetLayerName?.trim() || incoming.name,
      order: next.length,
    });
  }

  return next.map((l, idx) => ({ ...l, order: idx }));
}

function getSceneMaxY(layers: ModelLayer[]): number {
  let maxY = 0;
  for (const layer of layers) {
    for (const p of layer.primitives) {
      let halfH = 0.25;
      if (p.type === 'box') halfH = (p.dimensions[1] ?? 0.5) / 2;
      else if (p.type === 'cylinder') halfH = (p.dimensions[2] ?? 0.5) / 2;
      else if (p.type === 'cone') halfH = (p.dimensions[1] ?? 0.5) / 2;
      else if (p.type === 'sphere') halfH = p.dimensions[0] ?? 0.25;
      maxY = Math.max(maxY, (p.position[1] ?? 0) + halfH);
    }
  }
  return maxY;
}

function generateParametricFallback(req: AIGenerateRequest): {
  summary: string;
  notes: string;
  layers: ModelLayer[];
} {
  const text = req.prompt.toLowerCase();
  const hasImage = Boolean(req.imageBase64);
  const uid = () => crypto.randomUUID().slice(0, 6);

  if (req.mode === 'layer') {
    const topY = Math.max(0.5, getSceneMaxY(req.existingLayers || []));
    const layerName =
      req.targetLayerName?.trim() ||
      (text.includes('techo') || text.includes('cubierta')
        ? 'Cubierta Metálica'
        : text.includes('baranda')
        ? 'Baranda de Seguridad'
        : text.includes('armadura') || text.includes('acero') || text.includes('refuerzo')
        ? 'Refuerzo de Acero'
        : text.includes('vidrio') || text.includes('ventana')
        ? 'Cerramiento Acristalado'
        : 'Capa Constructiva Adicional');

    let primitives: GeometryPrimitive[];

    if (text.includes('techo') || text.includes('cubierta') || text.includes('losa')) {
      primitives = [
        {
          id: `p-${uid()}`,
          name: 'Losa / Cubierta Superior',
          type: 'box',
          dimensions: [3.2, 0.16, 2.4],
          position: [0, topY + 0.08, 0],
          rotation: [0, 0, 0],
          material: text.includes('met') ? 'steel' : 'concrete',
        },
        {
          id: `p-${uid()}`,
          name: 'Viga de Borde Frontal',
          type: 'box',
          dimensions: [3.2, 0.12, 0.14],
          position: [0, topY + 0.22, 1.13],
          rotation: [0, 0, 0],
          material: 'aluminum',
        },
        {
          id: `p-${uid()}`,
          name: 'Viga de Borde Posterior',
          type: 'box',
          dimensions: [3.2, 0.12, 0.14],
          position: [0, topY + 0.22, -1.13],
          rotation: [0, 0, 0],
          material: 'aluminum',
        },
      ];
    } else if (text.includes('baranda') || text.includes('pasamanos')) {
      primitives = [
        {
          id: `p-${uid()}`,
          name: 'Poste Izquierdo',
          type: 'cylinder',
          dimensions: [0.025, 0.025, 1.0],
          position: [-1.1, topY + 0.5, 0.8],
          rotation: [0, 0, 0],
          material: 'aluminum',
        },
        {
          id: `p-${uid()}`,
          name: 'Poste Central',
          type: 'cylinder',
          dimensions: [0.025, 0.025, 1.0],
          position: [0, topY + 0.5, 0.8],
          rotation: [0, 0, 0],
          material: 'aluminum',
        },
        {
          id: `p-${uid()}`,
          name: 'Poste Derecho',
          type: 'cylinder',
          dimensions: [0.025, 0.025, 1.0],
          position: [1.1, topY + 0.5, 0.8],
          rotation: [0, 0, 0],
          material: 'aluminum',
        },
        {
          id: `p-${uid()}`,
          name: 'Pasamanos Superior',
          type: 'cylinder',
          dimensions: [0.03, 0.03, 2.3],
          position: [0, topY + 1.0, 0.8],
          rotation: [0, 0, Math.PI / 2],
          material: 'steel',
        },
      ];
    } else if (text.includes('armadura') || text.includes('acero') || text.includes('perno')) {
      primitives = [
        {
          id: `p-${uid()}`,
          name: 'Varilla Vertical 1',
          type: 'cylinder',
          dimensions: [0.018, 0.018, Math.max(1.2, topY)],
          position: [0.22, Math.max(0.6, topY / 2), 0.22],
          rotation: [0, 0, 0],
          material: 'rebar',
        },
        {
          id: `p-${uid()}`,
          name: 'Varilla Vertical 2',
          type: 'cylinder',
          dimensions: [0.018, 0.018, Math.max(1.2, topY)],
          position: [-0.22, Math.max(0.6, topY / 2), 0.22],
          rotation: [0, 0, 0],
          material: 'rebar',
        },
        {
          id: `p-${uid()}`,
          name: 'Varilla Vertical 3',
          type: 'cylinder',
          dimensions: [0.018, 0.018, Math.max(1.2, topY)],
          position: [0.22, Math.max(0.6, topY / 2), -0.22],
          rotation: [0, 0, 0],
          material: 'rebar',
        },
        {
          id: `p-${uid()}`,
          name: 'Varilla Vertical 4',
          type: 'cylinder',
          dimensions: [0.018, 0.018, Math.max(1.2, topY)],
          position: [-0.22, Math.max(0.6, topY / 2), -0.22],
          rotation: [0, 0, 0],
          material: 'rebar',
        },
      ];
    } else {
      primitives = [
        {
          id: `p-${uid()}`,
          name: 'Elemento Principal de Capa',
          type: 'box',
          dimensions: [1.6, 0.28, 1.6],
          position: [0, topY + 0.14, 0],
          rotation: [0, 0, 0],
          material: text.includes('madera')
            ? 'wood'
            : text.includes('ladrillo')
            ? 'brick'
            : text.includes('vidrio')
            ? 'glass'
            : 'steel',
        },
        {
          id: `p-${uid()}`,
          name: 'Remate Superior',
          type: 'box',
          dimensions: [1.2, 0.14, 1.2],
          position: [0, topY + 0.35, 0],
          rotation: [0, 0, 0],
          material: 'aluminum',
        },
      ];
    }

    const newLayer: ModelLayer = {
      id: req.targetLayerId || `layer-${uid()}`,
      name: layerName,
      description: `Capa generada para: ${req.prompt.slice(0, 100)}`,
      color: '#38bdf8',
      visible: true,
      locked: false,
      order: req.existingLayers.length,
      primitives,
    };

    return {
      summary: `Se actualizó/añadió la capa "${layerName}" con ${primitives.length} elementos geométricos alineados al nivel superior (Y=${topY.toFixed(2)} m).${hasImage ? ' (Imagen de referencia procesada en modo paramétrico local).' : ''}`,
      notes:
        'Generado con el motor paramétrico local. Configura una API key de Claude, Gemini u OpenRouter en Ajustes IA para interpretación multimodal avanzada.',
      layers: mergeLayersForMode(
        'layer',
        req.existingLayers || [],
        [newLayer],
        req.targetLayerId,
        req.targetLayerName
      ),
    };
  }

  // Full model mode: keyword matching
  if (text.includes('escalera') || text.includes('peldañ') || text.includes('grada')) {
    const steps: GeometryPrimitive[] = Array.from({ length: 8 }, (_, i) => ({
      id: `p-step-${i + 1}-${uid()}`,
      name: `Peldaño ${i + 1}`,
      type: 'box',
      dimensions: [0.3, 0.18 * (i + 1), 1.3],
      position: [-1.35 + i * 0.3, (0.18 * (i + 1)) / 2, 0],
      rotation: [0, 0, 0],
      material: 'concrete',
    }));

    return {
      summary:
        'Modelo 3D de escalera monolítica de concreto armado con 8 peldaños (contrahuella 18 cm, huella 30 cm), descanso superior y baranda metálica lateral.',
      notes: 'Dividido en 2 capas: Estructura de Concreto y Baranda de Seguridad.',
      layers: [
        {
          id: `layer-steps-${uid()}`,
          name: '1. Peldaños y Descanso',
          color: '#94a3b8',
          visible: true,
          locked: false,
          order: 0,
          primitives: [
            ...steps,
            {
              id: `p-land-${uid()}`,
              name: 'Descanso Superior',
              type: 'box',
              dimensions: [1.2, 0.22, 1.3],
              position: [1.5, 1.51, 0],
              rotation: [0, 0, 0],
              material: 'concrete',
            },
          ],
        },
        {
          id: `layer-rail-${uid()}`,
          name: '2. Baranda Metálica',
          color: '#38bdf8',
          visible: true,
          locked: false,
          order: 1,
          primitives: [
            {
              id: `p-post1-${uid()}`,
              name: 'Poste Inicial',
              type: 'cylinder',
              dimensions: [0.025, 0.025, 0.95],
              position: [-1.35, 0.65, 0.6],
              rotation: [0, 0, 0],
              material: 'aluminum',
            },
            {
              id: `p-post2-${uid()}`,
              name: 'Poste Intermedio',
              type: 'cylinder',
              dimensions: [0.025, 0.025, 0.95],
              position: [-0.15, 1.37, 0.6],
              rotation: [0, 0, 0],
              material: 'aluminum',
            },
            {
              id: `p-post3-${uid()}`,
              name: 'Poste Superior',
              type: 'cylinder',
              dimensions: [0.025, 0.025, 0.95],
              position: [1.95, 2.08, 0.6],
              rotation: [0, 0, 0],
              material: 'aluminum',
            },
            {
              id: `p-hand-${uid()}`,
              name: 'Pasamanos Inclinado',
              type: 'cylinder',
              dimensions: [0.028, 0.028, 2.75],
              position: [-0.2, 1.82, 0.6],
              rotation: [0, 0, -1.03],
              material: 'steel',
            },
          ],
        },
      ],
    };
  }

  if (text.includes('muro') || text.includes('pared') || text.includes('ladrillo') || text.includes('fachada')) {
    return {
      summary:
        'Modelo 3D de muro de mampostería confinada de 4.2 m × 2.85 m con sobrecimiento, columnetas de amarre, viga corona, paños de ladrillo y ventana de aluminio.',
      notes: 'Separado en 3 capas para facilitar cuantificación de concreto, ladrillo y ventanería.',
      layers: [
        {
          id: `layer-conf-${uid()}`,
          name: '1. Confinamiento de Concreto',
          color: '#94a3b8',
          visible: true,
          locked: false,
          order: 0,
          primitives: [
            {
              id: `p-sc-${uid()}`,
              name: 'Sobrecimiento',
              type: 'box',
              dimensions: [4.2, 0.3, 0.3],
              position: [0, 0.15, 0],
              rotation: [0, 0, 0],
              material: 'concrete',
            },
            {
              id: `p-c1-${uid()}`,
              name: 'Columneta Izquierda',
              type: 'box',
              dimensions: [0.25, 2.3, 0.25],
              position: [-1.975, 1.45, 0],
              rotation: [0, 0, 0],
              material: 'concrete',
            },
            {
              id: `p-c2-${uid()}`,
              name: 'Columneta Derecha',
              type: 'box',
              dimensions: [0.25, 2.3, 0.25],
              position: [1.975, 1.45, 0],
              rotation: [0, 0, 0],
              material: 'concrete',
            },
            {
              id: `p-vc-${uid()}`,
              name: 'Viga Corona',
              type: 'box',
              dimensions: [4.2, 0.25, 0.25],
              position: [0, 2.725, 0],
              rotation: [0, 0, 0],
              material: 'concrete',
            },
          ],
        },
        {
          id: `layer-brick-${uid()}`,
          name: '2. Mampostería de Ladrillo',
          color: '#c2410c',
          visible: true,
          locked: false,
          order: 1,
          primitives: [
            {
              id: `p-b1-${uid()}`,
              name: 'Antepecho',
              type: 'box',
              dimensions: [3.7, 0.85, 0.18],
              position: [0, 0.725, 0],
              rotation: [0, 0, 0],
              material: 'brick',
            },
            {
              id: `p-b2-${uid()}`,
              name: 'Paño Izquierdo',
              type: 'box',
              dimensions: [1.1, 1.45, 0.18],
              position: [-1.3, 1.875, 0],
              rotation: [0, 0, 0],
              material: 'brick',
            },
            {
              id: `p-b3-${uid()}`,
              name: 'Paño Derecho',
              type: 'box',
              dimensions: [1.1, 1.45, 0.18],
              position: [1.3, 1.875, 0],
              rotation: [0, 0, 0],
              material: 'brick',
            },
            {
              id: `p-b4-${uid()}`,
              name: 'Dintel',
              type: 'box',
              dimensions: [1.5, 0.3, 0.18],
              position: [0, 2.45, 0],
              rotation: [0, 0, 0],
              material: 'brick',
            },
          ],
        },
        {
          id: `layer-win-${uid()}`,
          name: '3. Ventana Aluminio y Vidrio',
          color: '#38bdf8',
          visible: true,
          locked: false,
          order: 2,
          primitives: [
            {
              id: `p-gl-${uid()}`,
              name: 'Vidrio Templado',
              type: 'box',
              dimensions: [1.46, 1.1, 0.03],
              position: [0, 1.72, 0],
              rotation: [0, 0, 0],
              material: 'glass',
              opacity: 0.45,
            },
            {
              id: `p-fr-${uid()}`,
              name: 'Parteluz Aluminio',
              type: 'box',
              dimensions: [0.05, 1.14, 0.08],
              position: [0, 1.72, 0],
              rotation: [0, 0, 0],
              material: 'aluminum',
            },
          ],
        },
      ],
    };
  }

  if (text.includes('tanque') || text.includes('agua') || text.includes('tuber') || text.includes('silo')) {
    return {
      summary:
        'Modelo 3D de tanque elevado cilíndrico sobre torre metálica de 4 columnas, base de concreto armado y bajante vertical de impulsión.',
      notes: 'Organizado en 3 capas: Base de Concreto, Torre Metálica y Tanque + Tubería.',
      layers: [
        {
          id: `layer-tb-${uid()}`,
          name: '1. Base de Concreto',
          color: '#78716c',
          visible: true,
          locked: false,
          order: 0,
          primitives: [
            {
              id: `p-tbase-${uid()}`,
              name: 'Losa de Cimentación',
              type: 'box',
              dimensions: [2.4, 0.28, 2.4],
              position: [0, 0.14, 0],
              rotation: [0, 0, 0],
              material: 'concrete',
            },
          ],
        },
        {
          id: `layer-tw-${uid()}`,
          name: '2. Torre Metálica',
          color: '#f59e0b',
          visible: true,
          locked: false,
          order: 1,
          primitives: [
            {
              id: `p-tp1-${uid()}`,
              name: 'Columna NE',
              type: 'cylinder',
              dimensions: [0.075, 0.075, 2.2],
              position: [0.75, 1.38, 0.75],
              rotation: [0, 0, 0],
              material: 'steel',
            },
            {
              id: `p-tp2-${uid()}`,
              name: 'Columna NO',
              type: 'cylinder',
              dimensions: [0.075, 0.075, 2.2],
              position: [-0.75, 1.38, 0.75],
              rotation: [0, 0, 0],
              material: 'steel',
            },
            {
              id: `p-tp3-${uid()}`,
              name: 'Columna SE',
              type: 'cylinder',
              dimensions: [0.075, 0.075, 2.2],
              position: [0.75, 1.38, -0.75],
              rotation: [0, 0, 0],
              material: 'steel',
            },
            {
              id: `p-tp4-${uid()}`,
              name: 'Columna SO',
              type: 'cylinder',
              dimensions: [0.075, 0.075, 2.2],
              position: [-0.75, 1.38, -0.75],
              rotation: [0, 0, 0],
              material: 'steel',
            },
            {
              id: `p-tplat-${uid()}`,
              name: 'Plataforma Metálica',
              type: 'box',
              dimensions: [1.9, 0.14, 1.9],
              position: [0, 2.55, 0],
              rotation: [0, 0, 0],
              material: 'steel',
            },
          ],
        },
        {
          id: `layer-tk-${uid()}`,
          name: '3. Tanque y Tubería',
          color: '#38bdf8',
          visible: true,
          locked: false,
          order: 2,
          primitives: [
            {
              id: `p-tkc-${uid()}`,
              name: 'Cilindro de Almacenamiento',
              type: 'cylinder',
              dimensions: [0.9, 0.9, 1.5],
              position: [0, 3.37, 0],
              rotation: [0, 0, 0],
              material: 'aluminum',
              color: '#0284c7',
            },
            {
              id: `p-tkt-${uid()}`,
              name: 'Tapa Cónica',
              type: 'cone',
              dimensions: [0.94, 0.36],
              position: [0, 4.3, 0],
              rotation: [0, 0, 0],
              material: 'aluminum',
            },
            {
              id: `p-tpipe-${uid()}`,
              name: 'Bajante Principal',
              type: 'cylinder',
              dimensions: [0.06, 0.06, 2.4],
              position: [0, 1.48, 0],
              rotation: [0, 0, 0],
              material: 'steel',
              color: '#f59e0b',
            },
          ],
        },
      ],
    };
  }

  if (text.includes('techo') || text.includes('cubierta') || text.includes('galp') || text.includes('nave')) {
    return {
      summary:
        'Modelo 3D de nave industrial ligera de 5.0 × 4.0 m con 4 columnas metálicas, vigas longitudinales y cubierta a dos aguas.',
      notes: 'Dividido en 3 capas: Dados de Fundación, Estructura Metálica y Cubierta a Dos Aguas.',
      layers: [
        {
          id: `layer-nd-${uid()}`,
          name: '1. Dados de Fundación',
          color: '#94a3b8',
          visible: true,
          locked: false,
          order: 0,
          primitives: [
            { id: `p-d1-${uid()}`, name: 'Dado NE', type: 'box', dimensions: [0.6, 0.3, 0.6], position: [2.2, 0.15, 1.7], rotation: [0, 0, 0], material: 'concrete' },
            { id: `p-d2-${uid()}`, name: 'Dado NO', type: 'box', dimensions: [0.6, 0.3, 0.6], position: [-2.2, 0.15, 1.7], rotation: [0, 0, 0], material: 'concrete' },
            { id: `p-d3-${uid()}`, name: 'Dado SE', type: 'box', dimensions: [0.6, 0.3, 0.6], position: [2.2, 0.15, -1.7], rotation: [0, 0, 0], material: 'concrete' },
            { id: `p-d4-${uid()}`, name: 'Dado SO', type: 'box', dimensions: [0.6, 0.3, 0.6], position: [-2.2, 0.15, -1.7], rotation: [0, 0, 0], material: 'concrete' },
          ],
        },
        {
          id: `layer-ns-${uid()}`,
          name: '2. Columnas y Vigas Metálicas',
          color: '#f59e0b',
          visible: true,
          locked: false,
          order: 1,
          primitives: [
            { id: `p-nc1-${uid()}`, name: 'Columna NE', type: 'box', dimensions: [0.2, 2.8, 0.2], position: [2.2, 1.7, 1.7], rotation: [0, 0, 0], material: 'steel' },
            { id: `p-nc2-${uid()}`, name: 'Columna NO', type: 'box', dimensions: [0.2, 2.8, 0.2], position: [-2.2, 1.7, 1.7], rotation: [0, 0, 0], material: 'steel' },
            { id: `p-nc3-${uid()}`, name: 'Columna SE', type: 'box', dimensions: [0.2, 2.8, 0.2], position: [2.2, 1.7, -1.7], rotation: [0, 0, 0], material: 'steel' },
            { id: `p-nc4-${uid()}`, name: 'Columna SO', type: 'box', dimensions: [0.2, 2.8, 0.2], position: [-2.2, 1.7, -1.7], rotation: [0, 0, 0], material: 'steel' },
            { id: `p-nv1-${uid()}`, name: 'Viga Frontal', type: 'box', dimensions: [4.6, 0.24, 0.18], position: [0, 3.15, 1.7], rotation: [0, 0, 0], material: 'steel' },
            { id: `p-nv2-${uid()}`, name: 'Viga Posterior', type: 'box', dimensions: [4.6, 0.24, 0.18], position: [0, 3.15, -1.7], rotation: [0, 0, 0], material: 'steel' },
          ],
        },
        {
          id: `layer-nr-${uid()}`,
          name: '3. Cubierta a Dos Aguas',
          color: '#38bdf8',
          visible: true,
          locked: false,
          order: 2,
          primitives: [
            { id: `p-rf1-${uid()}`, name: 'Faldón Frontal', type: 'box', dimensions: [5.0, 0.08, 2.25], position: [0, 3.65, 1.0], rotation: [0.32, 0, 0], material: 'aluminum', color: '#0284c7' },
            { id: `p-rf2-${uid()}`, name: 'Faldón Posterior', type: 'box', dimensions: [5.0, 0.08, 2.25], position: [0, 3.65, -1.0], rotation: [-0.32, 0, 0], material: 'aluminum', color: '#0284c7' },
          ],
        },
      ],
    };
  }

  if (text.includes('puente') || text.includes('viga') || text.includes('prefabric')) {
    return {
      summary:
        'Modelo 3D de viga prefabricada tipo I de 5.2 m de longitud sobre apoyos elastoméricos con cables de postensado y losa superior.',
      notes: 'Dividido en 3 capas: Apoyos, Viga Tipo I y Postensado.',
      layers: [
        {
          id: `layer-ba-${uid()}`,
          name: '1. Apoyos de Neopreno',
          color: '#475569',
          visible: true,
          locked: false,
          order: 0,
          primitives: [
            { id: `p-ba1-${uid()}`, name: 'Apoyo Izquierdo', type: 'box', dimensions: [0.5, 0.14, 0.6], position: [-2.25, 0.07, 0], rotation: [0, 0, 0], material: 'asphalt' },
            { id: `p-ba2-${uid()}`, name: 'Apoyo Derecho', type: 'box', dimensions: [0.5, 0.14, 0.6], position: [2.25, 0.07, 0], rotation: [0, 0, 0], material: 'asphalt' },
          ],
        },
        {
          id: `layer-bv-${uid()}`,
          name: '2. Viga Tipo I',
          color: '#94a3b8',
          visible: true,
          locked: false,
          order: 1,
          primitives: [
            { id: `p-bv1-${uid()}`, name: 'Patín Inferior', type: 'box', dimensions: [5.2, 0.22, 0.6], position: [0, 0.25, 0], rotation: [0, 0, 0], material: 'concrete' },
            { id: `p-bv2-${uid()}`, name: 'Alma Central', type: 'box', dimensions: [5.2, 0.6, 0.22], position: [0, 0.66, 0], rotation: [0, 0, 0], material: 'concrete' },
            { id: `p-bv3-${uid()}`, name: 'Patín Superior', type: 'box', dimensions: [5.2, 0.2, 0.55], position: [0, 1.06, 0], rotation: [0, 0, 0], material: 'concrete' },
          ],
        },
        {
          id: `layer-bt-${uid()}`,
          name: '3. Cables de Postensado',
          color: '#f59e0b',
          visible: true,
          locked: false,
          order: 2,
          primitives: [
            { id: `p-bt1-${uid()}`, name: 'Tendón 1', type: 'cylinder', dimensions: [0.025, 0.025, 5.3], position: [0, 0.24, 0.16], rotation: [0, 0, Math.PI / 2], material: 'rebar' },
            { id: `p-bt2-${uid()}`, name: 'Tendón 2', type: 'cylinder', dimensions: [0.025, 0.025, 5.3], position: [0, 0.24, -0.16], rotation: [0, 0, Math.PI / 2], material: 'rebar' },
          ],
        },
      ],
    };
  }

  if (text.includes('zapata') || text.includes('ciment') || text.includes('pedestal') || text.includes('placa')) {
    return {
      summary:
        'Modelo 3D de zapata aislada de concreto armado (2.0 × 2.0 m) con solado de limpieza, pedestal, armadura longitudinal y placa base metálica con pernos.',
      notes: 'Organizado en 4 capas constructivas independientes.',
      layers: [
        {
          id: `layer-sol-${uid()}`,
          name: '1. Solado de Limpieza',
          color: '#78716c',
          visible: true,
          locked: false,
          order: 0,
          primitives: [
            { id: `p-sol-${uid()}`, name: 'Solado 10 cm', type: 'box', dimensions: [2.2, 0.1, 2.2], position: [0, 0.05, 0], rotation: [0, 0, 0], material: 'concrete', color: '#78716c' },
          ],
        },
        {
          id: `layer-zap-${uid()}`,
          name: '2. Zapata de Concreto',
          color: '#94a3b8',
          visible: true,
          locked: false,
          order: 1,
          primitives: [
            { id: `p-zap-${uid()}`, name: 'Dado de Zapata', type: 'box', dimensions: [2.0, 0.42, 2.0], position: [0, 0.31, 0], rotation: [0, 0, 0], material: 'concrete' },
          ],
        },
        {
          id: `layer-ped-${uid()}`,
          name: '3. Pedestal y Armadura',
          color: '#f59e0b',
          visible: true,
          locked: false,
          order: 2,
          primitives: [
            { id: `p-ped-${uid()}`, name: 'Pedestal', type: 'box', dimensions: [0.55, 0.9, 0.55], position: [0, 0.97, 0], rotation: [0, 0, 0], material: 'concrete', opacity: 0.88 },
            { id: `p-r1-${uid()}`, name: 'Acero NE', type: 'cylinder', dimensions: [0.016, 0.016, 1.2], position: [0.2, 0.85, 0.2], rotation: [0, 0, 0], material: 'rebar' },
            { id: `p-r2-${uid()}`, name: 'Acero NO', type: 'cylinder', dimensions: [0.016, 0.016, 1.2], position: [-0.2, 0.85, 0.2], rotation: [0, 0, 0], material: 'rebar' },
            { id: `p-r3-${uid()}`, name: 'Acero SE', type: 'cylinder', dimensions: [0.016, 0.016, 1.2], position: [0.2, 0.85, -0.2], rotation: [0, 0, 0], material: 'rebar' },
            { id: `p-r4-${uid()}`, name: 'Acero SO', type: 'cylinder', dimensions: [0.016, 0.016, 1.2], position: [-0.2, 0.85, -0.2], rotation: [0, 0, 0], material: 'rebar' },
          ],
        },
        {
          id: `layer-pb-${uid()}`,
          name: '4. Placa Base y Pernos',
          color: '#38bdf8',
          visible: true,
          locked: false,
          order: 3,
          primitives: [
            { id: `p-pb-${uid()}`, name: 'Placa Base A36', type: 'box', dimensions: [0.48, 0.04, 0.48], position: [0, 1.44, 0], rotation: [0, 0, 0], material: 'steel' },
            { id: `p-b1-${uid()}`, name: 'Perno 1', type: 'cylinder', dimensions: [0.018, 0.018, 0.14], position: [0.17, 1.48, 0.17], rotation: [0, 0, 0], material: 'aluminum' },
            { id: `p-b2-${uid()}`, name: 'Perno 2', type: 'cylinder', dimensions: [0.018, 0.018, 0.14], position: [-0.17, 1.48, 0.17], rotation: [0, 0, 0], material: 'aluminum' },
            { id: `p-b3-${uid()}`, name: 'Perno 3', type: 'cylinder', dimensions: [0.018, 0.018, 0.14], position: [0.17, 1.48, -0.17], rotation: [0, 0, 0], material: 'aluminum' },
            { id: `p-b4-${uid()}`, name: 'Perno 4', type: 'cylinder', dimensions: [0.018, 0.018, 0.14], position: [-0.17, 1.48, -0.17], rotation: [0, 0, 0], material: 'aluminum' },
          ],
        },
      ],
    };
  }

  // Default structural portico
  return {
    summary: `Modelo 3D estructural generado para "${req.prompt.slice(0, 80)}": módulo aporticado de 4.2 × 3.2 m con cimentación, columnas, vigas y losa superior.${hasImage ? ' (Imagen de referencia recibida).' : ''}`,
    notes:
      'Generado con el motor paramétrico local. Configura una API key en Ajustes IA para diseño generativo completo con Claude, Gemini u OpenRouter.',
    layers: [
      {
        id: `layer-base-${uid()}`,
        name: '1. Cimentación y Losa Base',
        color: '#78716c',
        visible: true,
        locked: false,
        order: 0,
        primitives: [
          { id: `p-lbase-${uid()}`, name: 'Losa de Cimentación', type: 'box', dimensions: [4.6, 0.25, 3.0], position: [0, 0.125, 0], rotation: [0, 0, 0], material: 'concrete' },
        ],
      },
      {
        id: `layer-cols-${uid()}`,
        name: '2. Columnas Estructurales',
        color: '#94a3b8',
        visible: true,
        locked: false,
        order: 1,
        primitives: [
          { id: `p-c1-${uid()}`, name: 'Columna NE', type: 'box', dimensions: [0.35, 2.8, 0.35], position: [1.9, 1.65, 1.1], rotation: [0, 0, 0], material: 'concrete' },
          { id: `p-c2-${uid()}`, name: 'Columna NO', type: 'box', dimensions: [0.35, 2.8, 0.35], position: [-1.9, 1.65, 1.1], rotation: [0, 0, 0], material: 'concrete' },
          { id: `p-c3-${uid()}`, name: 'Columna SE', type: 'box', dimensions: [0.35, 2.8, 0.35], position: [1.9, 1.65, -1.1], rotation: [0, 0, 0], material: 'concrete' },
          { id: `p-c4-${uid()}`, name: 'Columna SO', type: 'box', dimensions: [0.35, 2.8, 0.35], position: [-1.9, 1.65, -1.1], rotation: [0, 0, 0], material: 'concrete' },
        ],
      },
      {
        id: `layer-roof-${uid()}`,
        name: '3. Vigas y Losa Superior',
        color: '#f59e0b',
        visible: true,
        locked: false,
        order: 2,
        primitives: [
          { id: `p-vf-${uid()}`, name: 'Viga Frontal', type: 'box', dimensions: [4.15, 0.4, 0.3], position: [0, 3.05, 1.1], rotation: [0, 0, 0], material: 'concrete' },
          { id: `p-vp-${uid()}`, name: 'Viga Posterior', type: 'box', dimensions: [4.15, 0.4, 0.3], position: [0, 3.05, -1.1], rotation: [0, 0, 0], material: 'concrete' },
          { id: `p-lsup-${uid()}`, name: 'Losa de Entrepiso', type: 'box', dimensions: [4.6, 0.18, 3.0], position: [0, 3.34, 0], rotation: [0, 0, 0], material: 'concrete', color: '#cbd5e1' },
        ],
      },
    ],
  };
}

function getSelectedProviderConfig(
  override?: AIProviderName
): { provider: AIProviderName; model: string; apiKey: string } | null {
  let row: AISettingRow | undefined;

  if (override) {
    row = db
      .prepare('SELECT * FROM ai_settings WHERE provider = ?')
      .get(override) as AISettingRow | undefined;
  } else {
    row = db
      .prepare('SELECT * FROM ai_settings WHERE is_active = 1 LIMIT 1')
      .get() as AISettingRow | undefined;
  }

  if (!row) return null;
  const apiKey = decryptSecret(row.api_key_encrypted);
  return {
    provider: row.provider,
    model: row.model,
    apiKey,
  };
}

export async function generateConstructionModel(
  req: AIGenerateRequest
): Promise<AIGenerateResponse> {
  const config = getSelectedProviderConfig(req.providerOverride);

  if (!config || !config.apiKey) {
    const fallback = generateParametricFallback(req);
    return {
      summary: fallback.summary,
      notes: fallback.notes,
      providerUsed: 'Paramétrico Local',
      modelUsed: 'construct3d-parametric-v1',
      usedFallback: true,
      mode: req.mode,
      layers: fallback.layers,
    };
  }

  try {
    let rawText = '';
    if (config.provider === 'claude') {
      rawText = await callClaude(config.apiKey, config.model, req);
    } else if (config.provider === 'gemini') {
      rawText = await callGemini(config.apiKey, config.model, req);
    } else if (config.provider === 'openrouter') {
      rawText = await callOpenRouter(config.apiKey, config.model, req);
    }

    const parsed = extractJsonObject(rawText);
    const sanitizedLayers = sanitizeLayers(parsed?.layers);

    if (!parsed || sanitizedLayers.length === 0) {
      throw new Error('La respuesta del modelo no contenía geometría 3D válida.');
    }

    const finalLayers = mergeLayersForMode(
      req.mode,
      req.existingLayers || [],
      sanitizedLayers,
      req.targetLayerId,
      req.targetLayerName
    );

    return {
      summary:
        typeof parsed.summary === 'string' && parsed.summary.trim()
          ? parsed.summary.trim()
          : `Modelo generado correctamente con ${finalLayers.length} capa(s).`,
      notes: typeof parsed.notes === 'string' ? parsed.notes.trim() : undefined,
      providerUsed: config.provider,
      modelUsed: config.model,
      usedFallback: false,
      mode: req.mode,
      layers: finalLayers,
    };
  } catch (err) {
    const reason = err instanceof Error ? err.message : 'Error desconocido de IA';
    console.error(`[aiAgent] Error invocando ${config.provider}:`, reason);

    const fallback = generateParametricFallback(req);
    return {
      summary: fallback.summary,
      notes: `Se utilizó el motor paramétrico local porque falló la conexión con ${config.provider}: ${reason}`,
      providerUsed: 'Paramétrico Local (Respaldo)',
      modelUsed: config.model,
      usedFallback: true,
      mode: req.mode,
      layers: fallback.layers,
    };
  }
}

export async function testProviderConnection(
  provider: AIProviderName,
  apiKey: string,
  model: string
): Promise<{ ok: boolean; message: string; latencyMs: number }> {
  const start = Date.now();
  if (!apiKey.trim()) {
    return {
      ok: false,
      message: 'Debes ingresar una API key para probar la conexión.',
      latencyMs: 0,
    };
  }

  try {
    if (provider === 'claude') {
      const resp = await fetch('https://api.anthropic.com/v1/messages', {
        method: 'POST',
        headers: {
          'content-type': 'application/json',
          'x-api-key': apiKey.trim(),
          'anthropic-version': '2023-06-01',
        },
        body: JSON.stringify({
          model,
          max_tokens: 16,
          messages: [{ role: 'user', content: 'Responde únicamente: OK' }],
        }),
      });
      const latencyMs = Date.now() - start;
      if (!resp.ok) {
        const err = await resp.text();
        return {
          ok: false,
          message: `Error Claude (${resp.status}): ${err.slice(0, 180)}`,
          latencyMs,
        };
      }
      return {
        ok: true,
        message: `Conexión exitosa con Claude (${model}).`,
        latencyMs,
      };
    }

    if (provider === 'gemini') {
      const url = `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(
        model
      )}:generateContent?key=${encodeURIComponent(apiKey.trim())}`;
      const resp = await fetch(url, {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({
          contents: [{ role: 'user', parts: [{ text: 'Responde únicamente: OK' }] }],
          generationConfig: { maxOutputTokens: 16 },
        }),
      });
      const latencyMs = Date.now() - start;
      if (!resp.ok) {
        const err = await resp.text();
        return {
          ok: false,
          message: `Error Gemini (${resp.status}): ${err.slice(0, 180)}`,
          latencyMs,
        };
      }
      return {
        ok: true,
        message: `Conexión exitosa con Gemini (${model}).`,
        latencyMs,
      };
    }

    // OpenRouter
    const resp = await fetch('https://openrouter.ai/api/v1/chat/completions', {
      method: 'POST',
      headers: {
        'content-type': 'application/json',
        authorization: `Bearer ${apiKey.trim()}`,
        'http-referer': 'https://construct3d.local',
        'x-title': 'Construct3D Studio',
      },
      body: JSON.stringify({
        model,
        max_tokens: 16,
        messages: [{ role: 'user', content: 'Responde únicamente: OK' }],
      }),
    });
    const latencyMs = Date.now() - start;
    if (!resp.ok) {
      const err = await resp.text();
      return {
        ok: false,
        message: `Error OpenRouter (${resp.status}): ${err.slice(0, 180)}`,
        latencyMs,
      };
    }
    return {
      ok: true,
      message: `Conexión exitosa con OpenRouter (${model}).`,
      latencyMs,
    };
  } catch (err) {
    return {
      ok: false,
      message: `No se pudo conectar con ${provider}: ${
        err instanceof Error ? err.message : 'Error de red'
      }`,
      latencyMs: Date.now() - start,
    };
  }
}
