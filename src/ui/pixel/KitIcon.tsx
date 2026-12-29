/** Uniforme em miniatura, usando a mesma pintura dos personagens 3D. */
import { memo, useMemo } from 'react';
import type { Kit } from '../../data/clubs';
import { shirtPixel } from '../../three/character/texture';
import { tint } from '../../three/voxel/MeshBuilder';

const SHAPE = [
  '....##....##....',
  '..#####..#####..',
  '.##############.',
  '################',
  '################',
  '####.######.####',
  '.##..######..##.',
  '.....######.....',
  '.....######.....',
  '.....######.....',
  '.....######.....',
  '.....######.....',
];

export const KitIcon = memo(function KitIcon({ kit, size = 44, shorts = true }: { kit: Kit; size?: number; shorts?: boolean }) {
  const cells = useMemo(() => {
    const out: { x: number; y: number; c: string }[] = [];
    SHAPE.forEach((row, y) => [...row].forEach((ch, x) => {
      if (ch !== '#') return;
      const sleeve = x < 5 || x > 10;
      const body = shirtPixel(kit, 'front', (x - 4) * 1.5, y * 1.35, 12);
      out.push({ x, y, c: sleeve ? tint(kit.sleeves, x < 5 ? 0 : -0.1) : tint(body, x > 9 ? -0.08 : 0) });
    }));
    if (shorts) {
      for (let y = 12; y < 17; y++) for (let x = 5; x < 11; x++) if (y < 14 || x < 7 || x > 8) out.push({ x, y, c: tint(kit.shorts, x > 8 ? -0.12 : 0) });
    }
    return out;
  }, [kit, shorts]);
  const h = shorts ? 17 : 12;
  return (
    <svg width={size} height={(size * h) / 16} viewBox={`0 0 16 ${h}`} shapeRendering="crispEdges" aria-hidden>
      {cells.map((c) => <rect key={`${c.x}-${c.y}`} x={c.x} y={c.y} width="1.02" height="1.02" fill={c.c} />)}
    </svg>
  );
});
