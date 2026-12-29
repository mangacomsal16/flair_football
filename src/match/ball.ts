/**
 * Física livre da bola: gravidade, arrasto, quique, rolagem, traves e rede.
 * Um integrador próprio com subpassos resolve tudo o que o jogo precisa e evita
 * carregar um motor de física genérico (WASM) por causa de um único corpo.
 */
import { Vector3 } from 'three';
import { BALL_R, GOAL_DEPTH, GOAL_H, GOAL_HALF, GRAVITY, HALF_L, HALF_W, POST_R } from './constants';

export type BallHit =
  | { type: 'bounce'; speed: number }
  | { type: 'post'; speed: number }
  | { type: 'net'; end: 1 | -1; point: Vector3; vel: Vector3 }
  | { type: 'goal'; end: 1 | -1 }
  | { type: 'out'; over: 'lateral' | 'fundo' };

export class Ball {
  readonly pos = new Vector3(0, BALL_R, 0);
  readonly vel = new Vector3();
  /** Já saiu ou entrou: os avisos disparam uma vez por jogada. */
  private reported = false;
  private inGoal: 0 | 1 | -1 = 0;

  place(x: number, z: number, y = BALL_R) {
    this.pos.set(x, y, z);
    this.vel.set(0, 0, 0);
    this.reported = false;
    this.inGoal = 0;
  }

  get speed() {
    return this.vel.length();
  }

  step(dt: number, hit: (h: BallHit) => void) {
    const n = Math.max(1, Math.min(24, Math.ceil((this.vel.length() * dt) / 0.08)));
    const h = dt / n;
    for (let i = 0; i < n; i++) this.substep(h, hit);
  }

  private substep(h: number, hit: (h: BallHit) => void) {
    const { pos, vel } = this;
    const airborne = pos.y > BALL_R + 0.01 || Math.abs(vel.y) > 0.05;
    const prevZ = pos.z;

    if (airborne) {
      vel.y -= GRAVITY * h;
      const drag = 0.012 * vel.length();
      vel.multiplyScalar(Math.max(0, 1 - drag * h));
    } else {
      const s = Math.hypot(vel.x, vel.z);
      if (s > 0) {
        const k = Math.max(0, s - (2.1 + s * 0.24) * h) / s;
        vel.x *= k;
        vel.z *= k;
      }
    }
    pos.addScaledVector(vel, h);

    if (pos.y < BALL_R) {
      pos.y = BALL_R;
      if (vel.y < -0.9) {
        hit({ type: 'bounce', speed: -vel.y });
        vel.y *= -0.56;
        vel.x *= 0.84;
        vel.z *= 0.84;
      } else vel.y = 0;
    }

    this.collideFrame(hit);
    if (this.inGoal) this.collideNet(hit);
    else this.checkLines(prevZ, hit);
    this.collideBoards();
  }

  private collideFrame(hit: (h: BallHit) => void) {
    const { pos, vel } = this;
    const end = pos.z < 0 ? -1 : 1;
    const gz = end * HALF_L;
    if (Math.abs(pos.z - gz) > 0.6) return;
    const reach = BALL_R + POST_R;
    if (pos.y < GOAL_H + POST_R * 2) {
      for (const s of [-1, 1]) {
        const px = s * (GOAL_HALF + POST_R);
        const dx = pos.x - px;
        const dz = pos.z - gz;
        const d = Math.hypot(dx, dz);
        if (d < reach && d > 1e-5) this.bounceOff(dx / d, 0, dz / d, reach - d, hit, vel);
      }
    }
    if (Math.abs(pos.x) < GOAL_HALF + POST_R) {
      const dy = pos.y - (GOAL_H + POST_R);
      const dz = pos.z - gz;
      const d = Math.hypot(dy, dz);
      if (d < reach && d > 1e-5) this.bounceOff(0, dy / d, dz / d, reach - d, hit, vel);
    }
  }

  private bounceOff(nx: number, ny: number, nz: number, push: number, hit: (h: BallHit) => void, vel: Vector3) {
    const vn = vel.x * nx + vel.y * ny + vel.z * nz;
    this.pos.x += nx * push;
    this.pos.y += ny * push;
    this.pos.z += nz * push;
    if (vn >= 0) return;
    if (vn < -2) hit({ type: 'post', speed: -vn });
    const k = 1.62 * vn;
    vel.x -= k * nx;
    vel.y -= k * ny;
    vel.z -= k * nz;
  }

  private checkLines(prevZ: number, hit: (h: BallHit) => void) {
    const { pos } = this;
    for (const end of [-1, 1] as const) {
      const line = end * (HALF_L + BALL_R * 0.6);
      const crossed = (prevZ - line) * end < 0 && (pos.z - line) * end >= 0;
      if (crossed && Math.abs(pos.x) < GOAL_HALF && pos.y < GOAL_H) {
        this.inGoal = end;
        if (!this.reported) {
          this.reported = true;
          hit({ type: 'goal', end });
        }
        return;
      }
    }
    if (this.reported) return;
    if (Math.abs(pos.z) > HALF_L + BALL_R) {
      this.reported = true;
      hit({ type: 'out', over: 'fundo' });
    } else if (Math.abs(pos.x) > HALF_W + BALL_R) {
      this.reported = true;
      hit({ type: 'out', over: 'lateral' });
    }
  }

  private collideNet(hit: (h: BallHit) => void) {
    const { pos, vel } = this;
    const end = this.inGoal as 1 | -1;
    const depth = (pos.z - end * HALF_L) * end;
    // O fundo inclina: mais raso em cima
    const back = GOAL_DEPTH - (GOAL_DEPTH - 1.15) * Math.min(1, pos.y / GOAL_H) - BALL_R;
    const report = (speed: number) => {
      if (speed > 1.5) hit({ type: 'net', end, point: pos.clone(), vel: vel.clone() });
    };
    if (depth > back) {
      report(Math.abs(vel.z));
      pos.z = end * (HALF_L + back);
      vel.z *= -0.12;
      vel.x *= 0.35;
      vel.y *= 0.4;
    }
    if (depth < BALL_R * 0.4 && vel.z * end < 0) vel.z *= -0.1;
    const wall = GOAL_HALF - BALL_R;
    if (Math.abs(pos.x) > wall) {
      report(Math.abs(vel.x));
      pos.x = Math.sign(pos.x) * wall;
      vel.x *= -0.15;
      vel.z *= 0.5;
    }
    if (pos.y > GOAL_H - BALL_R) {
      report(Math.abs(vel.y));
      pos.y = GOAL_H - BALL_R;
      vel.y = -Math.abs(vel.y) * 0.2;
    }
  }

  /** Placas de publicidade seguram a bola perto do campo. */
  private collideBoards() {
    const { pos, vel } = this;
    const bx = HALF_W + 3.4;
    const bz = HALF_L + 4.2;
    if (Math.abs(pos.x) > bx && pos.y < 1.2) {
      pos.x = Math.sign(pos.x) * bx;
      vel.x *= -0.35;
    }
    if (!this.inGoal && Math.abs(pos.z) > bz && pos.y < 1.2) {
      pos.z = Math.sign(pos.z) * bz;
      vel.z *= -0.35;
    }
  }
}
