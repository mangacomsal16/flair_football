/** Tela de partida: HUD, pausa, intervalo e apito final. */
import { finishRound } from '../../career/season';
import type { MatchSession } from '../../match/session';
import { useCareer, useGame } from '../../store/game';
import { go } from '../../store/nav';
import { useSession, useSessionTick } from '../../store/session';
import { Button, RatingBadge } from '../kit';
import { HalfTime } from '../match/HalfTime';
import { MatchHud } from '../match/MatchHud';
import { PauseMenu } from '../match/PauseMenu';
import { GoalList, ScoreBoard } from '../match/Sheet';

export function Match() {
  const session = useSession((s) => (s.owner === 'partida' ? (s.session as MatchSession) : null));
  return session && <Playing key={session.config.seed} session={session} />;
}

function Playing({ session }: { session: MatchSession }) {
  useSessionTick(session);
  const career = useCareer();
  const d = session.director;
  const { heroHome } = session.config;

  const finish = () => {
    const report = d.report();
    useGame.getState().update((c) => finishRound(c, report));
    go('resultado', true);
  };

  const over = d.phase === 'fim';
  const report = over ? d.report() : null;
  const lead = d.score[0] - d.score[1];
  return (
    <>
      <MatchHud session={session} />
      {d.phase === 'intervalo' && <HalfTime session={session} career={career} />}
      {report && (
        <div className="modal">
          <section className="placa placa--ink modal__box final" role="dialog" aria-modal="true" aria-label="Fim de jogo">
            <h1 className="display">{lead > 0 ? 'Vitória!' : lead < 0 ? 'Derrota' : 'Empate'}</h1>
            <ScoreBoard home={report.home} away={report.away} score={report.score} heroHome={heroHome} note="Fim" />
            <GoalList goals={report.goals} heroHome={heroHome} />
            <div className="row final__foot">
              {report.minutes > 0 && <><span className="label">Sua nota</span><RatingBadge value={report.rating} /></>}
              <Button variant="main" size="big" icon="avancar" className="grow" autoFocus sfx="confirma" onClick={finish}>Ver resultado</Button>
            </div>
          </section>
        </div>
      )}
      <PauseMenu
        session={session}
        leave="Sair da partida"
        warning="O jogo é interrompido e não conta. Você pode voltar a jogá-lo pelo painel."
        onLeave={() => go('painel', true)}
      />
    </>
  );
}
