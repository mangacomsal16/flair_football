/** Interface dos exercícios: rodadas, dica, tempo de mira e nota. Serve à peneira e aos treinos do clube. */
import { useCallback, useEffect, type ReactNode } from 'react';
import { ATTR_META } from '../../data/attributes';
import type { DrillSession } from '../../match/session';
import { useSessionTick } from '../../store/session';
import { fmtRating } from '../../core/format';
import { RatingBadge } from '../kit';
import { DrawLayer } from './DrawLayer';
import { AimTimer, Flash, HudButton, PlayTools, SoundButton } from './HudParts';
import { PauseMenu } from './PauseMenu';

const tone = (v: number) => (v >= 8 ? 'boa' : v >= 6.5 ? 'media' : v >= 5 ? 'fraca' : 'ruim');

/** Comentário do observador, conforme a nota. */
export const verdict = (grade: number) =>
  grade >= 9 ? 'Os olheiros pararam de anotar só para assistir.'
  : grade >= 7.5 ? 'Muito bom. Seu nome foi sublinhado na prancheta.'
  : grade >= 6 ? 'Bom treino, com espaço para caprichar mais.'
  : grade >= 4 ? 'Deu para ver potencial, mas faltou acerto.'
  : 'Dia difícil. Respire e volte com calma.';

export function DrillHud({ session, label, onLeave, warning, result }: {
  session: DrillSession;
  label: string;
  warning: string;
  onLeave: () => void;
  /** Botões do fim do treino, recebendo a nota. */
  result: (grade: number) => ReactNode;
}) {
  useSessionTick(session);
  const { run } = session;
  const over = run.phase === 'fim';
  const ghost = useCallback(() => (session.playable?.canDraw ? session.run.current.ghost : null), [session]);

  useEffect(() => {
    const key = (e: KeyboardEvent) => {
      if (!e.repeat && (e.key === 'Escape' || e.key.toLowerCase() === 'p') && session.run.phase !== 'fim') session.setPaused(!session.paused);
    };
    window.addEventListener('keydown', key);
    return () => window.removeEventListener('keydown', key);
  }, [session]);

  const calm = run.phase !== 'ball' && run.phase !== 'nota' && !over;
  return (
    <div className="hud">
      <DrawLayer session={session} ghost={ghost} />
      <header className="hud__top">
        <div className="drill">
          <div>
            <small>{label}</small>
            <b>{run.def.title}</b>
          </div>
          <ol className="drill__rounds" aria-label="Rodadas">
            {run.def.tips.map((_, i) => {
              const s = run.scores[i];
              return (
                <li key={i} className={s !== undefined ? `drill__${tone(s)}` : i === run.round && !over ? 'drill__now' : ''} aria-label={`Rodada ${i + 1}${s !== undefined ? `: nota ${fmtRating(s)}` : ''}`}>
                  {s !== undefined ? fmtRating(s) : i + 1}
                </li>
              );
            })}
          </ol>
        </div>
        <nav className="hud__buttons" aria-label="Controles do treino">
          <SoundButton />
          <HudButton icon="pausa" label="Pausar" onClick={() => session.setPaused(true)} />
        </nav>
      </header>

      {calm && (
        <div className="moment moment--tip">
          <p>{run.current.tip}</p>
          <AimTimer session={session} />
        </div>
      )}
      {!over && <Flash session={session} />}
      {!over && <footer className="hud__bottom"><PlayTools session={session} /></footer>}

      {over && (
        <div className="modal">
          <section className="placa modal__box grade-box" role="dialog" aria-modal="true" aria-label="Nota do treino">
            <h2>{run.def.title}</h2>
            <RatingBadge value={run.grade} size="big" />
            <p>{verdict(run.grade)}</p>
            <p className="muted">Avaliou {run.def.attrs.map((a) => ATTR_META[a].label.toLowerCase()).join(', ')}.</p>
            {result(run.grade)}
          </section>
        </div>
      )}
      <PauseMenu session={session} leave="Sair do treino" warning={warning} onLeave={onLeave} />
    </div>
  );
}
