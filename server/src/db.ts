import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { DatabaseSync } from 'node:sqlite';
import bcrypt from 'bcryptjs';
import type {
  ChatMessage,
  ModelLayer,
  SuggestionCategory,
} from '../../shared/types.js';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const dataDir = path.resolve(__dirname, '../data');

fs.mkdirSync(dataDir, { recursive: true });

const dbPath = path.join(dataDir, 'construct3d.db');
export const db = new DatabaseSync(dbPath);

db.exec(`
  PRAGMA journal_mode = WAL;
  PRAGMA foreign_keys = ON;

  CREATE TABLE IF NOT EXISTS users (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    name TEXT NOT NULL,
    email TEXT NOT NULL UNIQUE,
    password_hash TEXT NOT NULL,
    role TEXT NOT NULL DEFAULT 'ARCHITECT',
    active INTEGER NOT NULL DEFAULT 1,
    created_at TEXT NOT NULL,
    last_login_at TEXT
  );

  CREATE TABLE IF NOT EXISTS ai_settings (
    provider TEXT PRIMARY KEY,
    model TEXT NOT NULL,
    api_key_encrypted TEXT NOT NULL DEFAULT '',
    is_active INTEGER NOT NULL DEFAULT 0,
    updated_at TEXT NOT NULL
  );

  CREATE TABLE IF NOT EXISTS projects (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    name TEXT NOT NULL,
    description TEXT NOT NULL DEFAULT '',
    category TEXT NOT NULL DEFAULT 'Estructuras',
    layers_json TEXT NOT NULL DEFAULT '[]',
    messages_json TEXT NOT NULL DEFAULT '[]',
    created_by INTEGER NOT NULL,
    created_at TEXT NOT NULL,
    updated_at TEXT NOT NULL
  );

  CREATE TABLE IF NOT EXISTS suggestions (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    title TEXT NOT NULL,
    category TEXT NOT NULL,
    description TEXT NOT NULL,
    prompt TEXT NOT NULL,
    dimensions_label TEXT NOT NULL,
    suggested_layers_json TEXT NOT NULL DEFAULT '[]',
    preview_layers_json TEXT NOT NULL DEFAULT '[]',
    created_by INTEGER,
    created_at TEXT NOT NULL
  );

  CREATE TABLE IF NOT EXISTS activity_logs (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    user_id INTEGER,
    user_name TEXT NOT NULL,
    action TEXT NOT NULL,
    entity_type TEXT NOT NULL,
    details TEXT NOT NULL,
    created_at TEXT NOT NULL
  );
`);

function buildSampleProjectLayers(): ModelLayer[] {
  return [
    {
      id: 'layer-solado',
      name: '1. Solado de Limpieza',
      description: 'Capa base de concreto pobre f\'c=100 kg/cm² de 10 cm de espesor',
      color: '#94a3b8',
      visible: true,
      locked: false,
      order: 0,
      primitives: [
        {
          id: 'prim-solado-base',
          name: 'Solado de nivelación',
          type: 'box',
          dimensions: [2.2, 0.1, 2.2],
          position: [0, 0.05, 0],
          rotation: [0, 0, 0],
          material: 'concrete',
          color: '#78716c',
        },
      ],
    },
    {
      id: 'layer-zapata',
      name: '2. Zapata de Concreto',
      description: 'Zapata aislada de concreto armado f\'c=280 kg/cm² de 2.00 x 2.00 x 0.45 m',
      color: '#64748b',
      visible: true,
      locked: false,
      order: 1,
      primitives: [
        {
          id: 'prim-zapata-bloque',
          name: 'Dado inferior de zapata',
          type: 'box',
          dimensions: [2.0, 0.4, 2.0],
          position: [0, 0.3, 0],
          rotation: [0, 0, 0],
          material: 'concrete',
        },
        {
          id: 'prim-zapata-chaflan',
          name: 'Sobre-espesor central',
          type: 'box',
          dimensions: [1.1, 0.1, 1.1],
          position: [0, 0.55, 0],
          rotation: [0, 0, 0],
          material: 'concrete',
          color: '#94a3b8',
        },
      ],
    },
    {
      id: 'layer-pedestal',
      name: '3. Pedestal y Armadura',
      description: 'Pedestal estructural de 0.55 x 0.55 m con acero longitudinal y estribos',
      color: '#f59e0b',
      visible: true,
      locked: false,
      order: 2,
      primitives: [
        {
          id: 'prim-pedestal-concreto',
          name: 'Cuerpo de pedestal',
          type: 'box',
          dimensions: [0.55, 0.9, 0.55],
          position: [0, 1.05, 0],
          rotation: [0, 0, 0],
          material: 'concrete',
          opacity: 0.88,
        },
        {
          id: 'prim-rebar-1',
          name: 'Varilla longitudinal NE',
          type: 'cylinder',
          dimensions: [0.016, 0.016, 1.25],
          position: [0.2, 0.92, 0.2],
          rotation: [0, 0, 0],
          material: 'rebar',
        },
        {
          id: 'prim-rebar-2',
          name: 'Varilla longitudinal NO',
          type: 'cylinder',
          dimensions: [0.016, 0.016, 1.25],
          position: [-0.2, 0.92, 0.2],
          rotation: [0, 0, 0],
          material: 'rebar',
        },
        {
          id: 'prim-rebar-3',
          name: 'Varilla longitudinal SE',
          type: 'cylinder',
          dimensions: [0.016, 0.016, 1.25],
          position: [0.2, 0.92, -0.2],
          rotation: [0, 0, 0],
          material: 'rebar',
        },
        {
          id: 'prim-rebar-4',
          name: 'Varilla longitudinal SO',
          type: 'cylinder',
          dimensions: [0.016, 0.016, 1.25],
          position: [-0.2, 0.92, -0.2],
          rotation: [0, 0, 0],
          material: 'rebar',
        },
      ],
    },
    {
      id: 'layer-placa-base',
      name: '4. Placa Base y Pernos',
      description: 'Placa base de acero A36 con 4 pernos de anclaje, rigidizadores y arranque de columna',
      color: '#38bdf8',
      visible: true,
      locked: false,
      order: 3,
      primitives: [
        {
          id: 'prim-placa-acero',
          name: 'Placa base A36',
          type: 'box',
          dimensions: [0.48, 0.04, 0.48],
          position: [0, 1.52, 0],
          rotation: [0, 0, 0],
          material: 'steel',
        },
        {
          id: 'prim-perno-1',
          name: 'Perno de anclaje 1',
          type: 'cylinder',
          dimensions: [0.018, 0.018, 0.14],
          position: [0.17, 1.56, 0.17],
          rotation: [0, 0, 0],
          material: 'aluminum',
        },
        {
          id: 'prim-perno-2',
          name: 'Perno de anclaje 2',
          type: 'cylinder',
          dimensions: [0.018, 0.018, 0.14],
          position: [-0.17, 1.56, 0.17],
          rotation: [0, 0, 0],
          material: 'aluminum',
        },
        {
          id: 'prim-perno-3',
          name: 'Perno de anclaje 3',
          type: 'cylinder',
          dimensions: [0.018, 0.018, 0.14],
          position: [0.17, 1.56, -0.17],
          rotation: [0, 0, 0],
          material: 'aluminum',
        },
        {
          id: 'prim-perno-4',
          name: 'Perno de anclaje 4',
          type: 'cylinder',
          dimensions: [0.018, 0.018, 0.14],
          position: [-0.17, 1.56, -0.17],
          rotation: [0, 0, 0],
          material: 'aluminum',
        },
        {
          id: 'prim-col-alma',
          name: 'Alma perfil H',
          type: 'box',
          dimensions: [0.02, 0.6, 0.24],
          position: [0, 1.84, 0],
          rotation: [0, 0, 0],
          material: 'steel',
        },
        {
          id: 'prim-col-ala-1',
          name: 'Ala frontal perfil H',
          type: 'box',
          dimensions: [0.24, 0.6, 0.025],
          position: [0, 1.84, 0.12],
          rotation: [0, 0, 0],
          material: 'steel',
        },
        {
          id: 'prim-col-ala-2',
          name: 'Ala posterior perfil H',
          type: 'box',
          dimensions: [0.24, 0.6, 0.025],
          position: [0, 1.84, -0.12],
          rotation: [0, 0, 0],
          material: 'steel',
        },
      ],
    },
  ];
}

interface SeedSuggestion {
  title: string;
  category: SuggestionCategory;
  description: string;
  prompt: string;
  dimensionsLabel: string;
  suggestedLayers: string[];
  previewLayers: ModelLayer[];
}

function buildSeedSuggestions(): SeedSuggestion[] {
  return [
    {
      title: 'Zapata Aislada con Pedestal y Placa Base',
      category: 'Cimentaciones',
      description:
        'Cimentación superficial completa con solado de limpieza, zapata reforzada, pedestal y anclaje metálico para columna H.',
      prompt:
        'Diseña una zapata aislada cuadrada de 2.0x2.0 m con solado de 10 cm, pedestal de 0.55x0.55 m, armadura de acero visible y placa base metálica con 4 pernos de anclaje.',
      dimensionsLabel: '2.20 × 2.20 × 2.15 m',
      suggestedLayers: [
        'Solado de Limpieza',
        'Zapata de Concreto',
        'Pedestal y Armadura',
        'Placa Base y Pernos',
      ],
      previewLayers: buildSampleProjectLayers(),
    },
    {
      title: 'Pórtico Estructural de Concreto con Vigas y Columnas',
      category: 'Estructuras',
      description:
        'Marco estructural aporticado de un vano con dos columnas cuadradas, viga principal peraltada y losa superior.',
      prompt:
        'Modela un pórtico estructural de concreto armado de 4.5 m de luz y 3.2 m de altura con columnas de 0.40x0.40 m, viga de 0.35x0.55 m y losa maciza superior.',
      dimensionsLabel: '4.90 × 1.60 × 3.40 m',
      suggestedLayers: [
        'Dados de Apoyo',
        'Columnas Principales',
        'Viga Peraltada',
        'Losa Superior',
      ],
      previewLayers: [
        {
          id: 's2-l1',
          name: 'Columnas Principales',
          color: '#94a3b8',
          visible: true,
          locked: false,
          order: 0,
          primitives: [
            {
              id: 's2-col-1',
              name: 'Columna Izquierda',
              type: 'box',
              dimensions: [0.4, 3.0, 0.4],
              position: [-2.0, 1.5, 0],
              rotation: [0, 0, 0],
              material: 'concrete',
            },
            {
              id: 's2-col-2',
              name: 'Columna Derecha',
              type: 'box',
              dimensions: [0.4, 3.0, 0.4],
              position: [2.0, 1.5, 0],
              rotation: [0, 0, 0],
              material: 'concrete',
            },
          ],
        },
        {
          id: 's2-l2',
          name: 'Viga Peraltada y Losa',
          color: '#f59e0b',
          visible: true,
          locked: false,
          order: 1,
          primitives: [
            {
              id: 's2-viga',
              name: 'Viga Principal',
              type: 'box',
              dimensions: [4.6, 0.5, 0.35],
              position: [0, 3.0, 0],
              rotation: [0, 0, 0],
              material: 'concrete',
              color: '#cbd5e1',
            },
            {
              id: 's2-losa',
              name: 'Losa Maciza',
              type: 'box',
              dimensions: [4.8, 0.18, 1.6],
              position: [0, 3.34, 0],
              rotation: [0, 0, 0],
              material: 'concrete',
            },
          ],
        },
      ],
    },
    {
      title: 'Viga Prefabricada Tipo I Postensada',
      category: 'Prefabricados',
      description:
        'Viga prefabricada AASHTO de sección I con patines ensanchados, bloques de apoyo elastoméricos y ductos de postensado.',
      prompt:
        'Crea una viga prefabricada tipo I de concreto postensado de 5.0 m de longitud con apoyos de neopreno y cables de acero en el patín inferior.',
      dimensionsLabel: '5.00 × 0.60 × 1.15 m',
      suggestedLayers: [
        'Apoyos de Neopreno',
        'Cuerpo de Viga Tipo I',
        'Cables de Postensado',
      ],
      previewLayers: [
        {
          id: 's3-l1',
          name: 'Apoyos Elastoméricos',
          color: '#334155',
          visible: true,
          locked: false,
          order: 0,
          primitives: [
            {
              id: 's3-ap1',
              name: 'Apoyo Izquierdo',
              type: 'box',
              dimensions: [0.45, 0.12, 0.55],
              position: [-2.15, 0.06, 0],
              rotation: [0, 0, 0],
              material: 'asphalt',
            },
            {
              id: 's3-ap2',
              name: 'Apoyo Derecho',
              type: 'box',
              dimensions: [0.45, 0.12, 0.55],
              position: [2.15, 0.06, 0],
              rotation: [0, 0, 0],
              material: 'asphalt',
            },
          ],
        },
        {
          id: 's3-l2',
          name: 'Viga Prefabricada I',
          color: '#cbd5e1',
          visible: true,
          locked: false,
          order: 1,
          primitives: [
            {
              id: 's3-patin-inf',
              name: 'Patín Inferior',
              type: 'box',
              dimensions: [5.0, 0.22, 0.58],
              position: [0, 0.23, 0],
              rotation: [0, 0, 0],
              material: 'concrete',
            },
            {
              id: 's3-alma',
              name: 'Alma Central',
              type: 'box',
              dimensions: [5.0, 0.58, 0.2],
              position: [0, 0.63, 0],
              rotation: [0, 0, 0],
              material: 'concrete',
            },
            {
              id: 's3-patin-sup',
              name: 'Patín Superior',
              type: 'box',
              dimensions: [5.0, 0.18, 0.5],
              position: [0, 1.01, 0],
              rotation: [0, 0, 0],
              material: 'concrete',
            },
          ],
        },
        {
          id: 's3-l3',
          name: 'Tendones de Postensado',
          color: '#f59e0b',
          visible: true,
          locked: false,
          order: 2,
          primitives: [
            {
              id: 's3-t1',
              name: 'Ducto 1',
              type: 'cylinder',
              dimensions: [0.025, 0.025, 5.1],
              position: [0, 0.22, 0.14],
              rotation: [0, 0, Math.PI / 2],
              material: 'rebar',
            },
            {
              id: 's3-t2',
              name: 'Ducto 2',
              type: 'cylinder',
              dimensions: [0.025, 0.025, 5.1],
              position: [0, 0.22, -0.14],
              rotation: [0, 0, Math.PI / 2],
              material: 'rebar',
            },
          ],
        },
      ],
    },
    {
      title: 'Unión Metálica Viga-Columna Apernada',
      category: 'Uniones Metálicas',
      description:
        'Conexión resistente a momento entre columna perfil W y viga I mediante placa de extremo, rigidizadores y pernos de alta resistencia.',
      prompt:
        'Diseña una unión metálica viga-columna en acero estructural con columna vertical perfil H, viga en voladizo, placa de extremo apernada con 6 pernos y cartela inferior.',
      dimensionsLabel: '1.80 × 0.50 × 2.20 m',
      suggestedLayers: [
        'Columna Perfil H',
        'Viga Metálica',
        'Placa de Extremo y Pernos',
      ],
      previewLayers: [
        {
          id: 's4-l1',
          name: 'Columna Perfil H',
          color: '#38bdf8',
          visible: true,
          locked: false,
          order: 0,
          primitives: [
            {
              id: 's4-c-alma',
              name: 'Alma Columna',
              type: 'box',
              dimensions: [0.3, 2.2, 0.025],
              position: [-0.5, 1.1, 0],
              rotation: [0, 0, 0],
              material: 'steel',
            },
            {
              id: 's4-c-ala1',
              name: 'Ala Izquierda',
              type: 'box',
              dimensions: [0.03, 2.2, 0.32],
              position: [-0.66, 1.1, 0],
              rotation: [0, 0, 0],
              material: 'steel',
            },
            {
              id: 's4-c-ala2',
              name: 'Ala Derecha',
              type: 'box',
              dimensions: [0.03, 2.2, 0.32],
              position: [-0.34, 1.1, 0],
              rotation: [0, 0, 0],
              material: 'steel',
            },
          ],
        },
        {
          id: 's4-l2',
          name: 'Viga y Placa de Conexión',
          color: '#f59e0b',
          visible: true,
          locked: false,
          order: 1,
          primitives: [
            {
              id: 's4-placa',
              name: 'Placa de Extremo',
              type: 'box',
              dimensions: [0.03, 0.62, 0.3],
              position: [-0.31, 1.25, 0],
              rotation: [0, 0, 0],
              material: 'steel',
              color: '#0284c7',
            },
            {
              id: 's4-v-alma',
              name: 'Alma Viga',
              type: 'box',
              dimensions: [1.35, 0.42, 0.02],
              position: [0.38, 1.25, 0],
              rotation: [0, 0, 0],
              material: 'steel',
            },
            {
              id: 's4-v-sup',
              name: 'Ala Superior Viga',
              type: 'box',
              dimensions: [1.35, 0.028, 0.24],
              position: [0.38, 1.47, 0],
              rotation: [0, 0, 0],
              material: 'steel',
            },
            {
              id: 's4-v-inf',
              name: 'Ala Inferior Viga',
              type: 'box',
              dimensions: [1.35, 0.028, 0.24],
              position: [0.38, 1.03, 0],
              rotation: [0, 0, 0],
              material: 'steel',
            },
            {
              id: 's4-p1',
              name: 'Perno Superior 1',
              type: 'cylinder',
              dimensions: [0.018, 0.018, 0.09],
              position: [-0.32, 1.5, 0.09],
              rotation: [0, 0, Math.PI / 2],
              material: 'aluminum',
            },
            {
              id: 's4-p2',
              name: 'Perno Superior 2',
              type: 'cylinder',
              dimensions: [0.018, 0.018, 0.09],
              position: [-0.32, 1.5, -0.09],
              rotation: [0, 0, Math.PI / 2],
              material: 'aluminum',
            },
            {
              id: 's4-p3',
              name: 'Perno Inferior 1',
              type: 'cylinder',
              dimensions: [0.018, 0.018, 0.09],
              position: [-0.32, 1.0, 0.09],
              rotation: [0, 0, Math.PI / 2],
              material: 'aluminum',
            },
            {
              id: 's4-p4',
              name: 'Perno Inferior 2',
              type: 'cylinder',
              dimensions: [0.018, 0.018, 0.09],
              position: [-0.32, 1.0, -0.09],
              rotation: [0, 0, Math.PI / 2],
              material: 'aluminum',
            },
          ],
        },
      ],
    },
    {
      title: 'Muro de Mampostería Confinada con Ventana',
      category: 'Muros y Fachadas',
      description:
        'Muro portante de ladrillo cerámico confinado entre columnas de amarre, sobrecimiento y viga solera con vano de ventana.',
      prompt:
        'Genera un muro de mampostería confinada de 4.0 m de largo y 2.8 m de alto con sobrecimiento, dos columnetas laterales, viga corona, ladrillo visto y ventana de aluminio con vidrio.',
      dimensionsLabel: '4.00 × 0.30 × 2.85 m',
      suggestedLayers: [
        'Sobrecimiento y Confinamiento',
        'Mampostería de Ladrillo',
        'Ventanería Aluminio y Vidrio',
      ],
      previewLayers: [
        {
          id: 's5-l1',
          name: 'Estructura de Confinamiento',
          color: '#94a3b8',
          visible: true,
          locked: false,
          order: 0,
          primitives: [
            {
              id: 's5-sobre',
              name: 'Sobrecimiento',
              type: 'box',
              dimensions: [4.0, 0.3, 0.3],
              position: [0, 0.15, 0],
              rotation: [0, 0, 0],
              material: 'concrete',
            },
            {
              id: 's5-col1',
              name: 'Columna Confinamiento Izq',
              type: 'box',
              dimensions: [0.25, 2.3, 0.25],
              position: [-1.875, 1.45, 0],
              rotation: [0, 0, 0],
              material: 'concrete',
            },
            {
              id: 's5-col2',
              name: 'Columna Confinamiento Der',
              type: 'box',
              dimensions: [0.25, 2.3, 0.25],
              position: [1.875, 1.45, 0],
              rotation: [0, 0, 0],
              material: 'concrete',
            },
            {
              id: 's5-viga',
              name: 'Viga Solera',
              type: 'box',
              dimensions: [4.0, 0.25, 0.25],
              position: [0, 2.725, 0],
              rotation: [0, 0, 0],
              material: 'concrete',
            },
          ],
        },
        {
          id: 's5-l2',
          name: 'Mampostería de Ladrillo',
          color: '#c2410c',
          visible: true,
          locked: false,
          order: 1,
          primitives: [
            {
              id: 's5-m-inf',
              name: 'Alféizar de Ladrillo',
              type: 'box',
              dimensions: [3.5, 0.85, 0.18],
              position: [0, 0.725, 0],
              rotation: [0, 0, 0],
              material: 'brick',
            },
            {
              id: 's5-m-izq',
              name: 'Paño Izquierdo',
              type: 'box',
              dimensions: [1.0, 1.45, 0.18],
              position: [-1.25, 1.875, 0],
              rotation: [0, 0, 0],
              material: 'brick',
            },
            {
              id: 's5-m-der',
              name: 'Paño Derecho',
              type: 'box',
              dimensions: [1.0, 1.45, 0.18],
              position: [1.25, 1.875, 0],
              rotation: [0, 0, 0],
              material: 'brick',
            },
            {
              id: 's5-m-sup',
              name: 'Dintel de Ladrillo',
              type: 'box',
              dimensions: [1.5, 0.3, 0.18],
              position: [0, 2.45, 0],
              rotation: [0, 0, 0],
              material: 'brick',
            },
          ],
        },
        {
          id: 's5-l3',
          name: 'Ventana Aluminio y Vidrio',
          color: '#38bdf8',
          visible: true,
          locked: false,
          order: 2,
          primitives: [
            {
              id: 's5-vidrio',
              name: 'Paño de Vidrio',
              type: 'box',
              dimensions: [1.44, 1.08, 0.03],
              position: [0, 1.72, 0],
              rotation: [0, 0, 0],
              material: 'glass',
              opacity: 0.45,
            },
            {
              id: 's5-marco',
              name: 'Parteluz Central',
              type: 'box',
              dimensions: [0.05, 1.12, 0.08],
              position: [0, 1.72, 0],
              rotation: [0, 0, 0],
              material: 'aluminum',
            },
          ],
        },
      ],
    },
    {
      title: 'Escalera Monolítica de Concreto con Baranda',
      category: 'Estructuras',
      description:
        'Tramo de escalera de concreto armado de 8 peldaños con descanso superior y baranda tubular de acero inoxidable.',
      prompt:
        'Construye una escalera monolítica de concreto armado de 1.20 m de ancho, 8 peldaños de 18 cm de contrahuella, descanso superior y baranda metálica lateral.',
      dimensionsLabel: '3.20 × 1.20 × 2.25 m',
      suggestedLayers: [
        'Peldaños y Descanso',
        'Baranda Metálica',
      ],
      previewLayers: [
        {
          id: 's6-l1',
          name: 'Peldaños y Descanso',
          color: '#94a3b8',
          visible: true,
          locked: false,
          order: 0,
          primitives: [
            ...Array.from({ length: 7 }, (_, i) => ({
              id: `s6-step-${i + 1}`,
              name: `Peldaño ${i + 1}`,
              type: 'box' as const,
              dimensions: [0.3, 0.18 * (i + 1), 1.2],
              position: [-1.2 + i * 0.3, (0.18 * (i + 1)) / 2, 0] as [number, number, number],
              rotation: [0, 0, 0] as [number, number, number],
              material: 'concrete' as const,
            })),
            {
              id: 's6-descanso',
              name: 'Descanso Superior',
              type: 'box' as const,
              dimensions: [1.1, 0.22, 1.2],
              position: [1.3, 1.33, 0] as [number, number, number],
              rotation: [0, 0, 0] as [number, number, number],
              material: 'concrete' as const,
            },
          ],
        },
        {
          id: 's6-l2',
          name: 'Baranda de Seguridad',
          color: '#38bdf8',
          visible: true,
          locked: false,
          order: 1,
          primitives: [
            {
              id: 's6-post1',
              name: 'Poste Inicial',
              type: 'cylinder',
              dimensions: [0.025, 0.025, 0.95],
              position: [-1.2, 0.65, 0.54],
              rotation: [0, 0, 0],
              material: 'aluminum',
            },
            {
              id: 's6-post2',
              name: 'Poste Intermedio',
              type: 'cylinder',
              dimensions: [0.025, 0.025, 0.95],
              position: [0.0, 1.37, 0.54],
              rotation: [0, 0, 0],
              material: 'aluminum',
            },
            {
              id: 's6-post3',
              name: 'Poste Final',
              type: 'cylinder',
              dimensions: [0.025, 0.025, 0.95],
              position: [1.75, 1.9, 0.54],
              rotation: [0, 0, 0],
              material: 'aluminum',
            },
            {
              id: 's6-pasamanos',
              name: 'Pasamanos Inclinado',
              type: 'cylinder',
              dimensions: [0.028, 0.028, 2.35],
              position: [-0.25, 1.65, 0.54],
              rotation: [0, 0, -1.03],
              material: 'steel',
            },
          ],
        },
      ],
    },
    {
      title: 'Tanque Elevado Industrial con Torre y Tuberías',
      category: 'Instalaciones',
      description:
        'Sistema hidráulico con base de concreto, torre metálica de 4 patas, tanque cilíndrico de almacenamiento y bajante de impulsión.',
      prompt:
        'Modela un tanque elevado cilíndrico de agua sobre torre metálica de 4 columnas, base de concreto y tubería vertical de suministro con válvula.',
      dimensionsLabel: '2.20 × 2.20 × 4.20 m',
      suggestedLayers: [
        'Base de Concreto',
        'Torre Metálica',
        'Tanque y Tuberías',
      ],
      previewLayers: [
        {
          id: 's7-l1',
          name: 'Base de Concreto',
          color: '#78716c',
          visible: true,
          locked: false,
          order: 0,
          primitives: [
            {
              id: 's7-base',
              name: 'Losa de Fundación',
              type: 'box',
              dimensions: [2.2, 0.25, 2.2],
              position: [0, 0.125, 0],
              rotation: [0, 0, 0],
              material: 'concrete',
            },
          ],
        },
        {
          id: 's7-l2',
          name: 'Torre Metálica',
          color: '#f59e0b',
          visible: true,
          locked: false,
          order: 1,
          primitives: [
            {
              id: 's7-p1',
              name: 'Pata NE',
              type: 'cylinder',
              dimensions: [0.07, 0.07, 2.1],
              position: [0.7, 1.3, 0.7],
              rotation: [0, 0, 0],
              material: 'steel',
            },
            {
              id: 's7-p2',
              name: 'Pata NO',
              type: 'cylinder',
              dimensions: [0.07, 0.07, 2.1],
              position: [-0.7, 1.3, 0.7],
              rotation: [0, 0, 0],
              material: 'steel',
            },
            {
              id: 's7-p3',
              name: 'Pata SE',
              type: 'cylinder',
              dimensions: [0.07, 0.07, 2.1],
              position: [0.7, 1.3, -0.7],
              rotation: [0, 0, 0],
              material: 'steel',
            },
            {
              id: 's7-p4',
              name: 'Pata SO',
              type: 'cylinder',
              dimensions: [0.07, 0.07, 2.1],
              position: [-0.7, 1.3, -0.7],
              rotation: [0, 0, 0],
              material: 'steel',
            },
            {
              id: 's7-plat',
              name: 'Plataforma Soporte',
              type: 'box',
              dimensions: [1.8, 0.12, 1.8],
              position: [0, 2.41, 0],
              rotation: [0, 0, 0],
              material: 'steel',
            },
          ],
        },
        {
          id: 's7-l3',
          name: 'Tanque y Tuberías',
          color: '#38bdf8',
          visible: true,
          locked: false,
          order: 2,
          primitives: [
            {
              id: 's7-tanque',
              name: 'Tanque Cilíndrico',
              type: 'cylinder',
              dimensions: [0.85, 0.85, 1.45],
              position: [0, 3.2, 0],
              rotation: [0, 0, 0],
              material: 'aluminum',
              color: '#0284c7',
            },
            {
              id: 's7-tapa',
              name: 'Tapa Cónica',
              type: 'cone',
              dimensions: [0.88, 0.35],
              position: [0, 4.1, 0],
              rotation: [0, 0, 0],
              material: 'aluminum',
            },
            {
              id: 's7-tubo',
              name: 'Tubería Bajante',
              type: 'cylinder',
              dimensions: [0.06, 0.06, 2.3],
              position: [0, 1.35, 0],
              rotation: [0, 0, 0],
              material: 'steel',
              color: '#f59e0b',
            },
          ],
        },
      ],
    },
    {
      title: 'Módulo de Fachada Cortina Aluminio-Vidrio',
      category: 'Muros y Fachadas',
      description:
        'Módulo arquitectónico de muro cortina con montantes verticales, travesaños de aluminio anodizado, paneles de vidrio templado y parasol superior.',
      prompt:
        'Diseña un módulo de fachada cortina de 3.6 m de ancho y 3.2 m de alto con perfilería de aluminio, 6 paneles de vidrio templado azulado y brise-soleil superior.',
      dimensionsLabel: '3.60 × 0.45 × 3.20 m',
      suggestedLayers: [
        'Montantes y Travesaños',
        'Paneles de Vidrio Templado',
        'Parasol Metálico',
      ],
      previewLayers: [
        {
          id: 's8-l1',
          name: 'Perfilería de Aluminio',
          color: '#cbd5e1',
          visible: true,
          locked: false,
          order: 0,
          primitives: [
            {
              id: 's8-m1',
              name: 'Montante Izq',
              type: 'box',
              dimensions: [0.08, 3.2, 0.16],
              position: [-1.8, 1.6, 0],
              rotation: [0, 0, 0],
              material: 'aluminum',
            },
            {
              id: 's8-m2',
              name: 'Montante Central 1',
              type: 'box',
              dimensions: [0.08, 3.2, 0.16],
              position: [-0.6, 1.6, 0],
              rotation: [0, 0, 0],
              material: 'aluminum',
            },
            {
              id: 's8-m3',
              name: 'Montante Central 2',
              type: 'box',
              dimensions: [0.08, 3.2, 0.16],
              position: [0.6, 1.6, 0],
              rotation: [0, 0, 0],
              material: 'aluminum',
            },
            {
              id: 's8-m4',
              name: 'Montante Der',
              type: 'box',
              dimensions: [0.08, 3.2, 0.16],
              position: [1.8, 1.6, 0],
              rotation: [0, 0, 0],
              material: 'aluminum',
            },
            {
              id: 's8-t1',
              name: 'Travesaño Base',
              type: 'box',
              dimensions: [3.68, 0.1, 0.16],
              position: [0, 0.05, 0],
              rotation: [0, 0, 0],
              material: 'aluminum',
            },
            {
              id: 's8-t2',
              name: 'Travesaño Medio',
              type: 'box',
              dimensions: [3.68, 0.08, 0.16],
              position: [0, 1.6, 0],
              rotation: [0, 0, 0],
              material: 'aluminum',
            },
            {
              id: 's8-t3',
              name: 'Travesaño Superior',
              type: 'box',
              dimensions: [3.68, 0.1, 0.16],
              position: [0, 3.15, 0],
              rotation: [0, 0, 0],
              material: 'aluminum',
            },
          ],
        },
        {
          id: 's8-l2',
          name: 'Paneles de Vidrio Templado',
          color: '#38bdf8',
          visible: true,
          locked: false,
          order: 1,
          primitives: [
            {
              id: 's8-g1',
              name: 'Vidrio Completo',
              type: 'box',
              dimensions: [3.52, 3.04, 0.03],
              position: [0, 1.6, 0],
              rotation: [0, 0, 0],
              material: 'glass',
              opacity: 0.45,
            },
          ],
        },
        {
          id: 's8-l3',
          name: 'Parasol Superior',
          color: '#f59e0b',
          visible: true,
          locked: false,
          order: 2,
          primitives: [
            {
              id: 's8-p1',
              name: 'Lama Parasol 1',
              type: 'box',
              dimensions: [3.68, 0.04, 0.35],
              position: [0, 3.05, 0.25],
              rotation: [0.25, 0, 0],
              material: 'aluminum',
              color: '#f59e0b',
            },
            {
              id: 's8-p2',
              name: 'Lama Parasol 2',
              type: 'box',
              dimensions: [3.68, 0.04, 0.35],
              position: [0, 2.75, 0.25],
              rotation: [0.25, 0, 0],
              material: 'aluminum',
              color: '#f59e0b',
            },
          ],
        },
      ],
    },
  ];
}

function seedDatabase(): void {
  const now = new Date().toISOString();

  // 1. Super Admin
  const userCount = (
    db.prepare('SELECT COUNT(*) as count FROM users').get() as { count: number }
  ).count;

  let adminId = 1;
  if (userCount === 0) {
    const hash = bcrypt.hashSync('Admin123!', 10);
    const info = db
      .prepare(
        `INSERT INTO users (name, email, password_hash, role, active, created_at)
         VALUES (?, ?, ?, ?, ?, ?)`
      )
      .run(
        'Super Administrador',
        'admin@construct3d.local',
        hash,
        'SUPER_ADMIN',
        1,
        now
      );
    adminId = Number(info.lastInsertRowid);
  } else {
    const firstAdmin = db
      .prepare('SELECT id FROM users ORDER BY id ASC LIMIT 1')
      .get() as { id: number } | undefined;
    if (firstAdmin) adminId = firstAdmin.id;
  }

  // 2. AI Settings
  const aiCount = (
    db.prepare('SELECT COUNT(*) as count FROM ai_settings').get() as {
      count: number;
    }
  ).count;

  if (aiCount === 0) {
    const insertAi = db.prepare(
      `INSERT INTO ai_settings (provider, model, api_key_encrypted, is_active, updated_at)
       VALUES (?, ?, ?, ?, ?)`
    );
    insertAi.run('claude', 'claude-sonnet-4-20250514', '', 0, now);
    insertAi.run('gemini', 'gemini-2.5-flash', '', 1, now);
    insertAi.run('openrouter', 'anthropic/claude-sonnet-4', '', 0, now);
  }

  // 3. Suggestions
  const suggCount = (
    db.prepare('SELECT COUNT(*) as count FROM suggestions').get() as {
      count: number;
    }
  ).count;

  if (suggCount === 0) {
    const insertSugg = db.prepare(
      `INSERT INTO suggestions (
        title, category, description, prompt, dimensions_label,
        suggested_layers_json, preview_layers_json, created_by, created_at
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`
    );
    for (const s of buildSeedSuggestions()) {
      insertSugg.run(
        s.title,
        s.category,
        s.description,
        s.prompt,
        s.dimensionsLabel,
        JSON.stringify(s.suggestedLayers),
        JSON.stringify(s.previewLayers),
        adminId,
        now
      );
    }
  }

  // 4. Sample Project
  const projCount = (
    db.prepare('SELECT COUNT(*) as count FROM projects').get() as {
      count: number;
    }
  ).count;

  if (projCount === 0) {
    const sampleLayers = buildSampleProjectLayers();
    const sampleMessages: ChatMessage[] = [
      {
        id: 'msg-seed-1',
        role: 'user',
        content:
          'Diseña una zapata aislada de 2.0 x 2.0 m con solado de limpieza, pedestal de concreto con armadura visible y placa base metálica con 4 pernos de anclaje.',
        mode: 'full',
        createdAt: now,
      },
      {
        id: 'msg-seed-2',
        role: 'assistant',
        content:
          'He generado el modelo 3D de la zapata aislada dividido en 4 capas constructivas independientes: Solado de Limpieza, Zapata de Concreto, Pedestal y Armadura, y Placa Base con Pernos. Puedes ocultar capas o editar cualquiera de ellas de forma individual.',
        mode: 'full',
        providerUsed: 'Paramétrico Local',
        createdAt: now,
      },
    ];

    db.prepare(
      `INSERT INTO projects (
        name, description, category, layers_json, messages_json,
        created_by, created_at, updated_at
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?)`
    ).run(
      'Zapata Aislada con Pedestal y Placa Base',
      'Cimentación aislada de concreto armado con pedestal estructural, refuerzo longitudinal y placa base metálica A36.',
      'Cimentaciones',
      JSON.stringify(sampleLayers),
      JSON.stringify(sampleMessages),
      adminId,
      now,
      now
    );
  }

  // 5. Initial Activity Log
  const logCount = (
    db.prepare('SELECT COUNT(*) as count FROM activity_logs').get() as {
      count: number;
    }
  ).count;

  if (logCount === 0) {
    db.prepare(
      `INSERT INTO activity_logs (user_id, user_name, action, entity_type, details, created_at)
       VALUES (?, ?, ?, ?, ?, ?)`
    ).run(
      adminId,
      'Super Administrador',
      'SYSTEM_INIT',
      'system',
      'Inicialización de Construct3D Studio con proyecto demo y 8 sugerencias constructivas.',
      now
    );
  }
}

seedDatabase();
