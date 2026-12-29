/**
 * Encontra o chute 3D cuja projeção na tela melhor cobre o traço.
 *
 * Visto por trás da bola, "mais alto" e "mais longe" apontam para o mesmo lado da tela, então
 * não dá para ler a altura ponto a ponto. Em vez disso, testamos várias alturas: para cada uma,
 * a curva lateral é ajustada pelos desvios horizontais e medimos quanto o voo projetado se
 * afasta do desenho. Alturas igualmente fiéis ao traço ficam empatadas, e quem chama escolhe
 * entre elas (a mais rasteira, ou a menor que passa por cima da marcação).
 */
import { Matrix4, Vector3, type PerspectiveCamera } from 'three';

export interface ShotFit {
  lift: number;
  c0: number;
  c1: number;
  /** Distância média entre desenho e voo, em pixels de uma tela de 720 linhas. */
  error: number;
}

interface P2 {
  x: number;
  y: number;
}

const STEPS = 30;
const LIFTS = [0, 0.35, 0.7, 1.05, 1.4, 1.75, 2.1, 2.5, 2.9, 3.4, 4, 4.7, 5.5, 6.5];

const vp = new Matrix4();
const p = new Vector3();

/** Reamostra uma polilinha em n pontos igualmente espaçados pelo comprimento. */
function even(points: P2[], n: number): P2[] {
  const acc = [0];
  for (let i = 1; i < points.length; i++) acc.push(acc[i - 1] + Math.hypot(points[i].x - points[i - 1].x, points[i].y - points[i - 1].y));
  const total = acc[acc.length - 1] || 1;
  const out: P2[] = [];
  let j = 1;
  for (let i = 0; i < n; i++) {
    const d = (i / (n - 1)) * total;
    while (j < acc.length - 1 && acc[j] < d) j++;
    const k = (d - acc[j - 1]) / Math.max(1e-6, acc[j] - acc[j - 1]);
    out.push({ x: points[j - 1].x + (points[j].x - points[j - 1].x) * k, y: points[j - 1].y + (points[j].y - points[j - 1].y) * k });
  }
  return out;
}

export function fitShots(line: P2[], from: Vector3, to: Vector3, camera: PerspectiveCamera, width: number, height: number): ShotFit[] {
  vp.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse);
  const px = 720 / height;
  const project = (x: number, y: number, z: number, out: P2) => {
    p.set(x, y, z).applyMatrix4(vp);
    out.x = ((p.x + 1) / 2) * width;
    out.y = ((1 - p.y) / 2) * height;
  };
  const drawn = even(line, STEPS);
  const len = Math.hypot(to.x - from.x, to.z - from.z);
  const sx = -(to.z - from.z) / len;
  const sz = (to.x - from.x) / len;
  const cap = len * 0.85;
  const path: P2[] = Array.from({ length: STEPS + 1 }, () => ({ x: 0, y: 0 }));
  const acc = new Float64Array(STEPS + 1);
  const probe: P2 = { x: 0, y: 0 };

  return LIFTS.map((lift) => {
    let c0 = 0;
    let c1 = 0;
    let error = 0;
    for (let round = 0; round < 3; round++) {
      for (let i = 0; i <= STEPS; i++) {
        const s = i / STEPS;
        const lat = s * (1 - s) * (c0 + c1 * s);
        project(from.x + (to.x - from.x) * s + sx * lat, from.y + (to.y - from.y) * s + 4 * lift * s * (1 - s), from.z + (to.z - from.z) * s + sz * lat, path[i]);
        acc[i] = i ? acc[i - 1] + Math.hypot(path[i].x - path[i - 1].x, path[i].y - path[i - 1].y) : 0;
      }
      const total = acc[STEPS] || 1;
      // Mínimos quadrados só com os desvios horizontais; a crista evita curvas exageradas de lado
      let a = 60;
      let b = 0;
      let d = 60;
      let u = 0;
      let v = 0;
      let j = 1;
      let sum = 0;
      for (let i = 0; i < STEPS; i++) {
        const at = (i / (STEPS - 1)) * total;
        while (j < STEPS && acc[j] < at) j++;
        const k = (at - acc[j - 1]) / Math.max(1e-6, acc[j] - acc[j - 1]);
        const s = (j - 1 + k) / STEPS;
        const x = path[j - 1].x + (path[j].x - path[j - 1].x) * k;
        const y = path[j - 1].y + (path[j].y - path[j - 1].y) * k;
        const rx = drawn[i].x - x;
        const ry = drawn[i].y - y;
        sum += Math.hypot(rx, ry);
        const lat = s * (1 - s) * (c0 + c1 * s) + 0.5;
        project(from.x + (to.x - from.x) * s + sx * lat, from.y + (to.y - from.y) * s + 4 * lift * s * (1 - s), from.z + (to.z - from.z) * s + sz * lat, probe);
        const g = (probe.x - x) * 2 * s * (1 - s);
        a += g * g;
        b += g * g * s;
        d += g * g * s * s;
        u += g * rx;
        v += g * s * rx;
      }
      error = (sum / STEPS) * px;
      if (round === 2) break;
      const det = a * d - b * b;
      c0 = Math.max(-cap, Math.min(cap, c0 + (u * d - v * b) / det));
      c1 = Math.max(-cap, Math.min(cap, c1 + (a * v - b * u) / det));
    }
    return { lift, c0, c1, error };
  });
}
