/**
 * Diretor da partida: relógio acelerado, simulação, lances do jogador, intervalo e súmula.
 * Uma partida completa dura de 2 a 3 minutos reais.
 */
import { clamp, lerp } from '../core/math';
import { Rng } from '../core/rng';
import type { Attributes, Position } from '../data/attributes';
import type { Kit } from '../data/clubs';
import type { GoalRecord, MatchReport, TeamStats } from '../career/types';
import { shortName } from '../data/names';
import { AmbientSim } from './ambient';
import { createAgent, play as animate, swapProfile, type AgentProfile, type Side } from './agent';
import { HALF_L, HALF_W } from './constants';
import { addTally, emptyTally, PlayController, type PlayResult, type PlayTally, type Tone } from './play';
import { DIFFICULTY, HeroRatings, type Difficulty, type Foot } from './ratings';
import { buildMoment, KIND_LABEL, pickKind, type MomentKind } from './scenarios';
import { World, type ShotOutcome } from './world';

export type MatchPhase = 'abertura' | 'jogo' | 'corte' | 'lance' | 'gol' | 'intervalo' | 'fim';
export type Posture = 'pedir' | 'equilibrio' | 'recuar';

export const POSTURES: Record<Posture, { label: string; hint: string }> = {
  pedir: { label: 'Pedir a bola', hint: 'Mais lances para você, mais cansaço e mais espaço para o contra-ataque deles.' },
  equilibrio: { label: 'Manter o plano', hint: 'Segue o que o treinador pediu.' },
  recuar: { label: 'Fechar a casinha', hint: 'Menos lances de ataque, mais lances defensivos e placar protegido.' },
};

export interface MatchTeam {
  /** Vazio no jogo-treino da peneira. */
  clubId: string;
  short: string;
  name: string;
  strength: number;
  kit: Kit;
  lineup: AgentProfile[];
  bench: AgentProfile[];
}

export interface MatchConfig {
  seed: number;
  season: number;
  round: number;
  heroHome: boolean;
  mine: MatchTeam;
  rival: MatchTeam;
  hero: {
    attrs: Attributes;
    foot: Foot;
    position: Position;
    morale: number;
    energy: number;
    starter: boolean;
    /** Companheiro que joga na posição enquanto o jogador está fora. */
    cover?: AgentProfile;
  };
  difficulty: Difficulty;
  derby: boolean;
  /** Jogo-treino da peneira: só lances, sem 90 minutos. */
  trial?: boolean;
}

export interface TickerItem {
  id: number;
  minute: number;
  text: string;
  tone: Tone;
}

export interface MatchHooks {
  changed(): void;
  flash(text: string, tone: Tone): void;
  cheer(side: Side, strength: number): void;
}

const HALF = 45;
/** Duração do jogo-treino da peneira, em um tempo só. */
const TRIAL_MINUTES = 30;
/** Minutos de jogo por segundo real na simulação. */
const RATE = 1.55;
const RATE_BENCH = 4.2;

export class MatchDirector {
  readonly world: World;
  readonly ratings: HeroRatings;
  readonly ambient: AmbientSim;
  phase: MatchPhase = 'abertura';
  play: PlayController | null = null;
  minute = 0;
  half: 1 | 2 = 1;
  added = 0;
  score: [number, number] = [0, 0];
  goals: GoalRecord[] = [];
  ticker: TickerItem[] = [];
  tally: PlayTally = emptyTally();
  heroOn: boolean;
  readonly heroProfile: AgentProfile;
  /** Minuto em que entrou e em que saiu. */
  enteredAt = 0;
  leftAt = -1;
  red = false;
  posture: Posture = 'equilibrio';
  fast = false;
  momentTitle = '';
  momentTip = '';
  lastScorer = '';
  stats: TeamStats = {
    possession: [50, 50], shots: [0, 0], onTarget: [0, 0], fouls: [0, 0], yellows: [0, 0], corners: [0, 0],
  };

  private readonly rng: Rng;
  private t = 0;
  private lastMinute = 0;
  schedule: number[] = [];
  private lastKind: MomentKind | undefined;
  private tickerId = 0;
  private afterCut: (() => void) | null = null;
  private momentum = 0;
  private possessionTime: [number, number] = [1, 1];
  private subs: { minute: number; side: Side }[] = [];
  private readonly benches: [AgentProfile[], AgentProfile[]];
  private exitPlanned = -1;
  private chanceCooldown = 0;

  constructor(readonly config: MatchConfig, private readonly hooks: MatchHooks) {
    this.rng = new Rng(config.seed);
    this.benches = [[...config.mine.bench], [...config.rival.bench]];
    const agents = [
      ...config.mine.lineup.map((p, i) => createAgent(i, 0, p, p.id === 'hero')),
      ...config.rival.lineup.map((p, i) => createAgent(11 + i, 1, p)),
    ];
    const heroIdx = agents.findIndex((a) => a.hero);
    this.world = new World(agents, new Rng(config.seed ^ 0x5bd1), heroIdx);
    const h = config.hero;
    this.ratings = new HeroRatings(h.attrs, h.foot, h.morale, config.difficulty);
    this.ratings.energy = h.energy;
    this.world.ratings = this.ratings;
    this.world.rivalBias = DIFFICULTY[config.difficulty].rival;
    this.heroProfile = agents[heroIdx].profile;
    this.dress(h.starter);
    this.ambient = new AmbientSim(this.world, new Rng(config.seed ^ 0x91a7), {
      goal: (side, scorer, assist) => this.simGoal(side, scorer, assist),
      chance: (side, shooter, outcome) => this.simChance(side, shooter, outcome),
    });
    this.heroOn = h.starter;
    this.planSubs();
    this.planHalf();
    this.ambient.kickoff(config.heroHome ? 0 : 1);
    this.ambient.active = false;
  }

  dispose() {
    this.play?.dispose();
    this.ambient.dispose();
  }

  /** Coloca em campo o jogador ou quem o substitui. */
  private dress(on: boolean) {
    const a = this.world.hero;
    const { cover } = this.config.hero;
    if (on || !cover) {
      a.hero = true;
      swapProfile(a, this.heroProfile);
      a.topSpeed = this.ratings.topSpeed();
      a.accel = this.ratings.accel();
    } else {
      a.hero = false;
      swapProfile(a, cover);
    }
  }

  /** Placar já com o gol do lance que ainda está na tela. */
  get liveScore(): [number, number] {
    const g = this.phase === 'lance' ? this.play?.result?.goal : null;
    return g == null ? this.score : [this.score[0] + (g === 0 ? 1 : 0), this.score[1] + (g === 1 ? 1 : 0)];
  }

  /* ------------------------------ Planejamento ------------------------------ */

  /** Vantagem do time do jogador, de -1 a 1. */
  get edge(): number {
    const { mine, rival, heroHome } = this.config;
    return clamp((mine.strength - rival.strength) / 26 + (heroHome ? 0.1 : -0.08), -1, 1);
  }

  private planSubs() {
    if (this.config.trial) return;
    const { starter } = this.config.hero;
    if (!starter) this.enteredAt = this.rng.int(52, 60);
    for (const side of [0, 1, 0, 1] as const) this.subs.push({ minute: this.rng.int(58, 82), side });
    this.subs.sort((a, b) => a.minute - b.minute);
  }

  /** Sorteia os minutos dos lances do jogador para o tempo atual. */
  private planHalf() {
    if (this.config.trial) {
      this.schedule = [3, 10, 17, 24].map((m) => m + this.rng.range(0, 3));
      return;
    }
    const from = this.half === 1 ? 0 : HALF;
    const start = Math.max(from, this.enteredAt);
    const end = from + HALF - 2;
    if (!this.heroOn && this.half === 1) {
      this.schedule = [];
      return;
    }
    // Quem sai do banco entra com gás: mais lances em menos tempo
    let n = this.half === 2 && !this.config.hero.starter ? 4 : 3;
    if (this.edge > 0.25 && this.rng.chance(0.55)) n++;
    if (this.edge < -0.35 && this.rng.chance(0.4)) n--;
    if (this.half === 2) n += this.posture === 'pedir' ? 1 : this.posture === 'recuar' ? -1 : 0;
    n = Math.max(2, n);
    const span = (end - start) / n;
    this.schedule = Array.from({ length: n }, (_, i) => start + span * (i + this.rng.range(0.28, 0.82)));
  }

  setPosture(p: Posture) {
    this.posture = p;
  }

  /* ------------------------------ Laço principal ------------------------------ */

  update(realDt: number) {
    const dt = Math.min(realDt, 0.05);
    this.t += dt;
    switch (this.phase) {
      case 'abertura':
        this.world.update(dt * 0.6);
        if (this.t > 3.4) this.startHalf();
        break;
      case 'jogo':
        this.updateAmbient(dt);
        break;
      case 'corte':
        this.world.update(dt * 0.35);
        if (this.t > 0.42 && this.afterCut) {
          const fn = this.afterCut;
          this.afterCut = null;
          fn();
        }
        break;
      case 'lance':
        this.play!.update(dt);
        this.minute = Math.min(this.minute + dt * 0.055, this.limit() + 2);
        if (this.play!.done) this.endMoment(this.play!.result!);
        break;
      case 'gol':
        this.world.update(dt * 0.9);
        if (this.t > 2.9) this.cut(() => this.afterGoal());
        break;
    }
  }

  skipIntro() {
    if (this.phase === 'abertura') this.startHalf();
  }

  private startHalf() {
    this.setPhase('jogo');
    this.lastMinute = this.minute;
    this.ambient.active = true;
    this.world.emit({ type: 'whistle', long: this.half === 1 });
    this.say(this.half === 1 ? 'Rola a bola!' : 'Começa o segundo tempo!', 'neutro');
  }

  private setPhase(p: MatchPhase) {
    this.phase = p;
    this.t = 0;
    this.hooks.changed();
  }

  /** Fim regulamentar mais acréscimos do tempo atual. */
  private limit(): number {
    if (this.config.trial) return TRIAL_MINUTES;
    return (this.half === 1 ? HALF : HALF * 2) + this.added;
  }

  private cut(then: () => void) {
    this.afterCut = then;
    this.setPhase('corte');
  }

  private updateAmbient(dt: number) {
    this.ambient.tempo = this.fast ? 2.3 : 1.45;
    this.ambient.update(dt);
    if (this.phase !== 'jogo') return;
    this.possessionTime[this.ambient.possession] += dt;
    const bench = !this.heroOn && this.leftAt < 0;
    const rate = (bench ? RATE_BENCH : this.leftAt >= 0 ? RATE * 1.6 : RATE) * (this.fast ? 2.2 : 1) * (this.ambient.busy ? 0.3 : 1);
    this.minute += dt * rate;
    this.chanceCooldown -= dt;

    const whole = Math.floor(this.minute);
    while (this.lastMinute < whole) {
      this.lastMinute++;
      this.tick(this.lastMinute);
      if (this.phase !== 'jogo') return;
    }
    if (this.ambient.busy) return;
    if (this.heroOn && this.schedule.length && this.minute >= this.schedule[0]) {
      this.schedule.shift();
      this.startMoment();
      return;
    }
    if (this.minute >= this.limit()) this.endHalf();
  }

  /** Um minuto de jogo: cansaço, chances, faltas, cartões e trocas. */
  private tick(m: number) {
    const base = this.half === 1 ? HALF : HALF * 2;
    if (m === base - 1 && !this.config.trial) {
      this.added = this.half === 1 ? this.rng.int(1, 2) : this.rng.int(2, 4);
      this.say(`O quarto árbitro sinaliza +${this.added}`, 'neutro');
    }
    if (this.heroOn) {
      const effort = this.posture === 'pedir' ? 1.3 : this.posture === 'recuar' ? 0.85 : 1;
      this.ratings.energy = Math.max(6, this.ratings.energy - this.ratings.drainPerMinute() * effort);
    }
    if (!this.heroOn && this.leftAt < 0 && m >= this.enteredAt) this.heroEnters(m);
    this.maybeExit(m);
    while (this.subs.length && this.subs[0].minute <= m) this.substitute(this.subs.shift()!.side);

    if (this.ambient.busy || this.chanceCooldown > 0) return;
    const nextMoment = this.schedule[0] ?? 999;
    if (nextMoment - m < 2.5) return;

    // Gols esperados da simulação; os lances do jogador respondem pelo resto do ataque
    const { mine, rival, heroHome } = this.config;
    const gap = (mine.strength - rival.strength) / 10;
    const share = this.heroOn ? 0.44 : 0.92;
    const push = this.posture === 'pedir' && this.half === 2 ? 1.18 : this.posture === 'recuar' && this.half === 2 ? 0.7 : 1;
    const forUs = 1.35 * Math.exp(gap * 0.3) * (heroHome ? 1.12 : 0.92) * share * push * (1 + this.momentum * 0.35);
    const forThem = 1.85 * Math.exp(-gap * 0.3) * (heroHome ? 0.9 : 1.1) * push * (1 - this.momentum * 0.22);
    const r = this.rng.next();
    const pUs = forUs / 90;
    const pThem = forThem / 90;
    if (r < pUs) this.ambient.request(0, 'gol');
    else if (r < pUs + pThem) this.ambient.request(1, 'gol');
    else if (r < pUs + pThem + 0.052) {
      const side: Side = this.rng.chance(0.5 + this.edge * 0.25 + this.momentum * 0.15) ? 0 : 1;
      this.ambient.request(side, this.rng.weighted<ShotOutcome>(['defesa', 'fora', 'trave'], (o) => (o === 'defesa' ? 5 : o === 'fora' ? 4 : 1)));
      this.chanceCooldown = 7;
    } else this.colour(m);
  }

  /** Acontecimentos menores: finalizações sem perigo, faltas, cartões e escanteios. */
  private colour(m: number) {
    const side: Side = this.rng.chance(0.5 + this.edge * 0.2) ? 0 : 1;
    const r = this.rng.next();
    if (r < 0.075) this.stats.shots[side]++;
    else if (r < 0.2) {
      this.stats.fouls[side]++;
      if (this.rng.chance(0.17)) {
        this.stats.yellows[side]++;
        const who = this.pickName(side, ['DEF', 'MEI']);
        this.say(`Cartão amarelo para ${who} (${this.team(side).short})`, 'neutro', m);
      }
    } else if (r < 0.27) this.stats.corners[side]++;
  }

  private team(side: Side): MatchTeam {
    return side === 0 ? this.config.mine : this.config.rival;
  }

  private pickName(side: Side, roles: string[]): string {
    const list = this.world.agents.filter((a) => a.side === side && !a.hero && roles.includes(a.role));
    return shortName(this.rng.pick(list).profile.name);
  }

  private substitute(side: Side) {
    const on = this.benches[side].shift();
    if (!on) return;
    // Sai alguém da mesma função que não esteja com a bola
    const options = this.world.agents.filter((a) => a.side === side && !a.hero && a !== this.world.hero && a.role === on.role && a.idx !== this.world.owner);
    if (!options.length) return;
    const out = this.rng.pick(options);
    this.say(`Troca no ${this.team(side).short}: entra ${shortName(on.name)}, sai ${shortName(out.profile.name)}`, 'neutro');
    swapProfile(out, { ...on, slot: out.profile.slot });
  }

  private heroEnters(m: number) {
    const out = this.config.hero.cover;
    this.heroOn = true;
    this.enteredAt = m;
    this.dress(true);
    this.planHalf();
    this.say(out ? `Sua hora chegou: sai ${shortName(out.name)}, entra você!` : 'Sua hora chegou: você entra em campo!', 'bom');
    this.hooks.flash('VOCÊ ENTROU EM CAMPO', 'bom');
  }

  /** O treinador tira quem está esgotado ou muito mal. */
  private maybeExit(m: number) {
    if (!this.heroOn || m < 68 || this.exitPlanned === 0) return;
    if (this.exitPlanned < 0) {
      const tired = this.ratings.energy < 24;
      const poor = this.rating() < 5.4;
      if (!tired && !poor) return;
      if (!this.rng.chance(0.09)) return;
      this.exitPlanned = 0;
      this.heroLeaves(m, tired ? 'O treinador te poupa: fim de jogo para você' : 'O treinador resolve mudar: você sai');
    }
  }

  private heroLeaves(m: number, text: string) {
    this.heroOn = false;
    this.leftAt = m;
    // Expulso, o time segue com dez; substituído, entra o companheiro
    if (this.red) this.world.hero.visible = false;
    else this.dress(false);
    this.schedule = [];
    this.say(text, 'neutro');
  }

  /* ------------------------------ Lances do jogador ------------------------------ */

  private startMoment(kind?: MomentKind) {
    this.ambient.stop();
    const k = kind ?? pickKind(this.rng, {
      position: this.config.hero.position,
      minute: this.minute,
      lead: this.score[0] - this.score[1],
      edge: this.edge - (this.posture === 'recuar' && this.half === 2 ? 0.4 : 0),
      last: this.lastKind,
    });
    this.lastKind = k;
    this.momentTitle = KIND_LABEL[k];
    this.momentTip = '';
    this.cut(() => {
      const setup = buildMoment(this.world, k, this.rng);
      this.momentTitle = setup.title;
      this.momentTip = setup.tip;
      this.play?.dispose();
      this.play = new PlayController(this.world, this.ratings, setup, this.rng, {
        flash: (text, tone) => {
          this.hooks.flash(text, tone);
          if (tone === 'gol') this.hooks.cheer(0, 1);
          else if (tone === 'bom') this.hooks.cheer(0, 0.45);
        },
      });
      this.setPhase('lance');
    });
  }

  private endMoment(r: PlayResult) {
    const m = Math.floor(this.minute);
    addTally(this.tally, r.tally);
    this.stats.shots[0] += r.tally.shots + (r.end === 'assistencia' || r.end === 'golTime' ? 1 : 0);
    this.stats.onTarget[0] += r.tally.onTarget + (r.end === 'assistencia' || r.end === 'golTime' ? 1 : 0);
    this.stats.fouls[1] += r.tally.foulsWon;
    this.stats.fouls[0] += r.tally.foulsMade;
    this.stats.yellows[0] += r.tally.yellows;
    if (r.tally.foulsWon && this.rng.chance(0.35)) {
      this.stats.yellows[1]++;
      this.say(`Amarelo para ${this.pickName(1, ['DEF', 'MEI'])} por falta em você`, 'bom');
    }
    this.momentum = clamp(this.momentum + this.momentumFor(r), -1, 1);
    this.ratings.energy = Math.max(6, this.ratings.energy - 1.4);
    if (r.goal != null) this.recordGoal(r.goal, r.scorer, r.assist, m);
    else this.narrate(r);

    this.play?.dispose();
    this.play = null;
    if (this.tally.yellows >= 2 && !this.red) {
      this.red = true;
      this.hooks.flash('EXPULSO', 'ruim');
      this.heroLeaves(m, 'Segundo amarelo: você está expulso');
    }
    if (r.follow && this.heroOn) {
      this.startMoment(r.follow);
      return;
    }
    const next: Side = r.goal != null ? (r.goal === 0 ? 1 : 0) : r.end === 'segue' || r.end === 'evitou' || r.end === 'falta' ? 0 : 1;
    this.cut(() => {
      if (r.goal != null) this.ambient.kickoff(next);
      else this.ambient.restart(next, this.rng.range(-HALF_W * 0.6, HALF_W * 0.6), this.rng.range(-HALF_L * 0.3, HALF_L * 0.3));
      this.setPhase('jogo');
      this.chanceCooldown = 1.5;
    });
  }

  private momentumFor(r: PlayResult): number {
    if (r.goal === 0) return 0.5;
    if (r.goal === 1) return -0.45;
    const t = r.tally;
    return t.keyPasses * 0.2 + t.dribbles * 0.1 + (t.tackles + t.interceptions) * 0.2 + t.onTarget * 0.12 - t.lost * 0.1;
  }

  private narrate(r: PlayResult) {
    const lines: Partial<Record<PlayResult['end'], [string, Tone]>> = {
      defesa: ['Você finaliza e o goleiro defende', 'neutro'],
      fora: ['Sua finalização vai para fora', 'neutro'],
      trave: ['Você acerta a trave!', 'neutro'],
      bloqueio: ['A zaga bloqueia o seu chute', 'neutro'],
      interceptado: ['A defesa intercepta o seu passe', 'ruim'],
      perdeu: ['Você perde a bola', 'ruim'],
      tempo: ['Você demora e perde a bola', 'ruim'],
      evitou: ['Perigo afastado na nossa defesa', 'bom'],
      falta: ['Você sofre falta', 'bom'],
      faltaCometida: ['Você comete falta', 'ruim'],
    };
    const line = lines[r.end];
    if (line) this.say(line[0], line[1]);
    else if (r.tally.keyPasses) this.say('Seu passe deixa o time perto do gol', 'bom');
    else if (r.tally.passesOk) this.say('Boa participação sua na jogada', 'bom');
  }

  /* ------------------------------ Gols e chances ------------------------------ */

  private recordGoal(side: Side, scorer: number, assist: number, m: number) {
    const a = this.world.agents;
    const s = scorer >= 0 ? a[scorer] : a.find((x) => x.side === side)!;
    const p = assist >= 0 && assist !== scorer ? a[assist] : null;
    this.score[side]++;
    this.goals.push({
      minute: Math.max(1, m), side,
      scorer: s.profile.name, scorerId: s.profile.id,
      assist: p?.profile.name, assistId: p?.profile.id,
      hero: s.hero || !!p?.hero,
    });
    this.lastScorer = shortName(s.profile.name);
    const by = p ? ` (passe de ${p.hero ? 'você' : shortName(p.profile.name)})` : '';
    this.say(`GOL do ${this.team(side).name}! ${s.hero ? 'É seu!' : shortName(s.profile.name)}${by}`, side === 0 ? 'gol' : 'ruim', m);
    this.hooks.cheer(side, 1);
  }

  private simGoal(side: Side, scorer: number, assist: number) {
    this.stats.shots[side]++;
    this.stats.onTarget[side]++;
    this.recordGoal(side, scorer, assist, Math.floor(this.minute));
    const w = this.world;
    const s = w.agents[scorer];
    if (s) {
      // Gol do jogador na simulação conta como dele
      if (s.hero) {
        this.tally.goals++;
        this.tally.shots++;
        this.tally.onTarget++;
      }
      for (const a of w.agents) {
        a.route = [];
        if (a.side !== side) {
          a.goal = null;
          if (a.anim.name !== 'dive') animate(a, 'sad', 3, { dir: this.rng.int(0, 1) });
        } else if (a.role !== 'GOL') a.goal = { x: s.pos.x + this.rng.range(-3, 3), z: s.pos.z + this.rng.range(-3, 3) };
      }
      s.goal = null;
      s.stun = 0;
      animate(s, 'celebrate', 3);
    }
    if (assist >= 0 && w.agents[assist].hero) {
      this.tally.assists++;
      this.tally.keyPasses++;
      this.tally.passes++;
      this.tally.passesOk++;
    }
    this.momentum = clamp(this.momentum + (side === 0 ? 0.3 : -0.35), -1, 1);
    this.ambient.active = false;
    this.hooks.flash(side === 0 ? `GOL! ${this.lastScorer}` : `GOL DO ${this.config.rival.short}`, side === 0 ? 'gol' : 'ruim');
    this.setPhase('gol');
  }

  private afterGoal() {
    const last = this.goals[this.goals.length - 1];
    this.ambient.kickoff(last.side === 0 ? 1 : 0);
    this.setPhase('jogo');
    this.chanceCooldown = 3;
  }

  private simChance(side: Side, shooter: number, outcome: ShotOutcome) {
    this.stats.shots[side]++;
    if (outcome === 'defesa') this.stats.onTarget[side]++;
    const name = shooter >= 0 ? shortName(this.world.agents[shooter].profile.name) : 'O atacante';
    const text = outcome === 'defesa' ? `${name} bate e o goleiro defende` : outcome === 'trave' ? `Na trave! ${name} quase marca` : `${name} finaliza para fora`;
    this.say(`${text} (${this.team(side).short})`, side === 0 ? 'neutro' : 'neutro');
    this.hooks.cheer(side, outcome === 'trave' ? 0.7 : 0.45);
  }

  /* ------------------------------ Intervalo e fim ------------------------------ */

  private endHalf() {
    this.ambient.stop();
    this.world.emit({ type: 'whistle', long: true });
    this.updatePossession();
    if (this.half === 1 && !this.config.trial) {
      this.minute = HALF;
      this.setPhase('intervalo');
    } else {
      if (this.heroOn) this.leftAt = -1;
      this.setPhase('fim');
    }
  }

  /** Chamado pela tela de intervalo. */
  startSecondHalf() {
    if (this.phase !== 'intervalo') return;
    this.half = 2;
    this.added = 0;
    this.minute = HALF;
    this.lastMinute = HALF;
    if (this.heroOn) this.ratings.energy = Math.min(100, this.ratings.energy + 7);
    this.planHalf();
    this.ambient.kickoff(this.config.heroHome ? 1 : 0);
    this.startHalf();
  }

  private updatePossession() {
    const [a, b] = this.possessionTime;
    const measured = a / (a + b);
    const mine = Math.round(clamp(lerp(measured, 0.5 + this.edge * 0.18, 0.55), 0.28, 0.72) * 100);
    this.stats.possession = [mine, 100 - mine];
  }

  private say(text: string, tone: Tone, minute = Math.floor(this.minute)) {
    this.ticker = [{ id: ++this.tickerId, minute: Math.max(0, minute), text, tone }, ...this.ticker].slice(0, 40);
    this.hooks.changed();
  }

  /* ------------------------------ Nota e súmula ------------------------------ */

  get minutesPlayed(): number {
    const from = this.config.hero.starter ? 0 : this.enteredAt;
    const to = this.leftAt >= 0 ? this.leftAt : Math.min(90, Math.floor(this.minute));
    if (!this.heroOn && this.leftAt < 0) return 0;
    return Math.max(0, to - from);
  }

  rating(): number {
    return computeRating(this.tally, this.score[0] - this.score[1], this.red);
  }

  report(): MatchReport {
    this.updatePossession();
    const { config: c } = this;
    const rating = this.rating();
    const best = rating >= 7.8 && (this.score[0] >= this.score[1] || rating >= 9);
    return {
      season: c.season, round: c.round,
      home: c.heroHome ? c.mine.clubId : c.rival.clubId,
      away: c.heroHome ? c.rival.clubId : c.mine.clubId,
      heroHome: c.heroHome,
      score: [...this.score],
      goals: this.goals,
      stats: this.stats,
      tally: this.tally,
      minutes: this.minutesPlayed,
      started: c.hero.starter,
      rating, motm: best, red: this.red,
      energy: Math.round(this.ratings.energy),
      simulated: false,
    };
  }
}

/** Nota da imprensa, de 3 a 10. */
export function computeRating(t: PlayTally, lead: number, red = false): number {
  const raw = 6
    + t.goals * 1.05 + t.assists * 0.75 + Math.max(0, t.keyPasses - t.assists) * 0.25
    + (t.onTarget - t.goals) * 0.12 - Math.max(0, t.shots - t.onTarget) * 0.08
    + t.passesOk * 0.09 - t.lost * 0.16 + t.dribbles * 0.2 + (t.tackles + t.interceptions) * 0.4
    + t.foulsWon * 0.14 - t.foulsMade * 0.22 - t.yellows * 0.25 - (red ? 1.2 : 0)
    + clamp(lead, -2, 2) * 0.16;
  return Math.round(clamp(raw, 3, 10) * 10) / 10;
}
