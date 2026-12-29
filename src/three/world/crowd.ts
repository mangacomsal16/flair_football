/** Torcida: milhares de bonecos em um único InstancedMesh, animados no vertex shader. */
import {
  Color, DoubleSide, InstancedBufferAttribute, InstancedMesh, Matrix4, MeshLambertMaterial, Quaternion, Vector2, Vector3,
  type Material, type WebGLProgramParametersWithUniforms,
} from 'three';
import { damp } from '../../core/math';
import { Rng } from '../../core/rng';
import { SKIN_TONES } from '../../data/appearance';
import { MeshBuilder } from '../voxel/MeshBuilder';

export interface Seat {
  x: number;
  y: number;
  z: number;
  ry: number;
  away: boolean;
}

interface CrowdUniforms {
  uTime: { value: number };
  /** Empolgação de 0 a 1: x = mandante, y = visitante. */
  uExcite: { value: Vector2 };
}

const VERTEX_HEAD = /* glsl */ `
attribute float aPart;
attribute vec3 aAlt;
attribute vec2 aSeat;
uniform float uTime;
uniform vec2 uExcite;
`;

function patchMaterial(material: Material, uniforms: CrowdUniforms, motion: string) {
  material.onBeforeCompile = (shader: WebGLProgramParametersWithUniforms) => {
    Object.assign(shader.uniforms, uniforms);
    shader.vertexShader = VERTEX_HEAD + shader.vertexShader
      .replace('#include <color_vertex>', '#include <color_vertex>\n if (aPart > 0.5) vColor.rgb = color * aAlt;')
      .replace('#include <begin_vertex>', `#include <begin_vertex>
 float ex = mix(uExcite.x, uExcite.y, aSeat.y);
 ${motion}`);
  };
}

export class Crowd {
  readonly people: InstancedMesh;
  readonly flags: InstancedMesh;
  private readonly uniforms: CrowdUniforms = { uTime: { value: 0 }, uExcite: { value: new Vector2(0.12, 0.1) } };
  private readonly excite = { home: 0.12, away: 0.1 };

  constructor(seats: Seat[], homeColors: readonly string[], awayColors: readonly string[], seed: number) {
    const rng = new Rng(seed);
    const body = new MeshBuilder();
    body.box(0, -0.25, 0, -0.17, 0.25, 0.62, 0.17, '#ffffff', { shade: [0.62, 1] });
    body.box(1, -0.16, 0.62, -0.16, 0.16, 0.95, 0.16, '#ffffff', { shade: [0.82, 1.05] });
    // Braços: sobem quando a torcida vibra
    body.box(2, -0.36, 0.18, -0.09, -0.25, 0.6, 0.09, '#ffffff', { shade: [0.8, 1] });
    body.box(2, 0.25, 0.18, -0.09, 0.36, 0.6, 0.09, '#ffffff', { shade: [0.8, 1] });
    const material = new MeshLambertMaterial({ vertexColors: true });
    patchMaterial(material, this.uniforms, `
 float ph = aSeat.x * 6.283;
 float hop = abs(sin(uTime * (3.2 + aSeat.x * 2.4) + ph));
 transformed.y += hop * (0.03 + ex * 0.42);
 if (aPart > 1.5) transformed.y += clamp(ex * 1.5 - aSeat.x * 0.5, 0.0, 1.0) * 0.52;
 transformed.x += sin(uTime * 1.7 + ph) * 0.05;`);
    this.people = new InstancedMesh(body.build(false, true), material, Math.max(1, seats.length));
    this.people.frustumCulled = false;
    this.people.count = seats.length;

    const m = new Matrix4();
    const q = new Quaternion();
    const up = new Vector3(0, 1, 0);
    const p = new Vector3();
    const s = new Vector3();
    const c = new Color();
    const alt = new Float32Array(seats.length * 3);
    const seat = new Float32Array(seats.length * 2);
    const neutral = ['#e8e6de', '#2c2f36', '#8c929c', '#3e5f8a', '#c9a25b'];
    seats.forEach((one, i) => {
      const k = rng.range(0.92, 1.12);
      q.setFromAxisAngle(up, one.ry + rng.range(-0.25, 0.25));
      m.compose(p.set(one.x, one.y, one.z), q, s.set(k, k * rng.range(0.95, 1.08), k));
      this.people.setMatrixAt(i, m);
      const pool = one.away ? awayColors : homeColors;
      c.set(rng.chance(0.84) ? rng.weighted(pool, (x) => (x === pool[0] ? 3 : x === pool[1] ? 2 : 0.6)) : rng.pick(neutral));
      c.multiplyScalar(rng.range(0.82, 1.08));
      this.people.setColorAt(i, c);
      c.set(rng.pick(SKIN_TONES)).toArray(alt, i * 3);
      seat[i * 2] = rng.next();
      seat[i * 2 + 1] = one.away ? 1 : 0;
    });
    this.people.geometry.setAttribute('aAlt', new InstancedBufferAttribute(alt, 3));
    this.people.geometry.setAttribute('aSeat', new InstancedBufferAttribute(seat, 2));

    this.flags = this.buildFlags(seats, homeColors, awayColors, rng);
  }

  private buildFlags(seats: Seat[], home: readonly string[], away: readonly string[], rng: Rng): InstancedMesh {
    const flag = new MeshBuilder();
    // Pano em fatias para ondular; três faixas horizontais
    for (let i = 0; i < 8; i++) {
      for (let r = 0; r < 3; r++) {
        const x = i * 0.28;
        flag.box(r === 1 ? 1 : 0, x, 2.1 + r * 0.42, -0.015, x + 0.29, 2.1 + (r + 1) * 0.42, 0.015, '#ffffff', { shade: [0.94, 1] });
      }
    }
    flag.box(3, -0.05, 0, -0.03, 0.02, 3.45, 0.03, '#ffffff');
    const material = new MeshLambertMaterial({ vertexColors: true, side: DoubleSide });
    patchMaterial(material, this.uniforms, `
 float wave = uTime * 5.0 + aSeat.x * 20.0;
 if (aPart < 2.5) {
   transformed.z += sin(position.x * 3.0 - wave) * 0.16 * position.x;
   transformed.y += cos(position.x * 2.2 - wave) * 0.05 * position.x;
 }
 float sway = sin(uTime * (1.4 + ex) + aSeat.x * 6.28) * (0.12 + ex * 0.2);
 transformed.x += transformed.y * sway;`);
    const count = Math.min(70, Math.floor(seats.length / 60));
    const mesh = new InstancedMesh(flag.build(false, true), material, Math.max(1, count));
    mesh.count = count;
    mesh.frustumCulled = false;
    const m = new Matrix4();
    const c = new Color();
    const alt = new Float32Array(Math.max(1, count) * 3);
    const seat = new Float32Array(Math.max(1, count) * 2);
    for (let i = 0; i < count; i++) {
      const one = rng.pick(seats);
      m.makeRotationY(one.ry + rng.range(-0.5, 0.5));
      m.setPosition(one.x, one.y + 0.2, one.z);
      mesh.setMatrixAt(i, m);
      const pool = one.away ? away : home;
      mesh.setColorAt(i, c.set(pool[0]));
      c.set(pool[1]).toArray(alt, i * 3);
      seat[i * 2] = rng.next();
      seat[i * 2 + 1] = one.away ? 1 : 0;
    }
    mesh.geometry.setAttribute('aAlt', new InstancedBufferAttribute(alt, 3));
    mesh.geometry.setAttribute('aSeat', new InstancedBufferAttribute(seat, 2));
    return mesh;
  }

  cheer(side: 'home' | 'away', strength: number) {
    this.excite[side] = Math.max(this.excite[side], strength);
  }

  update(dt: number) {
    this.uniforms.uTime.value += dt;
    this.excite.home = damp(this.excite.home, 0.12, 0.42, dt);
    this.excite.away = damp(this.excite.away, 0.1, 0.42, dt);
    const u = this.uniforms.uExcite.value;
    u.x = damp(u.x, this.excite.home, 7, dt);
    u.y = damp(u.y, this.excite.away, 7, dt);
  }

  dispose() {
    for (const mesh of [this.people, this.flags]) {
      mesh.geometry.dispose();
      (mesh.material as Material).dispose();
      mesh.dispose();
    }
  }
}
