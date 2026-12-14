// A pixel art do HUB do DEV, desenhada por código (sem imagens), como a da Prisão. Prédios de qualquer tamanho (o
// Cassino é o maior), caminhos de terra e a estrada de asfalto. Coordenadas do mundo (1 tile = 16 px);
// o canvas aplica a escala. Cores da Ledur e da natureza, sem roxo.
import { TILE } from './motor';
import { tileHub, type MapaHub, type Predio, type PredioId } from './mapaHub';

type Ctx = CanvasRenderingContext2D;

const px = (ctx: Ctx, x: number, y: number, w: number, h: number, cor: string) => {
  ctx.fillStyle = cor;
  ctx.fillRect(x, y, w, h);
};
const ruido = (x: number, y: number, s = 0) => (((x * 73856093) ^ (y * 19349663) ^ (s * 83492791)) >>> 0) % 1000;

const ESTILO: Record<PredioId, { nome: string; telhado: string; telhadoEsc: string; parede: string; paredeEsc: string; porta: string; placa: string }> = {
  cassino: { nome: 'CASSINO', telhado: '#b8323a', telhadoEsc: '#8e252c', parede: '#f3e2b8', paredeEsc: '#d9c391', porta: '#5a1a1e', placa: '#f0ae45' },
  mindset: { nome: 'MINDSET', telhado: '#2f6b98', telhadoEsc: '#255a80', parede: '#dde3e8', paredeEsc: '#b9c3cc', porta: '#12293b', placa: '#9cc7e8' },
  zoo: { nome: 'ZOO', telhado: '#3f8f4f', telhadoEsc: '#2f6e3c', parede: '#c9a46a', paredeEsc: '#a88550', porta: '#4a3220', placa: '#b6e3a0' },
  prisao: { nome: 'PRISAO', telhado: '#3a3f47', telhadoEsc: '#2b2f36', parede: '#7d8794', paredeEsc: '#656e7a', porta: '#2b2f36', placa: '#e5675f' },
};

function grama(ctx: Ctx, x: number, y: number, tx: number, ty: number) {
  px(ctx, x, y, TILE, TILE, '#5a9a4a');
  for (let k = 0; k < 4; k++) {
    const r = ruido(tx, ty, k);
    px(ctx, x + (r % 14) + 1, y + ((r >> 4) % 13) + 1, 1, 2, k % 2 ? '#4c8a3e' : '#6cae59');
  }
}

function caminho(ctx: Ctx, x: number, y: number, tx: number, ty: number) {
  px(ctx, x, y, TILE, TILE, '#d8c08a');
  for (let k = 0; k < 3; k++) {
    const r = ruido(tx, ty, k + 7);
    px(ctx, x + (r % 14) + 1, y + ((r >> 4) % 14) + 1, 2, 1, k ? '#c4ab74' : '#e6d3a4');
  }
}

function flores(ctx: Ctx, x: number, y: number, tx: number, ty: number) {
  grama(ctx, x, y, tx, ty);
  const cores = ['#e5675f', '#f0ae45', '#f3f5f7'];
  for (let k = 0; k < 5; k++) {
    const r = ruido(tx, ty, k + 21);
    const fx = x + (r % 12) + 2;
    const fy = y + ((r >> 4) % 11) + 2;
    px(ctx, fx, fy, 2, 2, cores[k % 3]);
    px(ctx, fx, fy + 2, 1, 2, '#3f7a35');
  }
}

function arvore(ctx: Ctx, x: number, y: number, tx: number, ty: number) {
  grama(ctx, x, y, tx, ty);
  ctx.fillStyle = 'rgba(0,0,0,0.22)';
  ctx.beginPath();
  ctx.ellipse(x + 8, y + 14, 6, 2, 0, 0, Math.PI * 2);
  ctx.fill();
  px(ctx, x + 7, y + 10, 2, 5, '#6e4a26');
  px(ctx, x + 3, y + 3, 10, 8, '#2f6e3c');
  px(ctx, x + 2, y + 5, 12, 4, '#2f6e3c');
  px(ctx, x + 5, y + 1, 6, 2, '#2f6e3c');
  px(ctx, x + 4, y + 3, 4, 3, '#3f8f4f');
  px(ctx, x + 5, y + 2, 2, 1, '#5aae62');
}

function poste(ctx: Ctx, x: number, y: number, tx: number, ty: number, tempo: number) {
  caminho(ctx, x, y, tx, ty);
  px(ctx, x + 7, y + 4, 2, 11, '#2b2f36');
  px(ctx, x + 5, y + 14, 6, 2, '#2b2f36');
  px(ctx, x + 5, y + 1, 6, 4, '#2b2f36');
  const acesa = Math.floor(tempo / 1700 + tx) % 9 !== 0;
  px(ctx, x + 6, y + 2, 4, 2, acesa ? '#ffd98a' : '#8a7a50');
}

function placa(ctx: Ctx, x: number, y: number, tx: number, ty: number) {
  grama(ctx, x, y, tx, ty);
  px(ctx, x + 7, y + 9, 2, 6, '#6e4a26');
  px(ctx, x + 2, y + 2, 12, 8, '#9c6a3c');
  px(ctx, x + 2, y + 2, 12, 1, '#ab7848');
  px(ctx, x + 2, y + 9, 12, 1, '#6e4a26');
  for (const ly of [4, 6]) px(ctx, x + 4, y + ly, 8, 1, '#3a2a1a');
}

const predioEm = (m: MapaHub, tx: number, ty: number) => m.predios.find((p) => tx >= p.x0 && tx < p.x0 + p.l && ty >= p.y0 && ty < p.y0 + p.a);

/** A estrada de asfalto: meio-fio nas duas beiradas e a faixa amarela tracejada no meio. */
function asfalto(ctx: Ctx, x: number, y: number, tx: number, ty: number) {
  px(ctx, x, y, TILE, TILE, '#3a3f47');
  for (let k = 0; k < 3; k++) {
    const r = ruido(tx, ty, k + 31);
    px(ctx, x + (r % 14) + 1, y + ((r >> 4) % 14) + 1, 1, 1, k ? '#454b54' : '#30343b');
  }
  if (ty === 17) {
    px(ctx, x, y, TILE, 2, '#9aa0a6');
    px(ctx, x, y + 2, TILE, 1, '#5b6472');
    if (tx % 2 === 0) px(ctx, x + 3, y + 15, 10, 1, '#f0ae45');
  } else {
    px(ctx, x, y + 14, TILE, 2, '#9aa0a6');
    if (tx % 2 === 0) px(ctx, x + 3, y, 10, 1, '#f0ae45');
  }
}

function telhado(ctx: Ctx, x: number, y: number, p: Predio, tx: number, ty: number) {
  const e = ESTILO[p.id];
  px(ctx, x, y, TILE, TILE, e.telhado);
  for (let ly = 3; ly < TILE; ly += 4) px(ctx, x, y + ly, TILE, 1, e.telhadoEsc);
  for (let ly = 0; ly < TILE; ly += 4) px(ctx, x + ((ly / 4) % 2 ? 4 : 12), y + ly, 1, 3, e.telhadoEsc);
  if (ty === p.y0) px(ctx, x, y, TILE, 2, e.telhadoEsc);
  if (tx === p.x0) px(ctx, x, y, 1, TILE, e.telhadoEsc);
  if (tx === p.x0 + p.l - 1) px(ctx, x + 15, y, 1, TILE, e.telhadoEsc);
}

function parede(ctx: Ctx, x: number, y: number, p: Predio, tx: number, ty: number, tempo: number) {
  const e = ESTILO[p.id];
  px(ctx, x, y, TILE, TILE, e.parede);
  if (ty === p.y0 + 2) px(ctx, x, y, TILE, 2, 'rgba(0,0,0,0.18)'); // beiral
  if (tx === p.x0) px(ctx, x, y, 1, TILE, e.paredeEsc);
  if (tx === p.x0 + p.l - 1) px(ctx, x + 15, y, 1, TILE, e.paredeEsc);
  const embaixo = ty === p.y0 + p.a - 1;
  if (embaixo) px(ctx, x, y + 14, TILE, 2, e.paredeEsc);
  // janelas nas linhas de parede de cima, uma coluna sim e outra não, fora das colunas das portas
  const colunaDePorta = p.portas.some(([x]) => x === tx);
  if (embaixo || colunaDePorta || (tx - p.x0) % 2 !== 0) {
    // linha de baixo: rodapé e detalhes de cada prédio
    if (p.id === 'cassino' && embaixo) {
      for (let k = 0; k < 4; k++) px(ctx, x + 2 + k * 4, y + 2, 2, 2, (Math.floor(tempo / 250) + k + tx) % 2 ? '#f0ae45' : '#8e252c');
    }
    return;
  }
  // linha de cima: janelas
  if (p.id === 'prisao') {
    px(ctx, x + 4, y + 4, 8, 8, '#1c2026');
    for (let k = 0; k < 4; k++) px(ctx, x + 5 + k * 2, y + 4, 1, 8, '#8a929c');
  } else if (p.id === 'mindset') {
    px(ctx, x + 3, y + 3, 10, 10, '#12293b');
    for (let i = 0; i < 4; i++) for (let j = 0; j < 4; j++) if ((i + j) % 2) px(ctx, x + 4 + i * 2, y + 4 + j * 2, 2, 2, '#dde3e8');
  } else if (p.id === 'zoo') {
    px(ctx, x + 3, y + 4, 10, 8, '#2f4a2a');
    px(ctx, x + 5, y + 7, 2, 2, '#f0ae45');
    px(ctx, x + 9, y + 7, 2, 2, '#f0ae45');
    px(ctx, x + 3, y + 4, 10, 1, '#6e4a26');
  } else {
    px(ctx, x + 3, y + 4, 10, 8, '#12293b');
    px(ctx, x + 4, y + 5, 8, 6, Math.floor(tempo / 600 + tx) % 2 ? '#c13b3b' : '#f0ae45');
  }
}

function porta(ctx: Ctx, x: number, y: number, p: Predio) {
  const e = ESTILO[p.id];
  px(ctx, x, y, TILE, TILE, e.parede);
  px(ctx, x + 3, y + 2, 10, 14, '#2b2f36');
  px(ctx, x + 4, y + 3, 8, 13, e.porta);
  if (p.id === 'prisao') for (let k = 0; k < 3; k++) px(ctx, x + 5 + k * 3, y + 3, 1, 13, '#8a929c');
  else px(ctx, x + 10, y + 9, 1, 2, '#d6b25e');
  px(ctx, x + 2, y + 15, 12, 1, '#c4ab74');
}

export function desenharTileHub(ctx: Ctx, m: MapaHub, tx: number, ty: number, tempo: number) {
  const x = tx * TILE;
  const y = ty * TILE;
  const t = tileHub(m, tx, ty);
  if (t === 'R' || t === 'W' || t === 'P') {
    const p = predioEm(m, tx, ty)!;
    if (t === 'R') telhado(ctx, x, y, p, tx, ty);
    else if (t === 'W') parede(ctx, x, y, p, tx, ty, tempo);
    else porta(ctx, x, y, p);
    return;
  }
  if (t === '.') caminho(ctx, x, y, tx, ty);
  else if (t === 'A') asfalto(ctx, x, y, tx, ty);
  else if (t === 'f') flores(ctx, x, y, tx, ty);
  else if (t === 'T') arvore(ctx, x, y, tx, ty);
  else if (t === 'L') poste(ctx, x, y, tx, ty, tempo);
  else if (t === 'S') placa(ctx, x, y, tx, ty);
  else grama(ctx, x, y, tx, ty);
}

/** O letreiro com o nome, sobre a faixa de baixo do telhado. */
export function letreiro(ctx: Ctx, p: Predio) {
  const e = ESTILO[p.id];
  const w = Math.min(p.l * TILE - 8, 7 * e.nome.length + 10);
  const x = p.x0 * TILE + (p.l * TILE - w) / 2;
  const y = (p.y0 + 1) * TILE + 2;
  px(ctx, x, y, w, 11, '#0b0f14');
  px(ctx, x + 1, y + 1, w - 2, 9, '#1c2630');
  ctx.fillStyle = e.placa;
  ctx.font = 'bold 8px monospace';
  ctx.textAlign = 'center';
  ctx.fillText(e.nome, x + w / 2, y + 8.5);
  ctx.textAlign = 'start';
}

export const nomeDoPredio = (id: PredioId) => ESTILO[id].nome;
