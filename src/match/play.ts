/**
 * Um lance do jogador, do começo ao fim.
 *
 * intro → live (bola chegando) → aim (câmera lenta, o jogador desenha) → ball/carry (execução)
 * → de volta para aim, rebote ou fim. Tudo acontece no World em tempo real.
 */
import { Vector3 } from 'three';
import { clamp, damp, dampAngle, lerp, type Vec2 } from '../core/math';
import type { Rng } from '../core/rng';
import { followRoute, play, runTo, speedOf, type Agent, type Side } from './agent';
import { BALL_R, BOX_DEPTH, BOX_HALF_W, HALF_L, HALF_W } from './constants';
import { groundPass } from './flight';
import type { CameraShot } from './camera';
import type { HeroRatings } from './ratings';
import type { MomentKind, PlaySetup } from './scenarios';
import { executeKick, type Intent, type PassIntent, type ShotIntent } from './stroke';
import type { KickMeta, ShotOutcome, World, WorldEvent } from './world';

export type PlayPhase = 'intro' | 'live' | 'aim' | 'carry' | 'defend' | 'ball' | 'rebound' | 'end';

export type PlayEnd =
  | 'gol' | 'assistencia' | 'golTime' | 'defesa' | 'fora' | 'trave' | 'bloqueio' | 'interceptado' | 'perdeu'
  | 'segue' | 'tempo' | 'sofreu' | 'evitou' | 'falta' | 'faltaCometida';

export interface PlayTally {
  goals: number;
  assists: number;
  shots: number;
  onTarget: number;
  passes: number;
  passesOk: number;
  keyPasses: number;
  dribbles: number;
  dribblesLost: number;
  tackles: number;
  interceptions: number;
  foulsWon: number;
  foulsMade: number;
  yellows: number;
  lost: number;
}

export const emptyTally = (): PlayTally => ({
  goals: 0, assists: 0, shots: 0, onTarget: 0, passes: 0, passesOk: 0, keyPasses: 0, dribbles: 0, dribblesLost: 0,
  tackles: 0, interceptions: 0, foulsWon: 0, foulsMade: 0, yellows: 0, lost: 0,
});

export function addTally(into: PlayTally, from: PlayTally) {
  for (const k of Object.keys(into) as (keyof PlayTally)[]) into[k] += from[k];
}

export interface PlayResult {
  end: PlayEnd;
  goal: Side | null;
  scorer: number;
  assist: number;
  tally: PlayTally;
  /** Novo lance que nasce deste (falta ou pênalti sofrido). */
  follow?: MomentKind;
}

export type Tone = 'gol' | 'bom' | 'neutro' | 'ruim';

export interface PlayHooks {
  flash(text: string, tone: Tone): void;
}

const MAX_TOUCHES = 5;

/** O que a camada de desenho e a câmera precisam saber de um lance ou de um treino. */
export interface Playable {
  readonly canDraw: boolean;
  readonly allowRun: boolean;
  readonly allowKick: boolean;
  readonly allowShot: boolean;
  readonly allowPass: boolean;
  readonly headerAim: boolean;
  readonly aimLeft: number;
  readonly aimTotal: number;
  submit(intent: Intent): boolean;
  shot(): CameraShot;
  /** Caminho provável da jogada adversária, em lances de defesa. */
  threat?(): [Vec2, Vec2] | null;
}

export class PlayController implements Playable {
  phase: PlayPhase = 'intro';
  t = 0;
  aimLeft = 0;
  aimTotal = 1;
  headerAim = false;
  done = false;
  result: PlayResult | null = null;
  touches = 0;
  readonly tally = emptyTally();
  /** Velocidade atual do mundo, suavizada. */
  scale = 1;

  private worldT = 0;
  private endHold = 1.2;
  private fallback: PlayEnd = 'segue';
  private heroPassed = false;
  private returns = 0;
  private brain: { who: number; t: number; tries: number } | null = null;
  private approach: { flight: ReturnType<typeof executeKick>; meta: KickMeta } | null = null;
  private header: { flight: ReturnType<typeof executeKick>; meta: KickMeta; started: boolean } | null = null;
  private lastShooter = -1;
  private duels = new Set<number>();
  private defending = false;
  private passed = false;
  private tackleWait = 0;
  private holdTime = 0;
  private think = 0;
  private readonly off: () => void;

  constructor(
    readonly world: World,
    readonly ratings: HeroRatings,
    readonly setup: PlaySetup,
    private readonly rng: Rng,
    private readonly hooks: PlayHooks,
  ) {
    this.off = world.on((e) => this.onEvent(e));
    this.defending = setup.start === 'defesa';
    if (setup.start === 'parada') world.live = false;
  }

  dispose() {
    this.off();
  }

  /* ------------------------------ Entrada ------------------------------ */

  get canDraw(): boolean {
    return this.phase === 'aim' && !this.approach && !this.header;
  }

  get allowRun(): boolean {
    return this.phase === 'aim' && this.setup.only !== 'chute' && (this.defending || (this.setup.canRun && !this.headerAim && this.touches <= MAX_TOUCHES));
  }

  get allowKick(): boolean {
    return this.phase === 'aim' && !this.defending && this.setup.only !== 'corrida';
  }

  get allowShot(): boolean {
    return this.allowKick && this.setup.kind !== 'escanteio';
  }

  get allowPass(): boolean {
    return this.allowKick && !this.setup.penalty && this.setup.only !== 'chute';
  }

  /** Enquadramento pedido à câmera neste instante. */
  shot(): CameraShot {
    const { world: w, setup, phase } = this;
    const style = this.defending || setup.start === 'defesa' && this.touches <= 1 ? 'defesa' : this.touches > 1 && setup.camera !== 'campo' ? this.styleHere() : setup.camera;
    if (phase === 'end' && this.result?.goal != null && this.t > 0.7) return { kind: 'festa', who: this.result.scorer >= 0 ? this.result.scorer : w.heroIdx };
    if (phase === 'intro' || phase === 'aim' || phase === 'live' || phase === 'defend') return { kind: 'lance', style, focus: this.focus() };
    const f = w.flight;
    const shot = f ? f.meta.shot : phase !== 'carry' && this.lastShooter >= 0;
    const mine = this.lastShooter < 0 || w.agents[this.lastShooter].side === 0;
    if (shot && !mine) return { kind: 'lance', style: 'defesa', focus: this.focus() };
    const follow = phase === 'carry' ? [w.heroIdx] : f && f.meta.receiver >= 0 ? [f.meta.receiver] : w.owner >= 0 ? [w.owner] : [];
    return { kind: 'segue', style, shot, focus: follow };
  }

  private styleHere() {
    const { x, z } = this.world.ball.pos;
    if (z > -14) return 'campo' as const;
    return Math.abs(x) > 19 && z < -32 ? 'ponta' as const : 'ataque' as const;
  }

  /** Quem precisa aparecer na tela para a decisão fazer sentido. */
  private focus(): number[] {
    const w = this.world;
    const { setup } = this;
    if (this.defending || setup.defend) return setup.defend ? [setup.defend.carrier, setup.defend.target] : [];
    if (setup.start === 'parada' && setup.kind !== 'escanteio') return setup.wall ?? [];
    const b = w.ball.pos;
    const reach = setup.camera === 'campo' ? 34 : 21;
    const list = w.agents
      .filter((a) => a.side === 0 && !a.hero && a.visible && a.role !== 'GOL' && (setup.camera === 'ponta' ? a.pos.z < -33 : a.pos.z < b.z + 5))
      .map((a) => ({ i: a.idx, d: Math.hypot(a.pos.x - b.x, a.pos.z - b.z) }))
      .filter((p) => p.d < reach || setup.camera === 'ponta')
      .sort((p, q) => p.d - q.d)
      .slice(0, 4)
      .map((p) => p.i);
    if (setup.camera === 'campo') {
      // Em campo aberto, os marcadores à frente contam tanto quanto os companheiros
      const ahead = w.agents.filter((a) => a.side === 1 && a.visible && a.role !== 'GOL' && a.pos.z < b.z && a.pos.z > b.z - 26);
      ahead.sort((p, q) => q.pos.z - p.pos.z).slice(0, 3).forEach((a) => list.push(a.idx));
    }
    if (this.phase === 'live' && setup.from !== undefined && !list.includes(setup.from)) list.push(setup.from);
    return list;
  }

  submit(intent: Intent): boolean {
    if (!this.canDraw) return false;
    if (intent.kind === 'corrida') {
      if (!this.allowRun) return false;
      if (this.defending) this.startDefend(intent.path);
      else this.startCarry(intent.path);
      return true;
    }
    if (!this.allowKick) return false;
    this.fire(intent);
    return true;
  }

  private fire(intent: ShotIntent | PassIntent) {
    const w = this.world;
    const flight = executeKick(intent, this.rng);
    const meta: KickMeta = intent.kind === 'chute'
      ? { by: w.heroIdx, receiver: -1, shot: true, header: this.headerAim, penalty: this.setup.penalty, power: 0.6 + intent.power * 0.4 }
      : { by: w.heroIdx, receiver: intent.receiver, shot: false, header: this.headerAim, cross: intent.cross, power: 0.4 };
    if (intent.kind === 'chute') {
      this.tally.shots++;
      this.heroPassed = false;
      this.lastShooter = w.heroIdx;
    } else {
      this.tally.passes++;
      this.heroPassed = true;
    }
    this.brain = null;
    if (this.headerAim) {
      this.header = { flight, meta, started: false };
      this.setPhase('live');
      return;
    }
    if (this.setup.start === 'parada' && this.touches === 1) {
      // Corrida curta até a bola antes de bater
      this.approach = { flight, meta };
      runTo(w.hero, w.ball.pos.x, w.ball.pos.z, 0.8);
      this.setPhase('ball');
      return;
    }
    this.release(flight, meta);
  }

  private release(flight: ReturnType<typeof executeKick>, meta: KickMeta) {
    const w = this.world;
    this.approach = null;
    w.kick(w.heroIdx, flight, meta, meta.shot ? 0.5 : 0.42);
    if (meta.shot) for (const i of this.setup.wall ?? []) play(w.agents[i], 'header', 0.75);
    this.setPhase('ball');
    if (!meta.shot && !meta.cross) this.sendHeroForward();
  }

  /* ------------------------------ Fases ------------------------------ */

  private setPhase(p: PlayPhase) {
    this.phase = p;
    this.t = 0;
    this.worldT = 0;
  }

  /** dt em segundos reais. */
  update(dt: number) {
    this.t += dt;
    const w = this.world;
    this.scale = damp(this.scale, this.targetScale(), this.phase === 'aim' ? 14 : 9, dt);
    const wdt = dt * this.scale;
    this.worldT += wdt;

    switch (this.phase) {
      case 'intro':
        if (this.t > 0.7) this.begin();
        break;
      case 'aim':
        this.aimLeft -= dt;
        if (!this.headerAim && w.owner === w.heroIdx) {
          const h = w.hero;
          const look = this.defending ? w.ball.pos : { x: 0, z: -HALF_L };
          h.heading = dampAngle(h.heading, Math.atan2(look.x - h.pos.x, look.z - h.pos.z), 6, dt);
        }
        if (this.aimLeft <= 0) this.timeout();
        break;
      case 'live':
        this.updateLive();
        break;
      case 'ball':
        this.updateBall();
        break;
      case 'carry':
        this.updateCarry(wdt);
        break;
      case 'defend':
        this.updateDefend(wdt);
        break;
      case 'rebound':
        if (this.worldT > 1.7) this.finish(this.fallback);
        break;
      case 'end':
        this.updateEnd();
        break;
    }
    this.updateBrain(wdt);
    w.update(wdt);
  }

  private targetScale(): number {
    const w = this.world;
    switch (this.phase) {
      case 'intro':
        return 0.12;
      case 'aim': {
        if (this.headerAim && w.flight) return Math.max(0.03, (w.flight.flight.T - w.flight.t) / Math.max(0.4, this.aimLeft)) * 0.96;
        return this.ratings.slowmo();
      }
      case 'carry':
        return 0.72;
      case 'defend':
        return 0.8;
      case 'live':
        return 1;
      case 'ball': {
        // Suspense na reta final do chute
        const f = w.flight;
        if (f?.meta.shot && f.t / f.flight.T > 0.5) return 0.5;
        return 1;
      }
      case 'rebound':
        return 0.85;
      default:
        return this.result?.goal != null ? 0.85 : 0.9;
    }
  }

  private begin() {
    const { world: w, setup } = this;
    switch (setup.start) {
      case 'recebe':
        this.setPhase('live');
        w.aiPass(setup.from!, w.heroIdx, { sure: true });
        break;
      case 'cabeca':
        this.setPhase('live');
        w.aiPass(setup.from!, w.heroIdx, { sure: true, loft: true, cross: true });
        break;
      default:
        this.beginAim();
    }
  }

  private beginAim(header = false) {
    this.setPhase('aim');
    this.headerAim = header;
    this.touches++;
    const h = this.world.hero;
    if (!header) {
      h.goal = null;
      h.route = [];
    }
    let total = this.ratings.aimTime() * (this.setup.time ?? 1) * 0.86 ** (this.touches - 1);
    if (header) total = Math.min(4.8, total * 0.7);
    else if (this.touches > 1 || this.setup.start === 'recebe') {
      // Domínio ruim sob pressão rouba tempo de decisão
      const squeeze = this.world.pressure(1, h.pos.x, h.pos.z) * this.ratings.firstTouchSlack() * 0.24;
      total *= 1 - Math.min(0.34, squeeze);
    }
    this.aimTotal = this.aimLeft = Math.max(3, total);
    this.duels.clear();
    if (this.touches > 1) this.regroup();
  }

  private timeout() {
    const w = this.world;
    if (this.defending) {
      this.startDefend([]);
      return;
    }
    if (this.headerAim) {
      this.setPhase('live');
      this.headerAim = false;
      return;
    }
    if (this.setup.start === 'parada' && this.touches === 1) {
      this.hooks.flash('DEMOROU! O JUIZ MANDA SEGUIR', 'ruim');
      this.finish('tempo');
      return;
    }
    const n = w.nearest(1, w.hero.pos.x, w.hero.pos.z, (a) => a.role !== 'GOL');
    this.tally.lost++;
    if (n) {
      play(n.agent, 'slide', 0.7);
      n.agent.pos.x = lerp(n.agent.pos.x, w.ball.pos.x, 0.7);
      n.agent.pos.z = lerp(n.agent.pos.z, w.ball.pos.z, 0.7);
      w.give(n.agent.idx);
      w.emit({ type: 'tackle', by: n.agent.idx, on: w.heroIdx, won: true });
    }
    this.hooks.flash('DEMOROU! PERDEU A BOLA', 'ruim');
    this.finish('tempo');
  }

  private updateLive() {
    const w = this.world;
    const f = w.flight;
    if (this.setup.start === 'cabeca' && f && f.meta.receiver === w.heroIdx) {
      const left = f.flight.T - f.t;
      if (!this.header && !this.touches && left < 0.5) this.beginAim(true);
      if (this.header && !this.header.started && left < 0.25) {
        this.header.started = true;
        play(w.hero, 'header', 0.62);
      }
    }
    if (this.worldT > 5) this.finish('segue');
  }

  private updateBall() {
    const w = this.world;
    if (this.approach) {
      const h = w.hero;
      if (Math.hypot(h.pos.x - w.ball.pos.x, h.pos.z - w.ball.pos.z) < 0.85 || this.worldT > 1.2) this.release(this.approach.flight, this.approach.meta);
      return;
    }
    if (this.worldT > 5.5 && !this.brain) this.finish(this.fallback);
  }

  /* ------------------------------ Condução ------------------------------ */

  private startCarry(path: Vec2[]) {
    const w = this.world;
    if (w.owner !== w.heroIdx) w.give(w.heroIdx);
    followRoute(w.hero, path.slice(1), 1);
    this.setPhase('carry');
    this.think = 0;
  }

  private updateCarry(dt: number) {
    const w = this.world;
    const h = w.hero;
    this.think -= dt;
    if (this.think <= 0) {
      this.think = 0.12;
      const near = w.team(1)
        .filter((a) => a.role !== 'GOL' && a.stun <= 0)
        .map((a) => ({ a, d: Math.hypot(a.pos.x - h.pos.x, a.pos.z - h.pos.z) }))
        .sort((p, q) => p.d - q.d);
      const lead = w.predict(h, 0.28);
      near.slice(0, 2).forEach(({ a, d }, i) => {
        if (d < 14) runTo(a, lead.x, lead.z - (i ? 2.2 : 0.4), i ? 0.8 : 0.92);
      });
    }
    for (const a of w.team(1)) {
      if (a.stun > 0 || this.duels.has(a.idx)) continue;
      const reach = a.role === 'GOL' ? 1.7 : 1.25;
      if (Math.hypot(a.pos.x - h.pos.x, a.pos.z - h.pos.z) > reach) continue;
      this.duels.add(a.idx);
      if (!this.duel(a)) return;
    }
    if (Math.abs(h.pos.x) > HALF_W - 0.3 || Math.abs(h.pos.z) > HALF_L - 0.3 || !h.goal) this.beginAim();
  }

  /** Mano a mano; devolve true se o jogador continua com a bola. */
  private duel(rival: Agent): boolean {
    const w = this.world;
    const h = w.hero;
    const ahead = (rival.pos.x - h.pos.x) * h.vel.x + (rival.pos.z - h.pos.z) * h.vel.z;
    const bonus = clamp((speedOf(h) - speedOf(rival)) / 9, -0.35, 0.6) + (ahead < 0 ? 0.7 : 0) - (rival.role === 'GOL' ? 0.5 : 0);
    const won = this.rng.chance(this.ratings.dribbleChance(w.skillOf(rival), bonus));
    w.emit({ type: 'tackle', by: rival.idx, on: h.idx, won: !won });
    if (won) {
      rival.stun = 1.4;
      play(rival, rival.role === 'GOL' ? 'slide' : 'stumble', 0.9);
      this.tally.dribbles++;
      this.hooks.flash('DRIBLOU!', 'bom');
      return true;
    }
    play(rival, 'slide', 0.75);
    if (this.rng.chance(rival.role === 'GOL' ? 0.45 : 0.27)) {
      play(h, 'fallen', 2.2);
      h.stun = 2;
      w.owner = -1;
      w.live = false;
      w.emit({ type: 'whistle', long: false });
      this.tally.foulsWon++;
      const depth = HALF_L + h.pos.z;
      const inBox = depth < BOX_DEPTH && Math.abs(h.pos.x) < BOX_HALF_W;
      const follow: MomentKind | undefined = inBox ? 'penalti' : depth < 32 ? 'falta' : undefined;
      this.hooks.flash(inBox ? 'PÊNALTI!' : 'FALTA!', 'bom');
      this.finish('falta', { follow });
      return false;
    }
    this.tally.dribblesLost++;
    this.tally.lost++;
    w.give(rival.idx);
    this.hooks.flash('DESARMADO', 'ruim');
    this.finish('perdeu');
    return false;
  }

  /* ------------------------------ Defesa ------------------------------ */

  /** Leitura da jogada adversária: linha do passe provável ou o caminho de quem conduz. */
  threat(): [Vec2, Vec2] | null {
    const plan = this.setup.defend;
    if (!this.defending || !plan || this.passed) return null;
    const w = this.world;
    const wait = Math.max(0, plan.delay - this.worldT);
    const carrier = w.agents[plan.carrier];
    if (plan.kind === 'conducao') return [{ x: carrier.pos.x, z: carrier.pos.z }, w.predict(carrier, wait + 1.1)];
    const from = w.predict(carrier, wait);
    const target = w.agents[plan.target];
    let to = w.predict(target, wait + 0.9);
    for (let i = 0; i < 2; i++) {
      const d = Math.hypot(to.x - from.x, to.z - from.z);
      to = w.predict(target, wait + 0.1 + d / clamp(11.5 + d * 0.22, 11.5, 19));
    }
    return [from, to];
  }

  private startDefend(path: Vec2[]) {
    const h = this.world.hero;
    if (path.length > 1) followRoute(h, path.slice(1), 1);
    this.setPhase('defend');
    this.holdTime = 0;
    this.tackleWait = 0;
    this.think = 0;
  }

  private updateDefend(dt: number) {
    const w = this.world;
    const plan = this.setup.defend!;
    const h = w.hero;
    this.tackleWait -= dt;
    this.think -= dt;
    if (!this.passed && plan.kind === 'passe' && this.worldT >= plan.delay && w.owner === plan.carrier) {
      this.passed = true;
      w.aiPass(plan.carrier, plan.target, { lead: 0.1 });
    }
    const owner = w.owner >= 0 ? w.agents[w.owner] : null;
    if (!h.goal && h.stun <= 0) {
      // Terminado o traçado, o jogador persegue a bola sozinho
      const p = owner ? w.predict(owner, 0.35) : w.ball.pos;
      runTo(h, p.x, p.z, 0.95);
    }
    if (this.think <= 0 && owner?.side === 1) {
      this.think = 0.25;
      w.team(0)
        .filter((a) => !a.hero && a.role !== 'GOL')
        .map((a) => ({ a, d: Math.hypot(a.pos.x - owner.pos.x, a.pos.z - owner.pos.z) }))
        .sort((p, q) => p.d - q.d)
        .slice(0, 1)
        .forEach(({ a }) => runTo(a, owner.pos.x * 0.92, owner.pos.z + 2.6, 0.72));
    }
    if (!owner || owner.side !== 1) return;
    this.holdTime += dt;
    if (h.stun <= 0 && this.tackleWait <= 0 && Math.hypot(h.pos.x - w.ball.pos.x, h.pos.z - w.ball.pos.z) < 1.4) {
      this.tackle(owner);
      return;
    }
    const xg = w.shotQuality(1, owner.pos.x, owner.pos.z);
    const isTarget = owner.idx === plan.target || plan.kind === 'conducao';
    if ((isTarget && (xg > 0.3 || this.holdTime > 1.7)) || this.worldT > 4.2) this.rivalShot(owner, xg);
  }

  private tackle(owner: Agent) {
    const w = this.world;
    const h = w.hero;
    this.tackleWait = 1.1;
    const won = this.rng.chance(this.ratings.tackleChance(w.skillOf(owner)));
    play(h, 'slide', 0.6);
    w.emit({ type: 'tackle', by: h.idx, on: owner.idx, won });
    if (won) {
      owner.stun = 1.2;
      play(owner, 'stumble', 0.9);
      this.tally.tackles++;
      this.hooks.flash('DESARME!', 'bom');
      this.winBall();
      return;
    }
    h.stun = 0.8;
    if (!this.rng.chance(lerp(0.42, 0.1, this.ratings.eff('marcacao')))) return;
    play(owner, 'fallen', 2);
    owner.stun = 2;
    w.owner = -1;
    w.live = false;
    w.emit({ type: 'whistle', long: false });
    this.tally.foulsMade++;
    const card = this.rng.chance(0.4);
    if (card) this.tally.yellows++;
    this.hooks.flash(card ? 'FALTA E CARTÃO AMARELO' : 'FALTA COMETIDA', 'ruim');
    this.finish('faltaCometida');
  }

  /** Recuperou a bola: agora é a vez de sair jogando. */
  private winBall() {
    this.defending = false;
    this.world.give(this.world.heroIdx);
    this.beginAim();
  }

  private rivalShot(owner: Agent, xg: number) {
    const w = this.world;
    const keeper = w.keeperOf(0);
    const p = clamp(0.2 + xg * 0.6 + w.skillOf(owner) * 0.22 - (keeper?.skill ?? 0.5) * 0.28, 0.1, 0.58);
    this.lastShooter = owner.idx;
    this.setPhase('ball');
    this.fallback = 'evitou';
    w.aiShot(owner.idx, this.pickOutcome(p));
  }

  private pickOutcome(goal: number): ShotOutcome {
    if (this.rng.chance(goal)) return 'gol';
    const r = this.rng.next();
    return r < 0.6 ? 'defesa' : r < 0.91 ? 'fora' : 'trave';
  }

  /* ------------------------------ Companheiros ------------------------------ */

  private updateBrain(dt: number) {
    const b = this.brain;
    if (!b || this.phase === 'end' || this.phase === 'aim') return;
    const w = this.world;
    if (w.owner !== b.who) return;
    b.t -= dt;
    if (b.t > 0) return;
    const a = w.agents[b.who];
    const xg = w.shotQuality(0, a.pos.x, a.pos.z);
    const h = w.hero;
    const heroXg = w.shotQuality(0, h.pos.x, h.pos.z);
    const canReturn = this.returns < 2 && this.touches < MAX_TOUCHES && h.stun <= 0;
    const clear = canReturn && this.returnLane(a) < 0.15;

    if (xg > 0.36 || (xg > 0.17 && (!clear || xg >= heroXg * 0.9)) || (!clear && xg > 0.09)) {
      this.mateShot(a, xg);
      return;
    }
    if (clear) {
      this.returns++;
      this.brain = null;
      w.aiPass(a.idx, w.heroIdx, { sure: true, lead: 0.12 });
      this.setPhase('live');
      return;
    }
    if (b.tries++ < 2) {
      runTo(a, a.pos.x * 0.75, Math.max(-HALF_L + 7, a.pos.z - 8), 0.85);
      b.t = 0.55;
      return;
    }
    this.finish('segue');
  }

  private returnLane(from: Agent): number {
    const w = this.world;
    const p = w.predict(w.hero, 0.7);
    const f = groundPass(w.ball.pos.clone(), new Vector3(p.x, BALL_R, p.z), 15);
    return from.idx >= 0 ? w.passMargin(f, 0) : 1;
  }

  private mateShot(a: Agent, xg: number, header = false) {
    const w = this.world;
    const keeper = w.keeperOf(1);
    this.brain = null;
    if (this.heroPassed) {
      this.tally.keyPasses++;
      this.hooks.flash('DEIXOU NA CARA!', 'bom');
    }
    const p = clamp(0.05 + xg * 0.78 + (a.skill - (keeper ? w.skillOf(keeper) : 0.5)) * 0.32, 0.06, 0.8);
    this.lastShooter = a.idx;
    this.setPhase('ball');
    this.fallback = 'segue';
    w.aiShot(a.idx, this.pickOutcome(p), header);
  }

  /** Depois do passe, o jogador se projeta para receber de volta. */
  private sendHeroForward() {
    const w = this.world;
    const h = w.hero;
    const line = w.offsideLine(0);
    let best: Vec2 | null = null;
    let top = -Infinity;
    for (let i = 0; i < 18; i++) {
      const x = clamp(h.pos.x + this.rng.range(-9, 9), -HALF_W + 4, HALF_W - 4);
      const z = Math.max(-HALF_L + 8, Math.max(line + 0.3, h.pos.z - this.rng.range(4, 12)));
      const open = w.nearest(1, x, z, (a) => a.role !== 'GOL')?.d ?? 9;
      const score = Math.min(5, open) * (0.6 + this.ratings.eff('posicionamento') * 0.6) + w.shotQuality(0, x, z) * 9 - Math.hypot(x - h.pos.x, z - h.pos.z) * 0.12;
      if (score > top) {
        top = score;
        best = { x, z };
      }
    }
    if (best) runTo(h, best.x, best.z, 0.95);
  }

  /** Defesa se recompõe em volta da nova posição da bola. */
  private regroup() {
    const w = this.world;
    const h = w.hero;
    const rivals = w.team(1).filter((a) => a.role !== 'GOL' && a.stun <= 0);
    const mates = w.team(0).filter((a) => !a.hero && a.role !== 'GOL' && a.pos.z < h.pos.z + 6);
    rivals.sort((p, q) => Math.hypot(p.pos.x - h.pos.x, p.pos.z - h.pos.z) - Math.hypot(q.pos.x - h.pos.x, q.pos.z - h.pos.z));
    const presser = rivals.shift();
    if (presser) {
      const gap = 1.7 + this.ratings.freedom() * 0.6;
      const d = Math.max(1, Math.hypot(h.pos.x, h.pos.z + HALF_L));
      runTo(presser, h.pos.x - (h.pos.x / d) * gap, h.pos.z - ((h.pos.z + HALF_L) / d) * gap, 0.7);
    }
    for (const m of mates) {
      let bi = -1;
      let bd = 13;
      rivals.forEach((r, i) => {
        const d = Math.hypot(r.pos.x - m.pos.x, r.pos.z - m.pos.z);
        if (d < bd) {
          bd = d;
          bi = i;
        }
      });
      if (bi < 0) continue;
      const [r] = rivals.splice(bi, 1);
      runTo(r, m.pos.x * 0.96, m.pos.z - 1.6, 0.7);
    }
  }

  /* ------------------------------ Eventos do mundo ------------------------------ */

  private onEvent(e: WorldEvent) {
    if (this.phase === 'end' && e.type !== 'goal') return;
    const w = this.world;
    switch (e.type) {
      case 'control':
        this.onControl(w.agents[e.who], e.stolen);
        break;
      case 'cross':
        this.onCross(e.meta, e.point);
        break;
      case 'block':
        if (w.agents[e.by].side === 0) this.toRebound('bloqueio', 'BLOQUEADO!', 'ruim');
        break;
      case 'save': {
        const mine = w.agents[e.by].side === 0;
        if (e.by === w.heroIdx) this.tally.onTarget++;
        if (e.hold) {
          this.hooks.flash(mine ? 'DEFENDEU O GOLEIRO' : 'NOSSO GOLEIRO SALVOU!', mine ? 'neutro' : 'bom');
          this.finish(mine ? 'defesa' : 'evitou');
        } else this.toRebound(mine ? 'defesa' : 'evitou', mine ? 'ESPALMOU O GOLEIRO!' : 'ESPALMOU! QUE DEFESA!', mine ? 'neutro' : 'bom');
        break;
      }
      case 'post':
        if (this.phase === 'ball' || this.phase === 'rebound') this.toRebound(this.lastSide() === 0 ? 'trave' : 'evitou', 'NA TRAVE!', 'neutro');
        break;
      case 'goal':
        this.onGoal(e.side);
        break;
      case 'out': {
        const shot = this.lastShooter >= 0 && w.lastTouch === this.lastShooter;
        if (shot && this.lastSide() === 1) {
          this.hooks.flash('PRA FORA! ESCAPAMOS', 'bom');
          this.finish('evitou');
        } else if (shot) {
          this.hooks.flash(this.fallback === 'trave' ? 'NA TRAVE!' : 'PRA FORA!', 'neutro');
          this.finish(this.fallback === 'trave' ? 'trave' : 'fora');
        } else if (this.defending) this.finish('evitou');
        else {
          if (this.heroPassed) this.tally.lost++;
          this.hooks.flash('SAIU PELA LINHA', 'ruim');
          this.finish('perdeu');
        }
        break;
      }
    }
  }

  private lastSide(): Side {
    return this.lastShooter >= 0 ? this.world.agents[this.lastShooter].side : 0;
  }

  private toRebound(end: PlayEnd, text: string, tone: Tone) {
    if (this.phase === 'end') return;
    this.fallback = end;
    this.hooks.flash(text, tone);
    this.brain = null;
    this.setPhase('rebound');
  }

  private onControl(a: Agent, stolen: boolean) {
    const w = this.world;
    const prev = this.phase;
    if (a.hero) {
      if (prev === 'defend') {
        this.tally.interceptions++;
        this.hooks.flash('INTERCEPTOU!', 'bom');
        this.winBall();
        return;
      }
      if (this.touches >= MAX_TOUCHES) {
        this.finish(this.fallback);
        return;
      }
      if (prev === 'rebound') this.hooks.flash('REBOTE!', 'bom');
      this.brain = null;
      this.beginAim();
      return;
    }
    if (a.side === 0) {
      if (prev === 'defend') {
        this.hooks.flash('A ZAGA CORTOU!', 'bom');
        this.finish('evitou');
        return;
      }
      if (this.heroPassed && prev === 'ball') {
        this.tally.passesOk++;
        this.fallback = 'segue';
      }
      if (prev === 'rebound' && this.lastSide() === 0) {
        const xg = w.shotQuality(0, a.pos.x, a.pos.z);
        this.heroPassed = false;
        if (xg > 0.16) this.mateShot(a, xg);
        else this.finish(this.fallback);
        return;
      }
      if (prev === 'rebound') {
        this.finish('evitou');
        return;
      }
      this.brain = { who: a.idx, t: 0.28, tries: 0 };
      a.route = [];
      runTo(a, a.pos.x * 0.86, Math.max(-HALF_L + 6, a.pos.z - 4), 0.6);
      return;
    }
    // Adversário ficou com ela
    if (prev === 'defend') return;
    if (prev === 'rebound') {
      this.finish(this.fallback);
      return;
    }
    if (stolen || prev === 'ball' || prev === 'live') {
      if (this.heroPassed) {
        this.tally.lost++;
        this.hooks.flash(a.role === 'GOL' ? 'O GOLEIRO SAIU BEM' : 'INTERCEPTADO', 'ruim');
        this.finish('interceptado');
      } else {
        this.hooks.flash('A DEFESA CORTOU', 'neutro');
        this.finish('perdeu');
      }
    }
  }

  private onCross(meta: KickMeta, point: Vec2) {
    const w = this.world;
    const mineCross = meta.by === w.heroIdx;
    if (this.header && !mineCross) {
      const { flight, meta: hm } = this.header;
      this.header = null;
      const winner = w.aerialWinner(point, { 0: 0.08 });
      if (winner && winner.side === 1) {
        this.tally.shots--;
        this.clearAway(winner, winner.role === 'GOL' ? 'O GOLEIRO FICOU COM ELA' : 'A ZAGA GANHOU PELO ALTO');
        return;
      }
      if (hm.shot) this.lastShooter = w.heroIdx;
      w.strike(flight, hm);
      this.setPhase('ball');
      return;
    }
    const winner = w.aerialWinner(point, mineCross ? { 0: 0.06 } : {});
    if (!winner) return;
    if (winner.side === 0) {
      if (winner.hero) {
        this.hooks.flash('PASSOU DA BOLA!', 'ruim');
        const d = w.nearest(1, point.x, point.z);
        if (d) this.clearAway(d.agent, '');
        else this.finish('segue');
        return;
      }
      if (mineCross) this.tally.passesOk++;
      const xg = w.shotQuality(0, point.x, point.z) * 0.52;
      this.mateShot(winner, xg, true);
      return;
    }
    if (mineCross) this.tally.lost++;
    this.clearAway(winner, winner.role === 'GOL' ? 'O GOLEIRO SAIU BEM' : 'A ZAGA AFASTOU');
  }

  private clearAway(a: Agent, text: string) {
    const w = this.world;
    if (text) this.hooks.flash(text, 'neutro');
    if (a.role === 'GOL') {
      w.give(a.idx);
      w.held = true;
    } else w.clearBall(a.idx, true);
    this.finish('interceptado');
  }

  private onGoal(side: Side) {
    const w = this.world;
    if (this.phase === 'end' && this.result?.goal != null) return;
    if (side === 1) {
      this.hooks.flash('GOL DELES', 'ruim');
      this.finish('sofreu', { goal: 1, scorer: this.lastShooter });
      return;
    }
    const scorer = this.lastShooter >= 0 && w.agents[this.lastShooter].side === 0 ? this.lastShooter : w.heroIdx;
    if (scorer === w.heroIdx) {
      this.tally.goals++;
      this.tally.onTarget++;
      this.hooks.flash('GOOOOL!', 'gol');
      const mate = this.returns > 0 || this.setup.from !== undefined ? this.lastPasser() : -1;
      this.finish('gol', { goal: 0, scorer, assist: mate });
    } else {
      const assist = this.heroPassed;
      if (assist) this.tally.assists++;
      this.hooks.flash(assist ? 'GOL! ASSISTÊNCIA SUA!' : 'GOL DO TIME!', 'gol');
      this.finish(assist ? 'assistencia' : 'golTime', { goal: 0, scorer, assist: assist ? w.heroIdx : -1 });
    }
  }

  private lastPasser(): number {
    return this.setup.from ?? -1;
  }

  private finish(end: PlayEnd, extra: Partial<PlayResult> = {}) {
    if (this.phase === 'end' && !(extra.goal != null && this.result?.goal == null)) return;
    this.result = { end, goal: null, scorer: -1, assist: -1, tally: this.tally, ...extra };
    this.brain = null;
    this.header = null;
    this.approach = null;
    this.setPhase('end');
    const w = this.world;
    if (this.result.goal != null) {
      this.endHold = this.result.scorer === w.heroIdx ? 4.4 : 3.2;
      this.celebrate();
    } else {
      this.endHold = end === 'falta' ? 1.5 : 1.35;
      const upset = end === 'fora' || end === 'trave' || end === 'defesa' || end === 'bloqueio';
      if (upset && this.lastShooter === w.heroIdx) play(w.hero, 'sad', 2, { dir: this.rng.int(0, 1) });
    }
  }

  private celebrate() {
    const w = this.world;
    const { goal, scorer } = this.result!;
    w.live = false;
    const hero = w.agents[scorer] ?? w.hero;
    const cx = clamp(hero.pos.x + Math.sign(hero.pos.x || 1) * 7, -HALF_W + 5, HALF_W - 5);
    const cz = goal === 0 ? Math.max(-HALF_L + 6, hero.pos.z - 1) : Math.min(HALF_L - 6, hero.pos.z + 1);
    hero.stun = 0;
    hero.route = [];
    play(hero, 'move');
    runTo(hero, cx, cz, 0.85);
    for (const a of w.agents) {
      if (!a.visible || a === hero) continue;
      a.route = [];
      if (a.side === goal && a.role !== 'GOL') {
        // Chegam por trás e pelos lados: a câmera de festa fica livre
        const back = goal === 0 ? -1 : 1;
        runTo(a, cx + this.rng.sign() * this.rng.range(1.1, 3.6), cz + back * this.rng.range(0.7, 2.8), 0.85);
      } else {
        a.goal = null;
        if (a.anim.name !== 'dive') play(a, 'sad', 3, { dir: this.rng.int(0, 1) });
      }
    }
  }

  private updateEnd() {
    const w = this.world;
    const r = this.result!;
    if (r.goal != null) {
      const s = w.agents[r.scorer] ?? w.hero;
      if (s.anim.name !== 'celebrate' && this.t > 0.95) {
        // Vira para a câmera e solta a comemoração escolhida
        s.heading = r.goal === 0 ? 0 : Math.PI;
        play(s, 'celebrate', 3);
        if (s.anim.celebration === 'aviao') runTo(s, clamp(-s.pos.x, -20, 20), s.pos.z + 5, 0.6);
        else s.goal = null;
      }
      for (const a of w.agents) {
        if (a.side === r.goal && a !== s && a.visible && a.role !== 'GOL' && !a.goal && a.anim.name === 'move') {
          play(a, 'celebrate', 3, { celebration: this.rng.pick(['punho', 'danca', 'punho'] as const) });
          a.face = s.pos;
        }
      }
    }
    if (this.t >= this.endHold) this.done = true;
  }

  /** Pula a comemoração. */
  skipEnd() {
    if (this.phase === 'end' && this.t > 0.6) this.done = true;
  }
}
