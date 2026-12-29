import { expect, it } from 'vitest';
import { makeAttributes } from '../src/data/attributes';
import { makeConfig, simulate } from './bot';

it('jogo-treino da peneira: quatro lances, curto e sem travar', () => {
  const runs = Array.from({ length: 12 }, (_, i) => simulate(makeConfig(300 + i * 19, { trial: true, attrs: makeAttributes(42) })));
  expect(runs.map((r) => r.stuck).filter(Boolean)).toEqual([]);
  const mean = (f: (r: (typeof runs)[number]) => number) => runs.reduce((a, r) => a + f(r), 0) / runs.length;
  if (process.env.SIM_LOG) console.log('peneira', JSON.stringify({ seg: mean((r) => r.seconds).toFixed(0), lances: mean((r) => r.moments.length).toFixed(1), nota: mean((r) => r.director.rating()).toFixed(2), notas: runs.map((r) => r.director.rating()).join(' ') }));
  expect(mean((r) => r.moments.length)).toBeGreaterThanOrEqual(3.5);
  expect(mean((r) => r.seconds)).toBeLessThan(110);
}, 60000);
