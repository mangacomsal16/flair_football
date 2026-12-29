/** O coração da carreira: assinar, jogar rodadas, simular o resto do campeonato e virar o ano. */
import { clamp, clamp01 } from '../core/math';
import { hashSeed, Rng } from '../core/rng';
import type { Attributes, Position } from '../data/attributes';
import { CLUBS, getClub, hiringLevel, isDerby } from '../data/clubs';
import { getNation } from '../data/nations';
import { computeRating } from '../match/director';
import { emptyTally } from '../match/play';
import type { Difficulty } from '../match/ratings';
import { createRounds, nextFixture, opponentOf, ROUNDS } from './calendar';
import { isStarter, makeOffer, ROLES, trialOffers, updateInterest, windowOffers } from './contracts';
import { addXp, applyTrial, recovery, SESSIONS_PER_ROUND } from './growth';
import { seasonAwards, unlock } from './honours';
import { goalStatus, OBJECTIVES, pickObjectives, seasonGoals } from './objectives';
import { createClubs, heroName, pickEleven } from './squads';
import { addNews, matchNews, pickInterview, previewNews, roundNews, signingNews } from './stories';
import { computeTable, heroOverall, positionOf } from './table';
import type { CareerState, ClubState, Fixture, GoalRecord, HeroProfile, HeroSeason, MatchReport, MatchReward, SquadPlayer, SquadRole } from './types';

export const FIRST_SEASON = 2026;

const emptySeason = (): HeroSeason => ({
  games: 0, starts: 0, minutes: 0, goals: 0, assists: 0, shots: 0, onTarget: 0, passes: 0, passesOk: 0, dribbles: 0, tackles: 0,
  yellows: 0, reds: 0, ratingSum: 0, motm: 0, wins: 0,
});

/** Sorteio próprio para cada assunto e rodada: recarregar a página não muda o destino. */
const rngFor = (c: CareerState, tag: string) => new Rng(hashSeed(`${c.seed}/${c.league.season}/${c.league.round}/${tag}`));

/* ------------------------------ Começo ------------------------------ */

/** O jogo-treino vale um terço da nota; os quatro exercícios dividem o resto. */
export function trialGrade(drills: number[]): number {
  const four = drills.slice(0, 4).reduce((a, b) => a + b, 0) / 4;
  return Math.round((four * 0.66 + (drills[4] ?? 0) * 0.34) * 10) / 10;
}

export function createCareer(o: { seed: number; hero: HeroProfile; attrs: Attributes; difficulty: Difficulty; drills: number[] }): CareerState {
  const rng = new Rng(o.seed);
  const final = trialGrade(o.drills);
  const attrs = applyTrial(o.attrs, o.drills);
  const c: CareerState = {
    version: 1, seed: o.seed, hero: o.hero, difficulty: o.difficulty, attrs,
    level: 1, xp: 0, points: 0, spent: {},
    energy: 100, morale: Math.round(55 + final * 2), reputation: Math.round((8 + final * 1.4) * 10) / 10, fans: Math.round(120 + final * 90),
    coachTrust: 45, money: 2500, suspended: 0, injured: null, yellowRow: 0,
    trial: { drills: o.drills, final }, contract: null,
    clubs: createClubs(rng), league: { season: FIRST_SEASON, round: 0, rounds: createRounds(rng) },
    season: emptySeason(), totals: emptySeason(), seasonGoals: [], objectives: [], form: [], log: [],
    staff: { preparador: 0, fisio: 0, assessor: 0 }, agentCalls: 2, offers: [], interest: {}, news: [], newsId: 0,
    sessions: SESSIONS_PER_ROUND, lastReport: null, lastReward: null, interview: null, history: [], achievements: [], seasonEnd: null,
    callUps: 0, alerts: [],
  };
  c.offers = trialOffers(rng, final, o.drills, heroOverall(c));
  updateInterest(c, rng);
  return c;
}

/** Assina uma proposta. Serve para o primeiro contrato, renovação e transferência. */
export function signOffer(c: CareerState, offerId: string): boolean {
  const offer = c.offers.find((o) => o.id === offerId);
  if (!offer) return false;
  const from = c.contract?.clubId ?? null;
  const same = from === offer.clubId;
  const ended = c.league.round >= ROUNDS;
  c.contract = {
    clubId: offer.clubId, wage: offer.wage, role: offer.role, goalBonus: offer.goalBonus,
    until: c.league.season + offer.years - (ended ? 0 : 1),
  };
  if (!same) c.coachTrust = ROLES[offer.role].start;
  c.morale = clamp(c.morale + (same ? 4 : 7), 0, 100);
  c.offers = [];
  c.interest[offer.clubId] = 0;
  signingNews(c, offer.clubId, from);
  c.alerts.push(...unlock(c, null).map((t) => `Conquista: ${t}`));
  if (ended) startSeason(c);
  else if (!same) {
    c.seasonGoals = seasonGoals(c, rngFor(c, 'metas'), ROUNDS - c.league.round);
    prepareRound(c);
  }
  return true;
}

export function rejectOffer(c: CareerState, offerId: string) {
  c.offers = c.offers.filter((o) => o.id !== offerId);
}

function prepareRound(c: CareerState) {
  const f = nextFixture(c);
  if (!f) return;
  c.objectives = pickObjectives(c, rngFor(c, 'objetivos'), c.clubs[opponentOf(f, c.contract!.clubId)].strength);
  previewNews(c);
}

/* ------------------------------ Simulação das outras partidas ------------------------------ */

const SCORE_WEIGHT = { GOL: 0, DEF: 0.8, MEI: 2.6, ATA: 6.5 };
const ASSIST_WEIGHT = { GOL: 0.1, DEF: 2, MEI: 5, ATA: 3.5 };

const attack = (gap: number, home: boolean) => (home ? 1.42 : 1.02) * Math.exp((gap / 10) * 0.21);

function creditGoals(state: ClubState, goals: number, rng: Rng, eleven = pickEleven(state)): { scorer: SquadPlayer; assist: SquadPlayer | null }[] {
  const starts = new Set(eleven);
  const draw = (table: typeof SCORE_WEIGHT, not?: SquadPlayer) =>
    rng.weighted(state.squad.filter((p) => p !== not), (p) => table[p.role] * Math.exp((p.ovr - state.strength) / 12) * (starts.has(p) ? 1 : 0.28));
  return Array.from({ length: goals }, () => {
    const scorer = draw(SCORE_WEIGHT);
    scorer.goals++;
    const assist = rng.chance(0.72) ? draw(ASSIST_WEIGHT, scorer) : null;
    if (assist) assist.assists++;
    return { scorer, assist };
  });
}

function simulateFixture(c: CareerState, f: Fixture, rng: Rng) {
  const [h, a] = [c.clubs[f.home], c.clubs[f.away]];
  f.score = [rng.poisson(attack(h.strength - a.strength, true)), rng.poisson(attack(a.strength - h.strength, false))];
  creditGoals(h, f.score[0], rng);
  creditGoals(a, f.score[1], rng);
}

/* ------------------------------ Partida do jogador sem jogar ------------------------------ */

const INVOLVE: Record<Position, [goal: number, assist: number]> = { CA: [0.34, 0.12], PON: [0.24, 0.22], MEI: [0.16, 0.26], VOL: [0.07, 0.12] };

export const unavailable = (c: CareerState) => c.suspended > 0 || !!c.injured;

/** Resolve a partida pela estatística, sem entrar em campo. */
export function simulateMatch(c: CareerState): MatchReport {
  const f = nextFixture(c)!;
  const clubId = c.contract!.clubId;
  const rng = rngFor(c, 'simulada');
  const home = f.home === clubId;
  const rivalId = opponentOf(f, clubId);
  const gap = c.clubs[clubId].strength - c.clubs[rivalId].strength;
  const out = unavailable(c);
  const started = !out && isStarter(c);
  const minutes = out ? 0 : started ? rng.int(74, 90) : rng.int(28, 38);
  const quality = clamp01((heroOverall(c) - c.clubs[rivalId].strength + 28) / 42) * (0.6 + (0.4 * c.energy) / 100);
  const share = minutes / 90;
  const gf = rng.poisson(attack(gap, home) * (1 + quality * share * 0.12));
  const ga = rng.poisson(attack(-gap, !home));
  const tally = emptyTally();
  const goals: GoalRecord[] = [];
  const [pg, pa] = INVOLVE[c.hero.identity.position];
  const minute = () => rng.int(started || out ? 2 : 91 - minutes, 90);
  const me = { name: heroName(c.hero), id: 'hero' };
  for (let i = 0; i < gf; i++) {
    const r = rng.next();
    const k = (0.45 + quality) * share;
    const at = rng.chance(share) ? minute() : rng.int(1, 90);
    const [m] = pickPair(c.clubs[clubId], rng);
    if (r < pg * k) {
      tally.goals++;
      goals.push({ minute: at, side: 0, scorer: me.name, scorerId: me.id, assist: m.name, assistId: m.id, hero: true });
    } else if (r < (pg + pa) * k) {
      tally.assists++;
      goals.push({ minute: at, side: 0, scorer: m.name, scorerId: m.id, assist: me.name, assistId: me.id, hero: true });
    } else {
      const [s, a] = pickPair(c.clubs[clubId], rng);
      goals.push({ minute: at, side: 0, scorer: s.name, scorerId: s.id, assist: a?.name, assistId: a?.id, hero: false });
    }
  }
  for (let i = 0; i < ga; i++) {
    const [s, a] = pickPair(c.clubs[rivalId], rng);
    goals.push({ minute: rng.int(1, 90), side: 1, scorer: s.name, scorerId: s.id, assist: a?.name, assistId: a?.id, hero: false });
  }
  goals.sort((a, b) => a.minute - b.minute);
  if (minutes) {
    const passes = Math.round(rng.range(4, 9) * share) + 1;
    tally.passes = passes;
    tally.passesOk = Math.round(passes * clamp(0.6 + quality * 0.3 + rng.gauss() * 0.08, 0.3, 1));
    tally.lost = passes - tally.passesOk + rng.int(0, 1);
    tally.keyPasses = tally.assists + rng.int(0, 1);
    tally.onTarget = tally.goals + rng.poisson(0.8 * share * (0.5 + quality));
    tally.shots = tally.onTarget + rng.poisson(0.9 * share);
    tally.dribbles = rng.poisson((c.attrs.drible / 70) * share);
    tally.tackles = rng.poisson((c.attrs.marcacao / (c.hero.identity.position === 'VOL' ? 32 : 90)) * share);
    tally.yellows = rng.chance(0.1 * share) ? 1 : 0;
  }
  const poss = Math.round(clamp(50 + gap * 0.5 + (home ? 2 : -2) + rng.gauss() * 4, 28, 72));
  const shots = (g: number, d: number) => g + Math.round(clamp(8 + d * 0.22 + rng.gauss() * 2.5, 3, 20));
  const [s0, s1] = [shots(gf, gap), shots(ga, -gap)];
  const rating = minutes ? clamp(Math.round((computeRating(tally, gf - ga) + (quality - 0.5) * 0.8 + rng.gauss() * 0.25) * 10) / 10, 3, 10) : 0;
  return {
    season: c.league.season, round: c.league.round, home: f.home, away: f.away, heroHome: home, score: [gf, ga], goals,
    stats: {
      possession: [poss, 100 - poss], shots: [s0, s1], onTarget: [Math.min(s0, gf + rng.int(1, 4)), Math.min(s1, ga + rng.int(1, 4))],
      fouls: [rng.int(7, 16), rng.int(7, 16)], yellows: [rng.int(0, 3) + tally.yellows, rng.int(0, 4)], corners: [rng.int(2, 9), rng.int(2, 9)],
    },
    tally, minutes, started, rating, motm: rating >= 8 && gf >= ga, red: false,
    energy: out ? Math.min(100, c.energy + 12) : Math.round(clamp(c.energy - minutes * (0.68 - c.attrs.resistencia * 0.0034), 6, 100)),
    simulated: true,
  };
}

function pickPair(state: ClubState, rng: Rng): [SquadPlayer, SquadPlayer | null] {
  const eleven = pickEleven(state);
  const s = rng.weighted(eleven, (p) => SCORE_WEIGHT[p.role] * Math.exp((p.ovr - state.strength) / 7));
  const a = rng.chance(0.72) ? rng.weighted(eleven.filter((p) => p !== s), (p) => ASSIST_WEIGHT[p.role]) : null;
  return [s, a];
}

/* ------------------------------ Fechamento da rodada ------------------------------ */

const INJURIES = ['Pancada no tornozelo', 'Fisgada na coxa', 'Torção leve no joelho', 'Contratura na panturrilha'];

/** Registra a partida, roda o resto da rodada e prepara a semana seguinte. */
export function finishRound(c: CareerState, report: MatchReport): MatchReward {
  const { league } = c;
  const clubId = c.contract!.clubId;
  const rng = rngFor(c, 'rodada');
  const before = positionOf(league, clubId);
  for (const f of league.rounds[league.round]) {
    if (f.home === report.home) f.score = report.heroHome ? [...report.score] : [report.score[1], report.score[0]];
    else simulateFixture(c, f, rng);
  }
  for (const g of report.goals) {
    const squad = c.clubs[g.side === 0 ? clubId : report.heroHome ? report.away : report.home].squad;
    const scorer = squad.find((p) => p.id === g.scorerId);
    const assist = squad.find((p) => p.id === g.assistId);
    if (scorer) scorer.goals++;
    if (assist) assist.assists++;
  }

  const played = report.minutes > 0;
  c.log.push({
    round: report.round, rival: report.heroHome ? report.away : report.home, home: report.heroHome, score: [...report.score],
    minutes: report.minutes, started: report.started, goals: report.tally.goals, assists: report.tally.assists, rating: report.rating,
  });
  const lead = report.score[0] - report.score[1];
  const reward: MatchReward = {
    xp: [], xpTotal: 0, levels: 0, points: 0, objectives: [], trust: 0, morale: 0, reputation: 0, money: 0, achievements: [], position: [before, before],
  };
  if (played) {
    recordStats(c, report, lead);
    rewardXp(c, report, reward, lead);
    rewardStanding(c, report, reward, lead);
  } else {
    reward.morale = lead > 0 ? 1 : -1;
    c.morale = clamp(c.morale + reward.morale, 0, 100);
  }
  const wage = Math.round((c.contract!.wage * 12) / ROUNDS);
  reward.money = wage + (played ? report.tally.goals * c.contract!.goalBonus : 0);
  c.money += reward.money;

  if (played) discipline(c, report, rng);
  else {
    if (c.suspended > 0) c.suspended--;
    if (c.injured && --c.injured.rounds <= 0) c.injured = null;
  }

  c.energy = Math.round(clamp(report.energy + recovery(c), 10, 100));
  league.round++;
  reward.position[1] = positionOf(league, clubId);
  matchNews(c, report, rng);
  roundNews(c, rng);
  c.interview = pickInterview(c, report, rng);
  payGoals(c, false);
  promote(c);
  callUp(c, rng);

  c.sessions = SESSIONS_PER_ROUND;
  c.agentCalls = 2;
  updateInterest(c, rng);
  for (const o of windowOffers(c, rng)) {
    const club = getClub(o.clubId);
    c.alerts.push(`Proposta do ${club.name}`);
    addNews(c, 'Mercado', `${club.name} quer ${heroName(c.hero)}`, 'O empresário recebeu a proposta. Ela está na aba Mercado.', 'boa', club.id);
  }
  reward.achievements = unlock(c, report);
  c.lastReport = report;
  c.lastReward = reward;
  if (league.round >= ROUNDS) closeSeason(c, rng);
  else prepareRound(c);
  return reward;
}

function recordStats(c: CareerState, r: MatchReport, lead: number) {
  const t = r.tally;
  for (const s of [c.season, c.totals]) {
    s.games++;
    s.starts += r.started ? 1 : 0;
    s.minutes += r.minutes;
    s.goals += t.goals;
    s.assists += t.assists;
    s.shots += t.shots;
    s.onTarget += t.onTarget;
    s.passes += t.passes;
    s.passesOk += t.passesOk;
    s.dribbles += t.dribbles;
    s.tackles += t.tackles + t.interceptions;
    s.yellows += t.yellows;
    s.reds += r.red ? 1 : 0;
    s.ratingSum = Math.round((s.ratingSum + r.rating) * 10) / 10;
    s.motm += r.motm ? 1 : 0;
    s.wins += lead > 0 ? 1 : 0;
  }
  c.form = [...c.form, r.rating].slice(-6);
}

function rewardXp(c: CareerState, r: MatchReport, reward: MatchReward, lead: number) {
  const t = r.tally;
  const k = r.simulated ? 0.6 : 1;
  const add = (label: string, value: number) => {
    const v = Math.round(value * k);
    if (v > 0) reward.xp.push({ label, value: v });
  };
  add(r.started ? 'Titular' : 'Saiu do banco', r.started ? 28 : 18);
  add('Desempenho', Math.max(0, r.rating - 5) * 13);
  add(t.goals === 1 ? 'Gol' : `${t.goals} gols`, t.goals * 26);
  add(t.assists === 1 ? 'Assistência' : `${t.assists} assistências`, t.assists * 20);
  add('Craque do jogo', r.motm ? 24 : 0);
  add(lead > 0 ? 'Vitória' : 'Empate', lead > 0 ? 14 : lead === 0 ? 6 : 0);
  reward.objectives = c.objectives.map((o) => {
    const done = OBJECTIVES[o.id].done(r);
    return { text: o.text, done, xp: done ? Math.round(o.xp * k) : 0 };
  });
  add('Objetivos do treinador', c.objectives.reduce((s, o) => s + (OBJECTIVES[o.id].done(r) ? o.xp : 0), 0));
  reward.xpTotal = reward.xp.reduce((s, x) => s + x.value, 0);
  const points = c.points;
  reward.levels = addXp(c, reward.xpTotal);
  reward.points = c.points - points;
}

function rewardStanding(c: CareerState, r: MatchReport, reward: MatchReward, lead: number) {
  const t = r.tally;
  const derby = isDerby(r.home, r.away) ? 1.4 : 1;
  const club = getClub(c.contract!.clubId);
  const ok = reward.objectives.filter((o) => o.done).length;
  const missed = reward.objectives.length - ok;
  // Quem entra no segundo tempo é cobrado por menos, e estar no nível do elenco também conta
  const bar = r.started ? 6.4 : 6.1;
  const level = clamp((heroOverall(c) - c.clubs[club.id].strength + 16) * 0.06, -0.8, 1.2);
  const trust = clamp((r.rating - bar) * 4 * (r.started ? 1 : 1.25) + ok * 1.3 - missed * 0.4 + level + (lead > 0 ? 0.8 : lead < 0 ? -0.6 : 0) - (r.red ? 5 : 0), -8, 10);
  reward.trust = Math.round(trust * 10) / 10;
  c.coachTrust = clamp(c.coachTrust + trust, 0, 100);

  const mood = (lead > 0 ? 4 : lead < 0 ? -4 : 0) + (r.rating >= 7.5 ? 3 : r.rating < 5.6 ? -3 : 0) + Math.min(4, t.goals * 2) - (r.started ? 0 : 1) + (60 - c.morale) * 0.05;
  reward.morale = Math.round(mood);
  c.morale = clamp(c.morale + mood, 0, 100);

  const gain = (r.rating - 6.4) * 0.55 + t.goals * 0.35 + t.assists * 0.25 + (r.motm ? 0.4 : 0);
  const rep = gain * (gain > 0 ? (1 - c.reputation / 118) * (0.7 + club.reputation / 250) * derby * (1 + 0.15 * c.staff.assessor) : 0.7);
  reward.reputation = Math.round(rep * 10) / 10;
  c.reputation = Math.round(clamp(c.reputation + rep, 1, 100) * 100) / 100;
  const buzz = Math.max(0, r.rating - 5.5) * (2 * t.goals + t.assists + 1) * 55 * Math.exp(c.reputation / 22) * (club.reputation / 70) * derby;
  c.fans = Math.round(c.fans + buzz);
}

/** Cartões acumulados, expulsão e lesões leves. */
function discipline(c: CareerState, r: MatchReport, rng: Rng) {
  c.yellowRow += r.tally.yellows;
  if (r.red) {
    c.suspended = 1;
    c.yellowRow = 0;
    c.alerts.push('Expulso: suspenso no próximo jogo');
  } else if (c.yellowRow >= 3) {
    c.suspended = 1;
    c.yellowRow = 0;
    c.alerts.push('Terceiro amarelo: suspenso no próximo jogo');
  }
  const risk = 0.006 + clamp01(1 - r.energy / 45) * 0.045;
  if (!c.suspended && c.league.round < ROUNDS - 2 && rng.chance(risk)) {
    c.injured = { rounds: rng.weighted([1, 2, 3], (n) => 4 - n), label: rng.pick(INJURIES) };
    c.alerts.push(`Lesão: ${c.injured.label.toLowerCase()}`);
    addNews(c, 'Bastidores', `${heroName(c.hero)} preocupa`, `${c.injured.label}. Previsão de ${c.injured.rounds === 1 ? 'uma rodada' : `${c.injured.rounds} rodadas`} fora.`, 'ruim', c.contract!.clubId);
  }
}

/** Metas de gols e participações pagam na hora; média e posição, só no fim. */
function payGoals(c: CareerState, end: boolean) {
  for (const g of c.seasonGoals) {
    const late = g.id === 'nota' || g.id === 'posicao';
    if (g.paid || (late && !end) || !goalStatus(c, g).done) continue;
    g.paid = true;
    c.money += g.reward;
    c.reputation = clamp(c.reputation + 1.5, 0, 100);
    c.alerts.push(`Meta cumprida: ${g.text.toLowerCase()}`);
  }
}

const NEXT_ROLE: Partial<Record<SquadRole, SquadRole>> = { promessa: 'rodizio', rodizio: 'titular' };

/** Confiança alta muda o status no elenco sem precisar de contrato novo. */
function promote(c: CareerState) {
  const contract = c.contract!;
  const next = NEXT_ROLE[contract.role];
  if (!next || c.coachTrust < (next === 'titular' ? 82 : 66) || c.form.length < 4) return;
  contract.role = next;
  const label = ROLES[next].label.toLowerCase();
  c.alerts.push(`Novo status no elenco: ${label}`);
  addNews(c, 'Bastidores', next === 'titular' ? `${heroName(c.hero)} vira titular` : `${heroName(c.hero)} ganha espaço`, `${c.clubs[contract.clubId].coach} confirma: o jogador passa a ser tratado como ${label} no ${getClub(contract.clubId).name}.`, 'boa', contract.clubId);
}

const FIFA_DATES = [6, 14, 22, 28, 33];

function callUp(c: CareerState, rng: Rng) {
  if (!FIFA_DATES.includes(c.league.round) || c.form.length < 4) return;
  const avg = c.form.reduce((a, b) => a + b, 0) / c.form.length;
  const nation = getNation(c.hero.identity.nationality);
  const bar = nation.id === 'BR' ? 72 : 68;
  if (heroOverall(c) < bar || c.reputation < 44 || avg < 7.1 || !rng.chance(0.85)) return;
  c.callUps++;
  c.reputation = clamp(c.reputation + 3, 0, 100);
  c.fans = Math.round(c.fans * 1.15 + 5000);
  c.morale = clamp(c.morale + 8, 0, 100);
  c.alerts.push('Você foi convocado para a seleção!');
  addNews(c, 'Seleção', `${heroName(c.hero)} é convocado`, `O nome dele está na lista da seleção (${nation.name}) para os amistosos da data FIFA.`, 'boa', c.contract?.clubId);
}

/** Resposta na entrevista: mexe com o vestiário, a imprensa e a torcida. Devolve a repercussão. */
export function answerInterview(c: CareerState, index: number): string {
  const option = c.interview?.options[index];
  if (!option) return '';
  const { trust = 0, morale = 0, reputation = 0, fans = 0 } = option.effect;
  c.coachTrust = clamp(c.coachTrust + trust, 0, 100);
  c.morale = clamp(c.morale + morale, 0, 100);
  c.reputation = clamp(c.reputation + reputation, 1, 100);
  c.fans = Math.max(0, c.fans + fans);
  c.interview = null;
  return option.reply;
}

/* ------------------------------ Virada de temporada ------------------------------ */

function closeSeason(c: CareerState, rng: Rng) {
  const contract = c.contract!;
  payGoals(c, true);
  const table = computeTable(c.league);
  const awards = seasonAwards(c);
  c.seasonEnd = {
    season: c.league.season, clubId: contract.clubId, position: table.find((r) => r.clubId === contract.clubId)!.pos,
    stats: { ...c.season }, awards, champion: table[0].clubId,
  };
  c.history.push(c.seasonEnd);
  c.reputation = clamp(c.reputation + awards.length * 3, 0, 100);
  for (const a of awards) addNews(c, 'Prêmio', a, `${heroName(c.hero)} fecha ${c.league.season} com o prêmio.`, 'boa', contract.clubId);
  c.alerts.push(...unlock(c, null).map((t) => `Conquista: ${t}`));

  // Fim de contrato: renovação e, na falta de interessados, clubes de portas abertas
  const over = contract.until <= c.league.season;
  if (over && c.coachTrust >= 28) c.offers.push(makeOffer(c, rng, contract.clubId, 'renovacao'));
  if (over) {
    const pool = rng.shuffle(CLUBS.filter((x) => x.id !== contract.clubId && hiringLevel(x.reputation) <= 2 && !c.offers.some((o) => o.clubId === x.id)));
    while (c.offers.length < 2 && pool.length) c.offers.push(makeOffer(c, rng, pool.pop()!.id, 'transferencia'));
  }
}

/** Contrato vencido: é preciso assinar com alguém antes de seguir. */
export const contractOver = (c: CareerState) => !c.contract || c.contract.until <= c.league.season;

/** Começa o ano seguinte: elencos envelhecem, forças mudam e o calendário é sorteado de novo. */
export function startSeason(c: CareerState) {
  const rng = rngFor(c, 'virada');
  const table = computeTable(c.league);
  for (const club of CLUBS) {
    const state = c.clubs[club.id];
    const expected = Object.values(c.clubs).filter((s) => s.strength > state.strength).length + 1;
    const pos = table.find((r) => r.clubId === club.id)!.pos;
    const shift = clamp((expected - pos) * 0.12 + (club.strength - state.strength) * 0.18 + rng.gauss() * 1.4, -4, 4);
    state.strength = Math.round(clamp(state.strength + shift, 62, 93) * 10) / 10;
    state.squad.forEach((p) => agePlayer(p, state.strength, shift, rng));
    if (pos >= 17 && rng.chance(0.6)) state.coach = c.clubs[rng.pick(CLUBS).id].coach;
  }
  const { hero } = c;
  hero.identity.age++;
  if (hero.identity.age >= 32) for (const k of ['velocidade', 'aceleracao', 'resistencia'] as const) c.attrs[k] = Math.max(30, c.attrs[k] - rng.range(0.6, 1.8));
  c.league = { season: c.league.season + 1, round: 0, rounds: createRounds(rng) };
  Object.assign(c, {
    season: emptySeason(), form: [], log: [], energy: 100, sessions: SESSIONS_PER_ROUND, agentCalls: 2, suspended: 0, injured: null, yellowRow: 0,
    seasonEnd: null, offers: [], interview: null, lastReport: null, lastReward: null,
  });
  c.coachTrust = clamp(c.coachTrust * 0.7 + 18, 0, 100);
  c.morale = clamp(c.morale * 0.6 + 28, 0, 100);
  c.seasonGoals = seasonGoals(c, rng, ROUNDS);
  // Os 20 clubes são fixos: o rebaixamento sempre cai no tapetão
  const saved = table.slice(-4).map((r) => getClub(r.clubId).name);
  addNews(c, 'Bastidores', 'Virada de mesa mantém os 20 clubes', `A federação cancelou a queda de ${saved.slice(0, 3).join(', ')} e ${saved[3]}.`, 'neutra');
  addNews(c, 'Rodada', `Começa o Brasileirão ${c.league.season}`, `Vinte clubes, 38 rodadas e ${heroName(hero)} com ${hero.identity.age} anos.`, 'neutra', c.contract!.clubId);
  prepareRound(c);
}

function agePlayer(p: SquadPlayer, strength: number, shift: number, rng: Rng) {
  p.goals = p.assists = 0;
  p.age++;
  if (p.age >= 36 || (p.age >= 33 && rng.chance(0.25))) {
    // Aposentado dá lugar a um garoto da base com o mesmo número
    p.age = rng.int(18, 21);
    p.look = rng.int(1, 1e9);
    p.name = `${p.name.split(' ')[0]} ${rng.pick(['Júnior', 'Neto', 'Filho', 'Sobrinho'])}`;
    p.ovr = Math.round(clamp(strength - rng.range(3, 9), 50, 95));
    return;
  }
  const growth = p.age <= 23 ? rng.range(0, 2.4) : p.age <= 30 ? rng.range(-1, 1) : rng.range(-2.6, 0);
  p.ovr = Math.round(clamp(p.ovr + growth + shift * 0.6 + (strength - p.ovr) * 0.08, 50, 95));
}
