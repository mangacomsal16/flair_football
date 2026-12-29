/**
 * Sessão em campo: liga motor, câmera, desenho e som, e avisa a interface quando algo muda.
 * MatchSession é a partida; DrillSession são os treinos.
 */
import type { MoodId } from '../three/world/moods';
import { sound } from '../audio/sound';
import { clamp } from '../core/math';
import type { Club } from '../data/clubs';
import { MatchCamera, type CameraShot } from './camera';
import { MatchDirector, type MatchConfig } from './director';
import { DrillRun, type DrillConfig } from './drills';
import type { Playable, Tone } from './play';
import type { HeroRatings } from './ratings';
import { interpret, type AimContext, type DrawMode, type Intent, type LoftMode, type StrokePoint } from './stroke';
import type { World, WorldEvent } from './world';

export type Venue =
  | { kind: 'estadio'; club: Club; visitor: Club; mood: MoodId; fill: number }
  | { kind: 'treino'; mood: MoodId };

export interface Flash {
  id: number;
  text: string;
  tone: Tone;
}

export interface Draft {
  points: StrokePoint[];
  intent: Intent | null;
}

export abstract class PitchSession {
  readonly camera = new MatchCamera();
  abstract readonly world: World;
  abstract readonly ratings: HeroRatings;
  abstract readonly playable: Playable | null;
  draft: Draft | null = null;
  loft: LoftMode = 'auto';
  mode: DrawMode = 'bola';
  flash: Flash | null = null;
  paused = false;
  version = 0;
  /** Vibração pedida à torcida desenhada: [lado, força]. */
  cheers: [side: 'home' | 'away', strength: number][] = [];

  private listeners = new Set<() => void>();
  private flashId = 0;
  private sinceNotify = 0;
  private offSound: (() => void) | null = null;
  /** O modo de corrida foi imposto pela defesa, não escolhido. */
  private forcedRun = false;

  constructor(readonly venue: Venue) {}

  protected abstract step(dt: number): void;
  abstract shot(): CameraShot;
  /** Texto do telão. */
  abstract board(): [string, string];

  subscribe = (fn: () => void) => {
    this.listeners.add(fn);
    return () => {
      this.listeners.delete(fn);
    };
  };

  notify = () => {
    this.version++;
    this.sinceNotify = 0;
    for (const fn of [...this.listeners]) fn();
  };

  /** Avança o jogo. Chamado a cada quadro pela cena 3D. */
  update(realDt: number) {
    const dt = Math.min(realDt, 0.05);
    if (!this.paused) {
      this.step(dt);
      this.syncMode();
      sound.tickCrowd(dt, this.playable?.canDraw ? 0.5 : 0);
    }
    this.camera.update(this.paused ? 0 : dt, this.world, this.shot());
    this.sinceNotify += dt;
    if (this.sinceNotify > 0.12) this.notify();
  }

  /** Mantém o modo de desenho coerente com o que o lance permite. */
  private syncMode() {
    const p = this.playable;
    if (!p?.canDraw) return;
    if (!p.allowRun) this.mode = 'bola';
    else if (!p.allowKick) {
      this.mode = 'corrida';
      this.forcedRun = true;
    } else if (this.forcedRun) {
      // Roubou a bola: volta a tocar e chutar
      this.mode = 'bola';
      this.forcedRun = false;
    }
  }

  private context(width: number, height: number): AimContext {
    const p = this.playable!;
    return {
      camera: this.camera.camera, width, height, world: this.world, ratings: this.ratings,
      loft: this.loft, mode: this.mode, header: p.headerAim, allowShot: p.allowShot, allowPass: p.allowPass,
    };
  }

  /** Relê o traço em andamento para atualizar a prévia. */
  preview(points: StrokePoint[], width: number, height: number) {
    if (!this.playable?.canDraw) {
      this.draft = null;
      return;
    }
    this.draft = { points, intent: interpret(points, this.context(width, height)) };
  }

  /** Solta o traço: vira jogada. Devolve false se era curto ou inválido. */
  release(points: StrokePoint[], width: number, height: number): boolean {
    const p = this.playable;
    this.draft = null;
    if (!p?.canDraw) return false;
    const intent = interpret(points, this.context(width, height));
    if (!intent) return false;
    const ok = p.submit(intent);
    if (ok) this.mode = 'bola';
    this.notify();
    return ok;
  }

  /** Reserva as faixas da tela cobertas pela interface, em pixels. */
  reserve(height: number, top: number, bottom: number) {
    this.camera.margin.top = clamp(1 - (2 * top) / height, 0.34, 0.84);
    this.camera.margin.bottom = clamp(1 - (2 * bottom) / height, 0.3, 0.86);
  }

  setMode(mode: DrawMode) {
    const p = this.playable;
    if (mode === 'corrida' && p && !p.allowRun) return;
    if (mode === 'bola' && p && !p.allowKick) return;
    this.mode = mode;
    this.notify();
  }

  setLoft(loft: LoftMode) {
    this.loft = loft;
    this.notify();
  }

  setPaused(on: boolean) {
    this.paused = on;
    this.notify();
  }

  protected say = (text: string, tone: Tone) => {
    this.flash = { id: ++this.flashId, text, tone };
    this.notify();
  };

  /** Traduz os acontecimentos do mundo em som e tremor de câmera. */
  protected wireSound(world: World) {
    this.offSound = world.on((e: WorldEvent) => {
      switch (e.type) {
        case 'kick':
          sound.kick(e.power);
          if (e.by === world.heroIdx && e.shot) this.camera.kick(0.35 + e.power * 0.35);
          break;
        case 'bounce':
          sound.bounce(e.speed);
          break;
        case 'post':
          sound.post();
          sound.gasp();
          this.camera.kick(0.7);
          break;
        case 'net':
          sound.net();
          break;
        case 'save':
        case 'block':
          sound.save();
          sound.gasp();
          break;
        case 'tackle':
          sound.tackle();
          break;
        case 'whistle':
          sound.whistle(e.long, e.long ? 2 : 1);
          break;
        case 'goal':
          this.camera.kick(0.9);
          break;
      }
    });
  }

  dispose() {
    this.offSound?.();
    this.listeners.clear();
    sound.stopCrowd();
  }
}

export class MatchSession extends PitchSession {
  readonly director: MatchDirector;
  private seenPlay: unknown = null;
  private seenPhase = '';

  constructor(readonly config: MatchConfig, venue: Venue) {
    super(venue);
    this.director = new MatchDirector(config, {
      changed: this.notify,
      flash: this.say,
      cheer: (side, strength) => {
        const mineHome = config.heroHome;
        this.cheers.push([(side === 0) === mineHome ? 'home' : 'away', strength]);
        const loud = (side === 0) === mineHome;
        if (loud) sound.cheer(strength);
        else if (strength > 0.9) sound.boo();
        else sound.gasp();
      },
    });
    this.wireSound(this.director.world);
    sound.startCrowd(venue.kind === 'treino' ? 0.3 : 0.5 + venue.fill * 0.5);
  }

  get world() {
    return this.director.world;
  }
  get ratings() {
    return this.director.ratings;
  }
  get playable() {
    return this.director.phase === 'lance' ? this.director.play : null;
  }

  protected step(dt: number) {
    const d = this.director;
    if (d.phase === 'intervalo' || d.phase === 'fim') {
      d.world.update(dt * 0.4);
      return;
    }
    d.update(dt);
    if (d.play !== this.seenPlay || d.phase !== this.seenPhase) {
      const wasCut = this.seenPhase === 'corte';
      if (wasCut || (d.play && d.play !== this.seenPlay)) this.camera.cut();
      if (d.play !== this.seenPlay) this.mode = 'bola';
      this.seenPlay = d.play;
      this.seenPhase = d.phase;
    }
  }

  shot(): CameraShot {
    const d = this.director;
    if (d.phase === 'abertura') return { kind: 'abertura' };
    if (d.play && (d.phase === 'lance' || d.phase === 'corte')) return d.play.shot();
    if (d.phase === 'gol') {
      const last = d.goals[d.goals.length - 1];
      const who = d.world.agents.findIndex((a) => a.profile.id === last?.scorerId && a.side === last?.side);
      if (who >= 0) return { kind: 'festa', who };
    }
    return { kind: 'tv', side: d.half === 1 ? 1 : -1 };
  }

  board(): [string, string] {
    const d = this.director;
    const { mine, rival, heroHome } = this.config;
    const [a, b] = d.score;
    const text = heroHome ? `${mine.short} ${a}-${b} ${rival.short}` : `${rival.short} ${b}-${a} ${mine.short}`;
    return [text, d.phase === 'intervalo' ? 'INTERVALO' : `${Math.floor(d.minute)}'`];
  }

  override dispose() {
    this.director.dispose();
    super.dispose();
  }
}

export class DrillSession extends PitchSession {
  readonly run: DrillRun;
  private seenCut = -1;

  constructor(readonly config: DrillConfig, venue: Venue) {
    super(venue);
    this.run = new DrillRun(config, {
      changed: this.notify,
      flash: this.say,
      cheer: (strength) => {
        this.cheers.push(['home', strength]);
        sound.cheer(strength * 0.85);
      },
    });
    this.wireSound(this.run.world);
    sound.startCrowd(0.22);
  }

  get world() {
    return this.run.world;
  }
  get ratings() {
    return this.run.ratings;
  }
  get playable(): Playable | null {
    return this.run.phase === 'aim' || this.run.phase === 'jogo' ? this.run : null;
  }

  protected step(dt: number) {
    this.run.update(dt);
    if (this.run.cutId !== this.seenCut) {
      this.seenCut = this.run.cutId;
      this.mode = 'bola';
      this.camera.cut();
    }
  }

  shot(): CameraShot {
    return this.run.shot();
  }

  board(): [string, string] {
    return ['PENEIRA', this.run.def.title];
  }

  override dispose() {
    this.run.dispose();
    super.dispose();
  }
}
