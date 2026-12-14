// A pixel art do interior do MindSet, desenhada por código como a da praça e a do Cassino. Coordenadas do mundo
// (1 tile = 16 px); o canvas aplica a escala. Mármore xadrez, azul da Ledur, madeira e o verde da lousa; sem roxo.
import { TILE } from '../motor';
import { MIN_A, MIN_L, tileMindset, type MapaMindset } from './mapaMindset';

type Ctx = CanvasRenderingContext2D;

const px = (ctx: Ctx, x: number, y: number, w: number, h: number, cor: string) => {
  ctx.fillStyle = cor;
  ctx.fillRect(x, y, w, h);
};

const C = {
  marmore: '#dde3e8', marmoreEsc: '#b9c3cc', veio: '#c9d3dc',
  parede: '#2f6b98', paredeClara: '#3f7fb0', paredeFriso: '#dde3e8', paredeBase: '#12293b',
  passadeira: '#12293b', passadeiraBorda: '#9cc7e8',
  madeira: '#6e4a26', madeiraClara: '#8a5e32', madeiraEsc: '#4a3220',
  lousa: '#1f4a35', lousaMoldura: '#8a5e32', giz: '#f3f5f7',
  branco: '#f3f5f7', preto: '#0b0f14', pele: '#f1c27d', ouro: '#d6b25e',
};

function piso(ctx: Ctx, x: number, y: number, tx: number, ty: number) {
  // mármore em xadrez, com um veio de vez em quando
  px(ctx, x, y, TILE, TILE, (tx + ty) % 2 ? C.marmore : C.marmoreEsc);
  if ((tx * 7 + ty * 3) % 5 === 0) { px(ctx, x + 3, y + 5, 5, 1, C.veio); px(ctx, x + 8, y + 6, 4, 1, C.veio); }
}

function passadeira(ctx: Ctx, x: number, y: number, tx: number) {
  px(ctx, x, y, TILE, TILE, C.passadeira);
  if (tx === 9) px(ctx, x + 1, y, 1, TILE, C.passadeiraBorda);
  if (tx === 10) px(ctx, x + 14, y, 1, TILE, C.passadeiraBorda);
}

function parede(ctx: Ctx, x: number, y: number, ty: number) {
  if (ty !== 0) { px(ctx, x, y, TILE, TILE, C.paredeBase); px(ctx, x, y, TILE, 1, C.parede); return; }
  px(ctx, x, y, TILE, TILE, C.parede);
  for (let k = 0; k < TILE; k += 8) px(ctx, x + k, y + 2, 1, 10, C.paredeClara);
  px(ctx, x, y + 12, TILE, 1, C.paredeFriso);
  px(ctx, x, y + 14, TILE, 2, C.paredeBase);
}

function porta(ctx: Ctx, x: number, y: number) {
  px(ctx, x, y, TILE, TILE, C.passadeira);
  px(ctx, x, y + 6, TILE, 10, '#c4ab74');
  px(ctx, x, y + 6, TILE, 1, C.passadeiraBorda);
}

/** A estante dos baralhos na parede de cima: caixas de cartas coloridas em duas prateleiras. */
function estante(ctx: Ctx, tempo: number) {
  const x = 2 * TILE;
  const w = 6 * TILE;
  px(ctx, x, 0, w, 15, C.madeiraEsc);
  px(ctx, x, 7, w, 1, C.madeira);
  px(ctx, x, 14, w, 1, C.madeira);
  const cores = ['#c13b3b', '#2f6b98', '#3fbf8a', '#f0ae45', '#9cc7e8', '#e5675f'];
  for (let k = 0; k < 16; k++) {
    px(ctx, x + 3 + k * 6, 2, 4, 5, cores[k % 6]);
    px(ctx, x + 3 + k * 6, 9, 4, 5, cores[(k + 3) % 6]);
  }
  // uma caixa "brilha" de cada vez: a do baralho escolhido
  const k = Math.floor(tempo / 900) % 16;
  px(ctx, x + 3 + k * 6, 1, 4, 1, C.branco);
}

/** A lousa: um problema de xadrez e umas contas do PROTOCOLO, em giz. */
function lousa(ctx: Ctx) {
  const x = 12 * TILE;
  const w = 5 * TILE;
  px(ctx, x, 0, w, 15, C.lousaMoldura);
  px(ctx, x + 2, 1, w - 4, 12, C.lousa);
  ctx.fillStyle = C.giz;
  ctx.font = 'bold 5px monospace';
  ctx.fillText('Cd5+ Rxd5', x + 5, 6);
  ctx.fillText('3 rodadas · 2 vitórias', x + 5, 11);
  px(ctx, x + 60, 13, 6, 1, C.giz); // o giz no pé da lousa
}

function mesaXadrez(ctx: Ctx, x0: number, y0: number) {
  const x = x0 * TILE;
  const y = y0 * TILE;
  ctx.fillStyle = 'rgba(0,0,0,0.25)';
  ctx.fillRect(x + 3, y + 13, 26, 3);
  px(ctx, x + 2, y + 1, 28, 13, C.madeira);
  px(ctx, x + 2, y + 1, 28, 1, C.madeiraClara);
  // tabuleiro 8×8 em miniatura
  for (let i = 0; i < 8; i++) for (let j = 0; j < 8; j++) px(ctx, x + 8 + i * 2, y + 3 + j, 2, 1, (i + j) % 2 ? '#3a2a1a' : '#f3e2b8');
  px(ctx, x + 10, y + 2, 1, 2, C.branco);
  px(ctx, x + 18, y + 2, 1, 2, C.preto);
  px(ctx, x + 14, y + 9, 1, 2, C.branco);
  // os banquinhos dos dois lados
  px(ctx, x - 1, y + 6, 3, 5, C.madeiraEsc);
  px(ctx, x + 30, y + 6, 3, 5, C.madeiraEsc);
}

/** A arena do PROTOCOLO: uma mesa escura com as três fileiras de cada lado e a linha do meio acesa. */
function arena(ctx: Ctx, m: MapaMindset, tempo: number) {
  const { x0, y0, l, a } = m.arena;
  const x = x0 * TILE;
  const y = y0 * TILE;
  const w = l * TILE;
  const h = a * TILE;
  ctx.fillStyle = 'rgba(0,0,0,0.3)';
  ctx.fillRect(x + 2, y + h - 1, w - 4, 3);
  px(ctx, x, y, w, h, '#2b2f36');
  px(ctx, x + 2, y + 2, w - 4, h - 4, '#0d1d2a');
  for (let f = 0; f < 3; f++) {
    px(ctx, x + 5, y + 5 + f * 6, w - 10, 4, '#12293b');
    px(ctx, x + 5, y + h - 9 - f * 6, w - 10, 4, '#12293b');
  }
  const pulso = Math.floor(tempo / 300) % 2;
  px(ctx, x + 3, y + h / 2 - 1, w - 6, 2, pulso ? '#f0ae45' : '#9cc7e8');
  // umas cartas jogadas nas fileiras
  for (const [cx, cy, cor] of [[8, 6, '#c13b3b'], [20, 12, '#2f6b98'], [38, 6, '#3fbf8a'], [14, 32, '#f0ae45'], [30, 38, '#9cc7e8']] as const) {
    px(ctx, x + cx, y + cy, 5, 4, cor);
  }
}

function busto(ctx: Ctx) {
  const x = 9 * TILE;
  const y = 2 * TILE;
  px(ctx, x + 6, y + 8, 20, 8, C.marmoreEsc);
  px(ctx, x + 4, y + 14, 24, 2, '#8a96a3');
  px(ctx, x + 11, y - 6, 10, 9, C.marmore);
  px(ctx, x + 9, y + 2, 14, 6, C.marmore);
  px(ctx, x + 13, y - 3, 1, 1, '#8a96a3');
  px(ctx, x + 18, y - 3, 1, 1, '#8a96a3');
  px(ctx, x + 14, y + 0, 4, 1, '#8a96a3');
}

function vaso(ctx: Ctx, x: number, y: number, tx: number, ty: number) {
  piso(ctx, x, y, tx, ty);
  px(ctx, x + 5, y + 10, 6, 5, '#2f6b98');
  px(ctx, x + 4, y + 3, 8, 6, '#2f6e3c');
  px(ctx, x + 6, y + 1, 4, 3, '#3f8f4f');
}

/** O Mestre (barba branca e túnica azul) e o Árbitro (camisa listrada e apito), de frente para o salão. */
function pessoa(ctx: Ctx, tx: number, ty: number, quem: 'mestre' | 'arbitro', tempo: number) {
  const x = tx * TILE;
  const y = ty * TILE;
  const r = Math.floor(tempo / 800 + tx) % 2;
  ctx.fillStyle = 'rgba(0,0,0,0.25)';
  ctx.beginPath();
  ctx.ellipse(x + 8, y + 15, 5, 1.6, 0, 0, Math.PI * 2);
  ctx.fill();
  if (quem === 'mestre') {
    px(ctx, x + 4, y + 7 - r, 8, 8 + r, '#2f6b98');
    px(ctx, x + 4, y + 13, 8, 2, '#255a80');
    px(ctx, x + 5, y + 3 - r, 6, 4, C.pele);
    px(ctx, x + 6, y + 4 - r, 1, 1, C.preto);
    px(ctx, x + 9, y + 4 - r, 1, 1, C.preto);
    px(ctx, x + 5, y + 6 - r, 6, 3, C.branco); // a barba
    px(ctx, x + 5, y + 1 - r, 6, 2, C.marmoreEsc);
    px(ctx, x + 12, y + 6, 1, 9, C.madeira); // o cajado
  } else {
    px(ctx, x + 5, y + 12, 2, 3, C.preto);
    px(ctx, x + 9, y + 12, 2, 3, C.preto);
    px(ctx, x + 4, y + 7 - r, 8, 5 + r, C.branco);
    for (let k = 0; k < 4; k++) px(ctx, x + 4 + k * 2, y + 7 - r, 1, 5 + r, C.preto);
    px(ctx, x + 5, y + 3 - r, 6, 4, C.pele);
    px(ctx, x + 6, y + 4 - r, 1, 1, C.preto);
    px(ctx, x + 9, y + 4 - r, 1, 1, C.preto);
    px(ctx, x + 5, y + 1 - r, 6, 2, '#3a2a1a');
    px(ctx, x + 10, y + 6 - r, 2, 1, C.ouro); // o apito
  }
}

export function desenharMindset(ctx: Ctx, m: MapaMindset, tempo: number) {
  for (let ty = 0; ty < MIN_A; ty++) {
    for (let tx = 0; tx < MIN_L; tx++) {
      const x = tx * TILE;
      const y = ty * TILE;
      const t = tileMindset(m, tx, ty);
      if (t === '#' || t === 'b' || t === 'L') parede(ctx, x, y, ty);
      else if (t === 'P') porta(ctx, x, y);
      else if (t === 'T') passadeira(ctx, x, y, tx);
      else if (t === 'o') vaso(ctx, x, y, tx, ty);
      else piso(ctx, x, y, tx, ty);
    }
  }
  estante(ctx, tempo);
  lousa(ctx);
  busto(ctx);
  for (const [x, y] of m.xadrez) mesaXadrez(ctx, x, y);
  arena(ctx, m, tempo);
  pessoa(ctx, m.mestre[0], m.mestre[1], 'mestre', tempo);
  pessoa(ctx, m.arbitro[0], m.arbitro[1], 'arbitro', tempo);
}
