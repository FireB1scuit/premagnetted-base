import { Grid, OrbitControls } from '@react-three/drei';
import { Canvas, useThree } from '@react-three/fiber';
import { useEffect, useMemo } from 'react';
import { Vector3 } from 'three';
import { useIssues } from '../state/hooks';
import { useStore } from '../state/store';
import { BaseMesh } from './BaseMesh';
import { MagnetGizmo } from './MagnetGizmo';

const FOV = 32;

export type CameraView = 'angled' | 'top';

interface OrbitLike {
  target: Vector3;
  update(): void;
}

/** Frames the base when it changes size or a view button is pressed. */
function CameraRig({ view }: { view: CameraView }) {
  const base = useStore((s) => s.design.base);
  const nonce = useStore((s) => s.ui.cameraNonce);
  const getThree = useThree((s) => s.get);
  // re-run once OrbitControls has mounted
  const hasControls = useThree((s) => s.controls !== null);
  const R = Math.max(base.bottom[0], base.bottom[1]) / 2;
  const H = base.height;

  useEffect(() => {
    const { camera } = getThree();
    const controls = getThree().controls as unknown as OrbitLike | null;
    const dist = (R / Math.tan(((FOV / 2) * Math.PI) / 180)) * 1.35 + H * 2;
    if (view === 'top') camera.position.set(0, dist, 0.001);
    else camera.position.set(0, dist * 0.78, dist * 0.62);
    camera.near = Math.max(0.05, R * 0.01);
    camera.far = R * 80 + 500;
    camera.updateProjectionMatrix();
    if (controls) {
      controls.target.set(0, H / 2, 0);
      controls.update();
    } else {
      camera.lookAt(0, H / 2, 0);
    }
  }, [R, H, view, nonce, getThree, hasControls]);
  return null;
}

function Scene({ view }: { view: CameraView }) {
  const result = useStore((s) => s.build.result);
  const magnets = useStore((s) => s.design.magnets);
  const base = useStore((s) => s.design.base);
  const wireframe = useStore((s) => s.ui.wireframe);
  const issues = useIssues();
  const bad = useMemo(
    () => new Set(issues.filter((i) => i.level === 'error' && i.magnetId).map((i) => i.magnetId)),
    [issues],
  );
  const R = Math.max(base.bottom[0], base.bottom[1]) / 2;

  return (
    <>
      <hemisphereLight args={['#f4f1ea', '#1a1b20', 0.8]} />
      <directionalLight position={new Vector3(0.6, 1, 0.9).multiplyScalar(R * 4)} intensity={1.8} />
      <directionalLight
        position={new Vector3(-1, 0.7, -0.8).multiplyScalar(R * 4)}
        intensity={0.6}
        color="#bcd0ff"
      />
      <ambientLight intensity={0.15} />

      {/* geometry is Z-up design mm (top face at z = 0); rotate into three.js's Y-up scene.
          The base therefore sits upside down on the "print bed", ground side facing up. */}
      <group rotation={[-Math.PI / 2, 0, 0]}>
        {result && <BaseMesh mesh={result.mesh} wireframe={wireframe} />}
        {magnets.map((m) => (
          <MagnetGizmo key={m.id} magnet={m} invalid={bad.has(m.id)} />
        ))}
      </group>

      <Grid
        position={[0, -0.01, 0]}
        args={[R * 6, R * 6]}
        cellSize={1}
        cellThickness={0.5}
        cellColor="#2a2d33"
        sectionSize={10}
        sectionThickness={1}
        sectionColor="#3b4049"
        fadeDistance={R * 8}
        fadeStrength={1.5}
        infiniteGrid
      />
      <CameraRig view={view} />
      <OrbitControls makeDefault enableDamping dampingFactor={0.12} />
    </>
  );
}

export function Viewport({ view }: { view: CameraView }) {
  return (
    <Canvas
      className="viewport-canvas"
      dpr={[1, 2]}
      gl={{ antialias: true, alpha: true, preserveDrawingBuffer: true }}
      camera={{ fov: FOV, near: 0.1, far: 5000, position: [0, 60, 50] }}
      onPointerMissed={() => useStore.getState().select(null)}
      aria-label="3D view of the base, upside down. Drag a magnet to move it; drag elsewhere to orbit."
    >
      <Scene view={view} />
    </Canvas>
  );
}
