/** O personagem do jogador nas telas de menu: troca de visual ao vivo, poses, giro e enquadramento. */
import { Group, MathUtils, type Mesh, type PerspectiveCamera } from 'three';
import { clamp, damp, lerp } from '../core/math';
import { useStage, type Frame, type Zoom } from '../store/stage';
import { Character, makeAnim } from '../three/character/Character';
import { juggleBall } from '../three/character/poses';
import type { CharacterSpec } from '../three/character/body';
import { UNIT } from '../three/character/body';
import { createBall } from '../three/world/ballMesh';

/** Centro e altura visível, em metros, para cada enquadramento. */
const FRAMING: Record<Zoom, { y: number; h: number; pitch: number }> = {
  corpo: { y: 0.98, h: 2.3, pitch: 0.03 },
  costas: { y: 1.02, h: 2.2, pitch: 0.03 },
  rosto: { y: 1.62, h: 0.86, pitch: 0 },
  pes: { y: 0.32, h: 0.95, pitch: 0.3 },
};

const FOV = 26;

export class HeroFigure {
  readonly root = new Group();
  private character: Character | null = null;
  private spec: CharacterSpec | null = null;
  private readonly anim = makeAnim();
  private readonly ball: Mesh = createBall();
  private yaw = 0;
  private y = FRAMING.corpo.y;
  private h = FRAMING.corpo.h;
  private pitch = FRAMING.corpo.pitch;
  private frame: Frame | null = null;
  private actId = -1;
  private actLeft = 0;

  constructor(private readonly shadows: boolean, private readonly facing = 0) {
    this.ball.visible = false;
    // Em campo a bola é maior que a real para ser lida de longe; aqui ela fica perto
    this.ball.scale.setScalar(0.72);
    this.root.add(this.ball);
  }

  get present(): boolean {
    return !!this.character;
  }

  update(dt: number) {
    const s = useStage.getState();
    if (s.spec !== this.spec) this.dress(s.spec);
    if (s.act && s.act.id !== this.actId) {
      const first = this.actId === -1;
      this.actId = s.act.id;
      if (!first || s.act.dur > 0) {
        this.start(s.act.name);
        this.anim.celebration = s.act.celebration ?? this.anim.celebration;
        this.anim.dur = s.act.dur || 1;
        this.actLeft = s.act.dur || Infinity;
      }
    }
    if (this.actLeft > 0) {
      this.actLeft -= dt;
      if (this.actLeft <= 0) this.start(s.rest);
    } else if (this.anim.name !== s.rest) this.start(s.rest);
    this.anim.t += dt;

    const turn = s.zoom === 'costas' ? Math.PI : 0;
    this.yaw = damp(this.yaw, s.spin + turn, 9, dt);
    this.root.rotation.y = this.facing + this.yaw;
    const f = FRAMING[s.zoom];
    this.y = damp(this.y, f.y, 6, dt);
    this.h = damp(this.h, f.h, 6, dt);
    this.pitch = damp(this.pitch, f.pitch, 6, dt);

    // Sem janela reservada, a tela é só de dados: o cenário fica vazio
    this.root.visible = !!s.frame;
    this.character?.update(dt, this.anim, 0);
    this.ball.visible = this.anim.name === 'juggle' && !!this.character;
    if (this.ball.visible) {
      const p = juggleBall(this.anim.t);
      const k = UNIT * ((this.spec?.appearance.height ?? 180) / 180);
      this.ball.position.set(p.x * k, p.y * k, p.z * k);
      this.ball.rotation.x -= dt * 7;
    }
  }

  private start(name: typeof this.anim.name) {
    this.anim.name = name;
    this.anim.t = 0;
  }

  private dress(spec: CharacterSpec | null) {
    const old = this.character;
    this.spec = spec;
    this.character = null;
    if (spec) {
      this.character = new Character(spec, this.shadows);
      this.character.setScale(1);
      this.root.add(this.character.group);
      if (old) this.character.adopt(old);
    }
    old?.dispose();
  }

  /**
   * Coloca a câmera para o personagem caber na área reservada pela interface.
   * O resto da tela mostra a continuação do mesmo cenário (view offset).
   */
  aim(camera: PerspectiveCamera, width: number, height: number, at: { x: number; z: number }, dt: number) {
    const want = useStage.getState().frame ?? { x: 0, y: 0, w: width, h: height };
    if (!this.frame || dt === 0) this.frame = { ...want };
    else {
      const k = 1 - Math.exp(-10 * dt);
      for (const key of ['x', 'y', 'w', 'h'] as const) this.frame[key] = lerp(this.frame[key], want[key], k);
    }
    const f = this.frame;
    const w = Math.max(40, f.w);
    const h = Math.max(40, f.h);
    // Área estreita: afasta até a largura dos ombros caber
    const tall = Math.max(this.h, (this.h * 0.52 * h) / w);
    const dist = tall / 2 / Math.tan(MathUtils.degToRad(FOV / 2));
    camera.fov = FOV;
    camera.aspect = w / h;
    camera.position.set(
      at.x + Math.sin(this.facing) * dist * Math.cos(this.pitch),
      Math.max(0.12, this.y + Math.sin(this.pitch) * dist),
      at.z + Math.cos(this.facing) * dist * Math.cos(this.pitch),
    );
    camera.lookAt(at.x, this.y, at.z);
    camera.setViewOffset(w, h, -f.x, -f.y, width, height);
    camera.near = clamp(dist * 0.1, 0.05, 1);
    camera.updateProjectionMatrix();
    camera.updateMatrixWorld();
  }

  dispose() {
    this.character?.dispose();
    this.ball.geometry.dispose();
    (this.ball.material as { dispose(): void }).dispose();
    this.root.removeFromParent();
  }
}
