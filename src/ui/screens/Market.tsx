/** Mercado: contrato atual, janela, propostas e o interesse dos outros clubes. */
import { useMemo, useState } from 'react';
import { transferWindow } from '../../career/calendar';
import { agentCall, askRenewal, ROLES, roleFor, type AgentResult } from '../../career/contracts';
import { contractOver } from '../../career/season';
import { heroOverall } from '../../career/table';
import { fmtMoney, plural } from '../../core/format';
import { CLUBS, getClub, HIRING_LABEL, hiringLevel } from '../../data/clubs';
import { sound } from '../../audio/sound';
import { useCareer, useGame } from '../../store/game';
import { go } from '../../store/nav';
import { useStage } from '../../store/stage';
import { toast } from '../../store/toast';
import { CareerFrame } from '../career/Frame';
import { OfferList, OfferSheet } from '../career/OfferSheet';
import { Facts } from '../career/parts';
import { Blocks, Button, Placa } from '../kit';
import { Crest } from '../pixel/Crest';

const TONE = { boa: 'check', neutra: 'jornal', ruim: 'fechar' } as const;

const mood = (v: number) => (v >= 70 ? 'Quer contratar' : v >= 57 ? 'Interessado' : v >= 40 ? 'De olho' : v >= 22 ? 'Sabe quem você é' : 'Não te conhece');

export function Market() {
  const c = useCareer();
  const update = useGame((s) => s.update);
  const contract = c.contract!;
  const club = getClub(contract.clubId);
  const [tab, setTab] = useState<'propostas' | 'clubes'>(c.offers.length ? 'propostas' : 'clubes');
  const [pick, setPick] = useState('');
  const offer = c.offers.find((o) => o.id === pick) ?? c.offers[0];
  const win = transferWindow(c.league.round);
  const ovr = heroOverall(c);
  const ending = contract.until <= c.league.season;
  const clubs = useMemo(() => CLUBS.filter((x) => x.id !== contract.clubId).sort((a, b) => (c.interest[b.id] ?? 0) - (c.interest[a.id] ?? 0)), [c.interest, contract.clubId]);

  const answer = (r: AgentResult) => {
    toast(r.text, TONE[r.tone]);
    if (useGame.getState().career!.offers.length > c.offers.length) setTab('propostas');
  };

  return (
    <CareerFrame className="market">
      <div className="market__side">
        <Placa title="Seu contrato" icon="lapis" className="stack stack--tight">
          <div className="row">
            <Crest club={club} size={48} />
            <div>
              <b className="display market__club">{club.name}</b>
              <p className="label">{ROLES[contract.role].label}</p>
            </div>
          </div>
          <Facts tight items={[['Salário', fmtMoney(contract.wage)], ['Por gol', fmtMoney(contract.goalBonus)], ['Até o fim de', contract.until]]} />
          {ending && <p className="notice">Seu contrato termina nesta temporada.</p>}
          <Button icon="lapis" disabled={c.agentCalls <= 0 || !!c.seasonEnd} onClick={() => answer(update((n, rng) => askRenewal(n, rng)))}>Pedir renovação</Button>
        </Placa>
        <Placa title={win.label} icon="troca" tone={win.open ? 'canario' : 'ink'}>
          <p className="window-state"><b>{win.open ? 'Aberta' : 'Fechada'}</b> {win.open ? `por mais ${plural(win.rounds, 'rodada', 'rodadas')}` : `abre em ${plural(win.rounds, 'rodada', 'rodadas')}`}</p>
          <p className="form-hint">{win.open ? 'Clubes interessados podem mandar propostas a cada rodada.' : 'Jogue bem e deixe seu empresário trabalhar: o interesse vira proposta quando a janela abrir.'}</p>
        </Placa>
      </div>

      <section className="placa market__main">
        <div className="segment" role="tablist" aria-label="Mercado">
          <button type="button" role="tab" className="chip chip--grow" aria-selected={tab === 'propostas'} onClick={() => setTab('propostas')}>Propostas ({c.offers.length})</button>
          <button type="button" role="tab" className="chip chip--grow" aria-selected={tab === 'clubes'} onClick={() => setTab('clubes')}>Interesse dos clubes</button>
        </div>
        {tab === 'propostas' ? (
          offer ? (
            <div className="market__offer">
              <OfferList offers={c.offers} value={offer.id} onChange={setPick} />
              <div className="scroll">
                <OfferSheet
                  key={offer.id}
                  offer={offer}
                  canReject={!(c.seasonEnd && contractOver(c))}
                  onSigned={() => {
                    toast(offer.kind === 'renovacao' ? 'Contrato renovado!' : `Bem-vindo ao ${getClub(offer.clubId).name}!`, 'camisa');
                    sound.ui('nivel');
                    go('painel');
                    useStage.getState().perform('celebrate', 3.2, c.hero.gear.celebration);
                  }}
                  onGone={() => setPick('')}
                />
              </div>
            </div>
          ) : (
            <div className="empty stack">
              <p>Nenhuma proposta na mesa. Boas atuações e os contatos do seu empresário aumentam o interesse dos clubes.</p>
              <div><Button icon="olho" onClick={() => setTab('clubes')}>Ver quem está de olho</Button></div>
            </div>
          )
        ) : (
          <>
            <p className="form-hint muted">Seu empresário pode fazer mais {plural(c.agentCalls, 'contato', 'contatos')} antes do próximo jogo.</p>
            <ul className="suitors scroll">
              {clubs.map((x) => {
                const v = c.interest[x.id] ?? 0;
                return (
                  <li key={x.id} className="suitor">
                    <Crest club={getClub(x.id)} size={38} />
                    <div className="grow">
                      <b>{getClub(x.id).name}</b>
                      <small>{x.city}. {HIRING_LABEL[hiringLevel(x.reputation)]}. Papel: {ROLES[roleFor(ovr, c.clubs[x.id].strength)].label.toLowerCase()}</small>
                    </div>
                    <div className="suitor__mood" role="meter" aria-label="Interesse" aria-valuenow={Math.round(v)} aria-valuemin={0} aria-valuemax={100}>
                      <small>{mood(v)}</small>
                      <Blocks value={v} count={10} tone="var(--anil)" thin />
                    </div>
                    <Button
                      size="small"
                      icon="jornal"
                      disabled={c.agentCalls <= 0 || !!c.seasonEnd}
                      aria-label={`Pedir contato com ${getClub(x.id).name}`}
                      onClick={() => answer(update((n, rng) => agentCall(n, rng, x.id)))}
                    >
                      Contato
                    </Button>
                  </li>
                );
              })}
            </ul>
          </>
        )}
      </section>
    </CareerFrame>
  );
}
