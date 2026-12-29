/** Intervalo: números do primeiro tempo e a conversa com o treinador sobre como voltar. */
import { useEffect, useRef, useState } from 'react';
import { OBJECTIVES } from '../../career/objectives';
import type { CareerState } from '../../career/types';
import { POSTURES, type Posture } from '../../match/director';
import type { MatchSession } from '../../match/session';
import { Button, Choice, Gauge, RatingBadge } from '../kit';
import { Icon } from '../pixel/Icon';
import { GoalList, ScoreBoard, TeamStatsTable } from './Sheet';

function talk(lead: number, on: boolean, out: boolean): string {
  if (out) return 'Descanse. Você já fez a sua parte, agora é torcer daqui.';
  if (!on) return 'Aqueça bem: você entra no segundo tempo. Escolha como quer entrar.';
  if (lead >= 2) return 'Grande primeiro tempo. Não relaxe: jogo só acaba no apito.';
  if (lead === 1) return 'Estamos na frente. Dá para matar o jogo ou proteger o placar. O que você acha?';
  if (lead === 0) return 'Jogo aberto, um lance resolve. Como você quer voltar?';
  if (lead === -1) return 'Um gol muda tudo. Preciso de alguém que chame o jogo.';
  return 'Está difícil, mas ninguém aqui desiste. Quero ver coragem.';
}

export function HalfTime({ session, career }: { session: MatchSession; career: CareerState }) {
  const d = session.director;
  const { config } = session;
  const [posture, setPosture] = useState<Posture>(d.posture);
  const box = useRef<HTMLDivElement>(null);
  // Foco no botão sem rolar: no celular o placar precisa aparecer primeiro
  useEffect(() => box.current?.querySelector<HTMLElement>('.btn--main')?.focus({ preventScroll: true }), []);
  const report = d.report();
  const lead = d.score[0] - d.score[1];
  const out = d.leftAt >= 0 || d.red;
  const played = d.heroOn || out;
  const options = (Object.keys(POSTURES) as Posture[]).map((id) => ({ id, label: POSTURES[id].label, hint: POSTURES[id].hint }));

  return (
    <div className="modal modal--solid">
      <div ref={box} className="half" role="dialog" aria-modal="true" aria-label="Intervalo">
        <section className="placa placa--ink half__sheet">
          <ScoreBoard home={report.home} away={report.away} score={d.score} heroHome={config.heroHome} note="Intervalo" />
          <GoalList goals={d.goals} heroHome={config.heroHome} />
          <TeamStatsTable stats={report.stats} home={report.home} away={report.away} heroHome={config.heroHome} />
        </section>
        <section className="placa half__talk">
          <header className="row">
            <Icon name="prancheta" size={26} />
            <div className="grow">
              <h1 className="display">Vestiário</h1>
              <p className="label">{career.clubs[config.mine.clubId].coach}, treinador</p>
            </div>
            {played && <RatingBadge value={report.rating} />}
          </header>
          <blockquote>{talk(lead, d.heroOn, out)}</blockquote>
          <Choice label="No segundo tempo você vai" value={posture} options={options} onChange={setPosture} />
          <ul className="tasks" aria-label="Objetivos do treinador">
            {career.objectives.map((o) => {
              const ok = played && OBJECTIVES[o.id].done(report);
              return (
                <li key={o.id} className={ok ? 'tasks__ok' : ''}>
                  <Icon name={ok ? 'check' : 'alvo'} size={18} />
                  <span className="grow">{o.text}</span>
                  <small>{ok ? 'cumprindo' : 'em aberto'}</small>
                </li>
              );
            })}
          </ul>
          <Gauge label="Energia" icon="raio" value={d.ratings.energy} text={`${Math.round(d.ratings.energy)}%`} />
          <Button
            variant="main"
            size="big"
            icon="apito"
            wide
            sfx="confirma"
            onClick={() => {
              d.setPosture(posture);
              d.startSecondHalf();
              session.notify();
            }}
          >
            Começar o segundo tempo
          </Button>
        </section>
      </div>
    </div>
  );
}
