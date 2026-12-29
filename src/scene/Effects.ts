/** Partículas voxel: grama arrancada, rastro da bola e confete de gol. */
import { BoxGeometry, Color, DynamicDrawUsage, Group, InstancedMesh, MeshBasicMaterial, MeshLambertMaterial, Object3D } from 'three';
import { BALL_R } from '../match/constants';

interface Bit {
  x: number; y: number; z: number;
  vx: number; vy: number; vz: number;
  r: number; vr: number;
  size: number;
  life: number;
  flat: boolean;
}

const o = new Object3D();
const c = new Color();
const rnd = (a: number, b: number) => a + Math.random() * (b - a);

export class Effects {
  readonly root = new Group();
  private readonly bits: InstancedMesh;
  private readonly trail: InstancedMesh;
  private readonly pool: Bit[] = [];
  private cursor = 0;
  private readonly past: { x: number; y: number; z: number }[] = [];
  private readonly max: number;

  constructor(density: number) {
    this.max = Math.round(320 * density);
    this.bits = new InstancedMesh(new BoxGeometry(1, 1, 1), new MeshLambertMaterial(), this.max);
    this.trail = new InstancedMesh(new BoxGeometry(1, 1, 1), new MeshBasicMaterial({ transparent: true, opacity: 0.5, depthWrite: false }), 16);
    for (const m of [this.bits, this.trail]) {
      m.instanceMatrix.setUsage(DynamicDrawUsage);
      m.frustumCulled = false;
      m.setColorAt(0, c.set('#ffffff'));
      this.root.add(m);
    }
    this.trail.count = 0;
    o.scale.setScalar(0);
    o.updateMatrix();
    for (let i = 0; i < this.max; i++) {
      this.pool.push({ x: 0, y: -5, z: 0, vx: 0, vy: 0, vz: 0, r: 0, vr: 0, size: 0, life: 0, flat: false });
      this.bits.setMatrixAt(i, o.matrix);
      this.bits.setColorAt(i, c);
    }
  }

  private spawn(b: Partial<Bit>, hex: string) {
    const i = this.cursor;
    this.cursor = (this.cursor + 1) % this.max;
    Object.assign(this.pool[i], { r: rnd(0, 6), vr: rnd(-9, 9), life: 1, flat: false }, b);
    this.bits.setColorAt(i, c.set(hex));
    if (this.bits.instanceColor) this.bits.instanceColor.needsUpdate = true;
  }

  grass(x: number, z: number, power: number) {
    const n = Math.round(4 + power * 9);
    for (let i = 0; i < n; i++) {
      this.spawn({
        x: x + rnd(-0.15, 0.15), y: 0.06, z: z + rnd(-0.15, 0.15),
        vx: rnd(-1.6, 1.6), vy: rnd(1.4, 3.6) * (0.5 + power * 0.6), vz: rnd(-1.6, 1.6), size: rnd(0.04, 0.09), life: rnd(0.4, 0.8),
      }, Math.random() < 0.75 ? '#3fae5a' : '#7a5a35');
    }
  }

  /** Dois canhões de papel picado ao lado do gol, mais uma chuva sobre a festa. */
  confetti(x: number, z: number, colors: readonly string[]) {
    const n = Math.round(this.max * 0.8);
    for (let i = 0; i < n; i++) {
      const cannon = i % 3 !== 0;
      const side = i % 2 ? 1 : -1;
      this.spawn({
        x: cannon ? x + side * 5.2 : x + rnd(-9, 9),
        y: cannon ? 0.4 : rnd(3, 8),
        z: cannon ? z : z + rnd(2, 13),
        vx: cannon ? -side * rnd(0.4, 5) : rnd(-1, 1),
        vy: cannon ? rnd(6, 12.5) : rnd(-0.5, 1),
        vz: cannon ? rnd(-0.5, 5) : rnd(-1, 1),
        size: rnd(0.1, 0.21), life: rnd(3.2, 5.4), flat: true,
      }, colors[i % colors.length]);
    }
  }

  update(dt: number, ball: { x: number; y: number; z: number }, speed: number) {
    let live = false;
    this.pool.forEach((b, i) => {
      if (b.life <= 0) return;
      live = true;
      b.life -= dt;
      if (b.flat) {
        b.vy = Math.max(-1.6, b.vy - 9 * dt);
        b.vx *= 1 - dt * 0.9;
        b.vz *= 1 - dt * 0.9;
        b.vx += Math.sin(b.r) * dt * 1.6;
      } else b.vy -= 11 * dt;
      b.x += b.vx * dt;
      b.y += b.vy * dt;
      b.z += b.vz * dt;
      if (b.y < 0.03) {
        b.y = 0.03;
        b.vx = b.vz = b.vr = 0;
      } else b.r += b.vr * dt;
      o.position.set(b.x, b.y, b.z);
      o.rotation.set(b.r, b.r * 0.7, b.r * 0.4);
      const s = b.life <= 0 ? 0 : b.size * Math.min(1, b.life * 4);
      o.scale.set(s, b.flat ? s * 0.18 : s, s);
      o.updateMatrix();
      this.bits.setMatrixAt(i, o.matrix);
    });
    if (live) this.bits.instanceMatrix.needsUpdate = true;

    // Rastro só em bola rápida
    if (speed > 13 && dt > 0) this.past.unshift({ x: ball.x, y: ball.y, z: ball.z });
    else this.past.pop();
    if (this.past.length > 16) this.past.length = 16;
    this.past.forEach((p, i) => {
      o.position.set(p.x, p.y, p.z);
      o.rotation.set(0, 0, 0);
      o.scale.setScalar(BALL_R * 1.5 * (1 - i / 17));
      o.updateMatrix();
      this.trail.setMatrixAt(i, o.matrix);
    });
    this.trail.count = this.past.length;
    if (this.past.length) this.trail.instanceMatrix.needsUpdate = true;
  }

  dispose() {
    for (const m of [this.bits, this.trail]) {
      m.geometry.dispose();
      (m.material as MeshLambertMaterial).dispose();
      m.dispose();
    }
  }
}
