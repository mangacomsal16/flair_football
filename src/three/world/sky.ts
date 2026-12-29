/** Céu em degradê, sol pixelado e nuvens de blocos. */
import {
  BackSide, BufferAttribute, Color, Fog, Group, Mesh, MeshBasicMaterial, PlaneGeometry, SphereGeometry, Vector3, type Scene,
} from 'three';
import { smoothstep } from '../../core/math';
import { Rng } from '../../core/rng';
import { MeshBuilder } from '../voxel/MeshBuilder';
import type { Mood } from './moods';

export class Sky {
  readonly group = new Group();
  private readonly clouds: Mesh;

  constructor(mood: Mood, seed = 4) {
    const dome = new SphereGeometry(420, 24, 16);
    const top = new Color(mood.skyTop);
    const low = new Color(mood.skyLow);
    const pos = dome.getAttribute('position');
    const colors = new Float32Array(pos.count * 3);
    const c = new Color();
    for (let i = 0; i < pos.count; i++) {
      c.copy(low).lerp(top, smoothstep((pos.getY(i) / 420) * 2.1 + 0.04)).toArray(colors, i * 3);
    }
    dome.setAttribute('color', new BufferAttribute(colors, 3));
    const domeMesh = new Mesh(dome, new MeshBasicMaterial({ vertexColors: true, side: BackSide, fog: false, depthWrite: false }));
    domeMesh.renderOrder = -10;
    this.group.add(domeMesh);

    // Disco do sol (ou da lua) em pixels
    const disc = new MeshBuilder();
    const r = 5;
    for (let i = -r; i < r; i++) {
      for (let j = -r; j < r; j++) {
        if ((i + 0.5) ** 2 + (j + 0.5) ** 2 <= r * r - 1) disc.box(0, i, j, 0, i + 1, j + 1, 0.1, mood.lamps ? '#e8eefc' : '#fff3c9', { shade: [1, 1] });
      }
    }
    const sun = new Mesh(disc.build(), new MeshBasicMaterial({ vertexColors: true, fog: false }));
    const dir = new Vector3(-mood.sunDir[0], mood.sunDir[1] * 0.62, -150).normalize();
    sun.position.copy(dir.multiplyScalar(390));
    sun.lookAt(0, 0, 0);
    sun.scale.setScalar(mood.lamps ? 2.2 : 3.4);
    this.group.add(sun);

    const rng = new Rng(seed);
    const b = new MeshBuilder();
    for (let i = 0; i < 26; i++) {
      const a = rng.range(0, Math.PI * 2);
      const d = rng.range(150, 330);
      const cx = Math.cos(a) * d;
      const cz = Math.sin(a) * d;
      const cy = rng.range(72, 130);
      const n = rng.int(3, 6);
      for (let k = 0; k < n; k++) {
        const w = rng.range(10, 24);
        const dd = rng.range(8, 16);
        const h = rng.range(3, 6);
        const x = cx + (k - n / 2) * 9;
        const z = cz + rng.range(-6, 6);
        b.box(0, x - w / 2, cy, z - dd / 2, x + w / 2, cy + h, z + dd / 2, mood.cloud, { shade: [0.86, 1] });
      }
    }
    this.clouds = new Mesh(b.build(), new MeshBasicMaterial({ vertexColors: true, fog: false, transparent: true, opacity: mood.lamps ? 0.35 : 0.9 }));
    this.group.add(this.clouds);

    if (mood.lamps) {
      const stars = new MeshBuilder();
      for (let i = 0; i < 130; i++) {
        const a = rng.range(0, Math.PI * 2);
        const e = rng.range(0.25, 1.4);
        const v = new Vector3(Math.cos(a) * Math.cos(e), Math.sin(e), Math.sin(a) * Math.cos(e)).multiplyScalar(400);
        const s = rng.range(0.5, 1.2);
        stars.box(0, v.x - s, v.y - s, v.z - s, v.x + s, v.y + s, v.z + s, '#dfe9ff', { shade: [1, 1] });
      }
      this.group.add(new Mesh(stars.build(), new MeshBasicMaterial({ vertexColors: true, fog: false })));
    }
  }

  update(dt: number) {
    this.clouds.rotation.y += dt * 0.004;
  }

  static applyFog(scene: Scene, mood: Mood) {
    scene.fog = new Fog(mood.fog, 120, 430);
    scene.background = new Color(mood.skyLow);
  }

  dispose() {
    this.group.traverse((o) => {
      if (o instanceof Mesh) {
        o.geometry.dispose();
        (o.material as MeshBasicMaterial).dispose();
      }
    });
  }
}

/** Chão além do estádio. */
export function createGround(color: string): Mesh {
  const mesh = new Mesh(new PlaneGeometry(900, 900), new MeshBasicMaterial({ color }));
  mesh.rotation.x = -Math.PI / 2;
  mesh.position.y = -0.12;
  return mesh;
}
