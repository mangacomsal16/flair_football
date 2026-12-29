import { expect, it } from 'vitest';
import { makeAttributes } from '../src/data/attributes';
import { batch } from './batch';

it('novato centroavante: partidas terminam e duram de 2 a 3 minutos', () => {
  const b = batch('novato', 16, { position: 'CA', attrs: makeAttributes(50) });
  expect(b.stuck).toEqual([]);
  expect(b.seconds).toBeGreaterThan(100);
  expect(b.seconds).toBeLessThan(200);
}, 60000);
