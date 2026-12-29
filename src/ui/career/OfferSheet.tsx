/** Proposta de um clube: termos, conversa de negociação e assinatura. Serve à peneira, ao mercado e à renovação. */
import { useState, type CSSProperties } from 'react';
import { haggle, haggleChance, MAX_HAGGLE, ROLES, type HaggleResult } from '../../career/contracts';
import { ROUNDS } from '../../career/calendar';
import { rejectOffer, signOffer } from '../../career/season';
import { computeTable } from '../../career/table';
import type { CareerState, Offer } from '../../career/types';
import { sound } from '../../audio/sound';
import { fmtInt, fmtMoney, fmtOrdinal, plural } from '../../core/format';
import { getClub, HIRING_LABEL, hiringLevel } from '../../data/clubs';
import { useCareer, useGame } from '../../store/game';
import { toast } from '../../store/toast';
import { Button, Gauge, Modal } from '../kit';
import { Crest } from '../pixel/Crest';
import { Icon } from '../pixel/Icon';
import { clubVars } from '../shell/theme';

/** Último ano coberto pelo contrato. */
const untilOf = (c: CareerState, o: Offer) => c.league.season + o.years - (c.league.round >= ROUNDS ? 0 : 1);

const chanceText = (p: number) => (p >= 0.65 ? 'boa chance' : p >= 0.4 ? 'pode dar certo' : 'arriscado');

export function OfferSheet({ offer, onSigned, onGone, canReject }: { offer: Offer; onSigned: () => void; onGone?: () => void; canReject?: boolean }) {
  const c = useCareer();
  const update = useGame((s) => s.update);
  const [talk, setTalk] = useState<HaggleResult | null>(null);
  const [sure, setSure] = useState(false);
  const club = getClub(offer.clubId);
  const role = ROLES[offer.role];
  const place = c.league.round > 0 ? computeTable(c.league).find((r) => r.clubId === club.id)!.pos : null;
  const left = MAX_HAGGLE - offer.haggled;
  const chance = haggleChance(c, offer);
  const moving = c.contract && c.contract.clubId !== offer.clubId;

  const ask = (what: 'salario' | 'bonus') => {
    const out = update((next, rng) => haggle(next, rng, offer.id, what));
    sound.ui(out.ok ? 'confirma' : 'erro');
    if (out.gone) {
      toast(out.text, 'fechar');
      onGone?.();
    } else setTalk(out);
  };

  return (
    <article className="offer" style={clubVars(club.id) as CSSProperties}>
      <header className="offer__club">
        <Crest club={club} size={72} />
        <div className="grow">
          <h2 className="display">{club.name}</h2>
          <p>{club.city}, {club.uf}. {club.stadium.name}, {fmtInt(club.stadium.capacity)} lugares.</p>
        </div>
      </header>

      <blockquote>{offer.note}</blockquote>

      <dl className="terms">
        <div><dt>Salário por mês</dt><dd>{fmtMoney(offer.wage)}</dd></div>
        <div><dt>Bônus por gol</dt><dd>{fmtMoney(offer.goalBonus)}</dd></div>
        <div><dt>Contrato</dt><dd>até {untilOf(c, offer)}</dd></div>
        <div><dt>Seu papel</dt><dd>{role.label}</dd></div>
      </dl>
      <p className="muted form-hint">{role.hint}</p>

      <div className="offer__level">
        <Gauge label="Qualidade do elenco" value={c.clubs[club.id].strength} tone="var(--club)" thin />
        <Gauge label="Reputação" value={club.reputation} tone="var(--club)" thin />
      </div>
      <p className="muted form-hint">Nível de exigência: {HIRING_LABEL[hiringLevel(club.reputation)].toLowerCase()}{place ? `. ${fmtOrdinal(place)} colocado no momento` : ''}.</p>

      <section className="offer__talk" aria-label="Negociação">
        <div className="row row--between">
          <h3 className="label">Pedir mais{left > 0 ? ` (${chanceText(chance)}, ${Math.round(chance * 100)}%)` : ''}</h3>
          <span className="tries" aria-label={plural(left, 'pedido restante', 'pedidos restantes')}>{Array.from({ length: MAX_HAGGLE }, (_, i) => <i key={i} className={i < left ? 'on' : ''} />)}</span>
        </div>
        <div className="row">
          <Button size="small" icon="moeda" disabled={left <= 0} sfx={null} onClick={() => ask('salario')}>Salário</Button>
          <Button size="small" icon="bola" disabled={left <= 0} sfx={null} onClick={() => ask('bonus')}>Bônus por gol</Button>
        </div>
        {talk && <p className={`offer__reply ${talk.ok ? 'offer__reply--ok' : ''}`} role="status"><Icon name={talk.ok ? 'check' : 'fechar'} size={16} /> {talk.text}</p>}
      </section>

      <footer className="row row--wrap">
        <Button variant="main" size="big" icon="lapis" className="grow" onClick={() => setSure(true)}>{offer.kind === 'renovacao' ? 'Renovar' : 'Assinar'}</Button>
        {canReject && (
          <Button
            icon="fechar"
            onClick={() => {
              update((next) => rejectOffer(next, offer.id));
              onGone?.();
            }}
          >
            Recusar
          </Button>
        )}
      </footer>

      {sure && (
        <Modal title={offer.kind === 'renovacao' ? `Renovar com o ${club.name}?` : `Assinar com o ${club.name}?`} onClose={() => setSure(false)}>
          <p>
            {fmtMoney(offer.wage)} por mês, {fmtMoney(offer.goalBonus)} por gol, contrato até {untilOf(c, offer)}.
            {moving && ` Você deixa o ${getClub(c.contract!.clubId).name} imediatamente.`}
            {c.offers.length > 1 && ' As outras propostas serão recusadas.'}
          </p>
          <div className="row row--wrap modal__actions">
            <Button
              variant="main"
              icon="check"
              sfx="confirma"
              onClick={() => {
                update((next) => signOffer(next, offer.id));
                onSigned();
              }}
            >
              {offer.kind === 'renovacao' ? 'Renovar contrato' : 'Assinar contrato'}
            </Button>
            <Button onClick={() => setSure(false)}>Pensar mais</Button>
          </div>
        </Modal>
      )}
    </article>
  );
}

/** Lista de propostas em abas, com escudo, papel e salário. */
export function OfferList({ offers, value, onChange }: { offers: Offer[]; value: string; onChange: (id: string) => void }) {
  return (
    <div className="offers" role="tablist" aria-label="Propostas">
      {offers.map((o) => {
        const club = getClub(o.clubId);
        return (
          <button
            key={o.id}
            type="button"
            role="tab"
            aria-selected={o.id === value}
            className="offers__item"
            style={clubVars(club.id) as CSSProperties}
            onClick={() => {
              sound.ui('toque');
              onChange(o.id);
            }}
          >
            <Crest club={club} size={46} />
            <span>
              <b>{club.name}</b>
              <small>{ROLES[o.role].label}, {fmtMoney(o.wage)}</small>
            </span>
          </button>
        );
      })}
    </div>
  );
}
