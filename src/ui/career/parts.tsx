/** Peças que aparecem em mais de uma tela da carreira. */
import type { ReactNode } from 'react';
import type { GoalStatus } from '../../career/objectives';
import { zoneOf, ZONES, type Result, type TableRow } from '../../career/table';
import type { MatchObjective, NewsItem, SeasonGoal } from '../../career/types';
import { fmtMoney } from '../../core/format';
import { getClub } from '../../data/clubs';
import { Blocks } from '../kit';
import { Crest } from '../pixel/Crest';
import { Icon } from '../pixel/Icon';

const RESULT: Record<Result, string> = { V: 'Vitória', E: 'Empate', D: 'Derrota' };

/** Últimos resultados em letras coloridas. */
export function FormRow({ form }: { form: Result[] }) {
  return (
    <span className="form5" role="img" aria-label={form.length ? form.map((r) => RESULT[r]).join(', ') : 'Sem jogos'}>
      {form.map((r, i) => <i key={i} className={`form5__${r}`}>{r}</i>)}
    </span>
  );
}

/** Classificação. No modo curto ficam só posição, clube, jogos, saldo e pontos. */
export function LeagueTable({ rows, mine, short }: { rows: TableRow[]; mine: string; short?: boolean }) {
  return (
    <table className={`league ${short ? 'league--short' : ''}`}>
      <thead>
        <tr>
          <th scope="col"><abbr title="Posição">#</abbr></th>
          <th scope="col" className="league__name">Clube</th>
          {!short && <th scope="col"><abbr title="Pontos">P</abbr></th>}
          <th scope="col"><abbr title="Jogos">J</abbr></th>
          {!short && (
            <>
              <th scope="col"><abbr title="Vitórias">V</abbr></th>
              <th scope="col"><abbr title="Empates">E</abbr></th>
              <th scope="col"><abbr title="Derrotas">D</abbr></th>
              <th scope="col" className="league__wide"><abbr title="Gols marcados">GP</abbr></th>
              <th scope="col" className="league__wide"><abbr title="Gols sofridos">GC</abbr></th>
            </>
          )}
          <th scope="col"><abbr title="Saldo de gols">SG</abbr></th>
          {short ? <th scope="col"><abbr title="Pontos">P</abbr></th> : <th scope="col" className="league__form">Últimos jogos</th>}
        </tr>
      </thead>
      <tbody>
        {rows.map((r) => {
          const club = getClub(r.clubId);
          const zone = zoneOf(r.pos);
          return (
            <tr key={r.clubId} className={r.clubId === mine ? 'league__mine' : ''} aria-current={r.clubId === mine || undefined}>
              <td style={{ boxShadow: `inset 6px 0 0 ${ZONES[zone].tone}` }} title={ZONES[zone].label}>{r.pos}</td>
              <th scope="row" className="league__name"><span><Crest club={club} size={22} />{club.name}</span></th>
              {!short && <td className="league__points">{r.points}</td>}
              <td>{r.played}</td>
              {!short && (
                <>
                  <td>{r.won}</td>
                  <td>{r.drawn}</td>
                  <td>{r.lost}</td>
                  <td className="league__wide">{r.gf}</td>
                  <td className="league__wide">{r.ga}</td>
                </>
              )}
              <td>{r.gd > 0 ? `+${r.gd}` : r.gd}</td>
              {short ? <td className="league__points">{r.points}</td> : <td className="league__form"><FormRow form={r.form} /></td>}
            </tr>
          );
        })}
      </tbody>
    </table>
  );
}

export function ObjectiveList({ items }: { items: MatchObjective[] }) {
  return (
    <ul className="tasks" aria-label="Objetivos do treinador">
      {items.map((o) => (
        <li key={o.id}>
          <Icon name="alvo" size={18} />
          <span className="grow">{o.text}</span>
          <small>+{o.xp} XP</small>
        </li>
      ))}
    </ul>
  );
}

export function GoalProgress({ goal, status }: { goal: SeasonGoal; status: GoalStatus }) {
  return (
    <li className="aim">
      <span className="aim__text">{goal.text}</span>
      <span className="aim__state">{status.text}</span>
      <Blocks value={status.k * 100} tone={status.done || goal.paid ? 'var(--grama)' : 'var(--canario-2)'} thin />
      <small title="Prêmio em dinheiro">{goal.paid ? 'Prêmio pago' : fmtMoney(goal.reward)}</small>
    </li>
  );
}

export function NewsList({ items }: { items: NewsItem[] }) {
  return (
    <ul className="news">
      {items.map((n) => (
        <li key={n.id} className={`news__item news__item--${n.tone}`}>
          {n.clubId ? <Crest club={getClub(n.clubId)} size={30} /> : <Icon name="jornal" size={26} />}
          <div>
            <small>{n.tag}, {n.round ? `${n.round}ª rodada` : 'pré-temporada'}</small>
            <b>{n.title}</b>
            <p>{n.body}</p>
          </div>
        </li>
      ))}
    </ul>
  );
}

/** Rótulo e valor, para fichas curtas. */
export function Facts({ items, tight }: { items: [string, ReactNode][]; tight?: boolean }) {
  return (
    <dl className={`facts ${tight ? 'facts--tight' : ''}`}>
      {items.map(([k, v]) => <div key={k}><dt>{k}</dt><dd>{v}</dd></div>)}
    </dl>
  );
}
