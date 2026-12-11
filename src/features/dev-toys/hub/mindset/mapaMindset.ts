// O interior do MindSet (HUB do DEV, 2026-12-11): o salão de pensar, com as mesas de Xadrez e o Mestre à esquerda, a
// arena do PROTOCOLO e o Árbitro à direita, a estante dos Baralhos e a lousa na parede de cima. Sem React nem canvas:
// só a grade (testada em tests/dev-toys.test.ts).
//
// Grade 20×13, como o Cassino: paredes em volta e a porta de saída embaixo, no meio (pisar nela volta à praça).
import { PASSO, type Dir } from '../motor';

export const MIN_L = 20;
export const MIN_A = 13;

export type AlvoMindset = 'xadrez' | 'protocolo' | 'baralhos' | 'lousa';
/**
 * Tiles: `#` parede, `.` piso, `T` passadeira, `P` porta de saída, `b` estante dos baralhos (na parede), `L` lousa (na
 * parede), `x` mesa de xadrez, `r` arena do PROTOCOLO, `m` o Mestre, `a` o Árbitro, `e` busto no pedestal, `o` vaso.
 */
export type TileMindset = '#' | '.' | 'T' | 'P' | 'b' | 'L' | 'x' | 'r' | 'm' | 'a' | 'e' | 'o';
const LIVRES = new Set<TileMindset>(['.', 'T', 'P']);
const DO_TILE: Partial<Record<TileMindset, AlvoMindset>> = { x: 'xadrez', m: 'xadrez', r: 'protocolo', a: 'protocolo', b: 'baralhos', L: 'lousa' };

export type MapaMindset = {
  grade: TileMindset[][];
  /** Mesas de xadrez: a primeira coluna de cada uma (2 de largura). */
  xadrez: ReadonlyArray<readonly [number, number]>;
  arena: { x0: number; y0: number; l: number; a: number };
  mestre: readonly [number, number];
  arbitro: readonly [number, number];
  porta: ReadonlyArray<readonly [number, number]>;
  entrada: readonly [number, number, Dir];
};

export function montarMindset(): MapaMindset {
  const grade: TileMindset[][] = Array.from({ length: MIN_A }, (_, y) =>
    Array.from({ length: MIN_L }, (_, x) => (x === 0 || y === 0 || x === MIN_L - 1 || y === MIN_A - 1 ? '#' : '.') as TileMindset));
  const por = (x: number, y: number, t: TileMindset) => { grade[y][x] = t; };

  const porta = [[9, MIN_A - 1], [10, MIN_A - 1]] as const;
  for (const [x, y] of porta) por(x, y, 'P');
  for (let y = 4; y < MIN_A - 1; y++) for (let x = 9; x <= 10; x++) por(x, y, 'T');
  for (let x = 2; x <= 7; x++) por(x, 0, 'b');
  for (let x = 12; x <= 16; x++) por(x, 0, 'L');

  const xadrez = [[2, 4], [2, 7], [2, 10]] as const;
  for (const [x, y] of xadrez) { por(x, y, 'x'); por(x + 1, y, 'x'); }
  const mestre = [5, 6] as const;
  por(mestre[0], mestre[1], 'm');

  const arena = { x0: 13, y0: 6, l: 4, a: 3 };
  for (let y = arena.y0; y < arena.y0 + arena.a; y++) for (let x = arena.x0; x < arena.x0 + arena.l; x++) por(x, y, 'r');
  const arbitro = [15, 5] as const;
  por(arbitro[0], arbitro[1], 'a');

  por(9, 2, 'e');
  por(10, 2, 'e');
  for (const [x, y] of [[1, 1], [18, 1], [1, 11], [18, 11]] as const) por(x, y, 'o');

  return { grade, xadrez, arena, mestre, arbitro, porta, entrada: [9, MIN_A - 2, 'cima'] };
}

export const tileMindset = (m: MapaMindset, x: number, y: number): TileMindset =>
  (y >= 0 && y < MIN_A && x >= 0 && x < MIN_L ? m.grade[y][x] : '#');
export const livreMindset = (m: MapaMindset, x: number, y: number) => LIVRES.has(tileMindset(m, x, y));
export const naPortaMindset = (m: MapaMindset, x: number, y: number) => tileMindset(m, x, y) === 'P';

/** O que está na frente do guarda: uma mesa de xadrez (ou o Mestre), a arena (ou o Árbitro), a estante ou a lousa. */
export function alvoNoMindset(m: MapaMindset, x: number, y: number, dir: Dir): AlvoMindset | null {
  const [dx, dy] = PASSO[dir];
  return DO_TILE[tileMindset(m, x + dx, y + dy)] ?? null;
}
