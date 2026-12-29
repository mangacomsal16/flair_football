/** Única ponte entre atributos (0-100) e jogabilidade. Ajustes de equilíbrio ficam todos aqui. */
import { clamp, clamp01, lerp, sigmoid } from '../core/math';
import type { AttrKey, Attributes } from '../data/attributes';

export type Foot = 'direito' | 'esquerdo';
export type Difficulty = 'facil' | 'normal' | 'dificil';

export interface DifficultyMeta {
  label: string;
  hint: string;
  /** Tempo de decisão, erro do jogador e qualidade dos adversários. */
  time: number;
  error: number;
  rival: number;
}

export const DIFFICULTY: Record<Difficulty, DifficultyMeta> = {
  facil: { label: 'Fácil', hint: 'Mais tempo para desenhar e goleiros mais lentos.', time: 1.35, error: 0.72, rival: -0.12 },
  normal: { label: 'Normal', hint: 'O equilíbrio pensado para a carreira.', time: 1, error: 1, rival: 0 },
  dificil: { label: 'Difícil', hint: 'Pouco tempo, defesas atentas e goleiros inspirados.', time: 0.78, error: 1.15, rival: 0.12 },
};

/** Curva de crescimento: ganhos maiores no começo, refino no fim. */
const grow = (a: number, b: number, skill: number) => lerp(a, b, clamp01(skill) ** 0.85);

export class HeroRatings {
  /** Energia 0-100, cai durante a partida. */
  energy = 100;

  constructor(
    readonly attrs: Attributes,
    readonly foot: Foot,
    readonly morale: number,
    readonly difficulty: Difficulty,
  ) {}

  private get diff() {
    return DIFFICULTY[this.difficulty];
  }

  /** Atributo efetivo de 0 a 1, com cansaço e moral. */
  eff(key: AttrKey): number {
    const fatigue = 0.82 + 0.18 * (this.energy / 100);
    return clamp((this.attrs[key] * fatigue + (this.morale - 50) * 0.06) / 100, 0.02, 0.99);
  }

  /* ---------- Decisão ---------- */

  /** Segundos reais para desenhar. */
  aimTime(): number {
    return (5.4 + 4.6 * this.eff('visao')) * this.diff.time;
  }

  /** Velocidade do mundo enquanto o jogador pensa. */
  slowmo(): number {
    return lerp(0.13, 0.045, this.eff('visao'));
  }

  /** Quantos companheiros recebem o anel que mostra se estão livres. */
  readableMates(): number {
    const v = this.eff('visao');
    return v < 0.35 ? 1 : v < 0.5 ? 2 : v < 0.68 ? 3 : 6;
  }

  /** Metros extras de folga ao receber a bola. */
  freedom(): number {
    return lerp(0, 2.2, this.eff('posicionamento'));
  }

  /* ---------- Chute ---------- */

  /** Desvio padrão do chute no plano do gol, em metros. */
  shotSigma(dist: number, pressure: number, power: number, chip: boolean, natural: boolean): number {
    const skill = this.eff('finalizacao') * 0.55 + this.eff('precisao') * 0.45;
    let s = grow(1.15, 0.16, skill);
    s *= clamp(dist / 18, 0.5, 2.2);
    s *= 1 + pressure * lerp(0.5, 0.18, this.eff('controle'));
    s *= lerp(0.84, 1.36, power);
    if (chip) s *= lerp(1.35, 0.95, this.eff('tecnica'));
    if (!natural) s *= lerp(1.4, 1.08, this.eff('tecnica'));
    return s * this.diff.error;
  }

  /** Metros por segundo. */
  shotSpeed(power: number): number {
    const strength = this.eff('forca') * 0.5 + this.eff('finalizacao') * 0.5;
    return grow(20.5, 31, strength) * lerp(0.84, 1.14, power);
  }

  headerSigma(dist: number): number {
    return grow(2.5, 0.42, this.eff('cabeceio') * 0.75 + this.eff('precisao') * 0.25) * clamp(dist / 9, 0.65, 1.8) * this.diff.error;
  }

  headerSpeed(): number {
    return grow(12.5, 19.5, this.eff('cabeceio') * 0.6 + this.eff('forca') * 0.4);
  }

  /* ---------- Passe ---------- */

  passSigma(dist: number, lofted: boolean, natural: boolean): number {
    const long = lofted || dist > 24;
    const skill = long
      ? this.eff('passeLongo') * 0.65 + this.eff('tecnica') * 0.15 + this.eff('precisao') * 0.2
      : this.eff('passeCurto') * 0.65 + this.eff('precisao') * 0.35;
    let s = grow(long ? 2.7 : 1.7, long ? 0.4 : 0.2, skill) * clamp(dist / (long ? 28 : 18), 0.35, 1.9);
    if (!natural) s *= lerp(1.3, 1.05, this.eff('tecnica'));
    return s * this.diff.error;
  }

  passSpeed(dist: number): number {
    return grow(12.5, 18.5, this.eff('passeCurto')) * clamp(0.8 + dist / 70, 0.82, 1.2);
  }

  /** Quanto da curva desenhada sai de verdade. */
  curveFidelity(natural: boolean): number {
    return grow(natural ? 0.62 : 0.45, natural ? 1 : 0.95, this.eff('tecnica'));
  }

  /** Curva "natural": por dentro do pé dominante. */
  isNatural(curve: number): boolean {
    if (Math.abs(curve) < 0.35) return true;
    return this.foot === 'direito' ? curve > 0 : curve < 0;
  }

  /* ---------- Corpo ---------- */

  topSpeed(): number {
    return grow(6.3, 9.3, this.eff('velocidade'));
  }

  accel(): number {
    return grow(7, 15, this.eff('aceleracao'));
  }

  /** Alcance máximo de uma condução, em metros. */
  carryRange(): number {
    return lerp(9, 17, this.eff('drible') * 0.5 + this.eff('controle') * 0.3 + this.energy / 500);
  }

  /** Chance de passar pelo marcador. */
  dribbleChance(defender: number, speedBonus: number): number {
    const me = this.eff('drible') * 0.55 + this.eff('controle') * 0.2 + this.eff('aceleracao') * 0.25;
    return clamp(sigmoid((me - defender - this.diff.rival) * 5.2 + 0.25 + speedBonus), 0.12, 0.93);
  }

  /** Chance de ficar com a bola numa dividida recebida parado. */
  shieldChance(defender: number): number {
    const me = this.eff('forca') * 0.55 + this.eff('controle') * 0.45;
    return clamp(sigmoid((me - defender - this.diff.rival) * 4.4), 0.1, 0.9);
  }

  tackleChance(attacker: number): number {
    const me = this.eff('marcacao') * 0.65 + this.eff('forca') * 0.2 + this.eff('posicionamento') * 0.15;
    return clamp(sigmoid((me - attacker - this.diff.rival) * 4.6 + 0.55), 0.18, 0.95);
  }

  /** Raio, em metros, em que uma interceptação acontece. */
  interceptReach(): number {
    return lerp(0.95, 1.65, this.eff('marcacao') * 0.6 + this.eff('posicionamento') * 0.4);
  }

  /** Domínio ruim deixa o marcador chegar mais perto. */
  firstTouchSlack(): number {
    return lerp(1.5, 0.35, this.eff('controle'));
  }

  aerialPower(): number {
    return this.eff('cabeceio') * 0.6 + this.eff('forca') * 0.25 + this.eff('posicionamento') * 0.15;
  }

  /** Energia gasta por minuto de jogo. */
  drainPerMinute(): number {
    return lerp(0.6, 0.28, this.attrs.resistencia / 100);
  }
}

/** Qualidade 0-1 de um atleta controlado pela IA. */
export const aiSkill = (ovr: number) => clamp01((ovr - 45) / 50);

export function keeperStats(skill: number) {
  return {
    react: lerp(0.37, 0.18, skill),
    speed: lerp(3.7, 5.7, skill),
    maxReach: lerp(3.1, 3.75, skill),
  };
}
