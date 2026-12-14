// O HUB do DEV (MKII): a cidade vista de cima, com o Cassino, o MindSet, o Zoo e a Prisão. Andando até a porta e
// apertando Espaço, entra no prédio. Sem React nem canvas: só a grade (testada em tests/dev-toys.test.ts).
//
// Desenho do responsável (esboço de 2026-12-11, aprovado no rascunho): grade 24×20. Embaixo, a estrada de asfalto, de
// ponta a ponta (entra-se pela ponta esquerda, onde fica a placa). Dela sobe um degrau e um corredor pela esquerda, que
// atravessa o topo, desce um pouco à direita e volta ao meio, de onde desce de novo até a estrada. A Prisão fica na
// borda esquerda, o Cassino no miolo, o Zoo à direita do corredor do meio, junto à estrada, e o MindSet no alto à
// direita, com um ramal só dele. Entre as laterais dos prédios e as ruas fica sempre uma faixa de grama.
import { PASSO, type Dir } from './motor';

export const HUB_L = 24;
export const HUB_A = 20;

export type PredioId = 'cassino' | 'mindset' | 'zoo' | 'prisao';
/** Tiles: `g` grama, `.` caminho, `A` asfalto, `f` flores, `T` árvore, `R` telhado, `W` parede, `P` porta, `S` placa, `L` poste. */
export type TileHub = 'g' | '.' | 'A' | 'f' | 'T' | 'R' | 'W' | 'P' | 'S' | 'L';
const SOLIDOS = new Set<TileHub>(['T', 'R', 'W', 'P', 'S', 'L']);

/** Um prédio: duas linhas de telhado e o resto de parede; as portas ficam na linha de baixo. */
export type Predio = { id: PredioId; x0: number; y0: number; l: number; a: number; portas: ReadonlyArray<readonly [number, number]> };
export type MapaHub = { grade: TileHub[][]; predios: Predio[]; placa: readonly [number, number]; inicio: readonly [number, number] };

const PREDIOS: Array<{ id: PredioId; x0: number; y0: number; l: number; a: number; portas: number[] }> = [
  { id: 'cassino', x0: 6, y0: 6, l: 6, a: 5, portas: [8, 9] },
  { id: 'mindset', x0: 20, y0: 4, l: 3, a: 5, portas: [21] },
  { id: 'zoo', x0: 16, y0: 12, l: 6, a: 4, portas: [18, 19] },
  { id: 'prisao', x0: 0, y0: 7, l: 3, a: 5, portas: [1] },
];

export function montarHub(): MapaHub {
  const grade: TileHub[][] = Array.from({ length: HUB_A }, () => Array.from({ length: HUB_L }, () => 'g' as TileHub));
  const area = (x0: number, y0: number, x1: number, y1: number, t: TileHub) => {
    for (let y = y0; y <= y1; y++) for (let x = x0; x <= x1; x++) grade[y][x] = t;
  };

  // Árvores na borda; a estrada sai pelos dois lados.
  for (let x = 0; x < HUB_L; x++) { grade[0][x] = 'T'; grade[HUB_A - 1][x] = 'T'; }
  for (let y = 0; y < HUB_A; y++) if (y < 17 || y > 18) { grade[y][0] = 'T'; grade[y][HUB_L - 1] = 'T'; }

  area(0, 17, HUB_L - 1, 18, 'A'); // a estrada
  area(4, 2, 4, 13, '.'); // o corredor da esquerda (uma casa de largura, longe da Prisão)
  area(4, 2, 18, 3, '.'); // o topo
  area(17, 2, 18, 7, '.'); // a descida da direita (longe do MindSet)
  area(13, 6, 18, 7, '.'); // de volta ao meio
  area(13, 6, 14, 16, '.'); // o corredor do meio, até a estrada
  area(4, 12, 12, 12, '.'); // a rua do Cassino
  area(1, 13, 12, 13, '.'); // e a da Prisão
  grade[12][1] = '.';
  area(6, 12, 7, 16, '.'); // o degrau até a estrada
  area(15, 9, 22, 10, '.'); // o ramal do MindSet
  area(8, 11, 9, 11, '.'); // a calçada do Cassino
  area(18, 16, 19, 16, '.'); // e a do Zoo

  const predios: Predio[] = PREDIOS.map(({ id, x0, y0, l, a, portas }) => {
    for (let y = y0; y < y0 + a; y++) for (let x = x0; x < x0 + l; x++) grade[y][x] = y < y0 + 2 ? 'R' : 'W';
    const p = portas.map((x) => [x, y0 + a - 1] as const);
    for (const [x, y] of p) grade[y][x] = 'P';
    return { id, x0, y0, l, a, portas: p };
  });

  // Enfeites: árvores e flores na grama, postes na beira da estrada.
  const naGrama = (x: number, y: number, t: TileHub) => { if (grade[y][x] === 'g') grade[y][x] = t; };
  for (const [x, y] of [[6, 4], [11, 4], [8, 4], [16, 4], [16, 11], [3, 15], [10, 15], [21, 1], [1, 1], [1, 4], [12, 15], [3, 5], [19, 5]] as const) naGrama(x, y, 'T');
  for (const [x, y] of [[7, 5], [10, 5], [15, 5], [5, 6], [5, 9], [2, 14], [11, 14], [20, 11], [22, 11], [4, 15], [9, 15], [3, 9], [15, 13], [19, 3]] as const) naGrama(x, y, 'f');
  for (const [x, y] of [[10, 16], [21, 16], [4, 16]] as const) naGrama(x, y, 'L');

  const placa = [2, 16] as const;
  grade[placa[1]][placa[0]] = 'S';
  return { grade, predios, placa, inicio: [1, 17] };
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
    const predio = m.predios.find((p) => p.portas.some(([px, py]) => px === tx && py === ty));
    return predio ? { tipo: 'predio', predio } : null;
  }
  if (t === 'S') return { tipo: 'placa' };
  return null;
}
