/** Resultado da peneira: nota final, notas por prova e o que mudou nos atributos. */
import { useEffect, useMemo } from 'react';
import { initialAttributes } from '../../career/growth';
import { MIN_GRADE } from '../../career/contracts';
import { heroOverall } from '../../career/table';
import { fmtRating, plural } from '../../core/format';
import { ATTR_KEYS, ATTR_META, overall } from '../../data/attributes';
import { HIRING_LABEL } from '../../data/clubs';
import { DRILLS } from '../../match/drills';
import { TRIAL_STEPS, useCareer } from '../../store/game';
import { go } from '../../store/nav';
import { useStage } from '../../store/stage';
import { sound } from '../../audio/sound';
import { Button, Gauge, RatingBadge } from '../kit';
import { useBackdrop, useHeroSpec } from '../shell/backdrop';
import { HeroWindow } from '../shell/HeroWindow';

const TITLES: [number, string, string][] = [
  [9, 'Fenômeno da peneira', 'Os olheiros ligaram para o presidente antes de o jogo acabar.'],
  [8, 'Destaque da peneira', 'Gente grande anotou o seu nome.'],
  [6.5, 'Aprovado com sobra', 'Vários clubes querem conversar.'],
  [5, 'Aprovado', 'Há portas abertas para quem quer trabalhar.'],
  [0, 'Aprovado no aperto', 'Clubes menores apostam em você. Prove que os outros erraram.'],
];

export function Evaluation() {
  const c = useCareer();
  const grade = c.trial.final;
  const ready = useStage((s) => s.ready);
  useBackdrop({ view: 'vestiario', spec: useHeroSpec(c.hero, null), rest: grade >= 5 ? 'proud' : 'ready' });
  useEffect(() => {
    if (!ready) return;
    if (grade >= 6.5) {
      useStage.getState().perform('celebrate', 3.4, c.hero.gear.celebration);
      sound.ui('nivel');
    } else useStage.getState().perform('clap', 2);
    // Só quando o cenário aparece
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [ready]);

  const before = useMemo(() => initialAttributes(c.hero), [c.hero]);
  const gains = useMemo(() => [...ATTR_KEYS].sort((a, b) => c.attrs[b] - before[b] - (c.attrs[a] - before[a]) || c.attrs[b] - c.attrs[a]), [c.attrs, before]);
  const [, title, text] = TITLES.find(([min]) => grade >= min)!;
  const level = Math.max(...Object.keys(MIN_GRADE).map(Number).filter((n) => grade >= MIN_GRADE[n]));

  return (
    <main className="verdict through">
      <section className="placa verdict__grade">
        <h1 className="display">{title}</h1>
        <div className="verdict__score">
          <RatingBadge value={grade} size="big" />
          <p>{text}</p>
        </div>
        <ul className="stack stack--tight">
          {TRIAL_STEPS.map((id, i) => (
            <li key={id}>
              <Gauge label={id === 'jogo' ? 'Desafio final' : DRILLS[id].title} value={c.trial.drills[i] * 10} text={fmtRating(c.trial.drills[i])} thin />
            </li>
          ))}
        </ul>
        <p className="muted form-hint">Seu nível abriu portas até: {HIRING_LABEL[level].toLowerCase()}.</p>
      </section>

      <HeroWindow label="Seu jogador depois da peneira" className="verdict__hero" />

      <aside className="verdict__side">
        <section className="placa placa--ink create__stats">
          <div className="row row--between">
            <h2 className="display">Seus atributos</h2>
            <span className="ovr">{heroOverall(c)}</span>
          </div>
          <p className="form-hint">Antes da peneira, seu geral era {overall(before, c.hero.identity.position)}.</p>
          <ul className="mini-attrs">
            {gains.slice(0, 9).map((k) => {
              const up = Math.round(c.attrs[k]) - Math.round(before[k]);
              return <li key={k}><span>{ATTR_META[k].label}</span><b>{up > 0 && <em>+{up}</em>} {Math.round(c.attrs[k])}</b></li>;
            })}
          </ul>
        </section>
        <Button variant="main" size="big" icon="prancheta" wide sfx="confirma" onClick={() => go('propostas')}>Ver {plural(c.offers.length, 'proposta', 'propostas')}</Button>
      </aside>
    </main>
  );
}
