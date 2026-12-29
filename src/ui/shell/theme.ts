/** Pinta a interface com as cores do clube atual. */
import { useLayoutEffect } from 'react';
import { getClub } from '../../data/clubs';
import { tint } from '../../three/voxel/MeshBuilder';

const lum = (hex: string) => {
  const n = parseInt(hex.slice(1), 16);
  const c = [(n >> 16) & 255, (n >> 8) & 255, n & 255].map((v) => {
    const s = v / 255;
    return s <= 0.03928 ? s / 12.92 : ((s + 0.055) / 1.055) ** 2.4;
  });
  return 0.2126 * c[0] + 0.7152 * c[1] + 0.0722 * c[2];
};

const contrast = (a: string, b: string) => {
  const [x, y] = [lum(a), lum(b)].sort((p, q) => q - p);
  return (x + 0.05) / (y + 0.05);
};

/** Tinta legível sobre uma cor de fundo. */
export const inkOn = (hex: string) => (contrast(hex, '#f4f1e4') >= contrast(hex, '#10241c') ? '#f4f1e4' : '#10241c');

/** Cor principal do clube, escapando de tons quase brancos ou quase iguais ao painel. */
export function clubFace(clubId: string): string {
  const { colors } = getClub(clubId);
  return colors.find((c) => contrast(c, '#f4f1e4') > 1.8) ?? colors[0];
}

export const clubVars = (clubId: string) => {
  const face = clubFace(clubId);
  return { '--club': face, '--club-2': tint(face, -0.32), '--club-ink': inkOn(face) };
};

export function useClubTheme(clubId: string | null) {
  useLayoutEffect(() => {
    if (!clubId) return;
    const root = document.documentElement.style;
    const vars = Object.entries(clubVars(clubId));
    for (const [k, v] of vars) root.setProperty(k, v);
    return () => vars.forEach(([k]) => root.removeProperty(k));
  }, [clubId]);
}
