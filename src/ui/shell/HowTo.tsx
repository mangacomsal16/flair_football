/** Como jogar, com um diagrama por gesto. */
import type { ReactNode } from 'react';
import { Button, Modal } from '../kit';

const GRASS = '#2f9e54';
const DARK = '#268a48';

function Pitch({ children, label }: { children: ReactNode; label: string }) {
  return (
    <svg className="howto__art" viewBox="0 0 120 80" shapeRendering="crispEdges" role="img" aria-label={label}>
      <rect width="120" height="80" fill={GRASS} />
      {[0, 32, 64].map((y) => <rect key={y} y={y} width="120" height="16" fill={DARK} />)}
      <path d="M30 0h2v22h56V0h2v24H30z" fill="#f4f1e4" opacity="0.75" />
      {children}
    </svg>
  );
}

const Man = ({ x, y, c }: { x: number; y: number; c: string }) => (
  <g>
    <rect x={x - 3} y={y - 11} width="6" height="5" fill="#875231" />
    <rect x={x - 4} y={y - 6} width="8" height="6" fill={c} />
    <rect x={x - 3} y={y} width="2" height="4" fill="#1b1c20" />
    <rect x={x + 1} y={y} width="2" height="4" fill="#1b1c20" />
  </g>
);

const Ball = ({ x, y }: { x: number; y: number }) => <rect x={x - 2} y={y - 2} width="5" height="5" fill="#fff" stroke="#10241c" strokeWidth="1" />;

/** Giz em quadradinhos ao longo de uma curva quadrática. */
function Chalk({ a, m, b, color = '#fdfbf0' }: { a: [number, number]; m: [number, number]; b: [number, number]; color?: string }) {
  return (
    <g fill={color}>
      {Array.from({ length: 15 }, (_, i) => {
        const s = i / 14;
        const at = (k: 0 | 1) => Math.round((1 - s) ** 2 * a[k] + 2 * s * (1 - s) * m[k] + s * s * b[k]);
        return <rect key={i} x={at(0) - 1} y={at(1) - 1} width="3" height="3" />;
      })}
    </g>
  );
}

const ME = '#ffcf24';
const THEM = '#e5482d';

export function HowTo({ onClose }: { onClose: () => void }) {
  return (
    <Modal title="Como jogar" onClose={onClose} wide>
      <ul className="howto">
        <li>
          <Pitch label="Traço reto da bola até um companheiro">
            <Chalk a={[34, 64]} m={[56, 50]} b={[80, 38]} />
            <Man x={28} y={66} c={ME} /><Man x={86} y={38} c={ME} /><Man x={58} y={28} c={THEM} /><Ball x={35} y={67} />
          </Pitch>
          <h3>Passe</h3>
          <p>O tempo quase para. Arraste da bola até um companheiro e solte. Verde é livre, vermelho é marcado.</p>
        </li>
        <li>
          <Pitch label="Traço curvo da bola até o canto do gol, contornando um marcador">
            <rect x="44" y="0" width="32" height="7" fill="#f4f1e4" /><rect x="46" y="2" width="28" height="5" fill="#1a382b" />
            <Chalk a={[62, 62]} m={[108, 34]} b={[72, 6]} />
            <Man x={56} y={64} c={ME} /><Man x={66} y={36} c={THEM} /><Ball x={62} y={66} />
          </Pitch>
          <h3>Chute com efeito</h3>
          <p>Termine o traço dentro do gol. A curva do desenho vira efeito; traço rápido sai forte, lento sai colocado.</p>
        </li>
        <li>
          <Pitch label="Arco alto por cima de um defensor">
            <Chalk a={[26, 66]} m={[58, 4]} b={[92, 40]} />
            <Man x={20} y={66} c={ME} /><Man x={58} y={50} c={THEM} /><Man x={98} y={42} c={ME} /><Ball x={27} y={68} />
          </Pitch>
          <h3>Bola alta</h3>
          <p>Escolha Alta para lançar, cruzar ou dar cavadinha por cima da marcação. Rasteira mantém no chão.</p>
        </li>
        <li>
          <Pitch label="Caminho de corrida do jogador entre dois marcadores">
            <Chalk a={[30, 66]} m={[44, 26]} b={[84, 24]} color="#9fe3f5" />
            <Man x={24} y={66} c={ME} /><Man x={62} y={56} c={THEM} /><Man x={34} y={28} c={THEM} /><Ball x={31} y={68} />
          </Pitch>
          <h3>Conduzir e marcar</h3>
          <p>Em Conduzir, o traço vira a sua corrida com a bola. Na defesa, corra até a linha vermelha para roubar o passe.</p>
        </li>
      </ul>
      <p className="howto__keys">No teclado: <kbd>Q</kbd> bola, <kbd>E</kbd> conduzir, <kbd>A</kbd> <kbd>S</kbd> <kbd>D</kbd> altura, <kbd>Espaço</kbd> acelera, <kbd>Esc</kbd> pausa. O botão direito do mouse desenha uma corrida direto.</p>
      <Button variant="main" icon="check" onClick={onClose}>Entendi</Button>
    </Modal>
  );
}
