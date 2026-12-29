/** Calendário: os 38 jogos do clube e todos os confrontos da rodada escolhida. */
import { useEffect, useRef, useState } from 'react';
import { fixtureOf, opponentOf, roundDate, ROUNDS } from '../../career/calendar';
import { kickoffOf } from '../../career/matchday';
import { fmtDay, fmtFullDate, fmtMonth, fmtRating } from '../../core/format';
import { getClub, isDerby } from '../../data/clubs';
import { sound } from '../../audio/sound';
import { useCareer } from '../../store/game';
import { CareerFrame } from '../career/Frame';
import { Button } from '../kit';
import { Crest } from '../pixel/Crest';
import { Icon } from '../pixel/Icon';

export function Calendar() {
  const c = useCareer();
  const { league } = c;
  const mine = c.contract!.clubId;
  const [pick, setPick] = useState(Math.min(league.round, ROUNDS - 1));
  const list = useRef<HTMLOListElement>(null);

  // Abre já na rodada atual
  useEffect(() => {
    const row = list.current?.querySelector('[aria-pressed="true"]');
    const box = row?.closest('.scroll');
    // Rola só a lista: em telas pequenas quem rola é a página, e ela deve abrir no topo
    if (row && box) box.scrollTop += row.getBoundingClientRect().top - box.getBoundingClientRect().top - (box.clientHeight - row.clientHeight) / 2;
  }, []);

  const date = roundDate(league.season, pick);
  let month = '';
  return (
    <CareerFrame className="split">
      <section className="placa split__list">
        <header className="placa__head">
          <Icon name="calendario" size={22} />
          <h1>Calendário {league.season}</h1>
        </header>
        <ol className="games scroll" ref={list}>
          {league.rounds.map((_, round) => {
            const f = fixtureOf(league, round, mine)!;
            const home = f.home === mine;
            const rival = getClub(opponentOf(f, mine));
            const day = roundDate(league.season, round);
            const name = fmtMonth(day);
            const first = name !== month;
            month = name;
            const score = f.score && (home ? f.score : [f.score[1], f.score[0]]);
            const result = score && (score[0] > score[1] ? 'V' : score[0] < score[1] ? 'D' : 'E');
            const note = c.log.find((l) => l.round === round);
            return (
              <li key={round}>
                {first && <h2>{name}</h2>}
                <button
                  type="button"
                  className={`game ${round === league.round ? 'game--next' : ''}`}
                  aria-pressed={round === pick}
                  onClick={() => {
                    sound.ui('toque');
                    setPick(round);
                  }}
                >
                  <span className="game__round">{round + 1}</span>
                  <span className="game__date">{fmtDay(day)}</span>
                  <Crest club={rival} size={28} />
                  <span className="grow game__rival">
                    <b>{rival.name}</b>
                    <small>{home ? 'Em casa' : 'Fora'}{isDerby(mine, rival.id) ? ', clássico' : ''}</small>
                  </span>
                  {note && note.minutes > 0 && <small className="game__note" title="Sua nota">{fmtRating(note.rating)}</small>}
                  {score ? (
                    <span className={`game__score game__score--${result}`}>{score[0]} x {score[1]}</span>
                  ) : <span className="game__hour">{round === league.round ? 'Próximo' : kickoffOf(league.season, round, f).hour}</span>}
                </button>
              </li>
            );
          })}
        </ol>
      </section>

      <section className="placa placa--ink split__main">
        <header className="placa__head">
          <Button square size="small" icon="voltar" aria-label="Rodada anterior" disabled={pick === 0} onClick={() => setPick(pick - 1)} />
          <div className="grow split__title">
            <h2>{pick + 1}ª rodada</h2>
            <p className="label">{fmtFullDate(date)}</p>
          </div>
          <Button square size="small" icon="avancar" aria-label="Próxima rodada" disabled={pick === ROUNDS - 1} onClick={() => setPick(pick + 1)} />
        </header>
        <ul className="scores scores--big">
          {league.rounds[pick].map((f) => (
            <li key={f.home} className={f.home === mine || f.away === mine ? 'scores__mine' : ''}>
              <span>{getClub(f.home).name}<Crest club={getClub(f.home)} size={28} /></span>
              <b>{f.score ? `${f.score[0]} x ${f.score[1]}` : kickoffOf(league.season, pick, f).hour}</b>
              <span><Crest club={getClub(f.away)} size={28} />{getClub(f.away).name}</span>
            </li>
          ))}
        </ul>
      </section>
    </CareerFrame>
  );
}
