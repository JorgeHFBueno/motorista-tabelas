// Prisão do HUB do DEV (2026-12-11; antes, /automacoes/retro): a pixel art da prisão, desenhada por código (sem imagens). Tudo em coordenadas do
// mundo (1 tile = 16 px); o canvas aplica a escala. Cores da paleta da Ledur (sem roxo), mais pedra, madeira e ferro.
import type { Resultado } from '../../../automacoes/automacoes';
import { COR_MOLDURA, corDoRosto, rostoNoInstante, type Rosto } from '../../../automacoes/rostosLed';
import { corDoEstado, type Retrato } from './falas';
import { PAREDES, TILE, tileEm, type Dir, type Mapa, type Tile } from './mapa';

type Ctx = CanvasRenderingContext2D;

const px = (ctx: Ctx, x: number, y: number, w: number, h: number, cor: string) => {
  ctx.fillStyle = cor;
  ctx.fillRect(x, y, w, h);
};
const ruido = (x: number, y: number, s = 0) => (((x * 73856093) ^ (y * 19349663) ^ (s * 83492791)) >>> 0) % 1000;

const C = {
  muroTopo: '#2b3139', muroTopoLinha: '#232830',
  muro: '#6b7480', muroClaro: '#7d8794', muroJunta: '#565e69', muroSombra: '#474e58',
  corredor: '#9aa0a6', corredorJunta: '#878d94', corredorPinta: '#a9aeb3',
  cela: '#7a7f86', celaJunta: '#6a6f76', celaPinta: '#868b91',
  madeira: '#9c6a3c', madeiraJunta: '#875a31', madeiraClara: '#ab7848',
  tapete: '#9e3434', tapeteBorda: '#d6b25e',
  ferro: '#2b2f36', ferroBrilho: '#8a929c', ferroTrilho: '#3a3f47',
  navy: '#12293b', navyEsc: '#0d1d2a', azul: '#2f6b98', azulEsc: '#255a80',
  ouro: '#d6b25e', pele: '#f1c27d', bigode: '#5a3a1a', bota: '#1a1a1a', cinto: '#3a2a1a',
  metal: '#dde3e8', metalEsc: '#8a96a3', metalMais: '#5b6470', listraClara: '#f3f5f7',
  bronze: '#b88a3a', bronzeEsc: '#8a6528', gravata: '#c13b3b', camisa: '#f3f5f7',
};

// ---------------------------------------------------------------- tiles

function piso(ctx: Ctx, x: number, y: number, tx: number, ty: number, base: string, junta: string, pinta: string) {
  px(ctx, x, y, TILE, TILE, base);
  px(ctx, x, y, TILE, 1, junta);
  px(ctx, x, y, 1, TILE, junta);
  for (let i = 0; i < 4; i++) {
    const n = ruido(tx, ty, i);
    px(ctx, x + 2 + (n % 12), y + 2 + ((n >> 4) % 12), 1, 1, pinta);
  }
}

function assoalho(ctx: Ctx, x: number, y: number, tx: number, ty: number) {
  px(ctx, x, y, TILE, TILE, C.madeira);
  for (let i = 0; i < 4; i++) {
    px(ctx, x, y + i * 4, TILE, 1, C.madeiraJunta);
    const corte = (ruido(tx, ty, i) % 12) + 2;
    px(ctx, x + corte, y + i * 4, 1, 4, C.madeiraJunta);
    px(ctx, x, y + i * 4 + 1, TILE, 1, C.madeiraClara);
  }
}

/** Muro visto de frente (tem chão embaixo) ou de cima. */
function muro(ctx: Ctx, x: number, y: number, tx: number, ty: number, frente: boolean) {
  if (!frente) {
    px(ctx, x, y, TILE, TILE, C.muroTopo);
    px(ctx, x + ((ruido(tx, ty) % 3) * 5), y + 7, 4, 1, C.muroTopoLinha);
    return;
  }
  px(ctx, x, y, TILE, TILE, C.muro);
  for (let fila = 0; fila < 4; fila++) {
    const yy = y + fila * 4;
    px(ctx, x, yy, TILE, 1, C.muroJunta);
    const desloc = fila % 2 === 0 ? 0 : 4;
    for (let k = desloc; k < TILE; k += 8) px(ctx, x + k, yy, 1, 4, C.muroJunta);
    px(ctx, x + 1, yy + 1, 3, 1, C.muroClaro);
  }
  px(ctx, x, y + TILE - 2, TILE, 2, C.muroSombra);
}

function grades(ctx: Ctx, x: number, y: number) {
  px(ctx, x, y, TILE, 2, C.ferroTrilho);
  px(ctx, x, y + 9, TILE, 2, C.ferroTrilho);
  for (let k = 1; k < TILE; k += 4) {
    px(ctx, x + k, y, 2, TILE, C.ferro);
    px(ctx, x + k, y, 1, TILE, C.ferroBrilho);
  }
}

function cama(ctx: Ctx, x: number, y: number, cabeceira: boolean) {
  px(ctx, x + 1, y, 14, TILE, C.metalMais);
  px(ctx, x + 2, y + (cabeceira ? 1 : 0), 12, TILE - (cabeceira ? 1 : 1), '#dfe6ee');
  if (cabeceira) {
    px(ctx, x + 3, y + 2, 10, 5, '#ffffff');
    px(ctx, x + 3, y + 6, 10, 1, '#c9d3dc');
    px(ctx, x + 2, y + 9, 12, 7, C.azul);
    px(ctx, x + 2, y + 9, 12, 1, C.azulEsc);
  } else {
    px(ctx, x + 2, y, 12, 13, C.azul);
    px(ctx, x + 2, y + 5, 12, 2, C.listraClara);
    px(ctx, x + 1, y + 14, 14, 2, C.metalMais);
  }
}

function vaso(ctx: Ctx, x: number, y: number) {
  px(ctx, x + 4, y + 2, 8, 4, '#c9d3dc');
  px(ctx, x + 3, y + 6, 10, 7, '#e8edf2');
  px(ctx, x + 5, y + 7, 6, 4, '#7fb2d9');
  px(ctx, x + 3, y + 12, 10, 1, '#9aa4ae');
}

function mesa(ctx: Ctx, x: number, y: number, tx: number) {
  px(ctx, x, y + 2, TILE, 9, '#b07a45');
  px(ctx, x, y + 2, TILE, 1, '#c48a52');
  px(ctx, x, y + 11, TILE, 5, '#7a4e24');
  if (tx === 3) {
    px(ctx, x + 2, y + 4, 6, 5, '#f3f5f7');
    px(ctx, x + 3, y + 5, 4, 1, '#9aa4ae');
    px(ctx, x + 3, y + 7, 3, 1, '#9aa4ae');
    px(ctx, x + 10, y + 4, 4, 2, C.ouro);
  }
  if (tx === 2) {
    px(ctx, x + 5, y + 2, 1, 6, '#3a3f47');
    px(ctx, x + 3, y + 1, 5, 2, '#f0d070');
  }
  if (tx === 4) {
    px(ctx, x + 4, y + 4, 5, 4, '#e8edf2');
    px(ctx, x + 9, y + 3, 3, 5, '#ffffff');
    px(ctx, x + 9, y + 4, 3, 1, C.gravata);
  }
}

function arquivo(ctx: Ctx, x: number, y: number) {
  px(ctx, x + 2, y, 12, TILE, C.metalEsc);
  for (let k = 0; k < 3; k++) {
    px(ctx, x + 3, y + 1 + k * 5, 10, 4, '#a3b0bc');
    px(ctx, x + 6, y + 3 + k * 5, 4, 1, C.metalMais);
  }
  px(ctx, x + 11, y + 2, 2, 2, C.ouro);
}

function planta(ctx: Ctx, x: number, y: number) {
  px(ctx, x + 4, y + 10, 8, 6, '#a0522d');
  px(ctx, x + 4, y + 10, 8, 1, '#c06a3a');
  const folha = (fx: number, fy: number, w: number, h: number, c: string) => px(ctx, x + fx, y + fy, w, h, c);
  folha(7, 1, 2, 9, '#1f7a52');
  folha(3, 3, 4, 2, '#2e9d6f');
  folha(9, 2, 4, 2, '#2e9d6f');
  folha(2, 6, 5, 2, '#1f7a52');
  folha(9, 6, 5, 2, '#1f7a52');
  folha(5, 0, 2, 3, '#3fbf8a');
}

function portao(ctx: Ctx, x: number, y: number) {
  px(ctx, x, y, TILE, TILE, '#3a3f47');
  for (let k = 1; k < TILE; k += 3) px(ctx, x + k, y, 2, TILE, C.ferro);
  px(ctx, x, y + 3, TILE, 2, '#1f2329');
  px(ctx, x, y + 11, TILE, 2, '#1f2329');
  px(ctx, x + 5, y + 6, 6, 5, C.ouro);
  px(ctx, x + 6, y + 4, 4, 2, '#8a929c');
  px(ctx, x + 7, y + 8, 2, 2, '#3a2a1a');
}

function placa(ctx: Ctx, x: number, y: number) {
  px(ctx, x + 1, y + 2, 14, 10, '#8b5a2b');
  px(ctx, x + 1, y + 2, 14, 1, '#a8733e');
  px(ctx, x + 1, y + 11, 14, 1, '#5e3c1c');
  for (let k = 0; k < 3; k++) px(ctx, x + 3, y + 4 + k * 2, 6 + (k % 2) * 4, 1, '#f3e2b8');
  px(ctx, x + 7, y + 12, 2, 4, '#5e3c1c');
}

function janela(ctx: Ctx, x: number, y: number, tx: number) {
  px(ctx, x + 4, y + 3, 8, 8, '#1b2f4a');
  if (tx % 2 === 0) px(ctx, x + 9, y + 4, 2, 2, '#f3f5f7');
  else px(ctx, x + 5, y + 5, 1, 1, '#f3f5f7');
  for (let k = 5; k < 12; k += 3) px(ctx, x + k, y + 3, 1, 8, C.ferro);
  px(ctx, x + 3, y + 11, 10, 1, C.muroClaro);
}

/** Os monitores da sala: um ponto por detento, na cor do estado. */
function monitores(ctx: Ctx, x: number, y: number, tx: number, estados: Resultado[], tempo: number) {
  px(ctx, x + 1, y + 2, 14, 10, '#3a3f47');
  px(ctx, x + 2, y + 3, 12, 8, '#0f151b');
  const meus = estados.filter((_, i) => i % 3 === tx - 2);
  meus.forEach((e, i) => {
    const pisca = e === 'erro' && Math.floor(tempo / 400) % 2 === 0;
    px(ctx, x + 3 + (i % 3) * 4, y + 4 + Math.floor(i / 3) * 3, 2, 2, pisca ? '#5a2020' : corDoEstado[e]);
  });
  px(ctx, x + 3, y + 9, 3 + ((Math.floor(tempo / 300) + tx) % 6), 1, '#3fbf8a');
  px(ctx, x + 6, y + 12, 4, 2, '#3a3f47');
}

export function desenharTile(ctx: Ctx, m: Mapa, tx: number, ty: number, estados: Resultado[], tempo: number) {
  const t = tileEm(m, tx, ty);
  const x = tx * TILE;
  const y = ty * TILE;
  const abaixo = tileEm(m, tx, ty + 1);
  const fundoDe = (tt: Tile) => {
    if (tt === ',' || tt === 'B' || tt === 'W') return 'cela';
    if (tt === ':' || tt === 'T' || tt === 'D' || tt === 'C' || tt === 'A' || tt === 'P') return 'sala';
    return 'corredor';
  };
  const chao = (tipo: string) => {
    if (tipo === 'cela') piso(ctx, x, y, tx, ty, C.cela, C.celaJunta, C.celaPinta);
    else if (tipo === 'sala') assoalho(ctx, x, y, tx, ty);
    else piso(ctx, x, y, tx, ty, C.corredor, C.corredorJunta, C.corredorPinta);
  };

  if (PAREDES.has(t)) {
    muro(ctx, x, y, tx, ty, !PAREDES.has(abaixo));
    if (t === 'J') janela(ctx, x, y, tx);
    if (t === 'M') monitores(ctx, x, y, tx, estados, tempo);
    if (t === 'S') placa(ctx, x, y);
    return;
  }
  switch (t) {
    case '|': {
      chao(tileEm(m, tx, ty - 1) === ',' ? 'cela' : 'corredor');
      grades(ctx, x, y);
      return;
    }
    case 'T': {
      assoalho(ctx, x, y, tx, ty);
      px(ctx, x, y, TILE, TILE, C.tapete);
      if (tileEm(m, tx, ty - 1) !== 'T') px(ctx, x, y + 1, TILE, 1, C.tapeteBorda);
      if (tileEm(m, tx, ty + 1) !== 'T') px(ctx, x, y + 14, TILE, 1, C.tapeteBorda);
      if (tileEm(m, tx - 1, ty) !== 'T') px(ctx, x + 1, y, 1, TILE, C.tapeteBorda);
      if (tileEm(m, tx + 1, ty) !== 'T') px(ctx, x + 14, y, 1, TILE, C.tapeteBorda);
      if (tx === 3 && ty === 6) px(ctx, x + 12, y + 6, 8, 4, C.tapeteBorda);
      return;
    }
    case 'G': chao('corredor'); portao(ctx, x, y); return;
    default: break;
  }
  chao(fundoDe(t));
  if (t === 'B') cama(ctx, x, y, tileEm(m, tx, ty - 1) !== 'B');
  if (t === 'W') vaso(ctx, x, y);
  if (t === 'D') mesa(ctx, x, y, tx);
  if (t === 'A') arquivo(ctx, x, y);
  if (t === 'P') planta(ctx, x, y);
  if (t === 'C') {
    px(ctx, x + 3, y + 1, 10, 12, '#3a2a1a');
    px(ctx, x + 4, y + 2, 8, 10, '#5a3a22');
  }
}

// ---------------------------------------------------------------- personagens

function sombra(ctx: Ctx, x: number, y: number, larg = 5) {
  ctx.fillStyle = 'rgba(0,0,0,0.25)';
  ctx.beginPath();
  ctx.ellipse(x + 8, y + 15, larg, 1.6, 0, 0, Math.PI * 2);
  ctx.fill();
}

/** O guarda (o jogador). `passo` 0 parado; 1 e 3 um pé à frente. */
export function desenharGuarda(ctx: Ctx, x: number, y: number, dir: Dir, passo: number) {
  sombra(ctx, x, y);
  if (dir === 'esquerda') {
    ctx.save();
    ctx.translate(x * 2 + TILE, 0);
    ctx.scale(-1, 1);
    guardaDeLado(ctx, x, y, passo);
    ctx.restore();
    return;
  }
  if (dir === 'direita') { guardaDeLado(ctx, x, y, passo); return; }
  const frente = dir === 'baixo';
  const pe1 = passo === 1 ? -1 : 0;
  const pe2 = passo === 3 ? -1 : 0;
  // pernas e botas
  px(ctx, x + 5, y + 12 + pe1, 2, 3, C.navy);
  px(ctx, x + 9, y + 12 + pe2, 2, 3, C.navy);
  px(ctx, x + 5, y + 15 + pe1, 2, 1, C.bota);
  px(ctx, x + 9, y + 15 + pe2, 2, 1, C.bota);
  // tronco
  px(ctx, x + 4, y + 7, 8, 5, C.azul);
  px(ctx, x + 4, y + 11, 8, 1, C.cinto);
  if (frente) {
    px(ctx, x + 7, y + 7, 2, 2, C.metal);
    px(ctx, x + 5, y + 8, 1, 1, C.ouro);
    px(ctx, x + 7, y + 11, 2, 1, C.ouro);
  } else {
    px(ctx, x + 11, y + 9, 1, 4, C.bota);
  }
  // braços balançando
  const braco = passo === 1 ? 1 : passo === 3 ? -1 : 0;
  px(ctx, x + 3, y + 7 + braco, 1, 4, C.azulEsc);
  px(ctx, x + 12, y + 7 - braco, 1, 4, C.azulEsc);
  px(ctx, x + 3, y + 11 + braco, 1, 1, C.pele);
  px(ctx, x + 12, y + 11 - braco, 1, 1, C.pele);
  // cabeça
  px(ctx, x + 5, y + 3, 6, 4, frente ? C.pele : C.bigode);
  if (frente) {
    px(ctx, x + 6, y + 4, 1, 1, C.navy);
    px(ctx, x + 9, y + 4, 1, 1, C.navy);
    px(ctx, x + 6, y + 6, 4, 1, C.bigode);
  }
  // quepe
  px(ctx, x + 4, y + 0, 8, 3, C.navy);
  px(ctx, x + 4, y + 2, 8, 1, C.navyEsc);
  if (frente) {
    px(ctx, x + 7, y + 0, 2, 1, C.ouro);
    px(ctx, x + 5, y + 3, 6, 1, C.navyEsc);
  }
}

function guardaDeLado(ctx: Ctx, x: number, y: number, passo: number) {
  const frente = passo === 1 ? 1 : passo === 3 ? -1 : 0;
  px(ctx, x + 6 + frente, y + 12, 2, 3, C.navy);
  px(ctx, x + 8 - frente, y + 12, 2, 3, '#0d2030');
  px(ctx, x + 6 + frente, y + 15, 3, 1, C.bota);
  px(ctx, x + 8 - frente, y + 15, 3, 1, C.bota);
  px(ctx, x + 5, y + 7, 6, 5, C.azul);
  px(ctx, x + 5, y + 11, 6, 1, C.cinto);
  px(ctx, x + 4, y + 9, 1, 4, C.bota);
  px(ctx, x + 7 + frente, y + 7, 2, 4, C.azulEsc);
  px(ctx, x + 7 + frente, y + 11, 2, 1, C.pele);
  px(ctx, x + 5, y + 3, 6, 4, C.pele);
  px(ctx, x + 5, y + 3, 2, 4, C.bigode);
  px(ctx, x + 9, y + 4, 1, 1, C.navy);
  px(ctx, x + 9, y + 6, 2, 1, C.bigode);
  px(ctx, x + 4, y + 0, 8, 3, C.navy);
  px(ctx, x + 9, y + 3, 4, 1, C.navyEsc);
  px(ctx, x + 10, y + 0, 2, 1, C.ouro);
}

/** O rosto do diretor. */
function rostoDeRobo(ctx: Ctx, x: number, y: number, r: Resultado, tempo: number) {
  // tela em x+5..x+10, y+5..y+7
  const cor = corDoEstado[r];
  if (r === 'sem_dados') {
    const pisca = Math.floor(tempo / 2200) % 7 === 0;
    if (!pisca) { px(ctx, x + 6, y + 6, 1, 1, cor); px(ctx, x + 9, y + 6, 1, 1, cor); }
    return;
  }
  if (r === 'ok') {
    for (const ox of [5, 8]) {
      px(ctx, x + ox, y + 6, 1, 1, cor);
      px(ctx, x + ox + 1, y + 5, 1, 1, cor);
      px(ctx, x + ox + 2, y + 6, 1, 1, cor);
    }
    return;
  }
  if (r === 'aguardando') {
    px(ctx, x + 6, y + 5, 1, 2, cor);
    px(ctx, x + 8, y + 6, 2, 1, cor);
    px(ctx, x + 8, y + 4, 3, 1, '#12293b');
    return;
  }
  for (const ox of [5, 8]) {
    px(ctx, x + ox, y + 5, 1, 1, cor);
    px(ctx, x + ox + 2, y + 5, 1, 1, cor);
    px(ctx, x + ox + 1, y + 6, 1, 1, cor);
    px(ctx, x + ox, y + 7, 1, 1, cor);
    px(ctx, x + ox + 2, y + 7, 1, 1, cor);
  }
}

/**
 * A cabeça do preso: um monitor com a tela de LED (12 × 8, as grades de rostosLed.ts), 1 px do mundo por LED. O canto da tela
 * fica em (x + 2, y - 1).
 */
function cabecaLed(ctx: Ctx, x: number, y: number, rosto: Rosto, r: Resultado, tempo: number) {
  px(ctx, x + 1, y - 3, 14, 12, C.navy);
  px(ctx, x, y - 2, 16, 10, C.navy);
  px(ctx, x + 1, y - 2, 14, 10, C.metal);
  rostoLed(ctx, x, y, rosto, r, tempo);
}

/** Só a tela (também é o que se vê de quem está no escuro). */
export function rostoLed(ctx: Ctx, x: number, y: number, rosto: Rosto, r: Resultado, tempo: number) {
  px(ctx, x + 2, y - 1, 12, 8, '#0c1419');
  const cor = corDoRosto(rosto, r);
  rostoNoInstante(rosto, tempo).forEach((linha, l) => [...linha].forEach((c, i) => {
    if (c !== '.') px(ctx, x + 2 + i, y - 1 + l, 1, 1, c === 'f' ? COR_MOLDURA : c === '-' ? '#5a2020' : cor);
  }));
}

/** Blocos acesos na barra do peito, de 5. Rodando, em verde: é o que já andou. */
const BARRA: Record<Rosto, number> = { ok: 5, rodando: 4, aguardando: 3, erro: 1, dorme: 0, sem_dados: 0 };

/** O macacão listrado com a barra de LEDs no peito. */
function macacao(ctx: Ctx, x: number, y: number, rosto: Rosto, r: Resultado) {
  for (let k = 0; k < 5; k++) px(ctx, x + 2, y + 9 + k, 12, 1, k % 2 === 0 ? C.listraClara : C.navy);
  px(ctx, x + 3, y + 10, 10, 3, C.navy);
  const cor = corDoRosto(rosto === 'rodando' ? 'ok' : rosto, r);
  for (let i = 0; i < 5; i++) px(ctx, x + 3 + i * 2, y + 10.5, 5 / 3, 2, i < BARRA[rosto] ? cor : '#2b3a47');
}

/** Um preso: robô de macacão listrado com o rosto de LED e a luz da antena na mesma cor. Braços para cima quando vai bem. */
export function desenharPreso(ctx: Ctx, x: number, y: number, rosto: Rosto, r: Resultado, passo: number, tempo: number) {
  const pulinho = rosto === 'ok' && Math.floor(tempo / 180) % 9 === 0 ? -1 : 0;
  const treme = rosto === 'erro' && Math.floor(tempo / 90) % 2 === 0 ? 1 : 0;
  sombra(ctx, x, y, 6);
  const bx = x + treme;
  const by = y + pulinho;
  // antena
  px(ctx, bx + 7, by - 4, 2, 1, C.navy);
  const acesa = rosto !== 'erro' || Math.floor(tempo / 250) % 2 === 0;
  px(ctx, bx + 6, by - 7, 4, 3, acesa ? corDoRosto(rosto, r) : '#5a2020');
  // braços
  const b = passo === 1 ? 1 : passo === 3 ? -1 : 0;
  if (rosto === 'ok' || rosto === 'rodando') {
    for (const [lado, d] of [[1, -1], [14, 1]] as const) {
      px(ctx, bx + lado, by + 10, 1, 2, C.metalEsc);
      px(ctx, bx + lado + d, by + 9, 1, 2, C.metalEsc);
      px(ctx, bx + lado + d * 2, by + 7, 1, 3, C.metalEsc);
    }
  } else {
    px(ctx, bx + 1, by + 9 + b, 1, 4, C.metalEsc);
    px(ctx, bx + 14, by + 9 - b, 1, 4, C.metalEsc);
  }
  macacao(ctx, bx, by, rosto, r);
  cabecaLed(ctx, bx, by, rosto, r, tempo);
  px(ctx, bx + 4, by + 14, 3, 2, C.metalMais);
  px(ctx, bx + 9, by + 14, 3, 2, C.metalMais);
}

/** Preso dormindo na cama (não rodou): só a cabeça no travesseiro e o cobertor. */
export function desenharPresoDormindo(ctx: Ctx, x: number, y: number, r: Resultado, tempo: number) {
  px(ctx, x + 7, y - 1, 2, 2, C.navy);
  cabecaLed(ctx, x, y + 4, 'dorme', r, tempo);
  px(ctx, x + 1, y + 12, 14, 16, C.azul);
  px(ctx, x + 1, y + 12, 14, 1, C.azulEsc);
  px(ctx, x + 1, y + 18, 14, 2, C.listraClara);
}

/** O diretor (o vigia): robô de bronze, quepe de oficial, terno e gravata. Sentado atrás da mesa. */
export function desenharDiretor(ctx: Ctx, x: number, y: number, r: Resultado, tempo: number) {
  // terno
  px(ctx, x + 3, y + 10, 10, 6, C.navy);
  px(ctx, x + 7, y + 10, 2, 3, C.camisa);
  px(ctx, x + 7, y + 11, 2, 4, C.gravata);
  px(ctx, x + 4, y + 11, 1, 1, C.ouro);
  px(ctx, x + 11, y + 11, 1, 1, C.ouro);
  // cabeça
  px(ctx, x + 3, y + 3, 10, 7, C.bronzeEsc);
  px(ctx, x + 4, y + 4, 8, 5, C.bronze);
  px(ctx, x + 5, y + 5, 6, 3, C.navy);
  rostoDeRobo(ctx, x, y, r, tempo);
  // monóculo
  px(ctx, x + 9, y + 4, 3, 1, C.ouro);
  px(ctx, x + 12, y + 5, 1, 3, C.ouro);
  // quepe de oficial
  px(ctx, x + 2, y + 0, 12, 3, C.navy);
  px(ctx, x + 3, y + 3, 10, 1, C.navyEsc);
  px(ctx, x + 2, y + 2, 12, 1, C.ouro);
  px(ctx, x + 7, y + 0, 2, 2, C.ouro);
}

// ---------------------------------------------------------------- efeitos

export function fumaca(ctx: Ctx, x: number, y: number, tempo: number) {
  for (let i = 0; i < 3; i++) {
    const f = ((tempo / 1400) + i / 3) % 1;
    ctx.fillStyle = `rgba(150,160,170,${0.65 * (1 - f)})`;
    ctx.beginPath();
    ctx.arc(x + 8 + Math.sin(f * 6 + i) * 2, y - 1 - f * 12, 1.2 + f * 2.2, 0, Math.PI * 2);
    ctx.fill();
  }
  if (Math.floor(tempo / 130) % 7 === 0) px(ctx, x + 13, y + 6, 1, 1, '#f0d070');
}

export function zzz(ctx: Ctx, x: number, y: number, tempo: number) {
  ctx.fillStyle = '#8db8de';
  ctx.font = 'bold 6px monospace';
  for (let i = 0; i < 3; i++) {
    const f = ((tempo / 2000) + i / 3) % 1;
    ctx.globalAlpha = f < 0.15 ? f / 0.15 : 1 - f;
    ctx.fillText(i === 2 ? 'Z' : 'z', x + 10 + i * 3, y - f * 10);
  }
  ctx.globalAlpha = 1;
}

/** Balão com um sinal (`?`, `!`, `…`) acima de alguém. */
export function balao(ctx: Ctx, x: number, y: number, sinal: string, cor: string) {
  px(ctx, x + 8, y - 11, 9, 9, C.navy);
  px(ctx, x + 9, y - 10, 7, 7, '#ffffff');
  px(ctx, x + 9, y - 3, 2, 2, C.navy);
  ctx.fillStyle = cor;
  ctx.font = 'bold 7px monospace';
  ctx.textAlign = 'center';
  ctx.fillText(sinal, x + 12.5, y - 4.5);
  ctx.textAlign = 'start';
}

/** A placa com o nome e a luz do estado, nas grades da cela. */
export function placaDaCela(ctx: Ctx, x: number, y: number, nome: string, cor: string | null, tempo: number) {
  const w = 62;
  const h = 8;
  px(ctx, x, y, w, h, '#3a2a1a');
  px(ctx, x, y, w, 1, C.ouro);
  px(ctx, x, y + h - 1, w, 1, '#2a1d12');
  if (cor) {
    const pisca = cor === corDoEstado.erro && Math.floor(tempo / 400) % 2 === 0;
    px(ctx, x + 2, y + 2, 4, 4, pisca ? '#5a2020' : cor);
  }
  ctx.fillStyle = '#f3e2b8';
  ctx.font = 'bold 4.5px monospace';
  let texto = nome.toUpperCase();
  while (ctx.measureText(texto).width > w - 10 && texto.length > 3) texto = `${texto.slice(0, -2)}…`;
  ctx.fillText(texto, x + 8, y + 5.8);
}

/** Retrato para a janela de diálogo (quadro de 16 × 16, com 3 de folga em cima): o diretor inteiro; do preso, o busto. */
export function desenharRetrato(ctx: Ctx, retrato: Exclude<Retrato, { tipo: 'nenhum' }>, tempo: number) {
  if (retrato.tipo === 'diretor') { desenharDiretor(ctx, 0, 0, retrato.resultado, tempo); return; }
  desenharPreso(ctx, 0, 4, retrato.rosto, retrato.resultado, 0, tempo);
}
