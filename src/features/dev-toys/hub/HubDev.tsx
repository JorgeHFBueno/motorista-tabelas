import { useCallback, useEffect, useMemo, useRef, useState, type CSSProperties, type KeyboardEvent } from 'react';
import { DEV_TOYS } from '../registry';
import { CaixaDialogo, useDialogo } from './Dialogo';
import { HUB_A, HUB_L, alvoNoHub, livreHub, montarHub, type AlvoHub, type PredioId } from './mapaHub';
import { TECLAS_ACAO, TECLAS_DIR, TECLAS_SAIR, TILE, andar, novoAtor, posicao, quadro, type Ator, type Dir } from './motor';
import { balao, desenharGuarda } from './prisao/sprites';
import { desenharTileHub, letreiro } from './spritesHub';
import './prisao/retro.css';

/**
 * O HUB do DEV (/dev, MKII, 2026-12-11): a praça com o Cassino, o MindSet, o Zoo e a Prisão, no mesmo pixel art da
 * Prisão. Anda com as setas ou WASD; Espaço, Enter ou Z na porta abre o prédio. Por ora, cada prédio é um menu com os
 * jogos dele, que abrem nas janelas de sempre; a Prisão entra no mapa dela. A placa da entrada abre o Sobre o DEV.
 */
const ESCALA = 3;
const PASSO_MS = 170;

type Opcao = { rotulo: string; fazer?: () => void };
type Conversa = { falante: string; paginas: string[]; opcoes: Opcao[] };

const nome = (id: string) => DEV_TOYS.find((t) => t.id === id)?.nome ?? id;

type Props = {
  onAbrir: (id: string) => void;
  onRegras: (aba: string) => void;
  onPrisao: () => void;
  podePrisao: boolean;
  /** De volta de um prédio: começa na frente da porta dele. */
  vindoDe: PredioId | null;
};

export default function HubDev({ onAbrir, onRegras, onPrisao, podePrisao, vindoDe }: Props) {
  const mapa = useMemo(montarHub, []);
  const inicio = (): Ator => {
    const p = vindoDe ? mapa.predios.find((q) => q.id === vindoDe) : null;
    return p ? novoAtor(p.porta[0], p.porta[1] + 1, 'baixo', PASSO_MS) : novoAtor(mapa.inicio[0], mapa.inicio[1], 'cima', PASSO_MS);
  };
  const eu = useRef<Ator>(inicio());
  const quadroRef = useRef<HTMLDivElement>(null);
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const teclas = useRef<Dir[]>([]);
  const toques = useRef<Dir[]>([]);
  const [focado, setFocado] = useState(false);

  const d = useDialogo<Conversa>((c, i) => { d.fechar(); c.opcoes[i]?.fazer?.(); });
  const { aberto } = d;

  useEffect(() => { quadroRef.current?.focus(); }, []);

  const jogo = (id: string): Opcao => ({ rotulo: nome(id), fazer: () => onAbrir(id) });
  const regras = (aba: string): Opcao => ({ rotulo: 'Regras', fazer: () => onRegras(aba) });
  const voltar: Opcao = { rotulo: 'Voltar' };

  const interagir = useCallback((alvo: AlvoHub) => {
    if (!alvo) return;
    if (alvo.tipo === 'placa') {
      d.abrir({
        falante: 'Placa',
        paginas: ['HUB DO DEV · MKII\nCassino, MindSet, Zoo e Prisão. Ande até a porta de um prédio e aperte Espaço.'],
        opcoes: [{ rotulo: 'Ler o Sobre o DEV', fazer: () => onAbrir('sobre') }, voltar],
      });
      return;
    }
    const id = alvo.predio.id;
    if (id === 'prisao') {
      if (podePrisao) { onPrisao(); return; }
      d.abrir({ falante: 'Guarda', paginas: ['Área restrita. Só entra quem vê a Central dos robôs.'], opcoes: [] });
      return;
    }
    if (id === 'cassino') {
      d.abrir({
        falante: 'Crupiê',
        paginas: ['Bem-vindo ao Cassino. As fichas são as da Carteira, as mesmas em todas as mesas.'],
        opcoes: [jogo('vinteum'), jogo('poker'), jogo('slot'), jogo('neo'), jogo('carteira'), jogo('placar'), regras('21'), voltar],
      });
      return;
    }
    if (id === 'mindset') {
      d.abrir({
        falante: 'Mestre',
        paginas: ['Silêncio: aqui se pensa. Escolha o tabuleiro.'],
        opcoes: [jogo('protocolo'), jogo('baralhos'), jogo('xadrez'), regras('protocolo'), voltar],
      });
      return;
    }
    d.abrir({
      falante: 'Tratador',
      paginas: ['Aqui ficam as Anomalias. Alimente-as com texto no terminal ou visite o Setor de Contenção.'],
      opcoes: [jogo('crawler'), jogo('viveiro'), voltar],
    });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [d.abrir, onAbrir, onRegras, onPrisao, podePrisao]);

  const acao = () => {
    if (d.avancar()) return;
    const a = eu.current;
    if (a.t < 1) return;
    interagir(alvoNoHub(mapa, a.x, a.y, a.dir));
  };

  const onKeyDown = (e: KeyboardEvent) => {
    const dir = TECLAS_DIR[e.key];
    if (dir) {
      e.preventDefault();
      if (!e.repeat && !d.mover(dir)) { if (!teclas.current.includes(dir)) teclas.current.push(dir); if (toques.current.length < 3) toques.current.push(dir); }
      return;
    }
    if (TECLAS_ACAO.has(e.key)) { e.preventDefault(); if (!e.repeat) acao(); return; }
    // Esc com o diálogo aberto só fecha o diálogo (sem ele, segue para o Desktop: fecha a janela da frente ou sai do DEV)
    if (TECLAS_SAIR.has(e.key) && aberto()) { e.preventDefault(); e.stopPropagation(); d.fechar(); }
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
      andar(a, dt, aberto() ? undefined : (toques.current.shift() ?? teclas.current[teclas.current.length - 1]), (x, y) => livreHub(mapa, x, y));

      ctx.setTransform(ESCALA, 0, 0, ESCALA, 0, 0);
      ctx.imageSmoothingEnabled = false;
      for (let ty = 0; ty < HUB_A; ty++) for (let tx = 0; tx < HUB_L; tx++) desenharTileHub(ctx, mapa, tx, ty, tempo);
      for (const p of mapa.predios) letreiro(ctx, p);
      const [x, y] = posicao(a, TILE);
      desenharGuarda(ctx, Math.round(x), Math.round(y), a.dir, quadro(a));
      if (a.t >= 1 && !aberto() && alvoNoHub(mapa, a.x, a.y, a.dir)) balao(ctx, Math.round(x), Math.round(y) - (Math.floor(tempo / 300) % 2), '…', '#12293b');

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
  }, [mapa, aberto]);

  return (
    <div className="dt-cena">
      <div
        ref={quadroRef}
        className="retro-quadro"
        style={{ '--dt-aspecto': HUB_L / HUB_A } as CSSProperties}
        tabIndex={0}
        role="application"
        aria-label="HUB do DEV: setas ou WASD andam, Espaço abre a porta da frente"
        onKeyDown={onKeyDown}
        onKeyUp={onKeyUp}
        onFocus={() => setFocado(true)}
        onBlur={() => { setFocado(false); teclas.current = []; toques.current = []; }}
      >
        <canvas ref={canvasRef} className="retro-canvas" width={HUB_L * TILE * ESCALA} height={HUB_A * TILE * ESCALA} />
        {!focado && !d.conversa && (
          <button type="button" className="retro-pausa" onClick={() => quadroRef.current?.focus()}>▶ CLIQUE PARA ANDAR</button>
        )}
        <CaixaDialogo d={d} />
      </div>
      <p className="dt-cena-ajuda">←↑↓→ ou WASD: andar · Espaço, Enter ou Z: abrir a porta e escolher · Esc: fechar</p>
    </div>
  );
}
