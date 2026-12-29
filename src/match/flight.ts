/**
 * Voo guiado da bola: do pé até o alvo, com arco (gravidade) e curva lateral (efeito Magnus).
 * Quando o voo termina ou encontra um corpo, a bola volta para a física livre de ball.ts.
 */
import { Vector3 } from 'three';
import { clamp, clamp01 } from '../core/math';
import { BALL_R, GRAVITY } from './constants';

export interface FlightSpec {
  from: Vector3;
  to: Vector3;
  /** Duração em segundos. */
  T: number;
  /** Altura extra no meio do caminho. */
  lift: number;
  /** Desvio lateral: s(1-s)(c0 + c1 s), positivo para a direita de quem chuta. */
  c0: number;
  c1: number;
  /** 0 = velocidade constante; maior = sai forte e chega mansa. */
  drag: number;
  grounded: boolean;
}

export class Flight {
  readonly from: Vector3;
  readonly to: Vector3;
  readonly T: number;
  readonly lift: number;
  readonly c0: number;
  readonly c1: number;
  readonly drag: number;
  readonly grounded: boolean;
  readonly dist: number;
  /** Direção horizontal para a direita do chute. */
  readonly side = new Vector3();

  constructor(s: FlightSpec) {
    this.from = s.from.clone();
    this.to = s.to.clone();
    this.T = Math.max(0.12, s.T);
    this.lift = s.lift;
    this.c0 = s.c0;
    this.c1 = s.c1;
    this.drag = s.drag;
    this.grounded = s.grounded;
    const dx = this.to.x - this.from.x;
    const dz = this.to.z - this.from.z;
    this.dist = Math.hypot(dx, dz);
    const inv = 1 / Math.max(1e-5, this.dist);
    this.side.set(-dz * inv, 0, dx * inv);
  }

  at(t: number, out: Vector3): Vector3 {
    const tau = clamp01(t / this.T);
    const s = tau * (1 + this.drag * (1 - tau));
    out.lerpVectors(this.from, this.to, s);
    const lat = s * (1 - s) * (this.c0 + this.c1 * s);
    out.x += this.side.x * lat;
    out.z += this.side.z * lat;
    if (this.grounded) out.y = BALL_R;
    else out.y = Math.max(BALL_R, out.y + 4 * this.lift * s * (1 - s));
    return out;
  }

  velocity(t: number, out: Vector3): Vector3 {
    const e = 1 / 240;
    const a = Math.min(t, this.T - e);
    this.at(a + e, out);
    this.at(a, tmp);
    return out.sub(tmp).multiplyScalar(1 / e);
  }

  /** Pontos igualmente espaçados no tempo, para desenhar a prévia. */
  sample(n: number): Vector3[] {
    return Array.from({ length: n }, (_, i) => this.at((i / (n - 1)) * this.T, new Vector3()));
  }

  /** Instante em que a bola cruza um plano z, ou -1. */
  timeAtZ(z: number): number {
    const steps = 48;
    let prev = this.at(0, tmp2).z;
    for (let i = 1; i <= steps; i++) {
      const t = (i / steps) * this.T;
      const cur = this.at(t, tmp2).z;
      if ((prev - z) * (cur - z) <= 0 && prev !== cur) return t - (this.T / steps) * ((cur - z) / (cur - prev));
      prev = cur;
    }
    return -1;
  }

  get peakCurve(): number {
    let best = 0;
    for (let i = 1; i < 12; i++) {
      const s = i / 12;
      const v = s * (1 - s) * (this.c0 + this.c1 * s);
      if (Math.abs(v) > Math.abs(best)) best = v;
    }
    return best;
  }
}

const tmp = new Vector3();
const tmp2 = new Vector3();

/** Tempo de voo que a gravidade exige para subir "lift" metros acima da reta. */
export const timeForLift = (lift: number) => Math.sqrt((8 * Math.max(0, lift)) / GRAVITY);
/** Arco padrão de um passe pelo alto, por distância. */
export const passLift = (dist: number, cross: boolean) => (cross ? clamp(dist * 0.13, 2, 4.4) : clamp(dist * 0.15, 1.8, 6.5));
export const liftForTime = (T: number) => (GRAVITY * T * T) / 8;

export function shotFlight(from: Vector3, to: Vector3, speed: number, drawnLift: number, c0: number, c1: number): Flight {
  const dist = Math.hypot(to.x - from.x, to.z - from.z);
  let T = dist / speed;
  const natural = liftForTime(T);
  let lift: number;
  if (drawnLift > natural) {
    // Cavadinha ou bola por cima: quanto mais alto o desenho, mais lenta a bola.
    lift = Math.min(drawnLift, 7);
    T = timeForLift(lift);
  } else {
    lift = Math.max(drawnLift, natural * 0.38);
  }
  const limit = dist * 0.9;
  return new Flight({ from, to, T, lift, c0: clamp(c0, -limit, limit), c1: clamp(c1, -limit, limit), drag: 0.1, grounded: false });
}

export function groundPass(from: Vector3, to: Vector3, speed: number, c0 = 0, c1 = 0): Flight {
  const dist = Math.hypot(to.x - from.x, to.z - from.z);
  const limit = dist * 1.3;
  const cc0 = clamp(c0, -limit, limit);
  const cc1 = clamp(c1, -limit, limit);
  // Curva maior percorre mais chão
  const extra = 1 + (Math.abs(cc0 + cc1 / 2) / Math.max(1, dist)) * 0.28;
  const target = to.clone();
  target.y = BALL_R;
  return new Flight({ from, to: target, T: (dist * extra) / speed, lift: 0, c0: cc0, c1: cc1, drag: 0.3, grounded: true });
}

export function loftedPass(from: Vector3, to: Vector3, lift: number, c0 = 0, c1 = 0): Flight {
  const dist = Math.hypot(to.x - from.x, to.z - from.z);
  const limit = dist * 0.9;
  return new Flight({
    from, to, T: timeForLift(lift), lift, c0: clamp(c0, -limit, limit), c1: clamp(c1, -limit, limit), drag: 0.08, grounded: false,
  });
}

/** Ajusta s(1-s)(c0 + c1 s) a desvios medidos ao longo do caminho (mínimos quadrados). */
export function fitCurve(samples: { s: number; d: number }[]): { c0: number; c1: number } {
  let a = 0.012;
  let b = 0;
  let c = 0.012;
  let p = 0;
  let q = 0;
  for (const { s, d } of samples) {
    const f0 = s * (1 - s);
    const f1 = f0 * s;
    a += f0 * f0;
    b += f0 * f1;
    c += f1 * f1;
    p += f0 * d;
    q += f1 * d;
  }
  const det = a * c - b * b;
  if (Math.abs(det) < 1e-9) return { c0: 0, c1: 0 };
  return { c0: (p * c - q * b) / det, c1: (a * q - b * p) / det };
}
