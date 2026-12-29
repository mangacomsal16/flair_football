import { memo } from 'react';
import { CREST_H, CREST_W, crestGrid } from '../../art/crest';
import type { Club } from '../../data/clubs';

const cache = new Map<string, [string, string][]>();

/** Um <path> por cor, juntando pixels vizinhos. */
function layers(club: Club): [string, string][] {
  const key = `${club.id}${club.colors.join()}${Object.values(club.crest).join()}`;
  const hit = cache.get(key);
  if (hit) return hit;
  const paths = new Map<string, string>();
  crestGrid(club).forEach((row, y) => {
    let x = 0;
    while (x < CREST_W) {
      const col = row[x];
      let e = x + 1;
      while (e < CREST_W && row[e] === col) e++;
      if (col) paths.set(col, `${paths.get(col) ?? ''}M${x} ${y}h${e - x}v1h${x - e}z`);
      x = e;
    }
  });
  const out = [...paths];
  cache.set(key, out);
  return out;
}

export const Crest = memo(function Crest({ club, size = 40 }: { club: Club; size?: number }) {
  return (
    <svg className="crest" width={size} height={(size * CREST_H) / CREST_W} viewBox={`0 0 ${CREST_W} ${CREST_H}`} shapeRendering="crispEdges" role="img" aria-label={`Escudo do ${club.name}`}>
      {layers(club).map(([hex, d]) => <path key={hex} d={d} fill={hex} />)}
    </svg>
  );
});
