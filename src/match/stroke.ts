/**
 * Interpreta o desenho do jogador.
 *
 * Um traço 2D pode significar curva ou altura. A regra usada aqui:
 *  - terminou no gol: é chute. O jogo procura o voo 3D que, visto pela câmera, melhor cobre o
 *    traço (fit.ts): desvio horizontal vira curva, desvio para cima vira altura.
 *  - terminou num companheiro ou no gramado: é passe. O traço é projetado no chão, o desvio
 *    vira efeito, e a altura vem do modo escolhido (automático, alta ou rasteira).
 */
import { type PerspectiveCamera, Vector3 } from 'three';
import { clamp, clamp01, invLerp, type Vec2 } from '../core/math';
import type { Rng } from '../core/rng';
import type { Agent } from './agent';
import { BALL_R, BOX_DEPTH, BOX_HALF_W, GOAL_H, GOAL_HALF, GOAL_Z, HALF_L, HALF_W } from './constants';
import { fitShots, type ShotFit } from './fit';
import { fitCurve, Flight, groundPass, loftedPass, passLift, shotFlight, timeForLift } from './flight';
import type { HeroRatings } from './ratings';
import type { World } from './world';

export interface StrokePoint {
  x: number;
  y: number;
  /** Milissegundos. */
  t: number;
}

export type LoftMode = 'auto' | 'alta' | 'rasteira';
export type DrawMode = 'bola' | 'corrida';

export interface AimContext {
  camera: PerspectiveCamera;
  width: number;
  height: number;
  world: World;
  ratings: HeroRatings;
  loft: LoftMode;
  mode: DrawMode;
  header: boolean;
  allowShot: boolean;
  allowPass: boolean;
}

export interface ShotIntent {
  kind: 'chute';
  flight: Flight;
  power: number;
  natural: boolean;
  chip: boolean;
  /** Desvio padrão do erro no plano do gol. */
  sigma: number;
  label: string;
  /** Um marcador está no caminho da bola. */
  blocked: boolean;
}

export interface PassIntent {
  kind: 'passe';
  flight: Flight;
  receiver: number;
  natural: boolean;
  lofted: boolean;
  cross: boolean;
  sigma: number;
  label: string;
  /** Folga da melhor interceptação adversária (> 0 = perigo). */
  margin: number;
}

export interface RunIntent {
  kind: 'corrida';
  path: Vec2[];
  length: number;
  label: string;
}

export type Intent = ShotIntent | PassIntent | RunIntent;

const tmp = new Vector3();
const dir = new Vector3();

interface Screen {
  x: number;
  y: number;
  /** Profundidade em espaço de câmera. */
  w: number;
}

function toScreen(p: Vector3 | { x: number; y: number; z: number }, c: AimContext): Screen {
  tmp.set(p.x, p.y, p.z).applyMatrix4(c.camera.matrixWorldInverse);
  const w = -tmp.z;
  tmp.applyMatrix4(c.camera.projectionMatrix);
  return { x: ((tmp.x + 1) / 2) * c.width, y: ((1 - tmp.y) / 2) * c.height, w };
}

function rayDir(x: number, y: number, c: AimContext, out: Vector3): Vector3 {
  return out.set((x / c.width) * 2 - 1, 1 - (y / c.height) * 2, 0.5).unproject(c.camera).sub(c.camera.position).normalize();
}

/** Ponto do gramado sob um pixel. Acima do horizonte, devolve um ponto distante. */
export function groundAt(x: number, y: number, c: AimContext): Vec2 {
  const o = c.camera.position;
  const d = rayDir(x, y, c, dir);
  const t = d.y < -0.004 ? -o.y / d.y : 260;
  return { x: o.x + d.x * t, z: o.z + d.z * t };
}

/** Onde o raio do pixel cruza o plano do gol de ataque. */
function goalPlaneAt(x: number, y: number, c: AimContext): { x: number; y: number } | null {
  const o = c.camera.position;
  const d = rayDir(x, y, c, dir);
  if (d.z > -0.02) return null;
  const t = (GOAL_Z - o.z) / d.z;
  return { x: o.x + d.x * t, y: o.y + d.y * t };
}

function resample(points: StrokePoint[], n: number): { x: number; y: number }[] {
  const acc = [0];
  for (let i = 1; i < points.length; i++) acc.push(acc[i - 1] + Math.hypot(points[i].x - points[i - 1].x, points[i].y - points[i - 1].y));
  const total = acc[acc.length - 1];
  const out: { x: number; y: number }[] = [];
  let j = 1;
  for (let i = 0; i < n; i++) {
    const d = (i / (n - 1)) * total;
    while (j < acc.length - 1 && acc[j] < d) j++;
    const seg = Math.max(1e-6, acc[j] - acc[j - 1]);
    const k = clamp01((d - acc[j - 1]) / seg);
    out.push({ x: points[j - 1].x + (points[j].x - points[j - 1].x) * k, y: points[j - 1].y + (points[j].y - points[j - 1].y) * k });
  }
  return out;
}

export function strokeLength(points: StrokePoint[]): number {
  let len = 0;
  for (let i = 1; i < points.length; i++) len += Math.hypot(points[i].x - points[i - 1].x, points[i].y - points[i - 1].y);
  return len;
}

/** Força pelo ritmo da mão: devagar é colocado, rápido é pancada. Pausas não contam. */
function strokePower(points: StrokePoint[], height: number): number {
  let len = 0;
  let time = 0;
  for (let i = 1; i < points.length; i++) {
    const d = Math.hypot(points[i].x - points[i - 1].x, points[i].y - points[i - 1].y) / height;
    const dt = Math.max(1, points[i].t - points[i - 1].t) / 1000;
    if (d / dt < 0.2) continue;
    len += d;
    time += dt;
  }
  return time > 0 ? invLerp(0.75, 3.4, len / time) : 0;
}

export const MIN_STROKE = 26;

export function interpret(raw: StrokePoint[], c: AimContext): Intent | null {
  if (raw.length < 2 || strokeLength(raw) < MIN_STROKE) return null;
  return c.mode === 'corrida' ? interpretRun(raw, c) : interpretKick(raw, c);
}

function interpretRun(raw: StrokePoint[], c: AimContext): RunIntent | null {
  const hero = c.world.hero;
  const from: Vec2 = { x: hero.pos.x, z: hero.pos.z };
  const pts = resample(raw, 22).map((p) => groundAt(p.x, p.y, c));
  // O traço pode começar um pouco fora do pé: desloca o início para o jogador
  const ox = from.x - pts[0].x;
  const oz = from.z - pts[0].z;
  const limit = c.ratings.carryRange();
  const path: Vec2[] = [from];
  let length = 0;
  for (let i = 1; i < pts.length; i++) {
    const k = 1 - i / (pts.length - 1);
    const x = clamp(pts[i].x + ox * k, -HALF_W + 0.6, HALF_W - 0.6);
    const z = clamp(pts[i].z + oz * k, -HALF_L + 0.6, HALF_L - 0.6);
    const last = path[path.length - 1];
    const d = Math.hypot(x - last.x, z - last.z);
    if (d < 0.35) continue;
    if (length + d > limit) {
      const f = (limit - length) / d;
      path.push({ x: last.x + (x - last.x) * f, z: last.z + (z - last.z) * f });
      length = limit;
      break;
    }
    length += d;
    path.push({ x, z });
  }
  if (path.length < 2 || length < 0.9) return null;
  return { kind: 'corrida', path, length, label: length >= limit - 0.1 ? 'ARRANCADA' : 'CONDUÇÃO' };
}

function interpretKick(raw: StrokePoint[], c: AimContext): Intent | null {
  const { world } = c;
  // Na cabeçada, o lance parte de onde a bola vai chegar
  const from = c.header && world.flight ? world.flight.flight.to.clone() : world.ball.pos.clone();
  if (c.header) from.y = 1.95;
  const sB = toScreen(from, c);
  const pts = resample(raw, 28);
  const ox = sB.x - pts[0].x;
  const oy = sB.y - pts[0].y;
  const line = pts.map((p, i) => {
    const k = 1 - i / (pts.length - 1);
    return { x: p.x + ox * k, y: p.y + oy * k };
  });
  const end = line[line.length - 1];

  const mate = c.allowPass ? mateUnder(end.x, end.y, c) : null;
  if (!mate && c.allowShot) {
    const g = goalPlaneAt(end.x, end.y, c);
    if (g && Math.abs(g.x) < GOAL_HALF + 1.7 && g.y > -0.05 && g.y < GOAL_H + 1.9 && from.z < 14) return shotFrom(raw, line, from, g, c);
  }
  if (!c.allowPass) {
    // Bola parada só de chute: o fim do traço é levado para o gol mais próximo
    if (!c.allowShot) return null;
    const g = goalPlaneAt(end.x, end.y, c);
    return shotFrom(raw, line, from, { x: clamp(g?.x ?? 0, -GOAL_HALF - 2, GOAL_HALF + 2), y: clamp(g?.y ?? 0.4, 0.2, GOAL_H + 2) }, c);
  }
  return passFrom(line, from, mate, c);
}

/** Companheiro cujo corpo na tela contém o ponto. */
function mateUnder(x: number, y: number, c: AimContext): Agent | null {
  let best: Agent | null = null;
  let bd = Infinity;
  for (const a of c.world.agents) {
    if (a.side !== 0 || a.hero || !a.visible || a.role === 'GOL') continue;
    const feet = toScreen({ x: a.pos.x, y: 0, z: a.pos.z }, c);
    const head = toScreen({ x: a.pos.x, y: 2.15, z: a.pos.z }, c);
    if (feet.w < 1) continue;
    const h = feet.y - head.y;
    const hw = h * 0.34 + 9;
    if (Math.abs(x - feet.x) > hw || y > feet.y + 12 || y < head.y - 8) continue;
    const d = Math.abs(x - feet.x) + Math.abs(y - (feet.y + head.y) / 2) * 0.3;
    if (d < bd) {
      bd = d;
      best = a;
    }
  }
  return best;
}

function shotFrom(raw: StrokePoint[], line: { x: number; y: number }[], from: Vector3, g: { x: number; y: number }, c: AimContext): ShotIntent {
  const { ratings, world } = c;
  // Pequena ajuda: traço em cima da trave vira canto, não erro
  let gx = g.x;
  let gy = Math.max(0.24, g.y);
  if (Math.abs(gx) > GOAL_HALF - 0.32 && Math.abs(gx) < GOAL_HALF + 0.4) gx = Math.sign(gx) * (GOAL_HALF - 0.32);
  if (gy > GOAL_H - 0.3 && gy < GOAL_H + 0.38) gy = GOAL_H - 0.3;
  const to = new Vector3(gx, gy, GOAL_Z);

  const dist = Math.hypot(to.x - from.x, to.z - from.z);
  const power = strokePower(raw, c.height);
  const speed = c.header ? ratings.headerSpeed() : ratings.shotSpeed(power);
  const fits = fitShots(line, from, to, c.camera, c.width, c.height);
  const best = Math.min(...fits.map((f) => f.error));
  // Alturas tão fiéis ao desenho quanto a melhor, da mais rasteira para a mais alta
  const close = fits.filter((f) => f.error <= best + 5 && (!c.header || f.lift <= 1.6));
  const shoot = (f: ShotFit) => {
    const k = ratings.curveFidelity(ratings.isNatural(f.c0 / 4 + f.c1 / 8)) * (c.header ? 0.25 : 1);
    return shotFlight(from, to, speed, f.lift, f.c0 * k, f.c1 * k);
  };
  const low = close[0] ?? fits[0];
  const clear = close.find((f) => !world.shotBlocker(shoot(f), 0, 0.16));
  const curve = c.header ? low : c.loft === 'alta' ? close[close.length - 1] : c.loft === 'rasteira' ? low : clear ?? low;

  const peak = curve.c0 / 4 + curve.c1 / 8;
  const natural = ratings.isNatural(peak);
  const pressure = world.pressure(1, from.x, from.z);
  const flight = shoot(curve);
  const chip = !c.header && flight.lift > 1.7 && flight.dist / flight.T < 19;
  const sigma = c.header ? ratings.headerSigma(dist) : ratings.shotSigma(dist, pressure, power, chip, natural);
  const bend = Math.abs(flight.peakCurve);
  const label = c.header
    ? 'CABEÇADA'
    : chip
      ? dist < 20 ? 'CAVADINHA' : 'POR CIMA'
      : bend > 0.7
        ? natural ? 'CHUTE COM EFEITO' : 'DE TRIVELA'
        : power > 0.62 ? 'PANCADA' : 'CHUTE COLOCADO';
  return { kind: 'chute', flight, power, natural, chip, sigma, label, blocked: world.shotBlocker(flight, 0) !== null };
}

function passFrom(line: { x: number; y: number }[], from: Vector3, mate: Agent | null, c: AimContext): PassIntent | null {
  const { world, ratings } = c;
  const ground = line.map((p) => groundAt(p.x, p.y, c));
  const last = ground[ground.length - 1];
  const target: Vec2 = {
    x: clamp(last.x, -HALF_W + 0.5, HALF_W - 0.5),
    z: clamp(last.z, -HALF_L + 0.5, HALF_L - 0.5),
  };
  let dist = Math.hypot(target.x - from.x, target.z - from.z);
  if (dist < 1.6 && !mate) return null;

  // Desvios laterais do traço projetado no gramado
  const dx = last.x - from.x;
  const dz = last.z - from.z;
  const len2 = Math.max(0.5, dx * dx + dz * dz);
  const len = Math.sqrt(len2);
  const samples = ground.map((p) => ({
    s: clamp01(((p.x - from.x) * dx + (p.z - from.z) * dz) / len2),
    d: ((p.x - from.x) * -dz + (p.z - from.z) * dx) / len,
  }));
  const curve = fitCurve(samples.filter((p) => p.s > 0.03 && p.s < 0.97));

  const inBox = Math.abs(target.x) < BOX_HALF_W - 1 && target.z < -HALF_L + BOX_DEPTH + 1;
  const wide = Math.abs(from.x) > 15 && from.z < -HALF_L + 27;
  const lofted = c.header ? false : c.loft === 'alta' || (c.loft === 'auto' && (dist > 31 || (wide && inBox && dist > 11)));
  const cross = lofted && inBox && dist > 9;

  const baseSpeed = c.header ? 11 : ratings.passSpeed(dist);
  const flightTime = (d: number) => (lofted ? timeForLift(passLift(d, cross)) : d / baseSpeed);

  // Quem recebe: o corpo tocado, ou quem chega primeiro ao ponto desenhado
  let receiver = mate?.idx ?? -1;
  let snapped = false;
  if (mate) {
    const p = world.predict(mate, flightTime(dist));
    target.x = clamp(p.x, -HALF_W + 0.8, HALF_W - 0.8);
    target.z = clamp(p.z, -HALF_L + 0.8, HALF_L - 0.8);
    snapped = true;
  } else {
    let best = Infinity;
    for (const a of world.agents) {
      if (a.side !== 0 || a.hero || !a.visible || a.role === 'GOL') continue;
      const T = flightTime(dist);
      const p = world.predict(a, T);
      const near = Math.hypot(p.x - target.x, p.z - target.z);
      const arrive = Math.hypot(a.pos.x - target.x, a.pos.z - target.z) / (a.topSpeed * 0.92) + 0.2;
      const late = Math.max(0, arrive - T);
      if (near > 9 && late > 0.9) continue;
      const score = Math.min(near, late * 5 + 0.6);
      if (score < best) {
        best = score;
        receiver = a.idx;
      }
    }
    if (receiver >= 0) {
      const p = world.predict(world.agents[receiver], flightTime(dist));
      if (Math.hypot(p.x - target.x, p.z - target.z) < 2) {
        target.x = p.x;
        target.z = p.z;
        snapped = true;
      }
    }
  }
  dist = Math.hypot(target.x - from.x, target.z - from.z);

  const peak = curve.c0 / 4 + curve.c1 / 8;
  const natural = ratings.isNatural(peak);
  const fid = ratings.curveFidelity(natural) * (lofted ? 0.55 : 1);
  const cap = dist * (lofted ? 0.7 : 1.25);
  const c0 = clamp(curve.c0, -cap, cap) * fid;
  const c1 = clamp(curve.c1, -cap, cap) * fid;

  let flight: Flight;
  if (lofted) {
    const to = new Vector3(target.x, cross ? 2.05 : snapped ? 0.9 : BALL_R, target.z);
    flight = loftedPass(from, to, passLift(dist, cross), c0, c1);
  } else {
    let speed = baseSpeed;
    if (receiver >= 0 && !snapped) {
      // Enfiada: a força se ajusta para a bola não fugir de quem corre
      const a = world.agents[receiver];
      const arrive = Math.hypot(a.pos.x - target.x, a.pos.z - target.z) / (a.topSpeed * 0.95) + 0.1;
      speed = clamp(dist / Math.max(arrive, dist / baseSpeed), 9, baseSpeed);
    }
    flight = groundPass(from, new Vector3(target.x, BALL_R, target.z), speed, c0, c1);
  }

  const bend = Math.abs(flight.peakCurve);
  const through = receiver >= 0 && !snapped && target.z < world.agents[receiver].pos.z - 3;
  const label = c.header
    ? 'CASQUINHA'
    : cross
      ? wide ? 'CRUZAMENTO' : 'BOLA NA ÁREA'
      : lofted
        ? dist > 26 ? 'LANÇAMENTO' : 'PASSE POR CIMA'
        : through ? 'ENFIADA' : bend > 1.1 ? 'PASSE COM EFEITO' : 'PASSE RASTEIRO';
  return {
    kind: 'passe', flight, receiver, natural, lofted, cross, label,
    sigma: ratings.passSigma(dist, lofted, natural),
    margin: world.passMargin(flight, 0),
  };
}

/** Execução: o desenho passa pelo pé do jogador e ganha o erro dos atributos. */
export function executeKick(intent: ShotIntent | PassIntent, rng: Rng): Flight {
  const f = intent.flight;
  const to = f.to.clone();
  const wobble = 1 + rng.gauss() * 0.06;
  if (intent.kind === 'chute') {
    to.x += rng.gauss() * intent.sigma * 0.85;
    to.y = Math.max(BALL_R + 0.02, to.y + rng.gauss() * intent.sigma * 0.42);
  } else {
    to.x = clamp(to.x + rng.gauss() * intent.sigma * 0.75, -HALF_W - 1, HALF_W + 1);
    to.z = clamp(to.z + rng.gauss() * intent.sigma * 0.75, -HALF_L - 1, HALF_L + 1);
  }
  return new Flight({
    from: f.from, to, T: f.T * (1 + rng.gauss() * 0.015), lift: f.lift * wobble,
    c0: f.c0 * wobble, c1: f.c1 * wobble, drag: f.drag, grounded: f.grounded,
  });
}
