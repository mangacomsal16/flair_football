/**
 * Só em desenvolvimento: expõe os estados no console para depurar e desenha jogadas por código.
 * Ex.: `await fl.draw([fl.ball(), fl.px(1.6, 1.2, -52.5)])` chuta no canto.
 */
import { Vector3 } from 'three';
import { useGame } from './store/game';
import { useNav } from './store/nav';
import { useSession } from './store/session';
import { useStage } from './store/stage';

type Px = [number, number];
const session = () => useSession.getState().session;

/** Ponto do campo na tela, em pixels. */
function px(x: number, y: number, z: number): Px {
  const v = new Vector3(x, y, z).project(session()!.camera.camera);
  return [((v.x + 1) / 2) * innerWidth, ((1 - v.y) / 2) * innerHeight];
}

/** Desenha um traço com eventos de ponteiro, passando pelos pontos dados. */
async function draw(points: Px[], ms = 260): Promise<boolean> {
  const el = document.querySelector('.draw__canvas');
  if (!el) return false;
  const fire = (type: string, [x, y]: Px) => el.dispatchEvent(new PointerEvent(type, { bubbles: true, pointerId: 7, isPrimary: true, clientX: x, clientY: y, button: 0, buttons: type === 'pointerup' ? 0 : 1 }));
  const steps = Math.max(8, Math.round(ms / 16));
  fire('pointerdown', points[0]);
  for (let i = 1; i <= steps; i++) {
    const k = (i / steps) * (points.length - 1);
    const j = Math.min(points.length - 2, Math.floor(k));
    const t = k - j;
    fire('pointermove', [points[j][0] + (points[j + 1][0] - points[j][0]) * t, points[j][1] + (points[j + 1][1] - points[j][1]) * t]);
    await new Promise((r) => setTimeout(r, 16));
  }
  fire('pointerup', points[points.length - 1]);
  return true;
}

/** Avança o jogo sem esperar os quadros do navegador (a aba oculta quase para o relógio). */
function step(seconds: number, until?: () => boolean): number {
  let t = 0;
  for (; t < seconds && !until?.(); t += 1 / 60) session()?.update(1 / 60);
  return Math.round(t * 100) / 100;
}

Object.assign(window, {
  fl: {
    session, px, draw, step,
    /** Avança até o jogador poder desenhar. */
    ready: (max = 60) => step(max, () => !!session()?.playable?.canDraw),
    ball: () => {
      const { x, y, z } = session()!.world.ball.pos;
      return px(x, y, z);
    },
    game: () => useGame.getState(),
    setGame: useGame.setState,
    nav: () => useNav.getState(),
    stage: () => useStage.getState(),
  },
});
