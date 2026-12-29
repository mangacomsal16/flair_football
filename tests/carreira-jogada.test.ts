/** Uma carreira de verdade no início: peneira, contrato e as primeiras rodadas jogadas em campo pelo robô. */
import { expect, it } from 'vitest';
import { trialDrill, trialMatch, matchday } from '../src/career/matchday';
import { canUpgrade, initialAttributes, trainDrill, upgrade } from '../src/career/growth';
import { createCareer, finishRound, signOffer, simulateMatch, unavailable } from '../src/career/season';
import { heroOverall } from '../src/career/table';
import { Rng } from '../src/core/rng';
import { ATTR_KEYS, POSITIONS, type Position } from '../src/data/attributes';
import type { DrillId } from '../src/match/drills';
import { profile, simulate } from './bot';
import { playDrill } from './drillbot';

const ROUNDS_PLAYED = 12;

it.each([['CA', 21, 1], ['MEI', 34, 0], ['VOL', 55, 0]] as [Position, number, number][])('começo de carreira jogado: %s', (position, seed, pick) => {
  const hero = structuredClone(profile(position));
  const attrs = initialAttributes(hero);
  const setup = { hero, attrs, morale: 60, difficulty: 'normal' as const };
  const drills = (['precisao', 'passe', 'finalizacao', 'visao'] as DrillId[]).map((id, i) => {
    const r = playDrill(trialDrill({ ...setup, id, seed: seed * 10 + i }));
    expect(r.stuck).toBeNull();
    return r.grade;
  });
  const game = simulate(trialMatch({ ...setup, seed: seed * 10 + 5 }).config);
  expect(game.stuck).toBeNull();
  drills.push(game.director.rating());

  const c = createCareer({ seed, hero, attrs, difficulty: 'normal', drills });
  signOffer(c, c.offers[Math.min(pick, c.offers.length - 1)].id);
  const log = [`${position} peneira ${drills.map((d) => d.toFixed(1)).join(' ')} = ${c.trial.final} → ${c.contract!.clubId} ${c.contract!.role} ovr ${heroOverall(c)}`];
  const w = POSITIONS[position].weights;
  const rng = new Rng(seed);
  for (let r = 0; r < ROUNDS_PLAYED; r++) {
    while (c.sessions > 0 && c.energy > 50) trainDrill(c, rng.pick(['finalizacao', 'passe', 'drible', 'marcacao'] as DrillId[]), 7.8, true);
    for (;;) {
      const best = [...ATTR_KEYS].filter((k) => canUpgrade(c, k)).sort((a, b) => (w[b] ?? 0.5) - (w[a] ?? 0.5))[0];
      if (!best) break;
      upgrade(c, best);
    }
    const energy = Math.round(c.energy);
    const trust = c.coachTrust.toFixed(0);
    let report;
    let secs = 0;
    if (unavailable(c)) report = simulateMatch(c);
    else {
      const { config } = matchday(c);
      expect(config.mine.lineup).toHaveLength(11);
      expect(new Set([...config.mine.lineup, ...config.rival.lineup].map((p) => p.id)).size).toBe(22);
      const m = simulate(config);
      expect(m.stuck).toBeNull();
      secs = m.seconds;
      report = m.director.report();
      expect(report.goals.filter((g) => g.side === 0)).toHaveLength(report.score[0]);
      expect(report.goals.filter((g) => g.side === 1)).toHaveLength(report.score[1]);
      // Gol do jogador só conta enquanto ele está em campo
      expect(report.goals.filter((g) => g.scorerId === 'hero')).toHaveLength(report.tally.goals);
    }
    const reward = finishRound(c, report);
    log.push(`  r${r + 1} ${report.started ? 'tit' : 'res'} ${report.minutes}' ${report.score.join('-')} ${report.tally.goals}g${report.tally.assists}a nota ${report.rating} | en ${energy}→${report.energy} conf ${trust}${reward.trust >= 0 ? '+' : ''}${reward.trust} xp ${reward.xpTotal} nv ${c.level} ovr ${heroOverall(c)} rep ${c.reputation.toFixed(0)} moral ${c.morale.toFixed(0)} obj ${reward.objectives.filter((o) => o.done).length}/3 pos ${reward.position[1]} ${secs.toFixed(0)}s ${c.alerts.splice(0).join(' · ')}`);
  }
  expect(c.season.games).toBeGreaterThan(8);
  expect(heroOverall(c)).toBeGreaterThan(50);
  if (process.env.SIM_LOG) console.log(log.join('\n'));
}, 60_000);
