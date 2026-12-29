/** Fim de temporada: campeão, prêmios, contrato e a virada para o ano seguinte. */
import { useEffect, useState } from 'react';
import { contractOver, startSeason } from '../../career/season';
import { heroName } from '../../career/squads';
import { computeTable, ZONES, zoneOf } from '../../career/table';
import { fmtOrdinal, plural } from '../../core/format';
import { getClub } from '../../data/clubs';
import { sound } from '../../audio/sound';
import { useCareer, useGame } from '../../store/game';
import { go } from '../../store/nav';
import { useStage } from '../../store/stage';
import { OfferList, OfferSheet } from '../career/OfferSheet';
import { Facts, LeagueTable } from '../career/parts';
import { Button, Placa } from '../kit';
import { Crest } from '../pixel/Crest';
import { Icon } from '../pixel/Icon';
import { useBackdrop, useHeroSpec } from '../shell/backdrop';
import { HeroWindow } from '../shell/HeroWindow';

export function SeasonEnd() {
  const c = useCareer();
  const end = c.seasonEnd!;
  const [pick, setPick] = useState('');
  const over = contractOver(c);
  const offer = c.offers.find((o) => o.id === pick) ?? (over ? c.offers[0] : undefined);
  const club = getClub(end.clubId);
  const champion = end.champion === end.clubId;
  const party = champion || end.awards.length > 0;
  const ready = useStage((s) => s.ready);
  const dress = offer?.clubId ?? end.clubId;
  useBackdrop({ view: 'vestiario', clubId: dress, spec: useHeroSpec(c.hero, dress), rest: party ? 'proud' : 'ready' });

  useEffect(() => {
    if (!ready || !party) return;
    useStage.getState().perform('celebrate', 3.6, c.hero.gear.celebration);
    sound.ui('nivel');
    // Só quando o cenário aparece
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [ready]);

  const s = end.stats;
  const zone = zoneOf(end.position);
  const next = end.season + 1;
  const begin = () => {
    useGame.getState().update((n) => startSeason(n));
    go('painel', true);
  };

  return (
    <main className="finale through">
      <section className="placa finale__sheet">
        <h1 className="display">Balanço de {end.season}</h1>
        <div className="finale__champion">
          <Icon name="trofeu" size={34} />
          <p className="grow"><small>Campeão brasileiro</small><b>{getClub(end.champion).name}</b></p>
          <Crest club={getClub(end.champion)} size={54} />
        </div>
        <p>{club.name} terminou em <b>{fmtOrdinal(end.position)}</b> lugar{champion ? ', com a taça.' : zone === 'queda' ? '. A federação cancelou o rebaixamento e o clube segue na primeira divisão.' : `: ${ZONES[zone].label.toLowerCase()}.`}</p>
        <Facts
          items={[
            ['Jogos', String(s.games)], ['Gols', String(s.goals)], ['Assistências', String(s.assists)],
            ['Nota média', s.games ? (s.ratingSum / s.games).toFixed(2).replace('.', ',') : 'sem nota'],
          ]}
        />
        {end.awards.length > 0 ? (
          <ul className="flashnews">{end.awards.map((a) => <li key={a}><Icon name="estrela" size={18} /> {a}</li>)}</ul>
        ) : <p className="muted form-hint">Nenhum prêmio desta vez. Ano que vem tem mais.</p>}
        <div className="scroll finale__table"><LeagueTable rows={computeTable(c.league)} mine={end.clubId} short /></div>
      </section>

      <HeroWindow label={heroName(c.hero)} className="finale__hero" />

      <aside className="finale__side">
        {c.offers.length > 0 && (
          <section className="placa placa--ink stack stack--tight">
            <h2 className="display sub">{over ? 'Seu contrato acabou' : plural(c.offers.length, 'proposta', 'propostas')}</h2>
            <p className="form-hint">{over ? `Escolha onde jogar em ${next}.` : 'Você pode ficar ou mudar de camisa.'}</p>
            <OfferList offers={c.offers} value={offer?.id ?? ''} onChange={setPick} />
          </section>
        )}
        {offer ? (
          <section className="placa finale__offer">
            <OfferSheet
              key={offer.id}
              offer={offer}
              onSigned={() => {
                sound.ui('nivel');
                go('painel', true);
              }}
              onGone={() => setPick('')}
            />
            {!over && <Button icon="voltar" onClick={() => setPick('')}>Voltar</Button>}
          </section>
        ) : (
          <Placa title={`Ficar no ${club.name}`} icon="camisa" className="stack">
            <p>Contrato até o fim de {c.contract!.until}. Elencos e calendário mudam, e todos começam do zero.</p>
            <Button variant="main" size="big" icon="play" wide sfx="confirma" onClick={begin}>Começar {next}</Button>
          </Placa>
        )}
      </aside>
    </main>
  );
}
