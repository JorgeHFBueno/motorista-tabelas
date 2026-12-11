// A pixel art do interior do Zoo, desenhada por código como a dos outros prédios. Coordenadas do mundo (1 tile = 16 px);
// o canvas aplica a escala. Concreto, faixas de alerta e o âmbar do DEV nas celas (as Anomalias são monocromáticas,
// como no CRT); sem roxo.
import type { Estagio, Plano } from '../../toys/crawler/genoma';
import { TILE } from '../motor';
import { ZOO_A, ZOO_L, tileZoo, type MapaZoo } from './mapaZoo';

type Ctx = CanvasRenderingContext2D;

/** Quem está na cela: o plano do corpo, o estágio e se está faminta; null = cela vazia. */
export type Ocupante = { nome: string; plano: Plano; estagio: Estagio; faminta: boolean } | null;

const px = (ctx: Ctx, x: number, y: number, w: number, h: number, cor: string) => {
  ctx.fillStyle = cor;
  ctx.fillRect(x, y, w, h);
};
const ruido = (x: number, y: number, s = 0) => (((x * 73856093) ^ (y * 19349663) ^ (s * 83492791)) >>> 0) % 1000;

const C = {
  concreto: '#7d8794', concretoEsc: '#6b7480', concretoPinta: '#8a929c',
  parede: '#3a4654', paredeClara: '#4a5664', paredeBase: '#1c2630',
  alerta: '#f0ae45', alertaEsc: '#1c2026',
  cela: '#0b0f14', ambar: '#ffb000', ambarApagado: '#7a5400', vidro: '#9cc7e8',
  madeira: '#6e4a26', verde: '#3fbf8a', vermelho: '#e5675f', cinza: '#8a96a3',
  pele: '#f1c27d', preto: '#0b0f14', macacao: '#3f8f4f', macacaoEsc: '#2f6e3c',
};

function piso(ctx: Ctx, x: number, y: number, tx: number, ty: number) {
  px(ctx, x, y, TILE, TILE, (tx + ty) % 2 ? C.concreto : C.concretoEsc);
  const r = ruido(tx, ty, 5);
  px(ctx, x + (r % 12) + 2, y + ((r >> 4) % 12) + 2, 2, 1, C.concretoPinta);
}

/** A faixa de alerta da porta ao meio: listras amarelas e pretas nas bordas. */
function faixa(ctx: Ctx, x: number, y: number, tx: number, ty: number) {
  piso(ctx, x, y, tx, ty);
  const borda = tx === 9 ? x : x + 13;
  for (let k = 0; k < TILE; k += 4) {
    px(ctx, borda, y + k, 3, 2, C.alerta);
    px(ctx, borda, y + k + 2, 3, 2, C.alertaEsc);
  }
}

function parede(ctx: Ctx, x: number, y: number, ty: number) {
  if (ty !== 0) { px(ctx, x, y, TILE, TILE, C.paredeBase); px(ctx, x, y, TILE, 1, C.parede); return; }
  px(ctx, x, y, TILE, TILE, C.parede);
  px(ctx, x, y + 7, TILE, 1, C.paredeClara);
  px(ctx, x, y + 14, TILE, 2, C.paredeBase);
}

function porta(ctx: Ctx, x: number, y: number) {
  px(ctx, x, y, TILE, TILE, C.concretoEsc);
  for (let k = 0; k < TILE; k += 4) { px(ctx, x + k, y + 6, 2, 10, C.alerta); px(ctx, x + k + 2, y + 6, 2, 10, C.alertaEsc); }
}

/** A Anomalia na cela, no formato do plano do corpo, maior a cada estágio; anda devagar de um lado para o outro. */
function anomalia(ctx: Ctx, cx: number, cy: number, o: NonNullable<Ocupante>, tempo: number, k: number) {
  const cor = o.faminta ? C.ambarApagado : C.ambar;
  if (o.estagio === 'ovo') {
    const treme = Math.floor(tempo / 250 + k) % 6 === 0 ? 1 : 0;
    px(ctx, cx - 3 + treme, cy - 4, 6, 8, cor);
    px(ctx, cx - 4 + treme, cy - 2, 8, 5, cor);
    px(ctx, cx - 1 + treme, cy - 2, 2, 1, C.cela);
    return;
  }
  const t = { larva: 0.7, jovem: 0.85, adulta: 1, ancia: 1.15 }[o.estagio];
  const anda = Math.round(Math.sin(tempo / 900 + k * 1.7) * 8);
  const x = cx + anda;
  const passo = Math.floor(tempo / 200 + k) % 2;
  const s = (v: number) => Math.round(v * t);
  if (o.plano === 'centopeia') {
    for (let i = 0; i < 5; i++) {
      px(ctx, x - s(10) + i * s(5), cy - 2, s(4), 3, cor);
      px(ctx, x - s(10) + i * s(5) + 1, cy + 1 + ((i + passo) % 2), 1, 2, cor);
      px(ctx, x - s(10) + i * s(5) + 1, cy - 4 - ((i + passo) % 2), 1, 2, cor);
    }
    px(ctx, x + s(15), cy - 2, 2, 2, cor);
  } else if (o.plano === 'aranha') {
    px(ctx, x - s(3), cy - s(3), s(6), s(6), cor);
    px(ctx, x + s(3), cy - 2, s(4), 4, cor);
    for (let i = 0; i < 4; i++) {
      const dy = -4 + i * 3;
      px(ctx, x - s(9), cy + dy + (passo && i % 2 ? 1 : 0), s(6), 1, cor);
      px(ctx, x + s(3), cy + dy + (!passo && i % 2 ? 1 : 0), s(6), 1, cor);
    }
  } else if (o.plano === 'polvo') {
    px(ctx, x - s(5), cy - s(7), s(10), s(7), cor);
    px(ctx, x - s(3), cy - s(5), 1, 1, C.cela);
    px(ctx, x + s(2), cy - s(5), 1, 1, C.cela);
    for (let i = 0; i < 4; i++) px(ctx, x - s(5) + i * s(3), cy + ((i + passo) % 2), 1, s(5), cor);
  } else {
    px(ctx, x - s(6), cy - s(3), s(12), s(6), cor);
    px(ctx, x - s(10), cy - s(5) - passo, s(3), s(3), cor);
    px(ctx, x + s(7), cy - s(5) - (1 - passo), s(3), s(3), cor);
    for (let i = 0; i < 3; i++) { px(ctx, x - s(8), cy + i * 2 - 1, 2, 1, cor); px(ctx, x + s(6), cy + i * 2 - 1, 2, 1, cor); }
  }
}

function cela(ctx: Ctx, x0: number, o: Ocupante, tempo: number, k: number) {
  const x = x0 * TILE;
  const w = 3 * TILE;
  // o fundo escuro, com o brilho âmbar de quem está dentro
  px(ctx, x, TILE, w, 2 * TILE, C.cela);
  if (o) {
    ctx.fillStyle = 'rgba(255,176,0,0.10)';
    ctx.fillRect(x + 4, TILE + 4, w - 8, 2 * TILE - 6);
    anomalia(ctx, x + w / 2, TILE + 20, o, tempo, k);
  }
  // as paredes entre as celas e o vidro com reflexo
  px(ctx, x, TILE, 2, 3 * TILE, C.parede);
  px(ctx, x + w - 2, TILE, 2, 3 * TILE, C.parede);
  px(ctx, x, 3 * TILE, w, TILE, C.paredeBase);
  ctx.fillStyle = 'rgba(156,199,232,0.22)';
  ctx.fillRect(x + 2, 3 * TILE, w - 4, 9);
  px(ctx, x + 5, 3 * TILE + 1, 1, 6, C.vidro);
  px(ctx, x + 8, 3 * TILE + 1, 1, 3, C.vidro);
  // a plaquinha com o nome e a luz: verde, vermelha (faminta, pisca) ou apagada (vazia)
  const luz = !o ? C.cinza : o.faminta ? (Math.floor(tempo / 400) % 2 ? C.vermelho : '#5a2020') : C.verde;
  px(ctx, x + 3, 3 * TILE + 10, w - 6, 5, '#12293b');
  px(ctx, x + 4, 3 * TILE + 11, 3, 3, luz);
  ctx.fillStyle = '#dde3e8';
  ctx.font = 'bold 4px monospace';
  ctx.fillText(o ? o.nome.replace('ANOMALIA ', 'A-') : 'VAZIA', x + 9, 3 * TILE + 14);
}

function terminal(ctx: Ctx, m: MapaZoo, tempo: number) {
  const x = m.terminal[0] * TILE;
  const y = m.terminal[1] * TILE;
  px(ctx, x, y + 6, 32, 10, C.madeira);
  px(ctx, x, y + 6, 32, 1, '#8a5e32');
  px(ctx, x + 6, y - 6, 20, 14, '#2b2f36');
  px(ctx, x + 8, y - 4, 16, 10, C.cela);
  // o texto rolando na tela, em âmbar
  const linha = Math.floor(tempo / 350) % 4;
  for (let i = 0; i < 4; i++) px(ctx, x + 9, y - 3 + i * 2, i === linha ? 10 : 6 + ((i * 3) % 5), 1, C.ambar);
  px(ctx, x + 12, y + 9, 8, 2, '#5b6472');
}

function tratador(ctx: Ctx, m: MapaZoo, tempo: number) {
  const x = m.tratador[0] * TILE;
  const y = m.tratador[1] * TILE;
  const r = Math.floor(tempo / 750) % 2;
  ctx.fillStyle = 'rgba(0,0,0,0.25)';
  ctx.beginPath();
  ctx.ellipse(x + 8, y + 15, 5, 1.6, 0, 0, Math.PI * 2);
  ctx.fill();
  px(ctx, x + 5, y + 12, 2, 3, C.macacaoEsc);
  px(ctx, x + 9, y + 12, 2, 3, C.macacaoEsc);
  px(ctx, x + 4, y + 7 - r, 8, 5 + r, C.macacao);
  px(ctx, x + 7, y + 8 - r, 2, 2, C.alerta);
  px(ctx, x + 5, y + 3 - r, 6, 4, C.pele);
  px(ctx, x + 6, y + 4 - r, 1, 1, C.preto);
  px(ctx, x + 9, y + 4 - r, 1, 1, C.preto);
  px(ctx, x + 4, y + 1 - r, 8, 2, C.macacaoEsc); // o boné
  px(ctx, x + 12, y + 9, 3, 4, C.cinza); // o balde de ração
}

function barril(ctx: Ctx, x: number, y: number, tx: number, ty: number) {
  piso(ctx, x, y, tx, ty);
  px(ctx, x + 3, y + 2, 10, 13, C.madeira);
  px(ctx, x + 3, y + 5, 10, 1, '#4a3220');
  px(ctx, x + 3, y + 11, 10, 1, '#4a3220');
  px(ctx, x + 4, y + 2, 8, 2, C.ambarApagado);
}

function banco(ctx: Ctx, x: number, y: number, tx: number, ty: number) {
  piso(ctx, x, y, tx, ty);
  px(ctx, x, y + 6, TILE, 4, C.madeira);
  px(ctx, x + 2, y + 10, 2, 5, '#4a3220');
  px(ctx, x + 12, y + 10, 2, 5, '#4a3220');
}

function vaso(ctx: Ctx, x: number, y: number, tx: number, ty: number) {
  piso(ctx, x, y, tx, ty);
  px(ctx, x + 5, y + 10, 6, 5, '#5b6472');
  px(ctx, x + 4, y + 3, 8, 6, '#2f6e3c');
  px(ctx, x + 6, y + 1, 4, 3, '#3f8f4f');
}

export function desenharZoo(ctx: Ctx, m: MapaZoo, ocupantes: Ocupante[], tempo: number) {
  for (let ty = 0; ty < ZOO_A; ty++) {
    for (let tx = 0; tx < ZOO_L; tx++) {
      const x = tx * TILE;
      const y = ty * TILE;
      const t = tileZoo(m, tx, ty);
      if (t === '#') parede(ctx, x, y, ty);
      else if (t === 'P') porta(ctx, x, y);
      else if (t === 'T') faixa(ctx, x, y, tx, ty);
      else if (t === 'b') barril(ctx, x, y, tx, ty);
      else if (t === 'n') banco(ctx, x, y, tx, ty);
      else if (t === 'o') vaso(ctx, x, y, tx, ty);
      else if (t !== 'c' && t !== 'v') piso(ctx, x, y, tx, ty);
    }
  }
  m.celas.forEach((x0, k) => cela(ctx, x0, ocupantes[k] ?? null, tempo, k));
  terminal(ctx, m, tempo);
  tratador(ctx, m, tempo);
}
