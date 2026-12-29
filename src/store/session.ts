/** Partida ou treino em andamento. O motor vive fora do React; aqui só guardamos a referência. */
import { useSyncExternalStore } from 'react';
import { create } from 'zustand';
import type { PitchSession } from '../match/session';
import type { Route } from './nav';
import { useStage } from './stage';

interface SessionState {
  session: PitchSession | null;
  /** Tela dona da sessão: ao sair dela, a sessão termina. */
  owner: Route | null;
  begin(session: PitchSession, owner: Route): void;
  end(): void;
}

export const useSession = create<SessionState>()((set, get) => ({
  session: null,
  owner: null,
  begin(session, owner) {
    useStage.getState().set({ ready: false });
    get().session?.dispose();
    set({ session, owner });
  },
  end() {
    const { session } = get();
    if (!session) return;
    useStage.getState().set({ ready: false });
    session.dispose();
    set({ session: null, owner: null });
  },
}));

/** Redesenha o componente quando a sessão avisa que mudou. */
export function useSessionTick(session: PitchSession): number {
  return useSyncExternalStore(session.subscribe, () => session.version);
}
