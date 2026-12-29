/** Peças do HUD compartilhadas entre partida e treinos. */
import { useEffect, useRef, type CSSProperties } from 'react';
import type { PitchSession } from '../../match/session';
import type { LoftMode } from '../../match/stroke';
import { sound } from '../../audio/sound';
import { useSettings } from '../../store/settings';
import { Icon, type IconName } from '../pixel/Icon';

export function HudButton({ icon, label, onClick, on }: { icon: IconName; label: string; onClick: () => void; on?: boolean }) {
  return (
    <button
      type="button"
      className="hud-btn"
      aria-label={label}
      title={label}
      aria-pressed={on}
      onClick={(e) => {
        sound.ui('toque');
        onClick();
        // Devolve o teclado ao jogo
        e.currentTarget.blur();
      }}
    >
      <Icon name={icon} size={20} />
    </button>
  );
}

export function SoundButton() {
  const muted = useSettings((s) => s.muted);
  const patch = useSettings((s) => s.patch);
  return <HudButton icon={muted ? 'mudo' : 'som'} label={muted ? 'Ligar som' : 'Desligar som'} onClick={() => patch({ muted: !muted })} />;
}

/** Texto grande dos acontecimentos: GOL, NA TRAVE, DESARME. */
export function Flash({ session }: { session: PitchSession }) {
  const f = session.flash;
  if (!f) return null;
  return (
    <div className={`flash flash--${f.tone}`} key={f.id} role="status">
      <span>{f.text}</span>
    </div>
  );
}

/** Tempo para decidir, em blocos que somem um a um. */
export function AimTimer({ session }: { session: PitchSession }) {
  const ref = useRef<HTMLDivElement>(null);
  useEffect(() => {
    let raf = 0;
    const loop = () => {
      raf = requestAnimationFrame(loop);
      const p = session.playable;
      const el = ref.current;
      if (!el) return;
      const on = !!p?.canDraw;
      el.classList.toggle('on', on);
      if (!on) return;
      const k = Math.max(0, p!.aimLeft / Math.max(0.01, p!.aimTotal));
      const lit = Math.ceil(k * el.children.length);
      el.classList.toggle('low', k < 0.32);
      [...el.children].forEach((c, i) => c.classList.toggle('on', i < lit));
    };
    raf = requestAnimationFrame(loop);
    return () => cancelAnimationFrame(raf);
  }, [session]);
  return (
    <div className="aim-timer" ref={ref} aria-hidden>
      {Array.from({ length: 18 }, (_, i) => <i key={i} />)}
    </div>
  );
}

const LOFTS: { id: LoftMode; label: string; key: string }[] = [
  { id: 'rasteira', label: 'Rasteira', key: 'A' },
  { id: 'auto', label: 'Automática', key: 'S' },
  { id: 'alta', label: 'Alta', key: 'D' },
];

/** Ferramentas do lance: bola ou corrida, e altura do passe. */
export function PlayTools({ session }: { session: PitchSession }) {
  const p = session.playable;
  const on = !!p?.canDraw && !session.paused;
  useEffect(() => {
    const key = (e: KeyboardEvent) => {
      if (e.repeat || session.paused || (e.target as HTMLElement).tagName === 'INPUT') return;
      const k = e.key.toLowerCase();
      if (k === 'q') session.setMode('bola');
      else if (k === 'e') session.setMode('corrida');
      else {
        const loft = LOFTS.find((l) => l.key.toLowerCase() === k);
        if (loft) session.setLoft(loft.id);
      }
    };
    window.addEventListener('keydown', key);
    return () => window.removeEventListener('keydown', key);
  }, [session]);
  if (!on) return null;
  const { mode, loft } = session;
  const both = p.allowKick && p.allowRun;
  return (
    <div className="tools">
      {both && (
        <div className="tools__group" role="group" aria-label="O que desenhar">
          <button type="button" aria-pressed={mode === 'bola'} onClick={() => session.setMode('bola')}>
            <Icon name="bola" size={18} />
            {p.allowShot && p.allowPass ? 'Tocar ou chutar' : p.allowShot ? 'Chutar' : 'Tocar'}
          </button>
          <button type="button" aria-pressed={mode === 'corrida'} onClick={() => session.setMode('corrida')}>
            <Icon name="chuteira" size={18} />
            Conduzir
          </button>
        </div>
      )}
      {p.allowPass && mode === 'bola' && !p.headerAim && (
        <div className="tools__group" role="group" aria-label="Altura do passe">
          {LOFTS.map((l) => (
            <button key={l.id} type="button" aria-pressed={loft === l.id} onClick={() => session.setLoft(l.id)}>{l.label}</button>
          ))}
        </div>
      )}
      {!p.allowKick && <p className="tools__note">Desenhe sua corrida</p>}
    </div>
  );
}

export function EnergyBar({ value }: { value: number }) {
  const tone = value > 55 ? '#4be07a' : value > 28 ? '#ffcf24' : '#ff5a3c';
  const lit = Math.ceil((value / 100) * 14);
  return (
    <div className="energy" role="meter" aria-label="Energia" aria-valuenow={Math.round(value)} aria-valuemin={0} aria-valuemax={100} style={{ '--tone': tone } as CSSProperties}>
      <Icon name="raio" size={14} />
      <span className="blocks">{Array.from({ length: 14 }, (_, i) => <i key={i} className={i < lit ? 'on' : ''} />)}</span>
    </div>
  );
}
