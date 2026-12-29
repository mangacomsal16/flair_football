/** Um único canvas 3D para o jogo inteiro. As telas React ficam por cima e trocam a cena por estado. */
import { Canvas, useFrame, useThree } from '@react-three/fiber';
import { useEffect, useRef } from 'react';
import { PCFShadowMap, type PerspectiveCamera, type Scene } from 'three';
import type { PitchSession } from '../match/session';
import { useSettings } from '../store/settings';
import { useSession } from '../store/session';
import { useStage, type ViewKind } from '../store/stage';
import { LockerView } from './LockerView';
import { MenuView } from './MenuView';
import { PitchView } from './PitchView';
import { QUALITY, type QualityPreset } from './quality';

/** O que toda cena precisa oferecer. Para criar uma nova, implemente e registre em `build`. */
export interface StageView {
  readonly root: { removeFromParent(): unknown };
  readonly camera: PerspectiveCamera;
  update(dt: number): void;
  resize(width: number, height: number): void;
  dispose(): void;
}

function build(scene: Scene, session: PitchSession | null, kind: ViewKind, q: QualityPreset): StageView {
  const view = session ? new PitchView(scene, session, q) : kind === 'menu' ? new MenuView(scene, q) : new LockerView(scene, q);
  scene.add(view.root);
  return view;
}

function Director() {
  const gl = useThree((s) => s.gl);
  const scene = useThree((s) => s.scene);
  const size = useThree((s) => s.size);
  const session = useSession((s) => s.session);
  const kind = useStage((s) => s.view);
  const quality = useSettings((s) => s.quality);
  const view = useRef<StageView | null>(null);
  const warm = useRef(0);
  const idle = useRef({ t: 0, key: '' });

  useEffect(() => {
    useStage.getState().set({ ready: false });
    // Dois quadros de folga: a cortina fecha antes do trabalho pesado
    let raf = requestAnimationFrame(() => {
      raf = requestAnimationFrame(() => {
        const v = build(scene, session, kind, QUALITY[quality]);
        const { width, height } = gl.domElement.getBoundingClientRect();
        v.resize(width, height);
        v.update(0);
        gl.compile(scene, v.camera);
        warm.current = 3;
        view.current = v;
      });
    });
    return () => {
      cancelAnimationFrame(raf);
      view.current?.dispose();
      view.current = null;
    };
  }, [gl, scene, session, kind, quality]);

  useFrame((_, dt) => {
    const v = view.current;
    if (!v) return;
    // Telas de dados mostram o cenário vazio: depois de assentar, a imagem fica congelada
    const s = useStage.getState();
    const key = `${size.width}x${size.height}/${s.clubId}/${s.view}`;
    if (session || s.frame || s.view === 'menu' || !s.ready || key !== idle.current.key) idle.current = { t: 0, key };
    else if ((idle.current.t += dt) > 0.6) return;
    v.resize(size.width, size.height);
    v.update(warm.current > 0 ? 0 : Math.min(dt, 0.1));
    gl.render(scene, v.camera);
    if (warm.current > 0 && --warm.current === 0) useStage.getState().set({ ready: true });
  }, 1);

  return null;
}

export function Stage() {
  const quality = useSettings((s) => s.quality);
  return (
    <Canvas
      className="stage"
      flat
      shadows={{ type: PCFShadowMap }}
      dpr={[1, QUALITY[quality].dpr]}
      gl={{ antialias: true, powerPreference: 'high-performance' }}
      aria-hidden
    >
      <Director />
    </Canvas>
  );
}
