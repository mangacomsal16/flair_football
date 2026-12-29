import { memo } from 'react';
import { getNation } from '../../data/nations';

const W = 15;
const H = 10;

export const Flag = memo(function Flag({ id, size = 24 }: { id: string; size?: number }) {
  const n = getNation(id);
  const [dir, ...bands] = n.bands;
  const total = bands.reduce((s, [, w]) => s + w, 0);
  const span = dir === 'h' ? H : W;
  let at = 0;
  const m = n.mark;
  return (
    <svg className="flag" width={size} height={(size * H) / W} viewBox={`0 0 ${W} ${H}`} shapeRendering="crispEdges" role="img" aria-label={n.name}>
      {bands.map(([hex, w], i) => {
        const from = Math.round((at / total) * span);
        at += w;
        const to = Math.round((at / total) * span);
        return dir === 'h'
          ? <rect key={i} x="0" y={from} width={W} height={to - from} fill={hex} />
          : <rect key={i} x={from} y="0" width={to - from} height={H} fill={hex} />;
      })}
      {m?.kind === 'losango' && (
        <>
          {[0, 1, 2, 3, 4, 5, 6, 7].map((i) => {
            const half = 1.5 + (i < 4 ? i : 7 - i) * 1.4;
            return <rect key={i} x={Math.round(W / 2 - half)} y={1 + i} width={Math.round(half * 2)} height="1" fill={m.hex} />;
          })}
          <rect x="6" y="3" width="3" height="4" fill={m.hex2} />
          <rect x="5" y="4" width="5" height="2" fill={m.hex2} />
          <rect x="6" y="4" width="3" height="1" fill="#f6f6f2" />
        </>
      )}
      {m?.kind === 'disco' && (
        <>
          <rect x="6" y="2" width="3" height="6" fill={m.hex} />
          <rect x="5" y="3" width="5" height="4" fill={m.hex} />
        </>
      )}
      {m?.kind === 'sol' && <rect x={dir === 'v' ? 5 : 6} y="4" width="3" height="2" fill={m.hex} />}
      {m?.kind === 'canto' && (
        <>
          <rect x="0" y="0" width="5" height="5" fill={m.hex} />
          <rect x="2" y="2" width="2" height="1" fill={m.hex2} />
          <rect x="2" y="1" width="1" height="3" fill={m.hex2} />
        </>
      )}
      {m?.kind === 'triangulo' && [0, 1, 2, 3, 4].map((i) => (
        <g key={i} fill={m.hex}>
          <rect x="0" y={i} width={i + 1} height="1" />
          <rect x="0" y={9 - i} width={i + 1} height="1" />
        </g>
      ))}
    </svg>
  );
});
