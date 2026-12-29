/** Marcações no campo durante a decisão: trajetória prevista, alvo, companheiros livres e corridas. */
import {
  BoxGeometry, Color, DynamicDrawUsage, Group, InstancedMesh, Mesh, MeshBasicMaterial, Object3D, RingGeometry, Vector3,
} from 'three';
import { clamp, clamp01, lerp } from '../core/math';
import { BALL_R, GOAL_H, GOAL_HALF, GOAL_Z } from '../match/constants';
import { groundPass } from '../match/flight';
import type { PitchSession } from '../match/session';
import type { Intent } from '../match/stroke';
import { MeshBuilder } from '../three/voxel/MeshBuilder';

const FREE = new Color('#4be07a');
const RISK = new Color('#ffcf24');
const DANGER = new Color('#ff5a3c');
const CHALK = new Color('#fdfbf0');
const HERO = new Color('#ffcf24');

const PATH = 46;
const RETICLE = 26;
const RINGS = 10;
const CHEVRONS = 24;
const THREAT = 22;

const o = new Object3D();
const a = new Vector3();
const b = new Vector3();
const c = new Color();

export function intentRisk(intent: Intent): 'livre' | 'risco' | 'perigo' {
  if (intent.kind === 'corrida') return 'livre';
  if (intent.kind === 'chute') {
    const off = Math.abs(intent.flight.to.x) > GOAL_HALF || intent.flight.to.y > GOAL_H;
    return intent.blocked ? 'perigo' : off ? 'risco' : 'livre';
  }
  if (intent.receiver < 0) return 'perigo';
  return intent.margin > 0 ? 'perigo' : intent.margin > -0.9 ? 'risco' : 'livre';
}

const RISK_COLOR = { livre: FREE, risco: RISK, perigo: DANGER };

function overlay(opacity = 1) {
  return new MeshBasicMaterial({ transparent: true, opacity, depthWrite: false, fog: false });
}

export class AimGuide {
  readonly root = new Group();
  private readonly path: InstancedMesh;
  private readonly reticle: InstancedMesh;
  private readonly rings: InstancedMesh;
  private readonly chevrons: InstancedMesh;
  private readonly threat: InstancedMesh;
  private readonly ballRing: Mesh;
  private readonly marker: Mesh;
  private clock = 0;
  private ringIn = 0;

  constructor(private readonly session: PitchSession) {
    const box = new BoxGeometry(1, 1, 1);
    this.path = new InstancedMesh(box, overlay(0.96), PATH);
    this.reticle = new InstancedMesh(box, overlay(0.92), RETICLE);
    this.rings = new InstancedMesh(new RingGeometry(0.66, 0.92, 8, 1).rotateX(-Math.PI / 2).rotateY(Math.PI / 8), overlay(0.9), RINGS);
    this.chevrons = new InstancedMesh(box, overlay(0.75), CHEVRONS);
    this.threat = new InstancedMesh(box, overlay(0.85), THREAT);
    for (const m of [this.path, this.reticle, this.rings, this.chevrons, this.threat]) {
      m.instanceMatrix.setUsage(DynamicDrawUsage);
      m.frustumCulled = false;
      m.count = 0;
      m.renderOrder = 5;
      m.setColorAt(0, CHALK);
      this.root.add(m);
    }
    // A trajetória aparece mesmo atrás de corpos, para nunca se perder de vista
    (this.path.material as MeshBasicMaterial).depthTest = false;
    (this.reticle.material as MeshBasicMaterial).depthTest = false;
    this.path.renderOrder = 8;
    this.reticle.renderOrder = 8;

    this.ballRing = new Mesh(new RingGeometry(0.42, 0.56, 8, 1).rotateX(-Math.PI / 2), overlay(0.95));
    (this.ballRing.material as MeshBasicMaterial).color.copy(HERO);
    this.ballRing.renderOrder = 4;

    const arrow = new MeshBuilder();
    for (let i = 0; i < 4; i++) arrow.box(0, -(i + 0.5) * 0.09, i * 0.09, -0.06, (i + 0.5) * 0.09, i * 0.09 + 0.092, 0.06, i === 3 ? '#fff3b8' : '#ffcf24', { shade: [0.95, 1.05] });
    this.marker = new Mesh(arrow.build(), new MeshBasicMaterial({ vertexColors: true, fog: false }));
    this.root.add(this.ballRing, this.marker);
  }

  update(dt: number) {
    this.clock += dt;
    const { session: s } = this;
    const w = s.world;
    const p = s.playable;
    const aiming = !!p?.canDraw;
    this.ringIn = clamp01(this.ringIn + (aiming ? dt * 5 : -dt * 8));

    // Seta do jogador: sempre visível, para você se achar no meio dos 22
    const h = w.hero;
    this.marker.position.set(h.pos.x, 2.42 + Math.sin(this.clock * 4) * 0.07, h.pos.z);
    this.marker.quaternion.copy(s.camera.camera.quaternion);
    const far = this.marker.position.distanceTo(s.camera.camera.position);
    // De perto ela só atrapalharia a visão do gol
    // No banco, a vaga em campo é do substituto: a seta só aparece com o jogador em jogo
    this.marker.visible = h.hero && h.visible && h.anim.name !== 'celebrate' && far > 15;
    this.marker.scale.setScalar(clamp(far / 26, 0.85, 2.6));

    this.ballRing.visible = aiming && !p!.headerAim;
    if (this.ballRing.visible) {
      const k = 1 + Math.sin(this.clock * 6) * 0.14;
      this.ballRing.position.set(w.ball.pos.x, 0.05, w.ball.pos.z);
      this.ballRing.scale.setScalar(k * 1.15);
    }

    this.drawRings(aiming);
    this.drawThreat(aiming);
    const intent = aiming ? s.draft?.intent ?? null : null;
    this.drawPath(intent);
    this.drawReticle(intent);
  }

  /** Anéis sob os companheiros: a visão de jogo define quantos você consegue ler. */
  private drawRings(aiming: boolean) {
    const { world: w, ratings, playable } = this.session;
    let n = 0;
    let k = 0;
    if ((aiming || this.ringIn > 0) && playable?.allowPass !== false && !playable?.headerAim) {
      const from = w.ball.pos;
      const mates = w.agents
        .filter((m) => m.side === 0 && !m.hero && m.visible && m.role !== 'GOL')
        .map((m) => ({ m, d: Math.hypot(m.pos.x - from.x, m.pos.z - from.z) }))
        .filter((e) => e.d < 46 && e.m.pos.z < from.z + 8)
        .sort((p, q) => p.d - q.d)
        .slice(0, RINGS);
      const read = ratings.readableMates();
      const picked = this.session.draft?.intent?.kind === 'passe' ? this.session.draft.intent.receiver : -1;
      mates.forEach(({ m }, i) => {
        const known = i < read;
        if (known) {
          const margin = w.passMargin(groundPass(from.clone(), a.set(m.pos.x, BALL_R, m.pos.z).clone(), 15), 0);
          c.copy(margin > 0 ? DANGER : margin > -0.9 ? RISK : FREE);
        } else c.copy(CHALK);
        const s = this.ringIn * (m.idx === picked ? 1.35 + Math.sin(this.clock * 9) * 0.1 : known ? 1 : 0.7);
        o.position.set(m.pos.x, 0.045, m.pos.z);
        o.rotation.set(0, this.clock * 0.8, 0);
        o.scale.setScalar(Math.max(0.001, s));
        o.updateMatrix();
        this.rings.setMatrixAt(n, o.matrix);
        this.rings.setColorAt(n++, c);
        // Setas de corrida: para onde ele está indo
        const v = Math.hypot(m.vel.x, m.vel.z);
        if (!m.goal || k + 3 > CHEVRONS) return;
        const dx = m.goal.x - m.pos.x;
        const dz = m.goal.z - m.pos.z;
        const len = Math.hypot(dx, dz);
        if (len < 2.5 || v < 0.05) return;
        const yaw = Math.atan2(dx, dz);
        for (let j = 0; j < 3; j++) {
          const along = 1.3 + j * 0.62 + ((this.clock * 1.6) % 0.62);
          for (const side of [-1, 1]) {
            if (k >= CHEVRONS) break;
            o.position.set(m.pos.x + (dx / len) * along, 0.05, m.pos.z + (dz / len) * along);
            o.rotation.set(0, yaw + side * 0.7, 0);
            o.scale.set(0.1, 0.02, 0.4 * this.ringIn);
            o.translateX(side * 0.13);
            o.updateMatrix();
            this.chevrons.setMatrixAt(k, o.matrix);
            this.chevrons.setColorAt(k++, CHALK);
          }
        }
      });
    }
    commit(this.rings, n);
    commit(this.chevrons, k);
  }

  /** Na defesa, tracejado vermelho no caminho provável da bola adversária. */
  private drawThreat(aiming: boolean) {
    const line = aiming ? this.session.playable?.threat?.() : null;
    let n = 0;
    if (line) {
      const [p, q] = line;
      const len = Math.hypot(q.x - p.x, q.z - p.z);
      const count = Math.min(THREAT, Math.max(3, Math.round(len / 0.95)));
      const flow = (this.clock * 1.5) % 1;
      for (let i = 0; i < count; i++) {
        const k = (i + flow) / count;
        o.position.set(lerp(p.x, q.x, k), 0.07, lerp(p.z, q.z, k));
        o.rotation.set(0, Math.atan2(q.x - p.x, q.z - p.z), 0);
        o.scale.set(0.2, 0.06, 0.5);
        o.updateMatrix();
        this.threat.setMatrixAt(n, o.matrix);
        this.threat.setColorAt(n++, DANGER);
      }
    }
    commit(this.threat, n);
  }

  private drawPath(intent: Intent | null) {
    let n = 0;
    if (intent) {
      const color = RISK_COLOR[intentRisk(intent)];
      const run = intent.kind === 'corrida';
      const total = run ? intent.path.length - 1 : 0;
      const flow = (this.clock * 1.7) % 1;
      const point = (k: number, out: Vector3) => {
        if (!run) return intent.flight.at(k * intent.flight.T, out);
        const f = clamp(k, 0, 1) * total;
        const i = Math.min(total - 1, Math.floor(f));
        const p = intent.path[i];
        const q = intent.path[i + 1];
        return out.set(lerp(p.x, q.x, f - i), 0.08, lerp(p.z, q.z, f - i));
      };
      const eye = this.session.camera.camera.position;
      for (let i = 0; i < PATH - 1; i++) {
        const k = (i + flow) / (PATH - 1);
        if (k < 0.025) continue;
        point(k, a);
        point(Math.min(1, k + 0.012), b);
        if (a.distanceToSquared(b) < 1e-7) continue;
        const seg = 0.42 / PATH * (run ? intent.length : intent.flight.dist);
        // Perto da câmera os blocos encolhem para não tapar o campo
        const size = clamp(a.distanceTo(eye) * 0.0072, 0.07, 0.3) * (0.7 + 0.3 * Math.min(1, k * 6));
        o.position.copy(a);
        o.lookAt(b);
        o.scale.set(size, size, Math.max(size, seg));
        o.updateMatrix();
        this.path.setMatrixAt(n, o.matrix);
        c.copy(color).lerp(CHALK, (i % 4 === 0 ? 0.55 : 0.1));
        this.path.setColorAt(n++, c);
      }
    }
    commit(this.path, n);
  }

  /** Mira: o raio mostra o erro provável do seu pé. */
  private drawReticle(intent: Intent | null) {
    let n = 0;
    if (intent && intent.kind !== 'corrida') {
      const shot = intent.kind === 'chute';
      const to = intent.flight.to;
      const r = clamp(intent.sigma * 1.25, 0.28, 4.5);
      const color = RISK_COLOR[intentRisk(intent)];
      const far = to.distanceTo(this.session.camera.camera.position);
      const size = clamp(far * 0.0042, 0.06, 0.2);
      for (let i = 0; i < RETICLE - 2; i++) {
        const ang = (i / (RETICLE - 2)) * Math.PI * 2 + this.clock * 0.7;
        if (shot) o.position.set(to.x + Math.cos(ang) * r, Math.max(0.04, to.y + Math.sin(ang) * r * 0.55), GOAL_Z + 0.05);
        else o.position.set(to.x + Math.cos(ang) * r, 0.07, to.z + Math.sin(ang) * r);
        o.rotation.set(0, 0, 0);
        o.scale.setScalar(size);
        o.updateMatrix();
        this.reticle.setMatrixAt(n, o.matrix);
        this.reticle.setColorAt(n++, color);
      }
      for (const [x, y] of [[1, 0], [0, 1]]) {
        o.position.set(to.x, shot ? to.y : 0.07, shot ? GOAL_Z + 0.05 : to.z);
        o.rotation.set(0, 0, 0);
        o.scale.set(size + x * size * 4, shot ? size + y * size * 4 : size, shot ? size : size + y * size * 4);
        o.updateMatrix();
        this.reticle.setMatrixAt(n, o.matrix);
        this.reticle.setColorAt(n++, CHALK);
      }
    }
    commit(this.reticle, n);
  }

  dispose() {
    this.root.traverse((x) => {
      if (x instanceof Mesh) {
        x.geometry.dispose();
        (x.material as MeshBasicMaterial).dispose();
      }
    });
  }
}

function commit(m: InstancedMesh, n: number) {
  m.count = n;
  if (!n) return;
  m.instanceMatrix.needsUpdate = true;
  if (m.instanceColor) m.instanceColor.needsUpdate = true;
}

/** Alvo pendurado, bonecos de barreira e linha de chegada dos treinos. */
export function buildTarget(r: number): Mesh {
  const k = new MeshBuilder();
  const n = 13;
  const s = (r * 2) / n;
  const colors = ['#e5482d', '#fdfbf0', '#e5482d', '#fdfbf0', '#ffcf24'];
  for (let i = 0; i < n; i++) {
    for (let j = 0; j < n; j++) {
      const x = i + 0.5 - n / 2;
      const y = j + 0.5 - n / 2;
      const d = Math.hypot(x, y) / (n / 2);
      if (d > 1.02) continue;
      const hex = colors[Math.min(4, Math.floor((1.02 - d) * 5))];
      k.box(0, x * s - s / 2, y * s - s / 2, -0.05, x * s + s / 2, y * s + s / 2, 0.05, hex, { shade: [1, 1] });
    }
  }
  return new Mesh(k.build(), new MeshBasicMaterial({ vertexColors: true }));
}

export function buildDummy(): MeshBuilder {
  const k = new MeshBuilder();
  k.box(0, -0.34, 0, -0.26, 0.34, 0.07, 0.26, '#22242a');
  k.box(0, -0.05, 0.07, -0.05, 0.05, 0.5, 0.05, '#8d969c');
  k.box(0, -0.27, 0.5, -0.07, 0.27, 1.36, 0.07, '#ffcf24', { shade: [0.8, 1.05] });
  k.box(0, -0.275, 0.72, -0.075, 0.275, 0.9, 0.075, '#22242a', { shade: [1, 1] });
  k.box(0, -0.36, 1.12, -0.065, 0.36, 1.36, 0.065, '#ffcf24', { shade: [0.9, 1.05] });
  k.box(0, -0.06, 1.36, -0.05, 0.06, 1.44, 0.05, '#ffcf24');
  k.box(0, -0.17, 1.44, -0.07, 0.17, 1.8, 0.07, '#ffcf24', { shade: [0.9, 1.1] });
  return k;
}

export function buildFinish(): Mesh {
  const k = new MeshBuilder();
  for (let i = -10; i < 10; i++) k.box(0, i * 1.6, 0, -0.25, i * 1.6 + 1.6, 0.05, 0.25, i % 2 ? '#ffcf24' : '#fdfbf0', { shade: [1, 1] });
  for (const s of [-1, 1]) {
    k.box(0, s * 16 - 0.08, 0, -0.08, s * 16 + 0.08, 2.4, 0.08, '#fdfbf0');
    k.box(0, s * 16 - (s > 0 ? 1.3 : 0), 1.7, -0.03, s * 16 + (s > 0 ? 0 : 1.3), 2.4, 0.03, '#e5482d');
  }
  return new Mesh(k.build(), new MeshBasicMaterial({ vertexColors: true }));
}

