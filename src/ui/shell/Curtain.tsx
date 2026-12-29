/** Cortina de blocos: cobre a tela enquanto a cena 3D é montada e abre em degraus. */
import type { CSSProperties } from 'react';
import { useStage } from '../../store/stage';

const ROWS = 9;

export function Curtain() {
  const ready = useStage((s) => s.ready);
  return (
    <div className={`curtain ${ready ? 'curtain--open' : ''}`} aria-hidden={ready}>
      {Array.from({ length: ROWS }, (_, i) => <i key={i} style={{ '--i': i } as CSSProperties} />)}
      <p role="status">{ready ? '' : 'Preparando o campo'}</p>
    </div>
  );
}
