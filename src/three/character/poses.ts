/**
 * Animações procedurais. Cada pose escreve ângulos (radianos) em um vetor de canais;
 * o Character suaviza a transição entre poses.
 *
 * Convenção: personagem olha para +z, lado esquerdo dele em +x.
 * Perna para a frente = rx negativo; joelho dobrado = rx positivo; cotovelo = rx negativo.
 */
import { clamp01, lerp, smoothstep } from '../../core/math';
import type { CelebrationId } from '../../data/appearance';

export const CH = {
  rootY: 0, rootRX: 1, rootRZ: 2, rootRY: 3,
  hipX: 4, hipY: 5, hipZ: 6,
  spX: 7, spY: 8, spZ: 9,
  hdX: 10, hdY: 11, hdZ: 12,
  laX: 13, laY: 14, laZ: 15, leX: 16,
  raX: 17, raY: 18, raZ: 19, reX: 20,
  llX: 21, llZ: 22, lkX: 23, lfX: 24,
  rlX: 25, rlZ: 26, rkX: 27, rfX: 28,
} as const;
export const CHANNELS = 29;
export type Pose = Float32Array;

const { sin, cos, max, min, abs, PI } = Math;

/** Sobe de 0 a 1 entre a e b. */
const ramp = (u: number, a: number, b: number) => smoothstep((u - a) / (b - a));
/** Pulso suave: sobe até o pico e volta. */
const bump = (u: number, a: number, peak: number, b: number) => (u < peak ? ramp(u, a, peak) : 1 - ramp(u, peak, b));

export function clearPose(p: Pose) {
  p.fill(0);
  p[CH.laZ] = 0.13;
  p[CH.raZ] = -0.13;
  p[CH.leX] = p[CH.reX] = -0.18;
}

export function idle(p: Pose, t: number) {
  clearPose(p);
  const breath = sin(t * 1.9);
  p[CH.spX] = 0.03 + breath * 0.018;
  p[CH.laX] = 0.04 + breath * 0.03;
  p[CH.raX] = 0.04 - breath * 0.03;
  p[CH.laZ] = 0.16 + breath * 0.015;
  p[CH.raZ] = -0.16 - breath * 0.015;
  p[CH.leX] = p[CH.reX] = -0.26;
  p[CH.llX] = p[CH.rlX] = -0.06;
  p[CH.lkX] = p[CH.rkX] = 0.12;
  p[CH.lfX] = p[CH.rfX] = -0.06;
  p[CH.llZ] = 0.05;
  p[CH.rlZ] = -0.05;
  p[CH.hipZ] = sin(t * 0.7) * 0.02;
  p[CH.hdY] = sin(t * 0.55) * 0.12;
  p[CH.rootY] = -0.12;
}

/** Mãos na cintura, pose de foto. */
export function proud(p: Pose, t: number) {
  idle(p, t);
  p[CH.laZ] = 0.72;
  p[CH.raZ] = -0.72;
  p[CH.laX] = p[CH.raX] = 0.28;
  p[CH.laY] = 0.5;
  p[CH.raY] = -0.5;
  p[CH.leX] = p[CH.reX] = -1.75;
  p[CH.spX] = -0.03 + sin(t * 1.9) * 0.02;
  p[CH.llZ] = 0.1;
  p[CH.rlZ] = -0.1;
}

/** Postura atlética de quem espera a bola. */
export function ready(p: Pose, t: number, low = 0.5) {
  clearPose(p);
  const b = sin(t * 7) * 0.5 + 0.5;
  const k = lerp(0.35, 0.8, low);
  p[CH.rootY] = -0.55 - k * 0.9 + b * 0.18;
  p[CH.hipX] = 0.16;
  p[CH.spX] = 0.14 + k * 0.12;
  p[CH.hdX] = -0.2;
  p[CH.llX] = p[CH.rlX] = -0.42 - k * 0.42;
  p[CH.lkX] = p[CH.rkX] = 0.62 + k * 0.62;
  p[CH.lfX] = p[CH.rfX] = -0.28 - k * 0.2;
  p[CH.llZ] = 0.2;
  p[CH.rlZ] = -0.2;
  p[CH.laZ] = 0.45;
  p[CH.raZ] = -0.45;
  p[CH.laX] = p[CH.raX] = -0.35 - b * 0.05;
  p[CH.leX] = p[CH.reX] = -0.85;
}

/** Corrida contínua: k = 0 caminhada, 1 = velocidade máxima. */
export function run(p: Pose, phase: number, k: number) {
  clearPose(p);
  const s = sin(phase);
  const c = cos(phase);
  const legA = lerp(0.42, 1.02, k);
  const armA = lerp(0.35, 1.05, k);
  p[CH.rootY] = -0.25 + abs(c) * lerp(0.25, 1.0, k) - k * 0.35;
  p[CH.hipX] = k * 0.1;
  p[CH.hipY] = -s * 0.12 * (0.5 + k);
  p[CH.spX] = 0.05 + k * 0.2;
  p[CH.spY] = s * 0.24 * (0.4 + k);
  p[CH.hdX] = -k * 0.16;
  p[CH.hdY] = -s * 0.1 * k;
  p[CH.llX] = -s * legA - k * 0.12;
  p[CH.rlX] = s * legA - k * 0.12;
  p[CH.lkX] = 0.14 + max(0, cos(phase + 0.45)) * lerp(0.6, 1.75, k);
  p[CH.rkX] = 0.14 + max(0, cos(phase + PI + 0.45)) * lerp(0.6, 1.75, k);
  p[CH.lfX] = 0.1 - s * 0.2;
  p[CH.rfX] = 0.1 + s * 0.2;
  p[CH.laX] = s * armA;
  p[CH.raX] = -s * armA;
  p[CH.laZ] = 0.16 + k * 0.08;
  p[CH.raZ] = -0.16 - k * 0.08;
  p[CH.leX] = -lerp(0.4, 1.5, k);
  p[CH.reX] = -lerp(0.4, 1.5, k);
}

/** Momento do contato com a bola, como fração da duração do chute. */
export const KICK_CONTACT = 0.42;

/** Chute ou passe. side 1 = pé esquerdo, -1 = direito. */
export function kick(p: Pose, u: number, side: 1 | -1, power: number) {
  clearPose(p);
  const back = bump(u, 0, 0.26, 0.46);
  const strike = ramp(u, 0.26, 0.58) * (1 - ramp(u, 0.72, 1));
  const amp = lerp(0.55, 1, power);
  const kickLeg = back * 1.15 * amp - strike * 1.5 * amp;
  const kickKnee = back * 1.7 * amp + (1 - strike) * 0.15;
  const L = side === 1;
  p[L ? CH.llX : CH.rlX] = kickLeg;
  p[L ? CH.lkX : CH.rkX] = kickKnee;
  p[L ? CH.lfX : CH.rfX] = 0.5 * strike;
  p[L ? CH.llZ : CH.rlZ] = side * (0.18 * back - 0.12 * strike);
  p[L ? CH.rlX : CH.llX] = -0.18 + strike * 0.12;
  p[L ? CH.rkX : CH.lkX] = 0.32 - strike * 0.15;
  p[CH.spX] = -0.16 * back + 0.28 * strike;
  p[CH.spY] = side * (-0.42 * back + 0.38 * strike) * amp;
  p[CH.spZ] = side * -0.12 * strike;
  p[CH.hipY] = side * (0.25 * back - 0.3 * strike);
  p[CH.hdX] = 0.24 * (1 - strike);
  // Braço oposto abre para equilibrar
  p[L ? CH.raX : CH.laX] = -0.9 * back + 0.5 * strike;
  p[L ? CH.raZ : CH.laZ] = -side * (0.35 + 0.95 * back + 0.35 * strike);
  p[L ? CH.laX : CH.raX] = 0.7 * strike + 0.5 * back;
  p[L ? CH.laZ : CH.raZ] = side * (0.4 + 0.3 * strike);
  p[CH.leX] = p[CH.reX] = -0.5;
  p[CH.rootY] = -0.35 + strike * 0.7 * amp;
}

export function header(p: Pose, u: number) {
  clearPose(p);
  const load = bump(u, 0, 0.18, 0.34);
  const air = bump(u, 0.16, 0.45, 0.84);
  const snap = bump(u, 0.34, 0.5, 0.7);
  p[CH.rootY] = -1.6 * load + air * 9.5;
  p[CH.llX] = p[CH.rlX] = -0.7 * load + 0.25 * air;
  p[CH.lkX] = p[CH.rkX] = 1.25 * load + 0.95 * air;
  p[CH.spX] = 0.3 * load - 0.42 * air * (1 - snap) + 0.55 * snap;
  p[CH.hdX] = -0.3 * air * (1 - snap) + 0.5 * snap;
  p[CH.laX] = p[CH.raX] = 0.6 * load - 1 * air + 1.2 * snap;
  p[CH.laZ] = 0.4 + 0.5 * air;
  p[CH.raZ] = -0.4 - 0.5 * air;
  p[CH.leX] = p[CH.reX] = -0.9;
}

export function trap(p: Pose, u: number, side: 1 | -1) {
  ready(p, 0, 0);
  const lift = bump(u, 0, 0.35, 0.9);
  const L = side === 1;
  p[L ? CH.llX : CH.rlX] = -0.75 * lift;
  p[L ? CH.lkX : CH.rkX] = 0.6 * lift + 0.2;
  p[L ? CH.lfX : CH.rfX] = -0.3 * lift;
  p[CH.laZ] = 0.75;
  p[CH.raZ] = -0.75;
}

/** Carrinho. */
export function slide(p: Pose, u: number) {
  clearPose(p);
  const down = ramp(u, 0, 0.25) * (1 - ramp(u, 0.78, 1));
  p[CH.rootY] = -9.8 * down;
  p[CH.rootRX] = -0.95 * down;
  p[CH.rlX] = -0.75 * down;
  p[CH.rkX] = 0.12;
  p[CH.llX] = -0.95 * down;
  p[CH.lkX] = 1.7 * down;
  p[CH.laX] = 1.1 * down;
  p[CH.raX] = 0.6 * down;
  p[CH.laZ] = 0.9 * down + 0.1;
  p[CH.raZ] = -0.7 * down - 0.1;
  p[CH.hdX] = 0.55 * down;
}

/** Desequilíbrio de quem levou o drible. */
export function stumble(p: Pose, u: number) {
  clearPose(p);
  const k = bump(u, 0, 0.3, 1);
  p[CH.rootY] = -2.2 * k;
  p[CH.rootRZ] = 0.35 * k * cos(u * 9);
  p[CH.spX] = 0.6 * k;
  p[CH.llX] = -1.1 * k;
  p[CH.lkX] = 1.1 * k;
  p[CH.rlX] = 0.45 * k;
  p[CH.rkX] = 0.8 * k;
  p[CH.laX] = -1.3 * k;
  p[CH.raX] = -0.9 * k;
  p[CH.laZ] = 0.9 * k + 0.1;
  p[CH.raZ] = -1.1 * k - 0.1;
}

/** Caído no gramado depois da falta. */
export function fallen(p: Pose, u: number) {
  clearPose(p);
  const k = ramp(u, 0, 0.22);
  p[CH.rootY] = -12.4 * k;
  p[CH.rootRX] = 1.45 * k;
  p[CH.laX] = -2.5 * k;
  p[CH.raX] = -2 * k;
  p[CH.leX] = p[CH.reX] = -1.1 * k;
  p[CH.llX] = -0.3 * k;
  p[CH.lkX] = 1.2 * k;
  p[CH.rkX] = 0.3 * k;
  p[CH.hdX] = -0.5 * k;
}

/** Defesa do goleiro: dir em -1..1 (lado +x positivo), height 0 rasteiro a 1 alto. */
export function dive(p: Pose, u: number, dir: number, height: number) {
  clearPose(p);
  const side = dir >= 0 ? 1 : -1;
  const reach = min(1, abs(dir));
  const go = ramp(u, 0.02, 0.4);
  const land = ramp(u, 0.55, 0.95);
  const lateral = go * reach;
  p[CH.rootRZ] = -side * lateral * lerp(1.42, 1.12, height);
  const arc = lerp(-6.5, 9, height) * sin(min(1, u / 0.8) * PI) * (0.35 + 0.65 * reach) + (1 - reach) * height * 6 * bump(u, 0, 0.4, 0.9);
  p[CH.rootY] = lerp(arc, -11.6, land * reach) - (1 - height) * go * lerp(5, 7.5, reach) * (1 - land * reach);
  const up = lerp(2.2, 3.0, height) * go;
  p[CH.laX] = p[CH.raX] = -up;
  p[CH.laZ] = 0.25;
  p[CH.raZ] = -0.25;
  p[CH.leX] = p[CH.reX] = -0.15;
  p[CH.llX] = side > 0 ? 0.1 : -0.7 * lateral;
  p[CH.rlX] = side > 0 ? -0.7 * lateral : 0.1;
  p[CH.lkX] = 0.3 + (side > 0 ? 0.2 : 1) * lateral;
  p[CH.rkX] = 0.3 + (side > 0 ? 1 : 0.2) * lateral;
  p[CH.hdZ] = side * 0.3 * lateral;
}

export function sad(p: Pose, t: number, variant = 0) {
  idle(p, t * 0.6);
  if (variant % 2 === 0) {
    // Mãos na cabeça
    p[CH.laX] = p[CH.raX] = -2.55;
    p[CH.laZ] = 0.62;
    p[CH.raZ] = -0.62;
    p[CH.leX] = p[CH.reX] = -2;
    p[CH.hdX] = 0.3;
    p[CH.spX] = 0.1;
  } else {
    // Mãos nos joelhos
    p[CH.spX] = 0.75;
    p[CH.hdX] = 0.25;
    p[CH.laX] = p[CH.raX] = -0.95;
    p[CH.leX] = p[CH.reX] = -0.1;
    p[CH.llX] = p[CH.rlX] = -0.45;
    p[CH.lkX] = p[CH.rkX] = 0.7;
    p[CH.rootY] = -1.1;
  }
}

export function clap(p: Pose, t: number) {
  idle(p, t);
  const k = abs(sin(t * 8));
  p[CH.laX] = p[CH.raX] = -1.35;
  p[CH.laY] = -0.3 - k * 0.3;
  p[CH.raY] = 0.3 + k * 0.3;
  p[CH.leX] = p[CH.reX] = -0.7;
}

export function celebrate(p: Pose, t: number, style: CelebrationId) {
  clearPose(p);
  switch (style) {
    case 'punho': {
      const c = (t * 1.35) % 1;
      const air = max(0, sin(c * PI));
      p[CH.rootY] = air * 6.5 - 1.1 * (1 - air);
      p[CH.raX] = -2.9;
      p[CH.raZ] = -0.15;
      p[CH.reX] = -0.35 - (1 - air) * 1.2;
      p[CH.laX] = 0.35;
      p[CH.leX] = -1.5;
      p[CH.llX] = -0.95 * air - 0.15;
      p[CH.lkX] = 1.35 * air + 0.3;
      p[CH.rlX] = 0.2 * air - 0.15;
      p[CH.rkX] = 0.4;
      p[CH.hdX] = -0.25;
      break;
    }
    case 'aviao': {
      run(p, t * 11, 0.75);
      const sway = sin(t * 2.6) * 0.35;
      p[CH.laX] = p[CH.raX] = 0;
      p[CH.laZ] = 1.5 + sway * 0.4;
      p[CH.raZ] = -1.5 + sway * 0.4;
      p[CH.leX] = p[CH.reX] = -0.05;
      p[CH.rootRZ] = sway * 0.45;
      p[CH.spY] = 0;
      break;
    }
    case 'joelhos': {
      const k = ramp(t, 0, 0.35);
      p[CH.rootY] = -7.4 * k;
      p[CH.llX] = p[CH.rlX] = -0.25 * k;
      p[CH.lkX] = p[CH.rkX] = 1.85 * k;
      p[CH.lfX] = p[CH.rfX] = 0.7 * k;
      p[CH.spX] = -0.36 * k;
      p[CH.hdX] = -0.25 * k;
      const wave = sin(t * 6) * 0.08;
      p[CH.laZ] = 1.35 * k + wave;
      p[CH.raZ] = -1.35 * k - wave;
      p[CH.leX] = p[CH.reX] = -0.95 * k;
      break;
    }
    case 'danca': {
      const b = t * 7.4;
      const s = sin(b);
      p[CH.rootY] = -0.9 + abs(s) * 0.8;
      p[CH.hipY] = s * 0.35;
      p[CH.hipZ] = s * 0.12;
      p[CH.spY] = -s * 0.45;
      p[CH.spZ] = -s * 0.1;
      p[CH.hdZ] = s * 0.16;
      p[CH.llX] = -0.35 - max(0, s) * 0.55;
      p[CH.lkX] = 0.5 + max(0, s) * 0.7;
      p[CH.rlX] = -0.35 - max(0, -s) * 0.55;
      p[CH.rkX] = 0.5 + max(0, -s) * 0.7;
      p[CH.laX] = -1.1 - s * 0.55;
      p[CH.raX] = -1.1 + s * 0.55;
      p[CH.laZ] = 0.5;
      p[CH.raZ] = -0.5;
      p[CH.leX] = -1.3 + s * 0.4;
      p[CH.reX] = -1.3 - s * 0.4;
      break;
    }
    case 'mortal': {
      const c = (t % 1.9) / 1.9;
      if (c < 0.2) {
        const k = bump(c, 0, 0.13, 0.2);
        p[CH.rootY] = -3 * k;
        p[CH.llX] = p[CH.rlX] = -0.9 * k;
        p[CH.lkX] = p[CH.rkX] = 1.7 * k;
        p[CH.laX] = p[CH.raX] = 0.9 * k;
      } else if (c < 0.62) {
        const f = (c - 0.2) / 0.42;
        p[CH.rootY] = sin(f * PI) * 17;
        p[CH.rootRX] = -2 * PI * smoothstep(f);
        const tuck = sin(f * PI);
        p[CH.llX] = p[CH.rlX] = -1.5 * tuck;
        p[CH.lkX] = p[CH.rkX] = 2 * tuck;
        p[CH.laX] = p[CH.raX] = -1.4 * tuck;
      } else {
        const k = ramp(c, 0.62, 0.7);
        p[CH.rootRX] = -2 * PI;
        p[CH.rootY] = -0.4;
        p[CH.laZ] = 0.13 + 2.3 * k;
        p[CH.raZ] = -0.13 - 2.3 * k;
        p[CH.leX] = p[CH.reX] = -0.2;
        p[CH.hdX] = -0.2;
      }
      break;
    }
    case 'estatua': {
      const k = ramp(t, 0.1, 0.5);
      p[CH.laX] = p[CH.raX] = -0.85 * k;
      p[CH.laY] = -0.9 * k;
      p[CH.raY] = 0.9 * k;
      p[CH.laZ] = 0.3;
      p[CH.raZ] = -0.3;
      p[CH.leX] = -1.75 * k;
      p[CH.reX] = -1.6 * k;
      p[CH.hdX] = -0.18 * k;
      p[CH.llZ] = 0.16 * k;
      p[CH.rlZ] = -0.16 * k;
      p[CH.spX] = -0.08 * k + sin(t * 2) * 0.015;
      break;
    }
  }
}

const JUGGLE = 0.74;

/** Embaixadinha: pose e altura da bola compartilham o mesmo relógio. */
export function juggle(p: Pose, t: number) {
  ready(p, 0, -0.4);
  const beat = Math.floor(t / JUGGLE);
  const u = (t % JUGGLE) / JUGGLE;
  const lift = max(1 - u / 0.28, 0) + ramp(u, 0.68, 1);
  const L = (u > 0.5 ? beat + 1 : beat) % 2 === 0;
  p[L ? CH.llX : CH.rlX] = -0.25 - 0.85 * lift;
  p[L ? CH.lkX : CH.rkX] = 0.35 + 0.35 * lift;
  p[L ? CH.lfX : CH.rfX] = -0.35 * lift;
  p[CH.laZ] = 0.75 + 0.15 * sin(t * 4);
  p[CH.raZ] = -0.75 - 0.15 * sin(t * 4 + 1);
  p[CH.hdX] = 0.38 - 0.3 * sin(u * PI);
}

export function juggleBall(t: number): { x: number; y: number; z: number } {
  const beat = Math.floor(t / JUGGLE);
  const u = (t % JUGGLE) / JUGGLE;
  const from = beat % 2 === 0 ? 0.13 : -0.13;
  return { x: lerp(from, -from, clamp01(u)), y: 0.5 + 4 * u * (1 - u) * 0.72, z: 0.42 };
}
