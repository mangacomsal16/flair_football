/** Desenha uma PitchSession: estádio, 22 personagens, bola, guias e efeitos. */
import {
  AmbientLight, CircleGeometry, Color, DirectionalLight, Group, HemisphereLight, InstancedMesh, Matrix4, Mesh, MeshBasicMaterial,
  MeshLambertMaterial, Vector3, type Scene,
} from 'three';
import { clamp } from '../core/math';
import { BALL_R, GOAL_Z } from '../match/constants';
import { DrillSession, type PitchSession } from '../match/session';
import { ARCADE_SCALE, Character } from '../three/character/Character';
import type { CharacterSpec } from '../three/character/body';
import { createBall, rollBall } from '../three/world/ballMesh';
import { MOODS, type Mood } from '../three/world/moods';
import { Sky } from '../three/world/sky';
import { createStadium, createTrainingGround, type StadiumHandle } from '../three/world/stadium';
import { AimGuide, buildDummy, buildFinish, buildTarget } from './AimGuide';
import { Effects } from './Effects';
import type { QualityPreset } from './quality';

/** Luzes no padrão do jogo; o sol acompanha o foco para as sombras ficarem nítidas. */
export class Lights {
  readonly group = new Group();
  readonly sun: DirectionalLight;
  private readonly dir: Vector3;

  constructor(mood: Mood, shadowSize: number, reach = 34) {
    this.dir = new Vector3(...mood.sunDir).multiplyScalar(1.2);
    this.sun = new DirectionalLight(mood.sun, mood.sunIntensity);
    this.sun.castShadow = shadowSize > 0;
    this.sun.shadow.mapSize.set(shadowSize || 512, shadowSize || 512);
    Object.assign(this.sun.shadow.camera, { left: -reach, right: reach, top: reach, bottom: -reach, near: 1, far: 220 });
    this.sun.shadow.bias = -0.0006;
    this.sun.shadow.normalBias = 0.03;
    this.group.add(
      new HemisphereLight(mood.hemiSky, mood.hemiGround, mood.hemi),
      new AmbientLight('#ffffff', mood.ambient), this.sun, this.sun.target,
    );
    this.focus(0, 0);
  }

  focus(x: number, z: number) {
    // Passos inteiros evitam que a borda das sombras trema
    const fx = Math.round(x / 2) * 2;
    const fz = Math.round(z / 2) * 2;
    this.sun.position.set(this.dir.x + fx, this.dir.y, this.dir.z + fz);
    this.sun.target.position.set(fx, 0, fz);
  }

  dispose() {
    this.sun.shadow.map?.dispose();
    this.sun.dispose();
  }
}

const m4 = new Matrix4();

export class PitchView {
  readonly root = new Group();
  private readonly stadium: StadiumHandle;
  private readonly lights: Lights;
  private readonly chars: Character[];
  private readonly specs: CharacterSpec[];
  private readonly shadows: boolean;
  private readonly ball = createBall();
  private readonly shade: Mesh;
  private readonly guide: AimGuide;
  private readonly fx: Effects;
  private readonly offWorld: () => void;
  private readonly lastBall = new Vector3();
  private lastClock = 0;
  private boardWait = 0;
  private target: { mesh: Mesh; r: number } | null = null;
  private dummies: InstancedMesh | null = null;
  private finish: Mesh | null = null;

  constructor(private readonly scene: Scene, private readonly session: PitchSession, q: QualityPreset) {
    const { venue } = session;
    const mood = MOODS[venue.mood];
    Sky.applyFog(scene, mood);
    this.lights = new Lights(mood, q.shadow);
    this.stadium = venue.kind === 'estadio'
      ? createStadium({ club: venue.club, visitor: venue.visitor, mood, fill: venue.fill, density: q.crowd })
      : createTrainingGround(mood, q.crowd);
    this.root.add(this.stadium.group, this.lights.group);

    this.shadows = q.shadow > 0;
    this.specs = session.world.agents.map((a) => a.profile.spec);
    this.chars = this.specs.map((spec) => this.character(spec));

    this.shade = new Mesh(
      new CircleGeometry(BALL_R * 1.25, 10).rotateX(-Math.PI / 2),
      new MeshBasicMaterial({ color: new Color('#0c2415'), transparent: true, opacity: 0.45, depthWrite: false }),
    );
    this.fx = new Effects(q.crowd);
    this.guide = new AimGuide(session);
    this.root.add(this.ball, this.shade, this.fx.root, this.guide.root);

    this.offWorld = session.world.on((e) => {
      const w = session.world;
      switch (e.type) {
        case 'kick':
          if (!e.header) this.fx.grass(w.ball.pos.x, w.ball.pos.z, e.power);
          break;
        case 'tackle': {
          const at = w.agents[e.by].pos;
          this.fx.grass(at.x, at.z, 0.9);
          break;
        }
        case 'net':
          (e.end === -1 ? this.stadium.attack : this.stadium.defend).hit(e.point, e.vel);
          break;
        case 'goal': {
          if (e.side !== 0) break;
          const club = venue.kind === 'estadio' ? w.hero.profile.spec.crest : undefined;
          this.fx.confetti(0, GOAL_Z + 1, club ?? ['#ffcf24', '#1f9d4d', '#2456d6']);
          break;
        }
      }
    });
    session.camera.cut();
    this.lastClock = session.world.clock;
    this.update(0);
  }

  private character(spec: CharacterSpec): Character {
    const ch = new Character(spec, this.shadows);
    ch.setScale(ARCADE_SCALE);
    this.root.add(ch.group);
    return ch;
  }

  update(dt: number) {
    const { session: s } = this;
    s.update(dt);
    const w = s.world;
    const step = Math.max(0, w.clock - this.lastClock);
    this.lastClock = w.clock;

    w.agents.forEach((a, i) => {
      if (a.profile.spec !== this.specs[i]) {
        this.chars[i].dispose();
        this.specs[i] = a.profile.spec;
        this.chars[i] = this.character(a.profile.spec);
      }
      const ch = this.chars[i];
      const dummy = this.isDummy(i);
      ch.group.visible = a.visible && !dummy;
      if (!ch.group.visible) return;
      ch.group.position.set(a.pos.x, 0, a.pos.z);
      ch.group.rotation.y = a.heading;
      ch.update(step, a.anim, Math.hypot(a.vel.x, a.vel.z), a.look);
    });

    const p = w.ball.pos;
    this.ball.position.copy(p);
    rollBall(this.ball, p.x - this.lastBall.x, p.z - this.lastBall.z);
    const speed = step > 0 ? this.lastBall.distanceTo(p) / step : 0;
    this.lastBall.copy(p);
    this.shade.position.set(p.x, 0.03, p.z);
    this.shade.scale.setScalar(clamp(1.15 - p.y * 0.07, 0.4, 1.15));

    for (const [side, strength] of s.cheers.splice(0)) this.stadium.cheer(side, strength);
    this.stadium.update(dt);
    this.fx.update(s.paused ? 0 : Math.max(step, dt * 0.35), p, speed);
    if (s instanceof DrillSession) this.syncDrill(s);
    this.guide.update(dt);
    this.lights.focus(p.x * 0.7, p.z - 6);

    this.boardWait -= dt;
    if (this.boardWait <= 0) {
      this.boardWait = 0.5;
      this.stadium.setBoard(...s.board());
    }
  }

  get camera() {
    return this.session.camera.camera;
  }

  resize(width: number, height: number) {
    this.session.camera.setAspect(width / Math.max(1, height));
  }

  private isDummy(i: number): boolean {
    return this.session instanceof DrillSession && this.session.run.scene.dummies.includes(i);
  }

  private syncDrill(s: DrillSession) {
    const { target, dummies, finish } = s.run.scene;
    if (target && this.target?.r !== target.r) {
      this.clearTarget();
      this.target = { mesh: buildTarget(target.r), r: target.r };
      this.root.add(this.target.mesh);
    }
    if (this.target) {
      this.target.mesh.visible = !!target;
      if (target) {
        const pulse = target.hit ? 1.12 : 1 + Math.sin(performance.now() / 300) * 0.03;
        this.target.mesh.position.set(target.x, target.y, GOAL_Z - 0.35);
        this.target.mesh.scale.setScalar(pulse);
      }
    }
    if (dummies.length && !this.dummies) {
      this.dummies = new InstancedMesh(buildDummy().build(), new MeshLambertMaterial({ vertexColors: true }), 8);
      this.dummies.castShadow = true;
      this.dummies.frustumCulled = false;
      this.root.add(this.dummies);
    }
    if (this.dummies) {
      dummies.forEach((idx, i) => {
        const a = s.world.agents[idx];
        this.dummies!.setMatrixAt(i, m4.makeScale(1.1, 1.1, 1.1).setPosition(a.pos.x, 0, a.pos.z));
      });
      this.dummies.count = dummies.length;
      this.dummies.instanceMatrix.needsUpdate = true;
    }
    if (finish !== null && !this.finish) {
      this.finish = buildFinish();
      this.root.add(this.finish);
    }
    if (this.finish) {
      this.finish.visible = finish !== null;
      this.finish.position.z = finish ?? 0;
    }
  }

  private clearTarget() {
    if (!this.target) return;
    this.target.mesh.removeFromParent();
    this.target.mesh.geometry.dispose();
    (this.target.mesh.material as MeshBasicMaterial).dispose();
    this.target = null;
  }

  dispose() {
    this.offWorld();
    this.clearTarget();
    for (const m of [this.dummies, this.finish, this.ball, this.shade]) {
      if (!m) continue;
      m.geometry.dispose();
      (m.material as MeshLambertMaterial).dispose();
    }
    this.chars.forEach((c) => c.dispose());
    this.guide.dispose();
    this.fx.dispose();
    this.stadium.dispose();
    this.lights.dispose();
    this.root.removeFromParent();
    this.scene.fog = null;
  }
}
