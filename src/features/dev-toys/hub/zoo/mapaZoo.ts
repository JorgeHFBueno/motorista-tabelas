// O interior do Zoo (HUB do DEV, 2026-12-11): o Setor de Contenção no clima de CONTROL, com seis celas de vidro na
// parede de cima (uma por Anomalia do viveiro, que tem no máximo 6), o terminal das Anomalias à esquerda e o Tratador à
// direita. Sem React nem canvas: só a grade (testada em tests/dev-toys.test.ts).
//
// Grade 20×13, como os outros prédios: paredes em volta e a porta de saída embaixo, no meio (pisar nela volta à praça).
import { PASSO, type Dir } from '../motor';

export const ZOO_L = 20;
export const ZOO_A = 13;
export const CELAS_ZOO = 6;

export type AlvoZoo = { tipo: 'cela'; indice: number } | { tipo: 'terminal' } | { tipo: 'tratador' };
/**
 * Tiles: `#` parede, `.` piso, `T` faixa de alerta, `P` porta de saída, `c` dentro da cela, `v` vidro da cela, `k` mesa do
 * terminal, `m` o Tratador, `b` barril de ração, `n` banco, `o` vaso.
 */
export type TileZoo = '#' | '.' | 'T' | 'P' | 'c' | 'v' | 'k' | 'm' | 'b' | 'n' | 'o';
const LIVRES = new Set<TileZoo>(['.', 'T', 'P']);

export type MapaZoo = {
  grade: TileZoo[][];
  /** Primeira coluna de cada cela (3 de largura; o interior nas linhas 1–2 e o vidro na 3), na ordem do viveiro. */
  celas: number[];
  terminal: readonly [number, number];
  tratador: readonly [number, number];
  porta: ReadonlyArray<readonly [number, number]>;
  entrada: readonly [number, number, Dir];
};

export function montarZoo(): MapaZoo {
  const grade: TileZoo[][] = Array.from({ length: ZOO_A }, (_, y) =>
    Array.from({ length: ZOO_L }, (_, x) => (x === 0 || y === 0 || x === ZOO_L - 1 || y === ZOO_A - 1 ? '#' : '.') as TileZoo));
  const por = (x: number, y: number, t: TileZoo) => { grade[y][x] = t; };

  const porta = [[9, ZOO_A - 1], [10, ZOO_A - 1]] as const;
  for (const [x, y] of porta) por(x, y, 'P');
  for (let y = 5; y < ZOO_A - 1; y++) for (let x = 9; x <= 10; x++) por(x, y, 'T');

  const celas = Array.from({ length: CELAS_ZOO }, (_, k) => 1 + k * 3);
  for (const x0 of celas) for (let x = x0; x < x0 + 3; x++) { por(x, 1, 'c'); por(x, 2, 'c'); por(x, 3, 'v'); }

  const terminal = [2, 7] as const;
  por(2, 7, 'k');
  por(3, 7, 'k');
  const tratador = [16, 8] as const;
  por(tratador[0], tratador[1], 'm');
  por(17, 10, 'b');
  por(18, 10, 'b');
  por(6, 10, 'n');
  por(7, 10, 'n');
  for (const [x, y] of [[1, 11], [18, 11], [1, 5], [18, 5]] as const) por(x, y, 'o');

  return { grade, celas, terminal, tratador, porta, entrada: [9, ZOO_A - 2, 'cima'] };
}

export const tileZoo = (m: MapaZoo, x: number, y: number): TileZoo => (y >= 0 && y < ZOO_A && x >= 0 && x < ZOO_L ? m.grade[y][x] : '#');
export const livreZoo = (m: MapaZoo, x: number, y: number) => LIVRES.has(tileZoo(m, x, y));
export const naPortaZoo = (m: MapaZoo, x: number, y: number) => tileZoo(m, x, y) === 'P';

/** O que está na frente do guarda: o vidro de uma cela (qual), o terminal ou o Tratador. */
export function alvoNoZoo(m: MapaZoo, x: number, y: number, dir: Dir): AlvoZoo | null {
  const [dx, dy] = PASSO[dir];
  const tx = x + dx;
  const ty = y + dy;
  const t = tileZoo(m, tx, ty);
  if (t === 'v') return { tipo: 'cela', indice: m.celas.findIndex((x0) => tx >= x0 && tx < x0 + 3) };
  if (t === 'k') return { tipo: 'terminal' };
  if (t === 'm') return { tipo: 'tratador' };
  return null;
}
