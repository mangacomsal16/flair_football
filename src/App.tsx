import { useEffect, type ComponentType } from 'react';
import { sound } from './audio/sound';
import { Stage } from './scene/Stage';
import { useGame } from './store/game';
import { useNav, type Route } from './store/nav';
import { useSession } from './store/session';
import { useSettings } from './store/settings';
import { Calendar } from './ui/screens/Calendar';
import { Create } from './ui/screens/Create';
import { Evaluation } from './ui/screens/Evaluation';
import { Home } from './ui/screens/Home';
import { Market } from './ui/screens/Market';
import { Match } from './ui/screens/Match';
import { Menu } from './ui/screens/Menu';
import { Offers } from './ui/screens/Offers';
import { Options } from './ui/screens/Options';
import { Player } from './ui/screens/Player';
import { Result } from './ui/screens/Result';
import { SeasonEnd } from './ui/screens/SeasonEnd';
import { Standings } from './ui/screens/Standings';
import { Stats } from './ui/screens/Stats';
import { Training } from './ui/screens/Training';
import { Trial } from './ui/screens/Trial';
import { Crash } from './ui/shell/Crash';
import { Curtain } from './ui/shell/Curtain';
import { useClubTheme } from './ui/shell/theme';
import { Toasts } from './ui/shell/Toasts';

/** Cada rota é um componente. Para criar uma tela, registre a rota em store/nav e o componente aqui. */
const SCREENS: Record<Route, ComponentType> = {
  menu: Menu,
  criar: Create,
  peneira: Trial,
  avaliacao: Evaluation,
  propostas: Offers,
  painel: Home,
  jogador: Player,
  treino: Training,
  calendario: Calendar,
  tabela: Standings,
  estatisticas: Stats,
  mercado: Market,
  partida: Match,
  resultado: Result,
  temporada: SeasonEnd,
  opcoes: Options,
};

/** Impede telas sem dados: devolve a rota que faz sentido no estado atual. */
function guard(route: Route, hasSession: boolean): Route {
  const { career, trial } = useGame.getState();
  const signed = !!career?.contract;
  switch (route) {
    case 'menu':
    case 'criar':
    case 'opcoes':
      return route;
    case 'peneira':
      return trial ? route : 'menu';
    case 'avaliacao':
    case 'propostas':
      return career && !signed ? route : signed ? 'painel' : 'menu';
    case 'partida':
      return hasSession ? route : signed ? 'painel' : 'menu';
    case 'resultado':
      return signed && career.lastReport ? route : signed ? 'painel' : 'menu';
    case 'temporada':
      return signed && career.seasonEnd ? route : signed ? 'painel' : 'menu';
    default:
      return signed ? route : career ? 'propostas' : 'menu';
  }
}

/** O navegador só libera áudio depois do primeiro toque. */
function useSoundGate() {
  useEffect(() => {
    const unlock = () => sound.unlock();
    window.addEventListener('pointerdown', unlock);
    window.addEventListener('keydown', unlock);
    const hidden = () => {
      sound.suspend(document.hidden);
      if (document.hidden) useSession.getState().session?.setPaused(true);
    };
    document.addEventListener('visibilitychange', hidden);
    return () => {
      window.removeEventListener('pointerdown', unlock);
      window.removeEventListener('keydown', unlock);
      document.removeEventListener('visibilitychange', hidden);
    };
  }, []);
}

export function App() {
  const wanted = useNav((s) => s.route);
  const session = useSession((s) => s.session);
  const owner = useSession((s) => s.owner);
  const clubId = useGame((s) => s.career?.contract?.clubId ?? null);
  // Assina o que muda a permissão das telas
  useGame((s) => `${!!s.career}${!!s.trial}${!!s.career?.seasonEnd}`);
  useSettings((s) => s.clubNames);
  useSoundGate();
  useClubTheme(clubId);

  const route = guard(wanted, !!session);
  useEffect(() => {
    if (route !== wanted) useNav.getState().go(route, true);
    if (owner && owner !== route) useSession.getState().end();
  }, [route, wanted, owner]);

  const Screen = SCREENS[route];
  return (
    <Crash>
      <Stage />
      <div className="app">
        <Screen key={route} />
        <Curtain />
        <Toasts />
      </div>
    </Crash>
  );
}
