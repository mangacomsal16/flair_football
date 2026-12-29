/** Conquistas da carreira e prêmios de fim de temporada. */
import { getClub, hiringLevel, isDerby } from '../data/clubs';
import type { IconName } from '../ui/pixel/Icon';
import { computeTable, ranking } from './table';
import type { CareerState, MatchReport } from './types';

export interface Achievement {
  id: string;
  title: string;
  hint: string;
  icon: IconName;
  done(c: CareerState, r: MatchReport | null): boolean;
}

/** Para criar uma conquista nova, basta acrescentar uma entrada. */
export const ACHIEVEMENTS: Achievement[] = [
  { id: 'estreia', title: 'Primeiro apito', hint: 'Entre em campo como profissional.', icon: 'apito', done: (c) => c.totals.games >= 1 },
  { id: 'gol1', title: 'Rede balançando', hint: 'Marque o primeiro gol.', icon: 'bola', done: (c) => c.totals.goals >= 1 },
  { id: 'assist1', title: 'Garçom', hint: 'Dê a primeira assistência.', icon: 'mao', done: (c) => c.totals.assists >= 1 },
  { id: 'hattrick', title: 'Bola do jogo', hint: 'Faça três gols na mesma partida.', icon: 'estrela', done: (_, r) => !!r && r.tally.goals >= 3 },
  { id: 'nota9', title: 'Dia de gala', hint: 'Receba nota 9,0 ou mais.', icon: 'jornal', done: (_, r) => !!r && r.minutes > 0 && r.rating >= 9 },
  { id: 'classico', title: 'Dono da cidade', hint: 'Marque em um clássico vencido.', icon: 'bandeira', done: (_, r) => !!r && isDerby(r.home, r.away) && r.score[0] > r.score[1] && r.tally.goals > 0 },
  { id: 'titular10', title: 'Lugar cativo', hint: 'Comece dez jogos como titular.', icon: 'camisa', done: (c) => c.totals.starts >= 10 },
  { id: 'gols10', title: 'Dois dígitos', hint: 'Marque dez gols em uma temporada.', icon: 'grafico', done: (c) => c.season.goals >= 10 },
  { id: 'gols50', title: 'Meio cento', hint: 'Chegue a 50 gols na carreira.', icon: 'trofeu', done: (c) => c.totals.goals >= 50 },
  { id: 'nivel15', title: 'Mais que promessa', hint: 'Alcance o nível 15.', icon: 'raio', done: (c) => c.level >= 15 },
  { id: 'elite', title: 'Camisa pesada', hint: 'Assine com um clube de elite.', icon: 'escudo', done: (c) => !!c.contract && hiringLevel(getClub(c.contract.clubId).reputation) === 5 },
  { id: 'selecao', title: 'Convocado', hint: 'Seja chamado para a seleção.', icon: 'apito', done: (c) => c.callUps > 0 },
  { id: 'artilheiro', title: 'Artilheiro', hint: 'Termine o campeonato como goleador.', icon: 'alvo', done: (c) => c.history.some((h) => h.awards.includes('Artilheiro do campeonato')) },
  { id: 'campeao', title: 'Campeão brasileiro', hint: 'Levante a taça do Brasileirão.', icon: 'trofeu', done: (c) => c.history.some((h) => h.awards.includes('Campeão brasileiro')) },
  { id: 'craque', title: 'Craque do campeonato', hint: 'Seja eleito o melhor do Brasil.', icon: 'estrela', done: (c) => c.history.some((h) => h.awards.includes('Craque do campeonato')) },
];

/** Libera o que foi alcançado e devolve os títulos novos. */
export function unlock(c: CareerState, r: MatchReport | null): string[] {
  const fresh = ACHIEVEMENTS.filter((a) => !c.achievements.includes(a.id) && a.done(c, r));
  c.achievements.push(...fresh.map((a) => a.id));
  return fresh.map((a) => a.title);
}

/** Prêmios do jogador ao fim das 38 rodadas. */
export function seasonAwards(c: CareerState): string[] {
  const s = c.season;
  const out: string[] = [];
  if (!c.contract) return out;
  const avg = s.games ? s.ratingSum / s.games : 0;
  const champion = computeTable(c.league)[0].clubId === c.contract.clubId;
  if (champion) out.push('Campeão brasileiro');
  if (s.goals > 0 && ranking(c, 'goals')[0].hero) out.push('Artilheiro do campeonato');
  if (s.assists > 0 && ranking(c, 'assists')[0].hero) out.push('Líder de assistências');
  if (s.games >= 24 && avg >= (champion ? 7.5 : 7.8)) out.push('Craque do campeonato');
  else if (s.games >= 22 && avg >= 7.3) out.push('Seleção do campeonato');
  if (c.hero.identity.age <= 21 && s.games >= 18 && avg >= 7.1 && !c.history.some((h) => h.awards.includes('Revelação do campeonato'))) out.push('Revelação do campeonato');
  return out;
}
