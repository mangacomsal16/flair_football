/** Moldura das telas de carreira: barra do clube, abas e situação do atleta. */
import { useEffect, type ReactNode } from 'react';
import { ROUNDS } from '../../career/calendar';
import { fmtMoney, plural } from '../../core/format';
import { getClub } from '../../data/clubs';
import { sound } from '../../audio/sound';
import { useCareer, useGame } from '../../store/game';
import { go, useNav, type Route } from '../../store/nav';
import type { Zoom } from '../../store/stage';
import { toast } from '../../store/toast';
import type { AnimName } from '../../three/character/Character';
import { Crest } from '../pixel/Crest';
import { Icon, type IconName } from '../pixel/Icon';
import { useBackdrop, useHeroSpec } from '../shell/backdrop';

const TABS: { route: Route; label: string; short?: string; icon: IconName }[] = [
  { route: 'painel', label: 'Painel', icon: 'casa' },
  { route: 'jogador', label: 'Meu jogador', short: 'Jogador', icon: 'camisa' },
  { route: 'treino', label: 'Treino', icon: 'peso' },
  { route: 'calendario', label: 'Calendário', short: 'Jogos', icon: 'calendario' },
  { route: 'tabela', label: 'Tabela', icon: 'trofeu' },
  { route: 'estatisticas', label: 'Estatísticas', short: 'Dados', icon: 'grafico' },
  { route: 'mercado', label: 'Mercado', icon: 'troca' },
];

export function CareerFrame({ children, className = '', rest = 'proud', zoom }: { children: ReactNode; className?: string; rest?: AnimName; zoom?: Zoom }) {
  const c = useCareer();
  const route = useNav((s) => s.route);
  const club = getClub(c.contract!.clubId);
  useBackdrop({ view: 'vestiario', clubId: club.id, spec: useHeroSpec(c.hero, club.id), rest, zoom });

  useEffect(() => {
    if (!c.alerts.length) return;
    c.alerts.slice(-4).forEach((a) => toast(a, 'jornal'));
    useGame.getState().update((next) => {
      next.alerts = [];
    });
  }, [c.alerts]);

  const badge: Partial<Record<Route, [number, string]>> = {
    jogador: [c.points, `${plural(c.points, 'ponto', 'pontos')} para usar`],
    mercado: [c.offers.length, plural(c.offers.length, 'proposta', 'propostas')],
  };

  return (
    <div className="career through">
      <header className="bar">
        <button type="button" className="bar__club" onClick={() => go('painel')} aria-label={`${club.name}: ir ao painel`}>
          <Crest club={club} size={42} />
          <span>
            <b>{club.name}</b>
            <small>{c.league.round >= ROUNDS ? `Fim de ${c.league.season}` : `${c.league.round + 1}ª rodada, ${c.league.season}`}</small>
          </span>
        </button>
        <nav className="bar__nav" aria-label="Carreira">
          {TABS.map((t) => {
            const [count, text] = badge[t.route] ?? [0, ''];
            return (
              <button
                key={t.route}
                type="button"
                className="bar__tab"
                aria-current={route === t.route ? 'page' : undefined}
                onClick={() => {
                  sound.ui('toque');
                  go(t.route);
                }}
              >
                <Icon name={t.icon} size={20} />
                <span className={t.short ? 'bar__long' : ''}>{t.label}</span>
                {t.short && <span className="bar__short" aria-hidden>{t.short}</span>}
                {count > 0 && <em aria-label={text} title={text}>{count}</em>}
              </button>
            );
          })}
        </nav>
        <ul className="bar__state">
          <li title="Dinheiro"><Icon name="moeda" size={16} label="Dinheiro" />{fmtMoney(c.money)}</li>
          <li title="Energia"><Icon name="raio" size={16} label="Energia" />{Math.round(c.energy)}%</li>
          <li title="Moral"><Icon name="coracao" size={16} label="Moral" />{Math.round(c.morale)}</li>
        </ul>
        <button type="button" className="bar__gear" aria-label="Opções" title="Opções" onClick={() => go('opcoes')}><Icon name="engrenagem" size={22} /></button>
      </header>
      <main className={`career__body through ${className}`}>{children}</main>
    </div>
  );
}
