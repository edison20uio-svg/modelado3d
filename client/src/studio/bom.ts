import * as THREE from 'three';
import type {
  ConstructionMaterial,
  GeometryPrimitive,
  ModelLayer,
  PrimitiveType,
} from '@shared/types';
import { getMaterialSpec } from './materials';

export type DimensionUnit = 'm' | 'cm' | 'mm';

/** Densidades realistas de materiales de construcción en kg/m³ */
export const MATERIAL_DENSITIES: Record<ConstructionMaterial, number> = {
  concrete: 2400,
  steel: 7850,
  rebar: 7850,
  brick: 1800,
  wood: 650,
  glass: 2500,
  aluminum: 2700,
  asphalt: 2300,
  insulation: 45,
};

export const PRIMITIVE_TYPE_LABELS: Record<PrimitiveType, string> = {
  box: 'Bloque / Prisma',
  cylinder: 'Cilindro',
  cone: 'Cono',
  sphere: 'Esfera',
  torus: 'Toroide / Anillo',
};

export interface BOMPrimitiveItem {
  id: string;
  code: string;
  name: string;
  type: PrimitiveType;
  typeLabel: string;
  material: ConstructionMaterial;
  materialLabel: string;
  materialColor: string;
  dimensionsText: string;
  boundingSize: [number, number, number];
  volumeM3: number;
  densityKgM3: number;
  weightKg: number;
}

export interface BOMLayerGroup {
  layerId: string;
  layerName: string;
  layerColor: string;
  visible: boolean;
  primitives: BOMPrimitiveItem[];
  layerVolumeM3: number;
  layerWeightKg: number;
}

export interface BOMMaterialSummary {
  material: ConstructionMaterial;
  materialLabel: string;
  color: string;
  densityKgM3: number;
  count: number;
  volumeM3: number;
  weightKg: number;
}

export interface BOMBounds {
  min: [number, number, number];
  max: [number, number, number];
  size: [number, number, number];
  hasGeometry: boolean;
}

export interface ProjectBOM {
  layers: BOMLayerGroup[];
  totalLayers: number;
  totalPrimitives: number;
  totalVolumeM3: number;
  totalWeightKg: number;
  materialSummary: BOMMaterialSummary[];
  overallBounds: BOMBounds;
}

export function safeDim(dims: number[] | undefined, index: number, fallback: number): number {
  const val = dims?.[index];
  if (typeof val !== 'number' || !Number.isFinite(val) || val <= 0) {
    return fallback;
  }
  return Math.max(0.005, val);
}

export function formatDimension(meters: number, unit: DimensionUnit): string {
  const safeVal = Number.isFinite(meters) ? meters : 0;
  switch (unit) {
    case 'cm':
      return `${(safeVal * 100).toFixed(1)} cm`;
    case 'mm':
      return `${Math.round(safeVal * 1000)} mm`;
    case 'm':
    default:
      return `${safeVal.toFixed(2)} m`;
  }
}

export function formatWeight(kg: number): string {
  if (!Number.isFinite(kg) || kg <= 0) return '0.0 kg';
  if (kg >= 1000) {
    return `${kg.toLocaleString('es-ES', {
      minimumFractionDigits: 1,
      maximumFractionDigits: 1,
    })} kg`;
  }
  return `${kg.toFixed(2)} kg`;
}

export function formatVolume(m3: number): string {
  if (!Number.isFinite(m3) || m3 <= 0) return '0.000 m³';
  if (m3 < 0.01) return `${m3.toFixed(4)} m³`;
  return `${m3.toFixed(3)} m³`;
}

export function estimatePrimitiveHalfExtents(
  p: GeometryPrimitive
): [number, number, number] {
  const d = p.dimensions || [];
  switch (p.type) {
    case 'box':
      return [safeDim(d, 0, 1) / 2, safeDim(d, 1, 1) / 2, safeDim(d, 2, 1) / 2];
    case 'cylinder': {
      const r = Math.max(safeDim(d, 0, 0.25), safeDim(d, 1, 0.25));
      const h = safeDim(d, 2, 1);
      return [r, h / 2, r];
    }
    case 'cone': {
      const r = safeDim(d, 0, 0.5);
      const h = safeDim(d, 1, 1);
      return [r, h / 2, r];
    }
    case 'sphere': {
      const r = safeDim(d, 0, 0.5);
      return [r, r, r];
    }
    case 'torus': {
      const r = safeDim(d, 0, 0.5);
      const tube = safeDim(d, 1, 0.1);
      return [r + tube, r + tube, tube];
    }
    default:
      return [0.5, 0.5, 0.5];
  }
}

export function computePrimitiveWorldBox(
  p: GeometryPrimitive,
  yOffset = 0
): THREE.Box3 {
  const [hx, hy, hz] = estimatePrimitiveHalfExtents(p);
  const pos = p.position || [0, 0, 0];
  const rot = p.rotation || [0, 0, 0];

  const euler = new THREE.Euler(rot[0] || 0, rot[1] || 0, rot[2] || 0);
  const quat = new THREE.Quaternion().setFromEuler(euler);
  const localBox = new THREE.Box3(
    new THREE.Vector3(-hx, -hy, -hz),
    new THREE.Vector3(hx, hy, hz)
  );
  const matrix = new THREE.Matrix4().compose(
    new THREE.Vector3(pos[0] || 0, (pos[1] || 0) + yOffset, pos[2] || 0),
    quat,
    new THREE.Vector3(1, 1, 1)
  );
  localBox.applyMatrix4(matrix);
  return localBox;
}

export function computePrimitiveVolume(p: GeometryPrimitive): number {
  const d = p.dimensions || [];
  switch (p.type) {
    case 'box': {
      const w = safeDim(d, 0, 1);
      const h = safeDim(d, 1, 1);
      const depth = safeDim(d, 2, 1);
      return w * h * depth;
    }
    case 'cylinder': {
      const rTop = safeDim(d, 0, 0.25);
      const rBot = safeDim(d, 1, 0.25);
      const h = safeDim(d, 2, 1);
      return ((Math.PI * h) / 3) * (rTop * rTop + rTop * rBot + rBot * rBot);
    }
    case 'cone': {
      const r = safeDim(d, 0, 0.5);
      const h = safeDim(d, 1, 1);
      return (Math.PI * r * r * h) / 3;
    }
    case 'sphere': {
      const r = safeDim(d, 0, 0.5);
      return (4 / 3) * Math.PI * r * r * r;
    }
    case 'torus': {
      const r = safeDim(d, 0, 0.5);
      const tube = safeDim(d, 1, 0.1);
      return 2 * Math.PI * Math.PI * r * tube * tube;
    }
    default:
      return 0;
  }
}

export function formatPrimitiveDimensions(
  p: GeometryPrimitive,
  unit: DimensionUnit
): string {
  const d = p.dimensions || [];
  switch (p.type) {
    case 'box': {
      const w = safeDim(d, 0, 1);
      const h = safeDim(d, 1, 1);
      const depth = safeDim(d, 2, 1);
      return `${formatDimension(w, unit)} × ${formatDimension(h, unit)} × ${formatDimension(depth, unit)}`;
    }
    case 'cylinder': {
      const rTop = safeDim(d, 0, 0.25);
      const rBot = safeDim(d, 1, 0.25);
      const h = safeDim(d, 2, 1);
      if (Math.abs(rTop - rBot) < 0.001) {
        return `Ø ${formatDimension(rBot * 2, unit)} × H ${formatDimension(h, unit)}`;
      }
      return `Ø ${formatDimension(rTop * 2, unit)}/${formatDimension(rBot * 2, unit)} × H ${formatDimension(h, unit)}`;
    }
    case 'cone': {
      const r = safeDim(d, 0, 0.5);
      const h = safeDim(d, 1, 1);
      return `Ø ${formatDimension(r * 2, unit)} × H ${formatDimension(h, unit)}`;
    }
    case 'sphere': {
      const r = safeDim(d, 0, 0.5);
      return `Ø ${formatDimension(r * 2, unit)}`;
    }
    case 'torus': {
      const r = safeDim(d, 0, 0.5);
      const tube = safeDim(d, 1, 0.1);
      return `Ø ${formatDimension(r * 2, unit)} (tubo Ø ${formatDimension(tube * 2, unit)})`;
    }
    default:
      return '—';
  }
}

export function getMaterialDensity(material: ConstructionMaterial | string): number {
  if (material in MATERIAL_DENSITIES) {
    return MATERIAL_DENSITIES[material as ConstructionMaterial];
  }
  return MATERIAL_DENSITIES.concrete;
}

export function computeProjectBOM(
  layers: ModelLayer[],
  unit: DimensionUnit = 'm'
): ProjectBOM {
  const sortedLayers = [...layers].sort((a, b) => a.order - b.order);
  const overallBox = new THREE.Box3();
  const materialMap = new Map<ConstructionMaterial, BOMMaterialSummary>();

  let totalPrimitives = 0;
  let totalVolumeM3 = 0;
  let totalWeightKg = 0;

  const bomLayers: BOMLayerGroup[] = sortedLayers.map((layer, layerIdx) => {
    let layerVolumeM3 = 0;
    let layerWeightKg = 0;

    const primitives: BOMPrimitiveItem[] = layer.primitives.map((primitive, primIdx) => {
      totalPrimitives += 1;

      const matKey: ConstructionMaterial =
        primitive.material in MATERIAL_DENSITIES ? primitive.material : 'concrete';
      const spec = getMaterialSpec(matKey);
      const densityKgM3 = getMaterialDensity(matKey);
      const volumeM3 = computePrimitiveVolume(primitive);
      const weightKg = volumeM3 * densityKgM3;

      const worldBox = computePrimitiveWorldBox(primitive, 0);
      overallBox.union(worldBox);

      const boxSize = new THREE.Vector3();
      worldBox.getSize(boxSize);

      layerVolumeM3 += volumeM3;
      layerWeightKg += weightKg;
      totalVolumeM3 += volumeM3;
      totalWeightKg += weightKg;

      const existingMat = materialMap.get(matKey);
      if (existingMat) {
        existingMat.count += 1;
        existingMat.volumeM3 += volumeM3;
        existingMat.weightKg += weightKg;
      } else {
        materialMap.set(matKey, {
          material: matKey,
          materialLabel: spec.label,
          color: spec.color,
          densityKgM3,
          count: 1,
          volumeM3,
          weightKg,
        });
      }

      return {
        id: primitive.id,
        code: `C${layerIdx + 1}-${String(primIdx + 1).padStart(2, '0')}`,
        name: primitive.name || `Pieza ${primIdx + 1}`,
        type: primitive.type,
        typeLabel: PRIMITIVE_TYPE_LABELS[primitive.type] || primitive.type,
        material: matKey,
        materialLabel: spec.label,
        materialColor: primitive.color || spec.color,
        dimensionsText: formatPrimitiveDimensions(primitive, unit),
        boundingSize: [boxSize.x, boxSize.y, boxSize.z],
        volumeM3,
        densityKgM3,
        weightKg,
      };
    });

    return {
      layerId: layer.id,
      layerName: layer.name,
      layerColor: layer.color,
      visible: layer.visible,
      primitives,
      layerVolumeM3,
      layerWeightKg,
    };
  });

  const hasGeometry = totalPrimitives > 0 && !overallBox.isEmpty();
  const overallSize = new THREE.Vector3();
  if (hasGeometry) {
    overallBox.getSize(overallSize);
  }

  const overallBounds: BOMBounds = hasGeometry
    ? {
        min: [overallBox.min.x, overallBox.min.y, overallBox.min.z],
        max: [overallBox.max.x, overallBox.max.y, overallBox.max.z],
        size: [overallSize.x, overallSize.y, overallSize.z],
        hasGeometry: true,
      }
    : {
        min: [0, 0, 0],
        max: [0, 0, 0],
        size: [0, 0, 0],
        hasGeometry: false,
      };

  const materialSummary = Array.from(materialMap.values()).sort(
    (a, b) => b.weightKg - a.weightKg
  );

  return {
    layers: bomLayers,
    totalLayers: bomLayers.length,
    totalPrimitives,
    totalVolumeM3,
    totalWeightKg,
    materialSummary,
    overallBounds,
  };
}

function escapeCsvField(value: string | number): string {
  const str = String(value);
  if (str.includes(',') || str.includes('"') || str.includes('\n')) {
    return `"${str.replace(/"/g, '""')}"`;
  }
  return str;
}

function sanitizeFilename(name: string): string {
  return (
    name
      .trim()
      .toLowerCase()
      .normalize('NFD')
      .replace(/[\u0300-\u036f]/g, '')
      .replace(/[^a-z0-9]+/g, '-')
      .replace(/^-+|-+$/g, '') || 'construct3d-pieza'
  );
}

export function exportBOMToCSV(
  projectName: string,
  layers: ModelLayer[],
  unit: DimensionUnit
): void {
  const bom = computeProjectBOM(layers, unit);

  const lines: string[] = [];
  lines.push(
    [
      'Capa',
      'Código',
      'Pieza',
      'Tipo',
      'Material',
      `Cotas (${unit})`,
      'Ancho (m)',
      'Alto (m)',
      'Profundidad (m)',
      'Volumen (m3)',
      'Densidad (kg/m3)',
      'Peso Estimado (kg)',
    ]
      .map(escapeCsvField)
      .join(',')
  );

  for (const layer of bom.layers) {
    for (const item of layer.primitives) {
      lines.push(
        [
          layer.layerName,
          item.code,
          item.name,
          item.typeLabel,
          item.materialLabel,
          item.dimensionsText,
          item.boundingSize[0].toFixed(3),
          item.boundingSize[1].toFixed(3),
          item.boundingSize[2].toFixed(3),
          item.volumeM3.toFixed(4),
          item.densityKgM3,
          item.weightKg.toFixed(2),
        ]
          .map(escapeCsvField)
          .join(',')
      );
    }
  }

  lines.push('');
  lines.push('RESUMEN POR MATERIAL');
  lines.push(
    ['Material', 'Piezas', 'Volumen Total (m3)', 'Densidad (kg/m3)', 'Peso Total (kg)']
      .map(escapeCsvField)
      .join(',')
  );

  for (const mat of bom.materialSummary) {
    lines.push(
      [
        mat.materialLabel,
        mat.count,
        mat.volumeM3.toFixed(4),
        mat.densityKgM3,
        mat.weightKg.toFixed(2),
      ]
        .map(escapeCsvField)
        .join(',')
    );
  }

  lines.push('');
  lines.push(
    [
      'TOTAL PROYECTO',
      `${bom.totalLayers} capas / ${bom.totalPrimitives} piezas`,
      '',
      '',
      '',
      `${formatDimension(bom.overallBounds.size[0], unit)} x ${formatDimension(bom.overallBounds.size[1], unit)} x ${formatDimension(bom.overallBounds.size[2], unit)}`,
      bom.overallBounds.size[0].toFixed(3),
      bom.overallBounds.size[1].toFixed(3),
      bom.overallBounds.size[2].toFixed(3),
      bom.totalVolumeM3.toFixed(4),
      '',
      bom.totalWeightKg.toFixed(2),
    ]
      .map(escapeCsvField)
      .join(',')
  );

  // UTF-8 BOM for seamless Excel accented character display
  const csvContent = `\uFEFF${lines.join('\r\n')}`;
  const blob = new Blob([csvContent], { type: 'text/csv;charset=utf-8;' });
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = `${sanitizeFilename(projectName)}-despiece.csv`;
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  URL.revokeObjectURL(url);
}
