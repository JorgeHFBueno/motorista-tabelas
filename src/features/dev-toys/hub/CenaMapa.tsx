import { useEffect, useRef, useState, type CSSProperties, type KeyboardEvent } from 'react';
import { CaixaDialogo, useDialogo } from './Dialogo';
import { TECLAS_ACAO, TECLAS_DIR, TECLAS_SAIR, TILE, andar, novoAtor, posicao, quadro, type Ator, type Dir } from './motor';
import { balao, desenharGuarda } from './prisao/sprites';
import './prisao/retro.css';

/**
 * Um mapa do DEV em que o guarda anda (o HUB e os interiores dos prédios): canvas em pixel art, teclado e a janela de
 * diálogo. Quem usa diz o tamanho, onde dá para andar, o que está na frente do guarda e o que acontece ao falar com isso
 * (uma conversa, ou uma ação direta), e desenha o mapa. Setas ou WASD andam; Espaço, Enter ou Z falam e escolhem;
 * Esc fecha a fala e, sem fala, chama `onEsc` (se não houver, segue para o Desktop).
 */
export type OpcaoMapa = { rotulo: string; fazer?: () => void };
export type ConversaMapa = { falante: string; paginas: string[]; opcoes: OpcaoMapa[] };

const ESCALA = 3;
const PASSO_MS = 170;

type Props<A> = {
  largura: number;
  altura: number;
  inicio: readonly [number, number, Dir];
  livre: (x: number, y: number) => boolean;
  alvo: (x: number, y: number, dir: Dir) => A | null;
  /** Falar com o alvo: uma conversa, ou uma função (age na hora, sem fala). */
  falar: (alvo: A) => ConversaMapa | (() => void);
  /** O mapa, embaixo do guarda. */
  fundo: (ctx: CanvasRenderingContext2D, tempo: number) => void;
  /** O que fica por cima do guarda (letreiros). */
  frente?: (ctx: CanvasRenderingContext2D, tempo: number) => void;
  /** O guarda terminou um passo neste tile (portas de saída). */
  aoPisar?: (x: number, y: number) => void;
  onEsc?: () => void;
  rotulo: string;
  ajuda: string;
  convite: string;
};

export default function CenaMapa<A>({ largura, altura, inicio, livre, alvo, falar, fundo, frente, aoPisar, onEsc, rotulo, ajuda, convite }: Props<A>) {
  const eu = useRef<Ator>(novoAtor(inicio[0], inicio[1], inicio[2], PASSO_MS));
  const quadroRef = useRef<HTMLDivElement>(null);
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const teclas = useRef<Dir[]>([]);
  const toques = useRef<Dir[]>([]);
  const [focado, setFocado] = useState(false);
  // as funções de quem usa mudam a cada render; o laço lê sempre as de agora
  const atual = useRef({ livre, alvo, fundo, frente, aoPisar });
  atual.current = { livre, alvo, fundo, frente, aoPisar };

  const d = useDialogo<ConversaMapa>((c, i) => { d.fechar(); c.opcoes[i]?.fazer?.(); });
  const { aberto } = d;

  useEffect(() => { quadroRef.current?.focus(); }, []);

  const acao = () => {
    if (d.avancar()) return;
    const a = eu.current;
    if (a.t < 1) return;
    const coisa = alvo(a.x, a.y, a.dir);
    if (coisa === null) return;
    const r = falar(coisa);
    if (typeof r === 'function') r(); else d.abrir(r);
  };

  const onKeyDown = (e: KeyboardEvent) => {
    const dir = TECLAS_DIR[e.key];
    if (dir) {
      e.preventDefault();
      if (!e.repeat && !d.mover(dir)) { if (!teclas.current.includes(dir)) teclas.current.push(dir); if (toques.current.length < 3) toques.current.push(dir); }
      return;
    }
    if (TECLAS_ACAO.has(e.key)) { e.preventDefault(); if (!e.repeat) acao(); return; }
    if (!TECLAS_SAIR.has(e.key)) return;
    if (aberto()) { e.preventDefault(); e.stopPropagation(); d.fechar(); return; }
    if (e.key === 'Escape' && onEsc) { e.preventDefault(); e.stopPropagation(); onEsc(); }
  };
  const onKeyUp = (e: KeyboardEvent) => { const dir = TECLAS_DIR[e.key]; if (dir) teclas.current = teclas.current.filter((t) => t !== dir); };

  // Laço do jogo.
  useEffect(() => {
    const canvas = canvasRef.current;
    const ctx = canvas?.getContext('2d');
    if (!canvas || !ctx) return undefined;
    let raf = 0;
    let anterior = performance.now();
    const tick = (tempo: number) => {
      const dt = Math.min(50, tempo - anterior);
      anterior = tempo;
      const a = eu.current;
      const andando = a.t < 1;
      andar(a, dt, aberto() ? undefined : (toques.current.shift() ?? teclas.current[teclas.current.length - 1]), (x, y) => atual.current.livre(x, y));
      if (andando && a.t >= 1) atual.current.aoPisar?.(a.x, a.y);

      ctx.setTransform(ESCALA, 0, 0, ESCALA, 0, 0);
      ctx.imageSmoothingEnabled = false;
      atual.current.fundo(ctx, tempo);
      const [x, y] = posicao(a, TILE);
      desenharGuarda(ctx, Math.round(x), Math.round(y), a.dir, quadro(a));
      atual.current.frente?.(ctx, tempo);
      if (a.t >= 1 && !aberto() && atual.current.alvo(a.x, a.y, a.dir) !== null) {
        balao(ctx, Math.round(x), Math.round(y) - (Math.floor(tempo / 300) % 2), '…', '#12293b');
      }

      ctx.setTransform(1, 0, 0, 1, 0, 0);
      const grad = ctx.createRadialGradient(canvas.width / 2, canvas.height / 2, canvas.height * 0.4, canvas.width / 2, canvas.height / 2, canvas.width * 0.66);
      grad.addColorStop(0, 'rgba(0,0,0,0)');
      grad.addColorStop(1, 'rgba(0,0,0,0.3)');
      ctx.fillStyle = grad;
      ctx.fillRect(0, 0, canvas.width, canvas.height);
      raf = requestAnimationFrame(tick);
    };
    raf = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(raf);
  }, [aberto]);

  return (
    <div className="dt-cena">
      <div
        ref={quadroRef}
        className="retro-quadro"
        style={{ '--dt-aspecto': largura / altura } as CSSProperties}
        tabIndex={0}
        role="application"
        aria-label={rotulo}
        onKeyDown={onKeyDown}
        onKeyUp={onKeyUp}
        onFocus={() => setFocado(true)}
        onBlur={() => { setFocado(false); teclas.current = []; toques.current = []; }}
      >
        <canvas ref={canvasRef} className="retro-canvas" width={largura * TILE * ESCALA} height={altura * TILE * ESCALA} />
        {!focado && !d.conversa && (
          <button type="button" className="retro-pausa" onClick={() => quadroRef.current?.focus()}>▶ {convite}</button>
        )}
        <CaixaDialogo d={d} />
      </div>
      <p className="dt-cena-ajuda">{ajuda}</p>
    </div>
  );
}
