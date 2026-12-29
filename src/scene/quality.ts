export type QualityId = 'baixa' | 'media' | 'alta';

export interface QualityPreset {
  label: string;
  hint: string;
  /** Limite de densidade de pixels. */
  dpr: number;
  /** Lado do mapa de sombras; 0 desliga. */
  shadow: number;
  /** Densidade de torcida e partículas. */
  crowd: number;
}

export const QUALITY: Record<QualityId, QualityPreset> = {
  baixa: { label: 'Leve', hint: 'Para celulares e notebooks simples.', dpr: 1, shadow: 1024, crowd: 0.4 },
  media: { label: 'Equilibrada', hint: 'Boa imagem com folga de desempenho.', dpr: 1.35, shadow: 2048, crowd: 0.75 },
  alta: { label: 'Completa', hint: 'Torcida cheia e imagem mais nítida.', dpr: 2, shadow: 2048, crowd: 1 },
};

/** Palpite inicial: tela de toque pequena começa no modo leve. */
export function guessQuality(): QualityId {
  const touch = matchMedia('(pointer: coarse)').matches;
  if (touch && Math.min(screen.width, screen.height) < 500) return 'baixa';
  return (navigator.hardwareConcurrency ?? 4) >= 8 ? 'alta' : 'media';
}
