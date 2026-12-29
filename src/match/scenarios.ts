/**
 * Situações de jogo. Cada cenário posiciona os 22 atletas e diz como o lance começa.
 * Para criar uma situação nova: adicione o tipo em MomentKind, os pesos em KIND_WEIGHTS
 * e uma função em BUILDERS.
 */
import type { Vec2 } from '../core/math';
import { clamp } from '../core/math';
import type { Rng } from '../core/rng';
import type { Position } from '../data/attributes';
import { followRoute, type Agent, type Role } from './agent';
import { BOX_DEPTH, HALF_L, HALF_W, PENALTY_DIST } from './constants';
import type { World } from './world';

export type MomentKind =
  | 'entrada' | 'enfiada' | 'contra' | 'cara' | 'falta' | 'penalti' | 'cruzamento'
  | 'escanteio' | 'cabeceio' | 'tabela' | 'defesa' | 'lancamento';

export type PlayStart = 'bola' | 'recebe' | 'cabeca' | 'parada' | 'defesa';
export type CameraStyle = 'ataque' | 'ponta' | 'parada' | 'campo' | 'defesa';

export interface DefendPlan {
  carrier: number;
  target: number;
  /** Segundos de mundo até o passe. */
  delay: number;
  kind: 'passe' | 'conducao';
}

export interface PlaySetup {
  kind: MomentKind;
  title: string;
  tip: string;
  start: PlayStart;
  camera: CameraStyle;
  /** Companheiro que passa ou cruza para o jogador. */
  from?: number;
  canRun: boolean;
  penalty?: boolean;
  wall?: number[];
  defend?: DefendPlan;
  /** Restringe o lance a um tipo de ação (treinos). */
  only?: 'corrida' | 'chute';
  /** Multiplicador do tempo de decisão. */
  time?: number;
}

export const KIND_LABEL: Record<MomentKind, string> = {
  entrada: 'Entrada da área',
  enfiada: 'Passe decisivo',
  contra: 'Contra-ataque',
  cara: 'Cara a cara',
  falta: 'Falta perigosa',
  penalti: 'Pênalti',
  cruzamento: 'Cruzamento',
  escanteio: 'Escanteio',
  cabeceio: 'Bola na área',
  tabela: 'Tabela',
  defesa: 'Perigo na defesa',
  lancamento: 'Saída de bola',
};

export const KIND_WEIGHTS: Record<Position, Partial<Record<MomentKind, number>>> = {
  CA: { entrada: 3, cara: 2.3, cabeceio: 2.4, tabela: 1.5, contra: 1.3, enfiada: 0.6, falta: 0.5, penalti: 0.45, defesa: 0.2 },
  PON: { cruzamento: 2.6, contra: 2.4, entrada: 2, cara: 1.3, tabela: 1.2, enfiada: 0.8, escanteio: 0.8, falta: 0.6, defesa: 0.5, cabeceio: 0.4 },
  MEI: { enfiada: 3, tabela: 2.2, entrada: 1.9, falta: 1.5, contra: 1.2, escanteio: 1.1, lancamento: 0.9, defesa: 0.6, penalti: 0.3, cruzamento: 0.5 },
  VOL: { defesa: 3.3, lancamento: 2.5, enfiada: 1.7, entrada: 1.2, tabela: 1.1, contra: 0.7, falta: 0.6, cabeceio: 0.4 },
};

/** Distribui os atletas disponíveis entre os papéis da cena. */
class Cast {
  private free: Agent[];
  readonly hero: Agent;

  constructor(readonly world: World) {
    this.hero = world.hero;
    this.free = world.agents.filter((a) => !a.hero && a.role !== 'GOL');
  }

  take(side: 0 | 1, ...prefer: Role[]): Agent {
    for (const role of prefer) {
      const i = this.free.findIndex((a) => a.side === side && a.role === role);
      if (i >= 0) return this.free.splice(i, 1)[0];
    }
    const i = this.free.findIndex((a) => a.side === side);
    return this.free.splice(Math.max(0, i), 1)[0];
  }

  /** Espalha quem sobrou longe da jogada, em posições plausíveis. */
  parkRest(rng: Rng, z0: number, z1: number) {
    const rest = { 0: this.free.filter((a) => a.side === 0), 1: this.free.filter((a) => a.side === 1) };
    for (const side of [0, 1] as const) {
      rest[side].forEach((a, i) => {
        const n = rest[side].length;
        const x = ((i + 0.5) / n - 0.5) * HALF_W * 1.7 + rng.range(-3, 3);
        const z = side === 0 ? rng.range(z0, z1) : rng.range(z0 - 5, z1 - 4);
        put(this.world, a, x, z);
      });
    }
    this.free = [];
  }
}

function put(world: World, a: Agent, x: number, z: number, heading?: number) {
  world.arrange([{ idx: a.idx, x, z, heading }]);
}

/** Posição de quem vai bater: recuado e do lado do pé bom, sem tapar o gol. */
function runUp(world: World, hero: Agent, bx: number, bz: number, ux: number, uz: number) {
  const s = world.ratings?.foot === 'esquerdo' ? -1 : 1;
  put(world, hero, bx - ux * 2.5 + uz * 1.55 * s, bz - uz * 2.5 - ux * 1.55 * s);
}

function run(a: Agent, pace: number, ...route: Vec2[]) {
  followRoute(a, route, pace);
}

const at = (x: number, z: number): Vec2 => ({ x, z });

/** Deixa o marcador do lado do gol, na distância pedida. */
function guard(world: World, marker: Agent, man: Vec2, distance: number, shade = 0) {
  const gx = -man.x;
  const gz = -HALF_L - man.z;
  const d = Math.max(1, Math.hypot(gx, gz));
  put(world, marker, man.x + (gx / d) * distance + shade, man.z + (gz / d) * distance);
}

interface Ctx {
  world: World;
  rng: Rng;
  cast: Cast;
  hero: Agent;
  /** Lado do campo sorteado: 1 direita, -1 esquerda. */
  m: 1 | -1;
  /** Metros extras de liberdade dados pelo posicionamento. */
  free: number;
  keeper: Agent;
}

type Builder = (c: Ctx) => PlaySetup;

const BUILDERS: Record<MomentKind, Builder> = {
  entrada({ world, rng, cast, hero, m, free }) {
    const hx = m * rng.range(1.5, 8.5);
    const hz = -33 - rng.range(0, 3);
    put(world, hero, hx, hz + 2.5);
    run(hero, 0.6, at(hx, hz));
    const passer = cast.take(0, 'MEI', 'DEF');
    put(world, passer, -m * rng.range(8, 14), -23 - rng.range(0, 5));
    const st = cast.take(0, 'ATA', 'MEI');
    const s: Vec2 = at(-m * rng.range(2.5, 6.5), -43.5);
    put(world, st, s.x, s.z);
    const wing = cast.take(0, 'ATA', 'MEI');
    put(world, wing, m * rng.range(17, 22), -36);
    run(wing, 0.55, at(m * 15.5, -43));

    guard(world, cast.take(1, 'DEF'), at(hx, hz), 2.9 + free * 0.8, rng.range(-1.3, 1.3));
    guard(world, cast.take(1, 'DEF'), s, 1.6);
    put(world, cast.take(1, 'DEF'), m * rng.range(3.5, 7), -45.5);
    guard(world, cast.take(1, 'DEF'), at(m * 17, -40), 2.6);
    put(world, cast.take(1, 'MEI'), passer.pos.x + m * 2.6, passer.pos.z - 2.6);
    cast.parkRest(rng, -14, 6);
    return {
      kind: 'entrada', title: 'Sobrou na entrada da área', tip: 'Desenhe da bola até o gol. Curve para tirar do goleiro.',
      start: 'recebe', camera: 'ataque', from: passer.idx, canRun: true,
    };
  },

  enfiada({ world, rng, cast, hero, m, free }) {
    const hx = rng.range(-7, 7);
    const hz = -20 - rng.range(0, 5);
    put(world, hero, hx, hz);
    const line = -36 - rng.range(0, 2);
    const s1 = cast.take(0, 'ATA', 'MEI');
    put(world, s1, -m * rng.range(1, 4), line + 1.6);
    run(s1, 0.92, at(-m * rng.range(4, 7.5), -47));
    const s2 = cast.take(0, 'ATA', 'MEI');
    put(world, s2, m * rng.range(9, 13), line + 2);
    run(s2, 0.85, at(m * rng.range(6, 9), -46));
    const wing = cast.take(0, 'ATA', 'MEI');
    put(world, wing, -m * rng.range(20, 25), -29);
    run(wing, 0.8, at(-m * 18, -42));
    const back = cast.take(0, 'MEI', 'DEF');
    put(world, back, hx + m * 9, hz + 6);

    const xs = [-14.5, -5, 4.8, 14].map((x) => x + rng.range(-1.6, 1.6));
    xs.forEach((x) => put(world, cast.take(1, 'DEF', 'MEI'), x, line + rng.range(-0.8, 0.8)));
    put(world, cast.take(1, 'MEI'), hx + rng.range(-2, 2), hz - 3.4 - free);
    put(world, cast.take(1, 'MEI'), hx - m * 7.5, hz - 5.5);
    cast.parkRest(rng, -10, 10);
    return {
      kind: 'enfiada', title: 'Ache o espaço', tip: 'Desenhe o passe na frente de quem corre, entre os zagueiros.',
      start: 'bola', camera: 'ataque', canRun: true,
    };
  },

  contra({ world, rng, cast, hero, m, free }) {
    const hx = rng.range(-8, 8);
    const hz = -5 - rng.range(0, 8);
    put(world, hero, hx, hz);
    const r1 = cast.take(0, 'ATA', 'MEI');
    put(world, r1, -m * rng.range(12, 17), hz - 3);
    run(r1, 0.95, at(-m * 10, -39), at(-m * 5, -46.5));
    const r2 = cast.take(0, 'ATA', 'MEI');
    put(world, r2, m * rng.range(13, 18), hz + 1);
    run(r2, 0.95, at(m * 11, -37), at(m * 4, -45.5));

    put(world, cast.take(1, 'DEF'), rng.range(-3, 3) - m * 2, hz - 17 - free);
    put(world, cast.take(1, 'DEF'), m * rng.range(6, 10), hz - 20);
    const chaser = cast.take(1, 'MEI');
    put(world, chaser, hx + rng.sign() * 2, hz + 3.6);
    world.rush[1] = 3.5;
    cast.parkRest(rng, 14, 32);
    return {
      kind: 'contra', title: 'Contra-ataque', tip: 'Conduza até atrair a marcação e solte a bola na corrida.',
      start: 'bola', camera: 'campo', canRun: true,
    };
  },

  cara({ world, rng, cast, hero, m }) {
    const hx = rng.range(-6, 6);
    put(world, hero, hx, -26);
    run(hero, 0.95, at(hx * 0.85, -37.5));
    const passer = cast.take(0, 'MEI', 'DEF');
    put(world, passer, -m * rng.range(7, 12), -15);
    const mate = cast.take(0, 'ATA', 'MEI');
    put(world, mate, m * rng.range(11, 15), -27);
    run(mate, 0.9, at(m * 7, -43));
    const d1 = cast.take(1, 'DEF');
    put(world, d1, hx - m * 2.8, -26.4);
    run(d1, 0.86, at(hx * 0.85 - m * 1.9, -39));
    const d2 = cast.take(1, 'DEF');
    put(world, d2, m * 8.5, -28.5);
    run(d2, 0.85, at(m * 5.5, -44));
    put(world, cast.take(1, 'MEI'), passer.pos.x + m * 2.4, -17.5);
    world.rush[1] = 6.5;
    cast.parkRest(rng, -8, 12);
    return {
      kind: 'cara', title: 'Cara a cara', tip: 'O goleiro saiu. Escolha o canto ou desenhe uma cavadinha por cima dele.',
      start: 'recebe', camera: 'ataque', from: passer.idx, canRun: true, time: 0.85,
    };
  },

  falta({ world, rng, cast, hero, keeper }) {
    const d = rng.range(19.5, 26);
    const bx = rng.range(-12, 12);
    const bz = -HALF_L + d;
    const toGoal = { x: -bx, z: -HALF_L - bz };
    const len = Math.hypot(toGoal.x, toGoal.z);
    const ux = toGoal.x / len;
    const uz = toGoal.z / len;
    runUp(world, hero, bx, bz, ux, uz);
    const n = Math.abs(bx) > 9 ? 3 : d < 22 ? 5 : 4;
    // A barreira cobre o canto mais próximo; o goleiro fica do outro lado
    const near = bx >= 0 ? 1 : -1;
    const aim = { x: near * 1.7, z: -HALF_L };
    const wl = Math.hypot(aim.x - bx, aim.z - bz);
    const wx = (aim.x - bx) / wl;
    const wz = (aim.z - bz) / wl;
    const wall: number[] = [];
    for (let i = 0; i < n; i++) {
      const w = cast.take(1, 'MEI', 'ATA', 'DEF');
      const o = (i - (n - 1) / 2) * 0.66;
      put(world, w, bx + wx * 9.15 - wz * o, bz + wz * 9.15 + wx * o, Math.atan2(-wx, -wz));
      w.reachY = 2.28;
      wall.push(w.idx);
    }
    put(world, keeper, -near * 1.25, -HALF_L + 0.5);
    for (let i = 0; i < 3; i++) {
      const x = -near * 9 + i * near * 8.5 + rng.range(-1.5, 1.5);
      const mate = cast.take(0, i ? 'DEF' : 'ATA', 'ATA');
      if (Math.hypot(x - bx, -40 - bz) < 5) {
        put(world, mate, x + near * 9, bz + 7);
        continue;
      }
      put(world, mate, x, -40.5);
      run(mate, 0.6, at(x * 0.7, -46));
      guard(world, cast.take(1, 'DEF', 'MEI'), at(x, -40.5), 1.5);
    }
    cast.parkRest(rng, bz + 12, bz + 26);
    world.resetBall(bx, bz);
    return {
      kind: 'falta', title: 'Falta perigosa', tip: 'Desenhe um arco por cima da barreira ou contorne com efeito.',
      start: 'parada', camera: 'parada', canRun: false, wall, time: 1.25,
    };
  },

  penalti({ world, rng, cast, hero, keeper }) {
    const bz = -HALF_L + PENALTY_DIST;
    runUp(world, hero, 0, bz, 0, -1);
    put(world, keeper, 0, -HALF_L + 0.3);
    const spots = [-14, -9, -4.5, 5, 9.5, 14.5];
    spots.forEach((x, i) => {
      put(world, cast.take((i % 2) as 0 | 1, 'ATA', 'DEF', 'MEI'), x, -HALF_L + BOX_DEPTH + rng.range(2.2, 4));
    });
    cast.parkRest(rng, -28, -12);
    world.resetBall(0, bz);
    return {
      kind: 'penalti', title: 'Pênalti', tip: 'Escolha o canto. Desenho rápido bate forte, desenho lento coloca.',
      start: 'parada', camera: 'parada', canRun: false, penalty: true, time: 1.1,
    };
  },

  cruzamento({ world, rng, cast, hero, m, free }) {
    const hx = m * rng.range(24, 29);
    const hz = -38 - rng.range(0, 6);
    put(world, hero, hx, hz);
    const s1 = cast.take(0, 'ATA', 'MEI');
    put(world, s1, -m * 1, -39.5);
    run(s1, 0.8, at(m * rng.range(1, 3), -46.6));
    const s2 = cast.take(0, 'ATA', 'MEI');
    put(world, s2, -m * rng.range(7, 10), -39);
    run(s2, 0.8, at(-m * rng.range(4, 6), -46));
    const s3 = cast.take(0, 'MEI', 'ATA');
    put(world, s3, m * rng.range(2, 6), -32);
    run(s3, 0.7, at(m * 2, -39.5));
    const d1 = cast.take(1, 'DEF');
    put(world, d1, m * 1.6, -43.6);
    run(d1, 0.75, at(m * 2.6, -47.6));
    const d2 = cast.take(1, 'DEF');
    put(world, d2, -m * rng.range(4.5, 6.5), -42.6);
    run(d2, 0.68, at(-m * 3.6, -47.2));
    put(world, cast.take(1, 'MEI', 'DEF'), m * rng.range(5.5, 8), -40.5);
    put(world, cast.take(1, 'DEF'), hx - m * (1.9 + free * 0.4), hz - 2.7 - free * 0.4);
    cast.parkRest(rng, -22, -4);
    return {
      kind: 'cruzamento', title: 'Bola na linha de fundo', tip: 'Desenhe o cruzamento até a cabeça de um companheiro na área.',
      start: 'bola', camera: 'ponta', canRun: true,
    };
  },

  escanteio({ world, rng, cast, hero, m }) {
    const bx = m * (HALF_W - 0.35);
    const bz = -HALF_L + 0.35;
    put(world, hero, bx + m * 0.9, bz - 0.6);
    const spots: [number, number, number, number][] = [
      [m * 2, -39.5, m * rng.range(2.5, 4.5), -47.3],
      [-m * 3, -38, -m * rng.range(1, 3), -46],
      [-m * 9, -39.5, -m * rng.range(5, 7.5), -46.6],
      [m * 5, -33, m * 1, -39],
    ];
    spots.forEach(([x, z, tx, tz], i) => {
      const a = cast.take(0, i === 3 ? 'MEI' : 'ATA', 'DEF');
      put(world, a, x, z);
      run(a, 0.72, at(tx, tz));
      if (i < 3) {
        const d = cast.take(1, 'DEF', 'MEI');
        put(world, d, x + m * rng.range(-0.6, 1), z - 1.9);
        run(d, 0.62, at(tx * 0.9 + m * 0.5, tz - 1));
      }
    });
    put(world, cast.take(1, 'MEI', 'DEF'), m * 5.6, -48.6);
    cast.parkRest(rng, -26, -8);
    world.resetBall(bx, bz);
    return {
      kind: 'escanteio', title: 'Escanteio', tip: 'Desenhe a cobrança até quem ataca a bola. A curva engana a zaga.',
      start: 'parada', camera: 'ponta', canRun: false, time: 1.15,
    };
  },

  cabeceio({ world, rng, cast, hero, m, free }) {
    const crosser = cast.take(0, 'ATA', 'MEI', 'DEF');
    put(world, crosser, m * rng.range(24, 28), -42 - rng.range(0, 4));
    const tx = -m * rng.range(0.5, 3.6);
    const tz = -44.4 - rng.range(0, 1.6);
    put(world, hero, tx - m * rng.range(3, 5), tz + 7);
    run(hero, 0.9, at(tx, tz));
    const s2 = cast.take(0, 'ATA', 'MEI');
    put(world, s2, m * 3, -38);
    run(s2, 0.7, at(m * 4, -46));
    const d1 = cast.take(1, 'DEF');
    put(world, d1, tx - m * 0.5, tz + 1.8);
    run(d1, 0.7, at(tx + m * (0.45 + free * 0.25), tz - 1.05 - free * 0.35));
    const d2 = cast.take(1, 'DEF');
    put(world, d2, m * 4.4, -42.5);
    run(d2, 0.7, at(m * 4.6, -47.2));
    put(world, cast.take(1, 'DEF', 'MEI'), crosser.pos.x - m * 3.2, crosser.pos.z - 0.8);
    put(world, cast.take(1, 'DEF', 'MEI'), -m * 8.5, -45.5);
    cast.parkRest(rng, -24, -6);
    return {
      kind: 'cabeceio', title: 'Bola na área!', tip: 'Quando a bola chegar, desenhe a direção da cabeçada.',
      start: 'cabeca', camera: 'ataque', from: crosser.idx, canRun: false,
    };
  },

  tabela({ world, rng, cast, hero, m, free }) {
    const hx = rng.range(-7, 7);
    const hz = -25 - rng.range(0, 3);
    put(world, hero, hx, hz);
    const pivot = cast.take(0, 'ATA', 'MEI');
    const px = clamp(hx - m * rng.range(3.5, 6), -12, 12);
    put(world, pivot, px, -34);
    const wing = cast.take(0, 'ATA', 'MEI');
    put(world, wing, m * rng.range(16, 20), -31);
    run(wing, 0.7, at(m * 14, -41));
    put(world, cast.take(0, 'MEI', 'DEF'), hx + m * 8, hz + 5);
    guard(world, cast.take(1, 'DEF'), at(px, -34), 2);
    put(world, cast.take(1, 'DEF'), hx + m * rng.range(4.5, 6.5), -39);
    put(world, cast.take(1, 'DEF'), px - m * 7, -40);
    put(world, cast.take(1, 'MEI'), hx + m * 0.6, hz - 3.1 - free);
    guard(world, cast.take(1, 'DEF', 'MEI'), at(m * 17, -35), 2.4);
    cast.parkRest(rng, -12, 8);
    return {
      kind: 'tabela', title: 'Tabela', tip: 'Toque no pivô: ele devolve na sua corrida para você finalizar.',
      start: 'bola', camera: 'ataque', canRun: true,
    };
  },

  defesa({ world, rng, cast, hero, m }) {
    const cx = m * rng.range(3, 11);
    const cz = 13 + rng.range(0, 4);
    const carrier = cast.take(1, 'MEI', 'ATA');
    put(world, carrier, cx, cz);
    run(carrier, 0.62, at(cx * 0.8, 31), at(cx * 0.55, 37));
    const target = cast.take(1, 'ATA', 'MEI');
    const tx = -m * rng.range(7, 12);
    put(world, target, tx, cz + 5);
    run(target, 0.82, at(tx * 0.75, 39));
    const wide = cast.take(1, 'ATA', 'MEI');
    put(world, wide, m * rng.range(19, 23), cz + 4);
    run(wide, 0.7, at(m * 17, 36));
    put(world, hero, (cx + tx) / 2 + rng.range(-1.5, 1.5), cz + 12 + rng.range(0, 3), Math.PI);
    put(world, cast.take(0, 'DEF'), tx * 0.55, 42);
    put(world, cast.take(0, 'DEF'), cx * 0.5 + m * 1.5, 43);
    put(world, cast.take(0, 'DEF'), m * 16, 40.5);
    put(world, cast.take(0, 'MEI', 'ATA'), m * 9, 4);
    put(world, cast.take(0, 'ATA', 'MEI'), -m * 14, 2);
    cast.parkRest(rng, -18, 2);
    const kind = rng.chance(0.68) ? 'passe' : 'conducao';
    return {
      kind: 'defesa', title: 'Perigo na defesa', tip: 'Desenhe sua corrida para cortar o passe ou dar o bote.',
      start: 'defesa', camera: 'defesa', canRun: true, time: 0.95,
      defend: { carrier: carrier.idx, target: target.idx, delay: rng.range(0.55, 0.85), kind },
    };
  },

  lancamento({ world, rng, cast, hero, m, free }) {
    const hx = rng.range(-9, 9);
    const hz = 8 + rng.range(0, 6);
    put(world, hero, hx, hz);
    const line = -14 - rng.range(0, 4);
    const w1 = cast.take(0, 'ATA', 'MEI');
    put(world, w1, -m * rng.range(18, 23), line + 4);
    run(w1, 0.95, at(-m * 16, -34));
    const s = cast.take(0, 'ATA', 'MEI');
    put(world, s, m * rng.range(1, 5), line + 1.5);
    run(s, 0.92, at(m * 4, -36));
    const w2 = cast.take(0, 'ATA', 'MEI');
    put(world, w2, m * rng.range(17, 22), -2);
    run(w2, 0.6, at(m * 18, -16));
    const mid = cast.take(0, 'MEI', 'DEF');
    put(world, mid, hx - m * 8, hz - 9);
    [-13, -4, 5, 13].forEach((x) => put(world, cast.take(1, 'DEF', 'MEI'), x + rng.range(-1.5, 1.5), line + rng.range(-1, 1)));
    put(world, cast.take(1, 'MEI'), hx + rng.range(-1.5, 1.5), hz - 4 - free);
    put(world, cast.take(1, 'MEI'), mid.pos.x + m * 1.6, mid.pos.z - 2.6);
    put(world, cast.take(1, 'ATA', 'MEI'), hx + m * 7, hz - 7);
    cast.parkRest(rng, 18, 32);
    return {
      kind: 'lancamento', title: 'Saída de bola', tip: 'Lance nas costas da defesa: ative a bola alta e desenhe longe.',
      start: 'bola', camera: 'campo', canRun: true,
    };
  },
};

export function buildMoment(world: World, kind: MomentKind, rng: Rng): PlaySetup {
  world.resetBall(0, 0);
  const cast = new Cast(world);
  const keeper = world.keeperOf(1)!;
  const mine = world.keeperOf(0);
  put(world, keeper, 0, -HALF_L + 0.9);
  if (mine) put(world, mine, 0, HALF_L - 2);
  const setup = BUILDERS[kind]({
    world, rng, cast, hero: world.hero, m: rng.sign(), free: world.ratings?.freedom() ?? 0.5, keeper,
  });
  const owner = setup.defend ? setup.defend.carrier : setup.from ?? (setup.start === 'parada' ? -1 : world.heroIdx);
  if (owner >= 0) world.give(owner, true);
  return setup;
}

export interface KindContext {
  position: Position;
  minute: number;
  /** Saldo do time do jogador. */
  lead: number;
  /** Força do time em relação ao adversário (-1 a 1). */
  edge: number;
  last?: MomentKind;
}

export function pickKind(rng: Rng, c: KindContext): MomentKind {
  const w = { ...KIND_WEIGHTS[c.position] };
  const late = c.minute >= 72;
  const scale = (k: MomentKind, f: number) => {
    if (w[k]) w[k]! *= f;
  };
  scale('defesa', (late && c.lead === 1 ? 3 : 1) * (c.edge < -0.1 ? 1.5 : 1));
  scale('contra', c.edge < -0.1 ? 1.5 : 1);
  if (late && c.lead < 0) for (const k of ['entrada', 'cruzamento', 'cabeceio'] as const) scale(k, 1.5);
  if (c.last) scale(c.last, 0.2);
  const kinds = Object.keys(w) as MomentKind[];
  return rng.weighted(kinds, (k) => w[k] ?? 0);
}
