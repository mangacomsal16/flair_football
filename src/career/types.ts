/** Estado persistido da carreira. Tudo aqui precisa ser serializável em JSON. */
import type { Appearance, Gear } from '../data/appearance';
import type { Attributes, AttrKey, Position } from '../data/attributes';
import type { Kit } from '../data/clubs';
import type { Role } from '../match/agent';
import type { PlayTally } from '../match/play';
import type { Difficulty, Foot } from '../match/ratings';

export interface Identity {
  firstName: string;
  lastName: string;
  nickname: string;
  nationality: string;
  age: number;
  foot: Foot;
  position: Position;
}

/** Tudo que o editor de personagem define. */
export interface HeroProfile {
  identity: Identity;
  appearance: Appearance;
  gear: Gear;
  number: number;
  trainingKit: Kit;
}

export interface SquadPlayer {
  id: string;
  name: string;
  role: Role;
  number: number;
  age: number;
  ovr: number;
  /** Semente da aparência voxel. */
  look: number;
  goals: number;
  assists: number;
}

export interface ClubState {
  strength: number;
  squad: SquadPlayer[];
  coach: string;
}

export interface HeroSeason {
  games: number;
  starts: number;
  minutes: number;
  goals: number;
  assists: number;
  shots: number;
  onTarget: number;
  passes: number;
  passesOk: number;
  dribbles: number;
  tackles: number;
  yellows: number;
  reds: number;
  ratingSum: number;
  motm: number;
  wins: number;
}

export interface Fixture {
  home: string;
  away: string;
  /** Placar, quando já jogado. */
  score?: [number, number];
}

export interface LeagueState {
  season: number;
  /** Próxima rodada a ser jogada (0 a 37); 38 = campeonato encerrado. */
  round: number;
  rounds: Fixture[][];
}

export type SquadRole = 'promessa' | 'rodizio' | 'titular' | 'estrela';

export interface Contract {
  clubId: string;
  /** Salário mensal em reais. */
  wage: number;
  /** Última temporada coberta. */
  until: number;
  role: SquadRole;
  goalBonus: number;
}

export interface Offer {
  id: string;
  clubId: string;
  wage: number;
  years: number;
  role: SquadRole;
  goalBonus: number;
  /** Rodada em que a proposta expira. */
  expires: number;
  /** Quantas vezes o jogador já pediu mais. */
  haggled: number;
  kind: 'peneira' | 'transferencia' | 'renovacao';
  note: string;
}

export type ObjectiveId =
  | 'gol' | 'assistencia' | 'passes80' | 'nota7' | 'vitoria' | 'participacao' | 'finalizar2' | 'desarme2' | 'driblar2' | 'semCartao' | 'naoPerder';

export interface MatchObjective {
  id: ObjectiveId;
  text: string;
  xp: number;
}

export type SeasonGoalId = 'gols' | 'participacoes' | 'nota' | 'jogos' | 'posicao';

export interface SeasonGoal {
  id: SeasonGoalId;
  text: string;
  target: number;
  reward: number;
  paid?: boolean;
}

export type NewsTone = 'boa' | 'neutra' | 'ruim';

export interface NewsItem {
  id: number;
  season: number;
  round: number;
  title: string;
  body: string;
  tone: NewsTone;
  tag: 'Partida' | 'Mercado' | 'Rodada' | 'Bastidores' | 'Prêmio' | 'Seleção';
  clubId?: string;
  read?: boolean;
}

export interface GoalRecord {
  minute: number;
  /** 0 = time do jogador, 1 = adversário. */
  side: 0 | 1;
  scorer: string;
  scorerId: string;
  assist?: string;
  assistId?: string;
  hero: boolean;
}

export interface TeamStats {
  possession: [number, number];
  shots: [number, number];
  onTarget: [number, number];
  fouls: [number, number];
  yellows: [number, number];
  corners: [number, number];
}

export interface MatchReport {
  season: number;
  round: number;
  home: string;
  away: string;
  heroHome: boolean;
  /** Placar na ordem [time do jogador, adversário]. */
  score: [number, number];
  goals: GoalRecord[];
  stats: TeamStats;
  tally: PlayTally;
  minutes: number;
  started: boolean;
  rating: number;
  motm: boolean;
  red: boolean;
  energy: number;
  simulated: boolean;
}

/** O que mudou por causa da partida, para a tela de resultado. */
export interface MatchReward {
  xp: { label: string; value: number }[];
  xpTotal: number;
  levels: number;
  points: number;
  objectives: { text: string; done: boolean; xp: number }[];
  trust: number;
  morale: number;
  reputation: number;
  money: number;
  achievements: string[];
  /** Posição do time antes e depois da rodada. */
  position: [number, number];
}

export interface Interview {
  question: string;
  options: { text: string; effect: { trust?: number; morale?: number; reputation?: number; fans?: number }; reply: string }[];
}

/** Linha do histórico de partidas da temporada. */
export interface MatchLog {
  round: number;
  rival: string;
  home: boolean;
  score: [number, number];
  minutes: number;
  started: boolean;
  goals: number;
  assists: number;
  rating: number;
}

export interface SeasonRecord {
  season: number;
  clubId: string;
  position: number;
  stats: HeroSeason;
  awards: string[];
  champion: string;
}

/** Equipe particular paga com o salário. */
export type StaffId = 'preparador' | 'fisio' | 'assessor';

export interface TrialResult {
  /** Nota de 0 a 10 de cada um dos cinco treinos. */
  drills: number[];
  final: number;
}

export interface CareerState {
  version: 1;
  seed: number;
  hero: HeroProfile;
  difficulty: Difficulty;
  attrs: Attributes;
  level: number;
  xp: number;
  points: number;
  /** Pontos já investidos em cada atributo. */
  spent: Partial<Record<AttrKey, number>>;
  energy: number;
  morale: number;
  reputation: number;
  fans: number;
  coachTrust: number;
  money: number;
  suspended: number;
  injured: { rounds: number; label: string } | null;
  yellowRow: number;
  trial: TrialResult;
  contract: Contract | null;
  clubs: Record<string, ClubState>;
  league: LeagueState;
  season: HeroSeason;
  totals: HeroSeason;
  seasonGoals: SeasonGoal[];
  objectives: MatchObjective[];
  /** Notas das últimas partidas, da mais antiga para a mais nova. */
  form: number[];
  log: MatchLog[];
  staff: Record<StaffId, number>;
  /** Contatos que o empresário ainda pode fazer antes do próximo jogo. */
  agentCalls: number;
  offers: Offer[];
  /** Interesse de cada clube, de 0 a 100. */
  interest: Record<string, number>;
  news: NewsItem[];
  newsId: number;
  /** Sessões de treino disponíveis antes do próximo jogo. */
  sessions: number;
  lastReport: MatchReport | null;
  lastReward: MatchReward | null;
  interview: Interview | null;
  history: SeasonRecord[];
  achievements: string[];
  /** Resumo pendente de fim de temporada. */
  seasonEnd: SeasonRecord | null;
  callUps: number;
  /** O que aconteceu desde a última visita ao painel, para avisos rápidos. */
  alerts: string[];
}
