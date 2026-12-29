import { describe, expect, it } from 'vitest';
import { ROUNDS } from '../src/career/calendar';
import { askRenewal, haggle, isStarter, trialOffers } from '../src/career/contracts';
import { AUTO_GRADE, canUpgrade, initialAttributes, rest, trainDrill, upgrade, upgradeCost } from '../src/career/growth';
import { contractOver, createCareer, finishRound, signOffer, simulateMatch, startSeason, unavailable } from '../src/career/season';
import { computeTable, heroOverall, ranking } from '../src/career/table';
import type { CareerState } from '../src/career/types';
import { Rng } from '../src/core/rng';
import { ATTR_KEYS, POSITIONS, type AttrKey, type Position } from '../src/data/attributes';
import { CLUBS, getClub, hiringLevel } from '../src/data/clubs';
import { profile } from './bot';

const start = (seed: number, position: Position, grade = 7): CareerState => {
  const hero = structuredClone(profile(position));
  return createCareer({ seed, hero, attrs: initialAttributes(hero), difficulty: 'normal', drills: [grade, grade, grade, grade, grade] });
};

/** Joga a temporada no automático: treina o que pesa na posição e gasta os pontos. */
function season(c: CareerState) {
  const w = POSITIONS[c.hero.identity.position].weights;
  const order = [...ATTR_KEYS].sort((a, b) => (w[b] ?? 0.5) - (w[a] ?? 0.5));
  let starts = 0;
  let offers = 0;
  while (c.league.round < ROUNDS) {
    if (c.energy < 72) rest(c);
    const id = ({ CA: 'finalizacao', PON: 'drible', MEI: 'passe', VOL: 'marcacao' } as const)[c.hero.identity.position];
    while (c.sessions > 0 && c.energy > 45) trainDrill(c, id, AUTO_GRADE, false);
    for (;;) {
      const best = order.filter((k) => canUpgrade(c, k)).sort((a, b) => (w[b] ?? 0.5) / upgradeCost(c.attrs[b]) - (w[a] ?? 0.5) / upgradeCost(c.attrs[a]))[0] as AttrKey | undefined;
      if (!best) break;
      upgrade(c, best);
    }
    if (isStarter(c) && !unavailable(c)) starts++;
    const before = c.offers.length;
    finishRound(c, simulateMatch(c));
    offers += Math.max(0, c.offers.length - before);
  }
  return { starts, offers };
}

describe('peneira e primeiro contrato', () => {
  it('notas melhores abrem portas maiores, e sempre há duas propostas', () => {
    const top = (grade: number) => {
      const levels: number[] = [];
      for (let s = 0; s < 40; s++) {
        const offers = trialOffers(new Rng(s), grade, [grade, grade, grade, grade, grade], 50);
        expect(offers.length).toBeGreaterThanOrEqual(2);
        expect(new Set(offers.map((o) => o.clubId)).size).toBe(offers.length);
        levels.push(Math.max(...offers.map((o) => hiringLevel(getClub(o.clubId).reputation))));
      }
      return levels.reduce((a, b) => a + b, 0) / levels.length;
    };
    const [low, mid, high] = [top(3.5), top(7), top(9.4)];
    expect(low).toBe(1);
    expect(mid).toBeGreaterThan(low);
    expect(high).toBe(5);
  });

  it('a negociação melhora a proposta ou cansa o clube, sem deixar ninguém sem opção', () => {
    for (let s = 0; s < 60; s++) {
      const c = start(s, 'MEI', 8);
      const rng = new Rng(s);
      for (let i = 0; i < 12 && c.offers.length; i++) {
        const o = c.offers[i % c.offers.length];
        const wage = o.wage;
        const r = haggle(c, rng, o.id, 'salario');
        if (r.ok) expect(o.wage).toBeGreaterThan(wage);
        if (r.gone) expect(c.offers).not.toContain(o);
      }
      expect(c.offers.length).toBeGreaterThanOrEqual(1);
    }
  });
});

describe('temporadas inteiras', () => {
  const cases: [string, Position, number][] = [['fraco', 'CA', 4.5], ['médio', 'MEI', 7], ['ótimo', 'PON', 9.2], ['volante', 'VOL', 7]];

  it.each(cases)('três anos de carreira: %s', (label, position, grade) => {
    const log: string[] = [];
    const champions: string[] = [];
    const curve = [0, 0, 0, 0];
    for (let s = 0; s < 4; s++) {
      const c = start(900 + s * 31, position, grade);
      const first = heroOverall(c);
      signOffer(c, c.offers[0].id);
      const line = [`${label} ${c.contract!.clubId} ovr ${first}`];
      for (let y = 0; y < 3; y++) {
        const { starts, offers } = season(c);
        const table = computeTable(c.league);
        expect(table.every((r) => r.played === ROUNDS)).toBe(true);
        expect(table.reduce((a, r) => a + r.gd, 0)).toBe(0);
        const goals = table.reduce((a, r) => a + r.gf, 0) / 380;
        expect(goals).toBeGreaterThan(2);
        expect(goals).toBeLessThan(3.2);
        const scorer = ranking(c, 'goals')[0];
        champions.push(table[0].clubId);
        [0, 3, 16, 19].forEach((p, i) => (curve[i] += table[p].points / 12));
        expect(c.seasonEnd).not.toBeNull();
        for (const k of ATTR_KEYS) expect(c.attrs[k]).toBeLessThanOrEqual(99);
        for (const v of [c.energy, c.morale, c.reputation, c.coachTrust]) {
          expect(v).toBeGreaterThanOrEqual(0);
          expect(v).toBeLessThanOrEqual(100);
        }
        const st = c.season;
        line.push(`| ${c.league.season}: ovr ${heroOverall(c)} nv ${c.level} jogos ${st.games} (tit ${starts}) ${st.goals}g ${st.assists}a nota ${(st.ratingSum / Math.max(1, st.games)).toFixed(2)} rep ${c.reputation.toFixed(0)} conf ${c.coachTrust.toFixed(0)} moral ${c.morale.toFixed(0)} fas ${c.fans} R$${Math.round(c.money / 1000)}k pos ${c.seasonEnd!.position} prop ${offers} conv ${c.callUps} art ${scorer.goals} ${c.seasonEnd!.awards.join('+')}`);
        const better = [...c.offers].sort((a, b) => getClub(b.clubId).reputation - getClub(a.clubId).reputation)[0];
        if (contractOver(c) || (better && getClub(better.clubId).reputation > getClub(c.contract!.clubId).reputation)) signOffer(c, better.id);
        else startSeason(c);
        expect(c.league.round).toBe(0);
        expect(c.contract!.until).toBeGreaterThanOrEqual(c.league.season);
        line.push(`→ ${c.contract!.clubId} R$${Math.round(c.contract!.wage / 1000)}k ${c.contract!.role}`);
      }
      log.push(line.join(' '));
      expect(JSON.stringify(c).length).toBeLessThan(900_000);
    }
    if (process.env.SIM_LOG) console.log(log.join('\n'), '\ncampeões:', champions.join(' '), '\npontos 1º 4º 17º 20º:', curve.map((v) => v.toFixed(0)).join(' '));
  }, 60_000);

  it('o empresário e a diretoria respondem conforme o momento', () => {
    const c = start(5, 'CA', 7);
    signOffer(c, c.offers[0].id);
    expect(askRenewal(c, new Rng(1)).tone).not.toBe('boa');
    expect(CLUBS.every((x) => c.interest[x.id] >= 0)).toBe(true);
  });
});
