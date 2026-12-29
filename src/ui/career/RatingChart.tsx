/** Nota por partida ao longo da temporada. A tabela "Jogo a jogo" traz os mesmos dados. */
import { useLayoutEffect, useRef, useState, type CSSProperties, type KeyboardEvent, type PointerEvent } from 'react';
import type { MatchLog } from '../../career/types';
import { fmtRating, plural } from '../../core/format';
import { clamp } from '../../core/math';
import { getClub } from '../../data/clubs';

const H = 210;
const PAD = { l: 30, r: 44, t: 14, b: 26 };
const [LOW, HIGH] = [3, 10];
const TICKS = [4, 6, 8, 10];
const TARGET = 7;

export function RatingChart({ log }: { log: MatchLog[] }) {
  const games = log.filter((l) => l.minutes > 0);
  const box = useRef<HTMLDivElement>(null);
  const [width, setWidth] = useState(640);
  const [at, setAt] = useState<number | null>(null);

  useLayoutEffect(() => {
    const seen = new ResizeObserver(([e]) => setWidth(Math.max(240, e.contentRect.width)));
    seen.observe(box.current!);
    return () => seen.disconnect();
  }, []);

  const last = Math.max(9, games[games.length - 1]?.round ?? 0);
  const x = (round: number) => PAD.l + (round / last) * (width - PAD.l - PAD.r);
  const y = (v: number) => PAD.t + (1 - (v - LOW) / (HIGH - LOW)) * (H - PAD.t - PAD.b);
  const active = at === null ? null : games[at];
  const end = games[games.length - 1];
  const rounds = Array.from({ length: last + 1 }, (_, i) => i).filter((i) => i === 0 || (i + 1) % 5 === 0);

  /** O balão fica ao lado do ponto, na metade com espaço livre, sem tapar a linha. */
  const tipAt = (g: MatchLog): CSSProperties => {
    const px = x(g.round);
    return { top: clamp(y(g.rating) - 36, 0, H - 96), ...(px < width / 2 ? { left: px + 14 } : { right: width - px + 14 }) };
  };

  const point = (e: PointerEvent) => {
    const px = e.clientX - e.currentTarget.getBoundingClientRect().left;
    let best = 0;
    games.forEach((g, i) => {
      if (Math.abs(x(g.round) - px) < Math.abs(x(games[best].round) - px)) best = i;
    });
    setAt(best);
  };
  const key = (e: KeyboardEvent) => {
    const step = e.key === 'ArrowLeft' ? -1 : e.key === 'ArrowRight' ? 1 : 0;
    if (!step) return;
    e.preventDefault();
    setAt(clamp((at ?? games.length) + step, 0, games.length - 1));
  };

  return (
    <div className="chart" ref={box}>
      {games.length === 0 ? <p className="empty">O gráfico começa na sua primeira partida.</p> : (
        <svg
          width={width}
          height={H}
          role="img"
          aria-label={`Nota por partida, de ${fmtRating(Math.min(...games.map((g) => g.rating)))} a ${fmtRating(Math.max(...games.map((g) => g.rating)))}. Use as setas para percorrer.`}
          tabIndex={0}
          onPointerMove={point}
          onPointerDown={point}
          onPointerLeave={() => setAt(null)}
          onFocus={() => setAt((v) => v ?? games.length - 1)}
          onBlur={() => setAt(null)}
          onKeyDown={key}
        >
          {TICKS.map((t) => (
            <g key={t}>
              <line className="chart__grid" x1={PAD.l} x2={width - PAD.r} y1={y(t)} y2={y(t)} />
              <text className="chart__tick" x={PAD.l - 8} y={y(t) + 4} textAnchor="end">{t}</text>
            </g>
          ))}
          {rounds.map((r) => <text key={r} className="chart__tick" x={x(r)} y={H - 6} textAnchor="middle">{r + 1}ª</text>)}
          <line className="chart__target" x1={PAD.l} x2={width - PAD.r} y1={y(TARGET)} y2={y(TARGET)} />
          <text className="chart__name" x={PAD.l + 6} y={y(TARGET) - 6}>Meta 7,0</text>
          {active && <line className="chart__cross" x1={x(active.round)} x2={x(active.round)} y1={PAD.t} y2={H - PAD.b} />}
          <polyline className="chart__line" points={games.map((g) => `${x(g.round)},${y(g.rating)}`).join(' ')} />
          {games.map((g) => {
            const s = g === active ? 6 : 4;
            return <rect key={g.round} className="chart__dot" x={x(g.round) - s} y={y(g.rating) - s} width={s * 2} height={s * 2} />;
          })}
          <text className="chart__end" x={x(end.round) + 10} y={y(end.rating) + 5}>{fmtRating(end.rating)}</text>
        </svg>
      )}
      {active && (
        <div className="chart__tip" style={tipAt(active)} role="status">
          <b>{fmtRating(active.rating)}</b>
          <span>{active.round + 1}ª rodada, {active.score[0]} x {active.score[1]} {active.home ? 'contra' : 'fora, contra'} {getClub(active.rival).name}</span>
          <span>{plural(active.goals, 'gol', 'gols')}, {plural(active.assists, 'assistência', 'assistências')}, {active.minutes} min</span>
        </div>
      )}
    </div>
  );
}
