/**
 * O jogo entre um lance e outro: 22 atletas em formação, trocando passes e disputando a bola.
 * O diretor da partida pode encomendar um desfecho (gol, defesa, para fora) e a simulação
 * constrói a jogada até lá.
 */
import { clamp, clamp01, type Vec2 } from '../core/math';
import type { Rng } from '../core/rng';
import { placeAgent, play, runTo, type Agent, type Side } from './agent';
import { HALF_L, HALF_W } from './constants';
import type { ShotOutcome, World, WorldEvent } from './world';

export interface AmbientHooks {
  /** Gol saiu na simulação. */
  goal(side: Side, scorer: number, assist: number): void;
  /** Finalização que não entrou. */
  chance(side: Side, shooter: number, outcome: ShotOutcome): void;
}

interface Order {
  side: Side;
  outcome: ShotOutcome;
  age: number;
  shot: boolean;
}

export class AmbientSim {
  /** Ritmo do mundo durante a simulação. */
  tempo = 1.45;
  active = false;
  possession: Side = 0;

  private order: Order | null = null;
  private think = 0;
  private shape = 0;
  private wait = 0;
  private idle = 0;
  private resume: (() => void) | null = null;
  private lastPasser = -1;
  private shooter = -1;
  private readonly off: () => void;

  constructor(
    readonly world: World,
    private readonly rng: Rng,
    private readonly hooks: AmbientHooks,
  ) {
    this.off = world.on((e) => this.active && this.onEvent(e));
  }

  dispose() {
    this.off();
  }

  get busy(): boolean {
    return this.order !== null;
  }

  /** Dá a saída no meio-campo. */
  kickoff(side: Side) {
    const w = this.world;
    w.resetBall(0, 0);
    for (const a of w.agents) {
      const s = a.side === 0 ? 1 : -1;
      const { x, y } = a.profile.slot;
      placeAgent(a, x * s * HALF_W * 0.85, s * Math.max(1.2, HALF_L * (1 - y * 0.98) * 0.96), a.side === 0 ? Math.PI : 0);
    }
    const striker = this.front(side);
    placeAgent(striker, 0.4, side === 0 ? 0.7 : -0.7);
    this.begin(side, striker.idx);
  }

  /** Retoma o jogo no meio de campo depois de um lance do jogador. */
  restart(side: Side, x = 0, z = 0) {
    const w = this.world;
    w.resetBall(x, z);
    this.possession = side;
    for (const a of w.agents) {
      const p = this.anchor(a);
      placeAgent(a, p.x + this.rng.range(-1.5, 1.5), p.z + this.rng.range(-1.5, 1.5));
    }
    const n = w.nearest(side, x, z, (a) => a.role !== 'GOL');
    const who = n ? n.agent : this.front(side);
    placeAgent(who, x, z + (side === 0 ? 0.6 : -0.6));
    this.begin(side, who.idx);
  }

  private begin(side: Side, owner: number) {
    this.active = true;
    this.possession = side;
    this.order = null;
    this.resume = null;
    this.wait = 0;
    this.think = 0.4;
    this.shape = 0;
    this.lastPasser = -1;
    this.world.give(owner, true);
  }

  stop() {
    this.active = false;
    this.order = null;
    this.resume = null;
  }

  request(side: Side, outcome: ShotOutcome) {
    this.order = { side, outcome, age: 0, shot: false };
  }

  private front(side: Side): Agent {
    return this.world.team(side).reduce((a, b) => (b.profile.slot.y > a.profile.slot.y ? b : a));
  }

  /** Posição na formação, deslocada pela bola e pela posse. */
  private anchor(a: Agent): Vec2 {
    const s = a.side === 0 ? 1 : -1;
    const b = this.world.ball.pos;
    const prog = clamp01((HALF_L - b.z * s) / (2 * HALF_L));
    const has = this.possession === a.side;
    const { x, y } = a.profile.slot;
    if (a.role === 'GOL') return { x: 0, z: s * (HALF_L - 2) };
    const depth = clamp(y * 0.6 + 0.09 + (prog - 0.5) * 0.58 + (has ? 0.06 : -0.05), 0.07, 0.93);
    return {
      x: clamp(x * s * HALF_W * (has ? 0.92 : 0.68) + b.x * (has ? 0.12 : 0.3), -HALF_W + 1.5, HALF_W - 1.5),
      z: s * (HALF_L - depth * 2 * HALF_L),
    };
  }

  update(realDt: number) {
    const dt = realDt * this.tempo;
    const w = this.world;
    if (this.active) {
      if (this.order && (this.order.age += dt) > 16) this.order = null;
      this.watch(dt);
      this.shape -= dt;
      if (this.shape <= 0) {
        this.shape = 0.32;
        this.keepShape();
      }
      if (this.resume) {
        this.wait -= dt;
        if (this.wait <= 0) {
          const fn = this.resume;
          this.resume = null;
          fn();
        }
      } else if (w.owner >= 0 && !w.kicking) this.withBall(w.agents[w.owner], dt);
    }
    w.update(dt);
  }

  /** Bola perdida num canto sem ninguém: devolve o jogo a quem estiver mais perto. */
  private watch(dt: number) {
    const w = this.world;
    this.idle = w.owner < 0 && !w.flight && !w.kicking && !this.resume ? this.idle + dt : 0;
    if (this.idle < 3.5) return;
    this.idle = 0;
    this.takeOver(this.possession, clamp(w.ball.pos.x, -HALF_W + 2, HALF_W - 2), clamp(w.ball.pos.z, -HALF_L + 8, HALF_L - 8));
  }

  private keepShape() {
    const w = this.world;
    const owner = w.owner;
    const receiver = w.flight?.meta.receiver ?? -1;
    const b = w.ball.pos;
    const defending: Side = this.possession === 0 ? 1 : 0;
    const pressers = w
      .team(defending)
      .filter((a) => a.role !== 'GOL')
      .map((a) => ({ a, d: Math.hypot(a.pos.x - b.x, a.pos.z - b.z) }))
      .sort((p, q) => p.d - q.d)
      .slice(0, 2)
      .map((p) => p.a.idx);
    for (const a of w.agents) {
      if (!a.visible || a.role === 'GOL' || a.idx === owner || a.idx === receiver) continue;
      if (pressers.includes(a.idx) && owner >= 0 && !this.order) {
        const lead = w.predict(w.agents[owner], 0.3);
        const s = a.side === 0 ? 1 : -1;
        runTo(a, lead.x, lead.z + s * (pressers[0] === a.idx ? 0.9 : 3.5), 0.72);
        continue;
      }
      const p = this.anchor(a);
      const d = Math.hypot(p.x - a.pos.x, p.z - a.pos.z);
      if (d > 1.6) runTo(a, p.x + this.rng.range(-1.6, 1.6), p.z + this.rng.range(-1.6, 1.6), clamp(d / 15, 0.28, 0.88));
    }
  }

  private withBall(a: Agent, dt: number) {
    const w = this.world;
    const o = this.order;
    this.possession = a.side;
    this.think -= dt;
    const s = a.side === 0 ? 1 : -1;
    const goalZ = -s * HALF_L;
    const dist = Math.hypot(a.pos.x, a.pos.z - goalZ);

    if (o && !o.shot && a.side !== o.side) {
      // A encomenda é do outro time: alguém rouba a bola
      const thief = w.nearest(o.side, a.pos.x, a.pos.z, (p) => p.role !== 'GOL');
      if (thief) {
        play(thief.agent, 'trap', 0.4);
        w.emit({ type: 'tackle', by: thief.agent.idx, on: a.idx, won: true });
        w.give(thief.agent.idx);
        a.stun = 0.6;
        this.possession = o.side;
        this.think = 0.25;
      }
      return;
    }
    // O jogador só finaliza nos próprios lances; aqui ele serve os companheiros
    if (o && !o.shot && !a.hero && a.role !== 'GOL' && ((dist < 23 && Math.abs(a.pos.x) < 15) || (o.age > 6.5 && dist < 33))) {
      o.shot = true;
      this.shooter = a.idx;
      w.aiShot(a.idx, o.outcome);
      return;
    }
    if (a.role !== 'GOL') {
      const drift = o ? -a.pos.x * 0.25 : Math.sin(w.clock * 0.7 + a.idx) * 5;
      runTo(a, clamp(a.pos.x + drift, -HALF_W + 2, HALF_W - 2), clamp(a.pos.z - s * 9, -HALF_L + 5, HALF_L - 5), o ? 0.88 : 0.6);
    }
    if (this.think > 0) return;
    const to = this.pickPass(a, !!o);
    this.think = this.rng.range(o ? 0.3 : 0.55, o ? 0.7 : 1.4);
    if (!to) return;
    const d = Math.hypot(to.pos.x - a.pos.x, to.pos.z - a.pos.z);
    this.lastPasser = a.idx;
    w.aiPass(a.idx, to.idx, { loft: d > 27, sure: !!o, lead: 0.1 });
  }

  private pickPass(a: Agent, urgent: boolean): Agent | null {
    const w = this.world;
    const s = a.side === 0 ? 1 : -1;
    const options = w.team(a.side).filter((m) => {
      if (m.idx === a.idx || m.stun > 0) return false;
      if (m.role === 'GOL') return false;
      const d = Math.hypot(m.pos.x - a.pos.x, m.pos.z - a.pos.z);
      return d > 5 && d < 40;
    });
    if (!options.length) return null;
    return this.rng.weighted(options, (m) => {
      const d = Math.hypot(m.pos.x - a.pos.x, m.pos.z - a.pos.z);
      const forward = (a.pos.z - m.pos.z) * s;
      const open = Math.min(6, w.nearest(a.side === 0 ? 1 : 0, m.pos.x, m.pos.z)?.d ?? 6);
      const reach = Math.exp(-Math.abs(d - (urgent ? 18 : 13)) / 9);
      const push = urgent ? Math.max(0.02, (forward + 2) / 18) : 0.55 + clamp(forward / 26, -0.35, 0.6);
      const central = urgent ? 1.2 - Math.abs(m.pos.x) / 40 : 1;
      return reach * push * central * (0.3 + open / 6) * (m.hero ? 1.35 : 1);
    });
  }

  private later(seconds: number, fn: () => void) {
    this.wait = seconds;
    this.resume = fn;
  }

  private onEvent(e: WorldEvent) {
    const w = this.world;
    switch (e.type) {
      case 'control':
        this.possession = w.agents[e.who].side;
        this.think = this.rng.range(0.35, 0.9);
        if (w.held) this.fromKeeper(w.agents[e.who], 0.6);
        break;
      case 'save': {
        const o = this.order;
        if (o?.shot) {
          this.order = null;
          this.hooks.chance(o.side, this.shooter, 'defesa');
        }
        if (e.hold) this.fromKeeper(w.agents[e.who], 0.9);
        break;
      }
      case 'goal': {
        const scorer = this.shooter >= 0 ? this.shooter : w.lastTouch;
        const assist = this.lastPasser >= 0 && this.lastPasser !== scorer && w.agents[this.lastPasser].side === e.side ? this.lastPasser : -1;
        this.order = null;
        this.hooks.goal(e.side, scorer, assist);
        break;
      }
      case 'out': {
        const o = this.order;
        if (o?.shot) {
          this.order = null;
          this.hooks.chance(o.side, this.shooter, o.outcome === 'trave' ? 'trave' : 'fora');
        }
        const last: Side = e.last >= 0 ? w.agents[e.last].side : 0;
        const next: Side = last === 0 ? 1 : 0;
        const { x, z } = w.ball.pos;
        this.later(0.8, () => {
          if (e.over === 'fundo') this.goalKick(next);
          else this.takeOver(next, clamp(x, -HALF_W + 0.5, HALF_W - 0.5), clamp(z, -HALF_L + 6, HALF_L - 6));
        });
        break;
      }
      case 'cross':
      case 'landed':
        break;
    }
  }

  private fromKeeper(k: Agent, delay: number) {
    this.possession = k.side;
    this.later(delay, () => {
      const w = this.world;
      const to = this.pickPass(k, false);
      if (!to || w.owner !== k.idx) return;
      const d = Math.hypot(to.pos.x - k.pos.x, to.pos.z - k.pos.z);
      w.aiPass(k.idx, to.idx, { loft: d > 24, sure: true });
    });
  }

  private goalKick(side: Side) {
    const w = this.world;
    const k = w.keeperOf(side);
    if (!k) return;
    const s = side === 0 ? 1 : -1;
    w.resetBall(3, s * (HALF_L - 5));
    placeAgent(k, 3, s * (HALF_L - 4.4), side === 0 ? Math.PI : 0);
    w.give(k.idx, true);
    this.fromKeeper(k, 0.35);
  }

  private takeOver(side: Side, x: number, z: number) {
    const w = this.world;
    const n = w.nearest(side, x, z, (a) => a.role !== 'GOL');
    if (!n) return;
    w.resetBall(x, z);
    n.agent.pos.x = x;
    n.agent.pos.z = z;
    w.give(n.agent.idx, true);
    this.possession = side;
    this.think = 0.5;
  }
}
