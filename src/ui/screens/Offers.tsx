/** Propostas de contratação depois da peneira. O personagem veste a camisa de cada clube. */
import { useState } from 'react';
import { heroName } from '../../career/squads';
import { fmtRating, plural } from '../../core/format';
import { getClub } from '../../data/clubs';
import { useCareer } from '../../store/game';
import { go } from '../../store/nav';
import { useStage } from '../../store/stage';
import { toast } from '../../store/toast';
import { sound } from '../../audio/sound';
import { OfferList, OfferSheet } from '../career/OfferSheet';
import { useBackdrop, useHeroSpec } from '../shell/backdrop';
import { HeroWindow } from '../shell/HeroWindow';

export function Offers() {
  const c = useCareer();
  const [pick, setPick] = useState(c.offers[0]?.id ?? '');
  const offer = c.offers.find((o) => o.id === pick) ?? c.offers[0];
  const clubId = offer?.clubId ?? c.contract?.clubId ?? null;
  useBackdrop({ view: 'vestiario', clubId, spec: useHeroSpec(c.hero, clubId), rest: 'proud' });
  if (!offer) return null;

  return (
    <main className="deals through">
      <section className="placa placa--ink deals__list">
        <h1 className="display">{plural(c.offers.length, 'proposta', 'propostas')} na mesa</h1>
        <p>Sua nota na peneira foi {fmtRating(c.trial.final)}. Escolha onde {heroName(c.hero)} vai começar.</p>
        <OfferList offers={c.offers} value={offer.id} onChange={setPick} />
      </section>
      <HeroWindow label={`Você com a camisa do ${getClub(offer.clubId).name}`} className="deals__hero" />
      <section className="placa deals__sheet">
        <OfferSheet
          key={offer.id}
          offer={offer}
          onSigned={() => {
            toast(`Bem-vindo ao ${getClub(offer.clubId).name}!`, 'camisa');
            sound.ui('nivel');
            go('painel', true);
            useStage.getState().perform('celebrate', 3.4, c.hero.gear.celebration);
          }}
          onGone={() => setPick('')}
        />
      </section>
    </main>
  );
}
