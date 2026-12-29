import { describe, expect, it } from 'vitest';
import { createRounds, roundDate, ROUNDS, transferWindow } from '../src/career/calendar';
import { computeTable, zoneOf } from '../src/career/table';
import type { LeagueState } from '../src/career/types';
import { Rng } from '../src/core/rng';
import { CLUB_IDS } from '../src/data/clubs';

describe('calendário', () => {
  const rounds = createRounds(new Rng(7));

  it('tem 38 rodadas com os 20 clubes em campo uma vez cada', () => {
    expect(rounds).toHaveLength(ROUNDS);
    for (const list of rounds) {
      expect(list).toHaveLength(10);
      expect(new Set(list.flatMap((f) => [f.home, f.away])).size).toBe(20);
    }
  });

  it('cada confronto acontece duas vezes, com mando invertido', () => {
    const pairs = new Set(rounds.flat().map((f) => `${f.home}>${f.away}`));
    expect(pairs.size).toBe(380);
    for (const a of CLUB_IDS) for (const b of CLUB_IDS) if (a !== b) expect(pairs.has(`${a}>${b}`)).toBe(true);
  });

  it('ninguém passa de três jogos seguidos em casa ou fora', () => {
    let worst = 0;
    for (const id of CLUB_IDS) {
      let run = 0;
      let last = '';
      for (const list of rounds) {
        const side = list.some((f) => f.home === id) ? 'casa' : 'fora';
        run = side === last ? run + 1 : 1;
        last = side;
        worst = Math.max(worst, run);
      }
    }
    expect(worst).toBeLessThanOrEqual(3);
  });

  it('segue as datas de 2026, com pausa no meio do ano', () => {
    const dates = Array.from({ length: ROUNDS }, (_, i) => roundDate(2026, i));
    expect(dates[0]).toBe('2026-01-28');
    expect(dates[ROUNDS - 1]).toBe('2026-12-02');
    expect([...dates].sort()).toEqual(dates);
    expect(new Set(dates).size).toBe(ROUNDS);
    const gap = (Date.parse(dates[18]) - Date.parse(dates[17])) / 86_400_000;
    expect(gap).toBeGreaterThan(35);
    for (const season of [2027, 2028, 2031]) {
      const list = Array.from({ length: ROUNDS }, (_, i) => roundDate(season, i));
      expect([...list].sort()).toEqual(list);
      expect(list[0].slice(0, 4)).toBe(String(season));
      expect(list[ROUNDS - 1].slice(0, 4)).toBe(String(season));
    }
  });

  it('abre a janela no começo, no meio e no fim', () => {
    const open = Array.from({ length: 39 }, (_, r) => transferWindow(r).open);
    expect(open[0] && open[3] && open[18] && open[22] && open[38]).toBe(true);
    expect(open[4] || open[17] || open[23] || open[37]).toBe(false);
  });
});

describe('tabela', () => {
  const league = (scores: [string, string, number, number][]): LeagueState => ({
    season: 2026, round: 1,
    rounds: [CLUB_IDS.reduce<LeagueState['rounds'][number]>((list, id, i) => {
      if (i % 2 === 0) list.push({ home: id, away: CLUB_IDS[i + 1], score: scores[i / 2] ? [scores[i / 2][2], scores[i / 2][3]] : [0, 0] });
      return list;
    }, [])],
  });

  it('soma pontos e desempata por vitórias, saldo e gols', () => {
    const t = computeTable(league([['', '', 3, 0], ['', '', 1, 0], ['', '', 4, 3]]));
    expect(t[0]).toMatchObject({ clubId: CLUB_IDS[0], points: 3, gd: 3, pos: 1 });
    expect(t[1]).toMatchObject({ clubId: CLUB_IDS[4], gf: 4, gd: 1 });
    expect(t[2]).toMatchObject({ clubId: CLUB_IDS[2], gf: 1, gd: 1 });
    expect(t[19].clubId).toBe(CLUB_IDS[1]);
    expect(t.reduce((a, r) => a + r.gd, 0)).toBe(0);
  });

  it('reparte as zonas da classificação', () => {
    const count = Array.from({ length: 20 }, (_, i) => zoneOf(i + 1)).reduce<Record<string, number>>((m, z) => ({ ...m, [z]: (m[z] ?? 0) + 1 }), {});
    expect(count).toEqual({ liberta: 4, pre: 2, sula: 6, meio: 4, queda: 4 });
  });
});
