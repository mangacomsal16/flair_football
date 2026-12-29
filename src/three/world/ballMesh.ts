/** Bola voxel: esfera de cubos com gomos escuros nas 12 direções do icosaedro. */
import { BufferGeometry, Color, Float32BufferAttribute, Mesh, MeshLambertMaterial, Quaternion, Vector3 } from 'three';
import { BALL_R } from '../../match/constants';

const N = 11;

function ballGeometry(light: string, dark: string): BufferGeometry {
  const phi = (1 + Math.sqrt(5)) / 2;
  const spots: Vector3[] = [];
  for (const a of [-1, 1]) for (const b of [-phi, phi]) spots.push(new Vector3(0, a, b), new Vector3(a, b, 0), new Vector3(b, 0, a));
  spots.forEach((s) => s.normalize());

  const R = N / 2;
  const solid = (i: number, j: number, k: number) => {
    const x = i + 0.5 - R;
    const y = j + 0.5 - R;
    const z = k + 0.5 - R;
    return x * x + y * y + z * z <= R * R - 0.4;
  };
  const pos: number[] = [];
  const nor: number[] = [];
  const col: number[] = [];
  const idx: number[] = [];
  const cLight = new Color(light);
  const cDark = new Color(dark);
  const dirs: [number, number, number][] = [[1, 0, 0], [-1, 0, 0], [0, 1, 0], [0, -1, 0], [0, 0, 1], [0, 0, -1]];
  const s = (BALL_R * 2) / N;
  const dir = new Vector3();
  for (let i = 0; i < N; i++) for (let j = 0; j < N; j++) for (let k = 0; k < N; k++) {
    if (!solid(i, j, k)) continue;
    dir.set(i + 0.5 - R, j + 0.5 - R, k + 0.5 - R).normalize();
    const patch = spots.some((p) => p.dot(dir) > 0.925);
    const c = patch ? cDark : cLight;
    const shade = 0.94 + ((i * 7 + j * 13 + k * 5) % 5) * 0.02;
    for (const [dx, dy, dz] of dirs) {
      if (solid(i + dx, j + dy, k + dz)) continue;
      const n = new Vector3(dx, dy, dz);
      const u = new Vector3(dy, dz, dx);
      const v = new Vector3().crossVectors(n, u);
      const center = new Vector3(i + 0.5 - R, j + 0.5 - R, k + 0.5 - R).addScaledVector(n, 0.5);
      const base = pos.length / 3;
      for (const [a, b] of [[-0.5, -0.5], [0.5, -0.5], [0.5, 0.5], [-0.5, 0.5]]) {
        const p = center.clone().addScaledVector(u, a).addScaledVector(v, b).multiplyScalar(s);
        pos.push(p.x, p.y, p.z);
        nor.push(dx, dy, dz);
        col.push(c.r * shade, c.g * shade, c.b * shade);
      }
      idx.push(base, base + 1, base + 2, base, base + 2, base + 3);
    }
  }
  const g = new BufferGeometry();
  g.setAttribute('position', new Float32BufferAttribute(pos, 3));
  g.setAttribute('normal', new Float32BufferAttribute(nor, 3));
  g.setAttribute('color', new Float32BufferAttribute(col, 3));
  g.setIndex(idx);
  return g;
}

export function createBall(light = '#f7f6f0', dark = '#23262e'): Mesh {
  const mesh = new Mesh(ballGeometry(light, dark), new MeshLambertMaterial({ vertexColors: true }));
  mesh.castShadow = true;
  mesh.name = 'bola';
  return mesh;
}

const axis = new Vector3();
const spin = new Quaternion();

/** Rola a malha de acordo com o deslocamento do quadro. */
export function rollBall(mesh: Mesh, dx: number, dz: number) {
  const d = Math.hypot(dx, dz);
  if (d < 1e-5) return;
  axis.set(dz / d, 0, -dx / d);
  spin.setFromAxisAngle(axis, Math.min(1.2, d / BALL_R));
  mesh.quaternion.premultiply(spin);
}
