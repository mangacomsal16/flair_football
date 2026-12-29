/** Meu jogador: evolução de atributos, visual e ficha com conquistas. */
import { useState } from 'react';
import { ROLES } from '../../career/contracts';
import { canUpgrade, POINTS_PER_LEVEL, upgrade, upgradeCost, xpForLevel } from '../../career/growth';
import { ACHIEVEMENTS } from '../../career/honours';
import { heroFullName, heroName } from '../../career/squads';
import { heroOverall } from '../../career/table';
import type { CareerState, HeroProfile } from '../../career/types';
import { fmtInt, fmtMoney, plural } from '../../core/format';
import { SLEEVE_STYLES } from '../../data/appearance';
import { ATTR_GROUPS, ATTR_KEYS, ATTR_META, POSITIONS, type AttrKey } from '../../data/attributes';
import { getClub } from '../../data/clubs';
import { getNation } from '../../data/nations';
import { sound } from '../../audio/sound';
import { useCareer, useGame } from '../../store/game';
import type { Zoom } from '../../store/stage';
import { CareerFrame } from '../career/Frame';
import { Facts } from '../career/parts';
import { Blocks, Choice, Gauge } from '../kit';
import { LOOK_TABS, NumberField } from '../look/forms';
import { Flag } from '../pixel/Flag';
import { Icon } from '../pixel/Icon';
import { HeroWindow } from '../shell/HeroWindow';
import { ZoomBar } from './Create';

function AttributeRow({ c, id }: { c: CareerState; id: AttrKey }) {
  const { label, effect } = ATTR_META[id];
  const value = c.attrs[id];
  const cost = upgradeCost(Math.floor(value));
  const key = POSITIONS[c.hero.identity.position].weights[id] ?? 0;
  return (
    <li className="attr">
      <div className="attr__text">
        <b>{label}{key >= 3 && <Icon name="estrela" size={12} label="Essencial na sua posição" />}</b>
        <small>{effect}</small>
      </div>
      <span className="attr__value">{Math.floor(value)}</span>
      <Blocks value={value} count={14} thin />
      <button
        type="button"
        className="attr__up"
        disabled={!canUpgrade(c, id)}
        aria-label={`Evoluir ${label} por ${plural(cost, 'ponto', 'pontos')}`}
        title={`Custa ${plural(cost, 'ponto', 'pontos')}`}
        onClick={() => {
          if (useGame.getState().update((n) => upgrade(n, id))) sound.ui('ponto');
        }}
      >
        <Icon name="mais" size={16} />
        <span>{cost}</span>
      </button>
    </li>
  );
}

function Attributes({ c }: { c: CareerState }) {
  const need = xpForLevel(c.level);
  return (
    <>
      <div className="points">
        <span className={`points__num ${c.points ? 'points__num--on' : ''}`}>{c.points}</span>
        <p className="grow">
          <b>{c.points === 1 ? 'ponto para usar' : 'pontos para usar'}</b>
          <small>Cada nível dá {POINTS_PER_LEVEL}. A estrela marca o que mais pesa na sua posição.</small>
        </p>
        <div className="points__level"><Gauge label={`Nível ${c.level}`} value={c.xp} max={need} text={`${c.xp} de ${need} XP`} tone="var(--canario-2)" thin /></div>
      </div>
      <div className="attrs">
        {ATTR_GROUPS.map((g) => (
          <section key={g}>
            <h2>{g}</h2>
            <ul>{ATTR_KEYS.filter((k) => ATTR_META[k].group === g).map((k) => <AttributeRow key={k} c={c} id={k} />)}</ul>
          </section>
        ))}
      </div>
    </>
  );
}

/** Abas do editor que fazem sentido depois do contrato: o uniforme agora é o do clube. */
const EDITABLE = LOOK_TABS.filter((t) => ['rosto', 'cabelo', 'acessorios'].includes(t.id));

function Look({ hero, onZoom }: { hero: HeroProfile; onZoom: (z: Zoom) => void }) {
  const [id, setId] = useState(EDITABLE[0].id);
  const tab = EDITABLE.find((t) => t.id === id)!;
  const change = (next: HeroProfile) => useGame.getState().update((c) => {
    c.hero = next;
  });
  return (
    <div className="stack">
      <div className="tabs" role="tablist" aria-label="Visual">
        {EDITABLE.map((t) => (
          <button
            key={t.id}
            type="button"
            role="tab"
            className="tab"
            aria-selected={t.id === id}
            onClick={() => {
              setId(t.id);
              onZoom(t.zoom);
            }}
          >
            <Icon name={t.icon} size={20} />
            {t.label}
          </button>
        ))}
      </div>
      <tab.Form hero={hero} onChange={change} />
      {id === 'acessorios' && (
        <>
          <Choice label="Mangas" value={hero.gear.sleeves} options={SLEEVE_STYLES} onChange={(sleeves) => change({ ...hero, gear: { ...hero.gear, sleeves } })} />
          <NumberField hero={hero} onChange={change} />
        </>
      )}
    </div>
  );
}

function Profile({ c }: { c: CareerState }) {
  const { identity: id, appearance: a } = c.hero;
  const contract = c.contract!;
  return (
    <div className="stack">
      <Facts
        items={[
          ['Nome', heroFullName(c.hero)],
          ['Nacionalidade', <span className="row" key="n"><Flag id={id.nationality} size={24} />{getNation(id.nationality).name}</span>],
          ['Idade', `${id.age} anos`],
          ['Altura e peso', `${(a.height / 100).toFixed(2).replace('.', ',')} m, ${a.weight} kg`],
          ['Posição', POSITIONS[id.position].label],
          ['Pé dominante', id.foot === 'direito' ? 'Direito' : 'Esquerdo'],
          ['Clube', getClub(contract.clubId).name],
          ['Papel', ROLES[contract.role].label],
          ['Contrato', `até ${contract.until}`],
          ['Salário', `${fmtMoney(contract.wage)} por mês`],
          ['Torcida', fmtInt(c.fans)],
          ['Convocações', String(c.callUps)],
        ]}
      />
      <h2 className="display sub">Conquistas <small>{c.achievements.length} de {ACHIEVEMENTS.length}</small></h2>
      <ul className="medals">
        {ACHIEVEMENTS.map((m) => {
          const got = c.achievements.includes(m.id);
          return (
            <li key={m.id} className={got ? 'medal medal--got' : 'medal'}>
              <span className="medal__icon"><Icon name={got ? m.icon : 'cadeado'} size={26} /></span>
              <span><b>{m.title}</b><small>{m.hint}</small></span>
              {got && <span className="sr">Conquistada</span>}
            </li>
          );
        })}
      </ul>
    </div>
  );
}

const TABS = [{ id: 'atributos', label: 'Atributos' }, { id: 'visual', label: 'Visual' }, { id: 'ficha', label: 'Ficha e conquistas' }] as const;
type Tab = (typeof TABS)[number]['id'];

export function Player() {
  const c = useCareer();
  const [tab, setTab] = useState<Tab>('atributos');
  const [zoom, setZoom] = useState<Zoom>('corpo');
  return (
    <CareerFrame className="player" zoom={zoom}>
      <section className="placa player__panel">
        <div className="segment" role="tablist" aria-label="Meu jogador">
          {TABS.map((t) => (
            <button
              key={t.id}
              type="button"
              role="tab"
              className="chip chip--grow"
              aria-selected={t.id === tab}
              onClick={() => {
                sound.ui('toque');
                setTab(t.id);
                setZoom(t.id === 'visual' ? 'rosto' : 'corpo');
              }}
            >
              {t.label}
            </button>
          ))}
        </div>
        <div className="scroll" role="tabpanel" tabIndex={-1}>
          {tab === 'atributos' && <Attributes c={c} />}
          {tab === 'visual' && <Look hero={c.hero} onZoom={setZoom} />}
          {tab === 'ficha' && <Profile c={c} />}
        </div>
      </section>
      <div className="hero-col player__hero">
        <div className="nameplate">
          <span className="ovr" title="Geral">{heroOverall(c)}</span>
          <div>
            <h1 className="display">{heroName(c.hero)}</h1>
            <p className="label">{POSITIONS[c.hero.identity.position].label} do {getClub(c.contract!.clubId).name}</p>
          </div>
        </div>
        <HeroWindow label={heroName(c.hero)}>
          <ZoomBar zoom={zoom} onZoom={setZoom} />
        </HeroWindow>
      </div>
    </CareerFrame>
  );
}
