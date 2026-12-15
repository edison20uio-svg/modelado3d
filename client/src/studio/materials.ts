import type { ConstructionMaterial } from '@shared/types';

export interface MaterialSpec {
  color: string;
  roughness: number;
  metalness: number;
  opacity: number;
  transparent: boolean;
  label: string;
}

export const CONSTRUCTION_MATERIALS: Record<ConstructionMaterial, MaterialSpec> = {
  concrete: {
    color: '#9ca3af',
    roughness: 0.9,
    metalness: 0.05,
    opacity: 1,
    transparent: false,
    label: 'Hormigón',
  },
  steel: {
    color: '#64748b',
    roughness: 0.32,
    metalness: 0.88,
    opacity: 1,
    transparent: false,
    label: 'Acero estructural',
  },
  rebar: {
    color: '#92400e',
    roughness: 0.55,
    metalness: 0.78,
    opacity: 1,
    transparent: false,
    label: 'Acero corrugado',
  },
  brick: {
    color: '#b4533c',
    roughness: 0.88,
    metalness: 0.04,
    opacity: 1,
    transparent: false,
    label: 'Ladrillo',
  },
  wood: {
    color: '#a16207',
    roughness: 0.78,
    metalness: 0.02,
    opacity: 1,
    transparent: false,
    label: 'Madera',
  },
  glass: {
    color: '#38bdf8',
    roughness: 0.08,
    metalness: 0.12,
    opacity: 0.38,
    transparent: true,
    label: 'Vidrio',
  },
  aluminum: {
    color: '#cbd5e1',
    roughness: 0.25,
    metalness: 0.92,
    opacity: 1,
    transparent: false,
    label: 'Aluminio',
  },
  asphalt: {
    color: '#334155',
    roughness: 0.95,
    metalness: 0.04,
    opacity: 1,
    transparent: false,
    label: 'Asfalto',
  },
  insulation: {
    color: '#f59e0b',
    roughness: 0.92,
    metalness: 0.0,
    opacity: 1,
    transparent: false,
    label: 'Aislante térmico',
  },
};

export function getMaterialSpec(material: ConstructionMaterial | string): MaterialSpec {
  if (material in CONSTRUCTION_MATERIALS) {
    return CONSTRUCTION_MATERIALS[material as ConstructionMaterial];
  }
  return CONSTRUCTION_MATERIALS.concrete;
}
