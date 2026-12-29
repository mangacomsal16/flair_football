/** Robô que joga desenhando traços na tela, para testar a partida inteira sem interface. */
import { Vector3 } from 'three';
import { distToSegment } from '../src/core/math';
import { Rng } from '../src/core/rng';
import { makeAttributes, overall, type Attributes, type Position } from '../src/data/attributes';
import { DEFAULT_APPEARANCE, DEFAULT_GEAR, DEFAULT_TRAINING_KIT } from '../src/data/appearance';
import { getClub } from '../src/data/clubs';
import { buildBench, buildLineup, coverFor, createClubs, pickKits } from '../src/career/squads';
import type { HeroProfile } from '../src/career/types';
import { MatchCamera } from '../src/match/camera';
import { GOAL_HALF, GOAL_Z } from '../src/match/constants';
import { MatchDirector, type MatchConfig } from '../src/match/director';
import type { PlayController } from '../src/match/play';
import type { Difficulty } from '../src/match/ratings';
import { interpret, type AimContext, type Intent, type StrokePoint } from '../src/match/stroke';

export const W = 1280;
export const H = 720;

export const profile = (position: Position): HeroProfile => ({
  identity: { firstName: 'Teste', lastName: 'Robô', nickname: 'Robô', nationality: 'BR', age: 17, foot: 'direito', position },
  appearance: DEFAULT_APPEARANCE, gear: DEFAULT_GEAR, number: 9, trainingKit: DEFAULT_TRAINING_KIT,
});

export function screen(p: Vector3, cam: MatchCamera) {
  const v = p.clone().project(cam.camera);
  return { x: ((v.x + 1) / 2) * W, y: ((1 - v.y) / 2) * H };
}

/** Traço reto ou curvo entre dois pontos da tela. bend em pixels, ms total. */
export function stroke(a: { x: number; y: number }, b: { x: number; y: number }, bend = 0, ms = 380, n = 24): StrokePoint[] {
  const dx = b.x - a.x;
  const dy = b.y - a.y;
  const len = Math.max(1, Math.hypot(dx, dy));
  return Array.from({ length: n }, (_, i) => {
    const s = i / (n - 1);
    const off = 4 * s * (1 - s) * bend;
    return { x: a.x + dx * s + (-dy / len) * off, y: a.y + dy * s + (dx / len) * off, t: s * ms };
  });
}

export function botIntent(play: PlayController, cam: MatchCamera, rng: Rng, noise = 7): Intent | null {
  const w = play.world;
  const ctx = (extra: Partial<AimContext> = {}): AimContext => ({
    camera: cam.camera, width: W, height: H, world: w, ratings: play.ratings, loft: 'auto', mode: 'bola',
    header: play.headerAim, allowShot: play.allowShot, allowPass: play.allowPass, ...extra,
  });
  const jit = (p: { x: number; y: number }) => ({ x: p.x + rng.gauss() * noise, y: p.y + rng.gauss() * noise });
  const start = screen(w.ball.pos, cam);

  if (play.allowRun && !play.allowKick) {
    // Vai ao ponto da linha de ameaça mais perto de onde está
    const [a, b] = play.threat() ?? [w.ball.pos, w.ball.pos];
    const k = Math.min(0.85, Math.max(0.35, distToSegment(w.hero.pos.x, w.hero.pos.z, a, b).t));
    const mid = new Vector3(a.x + (b.x - a.x) * k, 0, a.z + (b.z - a.z) * k);
    const h = screen(new Vector3(w.hero.pos.x, 0, w.hero.pos.z), cam);
    return interpret(stroke(h, jit(screen(mid, cam))), ctx({ mode: 'corrida' }));
  }

  const options: { score: number; intent: Intent }[] = [];
  const keeper = w.keeperOf(1)!;
  if (play.allowShot) {
    const xg = play.headerAim ? 0.4 : w.shotQuality(0, w.ball.pos.x, w.ball.pos.z);
    for (const sx of [-1, 1]) for (const y of [0.5, 1.7]) for (const bend of [0, -40, 40]) {
      const p = jit(screen(new Vector3(sx * (GOAL_HALF - 0.9), y, GOAL_Z), cam));
      const it = interpret(stroke(start, p, bend, rng.range(260, 520)), ctx());
      if (it?.kind !== 'chute') continue;
      const open = Math.min(1, Math.abs(it.flight.to.x - keeper.pos.x) / 4.5);
      options.push({ score: (it.blocked ? 0.1 : 1) * (0.35 + open) * (xg + 0.05) * (play.setup.penalty ? 9 : 1) + rng.next() * 0.03, intent: it });
    }
  }
  if (play.allowPass) {
    for (const a of w.agents) {
      if (a.side !== 0 || a.hero || a.role === 'GOL') continue;
      const d = Math.hypot(a.pos.x - w.ball.pos.x, a.pos.z - w.ball.pos.z);
      if (d < 4 || d > 45) continue;
      const p = w.predict(a, 0.9);
      for (const loft of ['auto', 'alta'] as const) {
        const it = interpret(stroke(start, jit(screen(new Vector3(p.x, 0, p.z), cam))), ctx({ loft }));
        if (it?.kind !== 'passe') continue;
        const xg = w.shotQuality(0, it.flight.to.x, it.flight.to.z);
        const safe = it.margin < -1 ? 1 : it.margin < 0 ? 0.55 : 0.12;
        options.push({ score: safe * (xg * 0.85 + 0.02 + (w.ball.pos.z - it.flight.to.z) * 0.0012) + rng.next() * 0.02, intent: it });
      }
    }
  }
  if (play.allowRun && !play.headerAim && rng.chance(0.22)) {
    const p = new Vector3(w.hero.pos.x * 0.7 + rng.range(-4, 4), 0, Math.max(-46, w.hero.pos.z - 9));
    const it = interpret(stroke(start, screen(p, cam)), ctx({ mode: 'corrida' }));
    if (it) options.push({ score: 0.3, intent: it });
  }
  options.sort((a, b) => b.score - a.score);
  return options[0]?.intent ?? null;
}

export function makeConfig(seed: number, o: { mine?: string; rival?: string; position?: Position; attrs?: Attributes; home?: boolean; difficulty?: Difficulty; starter?: boolean; trial?: boolean } = {}): MatchConfig {
  const rng = new Rng(seed);
  const clubs = createClubs(rng);
  const mine = o.mine ?? 'girassol';
  const rival = o.rival ?? 'guaiba';
  const home = o.home ?? true;
  const position = o.position ?? 'CA';
  const attrs = o.attrs ?? makeAttributes(52);
  const [hk, ak] = home ? pickKits(mine, rival) : pickKits(rival, mine);
  const [a, b] = [getClub(mine), getClub(rival)];
  const [mk, rk] = home ? [hk, ak] : [ak, hk];
  const me = { clubId: mine, state: clubs[mine], kit: mk, hero: { profile: profile(position), ovr: overall(attrs, position) } };
  const them = { clubId: rival, state: clubs[rival], kit: rk };
  return {
    seed, season: 2026, round: 0, heroHome: home,
    mine: { clubId: mine, short: a.short, name: a.name, strength: clubs[mine].strength, kit: mk, bench: buildBench(me), lineup: buildLineup(me) },
    rival: { clubId: rival, short: b.short, name: b.name, strength: clubs[rival].strength, kit: rk, bench: buildBench(them), lineup: buildLineup(them) },
    hero: { attrs, foot: 'direito', position, morale: 60, energy: 95, starter: o.starter ?? true, cover: coverFor(me, position) },
    difficulty: o.difficulty ?? 'normal', derby: false, trial: o.trial,
  };
}

export interface SimResult {
  director: MatchDirector;
  seconds: number;
  moments: { kind: string; end: string; touches: number; seconds: number; intents: string[] }[];
  stuck: string | null;
}

/** Joga uma partida inteira em passos de 1/60 s. */
export function simulate(cfg: MatchConfig, think = 1.6, noise = 7): SimResult {
  const rng = new Rng(cfg.seed ^ 0xabc);
  const d = new MatchDirector(cfg, { changed() {}, flash() {}, cheer() {} });
  const cam = new MatchCamera();
  cam.setAspect(W / H);
  const dt = 1 / 60;
  let seconds = 0;
  let play: PlayController | null = null;
  let start = 0;
  let intents: string[] = [];
  let wait = 0;
  const moments: SimResult['moments'] = [];
  let stuck: string | null = null;
  let phaseSince = 0;
  let lastPhase = '';
  while (d.phase !== 'fim' && seconds < 600) {
    if (d.phase === 'intervalo') d.startSecondHalf();
    const was = d.play;
    d.update(dt);
    seconds += dt;
    if (d.play !== play) {
      if (play && was === play) moments.push({ kind: play.setup.kind, end: play.result?.end ?? '?', touches: play.touches, seconds: seconds - start, intents });
      play = d.play;
      start = seconds;
      intents = [];
      cam.cut();
    }
    cam.update(dt, d.world, d.play ? d.play.shot() : { kind: 'tv', side: 1 });
    if (d.play?.canDraw) {
      wait += dt;
      if (wait > think * rng.range(0.7, 1.4)) {
        wait = 0;
        const it = botIntent(d.play, cam, rng, noise);
        if (it) {
          intents.push(it.label);
          d.play.submit(it);
        } else intents.push('nada');
      }
    } else wait = 0;
    const key = `${d.phase}/${d.play?.phase ?? ''}`;
    if (key !== lastPhase) {
      lastPhase = key;
      phaseSince = seconds;
    } else if (seconds - phaseSince > (key === 'jogo/' ? 60 : 14)) {
      stuck = `${key} aos ${d.minute.toFixed(1)}`;
      break;
    }
  }
  if (seconds >= 600) stuck = 'partida longa demais';
  return { director: d, seconds, moments, stuck };
}
