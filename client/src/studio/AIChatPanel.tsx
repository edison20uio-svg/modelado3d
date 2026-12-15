import React, { useEffect, useRef, useState } from 'react';
import {
  AlertTriangle,
  Bot,
  ImagePlus,
  Layers,
  Loader2,
  Send,
  Sparkles,
  Upload,
  User as UserIcon,
  X,
} from 'lucide-react';
import type { ChatMessage, ModelLayer } from '@shared/types';

export interface ReferenceImageAttachment {
  base64: string;
  mimeType: string;
  dataUrl: string;
  fileName: string;
}

export interface AIChatPanelProps {
  messages: ChatMessage[];
  mode: 'full' | 'layer';
  onModeChange: (mode: 'full' | 'layer') => void;
  activeLayer: ModelLayer | null;
  isGenerating: boolean;
  providerLabel?: string;
  initialPrompt?: string;
  onClearInitialPrompt?: () => void;
  onSendPrompt: (
    prompt: string,
    image?: ReferenceImageAttachment | null
  ) => Promise<void> | void;
}

const QUICK_PROMPTS_FULL = [
  'Zapata aislada 2x2m con pedestal y parrilla de acero',
  'Viga metálica IPE 300 con placa base y pernos de anclaje',
  'Muro de ladrillo con ventana de aluminio y dintel de hormigón',
  'Columna de hormigón armado de 3m con estribos y barras',
];

const QUICK_PROMPTS_LAYER = [
  'Añadir 4 pernos de anclaje metálicos en las esquinas',
  'Agregar refuerzo de acero corrugado con estribos',
  'Colocar placa aislante térmica en la parte superior',
  'Añadir marco perimetral de aluminio con vidrio',
];

const ACCEPTED_TYPES = ['image/png', 'image/jpeg', 'image/webp'];

export const AIChatPanel: React.FC<AIChatPanelProps> = ({
  messages,
  mode,
  onModeChange,
  activeLayer,
  isGenerating,
  providerLabel,
  initialPrompt,
  onClearInitialPrompt,
  onSendPrompt,
}) => {
  const [prompt, setPrompt] = useState('');
  const [attachment, setAttachment] = useState<ReferenceImageAttachment | null>(null);
  const [uploadError, setUploadError] = useState<string | null>(null);
  const [isDragging, setIsDragging] = useState(false);

  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const scrollRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    if (initialPrompt) {
      setPrompt(initialPrompt);
      onClearInitialPrompt?.();
    }
  }, [initialPrompt, onClearInitialPrompt]);

  useEffect(() => {
    if (scrollRef.current) {
      scrollRef.current.scrollTop = scrollRef.current.scrollHeight;
    }
  }, [messages, isGenerating]);

  const processImageFile = (file: File) => {
    setUploadError(null);
    if (!ACCEPTED_TYPES.includes(file.type)) {
      setUploadError('Formato no soportado. Usa imágenes PNG, JPG o WEBP.');
      return;
    }
    if (file.size > 8 * 1024 * 1024) {
      setUploadError('La imagen excede el límite de 8 MB.');
      return;
    }

    const reader = new FileReader();
    reader.onload = () => {
      const dataUrl = typeof reader.result === 'string' ? reader.result : '';
      const commaIndex = dataUrl.indexOf(',');
      if (commaIndex === -1) {
        setUploadError('No se pudo leer la imagen seleccionada.');
        return;
      }
      const base64 = dataUrl.slice(commaIndex + 1);
      setAttachment({
        base64,
        mimeType: file.type,
        dataUrl,
        fileName: file.name,
      });
    };
    reader.onerror = () => {
      setUploadError('Error al leer el archivo de imagen.');
    };
    reader.readAsDataURL(file);
  };

  const handleFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (file) {
      processImageFile(file);
    }
    e.target.value = '';
  };

  const handleDragOver = (e: React.DragEvent) => {
    e.preventDefault();
    e.stopPropagation();
    if (!isDragging) setIsDragging(true);
  };

  const handleDragLeave = (e: React.DragEvent) => {
    e.preventDefault();
    e.stopPropagation();
    setIsDragging(false);
  };

  const handleDrop = (e: React.DragEvent) => {
    e.preventDefault();
    e.stopPropagation();
    setIsDragging(false);
    const file = e.dataTransfer.files?.[0];
    if (file) {
      processImageFile(file);
    }
  };

  const layerModeBlocked =
    mode === 'layer' && (!activeLayer || activeLayer.locked);

  const canSend =
    !isGenerating &&
    !layerModeBlocked &&
    (prompt.trim().length > 0 || Boolean(attachment));

  const handleSubmit = async (e?: React.FormEvent) => {
    e?.preventDefault();
    if (!canSend) return;

    const textToSend =
      prompt.trim() ||
      'Analiza la imagen de referencia y modela esta pieza de construcción en 3D con capas organizadas.';
    const imageToSend = attachment;

    setPrompt('');
    setAttachment(null);
    setUploadError(null);

    await onSendPrompt(textToSend, imageToSend);
  };

  const handleKeyDown = (e: React.KeyboardEvent<HTMLTextAreaElement>) => {
    if (e.key === 'Enter' && !e.shiftKey) {
      e.preventDefault();
      void handleSubmit();
    }
  };

  const quickPrompts =
    mode === 'layer' ? QUICK_PROMPTS_LAYER : QUICK_PROMPTS_FULL;

  return (
    <aside className="flex h-full w-96 shrink-0 flex-col border-l border-slate-800 bg-slate-900/95">
      {/* Header */}
      <div className="border-b border-slate-800 px-4 py-3">
        <div className="flex items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <div className="flex h-7 w-7 items-center justify-center rounded-md bg-cyan-500/15 border border-cyan-500/30">
              <Sparkles className="h-4 w-4 text-cyan-400" />
            </div>
            <div>
              <h2 className="text-xs font-semibold uppercase tracking-wider text-slate-100">
                Agente IA Multimodal
              </h2>
              {providerLabel && (
                <p className="text-[11px] text-slate-400">{providerLabel}</p>
              )}
            </div>
          </div>
        </div>

        {/* Mode switcher */}
        <div className="mt-3 grid grid-cols-2 gap-1 rounded-lg border border-slate-800 bg-slate-950 p-1">
          <button
            type="button"
            onClick={() => onModeChange('full')}
            className={`rounded-md px-2.5 py-1.5 text-xs font-medium transition-colors ${
              mode === 'full'
                ? 'bg-amber-500 text-slate-950 shadow-sm'
                : 'text-slate-400 hover:text-slate-200'
            }`}
          >
            Pieza Completa
          </button>
          <button
            type="button"
            onClick={() => onModeChange('layer')}
            className={`rounded-md px-2.5 py-1.5 text-xs font-medium transition-colors ${
              mode === 'layer'
                ? 'bg-cyan-500 text-slate-950 shadow-sm'
                : 'text-slate-400 hover:text-slate-200'
            }`}
          >
            Solo Capa Activa
          </button>
        </div>

        {/* Layer context banner */}
        {mode === 'layer' && (
          <div className="mt-2.5">
            {!activeLayer ? (
              <div className="flex items-center gap-2 rounded-md border border-amber-500/40 bg-amber-500/10 px-2.5 py-1.5 text-[11px] text-amber-300">
                <AlertTriangle className="h-3.5 w-3.5 shrink-0" />
                <span>Selecciona o crea una capa en el panel izquierdo.</span>
              </div>
            ) : activeLayer.locked ? (
              <div className="flex items-center gap-2 rounded-md border border-amber-500/40 bg-amber-500/10 px-2.5 py-1.5 text-[11px] text-amber-300">
                <AlertTriangle className="h-3.5 w-3.5 shrink-0" />
                <span>
                  La capa <strong className="font-semibold">{activeLayer.name}</strong>{' '}
                  está bloqueada. Desbloquéala para editarla.
                </span>
              </div>
            ) : (
              <div className="flex items-center gap-2 rounded-md border border-cyan-500/30 bg-cyan-950/40 px-2.5 py-1.5 text-[11px] text-cyan-200">
                <Layers className="h-3.5 w-3.5 shrink-0 text-cyan-400" />
                <span
                  className="h-2.5 w-2.5 shrink-0 rounded-sm border border-white/20"
                  style={{ backgroundColor: activeLayer.color }}
                />
                <span className="truncate">
                  Capa objetivo:{' '}
                  <strong className="font-semibold text-white">
                    {activeLayer.name}
                  </strong>
                </span>
              </div>
            )}
          </div>
        )}
      </div>

      {/* Chat history */}
      <div
        ref={scrollRef}
        className="flex-1 overflow-y-auto px-3.5 py-3 space-y-3"
      >
        {messages.length === 0 ? (
          <div className="space-y-3 pt-2">
            <div className="rounded-xl border border-slate-800 bg-slate-950/70 p-3.5">
              <div className="flex items-center gap-2 text-xs font-semibold text-slate-200">
                <Bot className="h-4 w-4 text-cyan-400" />
                Asistente de Modelado Constructivo
              </div>
              <p className="mt-1.5 text-xs leading-relaxed text-slate-400">
                Describe dimensiones, materiales y elementos estructurales, o adjunta una
                fotografía/plano de referencia para generar el modelo 3D automáticamente.
              </p>
            </div>

            <div>
              <p className="mb-2 text-[11px] font-medium uppercase tracking-wider text-slate-500">
                Ejemplos rápidos
              </p>
              <div className="flex flex-col gap-1.5">
                {quickPrompts.map((chip) => (
                  <button
                    key={chip}
                    type="button"
                    onClick={() => setPrompt(chip)}
                    className="rounded-lg border border-slate-800 bg-slate-950/60 px-3 py-2 text-left text-xs text-slate-300 hover:border-amber-500/50 hover:bg-slate-800/70 hover:text-white transition-colors"
                  >
                    {chip}
                  </button>
                ))}
              </div>
            </div>
          </div>
        ) : (
          messages.map((msg) => {
            const isUser = msg.role === 'user';
            return (
              <div
                key={msg.id}
                className={`flex flex-col ${isUser ? 'items-end' : 'items-start'}`}
              >
                <div
                  className={`max-w-[90%] rounded-xl px-3 py-2.5 text-xs leading-relaxed shadow-sm ${
                    isUser
                      ? 'border border-amber-500/30 bg-amber-500/15 text-slate-100'
                      : 'border border-slate-800 bg-slate-950/90 text-slate-200'
                  }`}
                >
                  <div className="mb-1.5 flex items-center justify-between gap-2 text-[10px]">
                    <span className="flex items-center gap-1 font-semibold uppercase tracking-wider text-slate-400">
                      {isUser ? (
                        <>
                          <UserIcon className="h-3 w-3 text-amber-400" />
                          Tú
                        </>
                      ) : (
                        <>
                          <Bot className="h-3 w-3 text-cyan-400" />
                          Construct3D AI
                        </>
                      )}
                    </span>
                    <div className="flex items-center gap-1.5">
                      {msg.mode && (
                        <span
                          className={`rounded px-1.5 py-0.5 font-medium ${
                            msg.mode === 'layer'
                              ? 'bg-cyan-500/15 text-cyan-300'
                              : 'bg-slate-800 text-slate-300'
                          }`}
                        >
                          {msg.mode === 'layer' ? 'Solo capa' : 'Pieza completa'}
                        </span>
                      )}
                      {!isUser && msg.providerUsed && (
                        <span className="rounded bg-slate-800 px-1.5 py-0.5 font-mono text-[10px] text-cyan-300">
                          {msg.providerUsed}
                        </span>
                      )}
                    </div>
                  </div>

                  {msg.imageDataUrl && (
                    <div className="mb-2 overflow-hidden rounded-lg border border-slate-700/80 bg-slate-900">
                      <img
                        src={msg.imageDataUrl}
                        alt="Imagen de referencia"
                        className="max-h-36 w-full object-cover"
                      />
                    </div>
                  )}

                  <p className="whitespace-pre-wrap">{msg.content}</p>
                </div>
              </div>
            );
          })
        )}

        {isGenerating && (
          <div className="flex items-start">
            <div className="flex items-center gap-2.5 rounded-xl border border-cyan-500/30 bg-slate-950/90 px-3.5 py-2.5 text-xs text-cyan-200">
              <Loader2 className="h-4 w-4 animate-spin text-cyan-400" />
              <span>
                {mode === 'layer'
                  ? 'Modelando geometría para la capa activa...'
                  : 'Generando estructura 3D y capas constructivas...'}
              </span>
            </div>
          </div>
        )}
      </div>

      {/* Composer + Drag-and-drop image upload */}
      <form
        onSubmit={handleSubmit}
        onDragOver={handleDragOver}
        onDragLeave={handleDragLeave}
        onDrop={handleDrop}
        className={`relative border-t border-slate-800 bg-slate-950/90 p-3 transition-colors ${
          isDragging ? 'bg-cyan-950/40 ring-2 ring-inset ring-cyan-400/60' : ''
        }`}
      >
        {isDragging && (
          <div className="pointer-events-none absolute inset-0 z-10 flex items-center justify-center bg-slate-950/85 backdrop-blur-sm">
            <div className="flex flex-col items-center gap-1.5 text-cyan-300">
              <Upload className="h-6 w-6" />
              <span className="text-xs font-medium">
                Suelta la imagen de referencia aquí
              </span>
            </div>
          </div>
        )}

        {/* Quick prompt chips when chat has history and prompt is empty */}
        {messages.length > 0 && !prompt && !attachment && (
          <div className="mb-2 flex gap-1.5 overflow-x-auto pb-1">
            {quickPrompts.slice(0, 2).map((chip) => (
              <button
                key={chip}
                type="button"
                onClick={() => setPrompt(chip)}
                className="shrink-0 rounded-full border border-slate-800 bg-slate-900 px-2.5 py-1 text-[11px] text-slate-400 hover:border-amber-500/40 hover:text-slate-200 transition-colors"
              >
                {chip.length > 34 ? `${chip.slice(0, 34)}…` : chip}
              </button>
            ))}
          </div>
        )}

        {/* Attachment preview */}
        {attachment && (
          <div className="mb-2 flex items-center gap-2.5 rounded-lg border border-slate-700 bg-slate-900 p-2">
            <img
              src={attachment.dataUrl}
              alt={attachment.fileName}
              className="h-12 w-12 rounded object-cover border border-slate-700"
            />
            <div className="min-w-0 flex-1">
              <p className="truncate text-xs font-medium text-slate-200">
                {attachment.fileName}
              </p>
              <p className="text-[11px] text-cyan-400">Imagen de referencia lista</p>
            </div>
            <button
              type="button"
              onClick={() => setAttachment(null)}
              title="Quitar imagen"
              className="rounded-md p-1 text-slate-400 hover:bg-slate-800 hover:text-white transition-colors"
            >
              <X className="h-4 w-4" />
            </button>
          </div>
        )}

        {uploadError && (
          <p className="mb-2 text-[11px] text-rose-400">{uploadError}</p>
        )}

        <div className="rounded-xl border border-slate-800 bg-slate-900 focus-within:border-amber-500/60 transition-colors">
          <textarea
            rows={3}
            value={prompt}
            onChange={(e) => setPrompt(e.target.value)}
            onKeyDown={handleKeyDown}
            disabled={isGenerating}
            placeholder={
              mode === 'layer'
                ? 'Describe qué agregar o modificar en la capa activa...'
                : 'Describe la pieza constructiva en 3D o arrastra una imagen...'
            }
            className="w-full resize-none bg-transparent px-3 pt-2.5 pb-1 text-xs text-slate-100 placeholder:text-slate-500 outline-none disabled:opacity-60"
          />

          <div className="flex items-center justify-between px-2 pb-2 pt-1">
            <div className="flex items-center gap-1">
              <input
                ref={fileInputRef}
                type="file"
                accept="image/png,image/jpeg,image/webp"
                onChange={handleFileChange}
                className="hidden"
              />
              <button
                type="button"
                disabled={isGenerating}
                onClick={() => fileInputRef.current?.click()}
                title="Adjuntar imagen de referencia (PNG, JPG, WEBP)"
                className="flex items-center gap-1.5 rounded-md px-2 py-1 text-[11px] font-medium text-slate-400 hover:bg-slate-800 hover:text-cyan-300 disabled:opacity-50 transition-colors"
              >
                <ImagePlus className="h-4 w-4" />
                Referencia
              </button>
            </div>

            <button
              type="submit"
              disabled={!canSend}
              className="flex items-center gap-1.5 rounded-lg bg-amber-500 px-3 py-1.5 text-xs font-semibold text-slate-950 hover:bg-amber-400 disabled:opacity-40 disabled:cursor-not-allowed transition-colors"
            >
              {isGenerating ? (
                <>
                  <Loader2 className="h-3.5 w-3.5 animate-spin" />
                  Generando...
                </>
              ) : (
                <>
                  <Send className="h-3.5 w-3.5" />
                  Generar 3D
                </>
              )}
            </button>
          </div>
        </div>
      </form>
    </aside>
  );
};

export default AIChatPanel;
