/** Classificação do Brasileirão, artilharia e garçons. */
import { useMemo, useState } from 'react';
import { computeTable, ranking, ZONES, type Zone } from '../../career/table';
import type { CareerState } from '../../career/types';
import { getClub } from '../../data/clubs';
import { sound } from '../../audio/sound';
import { useCareer } from '../../store/game';
import { CareerFrame } from '../career/Frame';
import { LeagueTable } from '../career/parts';
import { Crest } from '../pixel/Crest';

function Scorers({ c, by }: { c: CareerState; by: 'goals' | 'assists' }) {
  const rows = useMemo(() => ranking(c, by), [c, by]);
  const top = rows.filter((r) => r[by] > 0).slice(0, 20);
  const me = rows.findIndex((r) => r.hero);
  const other = by === 'goals' ? 'assists' : 'goals';
  if (!top.length) return <p className="empty">Ninguém pontuou ainda. A lista aparece depois da primeira rodada.</p>;
  // O jogador aparece sempre, mesmo fora dos vinte primeiros
  const list = me >= 0 && !top.includes(rows[me]) ? [...top, rows[me]] : top;
  const max = Math.max(1, top[0][by]);
  return (
    <table className="league scorers">
      <thead>
        <tr>
          <th scope="col">#</th>
          <th scope="col" className="league__name">Atleta</th>
          <th scope="col" className="league__name league__form">Clube</th>
          <th scope="col">{by === 'goals' ? 'Gols' : 'Assistências'}</th>
          <th scope="col" className="league__wide">{by === 'goals' ? 'Assistências' : 'Gols'}</th>
        </tr>
      </thead>
      <tbody>
        {list.map((r) => (
          <tr key={r.id} className={r.hero ? 'league__mine' : ''}>
            <td>{rows.indexOf(r) + 1}</td>
            <th scope="row" className="league__name"><span><Crest club={getClub(r.clubId)} size={22} />{r.name}</span></th>
            <td className="league__name league__form">{getClub(r.clubId).name}</td>
            <td className="scorers__count"><i style={{ width: `${(r[by] / max) * 100}%` }} aria-hidden /><b>{r[by]}</b></td>
            <td className="league__wide">{r[other]}</td>
          </tr>
        ))}
      </tbody>
    </table>
  );
}

const TABS = [{ id: 'tabela', label: 'Classificação' }, { id: 'goals', label: 'Artilharia' }, { id: 'assists', label: 'Garçons' }] as const;
type Tab = (typeof TABS)[number]['id'];

export function Standings() {
  const c = useCareer();
  const [tab, setTab] = useState<Tab>('tabela');
  const rows = useMemo(() => computeTable(c.league), [c.league]);
  return (
    <CareerFrame className="sheet">
      <section className="placa sheet__panel">
        <header className="placa__head">
          <h1>Brasileirão {c.league.season}</h1>
          <div className="segment" role="tablist" aria-label="Rankings">
            {TABS.map((t) => (
              <button
                key={t.id}
                type="button"
                role="tab"
                className="chip"
                aria-selected={t.id === tab}
                onClick={() => {
                  sound.ui('toque');
                  setTab(t.id);
                }}
              >
                {t.label}
              </button>
            ))}
          </div>
        </header>
        <div className="scroll">
          {tab === 'tabela' ? <LeagueTable rows={rows} mine={c.contract!.clubId} /> : <Scorers c={c} by={tab} />}
        </div>
        {tab === 'tabela' && (
          <ul className="zones" aria-label="Legenda">
            {(Object.keys(ZONES) as Zone[]).filter((z) => z !== 'meio').map((z) => <li key={z}><i style={{ background: ZONES[z].tone }} />{ZONES[z].label}</li>)}
          </ul>
        )}
      </section>
    </CareerFrame>
  );
}
