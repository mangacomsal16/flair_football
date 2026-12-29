/** Trave e rede. A rede é uma malha de molas simples que reage ao impacto da bola. */
import {
  BufferGeometry, CanvasTexture, DoubleSide, Float32BufferAttribute, Group, LinearMipmapLinearFilter, Mesh,
  MeshLambertMaterial, NearestFilter, RepeatWrapping, SRGBColorSpace, Vector3,
} from 'three';
import { GOAL_DEPTH, GOAL_H, GOAL_HALF, HALF_L, POST_R } from '../../match/constants';
import { MeshBuilder } from '../voxel/MeshBuilder';

const CELL = 0.24;

function netTexture() {
  const c = document.createElement('canvas');
  c.width = c.height = 16;
  const ctx = c.getContext('2d')!;
  ctx.clearRect(0, 0, 16, 16);
  ctx.fillStyle = 'rgba(245,247,250,0.92)';
  ctx.fillRect(0, 0, 16, 2);
  ctx.fillRect(0, 0, 2, 16);
  const t = new CanvasTexture(c);
  t.wrapS = t.wrapT = RepeatWrapping;
  t.magFilter = NearestFilter;
  t.minFilter = LinearMipmapLinearFilter;
  t.anisotropy = 4;
  t.colorSpace = SRGBColorSpace;
  return t;
}

export class Goal {
  readonly group = new Group();
  private readonly net: Mesh;
  private readonly rest: Float32Array;
  private readonly offset: Float32Array;
  private readonly velocity: Float32Array;
  private awake = false;

  /** end = -1 é o gol que o time do jogador ataca; 1 é o que ele defende. */
  constructor(readonly end: 1 | -1, postColor = '#f6f6f2') {
    const frame = new MeshBuilder();
    const r = POST_R;
    const back = GOAL_DEPTH;
    for (const s of [-1, 1]) {
      const x = s * (GOAL_HALF + r);
      frame.box(0, x - r, 0, -r, x + r, GOAL_H + r * 2, r, postColor, { shade: [0.82, 1.05] });
      // Suporte traseiro
      frame.box(0, x - 0.04, 0, back - 0.08, x + 0.04, 1.9, back, '#9aa3ad');
      frame.box(0, x - 0.04, 0, 0, x + 0.04, 0.06, back, '#9aa3ad');
    }
    frame.box(0, -GOAL_HALF - r * 2, GOAL_H, -r, GOAL_HALF + r * 2, GOAL_H + r * 2, r, postColor, { shade: [0.86, 1.08] });
    frame.box(0, -GOAL_HALF, 0, back - 0.05, GOAL_HALF, 0.06, back, '#9aa3ad');
    const posts = new Mesh(frame.build(), new MeshLambertMaterial({ vertexColors: true }));
    posts.castShadow = true;

    this.net = new Mesh(this.buildNet(), new MeshLambertMaterial({
      map: netTexture(), transparent: true, side: DoubleSide, depthWrite: false, opacity: 0.9,
    }));
    this.net.renderOrder = 2;
    const pos = this.net.geometry.getAttribute('position').array as Float32Array;
    this.rest = pos.slice();
    this.offset = new Float32Array(pos.length);
    this.velocity = new Float32Array(pos.length);

    this.group.add(posts, this.net);
    this.group.position.z = end * HALF_L;
    if (end === -1) this.group.rotation.y = Math.PI;
  }

  /** Fundo, teto e laterais; em coordenadas locais a rede cresce para +z. */
  private buildNet(): BufferGeometry {
    const pos: number[] = [];
    const nor: number[] = [];
    const uv: number[] = [];
    const idx: number[] = [];
    const topBack = 1.15;
    const patch = (
      a: Vector3, b: Vector3, c: Vector3, d: Vector3, nu: number, nv: number,
    ) => {
      const base = pos.length / 3;
      const n = new Vector3().crossVectors(b.clone().sub(a), d.clone().sub(a)).normalize();
      const w = a.distanceTo(b);
      const h = a.distanceTo(d);
      for (let j = 0; j <= nv; j++) {
        for (let i = 0; i <= nu; i++) {
          const u = i / nu;
          const v = j / nv;
          const p = a.clone().lerp(b, u).lerp(d.clone().lerp(c, u), v);
          pos.push(p.x, p.y, p.z);
          nor.push(n.x, n.y, n.z);
          uv.push((u * w) / CELL, (v * h) / CELL);
        }
      }
      for (let j = 0; j < nv; j++) {
        for (let i = 0; i < nu; i++) {
          const k = base + j * (nu + 1) + i;
          idx.push(k, k + 1, k + nu + 2, k, k + nu + 2, k + nu + 1);
        }
      }
    };
    const G = GOAL_HALF;
    const H = GOAL_H + POST_R;
    const D = GOAL_DEPTH;
    const v = (x: number, y: number, z: number) => new Vector3(x, y, z);
    patch(v(-G, 0, D), v(G, 0, D), v(G, H, topBack), v(-G, H, topBack), 22, 9);
    patch(v(-G, H, 0), v(G, H, 0), v(G, H, topBack), v(-G, H, topBack), 22, 3);
    for (const s of [-1, 1]) patch(v(s * G, 0, 0), v(s * G, 0, D), v(s * G, H, topBack), v(s * G, H, 0), 5, 7);
    const g = new BufferGeometry();
    g.setAttribute('position', new Float32BufferAttribute(pos, 3));
    g.setAttribute('normal', new Float32BufferAttribute(nor, 3));
    g.setAttribute('uv', new Float32BufferAttribute(uv, 2));
    g.setIndex(idx);
    return g;
  }

  /** Empurra a rede no ponto de impacto (coordenadas do mundo). */
  hit(point: Vector3, velocity: Vector3) {
    this.group.updateMatrixWorld();
    const p = this.group.worldToLocal(point.clone());
    const v = velocity.clone().multiplyScalar(0.55);
    if (this.end === -1) {
      v.x *= -1;
      v.z *= -1;
    }
    for (let i = 0; i < this.rest.length; i += 3) {
      const dx = this.rest[i] - p.x;
      const dy = this.rest[i + 1] - p.y;
      const dz = this.rest[i + 2] - p.z;
      const k = Math.exp(-(dx * dx + dy * dy + dz * dz) / 0.75);
      // Perto da trave a rede está presa
      const free = Math.min(1, this.rest[i + 2] / 0.8);
      this.velocity[i] += v.x * k * free;
      this.velocity[i + 1] += v.y * k * free * 0.7;
      this.velocity[i + 2] += v.z * k * free;
    }
    this.awake = true;
  }

  update(dt: number) {
    if (!this.awake) return;
    const attr = this.net.geometry.getAttribute('position');
    const arr = attr.array as Float32Array;
    const step = Math.min(dt, 1 / 40);
    let energy = 0;
    for (let i = 0; i < arr.length; i++) {
      this.velocity[i] += (-150 * this.offset[i] - 6.5 * this.velocity[i]) * step;
      this.offset[i] += this.velocity[i] * step;
      this.offset[i] = Math.max(-0.95, Math.min(0.95, this.offset[i]));
      arr[i] = this.rest[i] + this.offset[i];
      energy += Math.abs(this.offset[i]) + Math.abs(this.velocity[i]) * 0.05;
    }
    attr.needsUpdate = true;
    if (energy < 0.05) this.awake = false;
  }

  dispose() {
    this.group.traverse((o) => {
      if (o instanceof Mesh) {
        o.geometry.dispose();
        (o.material as MeshLambertMaterial).map?.dispose();
        (o.material as MeshLambertMaterial).dispose();
      }
    });
  }
}
