/** Interface durante os 90 minutos. */
import { useEffect, type CSSProperties } from 'react';
import { fmtOrdinal } from '../../core/format';
import { getClub } from '../../data/clubs';
import type { MatchTeam } from '../../match/director';
import type { MatchSession } from '../../match/session';
import { useSessionTick } from '../../store/session';
import { RatingBadge } from '../kit';
import { Crest } from '../pixel/Crest';
import { KitIcon } from '../pixel/KitIcon';
import { AimTimer, EnergyBar, Flash, HudButton, PlayTools, SoundButton } from './HudParts';
import { DrawLayer } from './DrawLayer';

/** Escudo do clube, ou a camisa quando o time é um combinado de treino. */
export function TeamBadge({ team, size }: { team: MatchTeam; size: number }) {
  return team.clubId ? <Crest club={getClub(team.clubId)} size={size} /> : <KitIcon kit={team.kit} size={size} />;
}

function Side({ team, right }: { team: MatchTeam; right?: boolean }) {
  const tone = team.clubId ? getClub(team.clubId).colors[0] : team.kit.shirt;
  return (
    <span className={`score__team ${right ? 'score__team--right' : ''}`} style={{ '--tone': tone } as CSSProperties}>
      <TeamBadge team={team} size={26} />
      <b>{team.short}</b>
    </span>
  );
}

export function MatchHud({ session, trial }: { session: MatchSession; trial?: boolean }) {
  useSessionTick(session);
  const d = session.director;
  const { mine, rival, heroHome } = session.config;
  const [home, away] = heroHome ? [mine, rival] : [rival, mine];
  const live = d.liveScore;
  const [hs, as] = heroHome ? live : [live[1], live[0]];
  const hero = d.heroProfile;
  const rolling = d.phase === 'jogo' || d.phase === 'corte' || d.phase === 'lance' || d.phase === 'gol';
  const added = d.added > 0 && d.minute > (d.half === 1 ? 45 : 90);
  const base = d.half === 1 ? 45 : 90;
  const clock = added ? `${base}+${Math.max(1, Math.ceil(d.minute - base))}` : `${Math.floor(d.minute)}`;

  useEffect(() => {
    const key = (e: KeyboardEvent) => {
      if (e.repeat || d.phase === 'intervalo' || d.phase === 'fim') return;
      if (e.key === 'Escape' || e.key.toLowerCase() === 'p') session.setPaused(!session.paused);
      // Com um botão em foco, a barra de espaço é dele
      if (e.key === ' ' && !session.paused && !(e.target as Element).closest?.('button, input')) {
        e.preventDefault();
        if (d.phase === 'abertura') d.skipIntro();
        else if (d.phase === 'jogo') {
          d.fast = !d.fast;
          session.notify();
        }
      }
    };
    window.addEventListener('keydown', key);
    return () => window.removeEventListener('keydown', key);
  }, [session, d]);

  return (
    <div className="hud">
      <DrawLayer session={session} />

      {rolling && (
        <header className="hud__top">
          <div className="score" role="group" aria-label={`${home.name} ${hs}, ${away.name} ${as}, ${clock} minutos`}>
            <Side team={home} />
            <span className="score__num" key={`h${hs}`}>{hs}</span>
            <span className="score__num" key={`a${as}`}>{as}</span>
            <Side team={away} right />
            <span className="score__clock">{clock}'</span>
          </div>
          <nav className="hud__buttons" aria-label="Controles da partida">
            {d.phase === 'jogo' && (
              <HudButton
                icon="rapido"
                label={d.fast ? 'Velocidade normal' : 'Acelerar'}
                on={d.fast}
                onClick={() => {
                  d.fast = !d.fast;
                  session.notify();
                }}
              />
            )}
            <SoundButton />
            <HudButton icon="pausa" label="Pausar" onClick={() => session.setPaused(true)} />
          </nav>
        </header>
      )}

      {d.phase === 'abertura' && (
        <button type="button" className="opening" onClick={() => d.skipIntro()}>
          <span className="opening__round">{trial ? 'Jogo-treino da peneira' : `${fmtOrdinal(session.config.round + 1)} rodada do Brasileirão`}</span>
          <span className="opening__teams">
            <span className="opening__team"><TeamBadge team={home} size={84} />{home.name}</span>
            <b>x</b>
            <span className="opening__team"><TeamBadge team={away} size={84} />{away.name}</span>
          </span>
          <span className="opening__place">{trial ? 'Campo da peneira' : `${getClub(home.clubId).stadium.name}, ${getClub(home.clubId).city}`}</span>
          <span className="opening__skip">Toque para começar</span>
        </button>
      )}

      {d.phase === 'lance' && d.play && (d.play.phase === 'intro' || d.play.phase === 'live' || d.play.phase === 'aim') && (
        <div className="moment">
          {d.play.touches <= 1 && <strong>{d.momentTitle}</strong>}
          <AimTimer session={session} />
          {d.play.touches <= 1 && <p>{d.momentTip}</p>}
        </div>
      )}
      {d.phase === 'corte' && <div className="wipe" aria-hidden>{Array.from({ length: 9 }, (_, i) => <i key={i} style={{ '--i': i } as CSSProperties} />)}</div>}

      {rolling && <Flash session={session} />}

      {rolling && (
        <footer className="hud__bottom">
          <div className="hero-card">
            <span className="hero-card__num">{hero.number}</span>
            <div>
              <b>{hero.name}</b>
              {d.heroOn ? <EnergyBar value={d.ratings.energy} /> : <small>{d.leftAt >= 0 ? 'Fora do jogo' : `No banco, entra aos ${d.enteredAt}'`}</small>}
            </div>
            {d.heroOn && <RatingBadge value={d.rating()} />}
          </div>
          <PlayTools session={session} />
          <ol className="ticker" aria-live="polite">
            {d.phase === 'jogo' && d.ticker.slice(0, 3).map((t) => (
              <li key={t.id} className={`ticker__${t.tone}`}><b>{t.minute}'</b> {t.text}</li>
            ))}
          </ol>
        </footer>
      )}
    </div>
  );
}
