/**
 * Treinos: os quatro exercícios da peneira (o quinto é um jogo-treino, no diretor da partida)
 * e as versões usadas durante a carreira. Cada exercício tem rodadas e dá nota de 0 a 10.
 */
import { Vector3 } from 'three';
import { clamp, clamp01, lerp, type Vec2 } from '../core/math';
import { Rng } from '../core/rng';
import type { Attributes, AttrKey } from '../data/attributes';
import { createAgent, followRoute, placeAgent, runTo, type Agent, type AgentProfile } from './agent';
import type { CameraShot } from './camera';
import { GOAL_H, GOAL_HALF, GOAL_Z, HALF_L } from './constants';
import { groundPass } from './flight';
import { PlayController, type Playable, type Tone } from './play';
import { DIFFICULTY, HeroRatings, type Difficulty, type Foot } from './ratings';
import type { CameraStyle, PlaySetup } from './scenarios';
import { executeKick, type Intent } from './stroke';
import { World, type WorldEvent } from './world';

export type DrillId = 'precisao' | 'passe' | 'finalizacao' | 'visao' | 'drible' | 'marcacao';

export interface DrillDef {
  id: DrillId;
  title: string;
  goal: string;
  /** Uma dica por rodada. */
  tips: string[];
  attrs: AttrKey[];
}

export const DRILLS: Record<DrillId, DrillDef> = {
  precisao: {
    id: 'precisao', title: 'Precisão', goal: 'Desenhe a trajetória da bola até o alvo pendurado no gol.',
    tips: [
      'Arraste da bola até o alvo e solte.',
      'Tem barreira no caminho: desenhe uma curva por fora dela.',
      'Alvo no ângulo: termine o traço bem no centro dele.',
      'Barreira na frente do gol: desenhe um arco por cima.',
    ],
    attrs: ['precisao', 'tecnica', 'finalizacao'],
  },
  passe: {
    id: 'passe', title: 'Passe', goal: 'Desenhe o passe até o companheiro de colete da sua cor.',
    tips: [
      'Arraste da bola até o companheiro.',
      'Ele está correndo: passe na frente dele.',
      'Boneco no meio: faça um passe com efeito.',
      'Longe demais: ative a bola alta e lance.',
    ],
    attrs: ['passeCurto', 'passeLongo', 'visao'],
  },
  finalizacao: {
    id: 'finalizacao', title: 'Finalização', goal: 'Receba a bola e desenhe o chute antes da marcação chegar.',
    tips: [
      'Domine e desenhe o chute no canto livre.',
      'Traço rápido sai forte; traço lento sai colocado.',
      'Tire do goleiro: mire longe de onde ele está.',
      'Cruzamento: desenhe a cabeçada quando a bola chegar.',
    ],
    attrs: ['finalizacao', 'posicionamento', 'cabeceio'],
  },
  visao: {
    id: 'visao', title: 'Visão de jogo', goal: 'Encontre o companheiro livre e toque antes do tempo acabar.',
    tips: [
      'Anel verde é companheiro livre. Vermelho é marcado.',
      'Nem todo anel aparece: observe os marcadores.',
      'Procure quem está livre e mais perto do gol.',
      'Decida rápido: o tempo também vale nota.',
    ],
    attrs: ['visao', 'passeCurto', 'controle'],
  },
  drible: {
    id: 'drible', title: 'Condução', goal: 'Desenhe o caminho da corrida e passe pelos marcadores.',
    tips: [
      'Escolha Conduzir e desenhe o caminho até a faixa amarela.',
      'Passe longe dos marcadores ou encare com velocidade.',
      'Pegue o corredor livre antes que ele feche.',
    ],
    attrs: ['drible', 'controle', 'aceleracao'],
  },
  marcacao: {
    id: 'marcacao', title: 'Marcação', goal: 'Desenhe sua corrida para interceptar ou desarmar.',
    tips: [
      'A linha vermelha é o passe deles: corra até ela.',
      'Antecipe: vá para onde a bola vai, não onde ela está.',
      'Se perder o passe, chegue junto no atacante.',
    ],
    attrs: ['marcacao', 'forca', 'posicionamento'],
  },
};

/** Alvo circular pendurado no plano do gol. */
export interface DrillTarget {
  x: number;
  y: number;
  r: number;
  hit?: 0 | 1 | 2;
}

export interface DrillScene {
  target: DrillTarget | null;
  /** Bonecos de barreira: índices dos agentes que são manequins. */
  dummies: number[];
  /** Linha de chegada do exercício de condução. */
  finish: number | null;
}

export interface DrillConfig {
  id: DrillId;
  seed: number;
  hero: AgentProfile;
  mates: AgentProfile[];
  rivals: AgentProfile[];
  keeper: AgentProfile;
  /** Goleiro do time do jogador, usado no treino de marcação. */
  guard: AgentProfile;
  attrs: Attributes;
  foot: Foot;
  morale: number;
  difficulty: Difficulty;
  /** Na peneira os adversários são garotos do mesmo nível. */
  rookie: boolean;
}

export interface DrillHooks {
  changed(): void;
  flash(text: string, tone: Tone): void;
  cheer(strength: number): void;
}

export type DrillPhase = 'intro' | 'live' | 'aim' | 'ball' | 'jogo' | 'nota' | 'fim';

interface Round {
  setup: PlaySetup | null;
  camera: CameraStyle;
  tip: string;
  time: number;
  allowShot: boolean;
  allowPass: boolean;
  /** Caminho sugerido, mostrado como demonstração na primeira rodada. */
  ghost: Vector3[] | null;
}

const at = (x: number, z: number): Vec2 => ({ x, z });

export class DrillRun implements Playable {
  readonly def: DrillDef;
  readonly world: World;
  readonly ratings: HeroRatings;
  readonly scene: DrillScene = { target: null, dummies: [], finish: null };
  phase: DrillPhase = 'intro';
  round = 0;
  scores: number[] = [];
  play: PlayController | null = null;
  current!: Round;
  /** Muda a cada rodada: a câmera corta em vez de deslizar. */
  cutId = 0;
  aimLeft = 0;
  aimTotal = 1;

  private readonly rng: Rng;
  private t = 0;
  private scale = 1;
  private readonly hero: Agent;
  private readonly keeper: Agent;
  private readonly guard: Agent;
  private readonly mates: Agent[];
  private readonly rivals: Agent[];
  private approach: { flight: ReturnType<typeof executeKick>; intent: Intent } | null = null;
  private receiver = -1;
  private decision = 0;
  /** Valor de cada companheiro no instante da escolha, o mesmo que os anéis mostram. */
  private values = new Map<number, number>();
  private settled = false;
  private sigma = 1;
  private readonly off: () => void;

  constructor(readonly config: DrillConfig, private readonly hooks: DrillHooks) {
    this.def = DRILLS[config.id];
    this.rng = new Rng(config.seed);
    const n = config.mates.length;
    const list = [config.hero, ...config.mates, config.guard, config.keeper, ...config.rivals];
    const agents = list.map((p, i) => createAgent(i, i <= n + 1 ? 0 : 1, p, i === 0));
    this.world = new World(agents, new Rng(config.seed ^ 0x77), 0);
    this.hero = agents[0];
    this.mates = agents.slice(1, 1 + n);
    this.guard = agents[1 + n];
    this.keeper = agents[2 + n];
    this.rivals = agents.slice(3 + n);
    this.ratings = new HeroRatings(config.attrs, config.foot, config.morale, config.difficulty);
    this.world.ratings = this.ratings;
    this.world.rivalBias = DIFFICULTY[config.difficulty].rival + (config.rookie ? -0.06 : 0);
    this.hero.topSpeed = this.ratings.topSpeed();
    this.hero.accel = this.ratings.accel();
    this.off = this.world.on((e) => this.onEvent(e));
    this.startRound();
  }

  dispose() {
    this.play?.dispose();
    this.off();
  }

  get rounds(): number {
    return this.def.tips.length;
  }

  /** Média das rodadas já jogadas. */
  get grade(): number {
    return this.scores.length ? this.scores.reduce((a, b) => a + b, 0) / this.scores.length : 0;
  }

  /* ------------------------------ Playable ------------------------------ */

  get canDraw() {
    return this.play ? this.play.canDraw : this.phase === 'aim' && !this.approach;
  }
  get allowRun() {
    return this.play ? this.play.allowRun : false;
  }
  get allowKick() {
    return this.play ? this.play.allowKick : this.phase === 'aim';
  }
  get allowShot() {
    return this.play ? this.play.allowShot : this.phase === 'aim' && this.current.allowShot;
  }
  get allowPass() {
    return this.play ? this.play.allowPass : this.phase === 'aim' && this.current.allowPass;
  }
  get headerAim() {
    return this.play?.headerAim ?? false;
  }

  threat() {
    return this.play?.threat() ?? null;
  }

  shot(): CameraShot {
    if (this.play) return this.play.shot();
    const w = this.world;
    const style = this.current.camera;
    const focus = w.agents.filter((a) => a.side === 0 && !a.hero && a.visible).map((a) => a.idx);
    if (this.phase === 'ball' || this.phase === 'nota') {
      const shot = this.current.allowShot && !this.current.allowPass;
      return { kind: 'segue', style, shot, focus: this.receiver >= 0 ? [this.receiver] : focus.slice(0, 1) };
    }
    return { kind: 'lance', style, focus: [...focus, ...this.scene.dummies] };
  }

  submit(intent: Intent): boolean {
    if (this.play) return this.play.submit(intent);
    if (!this.canDraw || intent.kind === 'corrida') return false;
    this.decision = 1 - this.aimLeft / this.aimTotal;
    if (this.def.id === 'visao') this.values = new Map(this.mates.filter((a) => a.visible).map((a) => [a.idx, this.passValue(a)]));
    const flight = executeKick(intent, this.rng);
    this.approach = { flight, intent };
    this.receiver = intent.kind === 'passe' ? intent.receiver : -1;
    this.sigma = intent.sigma;
    const w = this.world;
    if (w.owner !== this.hero.idx) runTo(this.hero, w.ball.pos.x, w.ball.pos.z, 0.85);
    this.setPhase('ball');
    return true;
  }

  /* ------------------------------ Laço ------------------------------ */

  private setPhase(p: DrillPhase) {
    this.phase = p;
    this.t = 0;
    this.hooks.changed();
  }

  update(realDt: number) {
    const dt = Math.min(realDt, 0.05);
    this.t += dt;
    if (this.phase === 'fim') {
      this.world.update(dt);
      return;
    }
    if (this.play) {
      this.play.update(dt);
      const finish = this.scene.finish;
      if (finish !== null && this.hero.pos.z < finish && this.play.phase === 'carry') {
        const tricks = this.play.tally.dribbles;
        this.hooks.flash('CRUZOU A LINHA!', 'gol');
        this.endPlay(clamp(8 + tricks, 0, 10));
      } else if (this.def.id === 'marcacao' && (this.play.tally.interceptions || this.play.tally.tackles)) {
        this.endPlay(this.play.tally.interceptions ? 10 : 9);
      } else if (this.play.done) this.endPlay(this.gradePlay());
      return;
    }
    const slow = this.phase === 'aim' ? this.ratings.slowmo() * 1.5 : this.phase === 'intro' ? 0.1 : 1;
    this.scale += (slow - this.scale) * Math.min(1, dt * 12);
    switch (this.phase) {
      case 'intro':
        if (this.t > 0.7) {
          if (this.current.setup) {
            this.play = new PlayController(this.world, this.ratings, this.current.setup, this.rng, {
              flash: (text, tone) => {
                this.hooks.flash(text, tone);
                if (tone === 'gol') this.hooks.cheer(1);
              },
            });
            this.setPhase('jogo');
            return;
          }
          this.aimTotal = this.aimLeft = this.current.time;
          this.setPhase('aim');
        }
        break;
      case 'aim':
        this.aimLeft -= dt;
        if (this.aimLeft <= 0) {
          this.hooks.flash('TEMPO ESGOTADO', 'ruim');
          this.score(0);
        }
        break;
      case 'ball':
        if (this.approach) {
          const w = this.world;
          const near = w.owner === this.hero.idx || Math.hypot(this.hero.pos.x - w.ball.pos.x, this.hero.pos.z - w.ball.pos.z) < 0.85;
          if (near || this.t > 1.1) {
            const { flight, intent } = this.approach;
            this.approach = null;
            w.kick(this.hero.idx, flight, {
              by: this.hero.idx, receiver: this.receiver, shot: intent.kind === 'chute',
              cross: false, power: intent.kind === 'chute' ? 0.6 + intent.power * 0.4 : 0.4,
            }, 0.46);
          }
        } else if (this.t > 5) this.settle();
        break;
      case 'nota':
        if (this.t > 1.5) this.next();
        break;
    }
    this.world.update(dt * this.scale);
  }

  private endPlay(grade: number) {
    this.play!.dispose();
    this.play = null;
    this.score(grade);
  }

  private next() {
    this.round++;
    if (this.round >= this.rounds) {
      this.setPhase('fim');
      return;
    }
    this.startRound();
  }

  private score(value: number) {
    if (this.phase === 'nota') return;
    this.scores.push(Math.round(clamp(value, 0, 10) * 10) / 10);
    if (value >= 7.5) this.hooks.cheer(0.6);
    this.setPhase('nota');
  }

  /* ------------------------------ Montagem das rodadas ------------------------------ */

  private startRound() {
    const w = this.world;
    w.resetBall(0, -30);
    this.settled = false;
    this.approach = null;
    this.receiver = -1;
    this.scene.target = null;
    this.scene.finish = null;
    this.scene.dummies = [];
    for (const a of w.agents) {
      a.visible = false;
      placeAgent(a, 60, 60);
      a.topSpeed = a.hero ? this.ratings.topSpeed() : 6.5 + a.skill * 1.9;
    }
    this.show(this.hero, 0, -28);
    this.current = this[this.def.id](this.round, this.rng.sign());
    this.current.tip = this.def.tips[this.round];
    this.cutId++;
    this.setPhase('intro');
  }

  private show(a: Agent, x: number, z: number, heading?: number) {
    a.visible = true;
    placeAgent(a, x, z, heading);
  }

  /** Transforma um adversário em boneco de treino: parado, mas a bola bate nele. */
  private dummy(i: number, x: number, z: number, reachY = 1.95) {
    const a = this.rivals[i];
    this.show(a, x, z, 0);
    a.topSpeed = 0;
    a.reachY = reachY;
    a.stun = 0;
    this.scene.dummies.push(a.idx);
  }

  private still(x: number, z: number) {
    this.world.resetBall(x, z);
    const s = this.config.foot === 'direito' ? -1 : 1;
    placeAgent(this.hero, x + s * 1.35, z + 2.1);
  }

  private base(p: Partial<Round>): Round {
    return { setup: null, camera: 'parada', tip: '', time: this.ratings.aimTime() * 1.7, allowShot: false, allowPass: false, ghost: null, ...p };
  }

  private precisao(round: number, m: 1 | -1): Round {
    const target: DrillTarget = { x: 0, y: 1.2, r: 0.95 };
    let ghost: Vector3[] | null = null;
    if (round === 0) {
      this.still(m * 1.5, -33);
      Object.assign(target, { x: -m * 1.6, y: 1.25, r: 1.1 });
      ghost = [new Vector3(m * 1.5, 0.2, -33), new Vector3(0, 0.9, -43), new Vector3(target.x, target.y, GOAL_Z)];
    } else if (round === 1) {
      this.still(m * 5, -31);
      for (let i = 0; i < 3; i++) this.dummy(i, m * 4.2 - m * (i - 1) * 0.75 - m * 0.4, -39.4 - Math.abs(i - 1) * 0.1);
      Object.assign(target, { x: m * 2.6, y: 1.1, r: 0.95 });
      ghost = [new Vector3(m * 5, 0.2, -31), new Vector3(m * 6.6, 0.9, -41), new Vector3(target.x, target.y, GOAL_Z)];
    } else if (round === 2) {
      this.still(-m * 7, -33.5);
      Object.assign(target, { x: m * 2.9, y: 1.95, r: 0.72 });
    } else {
      this.still(m * 2, -31.5);
      for (let i = 0; i < 5; i++) this.dummy(i, (i - 2) * 0.72 + m * 1.2, -40.6, 2.05);
      Object.assign(target, { x: -m * 0.4, y: 1.85, r: 0.8 });
      ghost = [new Vector3(m * 2, 0.2, -31.5), new Vector3(m * 1.2, 4, -41), new Vector3(target.x, target.y, GOAL_Z)];
    }
    this.scene.target = target;
    return this.base({ allowShot: true, ghost: round === 3 || round === 1 || round === 0 ? ghost : null });
  }

  private passe(round: number, m: 1 | -1): Round {
    const mate = this.mates[0];
    let ghost: Vector3[] | null = null;
    let camera: CameraStyle = 'ataque';
    if (round === 0) {
      this.still(0, -22);
      this.show(mate, -m * 7, -35, 0);
      ghost = [new Vector3(0, 0.1, -22), new Vector3(-m * 7, 0.1, -35)];
    } else if (round === 1) {
      this.still(m * 4, -21);
      this.show(mate, -m * 11, -26);
      followRoute(mate, [at(-m * 5, -43)], 0.72);
      ghost = [new Vector3(m * 4, 0.1, -21), new Vector3(-m * 7.6, 0.1, -36)];
    } else if (round === 2) {
      this.still(0, -21);
      this.show(mate, m * 1, -38, 0);
      for (let i = 0; i < 3; i++) this.dummy(i, m * 0.5 + (i - 1) * 1.15, -29.5);
      ghost = [new Vector3(0, 0.1, -21), new Vector3(-m * 5.4, 0.1, -29.5), new Vector3(m * 1, 0.1, -38)];
    } else {
      this.still(-m * 9, -2);
      this.show(mate, m * 8, -26);
      followRoute(mate, [at(m * 6, -38)], 0.7);
      for (let i = 0; i < 4; i++) this.dummy(i, -m * 5 + m * i * 3, -14 - i * 1.6);
      camera = 'campo';
    }
    return this.base({ allowPass: true, camera, ghost });
  }

  private finalizacao(round: number, m: 1 | -1): Round {
    this.show(this.keeper, 0, -HALF_L + 0.9);
    const from = this.mates[0];
    const w = this.world;
    const common = { kind: 'entrada' as const, title: '', tip: '', camera: 'ataque' as const, canRun: false, only: 'chute' as const, time: 1.35 };
    if (round === 3) {
      this.show(from, m * 25, -43);
      this.show(this.hero, -m * 5, -37);
      followRoute(this.hero, [at(-m * 1.4, -45)], 0.9);
      this.show(this.rivals[0], -m * 1, -43);
      runTo(this.rivals[0], 0, -46.6, 0.6);
      w.give(from.idx, true);
      return this.base({ setup: { ...common, kind: 'cabeceio', start: 'cabeca', from: from.idx }, camera: 'ataque' });
    }
    const spots = [at(m * 2, -36.5), at(-m * 7, -37.5), at(m * 4.5, -33.5)];
    const s = spots[round];
    this.show(from, -m * 11, s.z + 9);
    this.show(this.hero, s.x + m * 1.5, s.z + 3);
    runTo(this.hero, s.x, s.z, 0.7);
    if (round > 0) {
      const r = this.rivals[0];
      this.show(r, s.x * 0.8 + (round === 2 ? 1.6 : 0.6) * m, s.z - 3.4);
      if (round === 2) this.show(this.rivals[1], -m * 2.5, -45);
    }
    w.give(from.idx, true);
    return this.base({ setup: { ...common, start: 'recebe', from: from.idx }, camera: 'ataque' });
  }

  private visao(round: number, m: 1 | -1): Round {
    const w = this.world;
    const hx = this.rng.range(-3, 3);
    this.show(this.hero, hx, -20);
    w.give(this.hero.idx, true);
    this.show(this.keeper, 0, -HALF_L + 0.9);
    const spots = [at(-m * 13, -29), at(-m * 4.5, -38), at(m * 6, -36), at(m * 15, -30)];
    const n = round === 0 ? 3 : 4;
    const list = this.rng.shuffle(spots).slice(0, n);
    const free = this.rng.int(0, n - 1);
    list.forEach((p, i) => {
      const mate = this.mates[i];
      this.show(mate, p.x, p.z, 0);
      if (round >= 2) runTo(mate, p.x * 0.8, p.z - 6, 0.55);
      if (i === free) return;
      // Marcadores colados ou cortando a linha de passe
      const r = this.rivals[i];
      const cut = this.rng.chance(0.45);
      const k = cut ? 0.6 : 1;
      this.show(r, lerp(hx, p.x, k) + (cut ? 0 : 0.9 * Math.sign(-p.x || 1)), lerp(-20, p.z, k) - (cut ? 0 : 1.1));
      if (round >= 2 && !cut) runTo(r, p.x * 0.8, p.z - 7, 0.55);
    });
    return this.base({ allowPass: true, camera: 'ataque', time: this.ratings.aimTime() * (round === 3 ? 0.8 : 1.2) });
  }

  /** Quanto vale tocar em cada companheiro: livre e avançado é melhor. */
  private passValue(a: Agent): number {
    const w = this.world;
    const f = groundPass(w.ball.pos.clone(), new Vector3(a.pos.x, 0.18, a.pos.z), 15);
    const open = clamp01((0.1 - w.passMargin(f, 0)) / 1.6);
    const depth = clamp01((-a.pos.z - 24) / 20);
    return open * (0.72 + depth * 0.28);
  }

  private drible(round: number, m: 1 | -1): Round {
    const w = this.world;
    const z0 = -14;
    this.show(this.hero, 0, z0);
    w.give(this.hero.idx, true);
    const rows = [[at(-m * 1, -22), at(m * 5, -26)], [at(m * 1.5, -21), at(-m * 4, -25), at(m * 6, -26)], [at(-m * 3, -21.5), at(m * 3, -21.5), at(0, -27)]];
    rows[round].forEach((p, i) => this.show(this.rivals[i], p.x, p.z));
    this.scene.finish = -31;
    const setup: PlaySetup = { kind: 'contra', title: '', tip: '', start: 'bola', camera: 'campo', canRun: true, only: 'corrida', time: 1.3 };
    return this.base({ setup, camera: 'campo' });
  }

  private marcacao(round: number, m: 1 | -1): Round {
    const w = this.world;
    const cx = m * this.rng.range(3, 9);
    const cz = 14;
    const [c, t] = this.rivals;
    this.show(c, cx, cz);
    followRoute(c, [at(cx * 0.8, 30)], 0.58);
    const tx = -m * this.rng.range(7, 11);
    this.show(t, tx, cz + 6);
    followRoute(t, [at(tx * 0.8, 39)], 0.72);
    this.show(this.hero, (cx + tx) / 2, cz + 13, Math.PI);
    this.show(this.mates[0], -tx * 0.4, 44);
    this.show(this.guard, 0, HALF_L - 1, Math.PI);
    w.give(c.idx, true);
    const setup: PlaySetup = {
      kind: 'defesa', title: '', tip: '', start: 'defesa', camera: 'defesa', canRun: true,
      defend: { carrier: c.idx, target: t.idx, delay: 0.75 - round * 0.08, kind: round === 2 ? 'conducao' : 'passe' },
    };
    return this.base({ setup, camera: 'defesa' });
  }

  /* ------------------------------ Notas ------------------------------ */

  private gradePlay(): number {
    const r = this.play!.result!;
    const t = r.tally;
    if (this.def.id === 'marcacao') return t.interceptions ? 10 : t.tackles ? 9 : r.end === 'evitou' ? 4.5 : r.end === 'faltaCometida' ? 2 : 1;
    if (this.def.id === 'drible') {
      const run = clamp01((-14 - this.hero.pos.z) / 17);
      return r.end === 'perdeu' || r.end === 'tempo' ? run * 5 : clamp(run * 7 + t.dribbles * 1.5, 0, 10);
    }
    switch (r.end) {
      case 'gol': return 10;
      case 'trave': return 6.5;
      case 'defesa': return 5.5;
      case 'fora': return 3;
      case 'bloqueio': return 2.5;
      default: return 1;
    }
  }

  private onEvent(e: WorldEvent) {
    // Enquanto o jogador ainda corre para a bola, nada vale
    if (this.play || this.phase !== 'ball' || this.settled || this.approach) return;
    switch (this.def.id) {
      case 'precisao':
        if (e.type === 'goal') this.hitTarget();
        else if (e.type === 'out' || e.type === 'post' || e.type === 'block') this.hitTarget();
        break;
      case 'passe':
      case 'visao':
        if (e.type === 'control' && e.who !== this.hero.idx) this.received(e.who);
        else if (e.type === 'out') this.missed();
        break;
    }
  }

  private hitTarget() {
    this.settled = true;
    const target = this.scene.target!;
    const p = this.world.ball.pos;
    const d = Math.hypot(p.x - target.x, p.y - target.y);
    const inside = Math.abs(p.x) < GOAL_HALF && p.y < GOAL_H && Math.abs(p.z - GOAL_Z) < 1.5;
    let grade: number;
    if (inside && d < target.r * 0.48) {
      target.hit = 2;
      this.hooks.flash('NA MOSCA!', 'gol');
      grade = 10;
    } else if (inside && d < target.r + 0.16) {
      target.hit = 1;
      this.hooks.flash('ACERTOU O ALVO!', 'bom');
      grade = 8.5 - (d / target.r) * 1.2;
    } else if (inside) {
      this.hooks.flash(d < target.r + 1 ? 'PASSOU PERTO' : 'LONGE DO ALVO', 'neutro');
      grade = clamp(6.2 - (d - target.r) * 1.5, 2.5, 6);
    } else {
      this.hooks.flash(this.world.lastTouch !== this.hero.idx ? 'BATEU NA BARREIRA' : 'PRA FORA', 'ruim');
      grade = 1;
    }
    this.later(grade);
  }

  private received(who: number) {
    this.settled = true;
    const a = this.world.agents[who];
    if (a.side === 1) {
      this.hooks.flash(this.scene.dummies.includes(who) ? 'BATEU NO BONECO' : 'INTERCEPTADO', 'ruim');
      this.later(1);
      return;
    }
    if (this.def.id === 'visao') {
      const v = (this.values.get(who) ?? 0) / Math.max(0.2, ...this.values.values());
      const speed = 1 - this.decision;
      const grade = v > 0.8 ? 8 + speed * 2.2 : v > 0.45 ? 5 + speed * 1.5 : 3;
      this.hooks.flash(v > 0.8 ? 'LEITURA PERFEITA!' : v > 0.45 ? 'BOA, MAS TINHA MELHOR' : 'ELE ESTAVA MARCADO', v > 0.8 ? 'gol' : 'neutro');
      this.later(grade);
      return;
    }
    const flightEnd = this.world.ball.pos;
    const off = Math.hypot(a.pos.x - flightEnd.x, a.pos.z - flightEnd.z);
    const grade = clamp(10 - off * 0.9 - this.sigma * 0.5, 6.5, 10);
    this.hooks.flash(grade > 8.8 ? 'NO PÉ!' : 'PASSE CERTO', grade > 8.8 ? 'gol' : 'bom');
    this.later(grade);
  }

  private missed() {
    this.settled = true;
    this.hooks.flash('SAIU PELA LINHA', 'ruim');
    this.later(0.5);
  }

  /** Ninguém dominou: a bola parou no meio do caminho. */
  private settle() {
    if (this.settled) return;
    this.settled = true;
    if (this.def.id === 'precisao') this.hitTarget();
    else {
      this.hooks.flash('NINGUÉM ALCANÇOU', 'ruim');
      this.later(1.5);
    }
  }

  private later(grade: number) {
    this.score(grade);
  }
}
