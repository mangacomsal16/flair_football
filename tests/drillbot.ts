/** Robô que cumpre os treinos desenhando na tela, como um jogador iniciante aplicado. */
import { Vector3 } from 'three';
import { Rng } from '../src/core/rng';
import { makeAttributes } from '../src/data/attributes';
import { getClub } from '../src/data/clubs';
import { buildLineup, createClubs } from '../src/career/squads';
import { MatchCamera } from '../src/match/camera';
import { GOAL_Z } from '../src/match/constants';
import { groundPass } from '../src/match/flight';
import { DrillRun, type DrillConfig, type DrillId } from '../src/match/drills';
import { interpret, type Intent } from '../src/match/stroke';
import { botIntent, H, profile, screen, stroke, W } from './bot';

export function drillConfig(id: DrillId, seed: number, attr: number): DrillConfig {
  const clubs = createClubs(new Rng(seed));
  const kit = getClub('girassol').home;
  const mine = buildLineup({ clubId: 'girassol', state: clubs.girassol, kit, hero: { profile: profile('CA'), ovr: attr } });
  const rivals = buildLineup({ clubId: 'regatas', state: clubs.regatas, kit: getClub('regatas').home });
  return {
    id, seed, hero: mine.find((p) => p.id === 'hero')!, mates: mine.filter((p) => p.id !== 'hero' && p.role !== 'GOL').slice(0, 4),
    rivals: rivals.filter((p) => p.role !== 'GOL').slice(0, 5), keeper: rivals[0], guard: mine.find((p) => p.role === 'GOL')!,
    attrs: makeAttributes(attr), foot: 'direito', morale: 60, difficulty: 'normal', rookie: true,
  };
}

export function drillIntent(run: DrillRun, cam: MatchCamera, rng: Rng, noise: number): Intent | null {
  const w = run.world;
  const start = screen(w.ball.pos, cam);
  const jit = (p: { x: number; y: number }) => ({ x: p.x + rng.gauss() * noise, y: p.y + rng.gauss() * noise });
  const ctx = (loft: 'auto' | 'alta' = 'auto', mode: 'bola' | 'corrida' = 'bola') => ({
    camera: cam.camera, width: W, height: H, world: w, ratings: run.ratings, loft, mode,
    header: run.headerAim, allowShot: run.allowShot, allowPass: run.allowPass,
  });
  if (run.play) {
    if (run.def.id !== 'drible') return botIntent(run.play, cam, rng, noise);
    // Condução: escolhe o corredor mais aberto entre alguns caminhos
    let best: { score: number; path: Vector3[] } | null = null;
    const p = w.hero.pos;
    for (const x1 of [-14, -9, -5, 0, 5, 9, 14]) for (const x2 of [-8, 0, 8]) {
      const path = [new Vector3(p.x, 0, p.z), new Vector3(x1, 0, p.z - 8), new Vector3((x1 + x2) / 2, 0, Math.min(p.z - 14, -33))];
      let near = 9;
      for (let i = 0; i <= 20; i++) {
        const k = i / 20;
        const a = k < 0.5 ? path[0].clone().lerp(path[1], k * 2) : path[1].clone().lerp(path[2], k * 2 - 1);
        for (const r of w.agents) if (r.side === 1 && r.visible) near = Math.min(near, Math.hypot(r.pos.x - a.x, r.pos.z - a.z));
      }
      const score = near - Math.abs(x1) * 0.05;
      if (!best || score > best.score) best = { score, path };
    }
    const pts = best!.path.map((q) => jit(screen(q, cam)));
    const line = [...stroke(pts[0], pts[1], 0, 200, 12), ...stroke(pts[1], pts[2], 0, 200, 12).map((q) => ({ ...q, t: q.t + 200 }))];
    return interpret(line, ctx('auto', 'corrida'));
  }
  if (run.def.id === 'precisao') {
    const t = run.scene.target!;
    const g = run.current.ghost;
    const end = jit(screen(new Vector3(t.x, t.y, GOAL_Z), cam));
    if (!g) return interpret(stroke(start, end), ctx());
    const mid = jit(screen(g[1], cam));
    // Parábola que passa pelo ponto do meio da demonstração
    const bend = { x: 2 * mid.x - (start.x + end.x) / 2, y: 2 * mid.y - (start.y + end.y) / 2 };
    const pts = Array.from({ length: 24 }, (_, i) => {
      const s = i / 23;
      return { x: (1 - s) ** 2 * start.x + 2 * s * (1 - s) * bend.x + s * s * end.x, y: (1 - s) ** 2 * start.y + 2 * s * (1 - s) * bend.y + s * s * end.y, t: s * 380 };
    });
    return interpret(pts, ctx());
  }
  if (run.def.id === 'visao') {
    // Olha os anéis e toca em quem está mais solto
    const mates = w.agents.filter((a) => a.side === 0 && !a.hero && a.visible);
    const open = mates.map((a) => ({ a, m: w.passMargin(groundPass(w.ball.pos.clone(), new Vector3(a.pos.x, 0.18, a.pos.z), 15), 0) })).sort((p, q) => p.m - q.m)[0];
    const p = w.predict(open.a, 0.8);
    return interpret(stroke(start, jit(screen(new Vector3(p.x, 0, p.z), cam))), ctx());
  }
  // Passes: quem está mais livre
  let best: { score: number; intent: Intent } | null = null;
  for (const a of w.agents) {
    if (a.side !== 0 || a.hero || !a.visible) continue;
    for (const loft of ['auto', 'alta'] as const) for (const bend of [0, -60, 60]) {
      const p = w.predict(a, loft === 'alta' ? 1.3 : 0.8);
      const it = interpret(stroke(start, jit(screen(new Vector3(p.x, 0, p.z), cam)), bend), ctx(loft));
      if (it?.kind !== 'passe') continue;
      const score = (it.margin < -0.5 ? 1 : it.margin < 0 ? 0.6 : 0.1) + (it.receiver >= 0 ? 0.4 : 0) + -a.pos.z * 0.004 - Math.abs(bend) * 0.0005 + rng.next() * 0.02;
      if (!best || score > best.score) best = { score, intent: it };
    }
  }
  return best?.intent ?? null;
}

export function playDrill(cfg: DrillConfig, noise = 7): { scores: number[]; grade: number; seconds: number; stuck: string | null; nulls: number; log: string[] } {
  const rng = new Rng(cfg.seed ^ 0x3d1);
  const log: string[] = [];
  const run = new DrillRun(cfg, { changed() {}, flash: (t) => log.push(t), cheer() {} });
  const cam = new MatchCamera();
  cam.setAspect(W / H);
  let cut = -1;
  let seconds = 0;
  let wait = 0;
  let nulls = 0;
  while (run.phase !== 'fim' && seconds < 200) {
    run.update(1 / 60);
    if (run.cutId !== cut) {
      cut = run.cutId;
      cam.cut();
    }
    cam.update(1 / 60, run.world, run.shot());
    seconds += 1 / 60;
    if (!run.canDraw) {
      wait = 0;
      continue;
    }
    wait += 1 / 60;
    if (wait < 1.2) continue;
    wait = 0.6;
    const it = drillIntent(run, cam, rng, noise);
    if (it) run.submit(it);
    else nulls++;
  }
  const out = { scores: run.scores, grade: run.grade, seconds, stuck: run.phase === 'fim' ? null : `${cfg.id} rodada ${run.round} fase ${run.phase}`, nulls, log };
  run.dispose();
  return out;
}
