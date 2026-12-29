/** Pausa: continuar, rever os gestos, ajustar o som ou sair. */
import { useState } from 'react';
import type { PitchSession } from '../../match/session';
import { useSettings } from '../../store/settings';
import { Button, Modal, Slider } from '../kit';
import { HowTo } from '../shell/HowTo';

export function PauseMenu({ session, leave, warning, onLeave }: {
  session: PitchSession;
  /** Texto do botão de saída. */
  leave: string;
  /** O que acontece com quem sair agora. */
  warning: string;
  onLeave: () => void;
}) {
  const [view, setView] = useState<'menu' | 'ajuda' | 'sair'>('menu');
  const { volume, muted, patch } = useSettings();
  if (!session.paused) return null;
  const resume = () => {
    setView('menu');
    session.setPaused(false);
  };
  if (view === 'ajuda') return <HowTo onClose={() => setView('menu')} />;
  if (view === 'sair') {
    return (
      <Modal key="sair" title={`${leave}?`} onClose={() => setView('menu')}>
        <p>{warning}</p>
        <div className="row row--wrap modal__actions">
          <Button variant="danger" icon="voltar" onClick={onLeave}>{leave}</Button>
          <Button data-safe onClick={() => setView('menu')}>Ficar</Button>
        </div>
      </Modal>
    );
  }
  return (
    <Modal key="pausa" title="Pausa" onClose={resume}>
      <div className="stack">
        <Button variant="main" size="big" icon="play" onClick={resume}>Continuar</Button>
        <Slider label="Volume" value={muted ? 0 : Math.round(volume * 100)} min={0} max={100} step={5} format={(v) => (v ? `${v}%` : 'Mudo')} onChange={(v) => patch({ volume: v / 100, muted: v === 0 })} />
        <div className="row row--wrap">
          <Button icon="ajuda" onClick={() => setView('ajuda')}>Como jogar</Button>
          <Button icon="voltar" onClick={() => setView('sair')}>{leave}</Button>
        </div>
      </div>
    </Modal>
  );
}
