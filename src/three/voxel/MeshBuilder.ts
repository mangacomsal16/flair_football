import { BufferAttribute, BufferGeometry, Color, Float32BufferAttribute, Uint16BufferAttribute } from 'three';

/** Retângulo no atlas, em pixels. */
export type Rect = readonly [x: number, y: number, w: number, h: number];

export interface FaceRects {
  front?: Rect;
  back?: Rect;
  left?: Rect;
  right?: Rect;
  top?: Rect;
  bottom?: Rect;
}

export interface BoxOptions {
  /** Regiões do atlas por face; as faces sem região usam a cor sólida. */
  tex?: FaceRects;
  /** Multiplicador de luz na base e no topo das laterais (oclusão pintada). */
  shade?: [number, number];
  /** Escala do topo em relação à base, para peças afuniladas. */
  taper?: [number, number];
  /** Deslocamento do topo em relação à base. */
  lean?: [number, number];
}

const colorCache = new Map<string, Color>();
export function toColor(hex: string): Color {
  let c = colorCache.get(hex);
  if (!c) {
    c = new Color(hex);
    colorCache.set(hex, c);
  }
  return c;
}

/** Mistura um hex com branco (k > 0) ou preto (k < 0), no espaço sRGB. */
export function tint(hex: string, k: number): string {
  const n = parseInt(hex.slice(1), 16);
  const target = k > 0 ? 255 : 0;
  const a = Math.abs(k);
  const mix = (v: number) => Math.round(v + (target - v) * a);
  const r = mix((n >> 16) & 255);
  const g = mix((n >> 8) & 255);
  const b = mix(n & 255);
  return `#${((1 << 24) | (r << 16) | (g << 8) | b).toString(16).slice(1)}`;
}

/**
 * Junta caixas coloridas em uma única geometria.
 * Cada caixa pode pertencer a um osso (skinning rígido) e usar pedaços de um atlas.
 */
export class MeshBuilder {
  private pos: number[] = [];
  private nor: number[] = [];
  private uv: number[] = [];
  private col: number[] = [];
  private bone: number[] = [];
  private idx: number[] = [];

  constructor(
    private readonly atlasSize = 1,
    /** Ponto branco do atlas usado pelas faces de cor sólida. */
    private readonly white: [number, number] = [0.5, 0.5],
  ) {}

  get vertexCount() {
    return this.pos.length / 3;
  }

  box(
    bone: number,
    x0: number, y0: number, z0: number,
    x1: number, y1: number, z1: number,
    color: string,
    opts: BoxOptions = {},
  ): this {
    const c = toColor(color);
    const [sb, st] = opts.shade ?? [0.86, 1];
    const [tx, tz] = opts.taper ?? [1, 1];
    const [lx, lz] = opts.lean ?? [0, 0];
    const cx = (x0 + x1) / 2;
    const cz = (z0 + z1) / 2;
    // Topo possivelmente afunilado
    const X0 = cx + (x0 - cx) * tx + lx;
    const X1 = cx + (x1 - cx) * tx + lx;
    const Z0 = cz + (z0 - cz) * tz + lz;
    const Z1 = cz + (z1 - cz) * tz + lz;
    const t = opts.tex ?? {};

    this.quad(bone, [x0, y0, z1], [x1, y0, z1], [X1, y1, Z1], [X0, y1, Z1], [0, 0, 1], c, sb, st, t.front);
    this.quad(bone, [x1, y0, z0], [x0, y0, z0], [X0, y1, Z0], [X1, y1, Z0], [0, 0, -1], c, sb, st, t.back);
    this.quad(bone, [x1, y0, z1], [x1, y0, z0], [X1, y1, Z0], [X1, y1, Z1], [1, 0, 0], c, sb, st, t.left);
    this.quad(bone, [x0, y0, z0], [x0, y0, z1], [X0, y1, Z1], [X0, y1, Z0], [-1, 0, 0], c, sb, st, t.right);
    this.quad(bone, [X0, y1, Z1], [X1, y1, Z1], [X1, y1, Z0], [X0, y1, Z0], [0, 1, 0], c, st, st, t.top);
    this.quad(bone, [x0, y0, z0], [x1, y0, z0], [x1, y0, z1], [x0, y0, z1], [0, -1, 0], c, sb * 0.8, sb * 0.8, t.bottom);
    return this;
  }

  private quad(
    bone: number,
    a: number[], b: number[], c: number[], d: number[],
    n: number[],
    color: Color,
    shadeBottom: number,
    shadeTop: number,
    rect?: Rect,
  ) {
    const base = this.vertexCount;
    this.pos.push(...a, ...b, ...c, ...d);
    for (let i = 0; i < 4; i++) {
      this.nor.push(n[0], n[1], n[2]);
      const s = i < 2 ? shadeBottom : shadeTop;
      if (rect) this.col.push(s, s, s);
      else this.col.push(color.r * s, color.g * s, color.b * s);
      this.bone.push(bone);
    }
    if (rect) {
      const inset = 0.08;
      const S = this.atlasSize;
      const u0 = (rect[0] + inset) / S;
      const u1 = (rect[0] + rect[2] - inset) / S;
      const v0 = 1 - (rect[1] + rect[3] - inset) / S;
      const v1 = 1 - (rect[1] + inset) / S;
      this.uv.push(u0, v0, u1, v0, u1, v1, u0, v1);
    } else {
      const u = this.white[0] / this.atlasSize;
      const v = 1 - this.white[1] / this.atlasSize;
      this.uv.push(u, v, u, v, u, v, u, v);
    }
    this.idx.push(base, base + 1, base + 2, base, base + 2, base + 3);
  }

  /** skinned: liga cada caixa a um osso. partAttr: expõe o índice como atributo aPart. */
  build(skinned = false, partAttr = false): BufferGeometry {
    const g = new BufferGeometry();
    g.setAttribute('position', new Float32BufferAttribute(this.pos, 3));
    g.setAttribute('normal', new Float32BufferAttribute(this.nor, 3));
    g.setAttribute('uv', new Float32BufferAttribute(this.uv, 2));
    g.setAttribute('color', new Float32BufferAttribute(this.col, 3));
    if (skinned) {
      const count = this.vertexCount;
      const si = new Uint16Array(count * 4);
      const sw = new Float32Array(count * 4);
      for (let i = 0; i < count; i++) {
        si[i * 4] = this.bone[i];
        sw[i * 4] = 1;
      }
      g.setAttribute('skinIndex', new Uint16BufferAttribute(si, 4));
      g.setAttribute('skinWeight', new BufferAttribute(sw, 4));
    }
    if (partAttr) g.setAttribute('aPart', new Float32BufferAttribute(this.bone, 1));
    g.setIndex(this.idx);
    g.computeBoundingSphere();
    return g;
  }
}
