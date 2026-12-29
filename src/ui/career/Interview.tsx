/** Entrevista depois da partida: três respostas, cada uma com um preço. */
import { useState } from 'react';
import { answerInterview } from '../../career/season';
import type { CareerState } from '../../career/types';
import { sound } from '../../audio/sound';
import { useGame } from '../../store/game';
import { Button, Modal } from '../kit';

export const signed = (v: number, digits = 0) => `${v > 0 ? '+' : v < 0 ? '−' : ''}${Math.abs(v).toFixed(digits).replace('.', ',')}`;

const EFFECTS = { trust: 'Treinador', morale: 'Moral', reputation: 'Reputação', fans: 'Torcida' } as const;

export function InterviewBox({ c, onClose }: { c: CareerState; onClose: () => void }) {
  // Guarda a pergunta: ao responder, ela sai do save
  const [interview] = useState(c.interview!);
  const [picked, setPicked] = useState<number | null>(null);
  const [reply, setReply] = useState('');
  const chosen = picked === null ? null : interview.options[picked];
  return (
    <Modal title="Zona mista" onClose={chosen ? onClose : undefined}>
      <div className="stack">
        <p className="press">{interview.question}</p>
        {!chosen && interview.options.map((o, i) => (
          <button
            key={o.text}
            type="button"
            className="answer"
            onClick={() => {
              sound.ui('toque');
              setPicked(i);
              setReply(useGame.getState().update((next) => answerInterview(next, i)));
            }}
          >
            {o.text}
          </button>
        ))}
        {chosen && (
          <>
            <p className="answer answer--given">{chosen.text}</p>
            <p>{reply}</p>
            <ul className="row row--wrap">
              {Object.entries(chosen.effect).map(([k, v]) => (
                <li key={k} className={`pill ${v > 0 ? 'pill--boa' : 'pill--ruim'}`}>{EFFECTS[k as keyof typeof EFFECTS]} {signed(v, v % 1 ? 1 : 0)}</li>
              ))}
            </ul>
            <Button variant="main" icon="check" autoFocus onClick={onClose}>Fechar</Button>
          </>
        )}
      </div>
    </Modal>
  );
}
