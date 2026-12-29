/** Súmula da partida: placar, gols e estatísticas, usada no intervalo e no resultado. */
import type { GoalRecord, TeamStats } from '../../career/types';
import { getClub } from '../../data/clubs';
import { Crest } from '../pixel/Crest';
import { Icon } from '../pixel/Icon';

type Pair<T> = [T, T];
/** Converte [meu time, adversário] em [mandante, visitante]. */
export const homeAway = <T,>([mine, rival]: Pair<T>, heroHome: boolean): Pair<T> => (heroHome ? [mine, rival] : [rival, mine]);

export function ScoreBoard({ home, away, score, heroHome, note }: { home: string; away: string; score: Pair<number>; heroHome: boolean; note?: string }) {
  const [h, a] = homeAway(score, heroHome);
  const [hc, ac] = [getClub(home), getClub(away)];
  return (
    <div className="board" role="group" aria-label={`${hc.name} ${h}, ${ac.name} ${a}`}>
      <span className="board__team"><Crest club={hc} size={58} />{hc.name}</span>
      <span className="board__score">
        <b>{h}</b>
        <small>{note ?? 'x'}</small>
        <b>{a}</b>
      </span>
      <span className="board__team"><Crest club={ac} size={58} />{ac.name}</span>
    </div>
  );
}

export function GoalList({ goals, heroHome }: { goals: GoalRecord[]; heroHome: boolean }) {
  if (!goals.length) return <p className="muted goals__none">Ninguém marcou.</p>;
  return (
    <ul className="goals">
      {goals.map((g, i) => {
        const home = (g.side === 0) === heroHome;
        return (
          <li key={i} className={`${home ? '' : 'goals__away'} ${g.hero ? 'goals__hero' : ''}`}>
            <Icon name="bola" size={14} />
            <b>{g.minute}'</b>
            <span>{g.scorer}{g.assist && <small> ({g.assist})</small>}</span>
          </li>
        );
      })}
    </ul>
  );
}

const ROWS: [keyof TeamStats, string, string][] = [
  ['possession', 'Posse de bola', '%'], ['shots', 'Finalizações', ''], ['onTarget', 'No gol', ''], ['corners', 'Escanteios', ''], ['fouls', 'Faltas', ''], ['yellows', 'Amarelos', ''],
];

export function TeamStatsTable({ stats, home, away, heroHome }: { stats: TeamStats; home: string; away: string; heroHome: boolean }) {
  return (
    <table className="versus">
      <caption className="sr">Estatísticas da partida</caption>
      <thead className="sr"><tr><th>{getClub(home).name}</th><th>Dado</th><th>{getClub(away).name}</th></tr></thead>
      <tbody>
        {ROWS.map(([key, label, unit]) => {
          const [h, a] = homeAway(stats[key], heroHome);
          return (
            <tr key={key}>
              <td>{h}{unit}</td>
              <th scope="row">
                {label}
                {/* O seu time ganha cor; o adversário fica neutro, porque dois clubes podem ter o mesmo tom */}
                <span className={`versus__bar ${h + a ? '' : 'versus__bar--none'}`} aria-hidden>
                  <i className={heroHome ? 'versus__mine' : ''} style={{ flexGrow: h + a ? h : 1 }} />
                  <i className={heroHome ? '' : 'versus__mine'} style={{ flexGrow: h + a ? a : 1 }} />
                </span>
              </th>
              <td>{a}{unit}</td>
            </tr>
          );
        })}
      </tbody>
    </table>
  );
}
