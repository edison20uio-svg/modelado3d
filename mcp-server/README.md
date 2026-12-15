# Construct3D Studio — Servidor MCP (Model Context Protocol)

Servidor MCP local por transporte **stdio** que conecta cualquier agente de IA compatible (Antigravity, Claude Desktop, Cursor, Gemini CLI, etc.) directamente a la base de datos SQLite de **Construct3D Studio** (`server/data/construct3d.db`).

Los proyectos, capas y sugerencias que cree o actualice un agente IA mediante este servidor aparecen inmediatamente en el **Dashboard** y en el **Estudio 3D** de la aplicación web.

---

## Requisitos

- **Node.js v22+** (usa el módulo nativo `node:sqlite` con `DatabaseSync`).
- Dependencias instaladas en `mcp-server/` (`npm --prefix mcp-server install`).

---

## Compilación y Ejecución

Desde la raíz del proyecto (`/Users/edisonlema/Desktop/clase semanal`):

```bash
# Compilar TypeScript a dist/mcp-server/src/index.js
npm run build:mcp

# Ejecutar el servidor MCP compilado (stdio)
npm run start:mcp

# Modo desarrollo directo con tsx
npm --prefix mcp-server run dev
```

### Variables de entorno opcionales

| Variable | Descripción | Valor por defecto |
| --- | --- | --- |
| `CONSTRUCT3D_DB_PATH` | Ruta absoluta a la base de datos SQLite | `<workspace>/server/data/construct3d.db` |

---

## Conexión con Agentes IA (Configuración `mcpServers`)

Compila primero con `npm run build:mcp` y añade la siguiente configuración en tu cliente MCP:

### Antigravity / Claude Desktop / Cursor / Gemini CLI

```json
{
  "mcpServers": {
    "construct3d-studio": {
      "command": "node",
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

> **Dónde colocar esta configuración según el cliente:**
> - **Claude Desktop (macOS):** `~/Library/Application Support/Claude/claude_desktop_config.json`
> - **Cursor:** `.cursor/mcp.json` en la raíz del proyecto o `~/.cursor/mcp.json`
> - **Gemini CLI:** `~/.gemini/settings.json`
> - **Antigravity:** Panel de configuración de servidores MCP (`mcp_config.json`)

---

## Herramientas (Tools) Disponibles

| # | Tool | Descripción | Parámetros principales |
| --- | --- | --- | --- |
| 1 | `list_projects` | Lista todos los proyectos 3D con conteo de capas, primitivas y fecha de actualización | `category?`, `search?` |
| 2 | `get_project` | Devuelve el proyecto completo, sus capas, primitivas y dimensiones generales (bounding box) | `projectId` |
| 3 | `create_project` | Crea un nuevo proyecto 3D en SQLite y registra `MCP_PROJECT_CREATED` | `name`, `description?`, `category?`, `layers` |
| 4 | `update_project_layers` | Reemplaza las capas de un proyecto existente y registra `MCP_LAYERS_UPDATED` | `projectId`, `layers` |
| 5 | `add_layer_to_project` | Agrega una nueva `ModelLayer` sin sobrescribir las existentes y registra `MCP_LAYER_ADDED` | `projectId`, `layer` |
| 6 | `get_project_bom` | Calcula el **Despiece (BOM)** y **Cotas**: dimensiones (m/cm), volumen (m³), peso (kg) y resumen por material | `projectId` |
| 7 | `list_suggestions` | Lista las sugerencias constructivas de la Biblioteca con filtros opcionales | `category?`, `search?` |
| 8 | `create_suggestion` | Agrega una nueva sugerencia constructiva reutilizable a la Biblioteca | `title`, `category`, `description`, `prompt`, `dimensionsLabel`, `suggestedLayers`, `previewLayers?` |
| 9 | `get_dashboard_summary` | Devuelve métricas globales (proyectos, capas, usuarios, sugerencias), proveedor IA activo y últimos 10 logs | *(sin parámetros)* |

---

## Recursos (Resources) Disponibles

| # | URI | MIME Type | Descripción |
| --- | --- | --- | --- |
| 1 | `construct3d://project-info` | `text/markdown` | Contenido completo de `PROJECT_INFO.md` con la arquitectura del proyecto |
| 2 | `construct3d://schema/geometry` | `application/json` | Esquema JSON exacto de `ModelLayer`, `GeometryPrimitive`, sistema de coordenadas (Y-up, `y=0`, metros) y catálogo de materiales con densidades |

---

## Notas Técnicas

- El servidor nunca escribe en `stdout` (reservado exclusivamente para JSON-RPC); los mensajes de diagnóstico se envían únicamente por `stderr`.
- La conexión SQLite utiliza `WAL` y `busy_timeout = 5000` para operar de forma segura en paralelo con el backend Express.
