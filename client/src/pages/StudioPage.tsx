import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import * as THREE from 'three';
import { useLocation, useNavigate, useSearchParams } from 'react-router-dom';
import {
  AlertCircle,
  Camera,
  Check,
  Cpu,
  Download,
  FileSpreadsheet,
  FolderOpen,
  Layers,
  Loader2,
  Plus,
  Ruler,
  Save,
  Sparkles,
  X,
} from 'lucide-react';
import type {
  AIProviderConfig,
  ChatMessage,
  ModelLayer,
  Project3D,
  SuggestionItem,
} from '@shared/types';
import { api } from '../api/client';
import {
  Viewport3D,
  type RenderPreset,
  type Viewport3DHandle,
} from '../studio/Viewport3D';
import { LayerPanel } from '../studio/LayerPanel';
import {
  AIChatPanel,
  type ReferenceImageAttachment,
} from '../studio/AIChatPanel';
import { exportScene, type ExportFormat } from '../studio/exporters';
import { DespieceModal } from '../studio/DespieceModal';
import type { DimensionUnit } from '../studio/bom';

const LAYER_COLOR_PALETTE = [
  '#f59e0b',
  '#38bdf8',
  '#22c55e',
  '#a855f7',
  '#f43f5e',
  '#eab308',
  '#14b8a6',
  '#fb923c',
];

const PROVIDER_LABELS: Record<string, string> = {
  claude: 'Claude',
  gemini: 'Gemini',
  openrouter: 'OpenRouter',
};

const RENDER_PRESET_OPTIONS: Array<{ id: RenderPreset; label: string }> = [
  { id: 'cad', label: 'CAD' },
  { id: 'studio', label: 'Estudio' },
  { id: 'exterior', label: 'Exterior' },
  { id: 'blueprint', label: 'Blueprint' },
];

const UNIT_OPTIONS: DimensionUnit[] = ['m', 'cm', 'mm'];

interface StudioLocationState {
  suggestion?: SuggestionItem;
}

function makeId(prefix: string): string {
  return `${prefix}_${Date.now()}_${Math.random().toString(36).slice(2, 8)}`;
}

export default function StudioPage() {
  const [searchParams, setSearchParams] = useSearchParams();
  const location = useLocation();
  const navigate = useNavigate();

  const [projects, setProjects] = useState<Project3D[]>([]);
  const [currentProjectId, setCurrentProjectId] = useState<number | null>(null);
  const [projectName, setProjectName] = useState('Nueva Pieza Constructiva');
  const [projectDescription, setProjectDescription] = useState('');
  const [projectCategory, setProjectCategory] = useState('Estructuras');
  const [layers, setLayers] = useState<ModelLayer[]>([]);
  const [messages, setMessages] = useState<ChatMessage[]>([]);

  const [activeLayerId, setActiveLayerId] = useState<string | null>(null);
  const [isolatedLayerId, setIsolatedLayerId] = useState<string | null>(null);
  const [chatMode, setChatMode] = useState<'full' | 'layer'>('full');

  // Render Studio, Exploded View & Dimensioning state
  const [renderPreset, setRenderPreset] = useState<RenderPreset>('cad');
  const [explodeFactor, setExplodeFactor] = useState<number>(0);
  const [showDimensions, setShowDimensions] = useState<boolean>(true);
  const [dimensionUnit, setDimensionUnit] = useState<DimensionUnit>('m');
  const [isDespieceOpen, setIsDespieceOpen] = useState<boolean>(false);

  const [isLoading, setIsLoading] = useState(true);
  const [isSaving, setIsSaving] = useState(false);
  const [saveState, setSaveState] = useState<'idle' | 'dirty' | 'saved'>('idle');
  const [isGenerating, setIsGenerating] = useState(false);
  const [exportingFormat, setExportingFormat] = useState<ExportFormat | null>(null);
  const [activeProvider, setActiveProvider] = useState<AIProviderConfig | null>(null);
  const [pendingPrompt, setPendingPrompt] = useState<string | undefined>(undefined);
  const [toast, setToast] = useState<{
    type: 'success' | 'error' | 'info';
    text: string;
  } | null>(null);

  const sceneGroupRef = useRef<THREE.Group | null>(null);
  const viewportRef = useRef<Viewport3DHandle | null>(null);
  const handledSuggestionRef = useRef(false);

  const showToast = useCallback(
    (type: 'success' | 'error' | 'info', text: string) => {
      setToast({ type, text });
    },
    []
  );

  useEffect(() => {
    if (!toast) return;
    const timer = window.setTimeout(() => setToast(null), 4500);
    return () => window.clearTimeout(timer);
  }, [toast]);

  const applyProjectToState = useCallback((project: Project3D) => {
    setCurrentProjectId(project.id);
    setProjectName(project.name);
    setProjectDescription(project.description || '');
    setProjectCategory(project.category || 'Estructuras');
    const nextLayers = Array.isArray(project.layers) ? project.layers : [];
    setLayers(nextLayers);
    setMessages(Array.isArray(project.messages) ? project.messages : []);
    setActiveLayerId(nextLayers[0]?.id ?? null);
    setIsolatedLayerId(null);
    setSaveState('saved');
  }, []);

  // Load AI settings once
  useEffect(() => {
    let mounted = true;
    api
      .getAISettings()
      .then((res) => {
        if (!mounted) return;
        const active = res.providers.find((p) => p.isActive) ?? null;
        setActiveProvider(active);
      })
      .catch(() => {
        // Ignore if user cannot read settings; fallback to demo label
      });
    return () => {
      mounted = false;
    };
  }, []);

  // Bootstrap projects, query param, or Library suggestion
  useEffect(() => {
    let cancelled = false;

    async function initStudio() {
      setIsLoading(true);
      try {
        const listRes = await api.getProjects();
        if (cancelled) return;
        const projectList = listRes.projects || [];
        setProjects(projectList);

        const state = location.state as StudioLocationState | null;
        if (state?.suggestion && !handledSuggestionRef.current) {
          handledSuggestionRef.current = true;
          const suggestion = state.suggestion;
          const previewLayers =
            suggestion.previewLayers && suggestion.previewLayers.length > 0
              ? suggestion.previewLayers
              : [];

          const introMessages: ChatMessage[] = [
            {
              id: makeId('msg'),
              role: 'assistant',
              content:
                previewLayers.length > 0
                  ? `Plantilla "${suggestion.title}" cargada con ${previewLayers.length} capas base (${suggestion.dimensionsLabel}). Puedes personalizarla o regenerarla con el prompt precargado.`
                  : `Plantilla "${suggestion.title}" seleccionada (${suggestion.dimensionsLabel}). Presiona "Generar 3D" para modelarla con el agente IA.`,
              providerUsed: 'Biblioteca',
              createdAt: new Date().toISOString(),
            },
          ];

          const created = await api.createProject({
            name: suggestion.title,
            description: suggestion.description,
            category: suggestion.category,
            layers: previewLayers,
            messages: introMessages,
          });

          if (cancelled) return;
          setProjects((prev) => [created.project, ...prev]);
          applyProjectToState(created.project);
          setPendingPrompt(suggestion.prompt);
          setSearchParams({ projectId: String(created.project.id) }, { replace: true });
          navigate(`/studio?projectId=${created.project.id}`, {
            replace: true,
            state: null,
          });
          showToast('info', `Plantilla "${suggestion.title}" lista en el estudio.`);
          return;
        }

        const queryIdRaw = searchParams.get('projectId');
        const queryId = queryIdRaw ? Number(queryIdRaw) : NaN;

        if (Number.isFinite(queryId) && queryId > 0) {
          try {
            const detail = await api.getProject(queryId);
            if (!cancelled) {
              applyProjectToState(detail.project);
            }
            return;
          } catch {
            // Fall through to latest project
          }
        }

        if (projectList.length > 0) {
          const detail = await api.getProject(projectList[0].id);
          if (!cancelled) {
            applyProjectToState(detail.project);
            setSearchParams({ projectId: String(detail.project.id) }, { replace: true });
          }
        } else {
          setCurrentProjectId(null);
          setProjectName('Nueva Pieza Constructiva');
          setLayers([]);
          setMessages([]);
          setActiveLayerId(null);
          setSaveState('idle');
        }
      } catch (err) {
        if (!cancelled) {
          showToast(
            'error',
            err instanceof Error ? err.message : 'No se pudieron cargar los proyectos.'
          );
        }
      } finally {
        if (!cancelled) setIsLoading(false);
      }
    }

    void initStudio();
    return () => {
      cancelled = true;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const activeLayer = useMemo(
    () => layers.find((l) => l.id === activeLayerId) ?? null,
    [layers, activeLayerId]
  );

  const providerPillText = useMemo(() => {
    if (!activeProvider || !activeProvider.hasApiKey) {
      return 'Motor Demo Local';
    }
    const label = PROVIDER_LABELS[activeProvider.provider] || activeProvider.provider;
    return `${label} · ${activeProvider.model}`;
  }, [activeProvider]);

  const handleSelectProject = async (projectId: number) => {
    if (projectId === currentProjectId) return;
    setIsLoading(true);
    try {
      const detail = await api.getProject(projectId);
      applyProjectToState(detail.project);
      setSearchParams({ projectId: String(projectId) }, { replace: true });
    } catch (err) {
      showToast(
        'error',
        err instanceof Error ? err.message : 'Error al abrir el proyecto.'
      );
    } finally {
      setIsLoading(false);
    }
  };

  const handleCreateNewProject = async () => {
    setIsSaving(true);
    try {
      const created = await api.createProject({
        name: `Proyecto 3D #${projects.length + 1}`,
        description: 'Modelo paramétrico creado en Construct3D Studio',
        category: 'Estructuras',
        layers: [],
        messages: [],
      });
      setProjects((prev) => [created.project, ...prev]);
      applyProjectToState(created.project);
      setSearchParams({ projectId: String(created.project.id) }, { replace: true });
      showToast('success', 'Nuevo proyecto creado.');
    } catch (err) {
      showToast(
        'error',
        err instanceof Error ? err.message : 'No se pudo crear el proyecto.'
      );
    } finally {
      setIsSaving(false);
    }
  };

  const persistProject = useCallback(
    async (
      nextLayers: ModelLayer[],
      nextMessages: ChatMessage[],
      nextName: string = projectName
    ): Promise<Project3D | null> => {
      setIsSaving(true);
      try {
        if (currentProjectId) {
          const updated = await api.updateProject(currentProjectId, {
            name: nextName.trim() || 'Proyecto sin título',
            description: projectDescription,
            category: projectCategory,
            layers: nextLayers,
            messages: nextMessages,
          });
          setProjects((prev) =>
            prev.map((p) => (p.id === updated.project.id ? updated.project : p))
          );
          setSaveState('saved');
          return updated.project;
        } else {
          const created = await api.createProject({
            name: nextName.trim() || 'Nueva Pieza Constructiva',
            description: projectDescription,
            category: projectCategory,
            layers: nextLayers,
            messages: nextMessages,
          });
          setCurrentProjectId(created.project.id);
          setProjects((prev) => [created.project, ...prev]);
          setSearchParams({ projectId: String(created.project.id) }, { replace: true });
          setSaveState('saved');
          return created.project;
        }
      } catch (err) {
        showToast(
          'error',
          err instanceof Error ? err.message : 'Error al guardar el proyecto.'
        );
        return null;
      } finally {
        setIsSaving(false);
      }
    },
    [
      currentProjectId,
      projectName,
      projectDescription,
      projectCategory,
      setSearchParams,
      showToast,
    ]
  );

  const handleManualSave = async () => {
    const saved = await persistProject(layers, messages, projectName);
    if (saved) {
      showToast('success', 'Proyecto guardado correctamente.');
    }
  };

  // Layer management handlers
  const handleAddLayer = () => {
    const nextOrder =
      layers.length > 0 ? Math.max(...layers.map((l) => l.order)) + 1 : 0;
    const color = LAYER_COLOR_PALETTE[layers.length % LAYER_COLOR_PALETTE.length];
    const newLayer: ModelLayer = {
      id: makeId('layer'),
      name: `Capa ${layers.length + 1}`,
      description: 'Capa personalizada lista para el agente IA',
      color,
      visible: true,
      locked: false,
      order: nextOrder,
      primitives: [],
    };
    setLayers((prev) => [...prev, newLayer]);
    setActiveLayerId(newLayer.id);
    setSaveState('dirty');
  };

  const handleToggleVisibility = (layerId: string) => {
    setLayers((prev) =>
      prev.map((layer) =>
        layer.id === layerId ? { ...layer, visible: !layer.visible } : layer
      )
    );
    setSaveState('dirty');
  };

  const handleToggleLock = (layerId: string) => {
    setLayers((prev) =>
      prev.map((layer) =>
        layer.id === layerId ? { ...layer, locked: !layer.locked } : layer
      )
    );
    setSaveState('dirty');
  };

  const handleToggleIsolate = (layerId: string) => {
    setIsolatedLayerId((prev) => (prev === layerId ? null : layerId));
  };

  const handleRenameLayer = (layerId: string, newName: string) => {
    setLayers((prev) =>
      prev.map((layer) =>
        layer.id === layerId ? { ...layer, name: newName } : layer
      )
    );
    setSaveState('dirty');
  };

  const handleDeleteLayer = (layerId: string) => {
    setLayers((prev) => {
      const remaining = prev.filter((l) => l.id !== layerId);
      if (activeLayerId === layerId) {
        setActiveLayerId(remaining[0]?.id ?? null);
      }
      if (isolatedLayerId === layerId) {
        setIsolatedLayerId(null);
      }
      return remaining;
    });
    setSaveState('dirty');
  };

  // AI Generation handler
  const handleSendPrompt = async (
    promptText: string,
    image?: ReferenceImageAttachment | null
  ) => {
    const userMessage: ChatMessage = {
      id: makeId('msg'),
      role: 'user',
      content: promptText,
      imageDataUrl: image?.dataUrl,
      mode: chatMode,
      targetLayerId: chatMode === 'layer' ? activeLayer?.id : undefined,
      createdAt: new Date().toISOString(),
    };

    const messagesWithUser = [...messages, userMessage];
    setMessages(messagesWithUser);
    setIsGenerating(true);

    try {
      const response = await api.generate3D({
        projectId: currentProjectId ?? undefined,
        prompt: promptText,
        imageBase64: image?.base64,
        imageMimeType: image?.mimeType,
        mode: chatMode,
        targetLayerId: chatMode === 'layer' ? activeLayer?.id : undefined,
        targetLayerName: chatMode === 'layer' ? activeLayer?.name : undefined,
        existingLayers: layers,
      });

      let nextLayers: ModelLayer[] = response.layers || [];

      if (chatMode === 'layer' && activeLayer) {
        const returnedHasMultiple = nextLayers.length > 1;
        const returnedMatchesAll =
          returnedHasMultiple || layers.length <= 1;

        if (!returnedMatchesAll && nextLayers.length === 1) {
          const updatedTarget = nextLayers[0];
          nextLayers = layers.map((layer) =>
            layer.id === activeLayer.id
              ? {
                  ...layer,
                  name: updatedTarget.name || layer.name,
                  description: updatedTarget.description ?? layer.description,
                  primitives: updatedTarget.primitives,
                }
              : layer
          );
        }
      }

      const providerBadge = response.usedFallback
        ? `${response.providerUsed} (demo)`
        : `${response.providerUsed} · ${response.modelUsed}`;

      const assistantContent = response.notes
        ? `${response.summary}\n\n${response.notes}`
        : response.summary;

      const assistantMessage: ChatMessage = {
        id: makeId('msg'),
        role: 'assistant',
        content: assistantContent,
        mode: response.mode,
        targetLayerId: chatMode === 'layer' ? activeLayer?.id : undefined,
        providerUsed: providerBadge,
        createdAt: new Date().toISOString(),
      };

      const nextMessages = [...messagesWithUser, assistantMessage];

      setLayers(nextLayers);
      setMessages(nextMessages);

      if (chatMode === 'full') {
        setActiveLayerId(nextLayers[0]?.id ?? null);
        setIsolatedLayerId(null);
      } else if (activeLayer && !nextLayers.some((l) => l.id === activeLayer.id)) {
        setActiveLayerId(nextLayers[0]?.id ?? null);
      }

      await persistProject(nextLayers, nextMessages, projectName);
    } catch (err) {
      const errorText =
        err instanceof Error
          ? err.message
          : 'Ocurrió un error al generar el modelo 3D.';

      const errorMessage: ChatMessage = {
        id: makeId('msg'),
        role: 'assistant',
        content: `No se pudo completar la generación: ${errorText}`,
        mode: chatMode,
        providerUsed: 'Error',
        createdAt: new Date().toISOString(),
      };
      setMessages([...messagesWithUser, errorMessage]);
      showToast('error', errorText);
    } finally {
      setIsGenerating(false);
    }
  };

  // Export handler
  const handleExport = async (format: ExportFormat) => {
    const group = sceneGroupRef.current;
    if (!group) {
      showToast('error', 'El visor 3D aún no está listo para exportar.');
      return;
    }

    setExportingFormat(format);
    try {
      await exportScene(group, format, projectName);
      if (currentProjectId) {
        await api.logExport(currentProjectId, format).catch(() => {
          // Non-blocking audit log
        });
      }
      showToast('success', `Modelo exportado en formato .${format.toUpperCase()}.`);
    } catch (err) {
      showToast(
        'error',
        err instanceof Error ? err.message : `Error al exportar .${format.toUpperCase()}.`
      );
    } finally {
      setExportingFormat(null);
    }
  };

  const handleSceneGroupReady = useCallback((group: THREE.Group | null) => {
    sceneGroupRef.current = group;
  }, []);

  const handleCaptureRenderPng = () => {
    const ok = viewportRef.current?.captureRenderPng(projectName);
    if (ok) {
      showToast('success', `Render PNG (${renderPreset.toUpperCase()}) descargado.`);
    } else {
      showToast('error', 'No se pudo capturar el render PNG del visor 3D.');
    }
  };

  return (
    <div className="flex h-full w-full flex-col bg-slate-950 text-slate-100 overflow-hidden">
      {/* Top CAD Toolbar */}
      <header className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-800 bg-slate-900/95 px-3.5 py-2 shrink-0">
        {/* Left: Project Selector + New + Editable Title */}
        <div className="flex min-w-0 flex-wrap items-center gap-2">
          <div className="flex items-center gap-1.5 rounded-lg border border-slate-800 bg-slate-950 px-2 py-1">
            <FolderOpen className="h-3.5 w-3.5 text-amber-400 shrink-0" />
            <select
              value={currentProjectId ?? ''}
              onChange={(e) => {
                const id = Number(e.target.value);
                if (Number.isFinite(id) && id > 0) {
                  void handleSelectProject(id);
                }
              }}
              aria-label="Seleccionar proyecto"
              className="max-w-[170px] bg-transparent text-xs text-slate-200 outline-none cursor-pointer"
            >
              {projects.length === 0 && <option value="">Sin proyectos</option>}
              {projects.map((project) => (
                <option
                  key={project.id}
                  value={project.id}
                  className="bg-slate-900 text-slate-100"
                >
                  {project.name}
                </option>
              ))}
            </select>
          </div>

          <button
            type="button"
            onClick={() => void handleCreateNewProject()}
            disabled={isSaving}
            className="flex items-center gap-1 rounded-lg border border-slate-700 bg-slate-800/80 px-2.5 py-1.5 text-xs font-medium text-slate-200 hover:border-amber-500/50 hover:text-amber-300 disabled:opacity-50 transition-colors"
          >
            <Plus className="h-3.5 w-3.5" />
            Nuevo Proyecto
          </button>

          <div className="h-5 w-px bg-slate-800 hidden sm:block" />

          <input
            type="text"
            value={projectName}
            onChange={(e) => {
              setProjectName(e.target.value);
              setSaveState('dirty');
            }}
            aria-label="Nombre del proyecto"
            className="w-48 sm:w-60 rounded-lg border border-transparent bg-slate-950/60 px-2.5 py-1 text-xs font-semibold text-white hover:border-slate-800 focus:border-amber-500/60 focus:bg-slate-950 outline-none transition-colors"
          />

          <button
            type="button"
            onClick={() => void handleManualSave()}
            disabled={isSaving}
            className={`flex items-center gap-1.5 rounded-lg px-2.5 py-1.5 text-xs font-medium transition-colors ${
              saveState === 'dirty'
                ? 'bg-amber-500 text-slate-950 hover:bg-amber-400'
                : 'border border-slate-700 bg-slate-800/70 text-slate-200 hover:bg-slate-800'
            }`}
          >
            {isSaving ? (
              <>
                <Loader2 className="h-3.5 w-3.5 animate-spin" />
                Guardando...
              </>
            ) : saveState === 'saved' ? (
              <>
                <Check className="h-3.5 w-3.5 text-emerald-400" />
                Guardado
              </>
            ) : (
              <>
                <Save className="h-3.5 w-3.5" />
                Guardar
              </>
            )}
          </button>
        </div>

        {/* Right: Active AI provider pill + Exporters */}
        <div className="flex flex-wrap items-center gap-2">
          <div
            title="Proveedor de IA activo"
            className="hidden xl:flex items-center gap-1.5 rounded-full border border-cyan-500/30 bg-cyan-950/40 px-2.5 py-1 text-[11px] font-medium text-cyan-300"
          >
            <Cpu className="h-3.5 w-3.5 text-cyan-400" />
            <span className="max-w-[200px] truncate">{providerPillText}</span>
          </div>

          <div className="flex items-center gap-1 rounded-lg border border-slate-800 bg-slate-950 p-0.5">
            <span className="flex items-center gap-1 px-2 text-[11px] font-medium text-slate-400">
              <Download className="h-3 w-3 text-amber-400" />
              Exportar
            </span>
            {(['glb', 'obj', 'stl'] as ExportFormat[]).map((fmt) => (
              <button
                key={fmt}
                type="button"
                disabled={exportingFormat !== null || layers.length === 0}
                onClick={() => void handleExport(fmt)}
                className="rounded-md px-2 py-1 font-mono text-[11px] font-semibold uppercase text-slate-200 hover:bg-amber-500 hover:text-slate-950 disabled:opacity-40 disabled:hover:bg-transparent disabled:hover:text-slate-200 transition-colors"
              >
                {exportingFormat === fmt ? '...' : `.${fmt}`}
              </button>
            ))}
          </div>
        </div>
      </header>

      {/* Secondary CAD Ribbon: Render Studio, Despiece 3D & Cotas 3D */}
      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-800/90 bg-slate-950/95 px-3.5 py-1.5 shrink-0">
        {/* Render Preset Selector + Render PNG */}
        <div className="flex flex-wrap items-center gap-2">
          <div className="flex items-center gap-0.5 rounded-lg border border-slate-800 bg-slate-900/90 p-0.5">
            <span className="flex items-center gap-1 px-2 text-[10px] font-semibold uppercase tracking-wider text-slate-400">
              <Sparkles className="h-3 w-3 text-amber-400" />
              Render
            </span>
            {RENDER_PRESET_OPTIONS.map((opt) => (
              <button
                key={opt.id}
                type="button"
                onClick={() => setRenderPreset(opt.id)}
                className={`rounded-md px-2 py-0.5 text-[11px] font-medium transition-colors ${
                  renderPreset === opt.id
                    ? 'bg-amber-500 text-slate-950 font-semibold'
                    : 'text-slate-300 hover:bg-slate-800 hover:text-white'
                }`}
              >
                {opt.label}
              </button>
            ))}
          </div>

          <button
            type="button"
            onClick={handleCaptureRenderPng}
            disabled={layers.length === 0}
            title="Capturar imagen PNG del visor 3D"
            className="flex items-center gap-1.5 rounded-lg border border-amber-500/40 bg-amber-500/15 px-2.5 py-1 text-[11px] font-semibold text-amber-300 hover:bg-amber-500 hover:text-slate-950 disabled:opacity-40 transition-colors"
          >
            <Camera className="h-3.5 w-3.5" />
            Render PNG
          </button>
        </div>

        {/* Center/Right: Exploded View Slider + Despiece Table + 3D Dimensions & Unit */}
        <div className="flex flex-wrap items-center gap-2">
          {/* Exploded View (Despiece 3D) Slider */}
          <div className="flex items-center gap-2 rounded-lg border border-slate-800 bg-slate-900/90 px-2.5 py-1">
            <span className="flex items-center gap-1 text-[10px] font-semibold uppercase tracking-wider text-slate-400">
              <Layers className="h-3 w-3 text-cyan-400" />
              Despiece 3D
            </span>
            <input
              type="range"
              min={0}
              max={100}
              step={1}
              value={Math.round(explodeFactor * 100)}
              onChange={(e) => setExplodeFactor(Number(e.target.value) / 100)}
              disabled={layers.length <= 1}
              aria-label="Factor de explosión de capas 3D"
              className="h-1.5 w-24 cursor-pointer accent-amber-500 disabled:opacity-40"
            />
            <span className="w-8 text-right font-mono text-[11px] font-semibold text-amber-400">
              {Math.round(explodeFactor * 100)}%
            </span>
            {explodeFactor > 0 && (
              <button
                type="button"
                onClick={() => setExplodeFactor(0)}
                title="Reensamblar capas"
                className="rounded px-1 text-[10px] text-slate-400 hover:bg-slate-800 hover:text-white"
              >
                0%
              </button>
            )}
          </div>

          {/* Despiece BOM Modal Button */}
          <button
            type="button"
            onClick={() => setIsDespieceOpen(true)}
            className="flex items-center gap-1.5 rounded-lg border border-cyan-500/40 bg-cyan-950/50 px-2.5 py-1 text-[11px] font-semibold text-cyan-300 hover:bg-cyan-500 hover:text-slate-950 transition-colors"
          >
            <FileSpreadsheet className="h-3.5 w-3.5" />
            Tabla Despiece
          </button>

          <div className="h-4 w-px bg-slate-800 hidden sm:block" />

          {/* Cotas 3D Toggle + Unit Switcher */}
          <div className="flex items-center gap-1 rounded-lg border border-slate-800 bg-slate-900/90 p-0.5">
            <button
              type="button"
              onClick={() => setShowDimensions((prev) => !prev)}
              title="Mostrar u ocultar cotas 3D"
              className={`flex items-center gap-1.5 rounded-md px-2 py-0.5 text-[11px] font-medium transition-colors ${
                showDimensions
                  ? 'bg-cyan-500/20 text-cyan-300 border border-cyan-500/40'
                  : 'text-slate-400 hover:bg-slate-800 hover:text-white'
              }`}
            >
              <Ruler className="h-3 w-3" />
              Cotas 3D
            </button>

            <div className="h-3.5 w-px bg-slate-800 mx-0.5" />

            {UNIT_OPTIONS.map((u) => (
              <button
                key={u}
                type="button"
                onClick={() => setDimensionUnit(u)}
                title={`Cambiar unidad a ${u}`}
                className={`rounded-md px-1.5 py-0.5 font-mono text-[10px] font-semibold transition-colors ${
                  dimensionUnit === u
                    ? 'bg-slate-700 text-white'
                    : 'text-slate-400 hover:bg-slate-800 hover:text-slate-200'
                }`}
              >
                {u}
              </button>
            ))}
          </div>
        </div>
      </div>

      {/* Toast notification */}
      {toast && (
        <div
          className={`flex items-center justify-between gap-2 border-b px-4 py-1.5 text-xs ${
            toast.type === 'error'
              ? 'border-rose-500/30 bg-rose-950/70 text-rose-200'
              : toast.type === 'success'
              ? 'border-emerald-500/30 bg-emerald-950/70 text-emerald-200'
              : 'border-cyan-500/30 bg-cyan-950/70 text-cyan-200'
          }`}
        >
          <div className="flex items-center gap-2">
            {toast.type === 'error' ? (
              <AlertCircle className="h-3.5 w-3.5 shrink-0" />
            ) : (
              <Check className="h-3.5 w-3.5 shrink-0" />
            )}
            <span>{toast.text}</span>
          </div>
          <button
            type="button"
            onClick={() => setToast(null)}
            className="rounded p-0.5 hover:bg-white/10"
          >
            <X className="h-3.5 w-3.5" />
          </button>
        </div>
      )}

      {/* 3-Column CAD Workspace */}
      {isLoading ? (
        <div className="flex flex-1 items-center justify-center bg-slate-950">
          <div className="flex flex-col items-center gap-3 text-slate-400">
            <Loader2 className="h-7 w-7 animate-spin text-amber-400" />
            <p className="text-xs font-medium uppercase tracking-wider">
              Cargando espacio de trabajo 3D...
            </p>
          </div>
        </div>
      ) : (
        <div className="flex min-h-0 flex-1 overflow-hidden">
          <LayerPanel
            layers={layers}
            activeLayerId={activeLayerId}
            isolatedLayerId={isolatedLayerId}
            onSelectLayer={setActiveLayerId}
            onToggleVisibility={handleToggleVisibility}
            onToggleLock={handleToggleLock}
            onToggleIsolate={handleToggleIsolate}
            onRenameLayer={handleRenameLayer}
            onDeleteLayer={handleDeleteLayer}
            onAddLayer={handleAddLayer}
          />

          <Viewport3D
            ref={viewportRef}
            layers={layers}
            activeLayerId={activeLayerId}
            isolatedLayerId={isolatedLayerId}
            renderPreset={renderPreset}
            explodeFactor={explodeFactor}
            showDimensions={showDimensions}
            dimensionUnit={dimensionUnit}
            onSceneGroupReady={handleSceneGroupReady}
            onSelectLayer={setActiveLayerId}
          />

          <AIChatPanel
            messages={messages}
            mode={chatMode}
            onModeChange={setChatMode}
            activeLayer={activeLayer}
            isGenerating={isGenerating}
            providerLabel={providerPillText}
            initialPrompt={pendingPrompt}
            onClearInitialPrompt={() => setPendingPrompt(undefined)}
            onSendPrompt={handleSendPrompt}
          />
        </div>
      )}

      <DespieceModal
        isOpen={isDespieceOpen}
        onClose={() => setIsDespieceOpen(false)}
        projectName={projectName}
        layers={layers}
        unit={dimensionUnit}
        onUnitChange={setDimensionUnit}
      />
    </div>
  );
}
