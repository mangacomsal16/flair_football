/** Centro de treinamento: exercícios jogáveis, academia, descanso e equipe particular. */
import { useState } from 'react';
import { clubDrill } from '../../career/matchday';
import {
  AUTO_GRADE, ENERGY_COST, GYM, hireStaff, rest, REST_GAIN, SESSIONS_PER_ROUND, STAFF, STAFF_MAX, staffPrice, trainDrill, trainGym,
  type GymId, type TrainingResult,
} from '../../career/growth';
import type { CareerState, StaffId } from '../../career/types';
import { fmtMoney, plural } from '../../core/format';
import { randomSeed } from '../../core/rng';
import { ATTR_META, type AttrKey } from '../../data/attributes';
import { DRILLS, type DrillId } from '../../match/drills';
import { DrillSession } from '../../match/session';
import { useCareer, useGame } from '../../store/game';
import { useSession } from '../../store/session';
import { toast } from '../../store/toast';
import { CareerFrame } from '../career/Frame';
import { Button, Gauge, Modal, Placa } from '../kit';
import { Icon, type IconName } from '../pixel/Icon';
import { DrillHud } from '../match/DrillHud';

const DRILL_ICON: Record<DrillId, IconName> = { precisao: 'alvo', passe: 'troca', finalizacao: 'bola', visao: 'olho', drible: 'chuteira', marcacao: 'escudo' };

function start(c: CareerState, id: DrillId) {
  useSession.getState().begin(new DrillSession(clubDrill(c, id, randomSeed()), { kind: 'treino', mood: 'manha' }), 'treino');
}

const decimal = (v: number) => v.toFixed(1).replace('.', ',');

function Report({ title, result, onClose }: { title: string; result: TrainingResult; onClose: () => void }) {
  return (
    <Modal title={title} onClose={onClose}>
      <ul className="gains">
        {result.gains.map((g) => (
          <li key={g.key}>
            <Gauge label={ATTR_META[g.key].label} value={g.to} text={<>{decimal(g.from)} <Icon name="avancar" size={12} /> <b>{decimal(g.to)}</b></>} tone="var(--grama)" />
          </li>
        ))}
      </ul>
      <p className="muted">+{result.xp} XP. Notas altas rendem mais a cada treino.</p>
      <div className="modal__actions"><Button variant="main" icon="check" onClick={onClose}>Certo</Button></div>
    </Modal>
  );
}

const Tests = ({ c, keys }: { c: CareerState; keys: AttrKey[] }) => (
  <ul className="tests">
    {keys.map((k) => <li key={k}><span>{ATTR_META[k].label}</span><b>{Math.floor(c.attrs[k])}</b></li>)}
  </ul>
);

export function Training() {
  const c = useCareer();
  const update = useGame((s) => s.update);
  const session = useSession((s) => (s.owner === 'treino' ? (s.session as DrillSession) : null));
  const [report, setReport] = useState<{ title: string; result: TrainingResult } | null>(null);

  const finish = (title: string, result: TrainingResult | null) => {
    if (result) setReport({ title, result });
  };

  if (session) {
    const { id } = session.config;
    const leave = () => useSession.getState().end();
    return (
      <DrillHud
        key={session.config.seed}
        session={session}
        label="Treino do clube"
        warning="O treino é interrompido e a sessão continua disponível."
        onLeave={leave}
        result={(grade) => (
          <div className="modal__actions">
            <Button
              variant="main"
              icon="check"
              sfx="confirma"
              autoFocus
              onClick={() => {
                finish(DRILLS[id].title, update((n) => trainDrill(n, id, grade, true)));
                leave();
              }}
            >
              Concluir treino
            </Button>
          </div>
        )}
      />
    );
  }

  const free = c.sessions > 0;
  return (
    <CareerFrame className="gym">
      <section className="placa gym__main">
        <header className="placa__head">
          <Icon name="peso" size={22} />
          <h1>Centro de treinamento</h1>
          <span className="sessions" aria-label={plural(c.sessions, 'sessão disponível', 'sessões disponíveis')}>
            {Array.from({ length: SESSIONS_PER_ROUND }, (_, i) => <i key={i} className={i < c.sessions ? 'on' : ''} />)}
            {free ? plural(c.sessions, 'sessão', 'sessões') : 'Sem sessões'}
          </span>
        </header>
        <p className="muted form-hint">
          {free ? 'Jogar o exercício rende conforme a sua nota. No automático o ganho é o de uma nota mediana.' : 'Você já treinou o bastante. Novas sessões chegam depois do próximo jogo.'}
        </p>
        <div className="scroll">
          <ul className="drills">
            {Object.values(DRILLS).map((d) => (
              <li key={d.id} className="drill-card">
                <h2><Icon name={DRILL_ICON[d.id]} size={20} /> {d.title}</h2>
                <Tests c={c} keys={d.attrs} />
                <div className="row">
                  <Button variant="main" size="small" icon="play" className="grow" disabled={!free} onClick={() => start(c, d.id)} aria-label={`Jogar treino de ${d.title}`}>Jogar</Button>
                  <Button
                    size="small"
                    icon="rapido"
                    disabled={!free}
                    aria-label={`Treinar ${d.title} no automático`}
                    onClick={() => finish(d.title, update((n) => trainDrill(n, d.id, AUTO_GRADE, false)))}
                  >
                    Automático
                  </Button>
                </div>
              </li>
            ))}
            {(Object.keys(GYM) as GymId[]).map((id) => (
              <li key={id} className="drill-card">
                <h2><Icon name="peso" size={20} /> {GYM[id].title}</h2>
                <Tests c={c} keys={GYM[id].attrs} />
                <Button size="small" icon="raio" disabled={!free} aria-label={`Fazer ${GYM[id].title}`} onClick={() => finish(GYM[id].title, update((n) => trainGym(n, id)))}>Fazer na academia</Button>
              </li>
            ))}
          </ul>
        </div>
      </section>

      <aside className="gym__side">
        <Placa title="Descanso" icon="coracao" className="stack stack--tight">
          <Gauge label="Energia" icon="raio" value={c.energy} text={`${Math.round(c.energy)}%`} />
          <p className="muted form-hint">Treino gasta de {ENERGY_COST.jogado} a {ENERGY_COST.academia} de energia. Cansado, você erra mais e corre risco de lesão.</p>
          <Button
            icon="coracao"
            disabled={!free || c.energy >= 100}
            onClick={() => {
              if (update((n) => rest(n))) toast('Dia de folga. Energia recuperada.', 'raio');
            }}
          >
            Descansar (+{REST_GAIN})
          </Button>
        </Placa>
        <Placa title="Sua equipe" icon="torcida" aside={<small className="label">{fmtMoney(c.money)}</small>}>
          <ul className="staff">
            {(Object.keys(STAFF) as StaffId[]).map((id) => {
              const level = c.staff[id];
              const s = STAFF[id];
              const full = level >= STAFF_MAX;
              const price = staffPrice(level);
              return (
                <li key={id}>
                  <div className="row row--between">
                    <b>{s.title}</b>
                    <span className="tries" aria-label={`Nível ${level} de ${STAFF_MAX}`}>{Array.from({ length: STAFF_MAX }, (_, i) => <i key={i} className={i < level ? 'on' : ''} />)}</span>
                  </div>
                  <small>{level ? s.effect(level) : s.hint}</small>
                  <Button
                    size="small"
                    icon={full ? 'check' : 'moeda'}
                    disabled={full || c.money < price}
                    aria-label={full ? `${s.title} no nível máximo` : `${level ? 'Melhorar' : 'Contratar'} ${s.title} por ${fmtMoney(price)}`}
                    onClick={() => {
                      if (update((n) => hireStaff(n, id))) toast(`${s.title}: ${s.effect(level + 1)}`, 'check');
                    }}
                  >
                    {full ? 'Nível máximo' : `${level ? 'Melhorar' : 'Contratar'}: ${fmtMoney(price)}`}
                  </Button>
                </li>
              );
            })}
          </ul>
        </Placa>
      </aside>
      {report && <Report title={report.title} result={report.result} onClose={() => setReport(null)} />}
    </CareerFrame>
  );
}
