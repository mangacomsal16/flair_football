import { expect, it } from 'vitest';
import { makeAttributes } from '../src/data/attributes';
import { batch } from './batch';

it('ponta novato em time fraco, fora de casa: partidas terminam e duram de 2 a 3 minutos', () => {
  const b = batch('zebra', 16, { position: 'PON', attrs: makeAttributes(48), mine: 'oeste', rival: 'gavea', home: false });
  expect(b.stuck).toEqual([]);
  expect(b.seconds).toBeGreaterThan(100);
  expect(b.seconds).toBeLessThan(200);
}, 60000);
