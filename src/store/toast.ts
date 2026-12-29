/** Avisos curtos no topo da tela. */
import { create } from 'zustand';
import type { IconName } from '../ui/pixel/Icon';

export interface Toast {
  id: number;
  text: string;
  icon: IconName;
}

let id = 0;
export const useToasts = create<{ list: Toast[] }>()(() => ({ list: [] }));

export function toast(text: string, icon: IconName = 'estrela') {
  const item = { id: ++id, text, icon };
  useToasts.setState((s) => ({ list: [...s.list, item].slice(-4) }));
  setTimeout(() => useToasts.setState((s) => ({ list: s.list.filter((t) => t !== item) })), 4200);
}
