# Football Legends

Carreira de futebol em 3D voxel, no navegador. Você cria um jogador, passa pela peneira, assina com um dos 20 clubes e joga as partidas **desenhando cada jogada na tela**.

## Rodar

Precisa do [Node.js](https://nodejs.org) 22.12 ou mais novo (o 24 também serve).

```bash
npm install     # só na primeira vez
npm run dev     # abre em http://localhost:5173
```

Outros comandos:

| Comando | O que faz |
| --- | --- |
| `npm run build` | Confere os tipos e gera a versão final em `dist/` |
| `npm run preview` | Abre a versão final em http://localhost:4173 |
| `npm test` | Roda os testes, com um robô que joga partidas inteiras |

## Como jogar

O tempo quase para quando a bola chega em você. Desenhe e solte.

| Quero | Faço |
| --- | --- |
| Passar | Traço da bola até um companheiro. Verde é livre, vermelho é marcado |
| Lançar na corrida | Traço até o espaço à frente de quem corre |
| Chutar | Traço da bola até dentro do gol |
| Dar efeito | Traço curvo |
| Bater forte ou colocado | Traço rápido ou lento |
| Cavadinha, cruzamento, lançamento | Botão **Alta** e desenhar |
| Conduzir e driblar | Botão **Conduzir** e desenhar o caminho |
| Defender | Desenhar a corrida até a linha vermelha do passe, ou até o dono da bola |

Teclado: `Q` bola, `E` conduzir, `A` `S` `D` altura do passe, `Espaço` acelera a simulação, `Esc` pausa. O botão direito do mouse desenha uma corrida direto. No celular, tudo funciona com o dedo.

Seus atributos não jogam por você, mas pesam em tudo: tempo para pensar, erro do passe, força do chute, chance no drible, domínio e fôlego.

## Save

A carreira é salva sozinha no navegador, a cada passo. Cada endereço tem o seu save: `localhost:5173` e `localhost:4173` são separados. Em **Opções** dá para baixar o save em arquivo e carregar em outro lugar.

## Clubes

Nomes, escudos, uniformes e estádios são criações originais, inspiradas nos 20 clubes da Série A de 2026. Em **Opções > Editar clubes** você troca nome, sigla e estádio de cada um.

| No jogo | Inspirado em | Elenco | Reputação |
| --- | --- | --- | --- |
| Gávea | Flamengo | 90 | 96 |
| Perdizes | Palmeiras | 89 | 95 |
| Constelação | Cruzeiro | 85 | 87 |
| Estrela Carioca | Botafogo | 82 | 85 |
| Laranjeiras | Fluminense | 82 | 84 |
| Baía | Bahia | 82 | 80 |
| Itaquera | Corinthians | 80 | 93 |
| Gerais | Atlético-MG | 80 | 86 |
| Morumbi | São Paulo | 79 | 90 |
| Guaíba | Internacional | 78 | 85 |
| Pampa | Grêmio | 78 | 86 |
| Colina | Vasco | 77 | 84 |
| Vila Praiana | Santos | 77 | 85 |
| Bragança | Bragantino | 76 | 70 |
| Ventania | Athletico-PR | 75 | 76 |
| Girassol | Mirassol | 75 | 62 |
| Alto da Glória | Coritiba | 71 | 68 |
| Barra | Vitória | 70 | 66 |
| Regatas Belém | Remo | 68 | 60 |
| Oeste Catarina | Chapecoense | 66 | 57 |

A reputação define a dificuldade de contratação. O elenco define a força em campo.

## Código

```
src/
  data/     clubes, atributos, aparência, nomes e países (só dados)
  career/   regras da carreira: calendário, tabela, contratos, evolução, notícias, save em arquivo
  match/    motor da partida: traço, bola, agentes, lances, simulação, treinos e câmera
  three/    modelos voxel: jogador, estádio, gramado, torcida
  scene/    cenas 3D: menu, vestiário e campo
  store/    estado (zustand) e save automático
  ui/       telas e peças da interface
  styles/   aparência da interface
tests/      robôs que jogam partidas, treinos e temporadas
```

`match/` e `career/` não dependem de React: os testes rodam partidas e temporadas inteiras sem abrir o navegador.

| Biblioteca | Por quê |
| --- | --- |
| React + React Three Fiber + Three.js | Interface e 3D |
| Zustand | Estado e save em poucas linhas |
| Vite, TypeScript, Vitest | Servidor local, tipos e testes |

A física da bola é própria. O traço vira um voo que segue a curva desenhada; no toque, no quique, na trave ou na rede, entra a física livre (gravidade, arrasto, quique e rolagem). Um motor genérico pesaria mais e não resolveria a parte principal, que é seguir o desenho.

### Como expandir

- **Penteado:** id e nome em `HAIR_STYLES` (`src/data/appearance.ts`) e a forma em `HAIR_SHAPES` (`src/three/character/hair.ts`).
- **Acessório:** id e nome em `ACCESSORIES` e os blocos em `src/three/character/body.ts`.
- **Clube:** uma entrada em `CLUBS` (`src/data/clubs.ts`). O campeonato espera 20.
- **Tipo de lance:** `MomentKind`, `KIND_WEIGHTS` e uma função em `BUILDERS` (`src/match/scenarios.ts`).
- **Treino:** uma entrada em `DRILLS` (`src/match/drills.ts`).

Em desenvolvimento, `window.fl` no console dá acesso ao estado do jogo.

## O que foi simplificado

- Só existe o Brasileirão. Não há copas nem estaduais.
- Os mesmos 20 clubes disputam todas as temporadas. A zona de rebaixamento aparece na tabela e nas metas, mas ninguém cai de fato.
- Os elencos são fictícios e não trocam jogadores entre si.
- Você controla os lances do seu jogador. O resto da partida é simulado em campo, em tempo acelerado.
- As substituições são automáticas, e a convocação para a seleção não tem partidas.
