/** Janela transparente para o personagem 3D: avisa a cena onde ele deve caber e recebe o arraste. */
import { useLayoutEffect, useRef, type KeyboardEvent, type PointerEvent, type ReactNode } from 'react';
import { useStage } from '../../store/stage';

export function HeroWindow({ label, className = '', children }: { label: string; className?: string; children?: ReactNode }) {
  const ref = useRef<HTMLDivElement>(null);
  const drag = useRef<{ id: number; x: number; spin: number } | null>(null);

  useLayoutEffect(() => {
    const el = ref.current!;
    const measure = () => {
      const r = el.getBoundingClientRect();
      useStage.getState().set({ frame: { x: r.left, y: r.top, w: r.width, h: r.height } });
    };
    measure();
    const seen = new ResizeObserver(measure);
    seen.observe(el);
    window.addEventListener('resize', measure);
    document.addEventListener('scroll', measure, { capture: true, passive: true });
    return () => {
      seen.disconnect();
      window.removeEventListener('resize', measure);
      document.removeEventListener('scroll', measure, { capture: true });
      useStage.getState().set({ frame: null });
    };
  }, []);

  const down = (e: PointerEvent) => {
    if (e.target !== e.currentTarget) return;
    drag.current = { id: e.pointerId, x: e.clientX, spin: useStage.getState().spin };
    e.currentTarget.setPointerCapture?.(e.pointerId);
  };
  const move = (e: PointerEvent) => {
    const d = drag.current;
    if (d?.id === e.pointerId) useStage.getState().set({ spin: d.spin + (e.clientX - d.x) * 0.0125 });
  };
  const up = () => (drag.current = null);
  const key = (e: KeyboardEvent) => {
    const step = e.key === 'ArrowLeft' ? -0.5 : e.key === 'ArrowRight' ? 0.5 : 0;
    if (!step || e.target !== e.currentTarget) return;
    e.preventDefault();
    useStage.getState().set({ spin: useStage.getState().spin + step });
  };

  return (
    <div
      ref={ref}
      className={`hero-window ${className}`}
      role="img"
      aria-label={`${label}. Arraste ou use as setas para girar.`}
      tabIndex={0}
      onPointerDown={down}
      onPointerMove={move}
      onPointerUp={up}
      onPointerCancel={up}
      onKeyDown={key}
    >
      {children}
    </div>
  );
}
