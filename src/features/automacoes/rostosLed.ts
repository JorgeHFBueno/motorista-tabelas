// Central dos robôs: os rostos em painel de LED (12 × 8), um por estado. Só lúdico. A mesma grade serve ao painel (/automacoes),
// ao monitor (/automacoes/:id) e aos robôs em pixel art. Sem React, para ser testado.
import { resultadoDe, type Automacao, type Resultado } from './automacoes';

export const COLUNAS = 12;
export const LINHAS = 8;

/** O que o rosto mostra: a cor do card, mais "rodando" (azul) e "dorme" (não rodou). */
export type Rosto = Resultado | 'rodando' | 'dorme';

export const rostoDe = (a: Automacao): Rosto => (a.rotulo === 'Rodando' ? 'rodando' : a.atual?.naoRodou ? 'dorme' : resultadoDe(a));

/** `.` apagado; `o` olho (pisca); `s` acende em sequência; `f` moldura (mais escura); `#` aceso. */
type Quadro = readonly string[];
const VAZIA = '.'.repeat(COLUNAS);
const pontos = (n: number): Quadro => {
  const l = `.${[0, 1, 2].map((i) => (i < n ? '##' : '..')).join('..')}.`;
  return [VAZIA, VAZIA, VAZIA, l, l, VAZIA, VAZIA, VAZIA];
};

/** Um quadro = rosto parado; vários = animação, cada quadro por `passo` ms. `fixo`: o quadro de quem reduz movimento. */
export const ROSTOS: Record<Rosto, { descricao: string; quadros: readonly Quadro[]; passo: number; fixo: number }> = {
  ok: {
    descricao: 'Robô sorrindo: tudo certo', passo: 0, fixo: 0,
    quadros: [['............', '..oo....oo..', '..oo....oo..', '............', '.#........#.', '.##......##.', '..########..', '............']],
  },
  rodando: {
    descricao: 'Robô trabalhando: rodando agora', passo: 0, fixo: 0,
    quadros: [['............', '..oo....oo..', '..oo....oo..', '............', '............', '.ssssssssss.', '.ssssssssss.', '............']],
  },
  erro: {
    descricao: 'Robô quebrado: erro', passo: 0, fixo: 0,
    quadros: [['............', '.#.#....#.#.', '..#......#..', '.#.#....#.#.', '............', '..#..##..#..', '.#.##..##.#.', '............']],
  },
  dorme: {
    descricao: 'Robô dormindo: não rodou', passo: 0, fixo: 0,
    quadros: [['............', '............', '.###....###.', '............', '.....##.....', '.....##.....', '............', '............']],
  },
  // A ampulheta: a areia desce, ela deita e recomeça.
  aguardando: {
    descricao: 'Ampulheta: aguardando', passo: 700, fixo: 2,
    quadros: [
      ['..ffffffff..', '...f####f...', '....f##f....', '.....ff.....', '.....ff.....', '....f..f....', '...f....f...', '..ffffffff..'],
      ['..ffffffff..', '...f#..#f...', '....f##f....', '.....##.....', '.....##.....', '....f..f....', '...f.##.f...', '..ffffffff..'],
      ['..ffffffff..', '...f....f...', '....f##f....', '.....##.....', '.....##.....', '....f..f....', '...f####f...', '..ffffffff..'],
      ['..ffffffff..', '...f....f...', '....f..f....', '.....##.....', '.....##.....', '....f##f....', '...f####f...', '..ffffffff..'],
      ['..ffffffff..', '...f....f...', '....f..f....', '.....ff.....', '.....ff.....', '....f##f....', '...f####f...', '..ffffffff..'],
      ['..f......f..', '..ff....ff..', '..f#f..f.f..', '..f##ff..f..', '..f##ff..f..', '..f#f..f.f..', '..ff....ff..', '..f......f..'],
    ],
  },
  // . .. ... e o "..." pisca três vezes.
  sem_dados: { descricao: 'Três pontos: sem leitura', passo: 500, fixo: 2, quadros: [1, 2, 3, 0, 3, 0, 3, 0].map(pontos) },
};

const LED: Record<Resultado, string> = { ok: '#35d96b', aguardando: '#ffb02e', erro: '#ff4136', sem_dados: '#9fb0bf' };
/** A cor dos LEDs: a do estado; rodando em azul. Quem dorme fica na cor do card (vermelho, ou cinza se não roda hoje). */
export const corDoRosto = (rosto: Rosto, resultado: Resultado) => (rosto === 'rodando' ? '#3aa0ff' : rosto === 'dorme' ? LED[resultado] : LED[rosto]);
export const COR_MOLDURA = '#a8691a';

/** Duração de cada animação, em ms (as do painel e do monitor ficam em automacoes.css, com os mesmos tempos). */
const PISCA_OLHO = 4000;
const ERRO = 1100;
const SEQUENCIA = 1600;
const ATRASO_COLUNA = 120;

/** O rosto num instante, para quem desenha quadro a quadro (canvas): `#` aceso, `-` fraco (o erro falhando), `f` moldura, `.` apagado. */
export function rostoNoInstante(rosto: Rosto, tempo: number): string[] {
  const { quadros, passo } = ROSTOS[rosto];
  const q = quadros.length > 1 ? quadros[Math.floor(tempo / passo) % quadros.length] : quadros[0];
  const olhos = tempo % PISCA_OLHO < PISCA_OLHO * 0.94;
  return q.map((linha) => [...linha].map((c, i) => {
    if (c === 'o') return olhos ? '#' : '.';
    if (c === 's') return (((tempo - i * ATRASO_COLUNA) % SEQUENCIA) + SEQUENCIA) % SEQUENCIA >= SEQUENCIA * 0.3 ? '#' : '.';
    if (c === '#' && rosto === 'erro') return tempo % ERRO < ERRO * 0.6 ? '#' : '-';
    return c;
  }).join(''));
}
