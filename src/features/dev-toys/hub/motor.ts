// Motor comum dos mapas do DEV (o HUB e a Prisão): personagens que andam de tile em tile, com o passo interpolado, e as
// teclas. Sem React nem canvas.
import { PASSO, type Dir } from './prisao/mapa';

export { PASSO, TILE, type Dir } from './prisao/mapa';

export type Ator = { x: number; y: number; deX: number; deY: number; t: number; dur: number; dir: Dir; passos: number };

export const novoAtor = (x: number, y: number, dir: Dir, dur: number): Ator => ({ x, y, deX: x, deY: y, t: 1, dur, dir, passos: 0 });
/** Onde ele está agora, em pixels do mundo (no meio do passo, entre um tile e o outro). */
export const posicao = (a: Ator, tile = 16) => [(a.deX + (a.x - a.deX) * a.t) * tile, (a.deY + (a.y - a.deY) * a.t) * tile] as const;
/** Quadro da caminhada: 0 parado; 1 e 3 um pé à frente. */
export const quadro = (a: Ator) => (a.t < 1 ? (a.t < 0.5 ? (a.passos % 2 ? 1 : 3) : 0) : 0);

/** Anda o passo em curso e, parado, começa o próximo se `livre` deixar (vira para a direção mesmo sem andar). */
export function andar(a: Ator, dt: number, dir: Dir | undefined, livre: (x: number, y: number) => boolean) {
  if (a.t < 1) a.t = Math.min(1, a.t + dt / a.dur);
  if (a.t < 1 || !dir) return;
  a.dir = dir;
  const [dx, dy] = PASSO[dir];
  if (livre(a.x + dx, a.y + dy)) { a.deX = a.x; a.deY = a.y; a.x += dx; a.y += dy; a.t = 0; a.passos++; }
}

export const TECLAS_DIR: Record<string, Dir> = {
  ArrowUp: 'cima', ArrowDown: 'baixo', ArrowLeft: 'esquerda', ArrowRight: 'direita', w: 'cima', s: 'baixo', a: 'esquerda', d: 'direita',
  W: 'cima', S: 'baixo', A: 'esquerda', D: 'direita',
};
export const TECLAS_ACAO = new Set(['Enter', ' ', 'z', 'Z']);
export const TECLAS_SAIR = new Set(['Escape', 'x', 'X']);
export const LETRAS_POR_SEG = 45;
