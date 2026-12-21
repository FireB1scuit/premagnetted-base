import { useThree, type ThreeEvent } from '@react-three/fiber';
import { useRef } from 'react';
import { Plane, Vector3 } from 'three';
import { pocketDepth, pocketSize } from '../geometry/outline';
import { clampPosition, snap } from '../geometry/validate';
import type { Magnet } from '../state/schema';
import { useStore } from '../state/store';

const SNAP_STEP = 0.5;
/** how far the puck sticks out above the ground side, so it is easy to see and grab */
const PROUD = 0.35;

interface Controls {
  enabled: boolean;
}

/**
 * A see-through puck in a magnet pocket. Drag it to move the magnet: it only ever moves on the
 * horizontal plane of the ground side (never up or down) and stops at the edge of the valid area.
 * Rendered inside the Z-up group, so (x, y) here are design coordinates.
 */
export function MagnetGizmo({ magnet, invalid }: { magnet: Magnet; invalid: boolean }) {
  const H = useStore((s) => s.design.base.height);
  const selected = useStore((s) => s.selectedId === magnet.id);
  const drag = useStore((s) => (s.drag?.id === magnet.id ? s.drag : null));
  const showMagnets = useStore((s) => s.ui.showMagnets);
  const getThree = useThree((s) => s.get);
  const grab = useRef<{ dx: number; dy: number } | null>(null);

  const x = drag?.x ?? magnet.x;
  const y = drag?.y ?? magnet.y;
  const depth = pocketDepth(magnet);
  const size = pocketSize(magnet);
  const height = depth + PROUD;
  const zc = H - depth + height / 2;

  // world plane of the ground side: after the group's −90° X rotation, design z maps to world y
  const planeAt = (e: ThreeEvent<PointerEvent>): [number, number] | null => {
    const p = e.ray.intersectPlane(new Plane(new Vector3(0, 1, 0), -H), new Vector3());
    return p ? [p.x, -p.z] : null;
  };

  const onDown = (e: ThreeEvent<PointerEvent>) => {
    e.stopPropagation();
    useStore.getState().select(magnet.id);
    const p = planeAt(e);
    if (!p) return;
    grab.current = { dx: p[0] - magnet.x, dy: p[1] - magnet.y };
    (e.target as Element).setPointerCapture(e.pointerId);
    setControls(getThree().controls, false);
    useStore.getState().setDrag({ id: magnet.id, x: magnet.x, y: magnet.y });
  };

  const onMove = (e: ThreeEvent<PointerEvent>) => {
    if (!grab.current) return;
    e.stopPropagation();
    const p = planeAt(e);
    if (!p) return;
    const s = useStore.getState();
    const step = s.ui.snap ? SNAP_STEP : 0;
    let nx = snap(p[0] - grab.current.dx, step);
    let ny = snap(p[1] - grab.current.dy, step);
    const c = clampPosition(s.design, magnet, nx, ny);
    if (c) [nx, ny] = c;
    s.setDrag({ id: magnet.id, x: round(nx), y: round(ny) });
  };

  const onUp = (e: ThreeEvent<PointerEvent>) => {
    if (!grab.current) return;
    e.stopPropagation();
    grab.current = null;
    (e.target as Element).releasePointerCapture(e.pointerId);
    setControls(getThree().controls, true);
    const s = useStore.getState();
    const d = s.drag;
    s.setDrag(null);
    if (d && (d.x !== magnet.x || d.y !== magnet.y)) s.updateMagnet(magnet.id, { x: d.x, y: d.y });
  };

  const color = invalid ? '#FF5A4F' : selected ? '#F2C14E' : '#5EA2FF';
  const opacity = selected || drag ? 0.75 : 0.5;

  return (
    <group position={[x, y, 0]}>
      <mesh
        position={[0, 0, zc]}
        rotation={size.kind === 'disc' ? [Math.PI / 2, 0, 0] : [0, 0, (magnet.rot * Math.PI) / 180]}
        onPointerDown={onDown}
        onPointerMove={onMove}
        onPointerUp={onUp}
        onPointerCancel={onUp}
        onPointerOver={(e) => {
          e.stopPropagation();
          document.body.style.cursor = 'grab';
        }}
        onPointerOut={() => {
          document.body.style.cursor = '';
        }}
        renderOrder={2}
      >
        {size.kind === 'disc' ? (
          <cylinderGeometry args={[size.r, size.r, height, 48]} />
        ) : (
          <boxGeometry args={[size.l, size.w, height]} />
        )}
        <meshStandardMaterial
          color={color}
          transparent
          opacity={opacity}
          depthWrite={false}
          emissive={color}
          emissiveIntensity={selected ? 0.35 : 0.15}
        />
      </mesh>
      {showMagnets && (
        <mesh
          position={[0, 0, H - magnet.h / 2]}
          rotation={
            magnet.kind === 'disc' ? [Math.PI / 2, 0, 0] : [0, 0, (magnet.rot * Math.PI) / 180]
          }
          raycast={() => null}
        >
          {magnet.kind === 'disc' ? (
            <cylinderGeometry args={[magnet.d / 2, magnet.d / 2, magnet.h, 48]} />
          ) : (
            <boxGeometry args={[magnet.l, magnet.w, magnet.h]} />
          )}
          <meshStandardMaterial color="#C8CCD2" metalness={0.9} roughness={0.25} />
        </mesh>
      )}
    </group>
  );
}

function setControls(c: unknown, enabled: boolean) {
  if (c) (c as Controls).enabled = enabled;
}

const round = (n: number) => Math.round(n * 100) / 100;
