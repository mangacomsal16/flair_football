/**
 * Mundo da partida: atletas, bola, passes, chutes, interceptações e goleiros em tempo real.
 * Não conhece React nem regras de carreira; quem decide as jogadas são os controladores
 * (PlayController para os lances do jogador, AmbientSim para o resto do jogo).
 */
import { Vector3 } from 'three';
import { clamp, clamp01, damp, distToSegment, lerp, smoothstep, type Vec2 } from '../core/math';
import type { Rng } from '../core/rng';
import { KICK_CONTACT } from '../three/character/poses';
import { moveAgent, placeAgent, play, runTo, separate, speedOf, type Agent, type Side } from './agent';
import { Ball, type BallHit } from './ball';
import { BALL_R, BOX_DEPTH, BOX_HALF_W, GOAL_H, GOAL_HALF, HALF_L, HALF_W, POST_R } from './constants';
import { Flight, groundPass, liftForTime, loftedPass, shotFlight } from './flight';
import { keeperStats, type HeroRatings } from './ratings';

export type ShotOutcome = 'gol' | 'defesa' | 'fora' | 'trave';

export interface KickMeta {
  by: number;
  /** Companheiro que deve receber, ou -1. */
  receiver: number;
  shot: boolean;
  header?: boolean;
  /** Bola alçada na área: termina em disputa pelo alto. */
  cross?: boolean;
  penalty?: boolean;
  /** Passe garantido: a defesa não tenta cortar. */
  safe?: boolean;
  /** Resultado combinado para os lances simulados. */
  forced?: ShotOutcome;
  power?: number;
}

interface SavePlan {
  keeper: Agent;
  tCross: number;
  react: number;
  success: boolean;
  hold: boolean;
  dx: number;
  dir: number;
  height: number;
  moveX: number;
  startX: number;
  started: boolean;
}

export interface ActiveFlight {
  flight: Flight;
  t: number;
  meta: KickMeta;
  save: SavePlan | null;
}

export type WorldEvent =
  | { type: 'kick'; by: number; power: number; header: boolean; shot: boolean }
  | { type: 'control'; who: number; stolen: boolean; from: number }
  | { type: 'landed'; meta: KickMeta }
  | { type: 'cross'; meta: KickMeta; point: Vec2 }
  | { type: 'block'; who: number; by: number }
  | { type: 'save'; who: number; hold: boolean; by: number }
  | { type: 'goal'; side: Side }
  | { type: 'post' }
  | { type: 'net'; end: 1 | -1; point: Vector3; vel: Vector3 }
  | { type: 'out'; over: 'lateral' | 'fundo'; last: number }
  | { type: 'bounce'; speed: number }
  | { type: 'tackle'; by: number; on: number; won: boolean }
  | { type: 'whistle'; long: boolean };

interface PendingKick {
  delay: number;
  flight: Flight;
  meta: KickMeta;
}

const v1 = new Vector3();
const v2 = new Vector3();

export class World {
  readonly ball = new Ball();
  owner = -1;
  flight: ActiveFlight | null = null;
  lastTouch = -1;
  clock = 0;
  /** Falso depois de gol, saída ou apito: ninguém disputa a bola. */
  live = true;
  /** Goleiro com a bola nas mãos. */
  held = false;
  /** Ajuste de dificuldade somado à qualidade dos adversários. */
  rivalBias = 0;
  /** Goleiros saem do gol quando um atacante aparece sozinho. */
  rush: Record<Side, number> = { 0: 0, 1: 0 };
  /** Controladores que posicionam os goleiros por conta própria desligam isto. */
  autoKeepers = true;
  ratings: HeroRatings | null = null;

  private pending: PendingKick | null = null;
  private listeners = new Set<(e: WorldEvent) => void>();

  constructor(
    readonly agents: Agent[],
    readonly rng: Rng,
    readonly heroIdx: number,
  ) {}

  /* ------------------------------ Eventos ------------------------------ */

  on(fn: (e: WorldEvent) => void): () => void {
    this.listeners.add(fn);
    return () => this.listeners.delete(fn);
  }

  emit(e: WorldEvent) {
    for (const fn of [...this.listeners]) fn(e);
  }

  /* ------------------------------ Consultas ------------------------------ */

  get hero(): Agent {
    return this.agents[this.heroIdx];
  }

  get kicking(): boolean {
    return this.pending !== null;
  }

  team(side: Side): Agent[] {
    return this.agents.filter((a) => a.side === side && a.visible);
  }

  keeperOf(side: Side): Agent | undefined {
    return this.agents.find((a) => a.side === side && a.role === 'GOL' && a.visible);
  }

  /** Habilidade considerando a dificuldade escolhida. */
  skillOf(a: Agent): number {
    return clamp01(a.skill + (a.side === 1 ? this.rivalBias : 0));
  }

  nearest(side: Side, x: number, z: number, filter: (a: Agent) => boolean = () => true): { agent: Agent; d: number } | null {
    let best: Agent | null = null;
    let bd = Infinity;
    for (const a of this.agents) {
      if (a.side !== side || !a.visible || a.stun > 0.2 || !filter(a)) continue;
      const d = Math.hypot(a.pos.x - x, a.pos.z - z);
      if (d < bd) {
        bd = d;
        best = a;
      }
    }
    return best ? { agent: best, d: bd } : null;
  }

  /** Pressão de 0 a 1 sobre um ponto, vinda do time indicado. */
  pressure(side: Side, x: number, z: number): number {
    const n = this.nearest(side, x, z, (a) => a.role !== 'GOL');
    return n ? clamp01(1 - (n.d - 0.9) / 3.2) : 0;
  }

  /** Linha de impedimento do ataque de um lado (penúltimo defensor ou a bola). */
  offsideLine(attacking: Side): number {
    const s = attacking === 0 ? 1 : -1;
    const depths = this.agents
      .filter((a) => a.side !== attacking && a.visible)
      .map((a) => a.pos.z * s)
      .sort((a, b) => a - b);
    const line = Math.min(depths[1] ?? -HALF_L, this.ball.pos.z * s, 0);
    return line * s;
  }

  /** Posição prevista de um atleta seguindo a rota atual. */
  predict(a: Agent, t: number): Vec2 {
    let x = a.pos.x;
    let z = a.pos.z;
    const cruise = a.topSpeed * a.pace;
    const now = speedOf(a);
    // Tempo perdido até atingir a velocidade de cruzeiro
    const lag = Math.max(0, cruise - now) / a.accel / 2;
    let left = cruise * Math.max(0, t - lag);
    for (const p of a.goal ? [a.goal, ...a.route] : []) {
      const d = Math.hypot(p.x - x, p.z - z);
      if (d <= left) {
        x = p.x;
        z = p.z;
        left -= d;
      } else {
        x += ((p.x - x) / d) * left;
        z += ((p.z - z) / d) * left;
        break;
      }
    }
    return { x, z };
  }

  /**
   * Melhor ponto de corte de um adversário sobre um voo.
   * margin > 0 significa que ele alcança a bola; quanto maior, mais folgado.
   */
  bestCut(o: Agent, flight: Flight, from = 0): { t: number; x: number; z: number; margin: number } {
    const s = this.skillOf(o);
    const keeper = o.role === 'GOL';
    const react = lerp(0.42, 0.22, s);
    const reach = keeper ? 1.05 : 0.6 + 0.25 * s;
    const speed = (keeper ? 6 : o.topSpeed) * 0.88;
    const steps = 28;
    let best = { t: -1, x: 0, z: 0, margin: -99 };
    for (let i = 1; i <= steps; i++) {
      const t = (i / steps) * flight.T;
      if (t < from + 0.05) continue;
      flight.at(t, v1);
      if (v1.y > (keeper ? 2.5 : 1.75)) continue;
      const d = Math.hypot(v1.x - o.pos.x, v1.z - o.pos.z);
      const move = Math.max(0, t - from - react);
      const can = reach + speed * move - Math.min(0.5, move) * 0.8;
      const margin = can - d;
      if (margin > 0) return { t, x: v1.x, z: v1.z, margin };
      if (margin > best.margin) best = { t, x: v1.x, z: v1.z, margin };
    }
    return best;
  }

  /** Folga da melhor interceptação adversária: > 0 perigo, < -1 livre. */
  passMargin(flight: Flight, attacking: Side): number {
    let worst = -99;
    for (const o of this.agents) {
      if (o.side === attacking || !o.visible || o.stun > 0) continue;
      if (o.role === 'GOL' && Math.abs(flight.to.z - o.pos.z) > 9) continue;
      worst = Math.max(worst, this.bestCut(o, flight).margin);
    }
    return worst;
  }

  /** Defensor que bloquearia um chute, ou null. */
  shotBlocker(flight: Flight, attacking: Side, margin = 0): Agent | null {
    for (let i = 1; i <= 30; i++) {
      flight.at((i / 30) * flight.T, v1);
      if (v1.y > 2.4 + margin) continue;
      for (const o of this.agents) {
        if (o.side === attacking || !o.visible || o.role === 'GOL' || o.stun > 0 || v1.y > o.reachY + margin) continue;
        if (Math.hypot(v1.x - o.pos.x, v1.z - o.pos.z) < 0.4 + 0.16 * this.skillOf(o)) return o;
      }
    }
    return null;
  }

  /** Qualidade de uma chance de 0 a 1, por distância, ângulo e pressão. */
  shotQuality(side: Side, x: number, z: number): number {
    const gz = side === 0 ? -HALF_L : HALF_L;
    const d = Math.hypot(x, z - gz);
    if (d > 32) return 0;
    const depth = Math.abs(z - gz);
    const angle = Math.atan2(GOAL_HALF * 2 * depth, Math.max(0.5, x * x + depth * depth - GOAL_HALF * GOAL_HALF));
    const base = clamp01(angle / 1.25) * Math.exp(-d / 17) * 1.9;
    return clamp01(base * (1 - 0.45 * this.pressure(side === 0 ? 1 : 0, x, z)));
  }

  /* ------------------------------ Controle ------------------------------ */

  /** Limpa a jogada anterior e deixa a bola parada num ponto. */
  resetBall(x: number, z: number) {
    this.owner = -1;
    this.flight = null;
    this.pending = null;
    this.held = false;
    this.live = true;
    this.lastTouch = -1;
    this.rush[0] = this.rush[1] = 0;
    this.autoKeepers = true;
    this.ball.place(x, z);
  }

  give(idx: number, snap = false) {
    const a = this.agents[idx];
    this.owner = idx;
    this.lastTouch = idx;
    this.flight = null;
    this.pending = null;
    this.held = false;
    if (snap) {
      const p = this.feet(a, v1);
      this.ball.place(p.x, p.z);
    } else this.ball.vel.set(0, 0, 0);
  }

  private feet(a: Agent, out: Vector3): Vector3 {
    const s = speedOf(a);
    const push = 0.58 + Math.min(0.75, s * 0.07) + Math.abs(Math.sin(this.clock * 8.5)) * Math.min(0.3, s * 0.035);
    return out.set(a.pos.x + Math.sin(a.heading) * push, BALL_R, a.pos.z + Math.cos(a.heading) * push);
  }

  /** Inicia a animação e solta a bola no instante do contato. */
  kick(by: number, flight: Flight, meta: KickMeta, dur = 0.5) {
    const a = this.agents[by];
    const dx = flight.to.x - flight.from.x;
    const dz = flight.to.z - flight.from.z;
    a.heading = Math.atan2(dx, dz) - clamp(flight.c0 / Math.max(6, flight.dist), -0.4, 0.4);
    a.goal = null;
    a.route = [];
    this.owner = -1;
    this.held = false;
    this.flight = null;
    this.live = true;
    this.lastTouch = by;
    this.ball.place(flight.from.x, flight.from.z, flight.from.y);
    if (meta.header) {
      play(a, 'header', 0.62);
      this.pending = { delay: 0.24, flight, meta };
    } else {
      const left = a.hero && this.ratings?.foot === 'esquerdo';
      play(a, 'kick', dur, { side: left ? 1 : -1, power: meta.shot ? 1 : clamp(flight.dist / 34, 0.25, 0.85) });
      this.pending = { delay: dur * KICK_CONTACT, flight, meta };
    }
  }

  /** Solta a bola já, sem animação de preparo (cabeçada na hora certa). */
  strike(flight: Flight, meta: KickMeta) {
    this.owner = -1;
    this.held = false;
    this.live = true;
    this.lastTouch = meta.by;
    this.launch({ delay: 0, flight, meta });
  }

  private launch({ flight, meta }: PendingKick) {
    const af: ActiveFlight = { flight, t: 0, meta, save: null };
    this.flight = af;
    this.ball.place(flight.from.x, flight.from.z, flight.from.y);
    this.emit({ type: 'kick', by: meta.by, power: meta.power ?? (meta.shot ? 0.9 : 0.45), header: !!meta.header, shot: meta.shot });
    if (meta.shot) af.save = this.planSave(af);
    this.reactToFlight(af);
  }

  /** Quem recebe corre até a bola; quem defende tenta cortar. */
  private reactToFlight({ flight, meta }: ActiveFlight) {
    const side = this.agents[meta.by].side;
    const target = flight.to;
    if (meta.receiver >= 0) {
      const r = this.agents[meta.receiver];
      r.route = [];
      runTo(r, target.x, target.z, 1);
    }
    if (meta.forced || meta.safe) return;
    const chasers: { a: Agent; d: number }[] = [];
    for (const o of this.agents) {
      if (o.side === side || !o.visible || o.stun > 0 || o.hero) continue;
      if (o.role === 'GOL') {
        // Goleiro sai do gol em enfiadas que ele alcança antes de todo mundo
        if (!meta.shot && Math.abs(target.z - o.pos.z) < 9 && this.bestCut(o, flight).margin > 0.2) {
          const c = this.bestCut(o, flight);
          runTo(o, c.x, c.z, 1);
        }
        continue;
      }
      const cut = this.bestCut(o, flight);
      if (cut.margin > -0.15) {
        o.route = [];
        runTo(o, cut.x, cut.z, 1);
      } else chasers.push({ a: o, d: Math.hypot(o.pos.x - target.x, o.pos.z - target.z) });
    }
    if (meta.shot) return;
    chasers.sort((p, q) => p.d - q.d);
    const goalSide = side === 0 ? -1 : 1;
    chasers.slice(0, 2).forEach(({ a }, i) => {
      a.route = [];
      runTo(a, target.x + (i ? 1.6 : 0.5) * Math.sign(a.pos.x - target.x || 1), target.z + goalSide * (1.1 + i * 1.6), 1);
    });
  }

  /* ------------------------------ Atualização ------------------------------ */

  update(dt: number) {
    if (dt <= 0) return;
    this.clock += dt;
    for (const a of this.agents) if (a.visible) moveAgent(a, dt, this.ball.pos);
    separate(this.agents, dt);

    if (this.pending) {
      this.pending.delay -= dt;
      if (this.pending.delay <= 0) {
        const p = this.pending;
        this.pending = null;
        this.launch(p);
      }
    } else if (this.owner >= 0) this.carry(dt);
    else if (this.flight) this.advanceFlight(this.flight, dt);
    else {
      this.ball.step(dt, (h) => this.onHit(h));
      if (this.live) this.contestLoose();
    }
    if (this.autoKeepers) this.positionKeepers();
  }

  private carry(dt: number) {
    const a = this.agents[this.owner];
    const p = this.ball.pos;
    if (this.held) {
      v1.set(a.pos.x + Math.sin(a.heading) * 0.42, 1.3, a.pos.z + Math.cos(a.heading) * 0.42);
      p.lerp(v1, Math.min(1, dt * 18));
      return;
    }
    this.feet(a, v1);
    p.x = damp(p.x, v1.x, 20, dt);
    p.z = damp(p.z, v1.z, 20, dt);
    p.y = damp(p.y, BALL_R, 14, dt);
    this.ball.vel.set(a.vel.x, 0, a.vel.z);
  }

  private advanceFlight(af: ActiveFlight, dt: number) {
    const { flight, meta } = af;
    const t0 = af.t;
    const t1 = Math.min(flight.T, t0 + dt);
    const prev = v2.copy(this.ball.pos);
    af.t = t1;
    flight.at(t1, this.ball.pos);

    if (af.save && this.updateSave(af, t0, t1)) return;
    if (!meta.forced && this.checkBodies(af, prev, t1)) return;

    // Perto da linha do gol a física livre assume, para trave e rede serem reais
    const nearLine = meta.shot && Math.abs(this.ball.pos.z) > HALF_L - 0.5;
    if (nearLine || t1 >= flight.T) {
      flight.velocity(t1, this.ball.vel);
      this.flight = null;
      if (meta.cross) this.emit({ type: 'cross', meta, point: { x: this.ball.pos.x, z: this.ball.pos.z } });
      else if (!meta.shot) {
        if (!flight.grounded) {
          if (this.receiveLoft(meta)) return;
          // Bola longa sem dono perde força no quique em vez de correr até a linha
          this.ball.vel.x *= 0.55;
          this.ball.vel.z *= 0.55;
        }
        this.emit({ type: 'landed', meta });
      }
    }
  }

  /** Domínio de bola longa: vale o alcance da perna, se nenhum rival estiver mais perto. */
  private receiveLoft(meta: KickMeta): boolean {
    const r = meta.receiver >= 0 ? this.agents[meta.receiver] : null;
    if (!r || r.stun > 0) return false;
    const p = this.ball.pos;
    const d = Math.hypot(r.pos.x - p.x, r.pos.z - p.z);
    const rival = this.nearest(r.side === 0 ? 1 : 0, p.x, p.z);
    if (d > 2.3 || (rival && rival.d < d - 0.35)) return false;
    this.takeBall(r, false, meta.by);
    return true;
  }

  /** Contato da bola em voo com corpos: bloqueio, corte ou domínio. */
  private checkBodies(af: ActiveFlight, prev: Vector3, t: number): boolean {
    const { meta, flight } = af;
    const p = this.ball.pos;
    const side = this.agents[meta.by].side;
    for (const a of this.agents) {
      if (!a.visible || a.idx === meta.by || a.stun > 0) continue;
      const rival = a.side !== side;
      if (!rival && meta.shot) continue;
      if (rival && meta.safe) continue;
      if (a.role === 'GOL' && rival && meta.shot) continue;
      const { d } = distToSegment(a.pos.x, a.pos.z, prev, p);
      const s = this.skillOf(a);
      if (rival) {
        const heroCut = a.hero && this.ratings ? this.ratings.interceptReach() : 0;
        const reach = meta.shot ? 0.38 + 0.16 * s : Math.max(heroCut, a.role === 'GOL' ? 1.05 : 0.6 + 0.25 * s);
        const top = a.role === 'GOL' ? 2.5 : meta.shot ? a.reachY : 1.75;
        if (d > reach || p.y > top) continue;
        if (meta.shot) {
          this.deflect(af, a, t);
          return true;
        }
        this.takeBall(a, true, meta.by);
        return true;
      }
      const wanted = a.idx === meta.receiver;
      if (t < 0.12 || p.y > 1.9 || meta.cross) continue;
      if (d < (wanted ? 1.15 : 0.7) && (wanted || t > flight.T * 0.55)) {
        this.takeBall(a, false, meta.by);
        return true;
      }
    }
    return false;
  }

  private deflect(af: ActiveFlight, a: Agent, t: number) {
    const v = af.flight.velocity(t, new Vector3());
    const back = a.side === 1 ? 1 : -1;
    this.flight = null;
    this.ball.vel.set(v.x * 0.2 + this.rng.range(-5, 5), this.rng.range(1.5, 4.5), back * Math.abs(v.z) * this.rng.range(0.12, 0.34));
    this.lastTouch = a.idx;
    play(a, 'trap', 0.4, { side: this.rng.sign() });
    this.emit({ type: 'block', who: a.idx, by: af.meta.by });
  }

  private takeBall(a: Agent, stolen: boolean, from: number) {
    const fast = this.ball.speed > 6 || this.flight !== null;
    this.give(a.idx);
    if (a.role === 'GOL') this.held = true;
    else if (fast) play(a, 'trap', 0.32, { side: a.pos.x > this.ball.pos.x ? -1 : 1 });
    this.emit({ type: 'control', who: a.idx, stolen, from });
  }

  /** Bola solta: os mais próximos correm nela e o primeiro a chegar domina. */
  private contestLoose() {
    const { pos, vel } = this.ball;
    const speed = this.ball.speed;
    let best: Agent | null = null;
    let bd = 0.95;
    for (const a of this.agents) {
      if (!a.visible || a.stun > 0 || a.anim.name === 'dive' || a.anim.name === 'fallen') continue;
      const d = Math.hypot(a.pos.x - pos.x, a.pos.z - pos.z);
      if (d < bd) {
        bd = d;
        best = a;
      }
    }
    if (best && pos.y < 1.4 && speed < 17) {
      const last = this.lastTouch >= 0 ? this.agents[this.lastTouch] : null;
      this.takeBall(best, !!last && last.side !== best.side, this.lastTouch);
      return;
    }
    const px = pos.x + vel.x * 0.45;
    const pz = pos.z + vel.z * 0.45;
    for (const side of [0, 1] as const) {
      const n = this.nearest(side, px, pz, (a) => a.role !== 'GOL' || Math.abs(pos.z) > HALF_L - 7);
      if (n) {
        n.agent.route = [];
        runTo(n.agent, clamp(px, -HALF_W, HALF_W), clamp(pz, -HALF_L, HALF_L), 1);
      }
    }
  }

  private onHit(h: BallHit) {
    switch (h.type) {
      case 'goal':
        this.live = false;
        this.emit({ type: 'goal', side: h.end === -1 ? 0 : 1 });
        break;
      case 'out':
        if (!this.live) return;
        this.live = false;
        this.emit({ type: 'out', over: h.over, last: this.lastTouch });
        break;
      case 'post':
        this.emit({ type: 'post' });
        break;
      case 'net':
        this.emit(h);
        break;
      case 'bounce':
        this.emit(h);
        break;
    }
  }

  /* ------------------------------ Goleiros ------------------------------ */

  private positionKeepers() {
    const b = this.ball.pos;
    for (const side of [0, 1] as const) {
      const k = this.keeperOf(side);
      if (!k || k.anim.name === 'dive' || k.anim.name === 'fallen' || this.owner === k.idx || !this.live) continue;
      if (this.flight && (this.flight.save?.keeper === k || this.flight.meta.shot)) continue;
      const gz = side === 0 ? HALF_L : -HALF_L;
      const dx = b.x;
      const dz = b.z - gz;
      const d = Math.max(0.5, Math.hypot(dx, dz));
      const off = this.rush[side] > 0 ? Math.min(this.rush[side], d * 0.55) : clamp(d * 0.085, 0.6, 5);
      const x = clamp((dx / d) * off, -GOAL_HALF + 0.5, GOAL_HALF - 0.5);
      const z = gz + (dz / d) * off;
      if (this.flight && k.goal && Math.hypot(k.goal.x - x, k.goal.z - z) > 4) continue;
      runTo(k, x, z, this.rush[side] > 0 ? 0.95 : 0.6);
      const close = d < 34;
      if (close && speedOf(k) < 1.6 && k.anim.name === 'move') play(k, 'ready');
      else if ((!close || speedOf(k) > 2.4) && k.anim.name === 'ready') play(k, 'move');
    }
  }

  private planSave(af: ActiveFlight): SavePlan | null {
    const { flight, meta } = af;
    const shooter = this.agents[meta.by];
    const keeper = this.keeperOf(shooter.side === 0 ? 1 : 0);
    if (!keeper || keeper.stun > 0) return null;
    const skill = this.skillOf(keeper);
    const st = keeperStats(skill);
    let tCross = flight.timeAtZ(keeper.pos.z);
    if (tCross < 0) tCross = flight.T;
    const p = flight.at(tCross, new Vector3());
    const dx = p.x - keeper.pos.x;

    let react = st.react + this.rng.range(-0.03, 0.05);
    react += Math.min(0.15, Math.abs(flight.peakCurve) * 0.055);
    // Corpos na frente atrapalham a visão
    for (const a of this.agents) {
      if (a.role === 'GOL' || a.idx === meta.by || !a.visible) continue;
      if (distToSegment(a.pos.x, a.pos.z, flight.from, keeper.pos).d < 0.55) react += 0.035;
    }
    // Na cabeçada o goleiro já acompanhou o cruzamento e está armado
    if (meta.header) react = Math.max(0.08, react - 0.16);
    let wrongSide = false;
    if (meta.penalty) {
      const reads = this.rng.chance(0.46 + skill * 0.16);
      wrongSide = !reads && Math.abs(dx) > 0.9;
      react = reads ? 0 : 0.12;
    }
    // Bola lenta dá tempo de um passo lateral antes do mergulho
    const shuffle = meta.penalty ? 0 : Math.max(0, tCross - react - 0.72) * 2.3;
    const reach = Math.min(st.maxReach + shuffle, (meta.penalty ? 0.95 : 0.7) + Math.max(0, tCross - react) * st.speed);
    const high = p.y > 1.85 ? (p.y - 1.85) * 1.5 : 0;
    const low = p.y < 0.4 ? 0.22 : 0;
    const need = Math.hypot(Math.abs(dx) + low, high);
    const inFrame = Math.abs(flight.to.x) < GOAL_HALF + 0.12 && flight.to.y < GOAL_H + 0.1;
    let success = !wrongSide && inFrame && need < reach && p.y < 2.75;
    if (meta.forced) success = meta.forced === 'defesa';
    const speed = flight.dist / flight.T;
    const hold = success && reach - need > 0.7 && speed < 24 && this.rng.chance(0.5 + skill * 0.4);

    const facing = keeper.side === 1 ? 1 : -1;
    const way = (wrongSide ? -1 : 1) * Math.sign(dx || 1);
    const stretch = clamp(Math.abs(dx) / 1.55, 0.05, 1);
    const cover = success ? Math.max(0, Math.abs(dx) - 1.5 * stretch) : Math.min(Math.max(0, Math.abs(dx) - 1.7), Math.max(0, reach - 1.2));
    return {
      keeper, tCross, react: Math.min(react, tCross * 0.7), success, hold, dx,
      dir: way * facing * stretch,
      height: clamp01(p.y / 2.3),
      moveX: way * (wrongSide ? 1.4 : cover),
      startX: keeper.pos.x,
      started: false,
    };
  }

  /** Mergulho do goleiro; devolve true se a defesa encerrou o voo. */
  private updateSave(af: ActiveFlight, t0: number, t1: number): boolean {
    const s = af.save!;
    const k = s.keeper;
    if (!s.started && t1 >= s.react) {
      s.started = true;
      s.startX = k.pos.x;
      k.goal = null;
      k.heading = k.side === 1 ? 0 : Math.PI;
      play(k, 'dive', Math.max(0.62, (s.tCross - s.react) / 0.42), { dir: s.dir, height: s.height });
    }
    if (s.started) {
      const u = clamp01((t1 - s.react) / Math.max(0.05, s.tCross - s.react));
      k.pos.x = s.startX + s.moveX * smoothstep(u);
      k.vel.x = k.vel.z = 0;
    }
    if (!s.success || t1 < s.tCross || t0 >= s.tCross) return false;
    this.flight = null;
    this.lastTouch = k.idx;
    if (s.hold) {
      this.owner = k.idx;
      this.held = true;
      this.ball.vel.set(0, 0, 0);
    } else {
      const out = k.side === 1 ? 1 : -1;
      const wide = this.rng.chance(0.7);
      this.ball.vel.set(
        Math.sign(s.dx || this.rng.sign()) * this.rng.range(wide ? 6 : 2.5, wide ? 10 : 5.5),
        this.rng.range(1.5, 4.5),
        out * (wide ? this.rng.range(-3, 1.5) : this.rng.range(3, 7)),
      );
    }
    this.emit({ type: 'save', who: k.idx, hold: s.hold, by: af.meta.by });
    return true;
  }

  /* ------------------------------ Ações da IA ------------------------------ */

  /** Chute (ou cabeçada) de um atleta da IA. Com "forced", o desfecho é garantido. */
  aiShot(by: number, forced?: ShotOutcome, header = false, penalty = false) {
    const a = this.agents[by];
    const gz = a.side === 0 ? -HALF_L : HALF_L;
    const from = this.ball.pos.clone();
    if (header) from.y = Math.max(from.y, 1.95);
    const dist = Math.hypot(from.x, from.z - gz);
    const keeper = this.keeperOf(a.side === 0 ? 1 : 0);
    const kx = keeper?.pos.x ?? 0;
    const s = this.skillOf(a);
    const r = this.rng;
    // Canto mais aberto em relação ao goleiro
    const corner = kx > 0.4 ? -1 : kx < -0.4 ? 1 : r.sign();
    const sigma = lerp(1.35, 0.42, s) * clamp(dist / 16, 0.5, 1.8) * (header ? 1.25 : 1);
    let x = corner * (GOAL_HALF - r.range(0.45, 1.35)) + r.gauss() * sigma;
    let y = r.range(0.25, header ? 1.7 : 2.1) + r.gauss() * sigma * 0.35;
    if (forced === 'gol') {
      x = corner * r.range(2.5, 3.6);
      y = r.range(0.3, 2.3);
    } else if (forced === 'defesa') {
      x = clamp(kx + r.sign() * r.range(0.4, 2.1), -3.6, 3.6);
      y = r.range(0.4, 2);
    } else if (forced === 'fora') {
      if (r.chance(0.55)) x = corner * r.range(4.9, 7.2);
      else y = r.range(3.3, 5);
    } else if (forced === 'trave') {
      x = corner * (GOAL_HALF + POST_R + 0.03);
      y = r.range(0.5, 1.9);
    }
    y = Math.max(BALL_R + 0.02, y);
    const speed = header ? lerp(12, 17, s) : lerp(19.5, 28, s) * r.range(0.9, 1.08);
    const curve = header ? 0 : r.range(-0.12, 0.12) * dist;
    const flight = shotFlight(from, new Vector3(x, y, gz), speed, 0, curve, 0);
    this.kick(by, flight, { by, receiver: -1, shot: true, header, forced, penalty }, 0.46);
  }

  /** Passe da IA para um companheiro, na frente da corrida dele. */
  aiPass(by: number, to: number, opts: { loft?: boolean; lead?: number; cross?: boolean; sure?: boolean; speed?: number } = {}) {
    const from = this.ball.pos.clone();
    const r = this.agents[to];
    const d0 = Math.hypot(r.pos.x - from.x, r.pos.z - from.z);
    const speed = opts.speed ?? clamp(11.5 + d0 * 0.22, 11.5, 19);
    let T = opts.loft ? 1 + d0 * 0.022 : d0 / speed;
    let p = this.predict(r, T);
    T = opts.loft ? T : Math.hypot(p.x - from.x, p.z - from.z) / speed;
    p = this.predict(r, T + (opts.lead ?? 0));
    const s = this.skillOf(this.agents[by]);
    const e = opts.sure ? 0.15 : lerp(1.1, 0.3, s) * clamp(d0 / 20, 0.3, 1.6);
    const target = new Vector3(
      clamp(p.x + this.rng.gauss() * e, -HALF_W + 0.8, HALF_W - 0.8),
      BALL_R,
      clamp(p.z + this.rng.gauss() * e, -HALF_L + 1, HALF_L - 1),
    );
    let flight: Flight;
    if (opts.loft) {
      target.y = opts.cross ? 2.05 : 0.9;
      flight = loftedPass(from, target, Math.max(1.4, liftForTime(T)), this.rng.range(-0.1, 0.1) * d0);
    } else flight = groundPass(from, target, speed, this.rng.range(-0.12, 0.12) * d0);
    this.kick(by, flight, { by, receiver: to, shot: false, cross: opts.cross, safe: opts.sure }, 0.4);
  }

  /** Disputa de bola aérea num ponto; devolve quem ganhou. */
  aerialWinner(point: Vec2, boost: Partial<Record<Side, number>> = {}): Agent | null {
    let best: Agent | null = null;
    let top = -Infinity;
    for (const a of this.agents) {
      if (!a.visible || a.stun > 0) continue;
      const d = Math.hypot(a.pos.x - point.x, a.pos.z - point.z);
      const keeper = a.role === 'GOL';
      if (d > (keeper ? 2.4 : 2)) continue;
      const inBox = Math.abs(point.x) < BOX_HALF_W && Math.abs(point.z) > HALF_L - BOX_DEPTH;
      if (keeper && !inBox) continue;
      const base = a.hero && this.ratings ? this.ratings.aerialPower() : this.skillOf(a);
      const score = base * 0.6 + (keeper ? 0.3 : 0) + (boost[a.side] ?? 0) - d * 0.34 + this.rng.range(-0.22, 0.22);
      if (score > top) {
        top = score;
        best = a;
      }
    }
    return best;
  }

  /** Afastada da defesa para longe da área. */
  clearBall(by: number, header = false) {
    const a = this.agents[by];
    const away = a.side === 1 ? 1 : -1;
    const from = this.ball.pos.clone();
    if (header) from.y = Math.max(1.9, from.y);
    const to = new Vector3(clamp(from.x + this.rng.sign() * this.rng.range(10, 20), -HALF_W + 1, HALF_W - 1), BALL_R, from.z + away * this.rng.range(16, 28));
    this.kick(by, loftedPass(from, to, 3.4), { by, receiver: -1, shot: false, header }, 0.4);
  }

  /** Coloca todos num esquema com reposicionamento imediato. */
  arrange(places: { idx: number; x: number; z: number; heading?: number }[]) {
    for (const p of places) placeAgent(this.agents[p.idx], p.x, p.z, p.heading);
  }
}
