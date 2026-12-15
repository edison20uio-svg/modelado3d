import React, { useMemo, useState } from 'react';
import {
  Check,
  Eye,
  EyeOff,
  Focus,
  Layers,
  Lock,
  Pencil,
  Plus,
  Trash2,
  Unlock,
  X,
} from 'lucide-react';
import type { ModelLayer } from '@shared/types';

export interface LayerPanelProps {
  layers: ModelLayer[];
  activeLayerId: string | null;
  isolatedLayerId: string | null;
  onSelectLayer: (layerId: string) => void;
  onToggleVisibility: (layerId: string) => void;
  onToggleLock: (layerId: string) => void;
  onToggleIsolate: (layerId: string) => void;
  onRenameLayer: (layerId: string, newName: string) => void;
  onDeleteLayer: (layerId: string) => void;
  onAddLayer: () => void;
}

export const LayerPanel: React.FC<LayerPanelProps> = ({
  layers,
  activeLayerId,
  isolatedLayerId,
  onSelectLayer,
  onToggleVisibility,
  onToggleLock,
  onToggleIsolate,
  onRenameLayer,
  onDeleteLayer,
  onAddLayer,
}) => {
  const [editingId, setEditingId] = useState<string | null>(null);
  const [draftName, setDraftName] = useState('');

  const sortedLayers = useMemo(
    () => [...layers].sort((a, b) => a.order - b.order),
    [layers]
  );

  const startEditing = (layer: ModelLayer, e: React.MouseEvent) => {
    e.stopPropagation();
    if (layer.locked) return;
    setEditingId(layer.id);
    setDraftName(layer.name);
  };

  const commitRename = (layerId: string) => {
    const trimmed = draftName.trim();
    if (trimmed) {
      onRenameLayer(layerId, trimmed);
    }
    setEditingId(null);
    setDraftName('');
  };

  const cancelRename = () => {
    setEditingId(null);
    setDraftName('');
  };

  return (
    <aside className="flex h-full w-72 shrink-0 flex-col border-r border-slate-800 bg-slate-900/95">
      {/* Header */}
      <div className="flex items-center justify-between border-b border-slate-800 px-3.5 py-3">
        <div className="flex items-center gap-2">
          <Layers className="h-4 w-4 text-amber-400" />
          <h2 className="text-xs font-semibold uppercase tracking-wider text-slate-200">
            Capas del Modelo
          </h2>
          <span className="rounded bg-slate-800 px-1.5 py-0.5 font-mono text-[11px] text-slate-400">
            {layers.length}
          </span>
        </div>
        <button
          type="button"
          onClick={onAddLayer}
          className="flex items-center gap-1 rounded-md border border-amber-500/40 bg-amber-500/15 px-2 py-1 text-xs font-medium text-amber-300 hover:bg-amber-500/25 transition-colors"
        >
          <Plus className="h-3.5 w-3.5" />
          Nueva Capa
        </button>
      </div>

      {/* Isolation notice */}
      {isolatedLayerId && (
        <div className="flex items-center justify-between border-b border-cyan-500/30 bg-cyan-950/50 px-3.5 py-2 text-xs text-cyan-300">
          <span className="flex items-center gap-1.5 font-medium">
            <Focus className="h-3.5 w-3.5" />
            Capa aislada
          </span>
          <button
            type="button"
            onClick={() => onToggleIsolate(isolatedLayerId)}
            className="rounded px-2 py-0.5 text-[11px] font-medium text-cyan-200 hover:bg-cyan-500/20 transition-colors"
          >
            Mostrar todas
          </button>
        </div>
      )}

      {/* Layer list */}
      <div className="flex-1 overflow-y-auto p-2.5 space-y-1.5">
        {sortedLayers.length === 0 ? (
          <div className="rounded-lg border border-dashed border-slate-800 bg-slate-950/60 p-4 text-center">
            <p className="text-xs font-medium text-slate-400">Sin capas todavía</p>
            <p className="mt-1 text-[11px] text-slate-500">
              Crea una capa vacía o genera una pieza completa con el agente IA.
            </p>
            <button
              type="button"
              onClick={onAddLayer}
              className="mt-3 inline-flex items-center gap-1.5 rounded-md bg-slate-800 px-3 py-1.5 text-xs font-medium text-slate-200 hover:bg-slate-700 transition-colors"
            >
              <Plus className="h-3.5 w-3.5 text-amber-400" />
              Crear primera capa
            </button>
          </div>
        ) : (
          sortedLayers.map((layer) => {
            const isActive = layer.id === activeLayerId;
            const isIsolated = layer.id === isolatedLayerId;
            const isEditing = editingId === layer.id;

            return (
              <div
                key={layer.id}
                onClick={() => onSelectLayer(layer.id)}
                className={`group rounded-lg border p-2.5 transition-all cursor-pointer ${
                  isActive
                    ? 'border-amber-500/80 bg-slate-800/80 shadow-md shadow-amber-500/5'
                    : 'border-slate-800/90 bg-slate-950/50 hover:border-slate-700 hover:bg-slate-900/80'
                } ${!layer.visible && !isIsolated ? 'opacity-55' : ''}`}
              >
                <div className="flex items-start justify-between gap-2">
                  <div className="flex min-w-0 flex-1 items-center gap-2">
                    <span
                      className="h-3 w-3 shrink-0 rounded-sm border border-white/20 shadow-sm"
                      style={{ backgroundColor: layer.color || '#f59e0b' }}
                    />
                    {isEditing ? (
                      <div
                        className="flex flex-1 items-center gap-1"
                        onClick={(e) => e.stopPropagation()}
                      >
                        <input
                          type="text"
                          value={draftName}
                          onChange={(e) => setDraftName(e.target.value)}
                          onKeyDown={(e) => {
                            if (e.key === 'Enter') commitRename(layer.id);
                            if (e.key === 'Escape') cancelRename();
                          }}
                          onBlur={() => commitRename(layer.id)}
                          autoFocus
                          className="w-full rounded border border-amber-500/60 bg-slate-950 px-1.5 py-0.5 text-xs text-white outline-none"
                        />
                        <button
                          type="button"
                          onMouseDown={(e) => e.preventDefault()}
                          onClick={() => commitRename(layer.id)}
                          className="rounded p-0.5 text-emerald-400 hover:bg-slate-800"
                          title="Guardar nombre"
                        >
                          <Check className="h-3.5 w-3.5" />
                        </button>
                        <button
                          type="button"
                          onMouseDown={(e) => e.preventDefault()}
                          onClick={cancelRename}
                          className="rounded p-0.5 text-slate-400 hover:bg-slate-800"
                          title="Cancelar"
                        >
                          <X className="h-3.5 w-3.5" />
                        </button>
                      </div>
                    ) : (
                      <span
                        onDoubleClick={(e) => startEditing(layer, e)}
                        className={`truncate text-xs font-semibold ${
                          isActive ? 'text-amber-300' : 'text-slate-200'
                        }`}
                        title={layer.name}
                      >
                        {layer.name}
                      </span>
                    )}
                  </div>

                  <span className="shrink-0 rounded bg-slate-900/90 px-1.5 py-0.5 font-mono text-[10px] text-slate-400 border border-slate-800">
                    {layer.primitives.length} elem.
                  </span>
                </div>

                {layer.description && (
                  <p className="mt-1 line-clamp-2 pl-5 text-[11px] leading-snug text-slate-400">
                    {layer.description}
                  </p>
                )}

                {/* Action bar */}
                <div className="mt-2 flex items-center justify-between pl-5">
                  <div className="flex items-center gap-1">
                    <button
                      type="button"
                      onClick={(e) => {
                        e.stopPropagation();
                        onToggleVisibility(layer.id);
                      }}
                      title={layer.visible ? 'Ocultar capa' : 'Mostrar capa'}
                      className={`rounded p-1 transition-colors ${
                        layer.visible
                          ? 'text-slate-300 hover:bg-slate-700 hover:text-white'
                          : 'text-slate-500 hover:bg-slate-800 hover:text-slate-300'
                      }`}
                    >
                      {layer.visible ? (
                        <Eye className="h-3.5 w-3.5" />
                      ) : (
                        <EyeOff className="h-3.5 w-3.5" />
                      )}
                    </button>

                    <button
                      type="button"
                      onClick={(e) => {
                        e.stopPropagation();
                        onToggleLock(layer.id);
                      }}
                      title={layer.locked ? 'Desbloquear capa' : 'Bloquear capa'}
                      className={`rounded p-1 transition-colors ${
                        layer.locked
                          ? 'text-amber-400 bg-amber-500/10 hover:bg-amber-500/20'
                          : 'text-slate-400 hover:bg-slate-700 hover:text-white'
                      }`}
                    >
                      {layer.locked ? (
                        <Lock className="h-3.5 w-3.5" />
                      ) : (
                        <Unlock className="h-3.5 w-3.5" />
                      )}
                    </button>

                    <button
                      type="button"
                      onClick={(e) => {
                        e.stopPropagation();
                        onToggleIsolate(layer.id);
                      }}
                      title={isIsolated ? 'Salir de vista aislada' : 'Aislar esta capa'}
                      className={`rounded p-1 transition-colors ${
                        isIsolated
                          ? 'text-cyan-300 bg-cyan-500/20 hover:bg-cyan-500/30'
                          : 'text-slate-400 hover:bg-slate-700 hover:text-cyan-300'
                      }`}
                    >
                      <Focus className="h-3.5 w-3.5" />
                    </button>
                  </div>

                  <div className="flex items-center gap-1 opacity-75 group-hover:opacity-100 transition-opacity">
                    <button
                      type="button"
                      disabled={layer.locked}
                      onClick={(e) => startEditing(layer, e)}
                      title={
                        layer.locked
                          ? 'Desbloquea la capa para renombrar'
                          : 'Renombrar capa'
                      }
                      className="rounded p-1 text-slate-400 hover:bg-slate-700 hover:text-white disabled:opacity-30 disabled:cursor-not-allowed transition-colors"
                    >
                      <Pencil className="h-3.5 w-3.5" />
                    </button>

                    <button
                      type="button"
                      disabled={layer.locked}
                      onClick={(e) => {
                        e.stopPropagation();
                        onDeleteLayer(layer.id);
                      }}
                      title={
                        layer.locked
                          ? 'Desbloquea la capa para eliminar'
                          : 'Eliminar capa'
                      }
                      className="rounded p-1 text-slate-400 hover:bg-rose-500/20 hover:text-rose-400 disabled:opacity-30 disabled:cursor-not-allowed transition-colors"
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                    </button>
                  </div>
                </div>
              </div>
            );
          })
        )}
      </div>

      {/* Footer tip */}
      <div className="border-t border-slate-800 bg-slate-950/60 px-3.5 py-2.5 text-[11px] text-slate-400">
        Selecciona una capa y cambia el agente a{' '}
        <span className="font-medium text-cyan-400">Solo Capa Activa</span> para
        editarla de forma independiente.
      </div>
    </aside>
  );
};

export default LayerPanel;
