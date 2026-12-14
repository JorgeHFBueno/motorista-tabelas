import { useCallback, useEffect, useMemo, useRef, useState, type CSSProperties, type KeyboardEvent } from 'react';
import { useNavigate } from 'react-router-dom';
import { contarPorResultado, dataHoraBr, ordenarAutomacoes, resultadoDe, type Resultado } from '../../../automacoes/automacoes';
import { vigiaSemSinal } from '../../../automacoes/adaptar';
import { useAgora, useCentral } from '../../../automacoes/dados';
import { rostoDe, type Rosto } from '../../../automacoes/rostosLed';
import { CaixaDialogo, useDialogo } from '../Dialogo';
import { TECLAS_ACAO, TECLAS_DIR, TECLAS_SAIR, andar, novoAtor, posicao, quadro, type Ator } from '../motor';
import {
  apelido, conversaDaCelaVazia, conversaDoDiretor, conversaDoObjeto, conversaDoPreso, corDoEstado, dormindo, type Conversa,
} from './falas';
import { ALTURA, PASSO, TILE, alvoNaFrente, chaoDaCela, livre, montarMapa, type Alvo, type Cela, type Dir } from './mapa';
import {
  balao, desenharDiretor, desenharGuarda, desenharPreso, desenharPresoDormindo, desenharRetrato, desenharTile, fumaca, placaDaCela, rostoLed, zzz,
} from './sprites';
import './retro.css';

/**
 * A Prisão do HUB do DEV (/dev, desde 2026-12-11; antes, a rota /automacoes/retro): a Central dos robôs como uma piada em
 * pixel art, no estilo dos RPGs de 16 bits vistos de cima. Os robôs são os presos, o vigia é o diretor, e quem joga é o
 * guarda da ronda. Falando com um preso pelas grades, ele conta o card dele; o diretor conta a ronda. Os dados são os
 * mesmos do Normal (o que o vigia enviou, ao vivo); só entra quem também vê a área automacoes. Setas ou WASD andam;
 * Espaço, Enter ou Z falam; Esc ou X fecham; Esc sem diálogo (ou o portão) volta ao HUB.
 */
const VISTA_L = 20;
const ESCALA = 3;
const PASSO_GUARDA_MS = 170;
const PASSO_PRESO_MS = 420;

type Preso = { cela: Cela; resultado: Resultado; rosto: Rosto; dorme: boolean; ator: Ator; espera: number; chamado: readonly [number, number] | null };

export default function PrisaoRetro({ onSair }: { onSair: () => void }) {
  const navigate = useNavigate();
  const agora = useAgora();
  const { automacoes, ultimaVolta, carregando } = useCentral();
  // Se o Samuel cadastrar o próprio vigia (id "vigia"), ele é o diretor, não um preso.
  const vigia = automacoes.find((a) => a.id === 'vigia') ?? null;
  const presos = useMemo(() => ordenarAutomacoes(automacoes.filter((a) => a.id !== 'vigia' && a.ativo !== false)), [automacoes]);
  const semSinal = !carregando && vigiaSemSinal(ultimaVolta, agora);
  // O mapa só muda quando muda quem está em cada cela (ou quem dorme): uma volta nova não tira o guarda do lugar.
  const chaveDoMapa = presos.map((a) => `${a.id}:${dormindo(a)}`).join('|');
  // eslint-disable-next-line react-hooks/exhaustive-deps
  const mapa = useMemo(() => montarMapa(presos, dormindo), [chaveDoMapa]);
  const contagem = contarPorResultado(presos);
  const [focado, setFocado] = useState(false);

  const quadroRef = useRef<HTMLDivElement>(null);
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const teclas = useRef<Dir[]>([]);
  /** Toques guardados (até 3): cada toque vira um passo, mesmo quando a tecla sobe antes do próximo quadro. */
  const toques = useRef<Dir[]>([]);
  const guarda = useRef<Ator>(novoAtor(mapa.inicio[0], mapa.inicio[1], 'esquerda', PASSO_GUARDA_MS));
  const presosRef = useRef<Preso[]>([]);

  const soltarPresos = () => { for (const p of presosRef.current) p.chamado = null; };
  const d = useDialogo<Conversa>((c, i) => {
    const o = c.opcoes[i];
    if (o?.ficha) { navigate(`/automacoes/${o.ficha}`); return; }
    if (o?.sair) { onSair(); return; }
    d.fechar();
    soltarPresos();
  });
  const conversa = d.conversa;
  const { aberto } = d;

  useEffect(() => {
    presosRef.current = mapa.celas.filter((c) => c.robo).map((c) => {
      const robo = c.robo!;
      return {
        cela: c, resultado: resultadoDe(robo), rosto: rostoDe(robo), dorme: dormindo(robo), chamado: null,
        ator: novoAtor(c.inicio[0], c.inicio[1], 'baixo', PASSO_PRESO_MS), espera: 600 + Math.random() * 2400,
      };
    });
    guarda.current = novoAtor(mapa.inicio[0], mapa.inicio[1], 'esquerda', PASSO_GUARDA_MS);
  }, [mapa]);

  // Cada volta nova atualiza o estado dos presos sem tirá-los do lugar.
  useEffect(() => {
    for (const p of presosRef.current) {
      const robo = presos.find((a) => a.id === p.cela.robo?.id);
      if (robo) { p.resultado = resultadoDe(robo); p.rosto = rostoDe(robo); }
    }
  }, [presos, mapa]);

  useEffect(() => { quadroRef.current?.focus(); }, []);

  const fechar = useCallback(() => { d.fechar(); soltarPresos(); }, [d]);

  const interagir = useCallback((alvo: Alvo) => {
    if (!alvo) return;
    if (alvo.tipo === 'cela') {
      const robo = presos.find((a) => a.id === alvo.cela.robo?.id) ?? alvo.cela.robo;
      if (!robo) { d.abrir(conversaDaCelaVazia()); return; }
      // O preso acordado vem até a grade, no ponto mais perto do guarda.
      const p = presosRef.current.find((q) => q.cela === alvo.cela);
      if (p && !p.dorme && p.resultado !== 'sem_dados') {
        const g = guarda.current;
        p.chamado = [Math.min(alvo.cela.x0 + 3, Math.max(alvo.cela.x0, g.x)), alvo.cela.topo ? 3 : 9];
      }
      d.abrir(conversaDoPreso(robo, agora));
      return;
    }
    if (alvo.tipo === 'diretor') { d.abrir(conversaDoDiretor(presos, ultimaVolta, semSinal, vigia)); return; }
    d.abrir(conversaDoObjeto(alvo.tipo));
  }, [d, agora, presos, semSinal, ultimaVolta, vigia]);

  /** Espaço / Enter / Z. */
  const acao = useCallback(() => {
    if (d.avancar()) return;
    const g = guarda.current;
    if (g.t < 1) return;
    interagir(alvoNaFrente(mapa, g.x, g.y, g.dir));
  }, [d, interagir, mapa]);

  const onKeyDown = (e: KeyboardEvent) => {
    const dir = TECLAS_DIR[e.key];
    if (dir) {
      e.preventDefault();
      if (!e.repeat && !d.mover(dir)) { if (!teclas.current.includes(dir)) teclas.current.push(dir); if (toques.current.length < 3) toques.current.push(dir); }
      return;
    }
    if (TECLAS_ACAO.has(e.key)) { e.preventDefault(); if (!e.repeat) acao(); return; }
    if (TECLAS_SAIR.has(e.key)) {
      // Esc fica aqui: sem diálogo, volta ao HUB (e não sai do DEV)
      e.preventDefault(); e.stopPropagation();
      if (d.aberto()) fechar(); else if (e.key === 'Escape') onSair();
    }
  };
  const onKeyUp = (e: KeyboardEvent) => { const dir = TECLAS_DIR[e.key]; if (dir) teclas.current = teclas.current.filter((t) => t !== dir); };

  // Laço do jogo.
  useEffect(() => {
    const canvas = canvasRef.current;
    const ctx = canvas?.getContext('2d');
    if (!canvas || !ctx) return undefined;
    let raf = 0;
    let anterior = performance.now();
    const estados = presos.map(resultadoDe);

    const atualizar = (dt: number) => {
      const g = guarda.current;
      andar(g, dt, aberto() ? undefined : (toques.current.shift() ?? teclas.current[teclas.current.length - 1]), (x, y) => livre(mapa, x, y));
      for (const p of presosRef.current) {
        const a = p.ator;
        if (a.t < 1) { a.t = Math.min(1, a.t + dt / a.dur); continue; }
        if (p.dorme || p.resultado === 'sem_dados') continue;
        if (p.resultado === 'erro' && !p.chamado) continue; // o encrenqueiro só sai do canto quando chamado
        let passo: Dir | null = null;
        if (p.chamado) {
          const [cx, cy] = p.chamado;
          if (a.x !== cx) passo = a.x < cx ? 'direita' : 'esquerda';
          else if (a.y !== cy) passo = a.y < cy ? 'baixo' : 'cima';
        } else {
          p.espera -= dt;
          if (p.espera > 0) continue;
          p.espera = (p.resultado === 'aguardando' ? 700 : 1400) + Math.random() * 2600;
          passo = (['cima', 'baixo', 'esquerda', 'direita'] as const)[Math.floor(Math.random() * 4)];
        }
        if (!passo) continue;
        const [dx, dy] = PASSO[passo];
        if (chaoDaCela(p.cela, a.x + dx, a.y + dy, mapa)) {
          a.deX = a.x; a.deY = a.y; a.x += dx; a.y += dy; a.t = 0; a.passos++; a.dir = passo;
        } else if (p.chamado) {
          p.chamado = null;
        }
      }
    };

    const desenhar = (tempo: number) => {
      const vistaW = VISTA_L * TILE;
      const mundoW = mapa.largura * TILE;
      const g = guarda.current;
      const [gx, gy] = posicao(g);
      const camX = mundoW <= vistaW ? Math.round((mundoW - vistaW) / 2) : Math.round(Math.min(Math.max(gx + 8 - vistaW / 2, 0), mundoW - vistaW));
      ctx.setTransform(1, 0, 0, 1, 0, 0);
      ctx.imageSmoothingEnabled = false;
      ctx.fillStyle = '#0b0f14';
      ctx.fillRect(0, 0, canvas.width, canvas.height);
      ctx.setTransform(ESCALA, 0, 0, ESCALA, -camX * ESCALA, 0);
      ctx.imageSmoothingEnabled = false;

      const x0 = Math.max(0, Math.floor(camX / TILE));
      const x1 = Math.min(mapa.largura - 1, Math.ceil((camX + vistaW) / TILE));
      for (let ty = 0; ty < ALTURA; ty++) for (let tx = x0; tx <= x1; tx++) desenharTile(ctx, mapa, tx, ty, estados, tempo);

      // Personagens, de cima para baixo.
      const vigiaR: Resultado = semSinal ? 'erro' : vigia ? resultadoDe(vigia) : ultimaVolta ? 'ok' : 'sem_dados';
      const desenhos: { y: number; fazer: () => void }[] = [
        { y: mapa.diretor[1] * TILE, fazer: () => desenharDiretor(ctx, mapa.diretor[0] * TILE, mapa.diretor[1] * TILE, vigiaR, tempo) },
        { y: gy, fazer: () => desenharGuarda(ctx, Math.round(gx), Math.round(gy), g.dir, quadro(g)) },
      ];
      for (const p of presosRef.current) {
        const [px, py] = posicao(p.ator);
        desenhos.push({
          y: py,
          fazer: () => (p.dorme ? desenharPresoDormindo(ctx, Math.round(px), Math.round(py), p.resultado, tempo) : desenharPreso(ctx, Math.round(px), Math.round(py), p.rosto, p.resultado, quadro(p.ator), tempo)),
        });
      }
      desenhos.sort((a, b) => a.y - b.y).forEach((d) => d.fazer());

      // Celas sem leitura: no escuro, só a tela acesa.
      for (const p of presosRef.current) {
        if (p.resultado !== 'sem_dados') continue;
        const c = p.cela;
        ctx.fillStyle = 'rgba(4,7,11,0.84)';
        ctx.fillRect(c.x0 * TILE, (c.topo ? 1 : 9) * TILE, 4 * TILE, 3 * TILE);
        const [px, py] = posicao(p.ator);
        rostoLed(ctx, Math.round(px), Math.round(py) + (p.dorme ? 4 : 0), p.rosto, p.resultado, tempo);
      }
      // Celas vazias: luz apagada.
      for (const c of mapa.celas) {
        if (c.robo) continue;
        ctx.fillStyle = 'rgba(4,7,11,0.55)';
        ctx.fillRect(c.x0 * TILE, (c.topo ? 1 : 9) * TILE, 4 * TILE, 3 * TILE);
      }

      // Efeitos dos presos.
      for (const p of presosRef.current) {
        const [px, py] = posicao(p.ator);
        const x = Math.round(px);
        const y = Math.round(py);
        // Acima da antena, sem passar do alto do mapa.
        const alto = Math.max(y - 7, 12);
        if (p.dorme) zzz(ctx, x, y, tempo);
        else if (p.rosto === 'erro') fumaca(ctx, x, y - 6, tempo);
        else if (p.rosto === 'aguardando' && Math.floor(tempo / 1600) % 3 !== 2) balao(ctx, x, alto, '?', '#c97f10');
        else if (p.rosto === 'ok' && Math.floor(tempo / 1000 + p.cela.x0) % 5 === 0) balao(ctx, x, alto, '♪', '#1f7a52');
      }

      // Placas das celas.
      for (const c of mapa.celas) {
        const r = c.robo ? resultadoDe(c.robo) : null;
        placaDaCela(ctx, c.x0 * TILE + 1, c.grades * TILE + (c.topo ? 1 : 7), c.robo ? apelido(c.robo) : 'VAGA', r ? corDoEstado[r] : null, tempo);
      }

      // O diretor repara quando o guarda entra na sala.
      if (g.x <= 7 && !aberto()) balao(ctx, mapa.diretor[0] * TILE, mapa.diretor[1] * TILE, '!', '#c13b3b');
      // Algo para interagir na frente do guarda.
      if (g.t >= 1 && !aberto() && alvoNaFrente(mapa, g.x, g.y, g.dir)) {
        const sobe = Math.floor(tempo / 300) % 2;
        balao(ctx, Math.round(gx), Math.round(gy) - sobe, '…', '#12293b');
      }

      // Vinheta.
      ctx.setTransform(1, 0, 0, 1, 0, 0);
      const grad = ctx.createRadialGradient(canvas.width / 2, canvas.height / 2, canvas.height * 0.35, canvas.width / 2, canvas.height / 2, canvas.width * 0.62);
      grad.addColorStop(0, 'rgba(0,0,0,0)');
      grad.addColorStop(1, 'rgba(0,0,0,0.38)');
      ctx.fillStyle = grad;
      ctx.fillRect(0, 0, canvas.width, canvas.height);
    };

    const tick = (agoraMs: number) => {
      const dt = Math.min(50, agoraMs - anterior);
      anterior = agoraMs;
      atualizar(dt);
      desenhar(agoraMs);
      raf = requestAnimationFrame(tick);
    };
    raf = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(raf);
  }, [mapa, presos, semSinal, ultimaVolta, vigia, aberto]);

  return (
    <div className="dt-cena">
      <div
        ref={quadroRef}
        className="retro-quadro"
        style={{ '--dt-aspecto': VISTA_L / ALTURA } as CSSProperties}
        tabIndex={0}
        role="application"
        aria-label="Prisão: setas ou WASD andam, Espaço fala, Esc volta ao HUB"
        onKeyDown={onKeyDown}
        onKeyUp={onKeyUp}
        onFocus={() => setFocado(true)}
        onBlur={() => { setFocado(false); teclas.current = []; toques.current = []; }}
      >
        <canvas ref={canvasRef} className="retro-canvas" width={VISTA_L * TILE * ESCALA} height={ALTURA * TILE * ESCALA} />

        <div className="retro-hud">
          <div>RONDA {ultimaVolta ? dataHoraBr(ultimaVolta) : '—'}{semSinal ? ' · SEM SINAL' : ''}</div>
          <div className="retro-hud-linha">
            {(['erro', 'aguardando', 'ok', 'sem_dados'] as const).map((r) => (
              <span key={r}><i style={{ background: corDoEstado[r] }} />{contagem[r]}</span>
            ))}
          </div>
        </div>

        {carregando && <div className="retro-pausa retro-contando">CONTANDO OS DETENTOS…</div>}
        {!carregando && !focado && !conversa && (
          <button type="button" className="retro-pausa" onClick={() => quadroRef.current?.focus()}>
            ▶ CLIQUE PARA COMEÇAR A RONDA
          </button>
        )}

        <CaixaDialogo d={d} retrato={conversa && conversa.retrato.tipo !== 'nenhum' ? <Retrato conversa={conversa} /> : undefined} />
      </div>
      <p className="dt-cena-ajuda">←↑↓→ ou WASD: andar · Espaço, Enter ou Z: falar · Esc: fechar a fala ou voltar ao HUB</p>
    </div>
  );
}

function Retrato({ conversa }: { conversa: Conversa }) {
  const ref = useRef<HTMLCanvasElement>(null);
  useEffect(() => {
    const ctx = ref.current?.getContext('2d');
    const r = conversa.retrato;
    if (!ctx || r.tipo === 'nenhum') return undefined;
    let raf = 0;
    const desenhar = (tempo: number) => {
      ctx.setTransform(1, 0, 0, 1, 0, 0);
      ctx.clearRect(0, 0, 80, 80);
      ctx.setTransform(4, 0, 0, 4, 8, 12);
      ctx.imageSmoothingEnabled = false;
      desenharRetrato(ctx, r, tempo);
      raf = requestAnimationFrame(desenhar);
    };
    raf = requestAnimationFrame(desenhar);
    return () => cancelAnimationFrame(raf);
  }, [conversa]);
  return <canvas ref={ref} className="retro-retrato" width={80} height={80} />;
}
