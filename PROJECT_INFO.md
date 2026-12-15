# Construct3D Studio — Documentación General del Proyecto (Contexto para Agentes)

Este documento concentra toda la información técnica, arquitectónica y funcional de **Construct3D Studio** para que cualquier agente de IA o desarrollador pueda entender, operar y extender el proyecto sin ambigüedades.

---

## 1. Descripción General

**Construct3D Studio** es una aplicación web de modelado 3D paramétrico orientada al diseño de **piezas para la construcción** asistida por un **agente IA multimodal**.

Capacidades principales:
- **Diseño 3D asistido por IA**: genera piezas constructivas completas a partir de texto o de una **imagen referencial** (plano, boceto o fotografía), o diseña/modifica **capa por capa** de manera independiente.
- **Visor 3D interactivo (Three.js)**: controles de órbita, grilla métrica, vistas rápidas (Isométrica, Superior, Frontal, Lateral), modo sólido/wireframe, **Render Studio** (`CAD`, `Estudio`, `Exterior`, `Blueprint`) con exportación **Render PNG**, **Despiece en explosión 3D (`0%–100%`)**, **Tabla de Despiece / BOM** (volúmenes $m^3$, pesos estimados en kg y exportación CSV/impresión), **Dimensionamiento y Cotas 3D** (`m` / `cm` / `mm`) y exportación directa a **`.GLB`**, **`.OBJ`** y **`.STL`**.
- **Servidor MCP (Model Context Protocol)**: servidor stdio en `mcp-server/` que permite a agentes externos (Antigravity, Claude Desktop, Cursor, Gemini CLI) consultar proyectos, crear/modificar piezas y capas 3D, calcular despieces (BOM) y leer documentación/esquemas directamente.
- **Autenticación y roles**: login con JWT + `bcryptjs`, usuario **Super Admin** precargado y módulo administrativo para crear, editar, activar/desactivar y eliminar usuarios.
- **Configuración Multi-IA**: soporte nativo para **Claude (Anthropic)**, **Gemini (Google)** y **OpenRouter**, con almacenamiento cifrado (AES-256-GCM) de API Keys, selección de modelo, selector de proveedor activo y prueba de conexión en vivo. Incluye generador paramétrico local de respaldo cuando aún no se configura una API Key.
- **Dashboard General de Actividades**: métricas KPI en tiempo real, proyectos recientes y bitácora completa de auditoría.
- **Biblioteca de Sugerencias**: catálogo de piezas constructivas reutilizables con dimensiones, capas sugeridas y precarga directa en el Estudio 3D.

---

## 2. Stack Tecnológico y Puertos

| Capa | Tecnologías | Puerto |
| --- | --- | --- |
| **Frontend** | React 18, TypeScript, Vite 6, Tailwind CSS 3, React Router 7, Three.js (`@react-three/fiber`, `@react-three/drei`), Lucide Icons | `http://localhost:5173` |
| **Backend** | Node.js v22 (`node:sqlite` nativo), Express 4, TypeScript, `jsonwebtoken`, `bcryptjs`, `node:crypto` (AES-256-GCM) | `http://localhost:4010` |
| **Base de Datos** | SQLite local persistido en `server/data/construct3d.db` | Archivo local |
| **Proxy Dev** | Vite redirige `/api/*` hacia `http://localhost:4010` | Automático en `dev` |

---

## 3. Estructura de Carpetas y Archivos

```text
/Users/edisonlema/Desktop/clase semanal/
├── package.json                       # Scripts raíz (dev, build, install:all)
├── PROJECT_INFO.md                    # Este archivo de contexto general
├── shared/
│   └── types.ts                       # Contratos TypeScript compartidos (Única fuente de verdad)
├── server/
│   ├── package.json
│   ├── tsconfig.json
│   ├── data/construct3d.db            # Base de datos SQLite autogenerada
│   └── src/
│       ├── index.ts                   # Servidor Express (puerto 4010, CORS, límite JSON 25MB)
│       ├── db.ts                      # Esquema SQLite + seed (Super Admin, 3 IAs, 8 sugerencias, 1 proyecto)
│       ├── utils/
│       │   ├── crypto.ts              # Cifrado AES-256-GCM y enmascaramiento de API keys
│       │   ├── auth.ts                # JWT sign/verify, requireAuth, requireRole
│       │   └── activity.ts            # Helper logActivity para auditoría
│       ├── services/
│       │   └── aiAgent.ts             # Adaptador multimodal (Claude, Gemini, OpenRouter) + fallback local
│       └── routes/
│           ├── auth.ts                # /api/auth/*
│           ├── users.ts               # /api/users/* (solo SUPER_ADMIN)
│           ├── settings.ts            # /api/settings/ai/*
│           ├── projects.ts            # /api/projects/* y registro de exportaciones
│           ├── ai.ts                  # /api/ai/generate
│           ├── suggestions.ts         # /api/suggestions/*
│           └── dashboard.ts           # /api/dashboard
└── client/
    ├── package.json
    ├── tsconfig.json
    ├── vite.config.ts
    ├── index.html
    └── src/
        ├── main.tsx
        ├── index.css                  # Estilos CAD oscuros y blueprint-grid
        ├── App.tsx                    # Enrutamiento protegido y roles
        ├── api/client.ts              # Cliente HTTP tipado con Bearer JWT
        ├── context/AuthContext.tsx    # Estado global de sesión
        ├── components/Layout.tsx      # Sidebar CAD y contenedor principal
        ├── pages/
        │   ├── LoginPage.tsx          # Pantalla de ingreso
        │   ├── DashboardPage.tsx      # KPIs, proyectos recientes y log de actividades
        │   ├── UsersPage.tsx          # CRUD de usuarios (Super Admin)
        │   ├── SettingsPage.tsx       # Configuración de APIs Claude / Gemini / OpenRouter
        │   ├── LibraryPage.tsx        # Biblioteca de sugerencias constructivas
        │   └── StudioPage.tsx         # Workspace principal de modelado 3D
        └── studio/
            ├── materials.ts           # Materiales PBR de construcción (9 tipos)
            ├── exporters.ts           # Exportación a .GLB, .OBJ y .STL
            ├── bom.ts                 # Cálculo de Despiece (BOM), volúmenes, pesos y CSV
            ├── DespieceModal.tsx      # Modal técnico de Tabla de Despiece e impresión
            ├── Dimensions3D.tsx       # Cotas 3D estilo CAD (generales y por capa en m/cm/mm)
            ├── Viewport3D.tsx         # Escena Three.js, Render Studio, Exploded View y PNG
            ├── LayerPanel.tsx         # Gestor de capas (visibilidad, bloqueo, aislamiento)
            └── AIChatPanel.tsx        # Chat multimodal + carga de imagen referencial
└── mcp-server/
    ├── package.json
    ├── tsconfig.json
    ├── README.md                      # Guía de conexión para clientes MCP
    └── src/
        ├── bom.ts                     # Calculador de Despiece (BOM) y cotas para agentes
        └── index.ts                   # Servidor MCP stdio (9 tools + 2 resources)
```

---

## 4. Autenticación, Roles y Credenciales Iniciales

### Credenciales del Super Admin (creado automáticamente al iniciar)
- **Correo**: `admin@construct3d.local`
- **Contraseña**: `Admin123!`
- **Rol**: `SUPER_ADMIN`

### Roles disponibles (`UserRole`)
1. `SUPER_ADMIN`: acceso total, incluyendo `/users` (crear, editar, activar/desactivar y eliminar usuarios) y configuración de APIs de IA.
2. `ARCHITECT`: acceso a Dashboard, Estudio 3D, Biblioteca de Sugerencias y consulta de configuración.
3. `VIEWER`: visualización de proyectos, Dashboard y Biblioteca.

---

## 5. Esquema de Base de Datos SQLite (`server/data/construct3d.db`)

- **`users`**: `id`, `name`, `email (UNIQUE)`, `password_hash`, `role`, `active`, `created_at`, `last_login_at`
- **`ai_settings`**: `provider (PK: claude | gemini | openrouter)`, `model`, `api_key_encrypted`, `is_active`, `updated_at`
- **`projects`**: `id`, `name`, `description`, `category`, `layers_json`, `messages_json`, `created_by`, `created_at`, `updated_at`
- **`suggestions`**: `id`, `title`, `category`, `description`, `prompt`, `dimensions_label`, `suggested_layers_json`, `preview_layers_json`, `created_by`, `created_at`
- **`activity_logs`**: `id`, `user_id`, `user_name`, `action`, `entity_type`, `details`, `created_at`

---

## 6. Referencia de Endpoints REST (`/api`)

| Método | Ruta | Auth / Rol | Descripción |
| --- | --- | --- | --- |
| `GET` | `/api/health` | Pública | Estado del servidor |
| `POST` | `/api/auth/login` | Pública | Retorna `{ token, user }` |
| `GET` | `/api/auth/me` | Autenticado | Retorna `{ user }` actual |
| `GET` | `/api/dashboard` | Autenticado | Retorna `DashboardStats` (KPIs, actividades, proyectos recientes) |
| `GET` | `/api/users` | `SUPER_ADMIN` | Lista todos los usuarios `{ users }` |
| `POST` | `/api/users` | `SUPER_ADMIN` | Crea un usuario `{ name, email, password, role }` |
| `PUT` / `PATCH` | `/api/users/:id` | `SUPER_ADMIN` | Actualiza nombre, rol, estado o contraseña |
| `DELETE` | `/api/users/:id` | `SUPER_ADMIN` | Elimina un usuario (protege la propia cuenta) |
| `GET` | `/api/settings/ai` | Autenticado | Lista `{ providers }` con claves enmascaradas |
| `PUT` | `/api/settings/ai` | `SUPER_ADMIN` | Guarda clave cifrada, modelo y proveedor activo |
| `POST` | `/api/settings/ai/test` | `SUPER_ADMIN` | Prueba conexión real con Claude, Gemini u OpenRouter |
| `GET` | `/api/projects` | Autenticado | Lista `{ projects }` |
| `POST` | `/api/projects` | Autenticado | Crea proyecto 3D `{ project }` |
| `GET` | `/api/projects/:id` | Autenticado | Obtiene un proyecto 3D por ID |
| `PUT` | `/api/projects/:id` | Autenticado | Guarda cambios en capas, mensajes o metadatos |
| `DELETE` | `/api/projects/:id` | Autenticado | Elimina un proyecto |
| `POST` | `/api/projects/:id/export` | Autenticado | Registra exportación `.GLB`/`.OBJ`/`.STL` en auditoría |
| `POST` | `/api/ai/generate` | Autenticado | Genera pieza completa (`mode: 'full'`) o capa (`mode: 'layer'`) |
| `GET` | `/api/suggestions` | Autenticado | Lista `{ suggestions }` con filtros `?category=&search=` |
| `POST` | `/api/suggestions` | Autenticado | Agrega nueva sugerencia a la biblioteca |
| `DELETE` | `/api/suggestions/:id` | `SUPER_ADMIN` / Autor | Elimina una sugerencia |

---

## 7. Formato JSON de Geometría 3D por Capas (Contrato del Agente IA)

El visor Three.js renderiza un arreglo de `ModelLayer` definido en `shared/types.ts`:

```ts
interface ModelLayer {
  id: string;
  name: string;
  description?: string;
  color: string;          // Color hexadecimal identificador de capa
  visible: boolean;
  locked: boolean;
  order: number;
  primitives: GeometryPrimitive[];
}

interface GeometryPrimitive {
  id: string;
  name: string;
  type: 'box' | 'cylinder' | 'cone' | 'sphere' | 'torus';
  dimensions: number[];   // En metros: box=[w,h,d], cylinder=[rTop,rBottom,h], cone=[r,h], sphere=[r], torus=[r,tube]
  position: [number, number, number]; // [x, y, z] en metros (suelo en y = 0)
  rotation: [number, number, number]; // [x, y, z] en radianes
  material: 'concrete' | 'steel' | 'rebar' | 'brick' | 'wood' | 'glass' | 'aluminum' | 'asphalt' | 'insulation';
  color?: string;
  opacity?: number;
  wireframe?: boolean;
}
```

### Reglas geométricas que sigue el agente IA
- Unidades en **metros** (`1 unidad = 1 metro`).
- Eje **Y hacia arriba**, con el plano de desplante/suelo en `y = 0` (por ejemplo, un bloque de altura `0.4` apoyado en el suelo se centra en `y = 0.2`).
- Cada parte constructiva debe dividirse en capas lógicas (ej. *Solado*, *Cimentación*, *Acero de Refuerzo*, *Estructura Metálica*, *Anclajes*).
- En `mode: 'layer'`, el agente respeta las capas existentes y actualiza/agrega únicamente la capa objetivo (`targetLayerId` / `targetLayerName`).

---

## 8. Comandos de Ejecución y Desarrollo

> Nota: Si Node.js está instalado en `$HOME/.local/node/bin`, asegúrate de tenerlo en tu `PATH` (ya configurado en `~/.zshrc`).

```bash
# Instalar todas las dependencias (raíz, server y client)
npm run install:all

# Levantar API (puerto 4010) y Frontend (puerto 5173) simultáneamente
npm run dev

# Compilar TypeScript y bundle de producción (server + client + mcp-server)
npm run build

# Compilar y ejecutar únicamente el servidor MCP
npm run build:mcp
npm run start:mcp
```

---

## 8.1. Conexión del Servidor MCP (`mcp-server/`)

Para conectar un agente de IA externo (Antigravity, Claude Desktop, Cursor o Gemini CLI) a **Construct3D Studio**, agrega esta configuración a tu archivo de servidores MCP (`mcp_config.json` / `claude_desktop_config.json`):

```json
{
  "mcpServers": {
    "construct3d-studio": {
      "command": "/Users/edisonlema/.local/node/bin/node",
      "args": [
        "/Users/edisonlema/Desktop/clase semanal/mcp-server/dist/mcp-server/src/index.js"
      ],
      "env": {
        "CONSTRUCT3D_DB_PATH": "/Users/edisonlema/Desktop/clase semanal/server/data/construct3d.db"
      }
    }
  }
}
```

### Herramientas MCP expuestas (9)
- `list_projects`: lista todos los proyectos 3D y su conteo de capas/primitivas.
- `get_project`: obtiene un proyecto completo con sus capas, primitivas y cotas.
- `create_project`: crea un nuevo proyecto 3D en SQLite (visible inmediatamente en la app web).
- `update_project_layers`: actualiza todas las capas 3D de un proyecto.
- `add_layer_to_project`: añade una nueva capa constructiva sin borrar las existentes.
- `get_project_bom`: calcula el despiece completo (BOM), cotas en m/cm, volumen ($m^3$) y peso estimado ($kg$).
- `list_suggestions`: consulta la biblioteca de sugerencias constructivas.
- `create_suggestion`: registra una nueva plantilla constructiva en la biblioteca.
- `get_dashboard_summary`: devuelve métricas KPI y últimas actividades.

### Recursos MCP expuestos (2)
- `construct3d://project-info`: contenido completo de `PROJECT_INFO.md`.
- `construct3d://schema/geometry`: esquema JSON de `ModelLayer`, `GeometryPrimitive`, sistema Y-up y materiales.

---

## 9. Guía para Futuros Agentes que Continúen este Proyecto

1. **Mantén `shared/types.ts` como contrato único**: cualquier cambio de campos en proyectos, capas, primitivas, usuarios o respuestas de IA debe actualizarse primero allí.
2. **Al agregar nuevas primitivas 3D** (por ejemplo, extrusiones 2D, perfiles IPE/HEA o booleans CSG): actualiza `PrimitiveType` en `shared/types.ts`, el prompt/sanitizador en `server/src/services/aiAgent.ts`, y el renderizador en `client/src/studio/Viewport3D.tsx`.
3. **Al agregar nuevos proveedores de IA**: amplía `AIProviderName` en `shared/types.ts`, añade la fila seed en `server/src/db.ts`, implementa el adaptador en `server/src/services/aiAgent.ts` y añade la tarjeta en `client/src/pages/SettingsPage.tsx`.
4. **Variables de entorno opcionales para producción**:
   - `PORT`: puerto del backend (por defecto `4010`).
   - `JWT_SECRET`: clave secreta para firma de tokens JWT.
   - `ENCRYPTION_SECRET`: clave maestra para el cifrado AES-256-GCM de las API Keys almacenadas en SQLite.
