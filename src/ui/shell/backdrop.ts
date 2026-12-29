/** Liga uma tela ao cenário 3D: qual lugar, qual clube, qual roupa e qual pose. */
import { useLayoutEffect, useMemo } from 'react';
import type { HeroProfile } from '../../career/types';
import { getClub, type Kit } from '../../data/clubs';
import type { AnimName } from '../../three/character/Character';
import type { CharacterSpec } from '../../three/character/body';
import { useStage, type ViewKind, type Zoom } from '../../store/stage';

interface Backdrop {
  view: ViewKind;
  clubId?: string | null;
  spec?: CharacterSpec | null;
  rest?: AnimName;
  zoom?: Zoom;
}

export function useBackdrop({ view, clubId = null, spec = null, rest = 'proud', zoom = 'corpo' }: Backdrop) {
  useLayoutEffect(() => {
    const s = useStage.getState();
    // Trocar de cenário fecha a cortina no mesmo quadro
    s.set({ view, clubId, spec, rest, ...(s.view !== view ? { ready: false } : null) });
  }, [view, clubId, spec, rest]);
  useLayoutEffect(() => {
    useStage.getState().set({ zoom });
  }, [zoom]);
  useLayoutEffect(() => {
    useStage.getState().set({ spin: 0 });
  }, []);
}

/** Boneco do jogador vestido com um uniforme. Sem clube, usa a roupa de treino. */
export function useHeroSpec(hero: HeroProfile | null, clubId: string | null, worn?: Kit): CharacterSpec | null {
  return useMemo(() => {
    if (!hero) return null;
    const club = clubId ? getClub(clubId) : null;
    const kit = worn ?? club?.home ?? hero.trainingKit;
    return { appearance: hero.appearance, gear: hero.gear, kit, number: hero.number, crest: club?.colors };
  }, [hero, clubId, worn]);
}
