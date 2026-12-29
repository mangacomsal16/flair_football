import { expect, it } from 'vitest';
import { openSave, packSave } from '../src/career/savefile';
import { createCareer, finishRound, signOffer, simulateMatch } from '../src/career/season';
import type { CareerState } from '../src/career/types';
import { initialAttributes } from '../src/career/growth';
import { profile } from './bot';

function career(): CareerState {
  const hero = structuredClone(profile('CA'));
  return createCareer({ seed: 11, hero, attrs: initialAttributes(hero), difficulty: 'normal', drills: [7, 7, 7, 7, 7] });
}

it('o save em arquivo volta igual, antes e depois de assinar e jogar', () => {
  const c = career();
  expect(openSave(packSave(c, {}))?.career).toEqual(JSON.parse(JSON.stringify(c)));
  signOffer(c, c.offers[0].id);
  for (let i = 0; i < 5; i++) finishRound(c, simulateMatch(c));
  const names = { gavea: { name: 'Meu Time', short: 'MEU' } };
  const back = openSave(packSave(c, names))!;
  expect(back.career).toEqual(JSON.parse(JSON.stringify(c)));
  expect(back.clubNames).toEqual(names);
});

it('recusa arquivos que não são um save inteiro', () => {
  const broken = (change: (c: any) => void) => {
    const c = career();
    change(c);
    return openSave(packSave(c, {}));
  };
  expect(openSave('')).toBeNull();
  expect(openSave('oi')).toBeNull();
  expect(openSave('null')).toBeNull();
  expect(openSave('{"kind":"football-legends","version":1}')).toBeNull();
  expect(openSave(JSON.stringify({ kind: 'outro', version: 1, career: career() }))).toBeNull();
  expect(broken((c) => { c.hero.appearance.hair = 'inexistente'; })).toBeNull();
  expect(broken((c) => { c.hero.appearance.skin = 999; })).toBeNull();
  expect(broken((c) => { delete c.attrs.passeCurto; delete c.attrs.velocidade; })).toBeNull();
  expect(broken((c) => { delete c.clubs.gavea; })).toBeNull();
  expect(broken((c) => { c.league.rounds.pop(); })).toBeNull();
  expect(broken((c) => { c.offers[0].clubId = 'xyz'; })).toBeNull();
  expect(broken((c) => { c.version = 2; })).toBeNull();
});

it('nomes de clubes do arquivo são limpos', () => {
  const back = openSave(packSave(career(), { gavea: { name: '   ', short: 'ABCDEFG' }, xyz: { name: 'Fantasma' }, perdizes: { stadium: 5 as unknown as string } }))!;
  expect(back.clubNames).toEqual({ gavea: { short: 'ABCD' } });
});
