import { useMemo, useState } from 'react';
import { heroName } from '../../career/squads';
import type { HeroProfile } from '../../career/types';
import { Rng, randomSeed } from '../../core/rng';
import { DEFAULT_TRAINING_KIT, randomAppearance, randomGear } from '../../data/appearance';
import { CLUBS, getClub } from '../../data/clubs';
import { useGame } from '../../store/game';
import { go } from '../../store/nav';
import { ROUNDS } from '../../career/calendar';
import { Button, Modal } from '../kit';
import { Crest } from '../pixel/Crest';
import { useBackdrop, useHeroSpec } from '../shell/backdrop';
import { HeroWindow } from '../shell/HeroWindow';
import { HowTo } from '../shell/HowTo';

/** Atleta sorteado para a abertura enquanto não existe carreira. */
function guest(rng: Rng): HeroProfile {
  return {
    identity: { firstName: 'Atleta', lastName: 'Convidado', nickname: '', nationality: 'BR', age: 18, foot: 'direito', position: 'CA' },
    appearance: { ...randomAppearance(rng), hair: rng.pick(['blackpower', 'topete', 'dreads', 'moicano', 'cacheado', 'nago', 'coque']), eyes: 'padrao' },
    gear: { ...randomGear(rng), sleeves: 'curta', accessories: rng.chance(0.5) ? ['faixa'] : ['munhequeira'] }, number: rng.int(7, 11), trainingKit: DEFAULT_TRAINING_KIT,
  };
}

export function Menu() {
  const career = useGame((s) => s.career);
  const trial = useGame((s) => s.trial);
  const erase = useGame((s) => s.erase);
  const [ask, setAsk] = useState(false);
  const [help, setHelp] = useState(false);
  const demo = useMemo(() => {
    const rng = new Rng(randomSeed());
    return { hero: guest(rng), clubId: rng.pick(CLUBS.slice(0, 14)).id };
  }, []);

  const clubId = career?.contract?.clubId ?? demo.clubId;
  const hero = career?.contract ? career.hero : demo.hero;
  useBackdrop({ view: 'menu', clubId, spec: useHeroSpec(hero, clubId), rest: 'juggle' });

  const fresh = () => (career || trial ? setAsk(true) : go('criar'));
  const club = career?.contract ? getClub(career.contract.clubId) : null;

  return (
    <main className="menu through">
      <div className="menu__side">
        <h1 className="logo">
          <span>Football</span>
          <span>Legends</span>
        </h1>
        <p className="menu__tag">Do campinho da peneira ao topo do Brasileirão.</p>
        <nav className="menu__nav" aria-label="Menu principal">
          {club && career && (
            <button type="button" className="btn btn--main btn--big menu__resume" onClick={() => go('painel')}>
              <Crest club={club} size={44} />
              <span>
                Continuar
                <small>{heroName(career.hero)}, {club.name}, {career.league.round >= ROUNDS ? `fim de ${career.league.season}` : `${career.league.round + 1}ª rodada de ${career.league.season}`}</small>
              </span>
            </button>
          )}
          {career && !career.contract && <Button variant="main" size="big" icon="lapis" onClick={() => go('propostas')}>Ver propostas</Button>}
          {!career && trial && <Button variant="main" size="big" icon="apito" onClick={() => go('peneira')}>Continuar peneira</Button>}
          <Button variant={career || trial ? 'giz' : 'main'} size={career || trial ? undefined : 'big'} icon="bola" onClick={fresh}>Nova carreira</Button>
          <Button icon="ajuda" onClick={() => setHelp(true)}>Como jogar</Button>
          <Button icon="engrenagem" onClick={() => go('opcoes')}>Opções</Button>
        </nav>
        <p className="menu__note">Clubes, escudos e atletas são criações do jogo. Seu progresso fica salvo neste navegador.</p>
      </div>
      <HeroWindow label="Seu jogador fazendo embaixadinha" className="menu__hero" />

      {help && <HowTo onClose={() => setHelp(false)} />}
      {ask && (
        <Modal title="Começar do zero?" onClose={() => setAsk(false)}>
          <p>A carreira de {heroName(career?.hero ?? trial!.hero)} será apagada deste navegador. Não dá para desfazer.</p>
          <div className="row row--wrap modal__actions">
            <Button
              variant="danger"
              icon="lixo"
              onClick={() => {
                erase();
                go('criar');
              }}
            >
              Apagar e recomeçar
            </Button>
            <Button data-safe onClick={() => setAsk(false)}>Manter a carreira</Button>
          </div>
        </Modal>
      )}
    </main>
  );
}
