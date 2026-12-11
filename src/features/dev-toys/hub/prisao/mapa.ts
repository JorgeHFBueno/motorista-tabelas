// Prisão do HUB do DEV (2026-12-11; antes, /automacoes/retro): o mapa da prisão, montado a partir dos robôs. Sem React nem canvas: só a grade de
// tiles, as celas e o que fica na frente do guarda (testado em tests/automacoes.test.ts).
//
// Grade (13 linhas): 0 muro; 1–3 celas de cima; 4 grades; 5–7 corredor; 8 grades; 9–11 celas de baixo; 12 muro.
// Colunas: 0 muro; 1–6 sala do diretor; 7 parede com a porta; depois as celas (4 de largura + 1 de parede cada); no fim, a
// entrada com a placa e o portão.
import type { Automacao } from '../../../automacoes/automacoes';

export const TILE = 16;
export const ALTURA = 13;

export type Dir = 'cima' | 'baixo' | 'esquerda' | 'direita';
export const PASSO: Record<Dir, readonly [number, number]> = { cima: [0, -1], baixo: [0, 1], esquerda: [-1, 0], direita: [1, 0] };

/**
 * Tiles: `#` muro, `.` corredor, `,` chão de cela, `:` assoalho da sala, `T` tapete, `|` grade, `D` mesa, `C` cadeira do diretor,
 * `B` cama, `W` vaso, `A` arquivo, `P` planta, `G` portão, `S` placa, `J` janela, `M` monitores.
 */
export type Tile = '#' | '.' | ',' | ':' | 'T' | '|' | 'D' | 'C' | 'B' | 'W' | 'A' | 'P' | 'G' | 'S' | 'J' | 'M';
const SOLIDOS = new Set<Tile>(['#', '|', 'D', 'C', 'B', 'W', 'A', 'P', 'G', 'S', 'J', 'M']);
export const PAREDES = new Set<Tile>(['#', 'J', 'M', 'S']);

export type Cela = {
  /** Robô preso aqui; null = cela vazia (vaga para os robôs que ainda não estão no cadastro). */
  robo: Automacao | null;
  /** Primeira coluna do interior (o interior tem 4 de largura). */
  x0: number;
  topo: boolean;
  /** Linha das grades (4 nas de cima, 8 nas de baixo). */
  grades: number;
  /** Onde o preso começa: em pé no meio, ou na cama (dormindo). */
  inicio: readonly [number, number];
  cama: readonly [number, number];
};

export type Mapa = {
  largura: number;
  grade: Tile[][];
  celas: Cela[];
  diretor: readonly [number, number];
  inicio: readonly [number, number];
};

const X_CELAS = 8;

/** Os presos (sem o vigia, que é o diretor) entram por ordem: o primeiro fica na cela de cima mais perto da entrada. */
export function montarMapa(presos: Automacao[], dormindo: (a: Automacao) => boolean): Mapa {
  const colunas = Math.max(2, Math.ceil(presos.length / 2));
  const xFim = X_CELAS + colunas * 5 + 3; // o muro do portão
  const largura = xFim + 1;
  const grade: Tile[][] = Array.from({ length: ALTURA }, () => Array.from({ length: largura }, () => '#' as Tile));
  const por = (x: number, y: number, t: Tile) => { grade[y][x] = t; };

  // Sala do diretor, com tapete na frente da porta.
  for (let y = 1; y <= 11; y++) for (let x = 1; x <= 6; x++) por(x, y, ':');
  for (let y = 5; y <= 7; y++) for (let x = 2; x <= 5; x++) por(x, y, 'T');
  por(7, 6, '.');
  for (let x = 2; x <= 4; x++) { por(x, 3, 'D'); por(x, 0, 'M'); }
  por(3, 2, 'C');
  por(1, 1, 'P');
  por(6, 1, 'A');
  por(6, 11, 'A');
  por(1, 11, 'P');

  // Corredor e entrada.
  for (let y = 5; y <= 7; y++) for (let x = X_CELAS; x < xFim; x++) por(x, y, '.');
  por(xFim - 2, 4, 'S');
  por(xFim, 6, 'G');

  // Celas.
  const celas: Cela[] = [];
  for (let k = 0; k < colunas; k++) {
    const x0 = X_CELAS + k * 5;
    for (const topo of [true, false]) {
      const [y0, y1, grades] = topo ? [1, 3, 4] : [9, 11, 8];
      for (let y = y0; y <= y1; y++) for (let x = x0; x < x0 + 4; x++) por(x, y, ',');
      for (let x = x0; x < x0 + 4; x++) por(x, grades, '|');
      const cama: [number, number] = topo ? [x0, 1] : [x0, 10];
      por(x0, cama[1], 'B');
      por(x0, cama[1] + 1, 'B');
      por(x0 + 3, topo ? 1 : 11, 'W');
      if (topo) por(x0 + 2, 0, 'J');
      // As celas mais perto da entrada recebem os primeiros presos (os mais graves, se a lista vier ordenada).
      const indice = (colunas - 1 - k) * 2 + (topo ? 0 : 1);
      const robo = presos[indice] ?? null;
      const inicio: [number, number] = robo && dormindo(robo) ? cama : [x0 + 2, topo ? 2 : 10];
      celas.push({ robo, x0, topo, grades, inicio, cama });
    }
  }

  return { largura, grade, celas, diretor: [3, 2], inicio: [xFim - 1, 6] };
}

export const tileEm = (m: Mapa, x: number, y: number): Tile => (y >= 0 && y < ALTURA && x >= 0 && x < m.largura ? m.grade[y][x] : '#');
export const solido = (t: Tile) => SOLIDOS.has(t);
export const livre = (m: Mapa, x: number, y: number) => !solido(tileEm(m, x, y));

/** Para onde um preso pode andar: chão da própria cela. */
export const chaoDaCela = (c: Cela, x: number, y: number, m: Mapa) =>
  tileEm(m, x, y) === ',' && x >= c.x0 && x < c.x0 + 4 && (c.topo ? y >= 1 && y <= 3 : y >= 9 && y <= 11);

export type Alvo =
  | { tipo: 'cela'; cela: Cela }
  | { tipo: 'diretor' }
  | { tipo: 'placa' }
  | { tipo: 'portao' }
  | { tipo: 'arquivo' }
  | { tipo: 'planta' }
  | null;

/** O que está na frente do guarda (o tile para onde ele olha), se der para interagir. */
export function alvoNaFrente(m: Mapa, x: number, y: number, dir: Dir): Alvo {
  const [dx, dy] = PASSO[dir];
  const tx = x + dx;
  const ty = y + dy;
  const t = tileEm(m, tx, ty);
  if (t === '|') {
    const cela = m.celas.find((c) => c.grades === ty && tx >= c.x0 && tx < c.x0 + 4);
    return cela ? { tipo: 'cela', cela } : null;
  }
  if (t === 'D' || t === 'C') return { tipo: 'diretor' };
  if (t === 'S') return { tipo: 'placa' };
  if (t === 'G') return { tipo: 'portao' };
  if (t === 'A') return { tipo: 'arquivo' };
  if (t === 'P') return { tipo: 'planta' };
  return null;
}
