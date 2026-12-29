/** Gramado: textura pixelada de 8 px por metro, com as linhas desenhadas pixel a pixel. */
import {
  CanvasTexture, LinearMipmapLinearFilter, Mesh, MeshLambertMaterial, NearestFilter, PlaneGeometry, SRGBColorSpace,
} from 'three';
import { Rng } from '../../core/rng';
import {
  BOX_DEPTH, BOX_HALF_W, CIRCLE_R, HALF_L, HALF_W, PENALTY_DIST, SMALL_DEPTH, SMALL_HALF_W,
} from '../../match/constants';

const PPM = 8;
const MARGIN = 8;
const W = (HALF_W + MARGIN) * 2;
const L = (HALF_L + MARGIN) * 2;

export type PitchKind = 'estadio' | 'varzea';

export function createPitch(kind: PitchKind): Mesh {
  const canvas = document.createElement('canvas');
  canvas.width = W * PPM;
  canvas.height = L * PPM;
  const ctx = canvas.getContext('2d')!;
  const img = ctx.createImageData(canvas.width, canvas.height);
  const rng = new Rng(kind === 'varzea' ? 77 : 11);
  const varzea = kind === 'varzea';
  const base = varzea ? [104, 148, 62] : [62, 150, 70];

  // Manchas de terra batida nas áreas e no meio do campo de várzea
  const patches: [number, number, number, number][] = varzea
    ? [[0, -HALF_L + 3, 9, 6], [0, HALF_L - 3, 9, 6], [0, 0, 7, 5], [-26, -20, 4, 9], [27, 14, 3, 8], [-4, -HALF_L + 12, 4, 3]]
    : [[0, -HALF_L + 1.5, 4, 1.4], [0, HALF_L - 1.5, 4, 1.4]];

  for (let py = 0; py < canvas.height; py++) {
    const z = py / PPM - L / 2;
    const band = Math.floor((z + HALF_L) / 5.25) % 2 === 0;
    for (let px = 0; px < canvas.width; px++) {
      const x = px / PPM - W / 2;
      const inside = Math.abs(x) <= HALF_W && Math.abs(z) <= HALF_L;
      let k = 1 + (rng.next() - 0.5) * (varzea ? 0.16 : 0.1);
      if (inside && !varzea) k *= band ? 1.055 : 0.95;
      if (!inside) k *= 0.86;
      const r = rng.next();
      if (r > 0.985) k *= 1.12;
      else if (r < 0.02) k *= 0.86;
      let [cr, cg, cb] = base;
      for (const [cx, cz, rx, rz] of patches) {
        const d = ((x - cx) / rx) ** 2 + ((z - cz) / rz) ** 2;
        if (d < 1 && rng.next() > d * (varzea ? 0.85 : 1.1)) {
          const earth = varzea ? [168, 118, 72] : [110, 140, 74];
          const m = varzea ? 0.85 : 0.5;
          cr = cr * (1 - m) + earth[0] * m;
          cg = cg * (1 - m) + earth[1] * m;
          cb = cb * (1 - m) + earth[2] * m;
        }
      }
      const i = (py * canvas.width + px) * 4;
      img.data[i] = cr * k;
      img.data[i + 1] = cg * k;
      img.data[i + 2] = cb * k;
      img.data[i + 3] = 255;
    }
  }
  ctx.putImageData(img, 0, 0);
  drawLines(ctx, varzea);

  const texture = new CanvasTexture(canvas);
  texture.colorSpace = SRGBColorSpace;
  texture.magFilter = NearestFilter;
  texture.minFilter = LinearMipmapLinearFilter;
  texture.anisotropy = 8;

  const mesh = new Mesh(new PlaneGeometry(W, L), new MeshLambertMaterial({ map: texture }));
  mesh.rotation.x = -Math.PI / 2;
  mesh.receiveShadow = true;
  mesh.name = 'gramado';
  return mesh;
}

function drawLines(ctx: CanvasRenderingContext2D, worn: boolean) {
  const rng = new Rng(3);
  const dot = (x: number, z: number) => {
    if (worn && rng.next() < 0.22) return;
    const k = 226 + Math.floor(rng.next() * 24);
    ctx.fillStyle = `rgb(${k},${k},${k - 10})`;
    ctx.fillRect(Math.round((x + W / 2) * PPM), Math.round((z + L / 2) * PPM), 1, 1);
  };
  const step = 1 / PPM;
  const hLine = (x0: number, x1: number, z: number) => {
    for (let x = x0; x <= x1 + 1e-6; x += step) dot(x, z);
  };
  const vLine = (z0: number, z1: number, x: number) => {
    for (let z = z0; z <= z1 + 1e-6; z += step) dot(x, z);
  };
  const arc = (cx: number, cz: number, r: number, test: (x: number, z: number) => boolean) => {
    const n = Math.ceil(2 * Math.PI * r * PPM * 1.3);
    const seen = new Set<string>();
    for (let i = 0; i < n; i++) {
      const a = (i / n) * Math.PI * 2;
      const x = Math.round((cx + Math.cos(a) * r) * PPM) / PPM;
      const z = Math.round((cz + Math.sin(a) * r) * PPM) / PPM;
      const key = `${x},${z}`;
      if (seen.has(key) || !test(x, z)) continue;
      seen.add(key);
      dot(x, z);
    }
  };
  const all = () => true;

  hLine(-HALF_W, HALF_W, -HALF_L);
  hLine(-HALF_W, HALF_W, HALF_L);
  vLine(-HALF_L, HALF_L, -HALF_W);
  vLine(-HALF_L, HALF_L, HALF_W);
  hLine(-HALF_W, HALF_W, 0);
  arc(0, 0, CIRCLE_R, all);
  for (const s of [-1, 1]) {
    const g = s * HALF_L;
    const box = g - s * BOX_DEPTH;
    const small = g - s * SMALL_DEPTH;
    hLine(-BOX_HALF_W, BOX_HALF_W, box);
    vLine(Math.min(g, box), Math.max(g, box), -BOX_HALF_W);
    vLine(Math.min(g, box), Math.max(g, box), BOX_HALF_W);
    hLine(-SMALL_HALF_W, SMALL_HALF_W, small);
    vLine(Math.min(g, small), Math.max(g, small), -SMALL_HALF_W);
    vLine(Math.min(g, small), Math.max(g, small), SMALL_HALF_W);
    const spot = g - s * PENALTY_DIST;
    for (const dx of [0, step]) for (const dz of [0, step]) dot(dx, spot + dz);
    arc(0, spot, CIRCLE_R, (_x, z) => (s < 0 ? z > box : z < box));
    for (const c of [-1, 1]) arc(c * HALF_W, g, 1, (x, z) => Math.abs(x) <= HALF_W && Math.abs(z) <= HALF_L);
  }
  for (const dx of [0, step]) for (const dz of [0, step]) dot(dx, dz);
}
