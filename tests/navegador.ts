/** Joga a sessão aberta no navegador (`await import('/tests/navegador.ts')`), sem depender do relógio da aba. */
import { Rng } from '../src/core/rng';
import { DrillSession, type MatchSession, type PitchSession } from '../src/match/session';
import { botIntent } from './bot';
import { drillIntent } from './drillbot';

/** Avança jogando até a condição valer. Devolve os segundos simulados. */
export function auto(session: PitchSession, until: () => boolean, max = 400, noise = 7): number {
  const rng = new Rng(7);
  let wait = 0;
  let t = 0;
  while (!until() && t < max) {
    session.update(1 / 60);
    t += 1 / 60;
    const p = session.playable;
    if (!p?.canDraw) {
      wait = 0;
      continue;
    }
    wait += 1 / 60;
    if (wait < 1.1) continue;
    wait = 0.5;
    const it = session instanceof DrillSession ? drillIntent(session.run, session.camera, rng, noise) : botIntent((session as MatchSession).director.play!, session.camera, rng, noise);
    if (it) p.submit(it);
  }
  session.notify();
  return Math.round(t * 10) / 10;
}
