/** Save do jogo: a carreira, o personagem em edição e a peneira em andamento. */
import { create } from 'zustand';
import { persist } from 'zustand/middleware';
import { Rng, randomSeed } from '../core/rng';
import type { Attributes } from '../data/attributes';
import type { DrillId } from '../match/drills';
import type { Difficulty } from '../match/ratings';
import { initialAttributes } from '../career/growth';
import { createCareer } from '../career/season';
import type { CareerState, HeroProfile } from '../career/types';

/** Ordem dos exercícios; o quinto é o jogo-treino. */
export const TRIAL_STEPS: (DrillId | 'jogo')[] = ['precisao', 'passe', 'finalizacao', 'visao', 'jogo'];

export interface TrialRun {
  seed: number;
  hero: HeroProfile;
  attrs: Attributes;
  difficulty: Difficulty;
  /** Notas já conquistadas, na ordem de TRIAL_STEPS. */
  drills: number[];
}

interface GameState {
  career: CareerState | null;
  /** Personagem em edição na tela de criação. */
  draft: HeroProfile | null;
  trial: TrialRun | null;
  setDraft(hero: HeroProfile): void;
  startTrial(hero: HeroProfile, difficulty: Difficulty): void;
  grade(value: number): void;
  /** Com as cinco notas na mão, a carreira nasce e as propostas aparecem. */
  finishTrial(): void;
  /** Altera uma cópia da carreira e salva. Devolve o que a função devolver. */
  update<T>(fn: (c: CareerState, rng: Rng) => T): T;
  erase(): void;
}

export const useGame = create<GameState>()(
  persist(
    (set, get) => ({
      career: null,
      draft: null,
      trial: null,
      setDraft: (draft) => set({ draft }),
      startTrial: (hero, difficulty) => set({ trial: { seed: randomSeed(), hero, difficulty, attrs: initialAttributes(hero), drills: [] } }),
      grade(value) {
        const { trial } = get();
        if (!trial || trial.drills.length >= TRIAL_STEPS.length) return;
        set({ trial: { ...trial, drills: [...trial.drills, Math.round(value * 10) / 10] } });
      },
      finishTrial() {
        const { trial } = get();
        if (!trial || trial.drills.length < TRIAL_STEPS.length) return;
        set({ career: createCareer(trial), trial: null, draft: null });
      },
      update(fn) {
        const { career } = get();
        if (!career) throw new Error('Nenhuma carreira em andamento');
        const next = structuredClone(career);
        const out = fn(next, new Rng(randomSeed()));
        set({ career: next });
        return out;
      },
      erase: () => set({ career: null, trial: null, draft: null }),
    }),
    {
      name: 'football-legends:carreira',
      version: 1,
      partialize: ({ career, draft, trial }) => ({ career, draft, trial }),
    },
  ),
);

/** Carreira atual. Só use em telas protegidas pela navegação. */
export function useCareer(): CareerState {
  const c = useGame((s) => s.career);
  if (!c) throw new Error('Tela de carreira aberta sem carreira');
  return c;
}
