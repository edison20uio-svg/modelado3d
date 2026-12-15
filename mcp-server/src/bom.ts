import type {
  ConstructionMaterial,
  GeometryPrimitive,
  ModelLayer,
  PrimitiveType,
} from '../../shared/types.js';

/** Densidades aproximadas de materiales de construcción en kg/m³ */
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

export const MATERIAL_LABELS: Record<ConstructionMaterial, string> = {
  concrete: 'Concreto / Hormigón',
  steel: 'Acero Estructural',
  rebar: 'Acero de Refuerzo (Varilla)',
  brick: 'Ladrillo / Albañilería',
  wood: 'Madera Estructural',
  glass: 'Vidrio Templado',
  aluminum: 'Aluminio',
  asphalt: 'Asfalto',
  insulation: 'Aislamiento Térmico',
};

export interface Dimensions3D {
  width: number;
  height: number;
  depth: number;
}

export interface BoundingBox3D {
  min: [number, number, number];
  max: [number, number, number];
}

export interface PrimitiveBOMItem {
  id: string;
  name: string;
  type: PrimitiveType;
  material: ConstructionMaterial;
  materialLabel: string;
  dimensionsM: Dimensions3D;
  dimensionsCm: Dimensions3D;
  rawDimensions: number[];
  position: [number, number, number];
  rotation: [number, number, number];
  volumeM3: number;
  weightKg: number;
  boundingBox: BoundingBox3D;
}

export interface LayerBOM {
  layerId: string;
  layerName: string;
  description: string;
  visible: boolean;
  primitiveCount: number;
  totalVolumeM3: number;
  totalWeightKg: number;
  dimensionsM: Dimensions3D;
  boundingBox: BoundingBox3D;
  items: PrimitiveBOMItem[];
}

export interface MaterialSummaryItem {
  material: ConstructionMaterial;
  materialLabel: string;
  densityKgM3: number;
  pieceCount: number;
  totalVolumeM3: number;
  totalWeightKg: number;
}

export interface OverallDimensions {
  widthM: number;
  heightM: number;
  depthM: number;
  widthCm: number;
  heightCm: number;
  depthCm: number;
}

export interface ProjectBOM {
  layerCount: number;
  totalPrimitives: number;
  overallDimensions: OverallDimensions;
  boundingBox: BoundingBox3D;
  totalVolumeM3: number;
  totalWeightKg: number;
  materials: MaterialSummaryItem[];
  layers: LayerBOM[];
}

function round(value: number, decimals = 4): number {
  const factor = 10 ** decimals;
  return Math.round((value + Number.EPSILON) * factor) / factor;
}

function safePositive(value: unknown, fallback: number): number {
  const num = typeof value === 'number' && Number.isFinite(value) ? Math.abs(value) : fallback;
  return num > 0 ? num : fallback;
}

/**
 * Rota un punto local usando ángulos de Euler en orden XYZ (estándar de Three.js).
 */
function rotatePointEulerXYZ(
  x: number,
  y: number,
  z: number,
  rx: number,
  ry: number,
  rz: number,
): [number, number, number] {
  // Rotación X
  const cx = Math.cos(rx);
  const sx = Math.sin(rx);
  const y1 = y * cx - z * sx;
  const z1 = y * sx + z * cx;
  const x1 = x;

  // Rotación Y
  const cy = Math.cos(ry);
  const sy = Math.sin(ry);
  const x2 = x1 * cy + z1 * sy;
  const z2 = -x1 * sy + z1 * cy;
  const y2 = y1;

  // Rotación Z
  const cz = Math.cos(rz);
  const sz = Math.sin(rz);
  const x3 = x2 * cz - y2 * sz;
  const y3 = x2 * sz + y2 * cz;
  const z3 = z2;

  return [x3, y3, z3];
}

function computePrimitiveLocalMetrics(primitive: GeometryPrimitive): {
  halfExtents: [number, number, number];
  volumeM3: number;
  localDimensionsM: Dimensions3D;
} {
  const dims = Array.isArray(primitive.dimensions) ? primitive.dimensions : [];

  switch (primitive.type) {
    case 'box': {
      const w = safePositive(dims[0], 1);
      const h = safePositive(dims[1], 1);
      const d = safePositive(dims[2], 1);
      return {
        halfExtents: [w / 2, h / 2, d / 2],
        volumeM3: w * h * d,
        localDimensionsM: { width: w, height: h, depth: d },
      };
    }

    case 'cylinder': {
      const rTop = safePositive(dims[0], 0.25);
      const rBottom = safePositive(dims[1], rTop);
      const h = safePositive(dims[2], 1);
      const rMax = Math.max(rTop, rBottom);
      const volume = ((Math.PI * h) / 3) * (rTop * rTop + rTop * rBottom + rBottom * rBottom);
      return {
        halfExtents: [rMax, h / 2, rMax],
        volumeM3: volume,
        localDimensionsM: { width: rMax * 2, height: h, depth: rMax * 2 },
      };
    }

    case 'cone': {
      const r = safePositive(dims[0], 0.3);
      const h = safePositive(dims[1], 1);
      const volume = (Math.PI * r * r * h) / 3;
      return {
        halfExtents: [r, h / 2, r],
        volumeM3: volume,
        localDimensionsM: { width: r * 2, height: h, depth: r * 2 },
      };
    }

    case 'sphere': {
      const r = safePositive(dims[0], 0.3);
      const volume = (4 / 3) * Math.PI * r * r * r;
      return {
        halfExtents: [r, r, r],
        volumeM3: volume,
        localDimensionsM: { width: r * 2, height: r * 2, depth: r * 2 },
      };
    }

    case 'torus': {
      const majorR = safePositive(dims[0], 0.5);
      const tubeR = safePositive(dims[1], 0.1);
      const volume = 2 * Math.PI * Math.PI * majorR * tubeR * tubeR;
      const outer = majorR + tubeR;
      return {
        halfExtents: [outer, outer, tubeR],
        volumeM3: volume,
        localDimensionsM: { width: outer * 2, height: outer * 2, depth: tubeR * 2 },
      };
    }

    default: {
      const w = safePositive(dims[0], 1);
      const h = safePositive(dims[1], 1);
      const d = safePositive(dims[2], 1);
      return {
        halfExtents: [w / 2, h / 2, d / 2],
        volumeM3: w * h * d,
        localDimensionsM: { width: w, height: h, depth: d },
      };
    }
  }
}

function computeWorldBoundingBox(
  halfExtents: [number, number, number],
  position: [number, number, number],
  rotation: [number, number, number],
): BoundingBox3D {
  const [hx, hy, hz] = halfExtents;
  const [px, py, pz] = position;
  const [rx, ry, rz] = rotation;

  let minX = Infinity;
  let minY = Infinity;
  let minZ = Infinity;
  let maxX = -Infinity;
  let maxY = -Infinity;
  let maxZ = -Infinity;

  const signs = [-1, 1] as const;
  for (const sx of signs) {
    for (const sy of signs) {
      for (const sz of signs) {
        const [rxp, ryp, rzp] = rotatePointEulerXYZ(sx * hx, sy * hy, sz * hz, rx, ry, rz);
        const wx = px + rxp;
        const wy = py + ryp;
        const wz = pz + rzp;
        if (wx < minX) minX = wx;
        if (wy < minY) minY = wy;
        if (wz < minZ) minZ = wz;
        if (wx > maxX) maxX = wx;
        if (wy > maxY) maxY = wy;
        if (wz > maxZ) maxZ = wz;
      }
    }
  }

  return {
    min: [round(minX, 4), round(minY, 4), round(minZ, 4)],
    max: [round(maxX, 4), round(maxY, 4), round(maxZ, 4)],
  };
}

function emptyBoundingBox(): BoundingBox3D {
  return {
    min: [0, 0, 0],
    max: [0, 0, 0],
  };
}

function mergeBoundingBoxes(boxes: BoundingBox3D[]): BoundingBox3D {
  if (boxes.length === 0) return emptyBoundingBox();

  let minX = Infinity;
  let minY = Infinity;
  let minZ = Infinity;
  let maxX = -Infinity;
  let maxY = -Infinity;
  let maxZ = -Infinity;

  for (const box of boxes) {
    if (box.min[0] < minX) minX = box.min[0];
    if (box.min[1] < minY) minY = box.min[1];
    if (box.min[2] < minZ) minZ = box.min[2];
    if (box.max[0] > maxX) maxX = box.max[0];
    if (box.max[1] > maxY) maxY = box.max[1];
    if (box.max[2] > maxZ) maxZ = box.max[2];
  }

  return {
    min: [round(minX, 4), round(minY, 4), round(minZ, 4)],
    max: [round(maxX, 4), round(maxY, 4), round(maxZ, 4)],
  };
}

function dimensionsFromBoundingBox(bbox: BoundingBox3D): Dimensions3D {
  return {
    width: round(Math.max(0, bbox.max[0] - bbox.min[0]), 4),
    height: round(Math.max(0, bbox.max[1] - bbox.min[1]), 4),
    depth: round(Math.max(0, bbox.max[2] - bbox.min[2]), 4),
  };
}

/**
 * Calcula el despiece completo (BOM), cotas y envolvente 3D de un conjunto de capas.
 */
export function calculateProjectBOM(layers: ModelLayer[]): ProjectBOM {
  const safeLayers = Array.isArray(layers) ? layers : [];
  const materialAccumulator = new Map<
    ConstructionMaterial,
    { pieceCount: number; volumeM3: number; weightKg: number }
  >();

  const layerBOMs: LayerBOM[] = [];
  const allBoxes: BoundingBox3D[] = [];
  let totalPrimitives = 0;
  let totalVolumeM3 = 0;
  let totalWeightKg = 0;

  for (const layer of safeLayers) {
    const primitives = Array.isArray(layer.primitives) ? layer.primitives : [];
    const items: PrimitiveBOMItem[] = [];
    const layerBoxes: BoundingBox3D[] = [];
    let layerVolume = 0;
    let layerWeight = 0;

    for (const prim of primitives) {
      const material: ConstructionMaterial =
        prim.material in MATERIAL_DENSITIES ? prim.material : 'concrete';
      const density = MATERIAL_DENSITIES[material];

      const position: [number, number, number] = [
        Number(prim.position?.[0] ?? 0),
        Number(prim.position?.[1] ?? 0),
        Number(prim.position?.[2] ?? 0),
      ];
      const rotation: [number, number, number] = [
        Number(prim.rotation?.[0] ?? 0),
        Number(prim.rotation?.[1] ?? 0),
        Number(prim.rotation?.[2] ?? 0),
      ];

      const { halfExtents, volumeM3, localDimensionsM } = computePrimitiveLocalMetrics(prim);
      const weightKg = volumeM3 * density;
      const bbox = computeWorldBoundingBox(halfExtents, position, rotation);

      const dimsM: Dimensions3D = {
        width: round(localDimensionsM.width, 4),
        height: round(localDimensionsM.height, 4),
        depth: round(localDimensionsM.depth, 4),
      };
      const dimsCm: Dimensions3D = {
        width: round(localDimensionsM.width * 100, 2),
        height: round(localDimensionsM.height * 100, 2),
        depth: round(localDimensionsM.depth * 100, 2),
      };

      items.push({
        id: prim.id,
        name: prim.name,
        type: prim.type,
        material,
        materialLabel: MATERIAL_LABELS[material],
        dimensionsM: dimsM,
        dimensionsCm: dimsCm,
        rawDimensions: Array.isArray(prim.dimensions) ? prim.dimensions : [],
        position,
        rotation,
        volumeM3: round(volumeM3, 5),
        weightKg: round(weightKg, 2),
        boundingBox: bbox,
      });

      layerBoxes.push(bbox);
      allBoxes.push(bbox);
      layerVolume += volumeM3;
      layerWeight += weightKg;
      totalPrimitives += 1;

      const existingMat = materialAccumulator.get(material);
      if (existingMat) {
        existingMat.pieceCount += 1;
        existingMat.volumeM3 += volumeM3;
        existingMat.weightKg += weightKg;
      } else {
        materialAccumulator.set(material, {
          pieceCount: 1,
          volumeM3,
          weightKg,
        });
      }
    }

    const layerBBox = mergeBoundingBoxes(layerBoxes);
    const layerDimsM = dimensionsFromBoundingBox(layerBBox);

    layerBOMs.push({
      layerId: layer.id,
      layerName: layer.name,
      description: layer.description ?? '',
      visible: layer.visible ?? true,
      primitiveCount: items.length,
      totalVolumeM3: round(layerVolume, 5),
      totalWeightKg: round(layerWeight, 2),
      dimensionsM: layerDimsM,
      boundingBox: layerBBox,
      items,
    });

    totalVolumeM3 += layerVolume;
    totalWeightKg += layerWeight;
  }

  const overallBBox = mergeBoundingBoxes(allBoxes);
  const overallDimsM = dimensionsFromBoundingBox(overallBBox);

  const materials: MaterialSummaryItem[] = Array.from(materialAccumulator.entries())
    .map(([material, stats]) => ({
      material,
      materialLabel: MATERIAL_LABELS[material],
      densityKgM3: MATERIAL_DENSITIES[material],
      pieceCount: stats.pieceCount,
      totalVolumeM3: round(stats.volumeM3, 5),
      totalWeightKg: round(stats.weightKg, 2),
    }))
    .sort((a, b) => b.totalWeightKg - a.totalWeightKg);

  return {
    layerCount: layerBOMs.length,
    totalPrimitives,
    overallDimensions: {
      widthM: overallDimsM.width,
      heightM: overallDimsM.height,
      depthM: overallDimsM.depth,
      widthCm: round(overallDimsM.width * 100, 2),
      heightCm: round(overallDimsM.height * 100, 2),
      depthCm: round(overallDimsM.depth * 100, 2),
    },
    boundingBox: overallBBox,
    totalVolumeM3: round(totalVolumeM3, 5),
    totalWeightKg: round(totalWeightKg, 2),
    materials,
    layers: layerBOMs,
  };
}

/**
 * Devuelve únicamente las cotas generales (bounding box y dimensiones) de un modelo.
 */
export function computeOverallDimensions(layers: ModelLayer[]): {
  overallDimensions: OverallDimensions;
  boundingBox: BoundingBox3D;
} {
  const bom = calculateProjectBOM(layers);
  return {
    overallDimensions: bom.overallDimensions,
    boundingBox: bom.boundingBox,
  };
}
