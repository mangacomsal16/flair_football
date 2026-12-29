/**
 * Câmera da partida. Nos lances, o enquadramento é calculado para caber bola, gol e
 * companheiros em qualquer proporção de tela, do monitor largo ao celular em pé.
 */
import { PerspectiveCamera, Vector3 } from 'three';
import { clamp, damp, lerp, smoothstep } from '../core/math';
import { GOAL_H, GOAL_HALF, GOAL_Z, HALF_L, HALF_W } from './constants';
import type { CameraStyle } from './scenarios';
import type { World } from './world';

export type CameraShot =
  | { kind: 'tv'; side: 1 | -1 }
  /** Escolha da jogada: mostra tudo que importa. */
  | { kind: 'lance'; style: CameraStyle; focus: number[] }
  /** Bola em movimento: acompanha de perto. */
  | { kind: 'segue'; style: CameraStyle; shot: boolean; focus: number[] }
  | { kind: 'festa'; who: number }
  | { kind: 'abertura' };

interface Style {
  /** Quanto a câmera gira na direção do gol. */
  turn: number;
  pitch: number;
  goal: boolean;
  /** Distância mínima da câmera ao ponto mais próximo. */
  near: number;
  far: number;
}

const STYLES: Record<CameraStyle, Style> = {
  ataque: { turn: 0.62, pitch: 0.31, goal: true, near: 10, far: 44 },
  ponta: { turn: 0.34, pitch: 0.36, goal: true, near: 10, far: 46 },
  parada: { turn: 1, pitch: 0.17, goal: true, near: 6.5, far: 30 },
  campo: { turn: 0.35, pitch: 0.5, goal: false, near: 16, far: 54 },
  defesa: { turn: 0, pitch: 0.68, goal: false, near: 18, far: 56 },
};

const FOV = 34;
const f = new Vector3();
const r = new Vector3();
const u = new Vector3();

export class MatchCamera {
  readonly camera = new PerspectiveCamera(FOV, 16 / 9, 0.3, 900);
  /** Faixas da tela ocupadas pela interface, em fração da meia-altura. */
  readonly margin = { top: 0.7, bottom: 0.76, side: 0.86 };
  private readonly eye = new Vector3(40, 24, 20);
  private readonly look = new Vector3();
  private readonly wantEye = new Vector3();
  private readonly wantLook = new Vector3();
  private fov = FOV;
  private wantFov = FOV;
  private snap = true;
  private shake = 0;
  private clock = 0;
  private shotTime = 0;
  private lastKind = '';

  setAspect(aspect: number) {
    if (Math.abs(this.camera.aspect - aspect) < 1e-4) return;
    this.camera.aspect = aspect;
    this.snap = true;
  }

  /** O próximo quadro pula direto para o enquadramento, sem deslizar. */
  cut() {
    this.snap = true;
  }

  kick(power: number) {
    this.shake = Math.max(this.shake, power);
  }

  update(dt: number, world: World, shot: CameraShot) {
    this.clock += dt;
    if (shot.kind !== this.lastKind) {
      this.shotTime = 0;
      this.lastKind = shot.kind;
    } else this.shotTime += dt;

    let rate = 4;
    switch (shot.kind) {
      case 'tv': {
        const b = world.ball.pos;
        const tall = this.camera.aspect < 1;
        this.wantFov = tall ? 50 : 33;
        this.wantEye.set(shot.side * 53, 29, b.z * 0.62 + 2);
        this.wantLook.set(b.x * 0.45, 0, b.z * 0.88);
        rate = 2.1;
        break;
      }
      case 'abertura': {
        const t = smoothstep(this.shotTime / 3.6);
        this.wantFov = this.camera.aspect < 1 ? 56 : 42;
        this.wantEye.set(lerp(58, 30, t), lerp(40, 13, t), lerp(58, 27, t));
        this.wantLook.set(0, lerp(2, 1, t), lerp(-6, 0, t));
        rate = 30;
        break;
      }
      case 'festa': {
        const a = world.agents[shot.who];
        const front = Math.cos(a.heading) >= 0 ? 0 : Math.PI;
        const ang = front + 0.55 - this.shotTime * 0.16;
        const d = this.camera.aspect < 1 ? 9.5 : 7.4;
        this.wantFov = 34;
        this.wantEye.set(a.pos.x + Math.sin(ang) * d, 2.3, a.pos.z + Math.cos(ang) * d);
        this.wantLook.set(a.pos.x, 1.25, a.pos.z);
        rate = 3.4;
        break;
      }
      case 'lance':
      case 'segue':
        this.frameMoment(world, shot);
        rate = shot.kind === 'lance' ? 3 : shot.shot ? 3.6 : 3;
        break;
    }

    if (this.snap) {
      this.eye.copy(this.wantEye);
      this.look.copy(this.wantLook);
      this.fov = this.wantFov;
      this.snap = false;
    } else {
      const k = 1 - Math.exp(-rate * dt);
      this.eye.lerp(this.wantEye, k);
      this.look.lerp(this.wantLook, k);
      this.fov = damp(this.fov, this.wantFov, rate, dt);
    }
    this.apply(dt);
  }

  private apply(dt: number) {
    const c = this.camera;
    this.shake = Math.max(0, this.shake - dt * 2.4);
    const s = this.shake * this.shake * 0.16;
    c.position.copy(this.eye);
    if (s > 0) {
      c.position.x += Math.sin(this.clock * 61) * s;
      c.position.y += Math.sin(this.clock * 73 + 1) * s;
    }
    c.fov = this.fov;
    c.lookAt(this.look);
    c.updateProjectionMatrix();
    c.updateMatrixWorld();
  }

  private frameMoment(world: World, shot: Extract<CameraShot, { kind: 'lance' | 'segue' }>) {
    const style = STYLES[shot.style];
    const b = world.ball.pos;
    const h = world.hero;
    const tall = clamp((1.25 - this.camera.aspect) / 0.75, 0, 1);
    const points: Vector3[] = [new Vector3(b.x, 0, b.z)];
    const body = (x: number, z: number) => points.push(new Vector3(x, 0, z), new Vector3(x, 2.1, z));

    if (shot.kind === 'segue') {
      points[0].y = b.y;
      if (shot.shot) {
        points.push(new Vector3(-GOAL_HALF - 0.8, 0, GOAL_Z), new Vector3(GOAL_HALF + 0.8, GOAL_H + 0.5, GOAL_Z));
        const from = clamp(b.z + 5, GOAL_Z + 8, HALF_L);
        points.push(new Vector3(b.x, 0, from));
      } else {
        for (const i of shot.focus) body(world.agents[i].pos.x, world.agents[i].pos.z);
        const ahead = shot.style === 'defesa' ? 5 : -7;
        points.push(new Vector3(b.x * 0.7, 0, clamp(b.z + ahead, -HALF_L, HALF_L)));
      }
    } else {
      body(h.pos.x, h.pos.z);
      for (const i of shot.focus) {
        const a = world.agents[i];
        body(a.pos.x, a.pos.z);
        const p = world.predict(a, 0.9);
        points.push(new Vector3(p.x, 0, p.z));
      }
    }
    if (style.goal && b.z < -8) {
      points.push(
        new Vector3(-GOAL_HALF - 0.9, 0, GOAL_Z), new Vector3(GOAL_HALF + 0.9, 0, GOAL_Z),
        new Vector3(-GOAL_HALF, GOAL_H + 0.9, GOAL_Z), new Vector3(GOAL_HALF, GOAL_H + 0.9, GOAL_Z),
      );
    }

    const yaw = Math.atan2(-b.x, Math.max(6, HALF_L + b.z)) * style.turn;
    const pitch = style.pitch + tall * 0.24;
    this.wantFov = FOV + tall * 20;
    const { distance } = this.frame(points, yaw, pitch, this.wantFov);

    // Perto demais fica sufocante; longe demais ninguém enxerga
    const want = clamp(distance, style.near, style.far * (1 + tall * 0.5));
    if (want !== distance) this.wantEye.addScaledVector(f, distance - want);
    this.wantEye.y = Math.max(2.4, this.wantEye.y);
    // Não entra na arquibancada
    this.wantEye.x = clamp(this.wantEye.x, -HALF_W - 5, HALF_W + 5);
    this.wantEye.z = Math.min(this.wantEye.z, HALF_L + 9);
    this.wantLook.copy(this.wantEye).addScaledVector(f, 24);
  }

  /**
   * Menor afastamento em que todos os pontos cabem na área útil, com direção fixa.
   * Resolve os quatro planos do tronco de visão de forma exata.
   */
  private frame(points: Vector3[], yaw: number, pitch: number, fov: number): { distance: number } {
    const cp = Math.cos(pitch);
    f.set(Math.sin(yaw) * cp, -Math.sin(pitch), -Math.cos(yaw) * cp);
    r.set(Math.cos(yaw), 0, Math.sin(yaw));
    u.crossVectors(r, f);
    const tan = Math.tan((fov * Math.PI) / 360);
    const tx = tan * this.camera.aspect * this.margin.side;
    const tt = tan * this.margin.top;
    const tb = tan * this.margin.bottom;
    let xa = Infinity;
    let xb = -Infinity;
    let ya = Infinity;
    let yb = -Infinity;
    let zn = Infinity;
    for (const p of points) {
      const x = p.dot(r);
      const y = p.dot(u);
      const z = p.dot(f);
      xa = Math.min(xa, x + z * tx);
      xb = Math.max(xb, x - z * tx);
      ya = Math.min(ya, y + z * tb);
      yb = Math.max(yb, y - z * tt);
      zn = Math.min(zn, z);
    }
    const pz = Math.min((xa - xb) / (2 * tx), (ya - yb) / (tt + tb));
    const px = (xa + xb) / 2;
    const py = (ya - pz * tb + yb + pz * tt) / 2;
    this.wantEye.set(0, 0, 0).addScaledVector(r, px).addScaledVector(u, py).addScaledVector(f, pz);
    return { distance: zn - pz };
  }
}
