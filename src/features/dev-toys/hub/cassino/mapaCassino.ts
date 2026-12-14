// O interior do Cassino (HUB do DEV, 2026-12-11): o salão onde o guarda anda até a mesa ou a máquina e fala com o
// crupiê. Sem React nem canvas: só a grade (testada em tests/dev-toys.test.ts).
//
// Grade 20×13. Paredes em volta, com a porta de saída embaixo, no meio (pisar nela volta à praça). O Placar fica na
// parede de cima; as Slot Machines na parede da esquerda; a mesa do 21 e a do Poker em cima, cada uma com o crupiê
// atrás; a do NEO embaixo, à esquerda; o caixa (a Carteira) à direita, atrás do balcão; o tapete vai da porta ao meio.
import { PASSO, type Dir } from '../motor';

export const CAS_L = 20;
export const CAS_A = 13;

export type JogoCassino = 'vinteum' | 'poker' | 'slot' | 'neo' | 'carteira' | 'placar';
/**
 * Tiles: `#` parede, `.` piso, `T` tapete, `P` porta de saída, `q` placar (na parede), `s` slot machine, `v` mesa do 21,
 * `p` mesa do Poker, `n` mesa do NEO, `c` balcão do caixa, `e` estante atrás do balcão, `d` crupiê (ou o caixa), `o` vaso.
 */
export type TileCassino = '#' | '.' | 'T' | 'P' | 'q' | 's' | 'v' | 'p' | 'n' | 'c' | 'e' | 'd' | 'o';
const LIVRES = new Set<TileCassino>(['.', 'T', 'P']);
const DO_TILE: Partial<Record<TileCassino, JogoCassino>> = { q: 'placar', s: 'slot', v: 'vinteum', p: 'poker', n: 'neo', c: 'carteira' };

export type Mesa = { jogo: JogoCassino; x0: number; y0: number; l: number; a: number };
export type Crupie = { jogo: JogoCassino; x: number; y: number };
export type MapaCassino = {
  grade: TileCassino[][];
  mesas: Mesa[];
  crupies: Crupie[];
  slots: ReadonlyArray<readonly [number, number]>;
  porta: ReadonlyArray<readonly [number, number]>;
  /** Onde o guarda aparece ao entrar: logo dentro da porta, olhando para o salão. */
  entrada: readonly [number, number, Dir];
};

export function montarCassino(): MapaCassino {
  const grade: TileCassino[][] = Array.from({ length: CAS_A }, (_, y) =>
    Array.from({ length: CAS_L }, (_, x) => (x === 0 || y === 0 || x === CAS_L - 1 || y === CAS_A - 1 ? '#' : '.') as TileCassino));
  const por = (x: number, y: number, t: TileCassino) => { grade[y][x] = t; };

  const porta = [[9, CAS_A - 1], [10, CAS_A - 1]] as const;
  for (const [x, y] of porta) por(x, y, 'P');
  for (let y = 5; y < CAS_A - 1; y++) for (let x = 8; x <= 11; x++) por(x, y, 'T');
  for (let x = 8; x <= 11; x++) por(x, 0, 'q');

  const slots = [[1, 2], [1, 4], [1, 6], [1, 8], [1, 10]] as const;
  for (const [x, y] of slots) por(x, y, 's');

  const mesas: Mesa[] = [
    { jogo: 'vinteum', x0: 4, y0: 2, l: 4, a: 2 },
    { jogo: 'poker', x0: 12, y0: 2, l: 4, a: 2 },
    { jogo: 'neo', x0: 4, y0: 8, l: 4, a: 2 },
  ];
  const tileDaMesa: Record<string, TileCassino> = { vinteum: 'v', poker: 'p', neo: 'n' };
  for (const m of mesas) for (let y = m.y0; y < m.y0 + m.a; y++) for (let x = m.x0; x < m.x0 + m.l; x++) por(x, y, tileDaMesa[m.jogo]);

  // O caixa: balcão em pé (coluna 16), a estante atrás e o caixa no meio dela.
  for (let y = 6; y <= 8; y++) { por(16, y, 'c'); por(17, y, 'e'); por(18, y, 'e'); }
  const crupies: Crupie[] = [
    { jogo: 'vinteum', x: 5, y: 1 },
    { jogo: 'poker', x: 14, y: 1 },
    { jogo: 'neo', x: 5, y: 7 },
    { jogo: 'carteira', x: 17, y: 7 },
  ];
  for (const c of crupies) por(c.x, c.y, 'd');

  for (const [x, y] of [[2, 11], [17, 11], [18, 1], [7, 11]] as const) por(x, y, 'o');

  return { grade, mesas, crupies, slots, porta, entrada: [9, CAS_A - 2, 'cima'] };
}

export const tileCassino = (m: MapaCassino, x: number, y: number): TileCassino =>
  (y >= 0 && y < CAS_A && x >= 0 && x < CAS_L ? m.grade[y][x] : '#');
export const livreCassino = (m: MapaCassino, x: number, y: number) => LIVRES.has(tileCassino(m, x, y));
export const naPorta = (m: MapaCassino, x: number, y: number) => tileCassino(m, x, y) === 'P';

/** O jogo do que está na frente do guarda: a mesa, a máquina, o balcão, o placar ou o crupiê dela. */
export function jogoNaFrente(m: MapaCassino, x: number, y: number, dir: Dir): JogoCassino | null {
  const [dx, dy] = PASSO[dir];
  const tx = x + dx;
  const ty = y + dy;
  const t = tileCassino(m, tx, ty);
  if (t === 'd') return m.crupies.find((c) => c.x === tx && c.y === ty)?.jogo ?? null;
  return DO_TILE[t] ?? null;
}
