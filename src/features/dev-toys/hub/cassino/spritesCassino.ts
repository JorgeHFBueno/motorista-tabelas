// A pixel art do interior do Cassino, desenhada por código como a da praça e a da Prisão. Coordenadas do mundo
// (1 tile = 16 px); o canvas aplica a escala. Vinho, madeira, feltro verde e dourado; sem roxo.
import { TILE } from '../motor';
import { CAS_A, CAS_L, tileCassino, type Crupie, type MapaCassino, type Mesa } from './mapaCassino';

type Ctx = CanvasRenderingContext2D;

const px = (ctx: Ctx, x: number, y: number, w: number, h: number, cor: string) => {
  ctx.fillStyle = cor;
  ctx.fillRect(x, y, w, h);
};
const ruido = (x: number, y: number, s = 0) => (((x * 73856093) ^ (y * 19349663) ^ (s * 83492791)) >>> 0) % 1000;

const C = {
  piso: '#3a1d22', pisoJunta: '#2e161a', pisoPinta: '#47252b',
  tapete: '#8e252c', tapeteBorda: '#d6b25e', tapeteDesenho: '#b8323a',
  parede: '#4a2a1a', paredeClara: '#5e3824', paredeFriso: '#d6b25e', paredeBase: '#2b1810',
  madeira: '#6e4a26', madeiraClara: '#8a5e32', madeiraEsc: '#4a3220',
  feltro: '#1f6b45', feltroClaro: '#2a8556', feltroEsc: '#16503a', feltroNeo: '#1f5d8a', feltroNeoClaro: '#2f6b98',
  ouro: '#d6b25e', ouroClaro: '#f0ae45', carta: '#f3f5f7', copas: '#c13b3b', preto: '#0b0f14',
  camisa: '#f3f5f7', colete: '#1c2026', gravata: '#c13b3b', pele: '#f1c27d', cabelo: '#3a2a1a',
};

function piso(ctx: Ctx, x: number, y: number, tx: number, ty: number) {
  px(ctx, x, y, TILE, TILE, C.piso);
  px(ctx, x, y + 15, TILE, 1, C.pisoJunta);
  px(ctx, x + 15, y, 1, TILE, C.pisoJunta);
  const r = ruido(tx, ty, 3);
  px(ctx, x + (r % 12) + 2, y + ((r >> 4) % 12) + 2, 2, 1, C.pisoPinta);
}

function tapete(ctx: Ctx, x: number, y: number, tx: number) {
  px(ctx, x, y, TILE, TILE, C.tapete);
  if (tx === 8) px(ctx, x, y, 2, TILE, C.tapeteBorda);
  if (tx === 11) px(ctx, x + 14, y, 2, TILE, C.tapeteBorda);
  // losangos dourados alternados
  px(ctx, x + 7, y + 4, 2, 1, C.tapeteDesenho);
  px(ctx, x + 6, y + 5, 4, 1, C.tapeteDesenho);
  px(ctx, x + 7, y + 6, 2, 1, C.tapeteDesenho);
  px(ctx, x + 7, y + 12, 2, 1, C.ouro);
}

function parede(ctx: Ctx, x: number, y: number, ty: number) {
  const frente = ty === 0;
  px(ctx, x, y, TILE, TILE, frente ? C.parede : C.paredeBase);
  if (!frente) { px(ctx, x, y, TILE, 1, C.parede); return; }
  for (let k = 0; k < TILE; k += 8) px(ctx, x + k, y + 2, 1, 11, C.paredeClara);
  px(ctx, x, y + 12, TILE, 1, C.paredeFriso);
  px(ctx, x, y + 14, TILE, 2, C.paredeBase);
}

function porta(ctx: Ctx, x: number, y: number) {
  px(ctx, x, y, TILE, TILE, C.tapete);
  px(ctx, x, y + 6, TILE, 10, '#c4ab74');
  px(ctx, x, y + 6, TILE, 1, C.ouro);
}

/** O placar na parede de cima: um quadro com as três primeiras posições piscando. */
function placar(ctx: Ctx, tempo: number) {
  const x = 8 * TILE + 2;
  const y = 1;
  const w = 4 * TILE - 4;
  px(ctx, x, y, w, 13, C.madeiraEsc);
  px(ctx, x + 1, y + 1, w - 2, 11, C.preto);
  ctx.fillStyle = C.ouroClaro;
  ctx.font = 'bold 5px monospace';
  ctx.textAlign = 'center';
  ctx.fillText('PLACAR', x + w / 2, y + 6);
  ctx.textAlign = 'start';
  for (let k = 0; k < 3; k++) {
    const aceso = (Math.floor(tempo / 500) + k) % 3 !== 0;
    px(ctx, x + 6 + k * 18, y + 8, 12, 2, aceso ? C.ouro : '#5a4a20');
  }
}

function slot(ctx: Ctx, x: number, y: number, tx: number, ty: number, tempo: number) {
  piso(ctx, x, y, tx, ty);
  px(ctx, x + 2, y, 12, 16, '#8e252c');
  px(ctx, x + 2, y, 12, 2, C.ouro);
  px(ctx, x + 3, y + 3, 10, 5, C.preto);
  const giro = Math.floor(tempo / 120 + ty);
  const cores = ['#f0ae45', '#c13b3b', '#3fbf8a', '#f3f5f7'];
  for (let k = 0; k < 3; k++) px(ctx, x + 4 + k * 3, y + 4, 2, 3, cores[(giro + k * 2 + ty) % 4]);
  px(ctx, x + 4, y + 10, 8, 2, C.madeiraEsc);
  px(ctx, x + 14, y + 2, 1, 6, '#8a929c');
  px(ctx, x + 13, y + 1, 3, 2, C.copas);
  px(ctx, x + 3, y + 14, 10, 2, '#5a1a1e');
}

function mesa(ctx: Ctx, m: Mesa, tempo: number) {
  const x = m.x0 * TILE;
  const y = m.y0 * TILE;
  const w = m.l * TILE;
  const h = m.a * TILE;
  const neo = m.jogo === 'neo';
  const feltro = neo ? C.feltroNeo : C.feltro;
  const claro = neo ? C.feltroNeoClaro : C.feltroClaro;
  // sombra, borda de madeira e o feltro com os cantos arredondados
  ctx.fillStyle = 'rgba(0,0,0,0.35)';
  ctx.fillRect(x + 2, y + h - 1, w - 4, 3);
  px(ctx, x + 2, y, w - 4, h, C.madeira);
  px(ctx, x, y + 2, w, h - 4, C.madeira);
  px(ctx, x + 3, y + 2, w - 6, h - 4, feltro);
  px(ctx, x + 2, y + 3, w - 4, h - 6, feltro);
  px(ctx, x + 2, y + 1, w - 4, 1, C.madeiraClara);
  px(ctx, x + 5, y + 4, w - 10, 1, claro);
  if (m.jogo === 'vinteum') {
    // meia-lua do 21: a linha dourada e as cartas do crupiê
    px(ctx, x + 8, y + h - 9, w - 16, 1, C.ouro);
    carta(ctx, x + 26, y + 6, true);
    carta(ctx, x + 32, y + 6, false);
    for (let k = 0; k < 3; k++) px(ctx, x + 12 + k * 16, y + h - 6, 4, 2, C.ouroClaro);
  } else if (m.jogo === 'poker') {
    // o pote e as cinco cartas da mesa
    for (let k = 0; k < 5; k++) carta(ctx, x + 14 + k * 7, y + 11, k < 3 || Math.floor(tempo / 1400) % 2 === 0);
    px(ctx, x + 28, y + 20, 6, 3, C.ouro);
    px(ctx, x + 29, y + 19, 4, 1, C.ouroClaro);
  } else {
    // o monte e a pilha de descarte do NEO
    carta(ctx, x + 22, y + 11, false);
    carta(ctx, x + 23, y + 10, false);
    carta(ctx, x + 34, y + 11, true);
  }
}

function carta(ctx: Ctx, x: number, y: number, aberta: boolean) {
  px(ctx, x, y, 5, 7, aberta ? C.carta : '#8e252c');
  if (aberta) px(ctx, x + 2, y + 2, 1, 3, C.copas);
  else px(ctx, x + 1, y + 1, 3, 5, '#b8323a');
}

function balcao(ctx: Ctx, x: number, y: number, ty: number) {
  px(ctx, x, y, TILE, TILE, C.madeira);
  px(ctx, x, y, TILE, 2, C.madeiraClara);
  px(ctx, x + 2, y + 4, 12, 9, C.madeiraEsc);
  // a grade do caixa no meio
  if (ty === 7) for (let k = 0; k < 4; k++) px(ctx, x + 3 + k * 3, y + 3, 1, 10, C.ouro);
}

function estante(ctx: Ctx, x: number, y: number, tx: number, ty: number) {
  px(ctx, x, y, TILE, TILE, C.madeiraEsc);
  px(ctx, x, y + 7, TILE, 1, C.madeira);
  for (let k = 0; k < 3; k++) {
    const r = ruido(tx, ty, k);
    px(ctx, x + 2 + k * 5, y + 2, 3, 5, ['#f0ae45', '#3fbf8a', '#9cc7e8'][r % 3]);
    px(ctx, x + 2 + k * 5, y + 10, 3, 4, ['#c13b3b', '#d6b25e', '#f3f5f7'][(r >> 3) % 3]);
  }
}

function vaso(ctx: Ctx, x: number, y: number, tx: number, ty: number) {
  piso(ctx, x, y, tx, ty);
  px(ctx, x + 5, y + 10, 6, 5, C.ouro);
  px(ctx, x + 6, y + 9, 4, 1, C.ouroClaro);
  px(ctx, x + 4, y + 3, 8, 6, '#2f6e3c');
  px(ctx, x + 6, y + 1, 4, 3, '#3f8f4f');
}

/** O crupiê (e o caixa, de viseira): camisa branca, colete preto e gravata-borboleta, de frente para o salão. */
function crupie(ctx: Ctx, c: Crupie, tempo: number) {
  const x = c.x * TILE;
  const y = c.y * TILE;
  const respira = Math.floor(tempo / 700 + c.x) % 2;
  ctx.fillStyle = 'rgba(0,0,0,0.25)';
  ctx.beginPath();
  ctx.ellipse(x + 8, y + 15, 5, 1.6, 0, 0, Math.PI * 2);
  ctx.fill();
  px(ctx, x + 5, y + 12, 2, 3, C.colete);
  px(ctx, x + 9, y + 12, 2, 3, C.colete);
  px(ctx, x + 4, y + 7 - respira, 8, 5 + respira, C.camisa);
  px(ctx, x + 4, y + 7 - respira, 2, 5 + respira, C.colete);
  px(ctx, x + 10, y + 7 - respira, 2, 5 + respira, C.colete);
  px(ctx, x + 7, y + 7 - respira, 2, 1, C.gravata);
  px(ctx, x + 3, y + 8, 1, 4, C.camisa);
  px(ctx, x + 12, y + 8, 1, 4, C.camisa);
  px(ctx, x + 5, y + 3 - respira, 6, 4, C.pele);
  px(ctx, x + 6, y + 4 - respira, 1, 1, C.preto);
  px(ctx, x + 9, y + 4 - respira, 1, 1, C.preto);
  px(ctx, x + 5, y + 1 - respira, 6, 2, C.cabelo);
  if (c.jogo === 'carteira') px(ctx, x + 4, y + 2 - respira, 8, 1, '#3fbf8a'); // a viseira do caixa
}

export function desenharCassino(ctx: Ctx, m: MapaCassino, tempo: number) {
  for (let ty = 0; ty < CAS_A; ty++) {
    for (let tx = 0; tx < CAS_L; tx++) {
      const x = tx * TILE;
      const y = ty * TILE;
      const t = tileCassino(m, tx, ty);
      if (t === '#' || t === 'q') parede(ctx, x, y, ty);
      else if (t === 'P') porta(ctx, x, y);
      else if (t === 'T') tapete(ctx, x, y, tx);
      else if (t === 's') slot(ctx, x, y, tx, ty, tempo);
      else if (t === 'c') balcao(ctx, x, y, ty);
      else if (t === 'e') estante(ctx, x, y, tx, ty);
      else if (t === 'o') vaso(ctx, x, y, tx, ty);
      else piso(ctx, x, y, tx, ty); // piso, crupiê (em pé no piso) e o chão debaixo das mesas
    }
  }
  placar(ctx, tempo);
  for (const mesaAqui of m.mesas) mesa(ctx, mesaAqui, tempo);
  for (const c of m.crupies) {
    if (c.jogo === 'carteira') estante(ctx, c.x * TILE, c.y * TILE, c.x, c.y);
    crupie(ctx, c, tempo);
  }
}
