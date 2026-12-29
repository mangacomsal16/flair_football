/** Notícias, entrevistas e a voz da imprensa. */
import type { Rng } from '../core/rng';
import { fmtOrdinal } from '../core/format';
import { getClub, isDerby } from '../data/clubs';
import { opponentOf } from './calendar';
import { heroName } from './squads';
import { computeTable, ranking } from './table';
import type { CareerState, Interview, MatchReport, NewsItem, NewsTone } from './types';

const KEEP = 36;

export function addNews(c: CareerState, tag: NewsItem['tag'], title: string, body: string, tone: NewsTone = 'neutra', clubId?: string) {
  c.news = [{ id: ++c.newsId, season: c.league.season, round: c.league.round, title, body, tone, tag, clubId }, ...c.news].slice(0, KEEP);
}

const clubOf = (r: MatchReport) => (r.heroHome ? r.home : r.away);
const rivalOf = (r: MatchReport) => (r.heroHome ? r.away : r.home);
const count = (n: number, one: string, many: string) => (n === 1 ? `um ${one}` : `${['', 'um', 'dois', 'três', 'quatro', 'cinco'][n] ?? n} ${many}`);

/** Manchete da partida, do ponto de vista do que o jogador fez. */
export function matchNews(c: CareerState, r: MatchReport, rng: Rng) {
  const me = heroName(c.hero);
  const mine = getClub(clubOf(r)).name;
  const rival = getClub(rivalOf(r)).name;
  const [a, b] = r.score;
  const placar = `${Math.max(a, b)} a ${Math.min(a, b)}`;
  const outcome = a > b ? 'venceu' : a < b ? 'perdeu para' : 'empatou com';
  const t = r.tally;
  const derby = isDerby(r.home, r.away);
  const tail = `${mine} ${outcome} ${rival} por ${placar}${derby ? ' no clássico' : ''}.`;

  if (!r.minutes) {
    addNews(c, 'Partida', `Sem ${me}, ${mine} ${a > b ? 'vence' : a < b ? 'perde' : 'fica no empate'}`, `${tail} ${me} assistiu ao jogo da arquibancada.`, 'neutra', clubOf(r));
    return;
  }
  if (t.goals >= 3) addNews(c, 'Partida', `${me} marca ${t.goals} e leva a bola para casa`, `${tail} Atuação para guardar, com nota ${r.rating.toFixed(1).replace('.', ',')}.`, 'boa', clubOf(r));
  else if (t.goals && a > b) {
    addNews(c, 'Partida', rng.pick([`${me} decide para o ${mine}`, `Com ${count(t.goals, 'gol', 'gols')} de ${me}, ${mine} vence`, `${me} balança a rede e ${mine} comemora`]), `${tail}${t.assists ? ' Ainda deu passe para gol.' : ''}`, 'boa', clubOf(r));
  } else if (t.goals) addNews(c, 'Partida', `Gol de ${me} não basta para o ${mine}`, tail, 'neutra', clubOf(r));
  else if (t.assists) addNews(c, 'Partida', rng.pick([`${me} serve e ${mine} aproveita`, `Passe de ${me} abre a defesa do ${rival}`]), tail, a >= b ? 'boa' : 'neutra', clubOf(r));
  else if (r.red) addNews(c, 'Partida', `${me} é expulso e complica o ${mine}`, tail, 'ruim', clubOf(r));
  else if (r.rating >= 7.4) addNews(c, 'Partida', `${me} joga bem e recebe elogios`, `${tail} O treinador destacou a entrega do atleta.`, 'boa', clubOf(r));
  else if (r.rating < 5.6) addNews(c, 'Partida', rng.pick([`Tarde apagada de ${me}`, `${me} some em campo e é cobrado`]), tail, 'ruim', clubOf(r));
  else addNews(c, 'Partida', `${mine} ${a > b ? 'soma três pontos' : a < b ? 'tropeça' : 'empata'} contra o ${rival}`, `${tail} ${me} teve atuação regular.`, a > b ? 'boa' : a < b ? 'ruim' : 'neutra', clubOf(r));
}

/** Giro da rodada: líder, artilheiro, goleadas e crises. */
export function roundNews(c: CareerState, rng: Rng) {
  const { league } = c;
  if (league.round < 2) return;
  const now = computeTable(league);
  const before = computeTable(league, league.round - 1);
  const leader = now[0];
  if (leader.clubId !== before[0].clubId) {
    addNews(c, 'Rodada', `${getClub(leader.clubId).name} assume a liderança`, `São ${leader.points} pontos em ${leader.played} jogos, com saldo de ${leader.gd}.`, leader.clubId === c.contract?.clubId ? 'boa' : 'neutra', leader.clubId);
    return;
  }
  const played = league.rounds[league.round - 1].filter((f) => f.score);
  const rout = played.find((f) => Math.abs(f.score![0] - f.score![1]) >= 4);
  if (rout) {
    const [w, l] = rout.score![0] > rout.score![1] ? [rout.home, rout.away] : [rout.away, rout.home];
    addNews(c, 'Rodada', `${getClub(w).name} goleia o ${getClub(l).name}`, `O placar de ${Math.max(...rout.score!)} a ${Math.min(...rout.score!)} foi o assunto da rodada.`, 'neutra', w);
    return;
  }
  if (league.round % 5 === 0) {
    const top = ranking(c, 'goals').filter((p) => p.goals > 0)[0];
    if (top) addNews(c, 'Rodada', `${top.name} lidera a artilharia`, `São ${top.goals} gols com a camisa do ${getClub(top.clubId).name}.`, top.hero ? 'boa' : 'neutra', top.clubId);
    return;
  }
  const crisis = now.find((r) => r.form.length >= 4 && r.form.slice(-4).every((x) => x === 'D'));
  if (crisis && rng.chance(0.5)) {
    addNews(c, 'Bastidores', `Crise no ${getClub(crisis.clubId).name}`, `Quatro derrotas seguidas deixam o time em ${fmtOrdinal(crisis.pos)} e o treinador ${c.clubs[crisis.clubId].coach} sob pressão.`, 'ruim', crisis.clubId);
  }
}

/* ------------------------------ Entrevistas ------------------------------ */

type Option = Interview['options'][number];
interface Topic {
  when(r: MatchReport, c: CareerState): boolean;
  question(r: MatchReport, c: CareerState): string;
  options: Option[];
}

const rivalName = (r: MatchReport) => getClub(rivalOf(r)).name;

const TOPICS: Topic[] = [
  {
    when: (r) => r.tally.goals >= 2,
    question: (r) => `${count(r.tally.goals, 'gol', 'gols')[0].toUpperCase()}${count(r.tally.goals, 'gol', 'gols').slice(1)} hoje. Você já se considera o melhor do time?`,
    options: [
      { text: 'O mérito é de quem me deixou na cara do gol.', effect: { trust: 3, morale: 1 }, reply: 'O treinador adorou a resposta.' },
      { text: 'Trabalho para ser o melhor do Brasil.', effect: { reputation: 1.6, fans: 400 }, reply: 'A frase virou manchete e a torcida vibrou.' },
      { text: 'Hoje eu fui, amanhã preciso provar de novo.', effect: { trust: 1, reputation: 0.8 }, reply: 'Pés no chão. A imprensa gostou.' },
    ],
  },
  {
    when: (r) => isDerby(r.home, r.away) && r.score[0] > r.score[1],
    question: (r) => `Vitória no clássico contra o ${rivalName(r)}. O que dizer para o torcedor?`,
    options: [
      { text: 'A cidade tem dono hoje.', effect: { fans: 900, reputation: 1.2, trust: -1 }, reply: 'A torcida pintou a frase no muro. O rival também guardou.' },
      { text: 'Clássico se ganha com respeito e suor.', effect: { trust: 2, reputation: 0.6 }, reply: 'Resposta de quem já nasceu veterano.' },
      { text: 'Essa vitória é de quem veio de longe cantar.', effect: { fans: 600, morale: 2 }, reply: 'A arquibancada respondeu com o seu nome.' },
    ],
  },
  {
    when: (r) => isDerby(r.home, r.away) && r.score[0] < r.score[1],
    question: (r) => `Perder clássico dói mais. Faltou vontade contra o ${rivalName(r)}?`,
    options: [
      { text: 'Vontade nunca falta. Faltou acertar.', effect: { trust: 2 }, reply: 'O grupo fechou com você.' },
      { text: 'Peço desculpas ao torcedor. Vamos dar o troco.', effect: { fans: 300, morale: 1 }, reply: 'A torcida aceitou, e já marcou a data.' },
      { text: 'Pergunta para quem errou lá atrás.', effect: { trust: -5, reputation: -0.8 }, reply: 'O vestiário não gostou nada.' },
    ],
  },
  {
    when: (r) => !r.started && r.rating >= 7,
    question: () => 'Você entrou e mudou o jogo. Já está na hora de ser titular?',
    options: [
      { text: 'Quem escala é o treinador. Eu respondo em campo.', effect: { trust: 4 }, reply: 'O treinador anotou o seu nome.' },
      { text: 'Acho que mereço começar o próximo.', effect: { trust: -2, reputation: 1, morale: 2 }, reply: 'Recado dado. A comissão técnica ouviu.' },
      { text: 'Só quero ajudar, comece ou não.', effect: { trust: 2, morale: 1 }, reply: 'Os companheiros elogiaram a postura.' },
    ],
  },
  {
    when: (r) => r.rating < 5.8,
    question: () => 'Noite difícil. O que aconteceu com você em campo?',
    options: [
      { text: 'Joguei mal e assumo. Amanhã treino em dobro.', effect: { trust: 3, morale: 1 }, reply: 'Assumir pegou bem com o treinador.' },
      { text: 'Me deram pouca bola para trabalhar.', effect: { trust: -4, morale: 1 }, reply: 'Os meias não acharam graça.' },
      { text: 'Prefiro não falar hoje.', effect: { reputation: -0.6 }, reply: 'O silêncio rendeu meia página no jornal.' },
    ],
  },
  {
    when: (r) => r.score[0] > r.score[1],
    question: (r) => `Três pontos contra o ${rivalName(r)}. Até onde esse time pode ir?`,
    options: [
      { text: 'Um jogo de cada vez, sem salto alto.', effect: { trust: 2 }, reply: 'O treinador repetiria palavra por palavra.' },
      { text: 'Pode escrever: vamos brigar em cima.', effect: { reputation: 0.9, fans: 350 }, reply: 'A torcida comprou a ideia. Agora é cumprir.' },
      { text: 'Depende de a gente treinar como treinou.', effect: { morale: 2, trust: 1 }, reply: 'O preparador físico agradeceu a lembrança.' },
    ],
  },
  {
    when: (r) => r.score[0] <= r.score[1],
    question: () => 'O resultado não veio. Como levantar a cabeça?',
    options: [
      { text: 'Vestiário unido. A resposta vem no próximo jogo.', effect: { trust: 2, morale: 1 }, reply: 'O capitão assinou embaixo.' },
      { text: 'A arbitragem pesou hoje.', effect: { fans: 300, reputation: -0.5 }, reply: 'A torcida concordou. A federação, nem tanto.' },
      { text: 'Precisamos ser mais corajosos com a bola.', effect: { trust: -1, reputation: 0.8 }, reply: 'Análise franca, que dividiu opiniões.' },
    ],
  },
];

/** Depois de alguns jogos a imprensa espera na saída do vestiário. */
export function pickInterview(c: CareerState, r: MatchReport, rng: Rng): Interview | null {
  if (!r.minutes) return null;
  const strong = r.tally.goals >= 2 || isDerby(r.home, r.away) || r.rating < 5.5;
  if (!rng.chance(strong ? 0.6 : 0.24)) return null;
  const topic = TOPICS.find((t) => t.when(r, c))!;
  return { question: topic.question(r, c), options: topic.options };
}

/** Manchete de contratação. */
export function signingNews(c: CareerState, clubId: string, from: string | null) {
  const me = heroName(c.hero);
  const club = getClub(clubId);
  if (from === clubId) addNews(c, 'Mercado', `${me} renova com o ${club.name}`, 'Acordo fechado: o jogador segue no clube com contrato novo.', 'boa', clubId);
  else if (from) addNews(c, 'Mercado', `${me} troca o ${getClub(from).name} pelo ${club.name}`, `A apresentação lotou o ${club.stadium.name}.`, 'boa', clubId);
  else addNews(c, 'Mercado', `${club.name} aposta em ${me}`, `Revelado na peneira, o jovem assina o primeiro contrato profissional em ${club.city}.`, 'boa', clubId);
}

export function previewNews(c: CareerState) {
  const f = c.contract && c.league.rounds[c.league.round]?.find((x) => x.home === c.contract!.clubId || x.away === c.contract!.clubId);
  if (!f || !isDerby(f.home, f.away)) return;
  const rival = getClub(opponentOf(f, c.contract!.clubId));
  addNews(c, 'Bastidores', 'Semana de clássico', `${getClub(c.contract!.clubId).name} e ${rival.name} se enfrentam na próxima rodada. Jogo assim vale mais para a torcida e para a sua reputação.`, 'neutra', rival.id);
}
