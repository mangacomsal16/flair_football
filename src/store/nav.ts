/** Navegação entre telas, espelhada no endereço para o botão voltar funcionar. */
import { create } from 'zustand';
import { useSession } from './session';

export const ROUTES = [
  'menu', 'criar', 'peneira', 'avaliacao', 'propostas', 'painel', 'jogador', 'treino', 'calendario', 'tabela',
  'estatisticas', 'mercado', 'partida', 'resultado', 'temporada', 'opcoes',
] as const;
export type Route = (typeof ROUTES)[number];

const fromHash = (): Route => {
  const id = location.hash.replace(/^#\/?/, '');
  return (ROUTES as readonly string[]).includes(id) ? (id as Route) : 'menu';
};

interface NavState {
  route: Route;
  /** Tela anterior, usada pelo botão voltar das telas avulsas. */
  from: Route;
  go(route: Route, replace?: boolean): void;
}

export const useNav = create<NavState>()((set, get) => ({
  route: fromHash(),
  from: 'menu',
  go(route, replace) {
    const { route: now } = get();
    if (route === now) return;
    history[replace ? 'replaceState' : 'pushState'](null, '', `#/${route}`);
    set({ route, from: now });
  },
}));

window.addEventListener('popstate', () => {
  const route = fromHash();
  const { route: now } = useNav.getState();
  const { session } = useSession.getState();
  // No meio de um jogo, voltar apenas pausa: sair é decisão do menu de pausa
  if (session && route !== now) {
    history.pushState(null, '', `#/${now}`);
    session.setPaused(true);
    return;
  }
  if (route !== now) useNav.setState({ route, from: now });
});

export const go = (route: Route, replace?: boolean) => useNav.getState().go(route, replace);
