/** Atleta em campo: movimento, estado de animação e papel na jogada. */
import { clamp, dampAngle, type Vec2 } from '../core/math';
import type { CharacterSpec } from '../three/character/body';
import { makeAnim, type AnimName, type AnimState } from '../three/character/Character';
import { HALF_L, HALF_W } from './constants';
import { aiSkill } from './ratings';

/** 0 = time do jogador (ataca z negativo), 1 = adversário. */
export type Side = 0 | 1;
export type Role = 'GOL' | 'DEF' | 'MEI' | 'ATA';

export interface AgentProfile {
  id: string;
  name: string;
  number: number;
  ovr: number;
  role: Role;
  /** Posição na formação: x de -1 a 1, y de 0 (próprio gol) a 1 (ataque). */
  slot: { x: number; y: number };
  spec: CharacterSpec;
}

export interface Agent {
  idx: number;
  side: Side;
  role: Role;
  hero: boolean;
  profile: AgentProfile;
  skill: number;
  pos: Vec2;
  vel: Vec2;
  heading: number;
  topSpeed: number;
  accel: number;
  anim: AnimState;
  /** Rotação da cabeça em relação ao corpo. */
  look: number;
  /** Para onde vai, com que fração da velocidade e por quais pontos passa. */
  goal: Vec2 | null;
  pace: number;
  route: Vec2[];
  face: Vec2 | null;
  /** Segundos fora de ação (drible sofrido, queda). */
  stun: number;
  /** Índice do adversário marcado, ou -1. */
  mark: number;
  /** Altura máxima em que o corpo bloqueia um chute (maior na barreira, que salta). */
  reachY: number;
  visible: boolean;
}

export function createAgent(idx: number, side: Side, profile: AgentProfile, hero = false): Agent {
  const skill = aiSkill(profile.ovr);
  return {
    idx, side, hero, profile, skill,
    role: profile.role,
    pos: { x: 0, z: 0 },
    vel: { x: 0, z: 0 },
    heading: side === 0 ? Math.PI : 0,
    topSpeed: 6.5 + skill * 1.9,
    accel: 8.5 + skill * 3.5,
    anim: { ...makeAnim(), celebration: profile.spec.gear.celebration },
    look: 0,
    goal: null,
    pace: 1,
    route: [],
    face: null,
    stun: 0,
    mark: -1,
    reachY: 1.95,
    visible: true,
  };
}

/** Troca quem ocupa a posição: substituições durante a partida. */
export function swapProfile(a: Agent, p: AgentProfile) {
  a.profile = p;
  a.skill = aiSkill(p.ovr);
  a.topSpeed = 6.5 + a.skill * 1.9;
  a.accel = 8.5 + a.skill * 3.5;
  a.anim.celebration = p.spec.gear.celebration;
}

export function placeAgent(a: Agent, x: number, z: number, heading?: number) {
  a.pos.x = clamp(x, -HALF_W - 2.5, HALF_W + 2.5);
  a.pos.z = clamp(z, -HALF_L - 1, HALF_L + 1);
  a.vel.x = a.vel.z = 0;
  a.goal = null;
  a.route = [];
  a.face = null;
  a.stun = 0;
  a.pace = 1;
  a.mark = -1;
  a.reachY = 1.95;
  a.look = 0;
  a.heading = heading ?? (a.side === 0 ? Math.PI : 0);
  play(a, 'move');
}

/** Dispara uma animação do começo. */
export function play(a: Agent, name: AnimName, dur = 1, extra: Partial<AnimState> = {}) {
  a.anim.name = name;
  a.anim.t = 0;
  a.anim.dur = dur;
  a.anim.dir = 0;
  a.anim.height = 0;
  Object.assign(a.anim, extra);
}

/** Animações com fim definido voltam sozinhas para o movimento. */
const TIMED: ReadonlySet<AnimName> = new Set<AnimName>(['kick', 'header', 'trap', 'slide', 'stumble', 'fallen', 'dive']);
/** Durante estas, o corpo não acelera por conta própria. */
const ROOTED: ReadonlySet<AnimName> = new Set<AnimName>(['kick', 'slide', 'stumble', 'fallen', 'dive', 'sad', 'clap', 'celebrate']);

export function runTo(a: Agent, x: number, z: number, pace = 1) {
  if (!a.goal) a.goal = { x, z };
  else {
    a.goal.x = x;
    a.goal.z = z;
  }
  a.pace = pace;
}

export function followRoute(a: Agent, route: Vec2[], pace = 1) {
  a.route = route.slice(1);
  runTo(a, route[0].x, route[0].z, pace);
}

export const speedOf = (a: Agent) => Math.hypot(a.vel.x, a.vel.z);

export function moveAgent(a: Agent, dt: number, ball: { x: number; z: number }) {
  a.anim.t += dt;
  if (TIMED.has(a.anim.name) && a.anim.t >= a.anim.dur) play(a, 'move');
  if (a.stun > 0) a.stun = Math.max(0, a.stun - dt);

  let wantX = 0;
  let wantZ = 0;
  const plane = a.anim.name === 'celebrate' && a.anim.celebration === 'aviao';
  const rooted = ROOTED.has(a.anim.name) && !plane;
  if (a.goal && a.stun <= 0 && !rooted) {
    const dx = a.goal.x - a.pos.x;
    const dz = a.goal.z - a.pos.z;
    const d = Math.hypot(dx, dz);
    const passing = a.route.length > 0;
    if (d < (passing ? 0.7 : 0.18)) {
      a.goal = a.route.shift() ?? null;
    } else {
      const arrive = passing ? 1 : clamp(d / 1.5, 0.16, 1);
      const s = a.topSpeed * a.pace * arrive;
      wantX = (dx / d) * s;
      wantZ = (dz / d) * s;
    }
  }
  const slideOn = a.anim.name === 'slide' || a.anim.name === 'stumble' || (a.anim.name === 'celebrate' && a.anim.celebration === 'joelhos');
  const maxDv = (slideOn ? 5 : rooted ? 13 : a.accel) * dt;
  const dvx = wantX - a.vel.x;
  const dvz = wantZ - a.vel.z;
  const dv = Math.hypot(dvx, dvz);
  const k = dv > maxDv ? maxDv / dv : 1;
  a.vel.x += dvx * k;
  a.vel.z += dvz * k;
  a.pos.x += a.vel.x * dt;
  a.pos.z += a.vel.z * dt;

  const s = speedOf(a);
  if (!rooted) {
    if (s > 0.9) a.heading = dampAngle(a.heading, Math.atan2(a.vel.x, a.vel.z), 11, dt);
    else {
      const f = a.face ?? ball;
      const dx = f.x - a.pos.x;
      const dz = f.z - a.pos.z;
      if (dx * dx + dz * dz > 0.2) a.heading = dampAngle(a.heading, Math.atan2(dx, dz), 7, dt);
    }
  }
  // Cabeça acompanha a bola
  const bearing = Math.atan2(ball.x - a.pos.x, ball.z - a.pos.z) - a.heading;
  const wrapped = Math.atan2(Math.sin(bearing), Math.cos(bearing));
  a.look += ((Math.abs(wrapped) < 1.9 ? wrapped : 0) - a.look) * Math.min(1, dt * 8);
}

/** Afasta corpos sobrepostos. */
export function separate(agents: Agent[], dt: number) {
  for (let i = 0; i < agents.length; i++) {
    const a = agents[i];
    if (!a.visible) continue;
    for (let j = i + 1; j < agents.length; j++) {
      const b = agents[j];
      if (!b.visible) continue;
      const dx = b.pos.x - a.pos.x;
      const dz = b.pos.z - a.pos.z;
      const d2 = dx * dx + dz * dz;
      if (d2 > 0.72 || d2 < 1e-6) continue;
      const d = Math.sqrt(d2);
      const push = Math.min(0.5, (0.85 - d) * 7 * dt) / d;
      a.pos.x -= dx * push;
      a.pos.z -= dz * push;
      b.pos.x += dx * push;
      b.pos.z += dz * push;
    }
  }
}
