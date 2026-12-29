import { expect, it } from 'vitest';
import { makeAttributes } from '../src/data/attributes';
import { batch } from './batch';

it('meia craque em time grande: partidas terminam e duram de 2 a 3 minutos', () => {
  const b = batch('craque', 16, { position: 'MEI', attrs: makeAttributes(85), mine: 'gavea', rival: 'colina' });
  expect(b.stuck).toEqual([]);
  expect(b.seconds).toBeGreaterThan(100);
  expect(b.seconds).toBeLessThan(200);
}, 60000);
