/** O que a cena 3D mostra atrás da interface quando não há bola rolando. */
import { create } from 'zustand';
import type { CelebrationId } from '../data/appearance';
import type { AnimName } from '../three/character/Character';
import type { CharacterSpec } from '../three/character/body';

export type ViewKind = 'menu' | 'vestiario';
export type Zoom = 'corpo' | 'rosto' | 'pes' | 'costas';

/** Área da tela reservada para o personagem, em pixels. */
export interface Frame {
  x: number;
  y: number;
  w: number;
  h: number;
}

export interface Act {
  name: AnimName;
  /** Segundos até voltar à pose de descanso; 0 mantém. */
  dur: number;
  celebration?: CelebrationId;
  id: number;
}

interface StageState {
  view: ViewKind;
  spec: CharacterSpec | null;
  clubId: string | null;
  zoom: Zoom;
  frame: Frame | null;
  /** Pose de descanso. */
  rest: AnimName;
  act: Act | null;
  /** Rotação pedida pelo arraste, em radianos. */
  spin: number;
  /** Falso enquanto a cena nova está sendo montada. */
  ready: boolean;
  set(patch: Partial<Pick<StageState, 'view' | 'spec' | 'clubId' | 'zoom' | 'frame' | 'rest' | 'spin' | 'ready'>>): void;
  perform(name: AnimName, dur: number, celebration?: CelebrationId): void;
}

let actId = 0;

export const useStage = create<StageState>()((set) => ({
  view: 'menu',
  spec: null,
  clubId: null,
  zoom: 'corpo',
  frame: null,
  rest: 'proud',
  act: null,
  spin: 0,
  ready: false,
  set: (patch) => set(patch),
  perform: (name, dur, celebration) => set({ act: { name, dur, celebration, id: ++actId } }),
}));
