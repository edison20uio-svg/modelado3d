import React, {
  forwardRef,
  useCallback,
  useEffect,
  useImperativeHandle,
  useMemo,
  useRef,
  useState,
} from 'react';
import * as THREE from 'three';
import { Canvas, useThree } from '@react-three/fiber';
import {
  ContactShadows,
  Edges,
  Environment,
  GizmoHelper,
  GizmoViewport,
  Grid,
  Html,
  Lightformer,
  Line,
  OrbitControls,
} from '@react-three/drei';
import {
  Box,
  Compass,
  Grid3X3,
  Layers,
  Maximize2,
  Sparkles,
} from 'lucide-react';
import type { GeometryPrimitive, ModelLayer } from '@shared/types';
import { getMaterialSpec } from './materials';
import {
  computePrimitiveWorldBox,
  formatDimension,
  safeDim,
  type DimensionUnit,
} from './bom';
import { Dimensions3D, EXPLODE_LAYER_STEP_M } from './Dimensions3D';

export type CameraPreset = 'isometric' | 'top' | 'front' | 'side';
export type RenderPreset = 'cad' | 'studio' | 'exterior' | 'blueprint';

export interface Viewport3DHandle {
  captureRenderPng: (filename?: string) => boolean;
}

export interface Viewport3DProps {
  layers: ModelLayer[];
  activeLayerId: string | null;
  isolatedLayerId: string | null;
  renderPreset?: RenderPreset;
  explodeFactor?: number;
  showDimensions?: boolean;
  dimensionUnit?: DimensionUnit;
  onSceneGroupReady?: (group: THREE.Group | null) => void;
  onSelectLayer?: (layerId: string) => void;
}

interface BoundsInfo {
  width: number;
  height: number;
  depth: number;
  center: [number, number, number];
  radius: number;
  primitiveCount: number;
  hasGeometry: boolean;
}

function sanitizePngFilename(name: string): string {
  return (
    name
      .trim()
      .toLowerCase()
      .normalize('NFD')
      .replace(/[\u0300-\u036f]/g, '')
      .replace(/[^a-z0-9]+/g, '-')
      .replace(/^-+|-+$/g, '') || 'construct3d-render'
  );
}

function computeVisibleBounds(layers: ModelLayer[]): BoundsInfo {
  const box = new THREE.Box3();
  let primitiveCount = 0;

  for (const layer of layers) {
    for (const primitive of layer.primitives) {
      primitiveCount += 1;
      const pBox = computePrimitiveWorldBox(primitive, 0);
      box.union(pBox);
    }
  }

  if (primitiveCount === 0 || box.isEmpty()) {
    return {
      width: 0,
      height: 0,
      depth: 0,
      center: [0, 0.75, 0],
      radius: 3,
      primitiveCount: 0,
      hasGeometry: false,
    };
  }

  const size = new THREE.Vector3();
  const center = new THREE.Vector3();
  box.getSize(size);
  box.getCenter(center);

  const sphere = new THREE.Sphere();
  box.getBoundingSphere(sphere);

  return {
    width: size.x,
    height: size.y,
    depth: size.z,
    center: [center.x, center.y, center.z],
    radius: Math.max(sphere.radius, 1.2),
    primitiveCount,
    hasGeometry: true,
  };
}

interface PrimitiveMeshProps {
  primitive: GeometryPrimitive;
  isActiveLayer: boolean;
  highlightActive: boolean;
  globalWireframe: boolean;
  isBlueprint: boolean;
  onSelect: () => void;
}

const PrimitiveMesh: React.FC<PrimitiveMeshProps> = ({
  primitive,
  isActiveLayer,
  highlightActive,
  globalWireframe,
  isBlueprint,
  onSelect,
}) => {
  const spec = getMaterialSpec(primitive.material);
  const color = isBlueprint ? '#0b3b66' : primitive.color || spec.color;
  const opacity = isBlueprint
    ? 0.62
    : typeof primitive.opacity === 'number'
    ? primitive.opacity
    : spec.opacity;
  const transparent = isBlueprint || spec.transparent || opacity < 1;
  const wireframe = globalWireframe || Boolean(primitive.wireframe);
  const dims = primitive.dimensions || [];

  const renderGeometry = () => {
    switch (primitive.type) {
      case 'box':
        return (
          <boxGeometry
            args={[safeDim(dims, 0, 1), safeDim(dims, 1, 1), safeDim(dims, 2, 1)]}
          />
        );
      case 'cylinder':
        return (
          <cylinderGeometry
            args={[
              safeDim(dims, 0, 0.25),
              safeDim(dims, 1, 0.25),
              safeDim(dims, 2, 1),
              28,
            ]}
          />
        );
      case 'cone':
        return (
          <coneGeometry args={[safeDim(dims, 0, 0.5), safeDim(dims, 1, 1), 28]} />
        );
      case 'sphere':
        return <sphereGeometry args={[safeDim(dims, 0, 0.5), 24, 24]} />;
      case 'torus':
        return (
          <torusGeometry
            args={[safeDim(dims, 0, 0.5), safeDim(dims, 1, 0.1), 16, 36]}
          />
        );
      default:
        return <boxGeometry args={[1, 1, 1]} />;
    }
  };

  const emissiveColor = isBlueprint
    ? isActiveLayer && highlightActive
      ? '#38bdf8'
      : '#075985'
    : isActiveLayer && highlightActive
    ? '#f59e0b'
    : '#000000';

  const emissiveIntensity = isBlueprint
    ? isActiveLayer && highlightActive
      ? 0.42
      : 0.2
    : isActiveLayer && highlightActive
    ? 0.16
    : 0;

  return (
    <mesh
      name={primitive.name || primitive.id}
      position={primitive.position || [0, 0, 0]}
      rotation={primitive.rotation || [0, 0, 0]}
      castShadow={!isBlueprint}
      receiveShadow={!isBlueprint}
      onClick={(e) => {
        e.stopPropagation();
        onSelect();
      }}
    >
      {renderGeometry()}
      <meshStandardMaterial
        color={color}
        roughness={isBlueprint ? 0.5 : spec.roughness}
        metalness={isBlueprint ? 0.15 : spec.metalness}
        opacity={opacity}
        transparent={transparent}
        wireframe={wireframe}
        emissive={emissiveColor}
        emissiveIntensity={emissiveIntensity}
      />
      {isBlueprint && !wireframe && (
        <Edges
          scale={1.002}
          threshold={18}
          color={isActiveLayer && highlightActive ? '#bae6fd' : '#38bdf8'}
        />
      )}
    </mesh>
  );
};

interface ExplodedGuidesProps {
  visibleLayers: ModelLayer[];
  activeLayerId: string | null;
  explodeFactor: number;
  isBlueprint: boolean;
}

const ExplodedGuides: React.FC<ExplodedGuidesProps> = ({
  visibleLayers,
  activeLayerId,
  explodeFactor,
  isBlueprint,
}) => {
  const layerMeta = useMemo(() => {
    return visibleLayers
      .map((layer, index) => {
        if (layer.primitives.length === 0) return null;
        const yOffset = index * explodeFactor * EXPLODE_LAYER_STEP_M;
        const box = new THREE.Box3();
        for (const p of layer.primitives) {
          box.union(computePrimitiveWorldBox(p, yOffset));
        }
        if (box.isEmpty()) return null;
        const center = new THREE.Vector3();
        box.getCenter(center);
        return {
          layer,
          index,
          center: [center.x, center.y, center.z] as [number, number, number],
          rightAnchor: [box.max.x, center.y, center.z] as [number, number, number],
          tagPos: [box.max.x + 0.55, center.y, center.z] as [number, number, number],
          minY: box.min.y,
          maxY: box.max.y,
        };
      })
      .filter((item): item is NonNullable<typeof item> => item !== null);
  }, [visibleLayers, explodeFactor]);

  if (layerMeta.length <= 1) return null;

  const first = layerMeta[0];
  const last = layerMeta[layerMeta.length - 1];
  const guideColor = isBlueprint ? '#38bdf8' : '#94a3b8';

  return (
    <group name="ExplodedViewGuides">
      {/* Vertical dashed axis connecting exploded layers */}
      <Line
        points={[
          [first.center[0], first.minY, first.center[2]],
          [last.center[0], last.maxY, last.center[2]],
        ]}
        color={guideColor}
        lineWidth={1.2}
        dashed
        dashSize={0.14}
        gapSize={0.1}
        transparent
        opacity={0.65}
      />

      {/* Per-layer leader line and callout tag */}
      {layerMeta.map((item) => {
        const isActive = item.layer.id === activeLayerId;
        return (
          <group key={item.layer.id}>
            <Line
              points={[item.rightAnchor, item.tagPos]}
              color={isActive ? '#22d3ee' : item.layer.color || guideColor}
              lineWidth={1.1}
              dashed
              dashSize={0.08}
              gapSize={0.06}
              transparent
              opacity={0.75}
            />
            <Html
              position={item.tagPos}
              center
              zIndexRange={[8, 0]}
              style={{ pointerEvents: 'none' }}
            >
              <div
                className={`pointer-events-none select-none whitespace-nowrap rounded-md border px-2 py-0.5 text-[10px] font-medium backdrop-blur-sm shadow-md flex items-center gap-1.5 ${
                  isActive
                    ? 'border-cyan-400/70 bg-slate-950/90 text-cyan-200'
                    : 'border-slate-700/80 bg-slate-900/90 text-slate-200'
                }`}
              >
                <span
                  className="h-2 w-2 rounded-full shrink-0"
                  style={{ backgroundColor: item.layer.color }}
                />
                <span className="font-mono text-[9px] text-slate-400">
                  C{item.index + 1}
                </span>
                <span className="max-w-[130px] truncate">{item.layer.name}</span>
              </div>
            </Html>
          </group>
        );
      })}
    </group>
  );
};

interface CameraRigProps {
  preset: CameraPreset;
  presetTrigger: number;
  bounds: BoundsInfo;
  controlsRef: React.RefObject<React.ComponentRef<typeof OrbitControls> | null>;
}

const CameraRig: React.FC<CameraRigProps> = ({
  preset,
  presetTrigger,
  bounds,
  controlsRef,
}) => {
  const { camera } = useThree();

  useEffect(() => {
    const [cx, cy, cz] = bounds.center;
    const dist = Math.max(bounds.radius * 2.5, 4.2);

    const targetPos = new THREE.Vector3(cx, cy, cz);
    const camPos = new THREE.Vector3();

    switch (preset) {
      case 'top':
        camPos.set(cx + 0.01, cy + dist * 1.45, cz + 0.01);
        break;
      case 'front':
        camPos.set(cx, cy + dist * 0.15, cz + dist * 1.35);
        break;
      case 'side':
        camPos.set(cx + dist * 1.35, cy + dist * 0.15, cz);
        break;
      case 'isometric':
      default:
        camPos.set(cx + dist * 0.95, cy + dist * 0.72, cz + dist * 0.95);
        break;
    }

    camera.position.copy(camPos);
    camera.lookAt(targetPos);
    camera.updateProjectionMatrix();

    if (controlsRef.current) {
      controlsRef.current.target.copy(targetPos);
      controlsRef.current.update();
    }
  }, [preset, presetTrigger, camera, controlsRef, bounds.center, bounds.radius]);

  return null;
};

interface RenderCaptureBridgeProps {
  captureFnRef: React.MutableRefObject<((filename?: string) => boolean) | null>;
  renderPreset: RenderPreset;
}

const RenderCaptureBridge: React.FC<RenderCaptureBridgeProps> = ({
  captureFnRef,
  renderPreset,
}) => {
  const { gl, scene, camera } = useThree();

  useEffect(() => {
    captureFnRef.current = (filename?: string) => {
      try {
        gl.render(scene, camera);
        const dataUrl = gl.domElement.toDataURL('image/png');
        const link = document.createElement('a');
        const baseName = sanitizePngFilename(filename || 'construct3d-pieza');
        link.href = dataUrl;
        link.download = `${baseName}-render-${renderPreset}.png`;
        document.body.appendChild(link);
        link.click();
        document.body.removeChild(link);
        return true;
      } catch {
        return false;
      }
    };
    return () => {
      captureFnRef.current = null;
    };
  }, [gl, scene, camera, captureFnRef, renderPreset]);

  return null;
};

interface RenderEnvironmentProps {
  renderPreset: RenderPreset;
}

const RenderEnvironment: React.FC<RenderEnvironmentProps> = ({ renderPreset }) => {
  switch (renderPreset) {
    case 'studio':
      return (
        <>
          <color attach="background" args={['#18202c']} />
          <fog attach="fog" args={['#18202c', 32, 85]} />
          <ambientLight intensity={0.55} color="#f8fafc" />
          <hemisphereLight args={['#fff7ed', '#1e293b', 0.65]} />
          {/* Warm studio key light */}
          <directionalLight
            position={[9, 15, 9]}
            intensity={1.75}
            color="#fff7ed"
            castShadow
            shadow-mapSize={[2048, 2048]}
            shadow-camera-near={0.5}
            shadow-camera-far={50}
            shadow-camera-left={-12}
            shadow-camera-right={12}
            shadow-camera-top={12}
            shadow-camera-bottom={-12}
            shadow-bias={-0.0004}
          />
          {/* Cool studio rim light */}
          <directionalLight position={[-10, 7, -9]} intensity={0.85} color="#7dd3fc" />
          <Environment resolution={256}>
            <group rotation={[-Math.PI / 3, 0, 1]}>
              <Lightformer
                form="rect"
                intensity={3.2}
                rotation-x={Math.PI / 2}
                position={[0, 6, -7]}
                scale={[12, 12, 1]}
                color="#fffbeb"
              />
              <Lightformer
                form="rect"
                intensity={2.4}
                rotation-y={Math.PI / 2}
                position={[-9, 4, 0]}
                scale={[14, 5, 1]}
                color="#bae6fd"
              />
              <Lightformer
                form="rect"
                intensity={2.2}
                rotation-y={-Math.PI / 2}
                position={[9, 4, 0]}
                scale={[14, 5, 1]}
                color="#fef3c7"
              />
              <Lightformer
                form="ring"
                intensity={1.5}
                rotation-x={Math.PI / 2}
                position={[0, 10, 0]}
                scale={[8, 8, 1]}
                color="#ffffff"
              />
            </group>
          </Environment>
        </>
      );

    case 'exterior':
      return (
        <>
          <color attach="background" args={['#1e293b']} />
          <fog attach="fog" args={['#1e293b', 34, 95]} />
          <ambientLight intensity={0.48} color="#e0f2fe" />
          <hemisphereLight args={['#bae6fd', '#475569', 0.95]} />
          {/* Warm architectural daylight sun */}
          <directionalLight
            position={[14, 18, 8]}
            intensity={1.95}
            color="#fef3c7"
            castShadow
            shadow-mapSize={[2048, 2048]}
            shadow-camera-near={0.5}
            shadow-camera-far={60}
            shadow-camera-left={-14}
            shadow-camera-right={14}
            shadow-camera-top={14}
            shadow-camera-bottom={-14}
            shadow-bias={-0.0004}
          />
          <directionalLight position={[-10, 6, -10]} intensity={0.45} color="#93c5fd" />
          <Environment resolution={256}>
            <group rotation={[-Math.PI / 4, 0, 0.6]}>
              <Lightformer
                form="circle"
                intensity={3.5}
                position={[10, 12, 6]}
                scale={[6, 6, 1]}
                color="#fef08a"
              />
              <Lightformer
                form="rect"
                intensity={1.8}
                rotation-x={Math.PI / 2}
                position={[0, 8, 0]}
                scale={[20, 20, 1]}
                color="#e0f2fe"
              />
            </group>
          </Environment>
        </>
      );

    case 'blueprint':
      return (
        <>
          <color attach="background" args={['#071a33']} />
          <fog attach="fog" args={['#071a33', 32, 85]} />
          <ambientLight intensity={0.85} color="#7dd3fc" />
          <hemisphereLight args={['#bae6fd', '#082f49', 0.75]} />
          <directionalLight position={[10, 14, 10]} intensity={0.9} color="#e0f2fe" />
        </>
      );

    case 'cad':
    default:
      return (
        <>
          <color attach="background" args={['#090d16']} />
          <fog attach="fog" args={['#090d16', 28, 75]} />
          <ambientLight intensity={0.45} />
          <hemisphereLight args={['#e2e8f0', '#1e293b', 0.55]} />
          <directionalLight
            position={[10, 14, 10]}
            intensity={1.35}
            castShadow
            shadow-mapSize={[2048, 2048]}
            shadow-camera-near={0.5}
            shadow-camera-far={50}
            shadow-camera-left={-12}
            shadow-camera-right={12}
            shadow-camera-top={12}
            shadow-camera-bottom={-12}
            shadow-bias={-0.0004}
          />
          <directionalLight position={[-8, 6, -8]} intensity={0.4} color="#38bdf8" />
          <Environment resolution={256}>
            <group rotation={[-Math.PI / 3, 0, 1]}>
              <Lightformer
                form="rect"
                intensity={2}
                rotation-x={Math.PI / 2}
                position={[0, 5, -9]}
                scale={[10, 10, 1]}
                color="#f8fafc"
              />
              <Lightformer
                form="rect"
                intensity={1.5}
                rotation-y={Math.PI / 2}
                position={[-8, 3, 0]}
                scale={[12, 4, 1]}
                color="#bae6fd"
              />
              <Lightformer
                form="rect"
                intensity={1.2}
                rotation-y={-Math.PI / 2}
                position={[8, 3, 0]}
                scale={[12, 4, 1]}
                color="#fde68a"
              />
            </group>
          </Environment>
        </>
      );
  }
};

interface SceneContentProps {
  visibleLayers: ModelLayer[];
  activeLayerId: string | null;
  highlightActive: boolean;
  globalWireframe: boolean;
  showGrid: boolean;
  preset: CameraPreset;
  presetTrigger: number;
  renderPreset: RenderPreset;
  explodeFactor: number;
  showDimensions: boolean;
  dimensionUnit: DimensionUnit;
  bounds: BoundsInfo;
  captureFnRef: React.MutableRefObject<((filename?: string) => boolean) | null>;
  onSceneGroupReady?: (group: THREE.Group | null) => void;
  onSelectLayer?: (layerId: string) => void;
}

const SceneContent: React.FC<SceneContentProps> = ({
  visibleLayers,
  activeLayerId,
  highlightActive,
  globalWireframe,
  showGrid,
  preset,
  presetTrigger,
  renderPreset,
  explodeFactor,
  showDimensions,
  dimensionUnit,
  bounds,
  captureFnRef,
  onSceneGroupReady,
  onSelectLayer,
}) => {
  const modelGroupRef = useRef<THREE.Group | null>(null);
  const controlsRef = useRef<React.ComponentRef<typeof OrbitControls> | null>(null);
  const isBlueprint = renderPreset === 'blueprint';

  useEffect(() => {
    onSceneGroupReady?.(modelGroupRef.current);
    return () => {
      onSceneGroupReady?.(null);
    };
  }, [onSceneGroupReady]);

  const gridCellColor = isBlueprint
    ? '#0c4a6e'
    : renderPreset === 'studio'
    ? '#2b3648'
    : '#1e293b';
  const gridSectionColor = isBlueprint
    ? '#0284c7'
    : renderPreset === 'studio'
    ? '#475569'
    : '#334155';

  return (
    <>
      <RenderEnvironment renderPreset={renderPreset} />
      <RenderCaptureBridge captureFnRef={captureFnRef} renderPreset={renderPreset} />

      <group ref={modelGroupRef} name="Construct3DModel">
        {visibleLayers.map((layer, layerIndex) => {
          const yOffset = layerIndex * explodeFactor * EXPLODE_LAYER_STEP_M;
          return (
            <group key={layer.id} name={layer.name} position={[0, yOffset, 0]}>
              {layer.primitives.map((primitive) => (
                <PrimitiveMesh
                  key={primitive.id}
                  primitive={primitive}
                  isActiveLayer={layer.id === activeLayerId}
                  highlightActive={highlightActive}
                  globalWireframe={globalWireframe}
                  isBlueprint={isBlueprint}
                  onSelect={() => onSelectLayer?.(layer.id)}
                />
              ))}
            </group>
          );
        })}
      </group>

      {explodeFactor > 0.02 && (
        <ExplodedGuides
          visibleLayers={visibleLayers}
          activeLayerId={activeLayerId}
          explodeFactor={explodeFactor}
          isBlueprint={isBlueprint}
        />
      )}

      {showDimensions && bounds.hasGeometry && (
        <Dimensions3D
          visibleLayers={visibleLayers}
          activeLayerId={activeLayerId}
          explodeFactor={explodeFactor}
          unit={dimensionUnit}
          showLayerDimensions
          isBlueprint={isBlueprint}
        />
      )}

      {showGrid && (
        <Grid
          position={[0, -0.002, 0]}
          args={[30, 30]}
          cellSize={0.5}
          cellThickness={0.6}
          cellColor={gridCellColor}
          sectionSize={2}
          sectionThickness={1.1}
          sectionColor={gridSectionColor}
          fadeDistance={36}
          fadeStrength={1.2}
          infiniteGrid
        />
      )}

      {!isBlueprint && (
        <ContactShadows
          position={[0, -0.001, 0]}
          opacity={renderPreset === 'studio' ? 0.62 : renderPreset === 'exterior' ? 0.5 : 0.45}
          scale={22}
          blur={renderPreset === 'studio' ? 1.8 : 2.2}
          far={8}
          color="#020617"
        />
      )}

      <OrbitControls
        ref={controlsRef}
        makeDefault
        enableDamping
        dampingFactor={0.08}
        minDistance={0.6}
        maxDistance={60}
        maxPolarAngle={Math.PI / 1.92}
      />

      <CameraRig
        preset={preset}
        presetTrigger={presetTrigger}
        bounds={bounds}
        controlsRef={controlsRef}
      />

      <GizmoHelper alignment="bottom-right" margin={[64, 64]}>
        <GizmoViewport
          axisColors={['#f43f5e', '#22c55e', '#38bdf8']}
          labelColor="#f8fafc"
        />
      </GizmoHelper>
    </>
  );
};

const PRESET_OPTIONS: Array<{ id: CameraPreset; label: string }> = [
  { id: 'isometric', label: 'Isométrica' },
  { id: 'top', label: 'Superior' },
  { id: 'front', label: 'Frontal' },
  { id: 'side', label: 'Lateral' },
];

const RENDER_PRESET_LABELS: Record<RenderPreset, string> = {
  cad: 'CAD Técnico',
  studio: 'Estudio',
  exterior: 'Exterior',
  blueprint: 'Blueprint',
};

export const Viewport3D = forwardRef<Viewport3DHandle, Viewport3DProps>(
  (
    {
      layers,
      activeLayerId,
      isolatedLayerId,
      renderPreset = 'cad',
      explodeFactor = 0,
      showDimensions = false,
      dimensionUnit = 'm',
      onSceneGroupReady,
      onSelectLayer,
    },
    ref
  ) => {
    const [preset, setPreset] = useState<CameraPreset>('isometric');
    const [presetTrigger, setPresetTrigger] = useState(0);
    const [wireframe, setWireframe] = useState(false);
    const [showGrid, setShowGrid] = useState(true);
    const [highlightActive, setHighlightActive] = useState(true);

    const captureFnRef = useRef<((filename?: string) => boolean) | null>(null);

    const captureRenderPng = useCallback((filename?: string) => {
      if (!captureFnRef.current) return false;
      return captureFnRef.current(filename);
    }, []);

    useImperativeHandle(
      ref,
      () => ({
        captureRenderPng,
      }),
      [captureRenderPng]
    );

    const visibleLayers = useMemo(() => {
      const sorted = [...layers].sort((a, b) => a.order - b.order);
      if (isolatedLayerId) {
        return sorted.filter((layer) => layer.id === isolatedLayerId);
      }
      return sorted.filter((layer) => layer.visible);
    }, [layers, isolatedLayerId]);

    const bounds = useMemo(() => computeVisibleBounds(visibleLayers), [visibleLayers]);

    const handleSelectPreset = (nextPreset: CameraPreset) => {
      setPreset(nextPreset);
      setPresetTrigger((n) => n + 1);
    };

    return (
      <div className="relative flex-1 h-full w-full bg-slate-950 overflow-hidden select-none">
        <Canvas
          shadows
          dpr={[1, 2]}
          camera={{ position: [6, 4.5, 6], fov: 42, near: 0.05, far: 150 }}
          gl={{
            preserveDrawingBuffer: true,
            antialias: true,
            toneMapping: THREE.ACESFilmicToneMapping,
          }}
        >
          <SceneContent
            visibleLayers={visibleLayers}
            activeLayerId={activeLayerId}
            highlightActive={highlightActive}
            globalWireframe={wireframe}
            showGrid={showGrid}
            preset={preset}
            presetTrigger={presetTrigger}
            renderPreset={renderPreset}
            explodeFactor={explodeFactor}
            showDimensions={showDimensions}
            dimensionUnit={dimensionUnit}
            bounds={bounds}
            captureFnRef={captureFnRef}
            onSceneGroupReady={onSceneGroupReady}
            onSelectLayer={onSelectLayer}
          />
        </Canvas>

        {/* Top HUD: Camera presets & Display toggles */}
        <div className="pointer-events-none absolute top-3 left-3 right-3 flex flex-wrap items-center justify-between gap-2">
          <div className="pointer-events-auto flex items-center gap-1 rounded-lg border border-slate-800 bg-slate-900/85 p-1 backdrop-blur-md shadow-lg">
            <span className="flex items-center gap-1.5 px-2 text-[11px] font-medium uppercase tracking-wider text-slate-400">
              <Compass className="h-3.5 w-3.5 text-cyan-400" />
              Vista
            </span>
            {PRESET_OPTIONS.map((option) => (
              <button
                key={option.id}
                type="button"
                onClick={() => handleSelectPreset(option.id)}
                className={`rounded-md px-2.5 py-1 text-xs font-medium transition-colors ${
                  preset === option.id
                    ? 'bg-amber-500 text-slate-950 shadow-sm'
                    : 'text-slate-300 hover:bg-slate-800 hover:text-white'
                }`}
              >
                {option.label}
              </button>
            ))}
          </div>

          <div className="pointer-events-auto flex items-center gap-1.5 rounded-lg border border-slate-800 bg-slate-900/85 p-1 backdrop-blur-md shadow-lg">
            <button
              type="button"
              onClick={() => setWireframe((w) => !w)}
              title="Alternar modo alámbrico"
              className={`flex items-center gap-1.5 rounded-md px-2.5 py-1 text-xs font-medium transition-colors ${
                wireframe
                  ? 'bg-cyan-500/20 text-cyan-300 border border-cyan-500/40'
                  : 'text-slate-300 hover:bg-slate-800 hover:text-white'
              }`}
            >
              <Box className="h-3.5 w-3.5" />
              Alámbrico
            </button>
            <button
              type="button"
              onClick={() => setShowGrid((g) => !g)}
              title="Mostrar u ocultar cuadrícula"
              className={`flex items-center gap-1.5 rounded-md px-2.5 py-1 text-xs font-medium transition-colors ${
                showGrid
                  ? 'bg-slate-800 text-slate-100'
                  : 'text-slate-400 hover:bg-slate-800 hover:text-white'
              }`}
            >
              <Grid3X3 className="h-3.5 w-3.5" />
              Grilla
            </button>
            <button
              type="button"
              onClick={() => setHighlightActive((h) => !h)}
              title="Resaltar capa activa"
              className={`flex items-center gap-1.5 rounded-md px-2.5 py-1 text-xs font-medium transition-colors ${
                highlightActive
                  ? 'bg-amber-500/20 text-amber-300 border border-amber-500/40'
                  : 'text-slate-400 hover:bg-slate-800 hover:text-white'
              }`}
            >
              <Layers className="h-3.5 w-3.5" />
              Resaltar
            </button>
            <button
              type="button"
              onClick={() => handleSelectPreset(preset)}
              title="Reencuadrar modelo"
              className="flex items-center justify-center rounded-md p-1.5 text-slate-300 hover:bg-slate-800 hover:text-white transition-colors"
            >
              <Maximize2 className="h-3.5 w-3.5" />
            </button>
          </div>
        </div>

        {/* Empty state overlay */}
        {!bounds.hasGeometry && (
          <div className="pointer-events-none absolute inset-0 flex items-center justify-center p-6">
            <div className="max-w-sm rounded-xl border border-slate-800 bg-slate-900/80 px-6 py-5 text-center backdrop-blur-md shadow-2xl">
              <div className="mx-auto mb-3 flex h-11 w-11 items-center justify-center rounded-lg bg-amber-500/15 border border-amber-500/30">
                <Sparkles className="h-5 w-5 text-amber-400" />
              </div>
              <h3 className="text-sm font-semibold text-slate-100">
                Lienzo 3D listo para modelar
              </h3>
              <p className="mt-1.5 text-xs leading-relaxed text-slate-400">
                Describe una pieza de construcción o sube un plano/boceto en el panel del{' '}
                <span className="text-cyan-400 font-medium">Agente IA</span> para generar su
                geometría por capas.
              </p>
            </div>
          </div>
        )}

        {/* Bottom-left HUD: Bounding box dimensions & stats */}
        <div className="pointer-events-none absolute bottom-3 left-3 flex flex-col gap-1.5">
          <div className="flex flex-wrap items-center gap-1.5">
            {isolatedLayerId && (
              <div className="inline-flex w-fit items-center gap-1.5 rounded-md border border-cyan-500/40 bg-cyan-950/80 px-2.5 py-1 text-[11px] font-medium text-cyan-300 backdrop-blur-md">
                <Layers className="h-3 w-3" />
                Capa aislada en vista
              </div>
            )}
            {explodeFactor > 0.02 && (
              <div className="inline-flex w-fit items-center gap-1.5 rounded-md border border-amber-500/40 bg-amber-950/80 px-2.5 py-1 text-[11px] font-medium text-amber-300 backdrop-blur-md">
                Despiece 3D: {Math.round(explodeFactor * 100)}%
              </div>
            )}
            {renderPreset !== 'cad' && (
              <div className="inline-flex w-fit items-center gap-1.5 rounded-md border border-slate-700 bg-slate-900/85 px-2.5 py-1 text-[11px] font-medium text-slate-300 backdrop-blur-md">
                Render: {RENDER_PRESET_LABELS[renderPreset]}
              </div>
            )}
          </div>

          <div className="rounded-lg border border-slate-800 bg-slate-900/85 px-3 py-2 backdrop-blur-md shadow-lg">
            <div className="flex items-center gap-4 text-xs">
              <div>
                <span className="block text-[10px] uppercase tracking-wider text-slate-500">
                  Dimensiones (An × Al × Pr)
                </span>
                <span className="font-mono font-semibold text-slate-100">
                  {formatDimension(bounds.width, dimensionUnit)} ×{' '}
                  {formatDimension(bounds.height, dimensionUnit)} ×{' '}
                  {formatDimension(bounds.depth, dimensionUnit)}
                </span>
              </div>
              <div className="h-6 w-px bg-slate-800" />
              <div>
                <span className="block text-[10px] uppercase tracking-wider text-slate-500">
                  Primitivas
                </span>
                <span className="font-mono font-semibold text-amber-400">
                  {bounds.primitiveCount}
                </span>
              </div>
              <div className="h-6 w-px bg-slate-800" />
              <div>
                <span className="block text-[10px] uppercase tracking-wider text-slate-500">
                  Capas visibles
                </span>
                <span className="font-mono font-semibold text-cyan-400">
                  {visibleLayers.length}/{layers.length}
                </span>
              </div>
            </div>
          </div>
        </div>
      </div>
    );
  }
);

Viewport3D.displayName = 'Viewport3D';

export default Viewport3D;
