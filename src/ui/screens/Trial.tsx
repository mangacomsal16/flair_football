/** Peneira: cinco provas que ensinam os controles e decidem quais clubes vão te procurar. */
import { useState } from 'react';
import { trialDrill, trialMatch } from '../../career/matchday';
import { fmtRating, plural } from '../../core/format';
import { hashSeed } from '../../core/rng';
import { ATTR_META } from '../../data/attributes';
import { DRILLS } from '../../match/drills';
import { DrillSession, MatchSession } from '../../match/session';
import { TRIAL_STEPS, useGame, type TrialRun } from '../../store/game';
import { go } from '../../store/nav';
import { useSession, useSessionTick } from '../../store/session';
import { Button, RatingBadge } from '../kit';
import { Icon } from '../pixel/Icon';
import { DrillHud, verdict } from '../match/DrillHud';
import { MatchHud } from '../match/MatchHud';
import { PauseMenu } from '../match/PauseMenu';
import { useBackdrop, useHeroSpec } from '../shell/backdrop';
import { HeroWindow } from '../shell/HeroWindow';
import { HowTo } from '../shell/HowTo';

type Step = (typeof TRIAL_STEPS)[number];

const stepInfo = (id: Step) =>
  id === 'jogo'
    ? { title: 'Desafio final', goal: 'Um jogo-treino de 30 minutos. Entre nos lances e mostre tudo o que aprendeu.', tests: 'Desempenho geral' }
    : { title: DRILLS[id].title, goal: DRILLS[id].goal, tests: DRILLS[id].attrs.map((a) => ATTR_META[a].label).join(', ') };

function begin(trial: TrialRun, step: Step, attempt: number) {
  const setup = { seed: hashSeed(`${trial.seed}/${step}/${attempt}`), hero: trial.hero, attrs: trial.attrs, morale: 60, difficulty: trial.difficulty };
  if (step === 'jogo') {
    const { config, venue } = trialMatch(setup);
    useSession.getState().begin(new MatchSession(config, venue), 'peneira');
  } else {
    useSession.getState().begin(new DrillSession(trialDrill({ ...setup, id: step }), { kind: 'treino', mood: 'manha' }), 'peneira');
  }
}

const WARNING = 'Esta prova recomeça do zero quando você voltar. As notas anteriores continuam valendo.';

function TrialMatch({ session, result, onLeave }: { session: MatchSession; result: (grade: number) => React.ReactNode; onLeave: () => void }) {
  useSessionTick(session);
  const d = session.director;
  const over = d.phase === 'fim';
  const t = d.tally;
  return (
    <>
      <MatchHud session={session} trial />
      {over && (
        <div className="modal">
          <section className="placa modal__box grade-box" role="dialog" aria-modal="true" aria-label="Nota do jogo-treino">
            <h2>Fim do jogo-treino: {d.score[0]} a {d.score[1]}</h2>
            <RatingBadge value={d.rating()} size="big" />
            <p>{verdict(d.rating())}</p>
            <p className="muted">
              {plural(t.goals, 'gol', 'gols')}, {plural(t.assists, 'assistência', 'assistências')}, {t.passesOk} de {plural(t.passes, 'passe certo', 'passes certos')}, {plural(t.tackles, 'desarme', 'desarmes')}.
            </p>
            {result(d.rating())}
          </section>
        </div>
      )}
      <PauseMenu session={session} leave="Sair do jogo-treino" warning={WARNING} onLeave={onLeave} />
    </>
  );
}

export function Trial() {
  const trial = useGame((s) => s.trial);
  const session = useSession((s) => (s.owner === 'peneira' ? s.session : null));
  /** Nota da primeira tentativa na prova atual, se o jogador pediu para repetir. */
  const [first, setFirst] = useState<number | null>(null);
  const [help, setHelp] = useState(false);
  useBackdrop({ view: 'vestiario', spec: useHeroSpec(trial?.hero ?? null, null), rest: 'ready' });
  if (!trial) return null;

  const at = trial.drills.length;
  const step = TRIAL_STEPS[Math.min(at, TRIAL_STEPS.length - 1)];
  const next = TRIAL_STEPS[at + 1];

  const leave = () => {
    setFirst(null);
    useSession.getState().end();
  };
  const accept = (grade: number) => {
    const { grade: save, finishTrial } = useGame.getState();
    save(grade);
    setFirst(null);
    if (next) begin(useGame.getState().trial!, next, 0);
    else {
      finishTrial();
      go('avaliacao', true);
    }
  };
  const result = (grade: number) => {
    const value = Math.max(grade, first ?? 0);
    return (
      <>
        {first !== null && <p className="muted">Primeira tentativa: {fmtRating(first)}. Vale a melhor, {fmtRating(value)}.</p>}
        <div className="row row--wrap modal__actions">
          <Button variant="main" icon="avancar" sfx="confirma" onClick={() => accept(value)}>{next ? `Próxima: ${stepInfo(next).title}` : 'Ver avaliação'}</Button>
          {first === null && (
            <Button
              icon="girar"
              onClick={() => {
                setFirst(grade);
                begin(trial, step, 1);
              }}
            >
              Tentar de novo
            </Button>
          )}
        </div>
      </>
    );
  };

  if (session instanceof DrillSession) {
    return <DrillHud key={session.config.seed} session={session} label={`Prova ${at + 1} de ${TRIAL_STEPS.length}`} warning={WARNING} onLeave={leave} result={result} />;
  }
  if (session instanceof MatchSession) return <TrialMatch key={session.config.seed} session={session} result={result} onLeave={leave} />;

  const info = stepInfo(step);
  return (
    <main className="trial through">
      <section className="placa trial__panel">
        <header className="create__head">
          <Button square size="small" icon="voltar" aria-label="Voltar ao menu" sfx="volta" onClick={() => go('menu')} />
          <h1 className="display">Peneira</h1>
          <Button size="small" icon="ajuda" onClick={() => setHelp(true)}>Como jogar</Button>
        </header>
        <p>Cinco provas diante dos olheiros. Quanto melhor a nota, maiores os clubes que vão te procurar.</p>
        <ol className="steps">
          {TRIAL_STEPS.map((id, i) => {
            const s = stepInfo(id);
            const now = i === at;
            return (
              <li key={id} className={`step ${now ? 'step--now' : i > at ? 'step--later' : ''}`} aria-current={now ? 'step' : undefined}>
                <span className="step__num">{i + 1}</span>
                <span className="grow">
                  <b>{s.title}</b>
                  <small>{s.tests}</small>
                </span>
                {i < at ? <RatingBadge value={trial.drills[i]} /> : now ? <Icon name="avancar" size={22} /> : <Icon name="cadeado" size={18} />}
              </li>
            );
          })}
        </ol>
        <div className="trial__go">
          <p>{info.goal}</p>
          <Button variant="main" size="big" icon="play" wide sfx="confirma" onClick={() => begin(trial, step, 0)}>Começar {info.title.toLowerCase()}</Button>
        </div>
      </section>
      <HeroWindow label="Você no vestiário" className="trial__hero" />
      {help && <HowTo onClose={() => setHelp(false)} />}
    </main>
  );
}
