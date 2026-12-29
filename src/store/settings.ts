/** Preferências do aparelho, separadas do save da carreira. */
import { create } from 'zustand';
import { persist } from 'zustand/middleware';
import { sound } from '../audio/sound';
import { setClubOverrides, type ClubOverrides } from '../data/clubs';
import { guessQuality, type QualityId } from '../scene/quality';

export interface Settings {
  volume: number;
  muted: boolean;
  quality: QualityId;
  /** Nomes de clubes trocados pelo usuário. */
  clubNames: ClubOverrides;
  /** Dicas já vistas. */
  seen: string[];
}

interface SettingsState extends Settings {
  patch(p: Partial<Settings>): void;
  see(id: string): void;
}

export const useSettings = create<SettingsState>()(
  persist(
    (set, get) => ({
      volume: 0.7,
      muted: false,
      quality: guessQuality(),
      clubNames: {},
      seen: [],
      patch(p) {
        set(p);
        apply(get());
      },
      see(id) {
        if (!get().seen.includes(id)) set({ seen: [...get().seen, id] });
      },
    }),
    {
      name: 'football-legends:ajustes',
      version: 1,
      partialize: ({ volume, muted, quality, clubNames, seen }) => ({ volume, muted, quality, clubNames, seen }),
      onRehydrateStorage: () => (state) => state && apply(state),
    },
  ),
);

function apply(s: Settings) {
  sound.configure(s.volume, s.muted);
  setClubOverrides(s.clubNames);
}
