import { useCallback, useEffect, useState } from 'react';
import {
  AlertCircle,
  CheckCircle2,
  Cpu,
  Eye,
  EyeOff,
  KeyRound,
  Loader2,
  PlugZap,
  Radio,
  Save,
  ShieldCheck,
  Sliders,
  Sparkles,
} from 'lucide-react';
import type { AIProviderConfig, AIProviderName } from '@shared/types';
import { api } from '../api/client';

interface ProviderMeta {
  id: AIProviderName;
  name: string;
  vendor: string;
  description: string;
  accentClass: string;
  badgeClass: string;
  keyPlaceholder: string;
  presets: { value: string; label: string }[];
}

const PROVIDERS_META: ProviderMeta[] = [
  {
    id: 'claude',
    name: 'Claude',
    vendor: 'Anthropic',
    description:
      'Excelente razonamiento espacial, precisión geométrica en JSON y comprensión de planos estructurales.',
    accentClass: 'border-amber-500/40',
    badgeClass: 'bg-amber-500/15 text-amber-400 border-amber-500/30',
    keyPlaceholder: 'sk-ant-api03-...',
    presets: [
      { value: 'claude-sonnet-4-20250514', label: 'Claude Sonnet 4 (Recomendado)' },
      { value: 'claude-3-7-sonnet-latest', label: 'Claude 3.7 Sonnet' },
      { value: 'claude-3-5-haiku-latest', label: 'Claude 3.5 Haiku (Rápido)' },
    ],
  },
  {
    id: 'gemini',
    name: 'Gemini',
    vendor: 'Google',
    description:
      'Motor multimodal nativo de alta velocidad ideal para interpretar croquis, fotografías de obra y generar capas.',
    accentClass: 'border-cyan-500/40',
    badgeClass: 'bg-cyan-500/15 text-cyan-400 border-cyan-500/30',
    keyPlaceholder: 'AIzaSy...',
    presets: [
      { value: 'gemini-2.5-pro', label: 'Gemini 2.5 Pro (Alta precisión)' },
      { value: 'gemini-2.5-flash', label: 'Gemini 2.5 Flash (Equilibrado)' },
      { value: 'gemini-2.0-flash', label: 'Gemini 2.0 Flash' },
    ],
  },
  {
    id: 'openrouter',
    name: 'OpenRouter',
    vendor: 'Multi-Modelo',
    description:
      'Enrutador unificado para acceder a modelos de Anthropic, Google, OpenAI y modelos abiertos con una sola API Key.',
    accentClass: 'border-violet-500/40',
    badgeClass: 'bg-violet-500/15 text-violet-400 border-violet-500/30',
    keyPlaceholder: 'sk-or-v1-...',
    presets: [
      { value: 'anthropic/claude-sonnet-4', label: 'anthropic/claude-sonnet-4' },
      { value: 'google/gemini-2.5-pro', label: 'google/gemini-2.5-pro' },
      { value: 'openai/gpt-4o', label: 'openai/gpt-4o' },
    ],
  },
];

interface ProviderDraft {
  apiKey: string;
  selectedPreset: string;
  customModel: string;
  showKey: boolean;
}

interface TestStatus {
  ok: boolean;
  message: string;
  latencyMs?: number;
}

const CUSTOM_OPTION = '__custom__';

export default function SettingsPage() {
  const [configs, setConfigs] = useState<Record<AIProviderName, AIProviderConfig>>(
    () => ({
      claude: {
        provider: 'claude',
        model: 'claude-sonnet-4-20250514',
        hasApiKey: false,
        maskedApiKey: '',
        isActive: true,
      },
      gemini: {
        provider: 'gemini',
        model: 'gemini-2.5-flash',
        hasApiKey: false,
        maskedApiKey: '',
        isActive: false,
      },
      openrouter: {
        provider: 'openrouter',
        model: 'anthropic/claude-sonnet-4',
        hasApiKey: false,
        maskedApiKey: '',
        isActive: false,
      },
    })
  );

  const [drafts, setDrafts] = useState<Record<AIProviderName, ProviderDraft>>({
    claude: {
      apiKey: '',
      selectedPreset: 'claude-sonnet-4-20250514',
      customModel: '',
      showKey: false,
    },
    gemini: {
      apiKey: '',
      selectedPreset: 'gemini-2.5-flash',
      customModel: '',
      showKey: false,
    },
    openrouter: {
      apiKey: '',
      selectedPreset: 'anthropic/claude-sonnet-4',
      customModel: '',
      showKey: false,
    },
  });

  const [loading, setLoading] = useState(true);
  const [pageError, setPageError] = useState<string | null>(null);
  const [savingProvider, setSavingProvider] = useState<AIProviderName | null>(null);
  const [testingProvider, setTestingProvider] = useState<AIProviderName | null>(null);
  const [saveMessage, setSaveMessage] = useState<
    Partial<Record<AIProviderName, { ok: boolean; text: string }>>
  >({});
  const [testResults, setTestResults] = useState<
    Partial<Record<AIProviderName, TestStatus>>
  >({});

  const applyServerConfigs = useCallback((providers: AIProviderConfig[]) => {
    setConfigs((prev) => {
      const next = { ...prev };
      for (const item of providers) {
        next[item.provider] = item;
      }
      return next;
    });

    setDrafts((prev) => {
      const next = { ...prev };
      for (const item of providers) {
        const meta = PROVIDERS_META.find((m) => m.id === item.provider);
        const isPreset = meta?.presets.some((p) => p.value === item.model);
        next[item.provider] = {
          ...prev[item.provider],
          apiKey: '',
          selectedPreset: isPreset ? item.model : CUSTOM_OPTION,
          customModel: isPreset ? '' : item.model,
        };
      }
      return next;
    });
  }, []);

  const loadSettings = useCallback(async () => {
    setLoading(true);
    setPageError(null);
    try {
      const res = await api.getAISettings();
      applyServerConfigs(res.providers);
    } catch (err) {
      setPageError(
        err instanceof Error
          ? err.message
          : 'No se pudo cargar la configuración de proveedores IA.'
      );
    } finally {
      setLoading(false);
    }
  }, [applyServerConfigs]);

  useEffect(() => {
    loadSettings();
  }, [loadSettings]);

  const getEffectiveModel = (provider: AIProviderName): string => {
    const draft = drafts[provider];
    if (draft.selectedPreset === CUSTOM_OPTION) {
      return draft.customModel.trim() || configs[provider].model;
    }
    return draft.selectedPreset;
  };

  const updateDraft = (
    provider: AIProviderName,
    patch: Partial<ProviderDraft>
  ) => {
    setDrafts((prev) => ({
      ...prev,
      [provider]: { ...prev[provider], ...patch },
    }));
  };

  const handleSave = async (provider: AIProviderName, activate?: boolean) => {
    const model = getEffectiveModel(provider);
    if (!model) {
      setSaveMessage((prev) => ({
        ...prev,
        [provider]: { ok: false, text: 'Especifica un nombre de modelo válido.' },
      }));
      return;
    }

    setSavingProvider(provider);
    setSaveMessage((prev) => ({ ...prev, [provider]: undefined }));

    try {
      const draft = drafts[provider];
      const payload = {
        provider,
        model,
        ...(draft.apiKey.trim() ? { apiKey: draft.apiKey.trim() } : {}),
        ...(activate !== undefined ? { isActive: activate } : {}),
      };

      const res = await api.updateAISettings(payload);
      applyServerConfigs(res.providers);
      setSaveMessage((prev) => ({
        ...prev,
        [provider]: {
          ok: true,
          text: activate
            ? 'Proveedor activado y configuración guardada.'
            : 'Configuración guardada correctamente.',
        },
      }));
    } catch (err) {
      setSaveMessage((prev) => ({
        ...prev,
        [provider]: {
          ok: false,
          text:
            err instanceof Error
              ? err.message
              : 'Error al guardar la configuración.',
        },
      }));
    } finally {
      setSavingProvider(null);
    }
  };

  const handleTest = async (provider: AIProviderName) => {
    setTestingProvider(provider);
    setTestResults((prev) => ({ ...prev, [provider]: undefined }));

    try {
      const draft = drafts[provider];
      const model = getEffectiveModel(provider);
      const res = await api.testAIProvider({
        provider,
        model,
        ...(draft.apiKey.trim() ? { apiKey: draft.apiKey.trim() } : {}),
      });
      setTestResults((prev) => ({
        ...prev,
        [provider]: res,
      }));
    } catch (err) {
      setTestResults((prev) => ({
        ...prev,
        [provider]: {
          ok: false,
          message:
            err instanceof Error
              ? err.message
              : 'Error al probar conexión con el proveedor.',
        },
      }));
    } finally {
      setTestingProvider(null);
    }
  };

  return (
    <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-6 sm:py-8 space-y-6">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-end sm:justify-between gap-4">
        <div>
          <div className="inline-flex items-center gap-2 px-2.5 py-0.5 rounded-full bg-cyan-500/10 border border-cyan-500/25 text-cyan-400 text-[11px] font-mono uppercase tracking-wider mb-2">
            <Sliders className="w-3 h-3" />
            Motores de Generación Multimodal
          </div>
          <h1 className="text-2xl sm:text-3xl font-bold tracking-tight text-slate-100">
            Configuración de IA
          </h1>
          <p className="text-sm text-slate-400 mt-1 max-w-2xl">
            Conecta tu clave API de Claude, Gemini u OpenRouter para generar
            modelos 3D constructivos por capas desde texto o imágenes. Si no
            hay una clave configurada, el estudio usará el motor paramétrico
            local de respaldo.
          </p>
        </div>

        <div className="inline-flex items-center gap-2 px-3.5 py-2 rounded-xl bg-slate-900/90 border border-slate-800 text-xs text-slate-300 shrink-0">
          <ShieldCheck className="w-4 h-4 text-emerald-400" />
          <span>Las API Keys se almacenan en el servidor local</span>
        </div>
      </div>

      {pageError && (
        <div className="p-4 rounded-xl bg-rose-500/10 border border-rose-500/30 flex items-center gap-3 text-rose-300 text-sm">
          <AlertCircle className="w-5 h-5 text-rose-400 shrink-0" />
          <span>{pageError}</span>
        </div>
      )}

      {loading ? (
        <div className="py-16 flex flex-col items-center justify-center gap-3 text-slate-400">
          <Loader2 className="w-8 h-8 animate-spin text-amber-400" />
          <p className="text-xs font-mono">Leyendo configuración de proveedores...</p>
        </div>
      ) : (
        <div className="grid grid-cols-1 lg:grid-cols-3 gap-5">
          {PROVIDERS_META.map((meta) => {
            const cfg = configs[meta.id];
            const draft = drafts[meta.id];
            const isSaving = savingProvider === meta.id;
            const isTesting = testingProvider === meta.id;
            const msg = saveMessage[meta.id];
            const testResult = testResults[meta.id];

            return (
              <div
                key={meta.id}
                className={`rounded-2xl bg-slate-900/90 border transition-all flex flex-col justify-between overflow-hidden ${
                  cfg.isActive
                    ? `${meta.accentClass} shadow-lg shadow-black/30 ring-1 ring-amber-500/20`
                    : 'border-slate-800 hover:border-slate-700'
                }`}
              >
                <div className="p-6 space-y-5">
                  {/* Card Header & Active Toggle */}
                  <div className="flex items-start justify-between gap-3">
                    <div>
                      <div className="flex items-center gap-2">
                        <h2 className="text-lg font-bold text-slate-100">
                          {meta.name}
                        </h2>
                        <span
                          className={`px-2 py-0.5 rounded-md text-[10px] font-mono uppercase border ${meta.badgeClass}`}
                        >
                          {meta.vendor}
                        </span>
                      </div>
                      <p className="text-xs text-slate-400 mt-1.5 leading-relaxed">
                        {meta.description}
                      </p>
                    </div>
                  </div>

                  {/* Active Provider Radio / Badge */}
                  <div className="flex items-center justify-between p-3 rounded-xl bg-slate-950/80 border border-slate-800">
                    <div className="flex items-center gap-2">
                      <Radio
                        className={`w-4 h-4 ${
                          cfg.isActive ? 'text-amber-400' : 'text-slate-600'
                        }`}
                      />
                      <span
                        className={`text-xs font-semibold ${
                          cfg.isActive ? 'text-amber-400' : 'text-slate-400'
                        }`}
                      >
                        {cfg.isActive ? 'Proveedor Activo' : 'Proveedor Inactivo'}
                      </span>
                    </div>

                    {cfg.isActive ? (
                      <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full bg-amber-500/15 border border-amber-500/35 text-amber-400 text-[10px] font-mono uppercase">
                        <Sparkles className="w-3 h-3" />
                        En uso
                      </span>
                    ) : (
                      <button
                        type="button"
                        disabled={isSaving}
                        onClick={() => handleSave(meta.id, true)}
                        className="px-3 py-1 rounded-lg bg-slate-800 hover:bg-amber-500 text-slate-200 hover:text-slate-950 text-xs font-medium transition-colors disabled:opacity-50"
                      >
                        Activar
                      </button>
                    )}
                  </div>

                  {/* API Key Field */}
                  <div className="space-y-2">
                    <div className="flex items-center justify-between gap-2">
                      <label className="text-xs font-medium text-slate-300 flex items-center gap-1.5">
                        <KeyRound className="w-3.5 h-3.5 text-slate-400" />
                        API Key
                      </label>
                      {cfg.hasApiKey ? (
                        <span className="px-2 py-0.5 rounded bg-emerald-500/15 border border-emerald-500/30 text-emerald-400 text-[10px] font-mono">
                          Configurada: {cfg.maskedApiKey || '••••'}
                        </span>
                      ) : (
                        <span className="px-2 py-0.5 rounded bg-slate-800 border border-slate-700 text-slate-400 text-[10px] font-mono">
                          Sin configurar
                        </span>
                      )}
                    </div>

                    <div className="relative">
                      <input
                        type={draft.showKey ? 'text' : 'password'}
                        value={draft.apiKey}
                        onChange={(e) =>
                          updateDraft(meta.id, { apiKey: e.target.value })
                        }
                        placeholder={
                          cfg.hasApiKey
                            ? 'Ingresa nueva clave para reemplazar...'
                            : meta.keyPlaceholder
                        }
                        autoComplete="off"
                        className="w-full pl-3.5 pr-10 py-2.5 rounded-xl bg-slate-950 border border-slate-800 text-xs font-mono text-slate-100 placeholder-slate-600 focus:outline-none focus:border-amber-500/60"
                      />
                      <button
                        type="button"
                        onClick={() =>
                          updateDraft(meta.id, { showKey: !draft.showKey })
                        }
                        className="absolute right-3 top-1/2 -translate-y-1/2 text-slate-500 hover:text-slate-300"
                        aria-label="Mostrar u ocultar API key"
                      >
                        {draft.showKey ? (
                          <EyeOff className="w-4 h-4" />
                        ) : (
                          <Eye className="w-4 h-4" />
                        )}
                      </button>
                    </div>
                  </div>

                  {/* Model Selector */}
                  <div className="space-y-2">
                    <label className="text-xs font-medium text-slate-300 flex items-center gap-1.5">
                      <Cpu className="w-3.5 h-3.5 text-slate-400" />
                      Modelo
                    </label>
                    <select
                      value={draft.selectedPreset}
                      onChange={(e) =>
                        updateDraft(meta.id, { selectedPreset: e.target.value })
                      }
                      className="w-full px-3.5 py-2.5 rounded-xl bg-slate-950 border border-slate-800 text-xs font-mono text-slate-100 focus:outline-none focus:border-cyan-500/60"
                    >
                      {meta.presets.map((preset) => (
                        <option key={preset.value} value={preset.value}>
                          {preset.label}
                        </option>
                      ))}
                      <option value={CUSTOM_OPTION}>
                        Modelo personalizado...
                      </option>
                    </select>

                    {draft.selectedPreset === CUSTOM_OPTION && (
                      <input
                        type="text"
                        value={draft.customModel}
                        onChange={(e) =>
                          updateDraft(meta.id, { customModel: e.target.value })
                        }
                        placeholder="Ej. proveedor/nombre-modelo"
                        className="w-full px-3.5 py-2 rounded-xl bg-slate-950 border border-slate-700 text-xs font-mono text-cyan-300 placeholder-slate-600 focus:outline-none focus:border-cyan-500/60"
                      />
                    )}
                  </div>

                  {/* Save Feedback */}
                  {msg && (
                    <div
                      className={`p-3 rounded-xl border text-xs flex items-start gap-2 ${
                        msg.ok
                          ? 'bg-emerald-500/10 border-emerald-500/30 text-emerald-300'
                          : 'bg-rose-500/10 border-rose-500/30 text-rose-300'
                      }`}
                    >
                      {msg.ok ? (
                        <CheckCircle2 className="w-4 h-4 text-emerald-400 shrink-0 mt-0.5" />
                      ) : (
                        <AlertCircle className="w-4 h-4 text-rose-400 shrink-0 mt-0.5" />
                      )}
                      <span>{msg.text}</span>
                    </div>
                  )}

                  {/* Test Connection Feedback */}
                  {testResult && (
                    <div
                      className={`p-3 rounded-xl border text-xs space-y-1 ${
                        testResult.ok
                          ? 'bg-cyan-500/10 border-cyan-500/30 text-cyan-200'
                          : 'bg-rose-500/10 border-rose-500/30 text-rose-300'
                      }`}
                    >
                      <div className="flex items-center justify-between gap-2">
                        <span className="font-semibold flex items-center gap-1.5">
                          {testResult.ok ? (
                            <CheckCircle2 className="w-3.5 h-3.5 text-cyan-400" />
                          ) : (
                            <AlertCircle className="w-3.5 h-3.5 text-rose-400" />
                          )}
                          {testResult.ok
                            ? 'Conexión verificada'
                            : 'Fallo de conexión'}
                        </span>
                        {typeof testResult.latencyMs === 'number' && (
                          <span className="font-mono text-[10px] px-1.5 py-0.5 rounded bg-slate-950/70 text-cyan-300">
                            {testResult.latencyMs} ms
                          </span>
                        )}
                      </div>
                      <p className="text-[11px] opacity-90 leading-relaxed">
                        {testResult.message}
                      </p>
                    </div>
                  )}
                </div>

                {/* Action Footer */}
                <div className="px-6 py-4 bg-slate-950/60 border-t border-slate-800/80 flex items-center gap-2.5">
                  <button
                    type="button"
                    disabled={isSaving || isTesting}
                    onClick={() => handleSave(meta.id)}
                    className="flex-1 inline-flex items-center justify-center gap-1.5 px-3.5 py-2.5 rounded-xl bg-amber-500 hover:bg-amber-400 text-slate-950 font-semibold text-xs transition-colors disabled:opacity-60"
                  >
                    {isSaving ? (
                      <Loader2 className="w-3.5 h-3.5 animate-spin" />
                    ) : (
                      <Save className="w-3.5 h-3.5" />
                    )}
                    Guardar configuración
                  </button>

                  <button
                    type="button"
                    disabled={isTesting || isSaving}
                    onClick={() => handleTest(meta.id)}
                    className="inline-flex items-center justify-center gap-1.5 px-3.5 py-2.5 rounded-xl bg-slate-800 hover:bg-slate-700 border border-slate-700 text-slate-200 font-medium text-xs transition-colors disabled:opacity-60"
                  >
                    {isTesting ? (
                      <Loader2 className="w-3.5 h-3.5 animate-spin text-cyan-400" />
                    ) : (
                      <PlugZap className="w-3.5 h-3.5 text-cyan-400" />
                    )}
                    Probar conexión
                  </button>
                </div>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}
