export const clamp = (v: number, min: number, max: number) => (v < min ? min : v > max ? max : v);
export const clamp01 = (v: number) => clamp(v, 0, 1);
export const lerp = (a: number, b: number, t: number) => a + (b - a) * t;
export const invLerp = (a: number, b: number, v: number) => clamp01((v - a) / (b - a));
export const smoothstep = (t: number) => {
  const k = clamp01(t);
  return k * k * (3 - 2 * k);
};

/** Aproximação exponencial independente da taxa de quadros. */
export const damp = (current: number, target: number, rate: number, dt: number) =>
  lerp(current, target, 1 - Math.exp(-rate * dt));

export const wrapAngle = (a: number) => {
  let r = a % (Math.PI * 2);
  if (r > Math.PI) r -= Math.PI * 2;
  if (r < -Math.PI) r += Math.PI * 2;
  return r;
};

export const dampAngle = (current: number, target: number, rate: number, dt: number) =>
  current + wrapAngle(target - current) * (1 - Math.exp(-rate * dt));

export const sigmoid = (x: number) => 1 / (1 + Math.exp(-x));

export interface Vec2 {
  x: number;
  z: number;
}

/** Distância de um ponto ao segmento AB e a fração do segmento onde ela ocorre. */
export function distToSegment(px: number, pz: number, a: Vec2, b: Vec2): { d: number; t: number } {
  const dx = b.x - a.x;
  const dz = b.z - a.z;
  const len2 = dx * dx + dz * dz;
  const t = len2 < 1e-6 ? 0 : clamp01(((px - a.x) * dx + (pz - a.z) * dz) / len2);
  return { d: Math.hypot(px - (a.x + dx * t), pz - (a.z + dz * t)), t };
}
