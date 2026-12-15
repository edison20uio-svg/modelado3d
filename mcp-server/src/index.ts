#!/usr/bin/env node
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { DatabaseSync } from 'node:sqlite';
import { McpServer } from '@modelcontextprotocol/sdk/server/mcp.js';
import { StdioServerTransport } from '@modelcontextprotocol/sdk/server/stdio.js';
import { z } from 'zod';
import type {
  ConstructionMaterial,
  ModelLayer,
  SuggestionCategory,
} from '../../shared/types.js';
import {
  MATERIAL_DENSITIES,
  MATERIAL_LABELS,
  calculateProjectBOM,
  computeOverallDimensions,
} from './bom.js';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

/**
 * Detecta la raíz del workspace buscando PROJECT_INFO.md o server/data/construct3d.db.
 * Funciona tanto al ejecutar con `tsx src/index.ts` como compilado en `dist/mcp-server/src/index.js`.
 */
function resolveWorkspaceRoot(): string {
  let current = __dirname;
  for (let i = 0; i < 6; i += 1) {
    if (
      fs.existsSync(path.join(current, 'PROJECT_INFO.md')) ||
      fs.existsSync(path.join(current, 'server', 'data', 'construct3d.db')) ||
      fs.existsSync(path.join(current, 'server', 'package.json'))
    ) {
      return current;
    }
    const parent = path.dirname(current);
    if (parent === current) break;
    current = parent;
  }
  return path.resolve(__dirname, '../../../');
}

const WORKSPACE_ROOT = resolveWorkspaceRoot();
const DB_PATH =
  process.env.CONSTRUCT3D_DB_PATH ||
  path.join(WORKSPACE_ROOT, 'server', 'data', 'construct3d.db');

fs.mkdirSync(path.dirname(DB_PATH), { recursive: true });

const db = new DatabaseSync(DB_PATH);
db.exec(`
  PRAGMA journal_mode = WAL;
  PRAGMA foreign_keys = ON;
  PRAGMA busy_timeout = 5000;
`);

// --- Esquemas Zod reutilizables ---

const constructionMaterialSchema = z.enum([
  'concrete',
  'steel',
  'rebar',
  'brick',
  'wood',
  'glass',
  'aluminum',
  'asphalt',
  'insulation',
]);

const primitiveTypeSchema = z.enum(['box', 'cylinder', 'cone', 'sphere', 'torus']);

const geometryPrimitiveSchema = z.object({
  id: z.string().min(1).describe('Identificador único de la primitiva (ej. prim-zapata-1)'),
  name: z.string().min(1).describe('Nombre descriptivo de la pieza en español'),
  type: primitiveTypeSchema.describe('Tipo de geometría 3D'),
  dimensions: z
    .array(z.number().positive())
    .min(1)
    .max(3)
    .describe(
      'Dimensiones en metros: box=[w,h,d], cylinder=[rTop,rBottom,h], cone=[r,h], sphere=[r], torus=[radius,tube]',
    ),
  position: z
    .tuple([z.number(), z.number(), z.number()])
    .describe('Posición [x, y, z] en metros (sistema Y-up, suelo en y=0)'),
  rotation: z
    .tuple([z.number(), z.number(), z.number()])
    .default([0, 0, 0])
    .describe('Rotación [rx, ry, rz] en radianes'),
  material: constructionMaterialSchema.describe('Material constructivo'),
  color: z.string().optional().describe('Color hexadecimal opcional (ej. #64748b)'),
  opacity: z.number().min(0).max(1).optional().describe('Opacidad opcional entre 0 y 1'),
  wireframe: z.boolean().optional().describe('Renderizar en malla de alambre'),
});

const modelLayerSchema = z.object({
  id: z.string().min(1).describe('Identificador único de la capa (ej. layer-cimentacion)'),
  name: z.string().min(1).describe('Nombre de la capa constructiva'),
  description: z.string().optional().describe('Descripción técnica opcional de la capa'),
  color: z.string().default('#f59e0b').describe('Color identificador hexadecimal de la capa'),
  visible: z.boolean().default(true).describe('Visibilidad inicial de la capa'),
  locked: z.boolean().default(false).describe('Estado de bloqueo de edición'),
  order: z.number().int().min(0).default(0).describe('Orden de apilamiento de la capa'),
  primitives: z
    .array(geometryPrimitiveSchema)
    .describe('Lista de primitivas 3D pertenecientes a esta capa'),
});

const suggestionCategorySchema = z.enum([
  'Cimentaciones',
  'Estructuras',
  'Prefabricados',
  'Uniones Metálicas',
  'Muros y Fachadas',
  'Instalaciones',
]);

// --- Utilidades de base de datos ---

function safeParseJSON<T>(raw: unknown, fallback: T): T {
  if (typeof raw !== 'string' || !raw.trim()) return fallback;
  try {
    return JSON.parse(raw) as T;
  } catch {
    return fallback;
  }
}

function getDefaultActor(): { userId: number; userName: string } {
  const row = db
    .prepare('SELECT id, name FROM users ORDER BY id ASC LIMIT 1')
    .get() as { id: number; name: string } | undefined;

  if (row) {
    return { userId: row.id, userName: `${row.name} (MCP)` };
  }
  return { userId: 1, userName: 'Agente IA (MCP)' };
}

function logActivity(action: string, entityType: string, details: string): void {
  const actor = getDefaultActor();
  const now = new Date().toISOString();
  db.prepare(
    `INSERT INTO activity_logs (user_id, user_name, action, entity_type, details, created_at)
     VALUES (?, ?, ?, ?, ?, ?)`,
  ).run(actor.userId, actor.userName, action, entityType, details, now);
}

function jsonTextResult(data: unknown, isError = false) {
  return {
    content: [
      {
        type: 'text' as const,
        text: JSON.stringify(data, null, 2),
      },
    ],
    ...(isError ? { isError: true } : {}),
  };
}

// --- Creación del servidor MCP ---

const server = new McpServer({
  name: 'construct3d-studio',
  version: '1.0.0',
});

// 1. Tool: list_projects
server.registerTool(
  'list_projects',
  {
    title: 'Listar Proyectos 3D',
    description:
      'Lista todos los proyectos de construcción 3D almacenados en Construct3D Studio con su conteo de capas, primitivas y fecha de actualización. / Lists all 3D construction projects in SQLite.',
    inputSchema: {
      category: z
        .string()
        .optional()
        .describe('Filtrar opcionalmente por categoría (ej. Cimentaciones, Estructuras)'),
      search: z
        .string()
        .optional()
        .describe('Texto opcional para buscar por nombre o descripción'),
    },
  },
  async ({ category, search }) => {
    const rows = db
      .prepare(
        `SELECT p.id, p.name, p.description, p.category, p.layers_json, p.updated_at, p.created_at,
                COALESCE(u.name, 'Sistema') AS created_by_name
         FROM projects p
         LEFT JOIN users u ON u.id = p.created_by
         ORDER BY p.updated_at DESC`,
      )
      .all() as Array<{
      id: number;
      name: string;
      description: string;
      category: string;
      layers_json: string;
      updated_at: string;
      created_at: string;
      created_by_name: string;
    }>;

    const searchLower = search?.trim().toLowerCase();
    const categoryLower = category?.trim().toLowerCase();

    const projects = rows
      .filter((row) => {
        if (categoryLower && row.category.toLowerCase() !== categoryLower) return false;
        if (
          searchLower &&
          !row.name.toLowerCase().includes(searchLower) &&
          !row.description.toLowerCase().includes(searchLower)
        ) {
          return false;
        }
        return true;
      })
      .map((row) => {
        const layers = safeParseJSON<ModelLayer[]>(row.layers_json, []);
        const primitiveCount = layers.reduce(
          (acc, layer) => acc + (Array.isArray(layer.primitives) ? layer.primitives.length : 0),
          0,
        );
        return {
          id: row.id,
          name: row.name,
          description: row.description,
          category: row.category,
          layerCount: layers.length,
          primitiveCount,
          createdByName: row.created_by_name,
          updatedAt: row.updated_at,
        };
      });

    return jsonTextResult({
      total: projects.length,
      projects,
    });
  },
);

// 2. Tool: get_project
server.registerTool(
  'get_project',
  {
    title: 'Obtener Proyecto 3D',
    description:
      'Obtiene los detalles completos de un proyecto 3D por su projectId, incluyendo todas sus capas, primitivas geométricas y dimensiones generales (bounding box). / Gets full details of a project by ID.',
    inputSchema: {
      projectId: z.number().int().positive().describe('ID numérico del proyecto en SQLite'),
    },
  },
  async ({ projectId }) => {
    const row = db
      .prepare(
        `SELECT p.id, p.name, p.description, p.category, p.layers_json, p.created_by,
                p.created_at, p.updated_at, COALESCE(u.name, 'Sistema') AS created_by_name
         FROM projects p
         LEFT JOIN users u ON u.id = p.created_by
         WHERE p.id = ?`,
      )
      .get(projectId) as
      | {
          id: number;
          name: string;
          description: string;
          category: string;
          layers_json: string;
          created_by: number;
          created_at: string;
          updated_at: string;
          created_by_name: string;
        }
      | undefined;

    if (!row) {
      return jsonTextResult({ error: `Proyecto con ID ${projectId} no encontrado.` }, true);
    }

    const layers = safeParseJSON<ModelLayer[]>(row.layers_json, []);
    const primitiveCount = layers.reduce(
      (acc, layer) => acc + (Array.isArray(layer.primitives) ? layer.primitives.length : 0),
      0,
    );
    const { overallDimensions, boundingBox } = computeOverallDimensions(layers);

    return jsonTextResult({
      id: row.id,
      name: row.name,
      description: row.description,
      category: row.category,
      createdBy: row.created_by,
      createdByName: row.created_by_name,
      createdAt: row.created_at,
      updatedAt: row.updated_at,
      layerCount: layers.length,
      primitiveCount,
      overallDimensions,
      boundingBox,
      layers,
    });
  },
);

// 3. Tool: create_project
server.registerTool(
  'create_project',
  {
    title: 'Crear Proyecto 3D',
    description:
      'Crea un nuevo proyecto 3D directamente en SQLite y registra la actividad MCP_PROJECT_CREATED para que aparezca de inmediato en el Dashboard y Estudio 3D web. / Creates a new 3D construction project.',
    inputSchema: {
      name: z.string().min(2).describe('Nombre del proyecto de construcción 3D'),
      description: z
        .string()
        .default('')
        .describe('Descripción técnica del proyecto o pieza estructural'),
      category: z
        .string()
        .default('Estructuras')
        .describe('Categoría constructiva (ej. Cimentaciones, Estructuras, Prefabricados)'),
      layers: z
        .array(modelLayerSchema)
        .min(1)
        .describe('Capas 3D iniciales del proyecto con sus primitivas geométricas'),
    },
  },
  async ({ name, description, category, layers }) => {
    const actor = getDefaultActor();
    const now = new Date().toISOString();

    const normalizedLayers: ModelLayer[] = layers.map((layer, index) => ({
      ...layer,
      order: typeof layer.order === 'number' ? layer.order : index,
    }));

    const result = db
      .prepare(
        `INSERT INTO projects (name, description, category, layers_json, messages_json, created_by, created_at, updated_at)
         VALUES (?, ?, ?, ?, '[]', ?, ?, ?)`,
      )
      .run(
        name.trim(),
        description.trim(),
        category.trim() || 'Estructuras',
        JSON.stringify(normalizedLayers),
        actor.userId,
        now,
        now,
      );

    const projectId = Number(result.lastInsertRowid);
    const primitiveCount = normalizedLayers.reduce((acc, l) => acc + l.primitives.length, 0);
    const { overallDimensions } = computeOverallDimensions(normalizedLayers);

    logActivity(
      'MCP_PROJECT_CREATED',
      'project',
      `Proyecto "${name.trim()}" (#${projectId}) creado vía MCP con ${normalizedLayers.length} capas y ${primitiveCount} primitivas.`,
    );

    return jsonTextResult({
      success: true,
      projectId,
      name: name.trim(),
      category: category.trim() || 'Estructuras',
      layerCount: normalizedLayers.length,
      primitiveCount,
      overallDimensions,
      createdAt: now,
    });
  },
);

// 4. Tool: update_project_layers
server.registerTool(
  'update_project_layers',
  {
    title: 'Actualizar Capas de Proyecto',
    description:
      'Reemplaza las capas 3D completas de un proyecto existente por su projectId y registra MCP_LAYERS_UPDATED. / Replaces all layers of an existing project.',
    inputSchema: {
      projectId: z.number().int().positive().describe('ID del proyecto a actualizar'),
      layers: z
        .array(modelLayerSchema)
        .describe('Arreglo completo de capas que reemplazará las capas actuales del proyecto'),
    },
  },
  async ({ projectId, layers }) => {
    const existing = db
      .prepare('SELECT id, name FROM projects WHERE id = ?')
      .get(projectId) as { id: number; name: string } | undefined;

    if (!existing) {
      return jsonTextResult({ error: `Proyecto con ID ${projectId} no encontrado.` }, true);
    }

    const now = new Date().toISOString();
    const normalizedLayers: ModelLayer[] = layers.map((layer, index) => ({
      ...layer,
      order: typeof layer.order === 'number' ? layer.order : index,
    }));

    db.prepare('UPDATE projects SET layers_json = ?, updated_at = ? WHERE id = ?').run(
      JSON.stringify(normalizedLayers),
      now,
      projectId,
    );

    const primitiveCount = normalizedLayers.reduce((acc, l) => acc + l.primitives.length, 0);
    const { overallDimensions } = computeOverallDimensions(normalizedLayers);

    logActivity(
      'MCP_LAYERS_UPDATED',
      'project',
      `Capas del proyecto "${existing.name}" (#${projectId}) actualizadas vía MCP (${normalizedLayers.length} capas, ${primitiveCount} primitivas).`,
    );

    return jsonTextResult({
      success: true,
      projectId,
      projectName: existing.name,
      layerCount: normalizedLayers.length,
      primitiveCount,
      overallDimensions,
      updatedAt: now,
    });
  },
);

// 5. Tool: add_layer_to_project
server.registerTool(
  'add_layer_to_project',
  {
    title: 'Agregar Capa a Proyecto',
    description:
      'Agrega una nueva capa ModelLayer a un proyecto existente sin sobrescribir las capas actuales, y registra MCP_LAYER_ADDED. / Appends a new layer to an existing project.',
    inputSchema: {
      projectId: z.number().int().positive().describe('ID del proyecto destino'),
      layer: modelLayerSchema.describe('Nueva capa 3D a añadir al proyecto'),
    },
  },
  async ({ projectId, layer }) => {
    const existing = db
      .prepare('SELECT id, name, layers_json FROM projects WHERE id = ?')
      .get(projectId) as { id: number; name: string; layers_json: string } | undefined;

    if (!existing) {
      return jsonTextResult({ error: `Proyecto con ID ${projectId} no encontrado.` }, true);
    }

    const currentLayers = safeParseJSON<ModelLayer[]>(existing.layers_json, []);
    const existingIds = new Set(currentLayers.map((l) => l.id));
    const uniqueId = existingIds.has(layer.id) ? `${layer.id}-${Date.now()}` : layer.id;

    const newLayer: ModelLayer = {
      ...layer,
      id: uniqueId,
      order: currentLayers.length,
    };

    const updatedLayers = [...currentLayers, newLayer];
    const now = new Date().toISOString();

    db.prepare('UPDATE projects SET layers_json = ?, updated_at = ? WHERE id = ?').run(
      JSON.stringify(updatedLayers),
      now,
      projectId,
    );

    const { overallDimensions } = computeOverallDimensions(updatedLayers);

    logActivity(
      'MCP_LAYER_ADDED',
      'project',
      `Capa "${newLayer.name}" (${newLayer.primitives.length} primitivas) añadida al proyecto "${existing.name}" (#${projectId}) vía MCP.`,
    );

    return jsonTextResult({
      success: true,
      projectId,
      projectName: existing.name,
      addedLayerId: newLayer.id,
      addedLayerName: newLayer.name,
      totalLayers: updatedLayers.length,
      overallDimensions,
      updatedAt: now,
    });
  },
);

// 6. Tool: get_project_bom
server.registerTool(
  'get_project_bom',
  {
    title: 'Calcular Despiece (BOM) y Cotas',
    description:
      'Calcula y devuelve el despiece completo (Bill of Materials), cotas/dimensiones en metros y centímetros, volumen en m³, peso estimado en kg y resumen por material de un proyecto 3D. / Computes BOM and dimensions for a project.',
    inputSchema: {
      projectId: z.number().int().positive().describe('ID del proyecto para calcular despiece'),
    },
  },
  async ({ projectId }) => {
    const row = db
      .prepare('SELECT id, name, category, layers_json, updated_at FROM projects WHERE id = ?')
      .get(projectId) as
      | {
          id: number;
          name: string;
          category: string;
          layers_json: string;
          updated_at: string;
        }
      | undefined;

    if (!row) {
      return jsonTextResult({ error: `Proyecto con ID ${projectId} no encontrado.` }, true);
    }

    const layers = safeParseJSON<ModelLayer[]>(row.layers_json, []);
    const bom = calculateProjectBOM(layers);

    return jsonTextResult({
      projectId: row.id,
      projectName: row.name,
      category: row.category,
      updatedAt: row.updated_at,
      bom,
    });
  },
);

// 7. Tool: list_suggestions
server.registerTool(
  'list_suggestions',
  {
    title: 'Listar Biblioteca de Sugerencias',
    description:
      'Lista las sugerencias constructivas reutilizables de la Biblioteca con filtros opcionales por categoría y texto de búsqueda. / Lists construction suggestions from the Library.',
    inputSchema: {
      category: suggestionCategorySchema
        .optional()
        .describe('Filtrar por categoría de la biblioteca'),
      search: z
        .string()
        .optional()
        .describe('Texto opcional para filtrar por título, descripción o prompt'),
    },
  },
  async ({ category, search }) => {
    const rows = db
      .prepare(
        `SELECT id, title, category, description, prompt, dimensions_label,
                suggested_layers_json, preview_layers_json, created_by, created_at
         FROM suggestions
         ORDER BY id DESC`,
      )
      .all() as Array<{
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
    }>;

    const searchLower = search?.trim().toLowerCase();

    const suggestions = rows
      .filter((row) => {
        if (category && row.category !== category) return false;
        if (
          searchLower &&
          !row.title.toLowerCase().includes(searchLower) &&
          !row.description.toLowerCase().includes(searchLower) &&
          !row.prompt.toLowerCase().includes(searchLower)
        ) {
          return false;
        }
        return true;
      })
      .map((row) => {
        const suggestedLayers = safeParseJSON<string[]>(row.suggested_layers_json, []);
        const previewLayers = safeParseJSON<ModelLayer[]>(row.preview_layers_json, []);
        return {
          id: row.id,
          title: row.title,
          category: row.category,
          description: row.description,
          prompt: row.prompt,
          dimensionsLabel: row.dimensions_label,
          suggestedLayers,
          hasPreview3D: previewLayers.length > 0,
          previewLayerCount: previewLayers.length,
          createdAt: row.created_at,
        };
      });

    return jsonTextResult({
      total: suggestions.length,
      suggestions,
    });
  },
);

// 8. Tool: create_suggestion
server.registerTool(
  'create_suggestion',
  {
    title: 'Crear Sugerencia en Biblioteca',
    description:
      'Agrega una nueva sugerencia constructiva reutilizable a la Biblioteca de Construct3D Studio (con capas sugeridas y geometría 3D opcional). / Adds a new reusable construction suggestion to the Library.',
    inputSchema: {
      title: z.string().min(3).describe('Título de la pieza o plantilla constructiva'),
      category: suggestionCategorySchema.describe('Categoría de la biblioteca'),
      description: z.string().min(5).describe('Descripción técnica breve'),
      prompt: z
        .string()
        .min(10)
        .describe('Prompt detallado para que el agente IA genere esta pieza 3D'),
      dimensionsLabel: z
        .string()
        .min(2)
        .describe('Etiqueta de dimensiones principales (ej. "2.00 x 2.00 x 3.20 m")'),
      suggestedLayers: z
        .array(z.string().min(1))
        .min(1)
        .describe('Lista de nombres de capas sugeridas'),
      previewLayers: z
        .array(modelLayerSchema)
        .optional()
        .describe('Capas 3D opcionales para previsualización/carga instantánea'),
    },
  },
  async ({
    title,
    category,
    description,
    prompt,
    dimensionsLabel,
    suggestedLayers,
    previewLayers,
  }) => {
    const actor = getDefaultActor();
    const now = new Date().toISOString();
    const safePreview = previewLayers ?? [];

    const result = db
      .prepare(
        `INSERT INTO suggestions (
           title, category, description, prompt, dimensions_label,
           suggested_layers_json, preview_layers_json, created_by, created_at
         ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      )
      .run(
        title.trim(),
        category,
        description.trim(),
        prompt.trim(),
        dimensionsLabel.trim(),
        JSON.stringify(suggestedLayers),
        JSON.stringify(safePreview),
        actor.userId,
        now,
      );

    const suggestionId = Number(result.lastInsertRowid);

    logActivity(
      'MCP_SUGGESTION_CREATED',
      'suggestion',
      `Sugerencia "${title.trim()}" (#${suggestionId}) añadida a la categoría ${category} vía MCP.`,
    );

    return jsonTextResult({
      success: true,
      id: suggestionId,
      title: title.trim(),
      category,
      dimensionsLabel: dimensionsLabel.trim(),
      suggestedLayersCount: suggestedLayers.length,
      previewLayerCount: safePreview.length,
      createdAt: now,
    });
  },
);

// 9. Tool: get_dashboard_summary
server.registerTool(
  'get_dashboard_summary',
  {
    title: 'Resumen del Dashboard',
    description:
      'Devuelve el resumen general de Construct3D Studio: conteos de proyectos, capas, primitivas, usuarios, sugerencias, proveedor IA activo y los últimos 10 registros de actividad. / Returns overall dashboard metrics and recent activity.',
  },
  async () => {
    const projectRows = db
      .prepare('SELECT id, layers_json FROM projects')
      .all() as Array<{ id: number; layers_json: string }>;

    let totalLayers = 0;
    let totalPrimitives = 0;
    for (const row of projectRows) {
      const layers = safeParseJSON<ModelLayer[]>(row.layers_json, []);
      totalLayers += layers.length;
      for (const layer of layers) {
        totalPrimitives += Array.isArray(layer.primitives) ? layer.primitives.length : 0;
      }
    }

    const userStats = db
      .prepare(
        `SELECT COUNT(*) AS total, SUM(CASE WHEN active = 1 THEN 1 ELSE 0 END) AS active_count
         FROM users`,
      )
      .get() as { total: number; active_count: number | null };

    const suggestionStats = db
      .prepare('SELECT COUNT(*) AS total FROM suggestions')
      .get() as { total: number };

    const exportStats = db
      .prepare(
        `SELECT COUNT(*) AS total FROM activity_logs
         WHERE action LIKE '%EXPORT%'`,
      )
      .get() as { total: number };

    const activeProviderRow = db
      .prepare(
        `SELECT provider, model, api_key_encrypted
         FROM ai_settings
         WHERE is_active = 1
         LIMIT 1`,
      )
      .get() as
      | { provider: string; model: string; api_key_encrypted: string }
      | undefined;

    const activeProvider = activeProviderRow
      ? {
          provider: activeProviderRow.provider,
          model: activeProviderRow.model,
          configured: Boolean(
            activeProviderRow.api_key_encrypted && activeProviderRow.api_key_encrypted.trim(),
          ),
        }
      : {
          provider: 'demo',
          model: 'parametric-fallback',
          configured: false,
        };

    const recentActivities = db
      .prepare(
        `SELECT id, user_id, user_name, action, entity_type, details, created_at
         FROM activity_logs
         ORDER BY id DESC
         LIMIT 10`,
      )
      .all() as Array<{
      id: number;
      user_id: number | null;
      user_name: string;
      action: string;
      entity_type: string;
      details: string;
      created_at: string;
    }>;

    return jsonTextResult({
      totalProjects: projectRows.length,
      totalLayers,
      totalPrimitives,
      totalUsers: userStats.total,
      activeUsers: Number(userStats.active_count ?? 0),
      totalSuggestions: suggestionStats.total,
      totalExports: exportStats.total,
      activeProvider,
      recentActivities: recentActivities.map((a) => ({
        id: a.id,
        userId: a.user_id,
        userName: a.user_name,
        action: a.action,
        entityType: a.entity_type,
        details: a.details,
        createdAt: a.created_at,
      })),
    });
  },
);

// --- Recursos MCP ---

// Resource 1: construct3d://project-info
server.registerResource(
  'project-info',
  'construct3d://project-info',
  {
    title: 'Documentación de Construct3D Studio',
    description:
      'Documento PROJECT_INFO.md con la arquitectura completa, módulos, stack técnico y convenciones de Construct3D Studio.',
    mimeType: 'text/markdown',
  },
  async (uri) => {
    const infoPath = path.join(WORKSPACE_ROOT, 'PROJECT_INFO.md');
    let text: string;
    if (fs.existsSync(infoPath)) {
      text = fs.readFileSync(infoPath, 'utf-8');
    } else {
      text = '# Construct3D Studio\n\nArchivo PROJECT_INFO.md no encontrado en la raíz del workspace.';
    }

    return {
      contents: [
        {
          uri: uri.href,
          mimeType: 'text/markdown',
          text,
        },
      ],
    };
  },
);

// Resource 2: construct3d://schema/geometry
server.registerResource(
  'geometry-schema',
  'construct3d://schema/geometry',
  {
    title: 'Esquema JSON de Geometría 3D y Materiales',
    description:
      'Especificación exacta de ModelLayer, GeometryPrimitive, sistema de coordenadas (Y-up, y=0 suelo, metros) y catálogo de materiales constructivos.',
    mimeType: 'application/json',
  },
  async (uri) => {
    const materialsCatalog = (Object.keys(MATERIAL_DENSITIES) as ConstructionMaterial[]).map(
      (mat) => ({
        id: mat,
        label: MATERIAL_LABELS[mat],
        densityKgM3: MATERIAL_DENSITIES[mat],
      }),
    );

    const schemaDoc = {
      name: 'Construct3D Studio Geometry Schema',
      version: '1.0.0',
      coordinateSystem: {
        handedness: 'right-handed (Three.js)',
        upAxis: 'Y',
        groundPlane: 'y = 0',
        units: 'meters (m)',
        rotationUnits: 'radians [rx, ry, rz] Euler XYZ',
        positioningRule:
          'El centro geométrico de cada primitiva se ubica en position=[x,y,z]. Por ejemplo, una caja de altura h apoyada en el suelo tiene position.y = h / 2.',
      },
      primitiveTypes: {
        box: {
          dimensions: '[width, height, depth]',
          example: [2.0, 0.4, 2.0],
        },
        cylinder: {
          dimensions: '[radiusTop, radiusBottom, height]',
          example: [0.25, 0.25, 3.0],
        },
        cone: {
          dimensions: '[radius, height]',
          example: [0.4, 1.2],
        },
        sphere: {
          dimensions: '[radius]',
          example: [0.3],
        },
        torus: {
          dimensions: '[majorRadius, tubeRadius]',
          example: [0.5, 0.08],
        },
      },
      materials: materialsCatalog,
      jsonSchema: {
        ModelLayer: {
          type: 'object',
          required: ['id', 'name', 'color', 'visible', 'locked', 'order', 'primitives'],
          properties: {
            id: { type: 'string' },
            name: { type: 'string' },
            description: { type: 'string' },
            color: { type: 'string', description: 'Hex color e.g. #f59e0b' },
            visible: { type: 'boolean' },
            locked: { type: 'boolean' },
            order: { type: 'integer', minimum: 0 },
            primitives: {
              type: 'array',
              items: { $ref: '#/GeometryPrimitive' },
            },
          },
        },
        GeometryPrimitive: {
          type: 'object',
          required: ['id', 'name', 'type', 'dimensions', 'position', 'rotation', 'material'],
          properties: {
            id: { type: 'string' },
            name: { type: 'string' },
            type: { type: 'string', enum: ['box', 'cylinder', 'cone', 'sphere', 'torus'] },
            dimensions: { type: 'array', items: { type: 'number' }, minItems: 1, maxItems: 3 },
            position: { type: 'array', items: { type: 'number' }, minItems: 3, maxItems: 3 },
            rotation: { type: 'array', items: { type: 'number' }, minItems: 3, maxItems: 3 },
            material: {
              type: 'string',
              enum: Object.keys(MATERIAL_DENSITIES),
            },
            color: { type: 'string' },
            opacity: { type: 'number', minimum: 0, maximum: 1 },
            wireframe: { type: 'boolean' },
          },
        },
      },
    };

    return {
      contents: [
        {
          uri: uri.href,
          mimeType: 'application/json',
          text: JSON.stringify(schemaDoc, null, 2),
        },
      ],
    };
  },
);

// --- Arranque por transporte stdio ---

async function main(): Promise<void> {
  const transport = new StdioServerTransport();
  await server.connect(transport);
  console.error(`[construct3d-mcp] Servidor MCP iniciado por stdio. DB: ${DB_PATH}`);
}

main().catch((err) => {
  console.error('[construct3d-mcp] Error fatal al iniciar el servidor MCP:', err);
  process.exit(1);
});
