import { useCallback, useEffect, useMemo, useRef, useState, type KeyboardEvent, type PointerEvent } from 'react';
import { useNavigate } from 'react-router-dom';
import { Box, Container, Typography } from '@mui/material';
import ScienceRounded from '@mui/icons-material/ScienceRounded';
import { contarPorResultado, dataHoraBr, ordenarAutomacoes, resultadoDe, type Resultado } from '../automacoes';
import { vigiaSemSinal } from '../adaptar';
import { useAgora, useCentral } from '../dados';
import SeletorVisual from '../SeletorVisual';
import {
  apelido, conversaDaCelaVazia, conversaDoDiretor, conversaDoObjeto, conversaDoPreso, corDoEstado, dormindo, type Conversa,
} from './falas';
import { ALTURA, PASSO, TILE, alvoNaFrente, chaoDaCela, livre, montarMapa, type Alvo, type Cela, type Dir } from './mapa';
import {
  balao, desenharDiretor, desenharGuarda, desenharPreso, desenharPresoDormindo, desenharRetrato, desenharTile, fumaca, placaDaCela, zzz,
} from './sprites';
import '../automacoes.css';
import './retro.css';

/**
 * /automacoes/retro (2026-12-11, a credencial Retr0 e a área automacoes): a Central dos robôs como uma piada em pixel art, no estilo dos
 * RPGs de 16 bits vistos de cima. Uma prisão: os robôs são os presos, o vigia é o diretor, e quem joga é o guarda da ronda.
 * Falando com um preso pelas grades, ele conta o card dele; o diretor conta a ronda. Os dados são os mesmos do Normal
 * (o que o vigia enviou, ao vivo). Setas ou WASD andam; Espaço, Enter ou Z falam; Esc ou X fecham.
 */
const VISTA_L = 20;
const ESCALA = 3;
const PASSO_GUARDA_MS = 170;
const PASSO_PRESO_MS = 420;
const LETRAS_POR_SEG = 45;

type Ator = { x: number; y: number; deX: number; deY: number; t: number; dur: number; dir: Dir; passos: number };
type Preso = { cela: Cela; resultado: Resultado; dorme: boolean; ator: Ator; espera: number; chamado: readonly [number, number] | null };

const novoAtor = (x: number, y: number, dir: Dir, dur: number): Ator => ({ x, y, deX: x, deY: y, t: 1, dur, dir, passos: 0 });
const posicao = (a: Ator) => [(a.deX + (a.x - a.deX) * a.t) * TILE, (a.deY + (a.y - a.deY) * a.t) * TILE] as const;
const quadro = (a: Ator) => (a.t < 1 ? (a.t < 0.5 ? (a.passos % 2 ? 1 : 3) : 0) : 0);
const TECLAS_DIR: Record<string, Dir> = {
  ArrowUp: 'cima', ArrowDown: 'baixo', ArrowLeft: 'esquerda', ArrowRight: 'direita', w: 'cima', s: 'baixo', a: 'esquerda', d: 'direita',
  W: 'cima', S: 'baixo', A: 'esquerda', D: 'direita',
};
const TECLAS_ACAO = new Set(['Enter', ' ', 'z', 'Z']);
const TECLAS_SAIR = new Set(['Escape', 'x', 'X']);

export default function AutomacoesRetroPage() {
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

  // Diálogo (React) e um espelho em ref para o laço do jogo e o teclado.
  const [conversa, setConversa] = useState<Conversa | null>(null);
  const [pagina, setPagina] = useState(0);
  const [letras, setLetras] = useState(0);
  const [opcao, setOpcao] = useState(0);
  const [focado, setFocado] = useState(false);
  const dialogo = useRef({ conversa, pagina, letras, opcao });
  dialogo.current = { conversa, pagina, letras, opcao };

  const quadroRef = useRef<HTMLDivElement>(null);
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const teclas = useRef<Dir[]>([]);
  /** Toques guardados (até 3): cada toque vira um passo, mesmo quando a tecla sobe antes do próximo quadro. */
  const toques = useRef<Dir[]>([]);
  const guarda = useRef<Ator>(novoAtor(mapa.inicio[0], mapa.inicio[1], 'esquerda', PASSO_GUARDA_MS));
  const presosRef = useRef<Preso[]>([]);

  useEffect(() => {
    presosRef.current = mapa.celas.filter((c) => c.robo).map((c) => {
      const robo = c.robo!;
      return {
        cela: c, resultado: resultadoDe(robo), dorme: dormindo(robo), chamado: null,
        ator: novoAtor(c.inicio[0], c.inicio[1], 'baixo', PASSO_PRESO_MS), espera: 600 + Math.random() * 2400,
      };
    });
    guarda.current = novoAtor(mapa.inicio[0], mapa.inicio[1], 'esquerda', PASSO_GUARDA_MS);
  }, [mapa]);

  // Cada volta nova atualiza o estado dos presos sem tirá-los do lugar.
  useEffect(() => {
    for (const p of presosRef.current) {
      const robo = presos.find((a) => a.id === p.cela.robo?.id);
      if (robo) p.resultado = resultadoDe(robo);
    }
  }, [presos, mapa]);

  useEffect(() => { quadroRef.current?.focus(); }, []);

  // Máquina de escrever.
  const textoAtual = conversa?.paginas[pagina] ?? '';
  useEffect(() => {
    if (!conversa || letras >= textoAtual.length) return undefined;
    const id = window.setTimeout(() => setLetras((n) => Math.min(textoAtual.length, n + 1)), 1000 / LETRAS_POR_SEG);
    return () => window.clearTimeout(id);
  }, [conversa, letras, textoAtual]);

  const abrir = useCallback((c: Conversa) => { setConversa(c); setPagina(0); setLetras(0); setOpcao(0); }, []);
  const fechar = useCallback(() => {
    setConversa(null);
    for (const p of presosRef.current) p.chamado = null;
  }, []);

  const escolher = useCallback((i: number) => {
    const c = dialogo.current.conversa;
    const o = c?.opcoes[i];
    if (o?.ficha) { navigate(`/automacoes/${o.ficha}`); return; }
    fechar();
  }, [fechar, navigate]);

  const interagir = useCallback((alvo: Alvo) => {
    if (!alvo) return;
    if (alvo.tipo === 'cela') {
      const robo = presos.find((a) => a.id === alvo.cela.robo?.id) ?? alvo.cela.robo;
      if (!robo) { abrir(conversaDaCelaVazia()); return; }
      // O preso acordado vem até a grade, no ponto mais perto do guarda.
      const p = presosRef.current.find((q) => q.cela === alvo.cela);
      if (p && !p.dorme && p.resultado !== 'sem_dados') {
        const g = guarda.current;
        p.chamado = [Math.min(alvo.cela.x0 + 3, Math.max(alvo.cela.x0, g.x)), alvo.cela.topo ? 3 : 9];
      }
      abrir(conversaDoPreso(robo, agora));
      return;
    }
    if (alvo.tipo === 'diretor') { abrir(conversaDoDiretor(presos, ultimaVolta, semSinal, vigia)); return; }
    abrir(conversaDoObjeto(alvo.tipo));
  }, [abrir, agora, presos, semSinal, ultimaVolta, vigia]);

  /** Espaço / Enter / Z / botão A. */
  const acao = useCallback(() => {
    const d = dialogo.current;
    if (d.conversa) {
      const texto = d.conversa.paginas[d.pagina];
      if (d.letras < texto.length) { setLetras(texto.length); return; }
      if (d.pagina < d.conversa.paginas.length - 1) { setPagina(d.pagina + 1); setLetras(0); return; }
      if (d.conversa.opcoes.length) { escolher(d.opcao); return; }
      fechar();
      return;
    }
    const g = guarda.current;
    if (g.t < 1) return;
    interagir(alvoNaFrente(mapa, g.x, g.y, g.dir));
  }, [escolher, fechar, interagir, mapa]);

  const apertar = useCallback((dir: Dir) => {
    const d = dialogo.current;
    if (d.conversa) {
      const n = d.conversa.opcoes.length;
      const ultima = d.pagina === d.conversa.paginas.length - 1 && d.letras >= d.conversa.paginas[d.pagina].length;
      if (n && ultima && (dir === 'cima' || dir === 'baixo')) setOpcao((o) => (o + (dir === 'baixo' ? 1 : n - 1)) % n);
      return;
    }
    if (!teclas.current.includes(dir)) teclas.current.push(dir);
    if (toques.current.length < 3) toques.current.push(dir);
  }, []);
  const soltar = useCallback((dir: Dir) => { teclas.current = teclas.current.filter((t) => t !== dir); }, []);

  const onKeyDown = (e: KeyboardEvent) => {
    const dir = TECLAS_DIR[e.key];
    if (dir) { e.preventDefault(); if (!e.repeat) apertar(dir); return; }
    if (TECLAS_ACAO.has(e.key)) { e.preventDefault(); if (!e.repeat) acao(); return; }
    if (TECLAS_SAIR.has(e.key) && dialogo.current.conversa) { e.preventDefault(); fechar(); }
  };
  const onKeyUp = (e: KeyboardEvent) => { const dir = TECLAS_DIR[e.key]; if (dir) soltar(dir); };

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
      if (g.t < 1) g.t = Math.min(1, g.t + dt / g.dur);
      if (g.t >= 1 && !dialogo.current.conversa) {
        const dir = toques.current.shift() ?? teclas.current[teclas.current.length - 1];
        if (dir) {
          g.dir = dir;
          const [dx, dy] = PASSO[dir];
          if (livre(mapa, g.x + dx, g.y + dy)) {
            g.deX = g.x; g.deY = g.y; g.x += dx; g.y += dy; g.t = 0; g.passos++;
          }
        }
      }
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
          fazer: () => (p.dorme ? desenharPresoDormindo(ctx, Math.round(px), Math.round(py)) : desenharPreso(ctx, Math.round(px), Math.round(py), p.resultado, quadro(p.ator), tempo)),
        });
      }
      desenhos.sort((a, b) => a.y - b.y).forEach((d) => d.fazer());

      // Celas sem leitura: no escuro, só os olhos.
      for (const p of presosRef.current) {
        if (p.resultado !== 'sem_dados') continue;
        const c = p.cela;
        ctx.fillStyle = 'rgba(4,7,11,0.84)';
        ctx.fillRect(c.x0 * TILE, (c.topo ? 1 : 9) * TILE, 4 * TILE, 3 * TILE);
        if (Math.floor(tempo / 2600 + c.x0) % 5 !== 0) {
          const [px, py] = posicao(p.ator);
          ctx.fillStyle = '#c9d3dc';
          ctx.fillRect(Math.round(px) + 6, Math.round(py) + 6, 1, 1);
          ctx.fillRect(Math.round(px) + 9, Math.round(py) + 6, 1, 1);
        }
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
        if (p.dorme) zzz(ctx, x, y, tempo);
        else if (p.resultado === 'erro') fumaca(ctx, x, y, tempo);
        else if (p.resultado === 'aguardando' && Math.floor(tempo / 1600) % 3 !== 2) balao(ctx, x, y, '?', '#c97f10');
        else if (p.resultado === 'ok' && Math.floor(tempo / 1000 + p.cela.x0) % 5 === 0) balao(ctx, x, y, '♪', '#1f7a52');
      }

      // Placas das celas.
      for (const c of mapa.celas) {
        const r = c.robo ? resultadoDe(c.robo) : null;
        placaDaCela(ctx, c.x0 * TILE + 1, c.grades * TILE + (c.topo ? 1 : 7), c.robo ? apelido(c.robo) : 'VAGA', r ? corDoEstado[r] : null, tempo);
      }

      // O diretor repara quando o guarda entra na sala.
      if (g.x <= 7 && !dialogo.current.conversa) balao(ctx, mapa.diretor[0] * TILE, mapa.diretor[1] * TILE, '!', '#c13b3b');
      // Algo para interagir na frente do guarda.
      if (g.t >= 1 && !dialogo.current.conversa && alvoNaFrente(mapa, g.x, g.y, g.dir)) {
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
  }, [mapa, presos, semSinal, ultimaVolta, vigia]);

  const ultimaPagina = conversa ? pagina === conversa.paginas.length - 1 : false;
  const paginaCompleta = letras >= textoAtual.length;

  return (
    <Box className="retro-pagina">
      <div className="aut-aviso retro-aviso" role="note">
        <ScienceRounded fontSize="small" />
        <strong>Central dos robôs · Retro</strong>
        <span>Uma piada com os mesmos dados do Normal, ao vivo. Só a credencial Retr0 entra.</span>
      </div>

      <Container maxWidth="lg" sx={{ py: 3 }}>
        <Typography component="h1" className="retro-titulo">PENITENCIÁRIA DOS ROBÔS</Typography>
        <Typography className="retro-subtitulo">Você é o guarda da ronda. Fale com os detentos pelas grades.</Typography>
        <SeletorVisual atual="retro" escuro />

        <div
          ref={quadroRef}
          className="retro-quadro"
          tabIndex={0}
          role="application"
          aria-label="Jogo da prisão: setas ou WASD andam, Espaço fala, Esc fecha"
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

          {conversa && (
            <div className="retro-dialogo" onClick={(e) => { e.stopPropagation(); if (!(ultimaPagina && paginaCompleta && conversa.opcoes.length)) acao(); }}>
              <div className="retro-nome">{conversa.falante}</div>
              <div className="retro-janela">
                {conversa.retrato.tipo !== 'nenhum' && <Retrato conversa={conversa} />}
                <div className="retro-texto">
                  {textoAtual.slice(0, letras)}
                  {paginaCompleta && !ultimaPagina && <span className="retro-seta">▼</span>}
                  {paginaCompleta && ultimaPagina && !conversa.opcoes.length && <span className="retro-seta">■</span>}
                </div>
                {paginaCompleta && ultimaPagina && conversa.opcoes.length > 0 && (
                  <div className="retro-opcoes">
                    {conversa.opcoes.map((o, i) => (
                      <button key={o.rotulo} type="button" className={i === opcao ? 'ativa' : ''}
                        onMouseEnter={() => setOpcao(i)} onClick={(e) => { e.stopPropagation(); escolher(i); }}>
                        {i === opcao ? '▶ ' : '  '}{o.rotulo}
                      </button>
                    ))}
                  </div>
                )}
              </div>
            </div>
          )}
        </div>

        <Controles apertar={apertar} soltar={soltar} acao={acao} sair={fechar} focar={() => quadroRef.current?.focus()} />
        <Typography className="retro-ajuda">
          ←↑↓→ ou WASD: andar · Espaço, Enter ou Z: falar e avançar · Esc ou X: fechar
        </Typography>
      </Container>
    </Box>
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
      desenharRetrato(ctx, r.tipo, r.resultado, r.tipo === 'preso' && r.dormindo, tempo);
      raf = requestAnimationFrame(desenhar);
    };
    raf = requestAnimationFrame(desenhar);
    return () => cancelAnimationFrame(raf);
  }, [conversa]);
  return <canvas ref={ref} className="retro-retrato" width={80} height={80} />;
}

/** Controles na tela (toque ou mouse): direcional, A (falar) e B (fechar). */
function Controles({ apertar, soltar, acao, sair, focar }: {
  apertar: (d: Dir) => void; soltar: (d: Dir) => void; acao: () => void; sair: () => void; focar: () => void;
}) {
  const botao = (d: Dir, rotulo: string) => ({
    className: `retro-dpad-${d}`,
    'aria-label': rotulo,
    onPointerDown: (e: PointerEvent) => { e.preventDefault(); focar(); apertar(d); },
    onPointerUp: () => soltar(d),
    onPointerLeave: () => soltar(d),
    onPointerCancel: () => soltar(d),
  });
  return (
    <div className="retro-controles">
      <div className="retro-dpad">
        <button type="button" {...botao('cima', 'Andar para cima')}>▲</button>
        <button type="button" {...botao('esquerda', 'Andar para a esquerda')}>◀</button>
        <button type="button" {...botao('direita', 'Andar para a direita')}>▶</button>
        <button type="button" {...botao('baixo', 'Andar para baixo')}>▼</button>
      </div>
      <div className="retro-ab">
        <button type="button" aria-label="Fechar" onPointerDown={(e) => { e.preventDefault(); focar(); sair(); }}>B</button>
        <button type="button" aria-label="Falar" onPointerDown={(e) => { e.preventDefault(); focar(); acao(); }}>A</button>
      </div>
    </div>
  );
}
