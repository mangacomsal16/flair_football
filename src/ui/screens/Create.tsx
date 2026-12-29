/** Criação do personagem, com o boneco 3D mudando ao vivo. */
import { useMemo, useState } from 'react';
import { initialAttributes } from '../../career/growth';
import type { HeroProfile } from '../../career/types';
import { Rng, randomSeed } from '../../core/rng';
import { CLOTH_COLORS, DEFAULT_APPEARANCE, DEFAULT_GEAR, DEFAULT_TRAINING_KIT, randomAppearance, randomGear } from '../../data/appearance';
import { ATTR_KEYS, ATTR_META, overall } from '../../data/attributes';
import { RANDOM_FIRST, RANDOM_LAST, RANDOM_NICK } from '../../data/names';
import { DIFFICULTY, type Difficulty } from '../../match/ratings';
import { useGame } from '../../store/game';
import { go } from '../../store/nav';
import { useStage, type Zoom } from '../../store/stage';
import { Button, Choice } from '../kit';
import { Icon } from '../pixel/Icon';
import { LOOK_TABS } from '../look/forms';
import { useBackdrop, useHeroSpec } from '../shell/backdrop';
import { HeroWindow } from '../shell/HeroWindow';

const ZOOMS: { id: Zoom; label: string }[] = [
  { id: 'corpo', label: 'Corpo' }, { id: 'rosto', label: 'Rosto' }, { id: 'costas', label: 'Costas' }, { id: 'pes', label: 'Pés' },
];

function randomHero(rng: Rng, keep?: HeroProfile): HeroProfile {
  const cloth = () => rng.pick(CLOTH_COLORS);
  const [shirt, detail] = rng.shuffle([...CLOTH_COLORS]);
  return {
    identity: keep?.identity ?? {
      firstName: rng.pick(RANDOM_FIRST), lastName: rng.pick(RANDOM_LAST), nickname: rng.pick(RANDOM_NICK), nationality: 'BR', age: 17,
      foot: rng.chance(0.75) ? 'direito' : 'esquerdo', position: rng.pick(['CA', 'PON', 'MEI', 'VOL']),
    },
    appearance: randomAppearance(rng, true), gear: randomGear(rng), number: rng.int(2, 99),
    trainingKit: { shirt, shirt2: detail, pattern: rng.pick(['lisa', 'listras', 'faixas', 'peito', 'mangas']), sleeves: shirt, shorts: cloth(), socks: cloth(), number: '#f3f1ea' },
  };
}

function starter(): HeroProfile {
  const rng = new Rng(randomSeed());
  return { ...randomHero(rng), appearance: DEFAULT_APPEARANCE, gear: DEFAULT_GEAR, number: 9, trainingKit: DEFAULT_TRAINING_KIT };
}

const LEVELS = (Object.keys(DIFFICULTY) as Difficulty[]).map((id) => ({ id, label: DIFFICULTY[id].label, hint: DIFFICULTY[id].hint }));

export function ZoomBar({ zoom, onZoom }: { zoom: Zoom; onZoom: (z: Zoom) => void }) {
  return (
    <div className="zoom-bar" role="group" aria-label="Enquadramento">
      {ZOOMS.map((z) => (
        <button key={z.id} type="button" className="chip" aria-pressed={zoom === z.id} onClick={() => onZoom(z.id)}>{z.label}</button>
      ))}
      <button type="button" className="chip" aria-label="Girar" title="Girar" onClick={() => useStage.getState().set({ spin: useStage.getState().spin + Math.PI / 4 })}>
        <Icon name="girar" size={18} />
      </button>
    </div>
  );
}

export function Create() {
  const saved = useGame((s) => s.draft);
  const setDraft = useGame((s) => s.setDraft);
  const startTrial = useGame((s) => s.startTrial);
  const [hero, setHero] = useState<HeroProfile>(() => saved ?? starter());
  const [tabId, setTab] = useState(LOOK_TABS[0].id);
  const [zoom, setZoom] = useState<Zoom>('corpo');
  const [level, setLevel] = useState<Difficulty>('normal');
  const tab = LOOK_TABS.find((t) => t.id === tabId)!;

  useBackdrop({ view: 'vestiario', spec: useHeroSpec(hero, null), rest: 'proud', zoom });
  const change = (next: HeroProfile) => {
    setHero(next);
    setDraft(next);
  };

  const attrs = useMemo(() => initialAttributes(hero), [hero]);
  const ranked = useMemo(() => [...ATTR_KEYS].sort((a, b) => attrs[b] - attrs[a]), [attrs]);
  const valid = hero.identity.firstName.trim() && hero.identity.lastName.trim();
  const list = (keys: typeof ranked) => keys.map((k) => <li key={k}><span>{ATTR_META[k].label}</span><b>{Math.round(attrs[k])}</b></li>);

  return (
    <main className="create through">
      <section className="placa create__panel">
        <header className="create__head">
          <Button square size="small" icon="voltar" aria-label="Voltar ao menu" sfx="volta" onClick={() => go('menu')} />
          <h1 className="display">Quem é você?</h1>
          <Button size="small" icon="dado" onClick={() => change(randomHero(new Rng(randomSeed()), hero))}>Sortear</Button>
        </header>
        <div className="tabs" role="tablist" aria-label="Partes do personagem">
          {LOOK_TABS.map((t) => (
            <button
              key={t.id}
              type="button"
              role="tab"
              id={`aba-${t.id}`}
              aria-selected={t.id === tabId}
              aria-controls="painel-criacao"
              className="tab"
              onClick={() => {
                setTab(t.id);
                setZoom(t.zoom);
              }}
            >
              <Icon name={t.icon} size={22} />
              {t.label}
            </button>
          ))}
        </div>
        <div className="create__form" role="tabpanel" id="painel-criacao" aria-labelledby={`aba-${tabId}`} tabIndex={-1}>
          <tab.Form hero={hero} onChange={change} />
          {tabId === 'identidade' && <Choice label="Dificuldade" value={level} options={LEVELS} onChange={setLevel} />}
        </div>
      </section>

      <HeroWindow label="Prévia do seu personagem" className="create__hero">
        <ZoomBar zoom={zoom} onZoom={setZoom} />
      </HeroWindow>

      <aside className="create__side">
        <div className="placa placa--ink create__stats">
          <div className="row row--between">
            <h2 className="display">Ponto de partida</h2>
            <span className="ovr">{overall(attrs, hero.identity.position)}</span>
          </div>
          <h3 className="label">Pontos fortes</h3>
          <ul className="mini-attrs">{list(ranked.slice(0, 4))}</ul>
          <h3 className="label">Para melhorar</h3>
          <ul className="mini-attrs">{list(ranked.slice(-3).reverse())}</ul>
        </div>
        <Button
          variant="main"
          size="big"
          icon="apito"
          wide
          sfx="confirma"
          disabled={!valid}
          onClick={() => {
            startTrial(hero, level);
            go('peneira');
          }}
        >
          Ir para a peneira
        </Button>
        {!valid && <p className="create__warn" role="alert">Preencha nome e sobrenome.</p>}
      </aside>
    </main>
  );
}
