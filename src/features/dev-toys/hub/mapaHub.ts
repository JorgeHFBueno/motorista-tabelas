// O HUB do DEV (2026-12-11, MKII da área): uma praça vista de cima com quatro prédios: Cassino, MindSet, Zoo e
// Prisão. Andando até a porta e apertando Espaço, o prédio abre (por ora, o menu dos jogos dele; a Prisão entra no
// mapa dela). Sem React nem canvas: só a grade (testada em tests/dev-toys.test.ts).
//
// Grade 20×15. Prédios de 5×4 (duas linhas de telhado e duas de parede, com a porta no meio da de baixo): Cassino e
// MindSet em cima (linhas 1–4), Zoo e Prisão embaixo (8–11). Praça nas linhas 5–6, rua na 12, avenida nas colunas
// 9–10 até a entrada, embaixo, com a placa do Sobre.
import { PASSO, type Dir } from './motor';

export const HUB_L = 20;
export const HUB_A = 15;

export type PredioId = 'cassino' | 'mindset' | 'zoo' | 'prisao';
/** Tiles: `g` grama, `.` caminho, `f` flores, `T` árvore, `R` telhado, `W` parede, `P` porta, `S` placa, `L` poste. */
export type TileHub = 'g' | '.' | 'f' | 'T' | 'R' | 'W' | 'P' | 'S' | 'L';
const SOLIDOS = new Set<TileHub>(['T', 'R', 'W', 'P', 'S', 'L']);

export type Predio = { id: PredioId; x0: number; y0: number; porta: readonly [number, number] };
export type MapaHub = { grade: TileHub[][]; predios: Predio[]; placa: readonly [number, number]; inicio: readonly [number, number] };

const PREDIOS: Array<[PredioId, number, number]> = [['cassino', 2, 1], ['mindset', 13, 1], ['zoo', 2, 8], ['prisao', 13, 8]];

export function montarHub(): MapaHub {
  const grade: TileHub[][] = Array.from({ length: HUB_A }, () => Array.from({ length: HUB_L }, () => 'g' as TileHub));
  const por = (x: number, y: number, t: TileHub) => { grade[y][x] = t; };

  // Árvores na borda; a entrada fica aberta embaixo, no meio.
  for (let x = 0; x < HUB_L; x++) { por(x, 0, 'T'); if (x < 9 || x > 10) por(x, HUB_A - 1, 'T'); }
  for (let y = 0; y < HUB_A; y++) { por(0, y, 'T'); por(HUB_L - 1, y, 'T'); }

  // Praça, rua de baixo e avenida até a entrada.
  for (let x = 1; x < HUB_L - 1; x++) { por(x, 5, '.'); por(x, 6, '.'); por(x, 12, '.'); }
  for (let y = 5; y < HUB_A; y++) { por(9, y, '.'); por(10, y, '.'); }

  const predios: Predio[] = PREDIOS.map(([id, x0, y0]) => {
    for (let y = y0; y < y0 + 4; y++) for (let x = x0; x < x0 + 5; x++) por(x, y, y < y0 + 2 ? 'R' : 'W');
    const porta = [x0 + 2, y0 + 3] as const;
    por(porta[0], porta[1], 'P');
    return { id, x0, y0, porta };
  });

  // Enfeites: postes na praça, árvores e flores no gramado do meio.
  for (const [x, y] of [[8, 5], [11, 5]] as const) por(x, y, 'L');
  for (const [x, y] of [[7, 8], [12, 8], [7, 10], [12, 10], [1, 13], [18, 13]] as const) por(x, y, 'T');
  for (const [x, y] of [[8, 7], [11, 7], [8, 9], [11, 11], [3, 7], [16, 7], [5, 13], [14, 13], [1, 7], [18, 7]] as const) por(x, y, 'f');

  const placa = [8, 13] as const;
  por(placa[0], placa[1], 'S');
  return { grade, predios, placa, inicio: [9, 13] };
}

export const tileHub = (m: MapaHub, x: number, y: number): TileHub => (y >= 0 && y < HUB_A && x >= 0 && x < HUB_L ? m.grade[y][x] : 'T');
export const livreHub = (m: MapaHub, x: number, y: number) => !SOLIDOS.has(tileHub(m, x, y));

export type AlvoHub = { tipo: 'predio'; predio: Predio } | { tipo: 'placa' } | null;

/** O que está na frente de quem anda (o tile para onde olha): a porta de um prédio ou a placa. */
export function alvoNoHub(m: MapaHub, x: number, y: number, dir: Dir): AlvoHub {
  const [dx, dy] = PASSO[dir];
  const tx = x + dx;
  const ty = y + dy;
  const t = tileHub(m, tx, ty);
  if (t === 'P') {
    const predio = m.predios.find((p) => p.porta[0] === tx && p.porta[1] === ty);
    return predio ? { tipo: 'predio', predio } : null;
  }
  if (t === 'S') return { tipo: 'placa' };
  return null;
}
