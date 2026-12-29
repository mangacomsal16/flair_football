import { expect, it } from 'vitest';
import { makeAttributes } from '../src/data/attributes';
import { batch } from './batch';

it('volante mediano: partidas terminam e duram de 2 a 3 minutos', () => {
  const b = batch('volante', 16, { position: 'VOL', attrs: makeAttributes(66), mine: 'praiana', rival: 'pampa' });
  expect(b.stuck).toEqual([]);
  expect(b.seconds).toBeGreaterThan(100);
  expect(b.seconds).toBeLessThan(200);
}, 60000);
