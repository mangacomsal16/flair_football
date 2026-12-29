/** Peças reutilizáveis da interface. */
import { useEffect, useId, useRef, type ButtonHTMLAttributes, type CSSProperties, type KeyboardEvent as KeyEvent, type ReactNode } from 'react';
import { createPortal } from 'react-dom';
import { sound } from '../../audio/sound';
import { fmtRating } from '../../core/format';
import { clamp } from '../../core/math';
import { Icon, type IconName } from '../pixel/Icon';

type Variant = 'main' | 'club' | 'ink' | 'danger' | 'giz';

interface ButtonProps extends ButtonHTMLAttributes<HTMLButtonElement> {
  variant?: Variant;
  size?: 'small' | 'big';
  icon?: IconName;
  /** Só ícone: exige aria-label. */
  square?: boolean;
  wide?: boolean;
  sfx?: 'toque' | 'volta' | 'confirma' | null;
}

export function Button({ variant = 'giz', size, icon, square, wide, sfx = 'toque', className = '', onClick, children, type = 'button', ...rest }: ButtonProps) {
  const cls = ['btn', `btn--${variant}`, size && `btn--${size}`, square && 'btn--icon', wide && 'btn--wide', className].filter(Boolean).join(' ');
  return (
    <button
      type={type}
      className={cls}
      onClick={(e) => {
        if (sfx) sound.ui(sfx);
        onClick?.(e);
      }}
      {...rest}
    >
      {icon && <Icon name={icon} size={size === 'big' ? 26 : 20} />}
      {children}
    </button>
  );
}

export function Placa({ title, icon, aside, tone, className = '', children, style }: {
  title?: ReactNode;
  icon?: IconName;
  aside?: ReactNode;
  tone?: 'ink' | 'club' | 'canario';
  className?: string;
  children?: ReactNode;
  style?: CSSProperties;
}) {
  return (
    <section className={`placa ${tone ? `placa--${tone}` : ''} ${className}`} style={style}>
      {title && (
        <header className="placa__head">
          {icon && <Icon name={icon} size={20} />}
          <h2>{title}</h2>
          {aside}
        </header>
      )}
      {children}
    </section>
  );
}

const toneOf = (v: number) => (v >= 60 ? 'var(--grama)' : v >= 35 ? 'var(--canario-2)' : 'var(--urucum)');

/** Barra feita de blocos. value e max na mesma unidade. */
export function Blocks({ value, max = 100, count = 12, tone, thin }: { value: number; max?: number; count?: number; tone?: string; thin?: boolean }) {
  const filled = (clamp(value, 0, max) / max) * count;
  const style = { '--tone': tone ?? toneOf((value / max) * 100) } as CSSProperties;
  return (
    <div className={`blocks ${thin ? 'blocks--thin' : ''}`} style={style} aria-hidden>
      {Array.from({ length: count }, (_, i) => {
        const part = filled - i;
        return <i key={i} className={part >= 1 ? 'on' : part > 0.02 ? 'half' : ''} style={part > 0 && part < 1 ? ({ '--part': `${part * 100}%` } as CSSProperties) : undefined} />;
      })}
    </div>
  );
}

export function Gauge({ label, icon, value, max = 100, text, tone, count, thin }: {
  label: ReactNode;
  icon?: IconName;
  value: number;
  max?: number;
  text?: ReactNode;
  tone?: string;
  count?: number;
  thin?: boolean;
}) {
  return (
    <div className="gauge" role="meter" aria-valuenow={Math.round(value)} aria-valuemin={0} aria-valuemax={max} aria-label={typeof label === 'string' ? label : undefined}>
      <span className="gauge__label">
        {icon && <Icon name={icon} size={15} />}
        {label}
      </span>
      <span className="gauge__value">{text ?? Math.round(value)}</span>
      <Blocks value={value} max={max} tone={tone} count={count} thin={thin} />
    </div>
  );
}

/** Setas trocam a opção em grupos de escolha, como em rádios nativos. */
function arrows(e: KeyEvent<HTMLElement>) {
  const step = e.key === 'ArrowRight' || e.key === 'ArrowDown' ? 1 : e.key === 'ArrowLeft' || e.key === 'ArrowUp' ? -1 : 0;
  if (!step) return;
  const list = [...e.currentTarget.querySelectorAll<HTMLButtonElement>('[role="radio"]:not(:disabled)')];
  const at = list.indexOf(document.activeElement as HTMLButtonElement);
  if (at < 0) return;
  e.preventDefault();
  const next = list[(at + step + list.length) % list.length];
  next.focus();
  next.click();
}

export function Choice<T extends string>({ label, options, value, onChange, grow }: {
  label: string;
  options: readonly { id: T; label: string; hint?: string; disabled?: boolean }[];
  value: T;
  onChange: (v: T) => void;
  grow?: boolean;
}) {
  const hint = options.find((o) => o.id === value)?.hint;
  return (
    <fieldset className="form-row">
      <legend>{label}</legend>
      <div className="segment" role="radiogroup" aria-label={label} onKeyDown={arrows}>
        {options.map((o) => (
          <button
            key={o.id}
            type="button"
            role="radio"
            aria-checked={o.id === value}
            tabIndex={o.id === value ? 0 : -1}
            disabled={o.disabled}
            className={`chip ${grow ? 'chip--grow' : ''}`}
            onClick={() => {
              sound.ui('toque');
              onChange(o.id);
            }}
          >
            {o.label}
          </button>
        ))}
      </div>
      {hint && <p className="muted" style={{ fontSize: '0.92rem' }}>{hint}</p>}
    </fieldset>
  );
}

export function Swatches({ label, colors, value, onChange }: { label: string; colors: readonly { hex: string; label: string }[]; value: number; onChange: (i: number) => void }) {
  return (
    <fieldset className="form-row">
      <legend>{label}</legend>
      <div className="swatches" role="radiogroup" aria-label={label} onKeyDown={arrows}>
        {colors.map((c, i) => (
          <button
            key={c.hex + c.label}
            type="button"
            role="radio"
            aria-checked={i === value}
            tabIndex={i === value || (value < 0 && i === 0) ? 0 : -1}
            aria-label={c.label}
            title={c.label}
            className="swatch"
            style={{ '--tone': c.hex } as CSSProperties}
            onClick={() => {
              sound.ui('toque');
              onChange(i);
            }}
          />
        ))}
      </div>
    </fieldset>
  );
}

export function Slider({ label, value, min, max, step = 1, format, onChange }: { label: string; value: number; min: number; max: number; step?: number; format?: (v: number) => string; onChange: (v: number) => void }) {
  const id = useId();
  return (
    <div className="form-row">
      <div className="row row--between">
        <label className="label" htmlFor={id}>{label}</label>
        <output className="num" htmlFor={id}>{format ? format(value) : value}</output>
      </div>
      <input
        id={id}
        className="range"
        type="range"
        min={min}
        max={max}
        step={step}
        value={value}
        style={{ '--fill': `${((value - min) / (max - min)) * 100}%` } as CSSProperties}
        onChange={(e) => onChange(Number(e.target.value))}
      />
    </div>
  );
}

/** Janela com foco preso e tecla Esc. */
export function Modal({ title, onClose, children, wide, tone }: { title: string; onClose?: () => void; children: ReactNode; wide?: boolean; tone?: 'ink' }) {
  const box = useRef<HTMLDivElement>(null);
  const id = useId();
  const latest = useRef(onClose);
  useEffect(() => {
    latest.current = onClose;
  });
  useEffect(() => {
    const before = document.activeElement as HTMLElement | null;
    const el = box.current!;
    const items = () => [...el.querySelectorAll<HTMLElement>('button:not(:disabled), input, select, [tabindex="0"]')];
    // Em confirmações perigosas, o foco começa na saída segura
    (el.querySelector<HTMLElement>('[data-safe]') ?? items()[0] ?? el).focus();
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && latest.current) {
        e.stopPropagation();
        latest.current();
      }
      if (e.key !== 'Tab') return;
      const list = items();
      if (!list.length) return;
      const first = list[0];
      const last = list[list.length - 1];
      if (e.shiftKey && document.activeElement === first) {
        e.preventDefault();
        last.focus();
      } else if (!e.shiftKey && document.activeElement === last) {
        e.preventDefault();
        first.focus();
      }
    };
    el.addEventListener('keydown', onKey);
    return () => {
      el.removeEventListener('keydown', onKey);
      before?.focus?.();
    };
    // Só na abertura: trocar o foco a cada render atrapalharia quem digita
  }, []);
  // Fora da árvore da tela: dentro de uma placa, o recorte dos cantos cortaria a janela
  return createPortal(
    <div className="modal" onPointerDown={(e) => e.target === e.currentTarget && onClose?.()}>
      <div ref={box} className={`placa modal__box ${tone ? `placa--${tone}` : ''}`} style={wide ? { width: 'min(52rem, 100%)' } : undefined} role="dialog" aria-modal="true" aria-labelledby={id} tabIndex={-1}>
        <h2 id={id}>{title}</h2>
        {children}
      </div>
    </div>,
    document.querySelector('.app') ?? document.body,
  );
}

export function RatingBadge({ value, size = 'normal' }: { value: number; size?: 'normal' | 'big' }) {
  const tone = value >= 8 ? 'boa' : value >= 6.5 ? 'media' : value >= 5.5 ? 'fraca' : 'ruim';
  return <span className={`rating rating--${tone} ${size === 'big' ? 'rating--big' : ''}`}>{fmtRating(value)}</span>;
}
