import React, { useEffect, useMemo } from 'react';
import {
  Box,
  Download,
  FileSpreadsheet,
  Layers,
  Maximize,
  Printer,
  Scale,
  X,
} from 'lucide-react';
import type { ModelLayer } from '@shared/types';
import {
  computeProjectBOM,
  exportBOMToCSV,
  formatDimension,
  formatVolume,
  formatWeight,
  type DimensionUnit,
} from './bom';

export interface DespieceModalProps {
  isOpen: boolean;
  onClose: () => void;
  projectName: string;
  layers: ModelLayer[];
  unit: DimensionUnit;
  onUnitChange: (unit: DimensionUnit) => void;
}

const UNIT_OPTIONS: DimensionUnit[] = ['m', 'cm', 'mm'];

export const DespieceModal: React.FC<DespieceModalProps> = ({
  isOpen,
  onClose,
  projectName,
  layers,
  unit,
  onUnitChange,
}) => {
  const bom = useMemo(() => computeProjectBOM(layers, unit), [layers, unit]);

  useEffect(() => {
    if (!isOpen) return;
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [isOpen, onClose]);

  if (!isOpen) return null;

  const overallDimsText = bom.overallBounds.hasGeometry
    ? `${formatDimension(bom.overallBounds.size[0], unit)} × ${formatDimension(
        bom.overallBounds.size[1],
        unit
      )} × ${formatDimension(bom.overallBounds.size[2], unit)}`
    : 'Sin geometría';

  const handleExportCSV = () => {
    exportBOMToCSV(projectName, layers, unit);
  };

  const handlePrint = () => {
    window.print();
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/80 p-3 sm:p-6 backdrop-blur-sm print:static print:bg-white print:p-0"
      onClick={onClose}
      role="dialog"
      aria-modal="true"
      aria-labelledby="despiece-modal-title"
    >
      <div
        className="flex max-h-[92vh] w-full max-w-6xl flex-col overflow-hidden rounded-xl border border-slate-800 bg-slate-900 text-slate-100 shadow-2xl print:max-h-none print:border-0 print:bg-white print:text-slate-900 print:shadow-none"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Modal Header */}
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-800 bg-slate-950/90 px-5 py-3.5 print:border-slate-300 print:bg-white">
          <div className="flex items-center gap-3 min-w-0">
            <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg border border-amber-500/30 bg-amber-500/15 text-amber-400 print:border-slate-300 print:bg-slate-100 print:text-slate-800">
              <FileSpreadsheet className="h-5 w-5" />
            </div>
            <div className="min-w-0">
              <h2
                id="despiece-modal-title"
                className="text-sm font-semibold tracking-tight text-white print:text-slate-900"
              >
                Despiece y Cuadro de Materiales (BOM)
              </h2>
              <p className="truncate text-xs text-slate-400 print:text-slate-600">
                Proyecto: <span className="font-medium text-cyan-400 print:text-slate-900">{projectName}</span>
              </p>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2 print:hidden">
            {/* Unit Selector */}
            <div className="flex items-center gap-0.5 rounded-lg border border-slate-800 bg-slate-900 p-0.5">
              <span className="px-2 text-[10px] font-semibold uppercase tracking-wider text-slate-400">
                Unidad
              </span>
              {UNIT_OPTIONS.map((u) => (
                <button
                  key={u}
                  type="button"
                  onClick={() => onUnitChange(u)}
                  className={`rounded-md px-2 py-1 font-mono text-[11px] font-semibold transition-colors ${
                    unit === u
                      ? 'bg-cyan-500 text-slate-950'
                      : 'text-slate-300 hover:bg-slate-800 hover:text-white'
                  }`}
                >
                  {u}
                </button>
              ))}
            </div>

            <button
              type="button"
              onClick={handleExportCSV}
              disabled={bom.totalPrimitives === 0}
              className="flex items-center gap-1.5 rounded-lg bg-amber-500 px-3 py-1.5 text-xs font-semibold text-slate-950 hover:bg-amber-400 disabled:opacity-40 transition-colors"
            >
              <Download className="h-3.5 w-3.5" />
              Exportar CSV (Excel)
            </button>

            <button
              type="button"
              onClick={handlePrint}
              disabled={bom.totalPrimitives === 0}
              className="flex items-center gap-1.5 rounded-lg border border-slate-700 bg-slate-800/80 px-3 py-1.5 text-xs font-medium text-slate-200 hover:border-cyan-500/50 hover:text-cyan-300 disabled:opacity-40 transition-colors"
            >
              <Printer className="h-3.5 w-3.5" />
              Imprimir Ficha
            </button>

            <button
              type="button"
              onClick={onClose}
              aria-label="Cerrar despiece"
              className="rounded-lg border border-slate-800 p-1.5 text-slate-400 hover:bg-slate-800 hover:text-white transition-colors"
            >
              <X className="h-4 w-4" />
            </button>
          </div>
        </div>

        {/* Scrollable Content */}
        <div className="flex-1 overflow-y-auto p-5 space-y-5 print:overflow-visible">
          {/* KPI Summary Cards */}
          <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-5">
            <div className="rounded-lg border border-slate-800 bg-slate-950/70 p-3 print:border-slate-300 print:bg-slate-50">
              <div className="flex items-center gap-1.5 text-[10px] font-semibold uppercase tracking-wider text-slate-400">
                <Layers className="h-3.5 w-3.5 text-cyan-400" />
                Total de Capas
              </div>
              <div className="mt-1.5 font-mono text-xl font-bold text-white print:text-slate-900">
                {bom.totalLayers}
              </div>
            </div>

            <div className="rounded-lg border border-slate-800 bg-slate-950/70 p-3 print:border-slate-300 print:bg-slate-50">
              <div className="flex items-center gap-1.5 text-[10px] font-semibold uppercase tracking-wider text-slate-400">
                <Box className="h-3.5 w-3.5 text-amber-400" />
                Total de Piezas
              </div>
              <div className="mt-1.5 font-mono text-xl font-bold text-amber-400 print:text-slate-900">
                {bom.totalPrimitives}
              </div>
            </div>

            <div className="rounded-lg border border-slate-800 bg-slate-950/70 p-3 print:border-slate-300 print:bg-slate-50">
              <div className="flex items-center gap-1.5 text-[10px] font-semibold uppercase tracking-wider text-slate-400">
                <Box className="h-3.5 w-3.5 text-cyan-400" />
                Volumen Total
              </div>
              <div className="mt-1.5 font-mono text-lg font-bold text-cyan-300 print:text-slate-900">
                {formatVolume(bom.totalVolumeM3)}
              </div>
            </div>

            <div className="rounded-lg border border-slate-800 bg-slate-950/70 p-3 print:border-slate-300 print:bg-slate-50">
              <div className="flex items-center gap-1.5 text-[10px] font-semibold uppercase tracking-wider text-slate-400">
                <Scale className="h-3.5 w-3.5 text-emerald-400" />
                Peso Estimado
              </div>
              <div className="mt-1.5 font-mono text-lg font-bold text-emerald-300 print:text-slate-900">
                {formatWeight(bom.totalWeightKg)}
              </div>
              {bom.totalWeightKg >= 1000 && (
                <div className="font-mono text-[10px] text-slate-400">
                  {(bom.totalWeightKg / 1000).toFixed(2)} toneladas
                </div>
              )}
            </div>

            <div className="col-span-2 sm:col-span-1 rounded-lg border border-slate-800 bg-slate-950/70 p-3 print:border-slate-300 print:bg-slate-50">
              <div className="flex items-center gap-1.5 text-[10px] font-semibold uppercase tracking-wider text-slate-400">
                <Maximize className="h-3.5 w-3.5 text-amber-400" />
                Dimensiones (An×Al×Pr)
              </div>
              <div className="mt-1.5 font-mono text-xs font-semibold leading-snug text-slate-100 print:text-slate-900">
                {overallDimsText}
              </div>
            </div>
          </div>

          {/* Material Breakdown Chips */}
          {bom.materialSummary.length > 0 && (
            <div className="space-y-2">
              <h3 className="text-[11px] font-semibold uppercase tracking-wider text-slate-400">
                Resumen por Material
              </h3>
              <div className="flex flex-wrap gap-2">
                {bom.materialSummary.map((mat) => (
                  <div
                    key={mat.material}
                    className="flex items-center gap-2 rounded-lg border border-slate-800 bg-slate-950/80 px-3 py-1.5 text-xs print:border-slate-300 print:bg-white"
                  >
                    <span
                      className="h-2.5 w-2.5 shrink-0 rounded-full border border-white/20"
                      style={{ backgroundColor: mat.color }}
                    />
                    <span className="font-medium text-slate-200 print:text-slate-900">
                      {mat.materialLabel}
                    </span>
                    <span className="text-[11px] text-slate-500">({mat.count})</span>
                    <span className="h-3 w-px bg-slate-800" />
                    <span className="font-mono text-[11px] text-cyan-300 print:text-slate-800">
                      {formatVolume(mat.volumeM3)}
                    </span>
                    <span className="text-slate-600">/</span>
                    <span className="font-mono text-[11px] text-amber-300 print:text-slate-800">
                      {formatWeight(mat.weightKg)}
                    </span>
                  </div>
                ))}
              </div>
            </div>
          )}

          {/* Grouped Table by Layer */}
          {bom.totalPrimitives === 0 ? (
            <div className="rounded-xl border border-dashed border-slate-800 bg-slate-950/50 py-12 text-center">
              <Box className="mx-auto h-8 w-8 text-slate-600" />
              <p className="mt-2 text-sm font-medium text-slate-300">
                No hay piezas generadas en este proyecto todavía
              </p>
              <p className="mt-1 text-xs text-slate-500">
                Utiliza el Agente IA para modelar una pieza constructiva y calcular su despiece automático.
              </p>
            </div>
          ) : (
            <div className="overflow-x-auto rounded-xl border border-slate-800 bg-slate-950/60 print:border-slate-300 print:bg-white">
              <table className="w-full border-collapse text-left text-xs">
                <thead>
                  <tr className="border-b border-slate-800 bg-slate-900/90 text-[10px] font-semibold uppercase tracking-wider text-slate-400 print:border-slate-300 print:bg-slate-100 print:text-slate-700">
                    <th className="px-3.5 py-2.5">Código</th>
                    <th className="px-3.5 py-2.5">Pieza</th>
                    <th className="px-3.5 py-2.5">Tipo</th>
                    <th className="px-3.5 py-2.5">Material</th>
                    <th className="px-3.5 py-2.5">Cotas ({unit})</th>
                    <th className="px-3.5 py-2.5 text-right">Volumen</th>
                    <th className="px-3.5 py-2.5 text-right">Peso</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-800/70 print:divide-slate-200">
                  {bom.layers.map((layer) => (
                    <React.Fragment key={layer.layerId}>
                      {/* Layer Group Header */}
                      <tr className="bg-slate-900/70 print:bg-slate-100">
                        <td colSpan={5} className="px-3.5 py-2">
                          <div className="flex items-center gap-2">
                            <span
                              className="h-2.5 w-2.5 shrink-0 rounded-sm"
                              style={{ backgroundColor: layer.layerColor }}
                            />
                            <span className="font-semibold text-slate-100 print:text-slate-900">
                              {layer.layerName}
                            </span>
                            <span className="rounded bg-slate-800 px-1.5 py-0.5 font-mono text-[10px] text-slate-400 print:bg-slate-200 print:text-slate-700">
                              {layer.primitives.length}{' '}
                              {layer.primitives.length === 1 ? 'pieza' : 'piezas'}
                            </span>
                            {!layer.visible && (
                              <span className="rounded border border-slate-700 px-1.5 py-0.5 text-[10px] text-slate-500">
                                Oculta en visor
                              </span>
                            )}
                          </div>
                        </td>
                        <td className="px-3.5 py-2 text-right font-mono text-[11px] font-semibold text-cyan-300 print:text-slate-800">
                          {formatVolume(layer.layerVolumeM3)}
                        </td>
                        <td className="px-3.5 py-2 text-right font-mono text-[11px] font-semibold text-amber-300 print:text-slate-800">
                          {formatWeight(layer.layerWeightKg)}
                        </td>
                      </tr>

                      {/* Layer Primitives */}
                      {layer.primitives.length === 0 ? (
                        <tr>
                          <td
                            colSpan={7}
                            className="px-6 py-2.5 text-[11px] italic text-slate-500"
                          >
                            Capa vacía (sin geometría)
                          </td>
                        </tr>
                      ) : (
                        layer.primitives.map((item) => (
                          <tr
                            key={item.id}
                            className="hover:bg-slate-900/50 transition-colors print:hover:bg-transparent"
                          >
                            <td className="px-3.5 py-2 font-mono font-semibold text-cyan-400 print:text-slate-800">
                              {item.code}
                            </td>
                            <td className="px-3.5 py-2 font-medium text-slate-200 print:text-slate-900">
                              {item.name}
                            </td>
                            <td className="px-3.5 py-2 text-slate-400 print:text-slate-700">
                              {item.typeLabel}
                            </td>
                            <td className="px-3.5 py-2">
                              <span className="inline-flex items-center gap-1.5 text-slate-300 print:text-slate-800">
                                <span
                                  className="h-2 w-2 rounded-full border border-white/20"
                                  style={{ backgroundColor: item.materialColor }}
                                />
                                {item.materialLabel}
                              </span>
                            </td>
                            <td className="px-3.5 py-2 font-mono text-[11px] text-slate-300 print:text-slate-800">
                              {item.dimensionsText}
                            </td>
                            <td className="px-3.5 py-2 text-right font-mono text-[11px] text-slate-300 print:text-slate-800">
                              {formatVolume(item.volumeM3)}
                            </td>
                            <td className="px-3.5 py-2 text-right font-mono text-[11px] font-medium text-slate-100 print:text-slate-900">
                              {formatWeight(item.weightKg)}
                            </td>
                          </tr>
                        ))
                      )}
                    </React.Fragment>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>

        {/* Footer */}
        <div className="flex flex-wrap items-center justify-between gap-2 border-t border-slate-800 bg-slate-950/90 px-5 py-2.5 text-[11px] text-slate-400 print:border-slate-300 print:bg-white print:text-slate-600">
          <span>
            Pesos estimados según densidades técnicas nominales (Hormigón 2400 kg/m³, Acero 7850 kg/m³, Ladrillo 1800 kg/m³, Madera 650 kg/m³).
          </span>
          <span className="font-mono text-slate-300 print:text-slate-800">
            Construct3D Studio · Ficha de Despiece
          </span>
        </div>
      </div>
    </div>
  );
};

export default DespieceModal;
