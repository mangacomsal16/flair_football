/** Abertura do jogo: o jogador faz embaixadinha no estádio ao entardecer. */
import { Group, PerspectiveCamera, type Scene } from 'three';
import { CLUBS, getClub } from '../data/clubs';
import { useStage } from '../store/stage';
import { MOODS } from '../three/world/moods';
import { Sky } from '../three/world/sky';
import { createStadium, type StadiumHandle } from '../three/world/stadium';
import { HeroFigure } from './HeroFigure';
import { Lights } from './PitchView';
import type { QualityPreset } from './quality';

const SPOT = { x: 6, z: 15 };

export class MenuView {
  readonly root = new Group();
  readonly camera = new PerspectiveCamera(26, 1, 0.1, 900);
  private readonly stadium: StadiumHandle;
  private readonly lights: Lights;
  private readonly hero: HeroFigure;
  private width = 1;
  private height = 1;
  private cheerIn = 3;
  private clock = 0;

  constructor(private readonly scene: Scene, q: QualityPreset) {
    const mood = MOODS.tarde;
    const { clubId } = useStage.getState();
    const club = clubId ? getClub(clubId) : CLUBS[Math.floor(Math.random() * 12)];
    const visitor = CLUBS.find((c) => c.id !== club.id && c.colors[0] !== club.colors[0])!;
    Sky.applyFog(scene, mood);
    this.stadium = createStadium({ club, visitor, mood, fill: 0.92, density: q.crowd });
    this.stadium.setBoard('FOOTBALL', 'LEGENDS');
    this.lights = new Lights(mood, q.shadow, 9);
    this.lights.focus(SPOT.x, SPOT.z);
    this.hero = new HeroFigure(q.shadow > 0);
    this.hero.root.position.set(SPOT.x, 0, SPOT.z);
    this.root.add(this.stadium.group, this.lights.group, this.hero.root);
    this.update(0);
  }

  resize(width: number, height: number) {
    this.width = width;
    this.height = height;
  }

  update(dt: number) {
    this.clock += dt;
    this.stadium.update(dt);
    this.cheerIn -= dt;
    if (this.cheerIn <= 0) {
      this.cheerIn = 5 + Math.random() * 4;
      this.stadium.cheer('home', 0.6);
    }
    this.hero.update(dt);
    this.hero.aim(this.camera, this.width, this.height, SPOT, dt);
    // Deriva lenta: dá vida sem tirar o personagem do lugar
    this.camera.position.x += Math.sin(this.clock * 0.13) * 0.5;
    this.camera.position.y += 0.05 + Math.sin(this.clock * 0.21) * 0.05;
    this.camera.lookAt(SPOT.x, 1.02, SPOT.z);
    this.camera.updateMatrixWorld();
  }

  dispose() {
    this.hero.dispose();
    this.stadium.dispose();
    this.lights.dispose();
    this.root.removeFromParent();
    this.scene.fog = null;
  }
}
