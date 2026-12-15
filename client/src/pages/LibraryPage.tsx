import React, { useCallback, useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import {
  AlertCircle,
  ArrowRight,
  Box,
  Layers,
  Library,
  Loader2,
  Plus,
  Ruler,
  Search,
  Sparkles,
  Trash2,
  X,
} from 'lucide-react';
import type { SuggestionCategory, SuggestionItem } from '@shared/types';
import { api } from '../api/client';
import { useAuth } from '../context/AuthContext';

const CATEGORIES: Array<'Todas' | SuggestionCategory> = [
  'Todas',
  'Cimentaciones',
  'Estructuras',
  'Prefabricados',
  'Uniones Metálicas',
  'Muros y Fachadas',
  'Instalaciones',
];

const SUGGESTION_CATEGORIES: SuggestionCategory[] = [
  'Cimentaciones',
  'Estructuras',
  'Prefabricados',
  'Uniones Metálicas',
  'Muros y Fachadas',
  'Instalaciones',
];

export default function LibraryPage() {
  const { user } = useAuth();
  const navigate = useNavigate();

  const [suggestions, setSuggestions] = useState<SuggestionItem[]>([]);
  const [selectedCategory, setSelectedCategory] = useState<
    'Todas' | SuggestionCategory
  >('Todas');
  const [search, setSearch] = useState('');
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [deletingId, setDeletingId] = useState<number | null>(null);

  // Create Modal State
  const [showCreateModal, setShowCreateModal] = useState(false);
  const [title, setTitle] = useState('');
  const [category, setCategory] = useState<SuggestionCategory>('Estructuras');
  const [description, setDescription] = useState('');
  const [prompt, setPrompt] = useState('');
  const [dimensionsLabel, setDimensionsLabel] = useState('');
  const [layersInput, setLayersInput] = useState('');
  const [creating, setCreating] = useState(false);
  const [formError, setFormError] = useState<string | null>(null);

  const loadSuggestions = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const res = await api.getSuggestions({
        category: selectedCategory,
        search,
      });
      setSuggestions(res.suggestions);
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : 'No se pudo cargar la biblioteca de piezas.'
      );
    } finally {
      setLoading(false);
    }
  }, [selectedCategory, search]);

  useEffect(() => {
    const timer = window.setTimeout(() => {
      loadSuggestions();
    }, 180);
    return () => window.clearTimeout(timer);
  }, [loadSuggestions]);

  const handleUseInStudio = (item: SuggestionItem) => {
    navigate('/studio', { state: { suggestion: item } });
  };

  const handleCreateSuggestion = async (e: React.FormEvent) => {
    e.preventDefault();
    setFormError(null);

    const parsedLayers = layersInput
      .split(',')
      .map((s) => s.trim())
      .filter(Boolean);

    if (!title.trim() || !description.trim() || !prompt.trim()) {
      setFormError('Completa el título, la descripción y el prompt técnico.');
      return;
    }

    setCreating(true);
    try {
      const res = await api.createSuggestion({
        title: title.trim(),
        category,
        description: description.trim(),
        prompt: prompt.trim(),
        dimensionsLabel: dimensionsLabel.trim() || 'Escala paramétrica (m)',
        suggestedLayers:
          parsedLayers.length > 0
            ? parsedLayers
            : ['Estructura Principal', 'Acero / Refuerzo'],
      });

      setSuggestions((prev) => [res.suggestion, ...prev]);
      setShowCreateModal(false);
      setTitle('');
      setCategory('Estructuras');
      setDescription('');
      setPrompt('');
      setDimensionsLabel('');
      setLayersInput('');
    } catch (err) {
      setFormError(
        err instanceof Error ? err.message : 'No se pudo crear la sugerencia.'
      );
    } finally {
      setCreating(false);
    }
  };

  const handleDeleteSuggestion = async (item: SuggestionItem) => {
    const confirmed = window.confirm(
      `¿Eliminar la plantilla "${item.title}" de la biblioteca?`
    );
    if (!confirmed) return;

    setDeletingId(item.id);
    setError(null);
    try {
      await api.deleteSuggestion(item.id);
      setSuggestions((prev) => prev.filter((s) => s.id !== item.id));
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : 'No se pudo eliminar la sugerencia.'
      );
    } finally {
      setDeletingId(null);
    }
  };

  return (
    <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-6 sm:py-8 space-y-6">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
        <div>
          <div className="inline-flex items-center gap-2 px-2.5 py-0.5 rounded-full bg-cyan-500/10 border border-cyan-500/25 text-cyan-400 text-[11px] font-mono uppercase tracking-wider mb-2">
            <Library className="w-3 h-3" />
            Catálogo Constructivo BIM
          </div>
          <h1 className="text-2xl sm:text-3xl font-bold tracking-tight text-slate-100">
            Biblioteca de Piezas y Sugerencias
          </h1>
          <p className="text-sm text-slate-400 mt-1">
            Selecciona una plantilla estructural con capas predefinidas para
            generarla al instante en el Estudio 3D.
          </p>
        </div>

        <button
          type="button"
          onClick={() => {
            setFormError(null);
            setShowCreateModal(true);
          }}
          className="inline-flex items-center justify-center gap-2 px-4 py-2.5 rounded-xl bg-amber-500 hover:bg-amber-400 text-slate-950 font-semibold text-sm shadow-lg shadow-amber-500/20 transition-all shrink-0"
        >
          <Plus className="w-4 h-4 stroke-[2.5]" />
          Nueva Sugerencia
        </button>
      </div>

      {/* Filters & Search */}
      <div className="p-4 rounded-2xl bg-slate-900/90 border border-slate-800 space-y-4">
        <div className="relative max-w-lg">
          <Search className="w-4 h-4 text-slate-500 absolute left-3.5 top-1/2 -translate-y-1/2" />
          <input
            type="text"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Buscar zapatas, columnas, vigas, uniones metálicas..."
            className="w-full pl-10 pr-4 py-2.5 rounded-xl bg-slate-950 border border-slate-800 text-sm text-slate-100 placeholder-slate-500 focus:outline-none focus:border-cyan-500/60"
          />
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {CATEGORIES.map((cat) => {
            const active = selectedCategory === cat;
            return (
              <button
                key={cat}
                type="button"
                onClick={() => setSelectedCategory(cat)}
                className={`px-3 py-1.5 rounded-lg text-xs font-medium border transition-all ${
                  active
                    ? 'bg-amber-500/15 text-amber-400 border-amber-500/40'
                    : 'bg-slate-950/70 text-slate-400 border-slate-800 hover:text-slate-200 hover:border-slate-700'
                }`}
              >
                {cat}
              </button>
            );
          })}
        </div>
      </div>

      {error && (
        <div className="p-4 rounded-xl bg-rose-500/10 border border-rose-500/30 flex items-center gap-3 text-rose-300 text-sm">
          <AlertCircle className="w-5 h-5 text-rose-400 shrink-0" />
          <span>{error}</span>
        </div>
      )}

      {/* Suggestions Grid */}
      {loading ? (
        <div className="py-16 flex flex-col items-center justify-center gap-3 text-slate-400">
          <Loader2 className="w-8 h-8 animate-spin text-amber-400" />
          <p className="text-xs font-mono">Consultando biblioteca técnica...</p>
        </div>
      ) : suggestions.length === 0 ? (
        <div className="p-12 rounded-2xl bg-slate-900/90 border border-slate-800 border-dashed text-center space-y-3">
          <Box className="w-10 h-10 text-slate-600 mx-auto" />
          <p className="text-sm font-medium text-slate-300">
            No se encontraron sugerencias en esta categoría
          </p>
          <p className="text-xs text-slate-500">
            Prueba con otro filtro o agrega una nueva plantilla constructiva.
          </p>
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-5">
          {suggestions.map((item) => {
            const canDelete =
              user?.role === 'SUPER_ADMIN' ||
              (item.createdBy && item.createdBy === user?.id);

            return (
              <article
                key={item.id}
                className="group rounded-2xl bg-slate-900/90 border border-slate-800 hover:border-amber-500/40 transition-all flex flex-col justify-between overflow-hidden"
              >
                <div className="p-5 space-y-4">
                  {/* Category & Dimensions */}
                  <div className="flex items-start justify-between gap-2">
                    <span className="inline-flex items-center px-2.5 py-0.5 rounded-md bg-cyan-500/10 border border-cyan-500/25 text-cyan-400 text-[10px] font-mono uppercase tracking-wider">
                      {item.category}
                    </span>

                    <div className="flex items-center gap-1.5">
                      {item.dimensionsLabel && (
                        <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md bg-slate-950 border border-slate-800 text-slate-300 text-[10px] font-mono">
                          <Ruler className="w-3 h-3 text-amber-400" />
                          {item.dimensionsLabel}
                        </span>
                      )}
                      {canDelete && (
                        <button
                          type="button"
                          disabled={deletingId === item.id}
                          onClick={() => handleDeleteSuggestion(item)}
                          className="p-1 rounded-md text-slate-500 hover:text-rose-400 hover:bg-rose-500/10 transition-colors"
                          title="Eliminar sugerencia"
                        >
                          {deletingId === item.id ? (
                            <Loader2 className="w-3.5 h-3.5 animate-spin" />
                          ) : (
                            <Trash2 className="w-3.5 h-3.5" />
                          )}
                        </button>
                      )}
                    </div>
                  </div>

                  {/* Title & Description */}
                  <div>
                    <h3 className="text-base font-semibold text-slate-100 group-hover:text-amber-400 transition-colors">
                      {item.title}
                    </h3>
                    <p className="text-xs text-slate-400 mt-1.5 leading-relaxed line-clamp-3">
                      {item.description}
                    </p>
                  </div>

                  {/* Suggested Layers Chips */}
                  {item.suggestedLayers && item.suggestedLayers.length > 0 && (
                    <div className="space-y-1.5">
                      <span className="text-[10px] font-mono uppercase tracking-wider text-slate-500 flex items-center gap-1">
                        <Layers className="w-3 h-3 text-cyan-400" />
                        Capas sugeridas ({item.suggestedLayers.length})
                      </span>
                      <div className="flex flex-wrap gap-1.5">
                        {item.suggestedLayers.map((layerName, idx) => (
                          <span
                            key={`${item.id}-layer-${idx}`}
                            className="px-2 py-0.5 rounded-md bg-slate-950/90 border border-slate-800 text-[11px] text-slate-300"
                          >
                            {layerName}
                          </span>
                        ))}
                      </div>
                    </div>
                  )}
                </div>

                {/* Action Footer */}
                <div className="px-5 py-3.5 bg-slate-950/60 border-t border-slate-800/80">
                  <button
                    type="button"
                    onClick={() => handleUseInStudio(item)}
                    className="w-full inline-flex items-center justify-center gap-2 px-4 py-2 rounded-xl bg-amber-500/15 hover:bg-amber-500 border border-amber-500/35 hover:border-amber-500 text-amber-400 hover:text-slate-950 font-semibold text-xs transition-all"
                  >
                    <Sparkles className="w-3.5 h-3.5" />
                    Usar en Estudio 3D
                    <ArrowRight className="w-3.5 h-3.5" />
                  </button>
                </div>
              </article>
            );
          })}
        </div>
      )}

      {/* Create Suggestion Modal */}
      {showCreateModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4">
          <div
            className="fixed inset-0 bg-slate-950/80 backdrop-blur-sm"
            onClick={() => !creating && setShowCreateModal(false)}
          />
          <div className="relative w-full max-w-lg rounded-2xl bg-slate-900 border border-slate-800 shadow-2xl overflow-hidden z-10 max-h-[90vh] flex flex-col">
            <div className="px-6 py-4 border-b border-slate-800 flex items-center justify-between shrink-0">
              <div className="flex items-center gap-2">
                <Plus className="w-5 h-5 text-amber-400" />
                <h2 className="text-base font-semibold text-slate-100">
                  Nueva Sugerencia Constructiva
                </h2>
              </div>
              <button
                type="button"
                onClick={() => !creating && setShowCreateModal(false)}
                className="p-1.5 rounded-lg text-slate-400 hover:text-slate-100 hover:bg-slate-800"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <form
              onSubmit={handleCreateSuggestion}
              className="p-6 space-y-4 overflow-y-auto"
            >
              {formError && (
                <div className="p-3 rounded-xl bg-rose-500/10 border border-rose-500/30 text-rose-300 text-xs flex items-start gap-2">
                  <AlertCircle className="w-4 h-4 text-rose-400 shrink-0 mt-0.5" />
                  <span>{formError}</span>
                </div>
              )}

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label className="block text-xs font-medium text-slate-300 mb-1.5">
                    Título de la pieza
                  </label>
                  <input
                    type="text"
                    required
                    value={title}
                    onChange={(e) => setTitle(e.target.value)}
                    placeholder="Ej. Zapata Aislada con Pedestal"
                    className="w-full px-3.5 py-2 rounded-xl bg-slate-950 border border-slate-800 text-sm text-slate-100 placeholder-slate-600 focus:outline-none focus:border-amber-500/60"
                  />
                </div>

                <div>
                  <label className="block text-xs font-medium text-slate-300 mb-1.5">
                    Categoría
                  </label>
                  <select
                    value={category}
                    onChange={(e) =>
                      setCategory(e.target.value as SuggestionCategory)
                    }
                    className="w-full px-3.5 py-2 rounded-xl bg-slate-950 border border-slate-800 text-sm text-slate-100 focus:outline-none focus:border-amber-500/60"
                  >
                    {SUGGESTION_CATEGORIES.map((cat) => (
                      <option key={cat} value={cat}>
                        {cat}
                      </option>
                    ))}
                  </select>
                </div>
              </div>

              <div>
                <label className="block text-xs font-medium text-slate-300 mb-1.5">
                  Descripción breve
                </label>
                <textarea
                  required
                  rows={2}
                  value={description}
                  onChange={(e) => setDescription(e.target.value)}
                  placeholder="Describe el uso estructural y componentes principales..."
                  className="w-full px-3.5 py-2 rounded-xl bg-slate-950 border border-slate-800 text-sm text-slate-100 placeholder-slate-600 focus:outline-none focus:border-amber-500/60 resize-none"
                />
              </div>

              <div>
                <label className="block text-xs font-medium text-slate-300 mb-1.5">
                  Prompt técnico para la IA
                </label>
                <textarea
                  required
                  rows={3}
                  value={prompt}
                  onChange={(e) => setPrompt(e.target.value)}
                  placeholder="Genera una zapata aislada de 2.0 x 2.0 x 0.45 m con solado de limpieza, parrilla de acero inferior, pedestal central y placa base..."
                  className="w-full px-3.5 py-2 rounded-xl bg-slate-950 border border-slate-800 text-xs font-mono text-slate-100 placeholder-slate-600 focus:outline-none focus:border-cyan-500/60 resize-none"
                />
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label className="block text-xs font-medium text-slate-300 mb-1.5">
                    Dimensiones referenciales
                  </label>
                  <input
                    type="text"
                    value={dimensionsLabel}
                    onChange={(e) => setDimensionsLabel(e.target.value)}
                    placeholder="Ej. 2.0 × 2.0 × 1.4 m"
                    className="w-full px-3.5 py-2 rounded-xl bg-slate-950 border border-slate-800 text-xs font-mono text-slate-100 placeholder-slate-600 focus:outline-none focus:border-amber-500/60"
                  />
                </div>

                <div>
                  <label className="block text-xs font-medium text-slate-300 mb-1.5">
                    Capas sugeridas (separadas por coma)
                  </label>
                  <input
                    type="text"
                    value={layersInput}
                    onChange={(e) => setLayersInput(e.target.value)}
                    placeholder="Solado, Zapata, Parrilla Acero, Pedestal"
                    className="w-full px-3.5 py-2 rounded-xl bg-slate-950 border border-slate-800 text-xs text-slate-100 placeholder-slate-600 focus:outline-none focus:border-amber-500/60"
                  />
                </div>
              </div>

              <div className="pt-2 flex items-center justify-end gap-2.5">
                <button
                  type="button"
                  disabled={creating}
                  onClick={() => setShowCreateModal(false)}
                  className="px-4 py-2 rounded-xl bg-slate-800 hover:bg-slate-700 text-slate-300 text-xs font-medium transition-colors"
                >
                  Cancelar
                </button>
                <button
                  type="submit"
                  disabled={creating}
                  className="inline-flex items-center gap-2 px-4 py-2 rounded-xl bg-amber-500 hover:bg-amber-400 text-slate-950 font-semibold text-xs transition-colors disabled:opacity-60"
                >
                  {creating ? (
                    <>
                      <Loader2 className="w-3.5 h-3.5 animate-spin" />
                      Guardando...
                    </>
                  ) : (
                    <>
                      <Plus className="w-3.5 h-3.5" />
                      Guardar Sugerencia
                    </>
                  )}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
