/** Camada de desenho: captura o traço, mostra o giz e traduz em jogada pela sessão. */
import { useEffect, useRef } from 'react';
import { Vector3 } from 'three';
import type { PitchSession } from '../../match/session';
import type { DrawMode, Intent, StrokePoint } from '../../match/stroke';
import { intentRisk } from '../../scene/AimGuide';
import { Icon } from '../pixel/Icon';

const RISK_TEXT = { livre: 'livre', risco: 'arriscado', perigo: 'marcado' };
const CHALK = ['#fdfbf0', '#e9e4cf'];
const v = new Vector3();

interface Stroke {
  id: number;
  points: StrokePoint[];
  /** Modo anterior, quando o botão direito trocou para condução. */
  restore: DrawMode | null;
}

/** Carimba quadradinhos ao longo do traço, como giz pixelado. */
function paintChalk(ctx: CanvasRenderingContext2D, points: { x: number; y: number }[], alpha: number, size = 8) {
  ctx.globalAlpha = alpha;
  let carry = 0;
  let n = 0;
  for (let i = 1; i < points.length; i++) {
    const a = points[i - 1];
    const b = points[i];
    const d = Math.hypot(b.x - a.x, b.y - a.y);
    for (let s = carry; s < d; s += size * 0.78) {
      const k = s / d;
      const x = Math.round((a.x + (b.x - a.x) * k) / 2) * 2;
      const y = Math.round((a.y + (b.y - a.y) * k) / 2) * 2;
      ctx.fillStyle = CHALK[n % 2];
      ctx.fillRect(x - size / 2, y - size / 2, size, size);
      n++;
      carry = s + size * 0.78 - d;
    }
    if (d === 0) continue;
    carry = Math.max(0, carry);
  }
  ctx.globalAlpha = 1;
}

function tagText(intent: Intent): string {
  if (intent.kind === 'corrida') return `${Math.round(intent.length)} m`;
  if (intent.kind === 'chute') return intent.blocked ? 'marcador na frente' : intent.natural ? 'pé bom' : 'efeito difícil';
  return intent.receiver < 0 ? 'ninguém chega' : RISK_TEXT[intentRisk(intent)];
}

export function DrawLayer({ session, ghost }: { session: PitchSession; ghost?: () => Vector3[] | null }) {
  const canvas = useRef<HTMLCanvasElement>(null);
  const tag = useRef<HTMLDivElement>(null);
  const hand = useRef<HTMLDivElement>(null);
  const veil = useRef<HTMLDivElement>(null);
  const stroke = useRef<Stroke | null>(null);
  const waiting = useRef<number | null>(null);
  const old = useRef<{ points: StrokePoint[]; age: number } | null>(null);

  useEffect(() => {
    const el = canvas.current!;
    const ctx = el.getContext('2d')!;
    let raf = 0;
    let last = performance.now();
    let idle = 0;

    const paint = (now: number) => {
      raf = requestAnimationFrame(paint);
      const dt = Math.min(0.1, (now - last) / 1000);
      last = now;
      const w = el.clientWidth;
      const h = el.clientHeight;
      const dpr = Math.min(2, window.devicePixelRatio || 1);
      if (el.width !== Math.round(w * dpr) || el.height !== Math.round(h * dpr)) {
        el.width = Math.round(w * dpr);
        el.height = Math.round(h * dpr);
        const tall = w < 760;
        session.reserve(h, h < 480 ? 96 : tall ? 168 : 150, h < 480 ? 62 : tall ? 196 : 122);
      }
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      ctx.clearRect(0, 0, w, h);

      const can = !!session.playable?.canDraw && !session.paused;
      veil.current!.classList.toggle('on', can);
      const s = stroke.current;
      if (s && !can) drop();
      if (s && can) {
        session.preview(s.points, w, h);
        paintChalk(ctx, s.points, 0.85);
        const intent = session.draft?.intent;
        const p = s.points[s.points.length - 1];
        const t = tag.current!;
        t.hidden = !intent;
        if (intent) {
          t.dataset.risk = intentRisk(intent);
          t.firstElementChild!.textContent = intent.label;
          t.lastElementChild!.textContent = tagText(intent);
          const left = p.x > w - 190;
          t.style.transform = `translate(${Math.round(p.x + (left ? -14 : 22))}px, ${Math.round(Math.max(90, p.y - 58))}px)${left ? ' translateX(-100%)' : ''}`;
        }
      } else tag.current!.hidden = true;

      if (old.current) {
        old.current.age += dt;
        const a = 1 - old.current.age / 0.45;
        if (a <= 0) old.current = null;
        else paintChalk(ctx, old.current.points, a * 0.7);
      }

      // Mão fantasma demonstrando o gesto
      idle = can && !s ? idle + dt : 0;
      const path = idle > 0.5 ? ghost?.() : null;
      hand.current!.hidden = !path;
      if (path) {
        const cam = session.camera.camera;
        const at = (k: number) => {
          const f = k * (path.length - 1);
          const i = Math.min(path.length - 2, Math.floor(f));
          const q = f - i;
          const p0 = path[Math.max(0, i - 1)];
          const p1 = path[i];
          const p2 = path[i + 1];
          const p3 = path[Math.min(path.length - 1, i + 2)];
          const c = (key: 'x' | 'y' | 'z') => 0.5 * (2 * p1[key] + (p2[key] - p0[key]) * q + (2 * p0[key] - 5 * p1[key] + 4 * p2[key] - p3[key]) * q * q + (3 * p1[key] - p0[key] - 3 * p2[key] + p3[key]) * q ** 3);
          v.set(c('x'), c('y'), c('z')).project(cam);
          return { x: ((v.x + 1) / 2) * w, y: ((1 - v.y) / 2) * h };
        };
        const cycle = ((idle - 0.5) % 2.1) / 1.4;
        const k = Math.min(1, cycle);
        const trail = Array.from({ length: 22 }, (_, i) => at((i / 21) * k));
        paintChalk(ctx, trail, cycle > 1 ? Math.max(0, 0.6 - (cycle - 1) * 1.4) : 0.6, 6);
        const p = at(k);
        hand.current!.style.transform = `translate(${Math.round(p.x - 14)}px, ${Math.round(p.y - 2)}px)`;
      }
    };
    raf = requestAnimationFrame(paint);

    const drop = () => {
      const s = stroke.current;
      if (s?.restore) session.setMode(s.restore);
      stroke.current = null;
      session.draft = null;
    };
    const point = (e: PointerEvent): StrokePoint => {
      const r = el.getBoundingClientRect();
      return { x: e.clientX - r.left, y: e.clientY - r.top, t: e.timeStamp };
    };
    const begin = (e: PointerEvent) => {
      let restore: DrawMode | null = null;
      if ((e.button === 2 || e.shiftKey) && session.playable?.allowRun && session.mode !== 'corrida') {
        restore = session.mode;
        session.setMode('corrida');
      }
      stroke.current = { id: e.pointerId, points: [point(e)], restore };
      waiting.current = null;
    };
    const down = (e: PointerEvent) => {
      if (stroke.current || session.paused) return;
      e.preventDefault();
      try {
        el.setPointerCapture(e.pointerId);
      } catch {
        // Ponteiro sintético (testes): segue sem captura
      }
      if (session.playable?.canDraw) begin(e);
      else waiting.current = e.pointerId;
    };
    const move = (e: PointerEvent) => {
      if (waiting.current === e.pointerId && session.playable?.canDraw) begin(e);
      const s = stroke.current;
      if (!s || s.id !== e.pointerId) return;
      const events = e.getCoalescedEvents?.() ?? [];
      for (const ev of events.length ? events : [e]) {
        const p = point(ev);
        const q = s.points[s.points.length - 1];
        if (Math.hypot(p.x - q.x, p.y - q.y) >= 2) s.points.push(p);
      }
    };
    const up = (e: PointerEvent) => {
      if (waiting.current === e.pointerId) waiting.current = null;
      const s = stroke.current;
      if (!s || s.id !== e.pointerId) return;
      stroke.current = null;
      const ok = session.release(s.points, el.clientWidth, el.clientHeight);
      if (ok) old.current = { points: s.points, age: 0 };
      else if (s.restore) session.setMode(s.restore);
    };
    const cancel = (e: PointerEvent) => {
      waiting.current = null;
      if (stroke.current?.id === e.pointerId) drop();
    };
    const menu = (e: Event) => e.preventDefault();
    el.addEventListener('pointerdown', down);
    el.addEventListener('pointermove', move);
    el.addEventListener('pointerup', up);
    el.addEventListener('pointercancel', cancel);
    el.addEventListener('contextmenu', menu);
    return () => {
      cancelAnimationFrame(raf);
      el.removeEventListener('pointerdown', down);
      el.removeEventListener('pointermove', move);
      el.removeEventListener('pointerup', up);
      el.removeEventListener('pointercancel', cancel);
      el.removeEventListener('contextmenu', menu);
    };
  }, [session, ghost]);

  return (
    <div className="draw">
      <div className="draw__veil" ref={veil} />
      <canvas className="draw__canvas" ref={canvas} aria-label="Campo: desenhe aqui a jogada" />
      <div className="draw__tag" ref={tag} hidden>
        <strong />
        <span />
      </div>
      <div className="draw__hand" ref={hand} hidden>
        <Icon name="mao" size={38} />
      </div>
    </div>
  );
}
