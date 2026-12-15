import React, { useMemo } from 'react';
import * as THREE from 'three';
import { Html, Line } from '@react-three/drei';
import type { ModelLayer } from '@shared/types';
import {
  computePrimitiveWorldBox,
  formatDimension,
  type DimensionUnit,
} from './bom';

export const EXPLODE_LAYER_STEP_M = 0.9;

export interface Dimensions3DProps {
  visibleLayers: ModelLayer[];
  activeLayerId: string | null;
  explodeFactor: number;
  unit: DimensionUnit;
  showLayerDimensions?: boolean;
  isBlueprint?: boolean;
}

type Vec3 = [number, number, number];

interface CADDimensionSegmentProps {
  start: Vec3;
  end: Vec3;
  extA?: [Vec3, Vec3];
  extB?: [Vec3, Vec3];
  tickVector: Vec3;
  label: string;
  color: string;
  extColor?: string;
  badgeVariant: 'overall' | 'layer' | 'blueprint';
  lineWidth?: number;
}

const CADDimensionSegment: React.FC<CADDimensionSegmentProps> = ({
  start,
  end,
  extA,
  extB,
  tickVector,
  label,
  color,
  extColor,
  badgeVariant,
  lineWidth = 1.5,
}) => {
  const midpoint: Vec3 = [
    (start[0] + end[0]) / 2,
    (start[1] + end[1]) / 2,
    (start[2] + end[2]) / 2,
  ];

  const tickStartA: Vec3 = [
    start[0] - tickVector[0],
    start[1] - tickVector[1],
    start[2] - tickVector[2],
  ];
  const tickStartB: Vec3 = [
    start[0] + tickVector[0],
    start[1] + tickVector[1],
    start[2] + tickVector[2],
  ];
  const tickEndA: Vec3 = [
    end[0] - tickVector[0],
    end[1] - tickVector[1],
    end[2] - tickVector[2],
  ];
  const tickEndB: Vec3 = [
    end[0] + tickVector[0],
    end[1] + tickVector[1],
    end[2] + tickVector[2],
  ];

  const badgeClasses =
    badgeVariant === 'layer'
      ? 'border-cyan-400/60 bg-slate-950/90 text-cyan-300 shadow-[0_0_12px_rgba(34,211,238,0.22)]'
      : badgeVariant === 'blueprint'
      ? 'border-sky-300/70 bg-[#041429]/95 text-sky-100 shadow-lg'
      : 'border-amber-500/50 bg-slate-950/90 text-amber-300 shadow-lg';

  return (
    <group>
      {/* Main dimension line */}
      <Line points={[start, end]} color={color} lineWidth={lineWidth} />

      {/* Tick marks at both ends */}
      <Line points={[tickStartA, tickStartB]} color={color} lineWidth={lineWidth + 0.4} />
      <Line points={[tickEndA, tickEndB]} color={color} lineWidth={lineWidth + 0.4} />

      {/* Extension lines */}
      {extA && (
        <Line
          points={extA}
          color={extColor || color}
          lineWidth={1}
          transparent
          opacity={0.55}
        />
      )}
      {extB && (
        <Line
          points={extB}
          color={extColor || color}
          lineWidth={1}
          transparent
          opacity={0.55}
        />
      )}

      {/* Floating CAD measurement badge */}
      <Html
        position={midpoint}
        center
        zIndexRange={[10, 0]}
        style={{ pointerEvents: 'none' }}
      >
        <div
          className={`pointer-events-none select-none whitespace-nowrap rounded border px-1.5 py-0.5 font-mono text-[10px] font-semibold tracking-tight backdrop-blur-sm ${badgeClasses}`}
        >
          {label}
        </div>
      </Html>
    </group>
  );
};

interface ComputedBox {
  min: Vec3;
  max: Vec3;
  size: Vec3;
}

function box3ToComputed(box: THREE.Box3): ComputedBox | null {
  if (box.isEmpty()) return null;
  const size = new THREE.Vector3();
  box.getSize(size);
  return {
    min: [box.min.x, box.min.y, box.min.z],
    max: [box.max.x, box.max.y, box.max.z],
    size: [size.x, size.y, size.z],
  };
}

export const Dimensions3D: React.FC<Dimensions3DProps> = ({
  visibleLayers,
  activeLayerId,
  explodeFactor,
  unit,
  showLayerDimensions = true,
  isBlueprint = false,
}) => {
  const { overallBox, activeLayerBox, activeLayerName } = useMemo(() => {
    const totalBox = new THREE.Box3();
    let layerBox: THREE.Box3 | null = null;
    let foundLayerName = '';

    visibleLayers.forEach((layer, layerIndex) => {
      const yOffset = layerIndex * explodeFactor * EXPLODE_LAYER_STEP_M;
      const isTarget = layer.id === activeLayerId;

      if (isTarget) {
        layerBox = new THREE.Box3();
        foundLayerName = layer.name;
      }

      for (const primitive of layer.primitives) {
        const pBox = computePrimitiveWorldBox(primitive, yOffset);
        totalBox.union(pBox);
        if (isTarget && layerBox) {
          layerBox.union(pBox);
        }
      }
    });

    const overall = box3ToComputed(totalBox);
    const active = layerBox ? box3ToComputed(layerBox) : null;

    return {
      overallBox: overall,
      activeLayerBox: active,
      activeLayerName: foundLayerName,
    };
  }, [visibleLayers, activeLayerId, explodeFactor]);

  if (!overallBox) return null;

  const [minX, minY, minZ] = overallBox.min;
  const [maxX, maxY, maxZ] = overallBox.max;
  const [width, height, depth] = overallBox.size;

  const maxSpan = Math.max(width, height, depth, 1);
  const offset = Math.min(Math.max(maxSpan * 0.14, 0.28), 0.9);
  const tick = Math.min(Math.max(maxSpan * 0.025, 0.045), 0.12);

  const mainColor = isBlueprint ? '#7dd3fc' : '#f59e0b';
  const mainExtColor = isBlueprint ? '#38bdf8' : '#fbbf24';
  const mainVariant = isBlueprint ? 'blueprint' : 'overall';

  // Show active layer callouts when multiple layers are visible or bounds differ from overall
  const shouldRenderActiveLayer =
    showLayerDimensions &&
    activeLayerBox !== null &&
    (visibleLayers.length > 1 ||
      Math.abs(activeLayerBox.size[0] - width) > 0.02 ||
      Math.abs(activeLayerBox.size[1] - height) > 0.02 ||
      Math.abs(activeLayerBox.size[2] - depth) > 0.02);

  const layerOffset = Math.min(Math.max(maxSpan * 0.08, 0.16), 0.42);
  const layerTick = Math.min(Math.max(maxSpan * 0.018, 0.035), 0.09);

  return (
    <group name="Construct3DDimensions">
      {/* Overall Width (X) along front ground edge */}
      {width > 0.005 && (
        <CADDimensionSegment
          start={[minX, minY, maxZ + offset]}
          end={[maxX, minY, maxZ + offset]}
          extA={[
            [minX, minY, maxZ],
            [minX, minY, maxZ + offset + tick],
          ]}
          extB={[
            [maxX, minY, maxZ],
            [maxX, minY, maxZ + offset + tick],
          ]}
          tickVector={[0, 0, tick]}
          label={`Ancho: ${formatDimension(width, unit)}`}
          color={mainColor}
          extColor={mainExtColor}
          badgeVariant={mainVariant}
        />
      )}

      {/* Overall Depth (Z) along right ground edge */}
      {depth > 0.005 && (
        <CADDimensionSegment
          start={[maxX + offset, minY, minZ]}
          end={[maxX + offset, minY, maxZ]}
          extA={[
            [maxX, minY, minZ],
            [maxX + offset + tick, minY, minZ],
          ]}
          extB={[
            [maxX, minY, maxZ],
            [maxX + offset + tick, minY, maxZ],
          ]}
          tickVector={[tick, 0, 0]}
          label={`Prof: ${formatDimension(depth, unit)}`}
          color={mainColor}
          extColor={mainExtColor}
          badgeVariant={mainVariant}
        />
      )}

      {/* Overall Height (Y) along left vertical edge */}
      {height > 0.005 && (
        <CADDimensionSegment
          start={[minX - offset, minY, maxZ]}
          end={[minX - offset, maxY, maxZ]}
          extA={[
            [minX, minY, maxZ],
            [minX - offset - tick, minY, maxZ],
          ]}
          extB={[
            [minX, maxY, maxZ],
            [minX - offset - tick, maxY, maxZ],
          ]}
          tickVector={[tick, 0, 0]}
          label={`Alto: ${formatDimension(height, unit)}`}
          color={mainColor}
          extColor={mainExtColor}
          badgeVariant={mainVariant}
        />
      )}

      {/* Active Layer Cyan Callout Dimensions */}
      {shouldRenderActiveLayer && activeLayerBox && (
        <group name="ActiveLayerDimensions">
          {activeLayerBox.size[0] > 0.005 && (
            <CADDimensionSegment
              start={[
                activeLayerBox.min[0],
                activeLayerBox.max[1] + layerOffset,
                activeLayerBox.min[2],
              ]}
              end={[
                activeLayerBox.max[0],
                activeLayerBox.max[1] + layerOffset,
                activeLayerBox.min[2],
              ]}
              extA={[
                [activeLayerBox.min[0], activeLayerBox.max[1], activeLayerBox.min[2]],
                [
                  activeLayerBox.min[0],
                  activeLayerBox.max[1] + layerOffset + layerTick,
                  activeLayerBox.min[2],
                ],
              ]}
              extB={[
                [activeLayerBox.max[0], activeLayerBox.max[1], activeLayerBox.min[2]],
                [
                  activeLayerBox.max[0],
                  activeLayerBox.max[1] + layerOffset + layerTick,
                  activeLayerBox.min[2],
                ],
              ]}
              tickVector={[0, layerTick, 0]}
              label={`${activeLayerName ? `${activeLayerName} · ` : ''}An: ${formatDimension(
                activeLayerBox.size[0],
                unit
              )}`}
              color="#22d3ee"
              extColor="#06b6d4"
              badgeVariant="layer"
              lineWidth={1.3}
            />
          )}

          {activeLayerBox.size[1] > 0.005 && (
            <CADDimensionSegment
              start={[
                activeLayerBox.max[0] + layerOffset,
                activeLayerBox.min[1],
                activeLayerBox.min[2],
              ]}
              end={[
                activeLayerBox.max[0] + layerOffset,
                activeLayerBox.max[1],
                activeLayerBox.min[2],
              ]}
              extA={[
                [activeLayerBox.max[0], activeLayerBox.min[1], activeLayerBox.min[2]],
                [
                  activeLayerBox.max[0] + layerOffset + layerTick,
                  activeLayerBox.min[1],
                  activeLayerBox.min[2],
                ],
              ]}
              extB={[
                [activeLayerBox.max[0], activeLayerBox.max[1], activeLayerBox.min[2]],
                [
                  activeLayerBox.max[0] + layerOffset + layerTick,
                  activeLayerBox.max[1],
                  activeLayerBox.min[2],
                ],
              ]}
              tickVector={[layerTick, 0, 0]}
              label={`Al: ${formatDimension(activeLayerBox.size[1], unit)}`}
              color="#22d3ee"
              extColor="#06b6d4"
              badgeVariant="layer"
              lineWidth={1.3}
            />
          )}

          {activeLayerBox.size[2] > 0.005 && (
            <CADDimensionSegment
              start={[
                activeLayerBox.min[0] - layerOffset,
                activeLayerBox.max[1],
                activeLayerBox.min[2],
              ]}
              end={[
                activeLayerBox.min[0] - layerOffset,
                activeLayerBox.max[1],
                activeLayerBox.max[2],
              ]}
              extA={[
                [activeLayerBox.min[0], activeLayerBox.max[1], activeLayerBox.min[2]],
                [
                  activeLayerBox.min[0] - layerOffset - layerTick,
                  activeLayerBox.max[1],
                  activeLayerBox.min[2],
                ],
              ]}
              extB={[
                [activeLayerBox.min[0], activeLayerBox.max[1], activeLayerBox.max[2]],
                [
                  activeLayerBox.min[0] - layerOffset - layerTick,
                  activeLayerBox.max[1],
                  activeLayerBox.max[2],
                ],
              ]}
              tickVector={[layerTick, 0, 0]}
              label={`Pr: ${formatDimension(activeLayerBox.size[2], unit)}`}
              color="#22d3ee"
              extColor="#06b6d4"
              badgeVariant="layer"
              lineWidth={1.3}
            />
          )}
        </group>
      )}
    </group>
  );
};

export default Dimensions3D;
