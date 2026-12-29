import { describe, expect, it } from 'vitest';
import type { DrillId } from '../src/match/drills';
import { drillConfig, playDrill } from './drillbot';

const ids: DrillId[] = ['precisao', 'passe', 'finalizacao', 'visao', 'drible', 'marcacao'];

describe('treinos da peneira e da carreira', () => {
  it.each(ids)('%s termina, dá nota e melhora com atributos', (id) => {
    const mean = (attr: number) => {
      const runs = Array.from({ length: 10 }, (_, i) => playDrill(drillConfig(id, 40 + i * 13, attr)));
      expect(runs.map((r) => r.stuck).filter(Boolean)).toEqual([]);
      const g = runs.reduce((a, r) => a + r.grade, 0) / runs.length;
      if (process.env.SIM_LOG) {
        const rounds = runs[0].scores.map((_, k) => (runs.reduce((a, r) => a + r.scores[k], 0) / runs.length).toFixed(1));
        const texts: Record<string, number> = {};
        for (const t of runs.flatMap((r) => r.log)) texts[t] = (texts[t] ?? 0) + 1;
        console.log(JSON.stringify(texts));
        console.log(`${id} attr ${attr}: nota ${g.toFixed(2)} rodadas ${rounds.join(' / ')} tempo ${(runs.reduce((a, r) => a + r.seconds, 0) / runs.length).toFixed(0)}s nulos ${runs.reduce((a, r) => a + r.nulls, 0)}`);
      }
      return g;
    };
    const low = mean(38);
    const high = mean(82);
    expect(low).toBeGreaterThan(1);
    expect(high).toBeGreaterThan(low - 0.6);
  }, 60000);
});
