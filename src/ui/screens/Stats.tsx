/** Estatísticas individuais da temporada e da carreira. */
import { fmtInt, fmtOrdinal, fmtRating, plural } from '../../core/format';
import { getClub } from '../../data/clubs';
import type { HeroSeason } from '../../career/types';
import { useCareer } from '../../store/game';
import { CareerFrame } from '../career/Frame';
import { RatingChart } from '../career/RatingChart';
import { Placa } from '../kit';
import { Crest } from '../pixel/Crest';

const share = (part: number, whole: number) => (whole ? `${Math.round((part / whole) * 100)}%` : '0%');
const average = (s: HeroSeason) => (s.games ? s.ratingSum / s.games : 0);
const mean = (s: HeroSeason) => (s.games ? average(s).toFixed(2).replace('.', ',') : 'sem nota');
const per = (v: number, games: number) => (games ? (v / games).toFixed(2).replace('.', ',') : '0');

const ROWS: [string, (s: HeroSeason) => string][] = [
  ['Jogos', (s) => fmtInt(s.games)],
  ['Como titular', (s) => fmtInt(s.starts)],
  ['Minutos', (s) => fmtInt(s.minutes)],
  ['Gols', (s) => fmtInt(s.goals)],
  ['Gols por jogo', (s) => per(s.goals, s.games)],
  ['Assistências', (s) => fmtInt(s.assists)],
  ['Finalizações no gol', (s) => `${s.onTarget} de ${s.shots}`],
  ['Passes certos', (s) => `${s.passesOk} de ${s.passes}`],
  ['Dribles', (s) => fmtInt(s.dribbles)],
  ['Bolas roubadas', (s) => fmtInt(s.tackles)],
  ['Nota média', mean],
  ['Craque do jogo', (s) => fmtInt(s.motm)],
  ['Vitórias em campo', (s) => fmtInt(s.wins)],
  ['Amarelos e vermelhos', (s) => `${s.yellows} e ${s.reds}`],
];

export function Stats() {
  const c = useCareer();
  const s = c.season;
  const tiles: [string, string, string][] = [
    ['Jogos', fmtInt(s.games), `${s.starts} como titular`],
    ['Gols', fmtInt(s.goals), `${per(s.goals, s.games)} por jogo`],
    ['Assistências', fmtInt(s.assists), `${per(s.assists, s.games)} por jogo`],
    ['Nota média', s.games ? mean(s) : '-', `craque em ${plural(s.motm, 'jogo', 'jogos')}`],
    ['Passes certos', share(s.passesOk, s.passes), `${s.passesOk} de ${s.passes}`],
    ['Chutes no gol', share(s.onTarget, s.shots), `${s.onTarget} de ${s.shots}`],
  ];
  const games = [...c.log].reverse();
  return (
    <CareerFrame className="stats">
      <ul className="tiles" aria-label={`Resumo de ${c.league.season}`}>
        {tiles.map(([label, value, note]) => (
          <li key={label} className="placa tile">
            <span className="label">{label}</span>
            <b>{value}</b>
            <small>{note}</small>
          </li>
        ))}
      </ul>

      <Placa title={`Nota por partida em ${c.league.season}`} icon="grafico" className="stats__chart">
        <RatingChart log={c.log} />
      </Placa>

      <Placa title="Jogo a jogo" icon="calendario" className="stats__log">
        {games.length ? (
          <div className="scroll">
            <table className="league">
              <thead>
                <tr><th scope="col">Rodada</th><th scope="col" className="league__name">Adversário</th><th scope="col">Placar</th><th scope="col">Min</th><th scope="col">Gols</th><th scope="col">Assist.</th><th scope="col">Nota</th></tr>
              </thead>
              <tbody>
                {games.map((g) => (
                  <tr key={g.round}>
                    <td>{g.round + 1}ª</td>
                    <th scope="row" className="league__name"><span><Crest club={getClub(g.rival)} size={20} />{getClub(g.rival).name}</span></th>
                    <td>{g.score[0]} x {g.score[1]}</td>
                    <td>{g.minutes || 'fora'}</td>
                    <td>{g.goals}</td>
                    <td>{g.assists}</td>
                    <td className="league__points">{g.minutes ? fmtRating(g.rating) : ''}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        ) : <p className="empty">Seus jogos vão aparecer aqui.</p>}
      </Placa>

      <Placa title="Todos os números" icon="prancheta" className="stats__all">
        <div className="scroll">
          <table className="league">
            <thead><tr><th scope="col" className="league__name">Dado</th><th scope="col">{c.league.season}</th><th scope="col">Carreira</th></tr></thead>
            <tbody>{ROWS.map(([label, get]) => <tr key={label}><th scope="row" className="league__name">{label}</th><td>{get(s)}</td><td>{get(c.totals)}</td></tr>)}</tbody>
          </table>
          <h2 className="display sub">Temporadas anteriores</h2>
          {c.history.length ? (
            <ul className="past">
              {[...c.history].reverse().map((h) => (
                <li key={h.season}>
                  <Crest club={getClub(h.clubId)} size={34} />
                  <div>
                    <b>{h.season}: {getClub(h.clubId).name}, {fmtOrdinal(h.position)} lugar</b>
                    <small>{h.stats.games} jogos, {h.stats.goals} gols, {h.stats.assists} assistências, média {mean(h.stats)}</small>
                    {h.awards.length > 0 && <small>{h.awards.join(', ')}</small>}
                  </div>
                </li>
              ))}
            </ul>
          ) : <p className="empty">Sua história começa agora.</p>}
        </div>
      </Placa>
    </CareerFrame>
  );
}
