import { useCallback, useEffect, useRef, useState, type ReactNode } from 'react';
import { LETRAS_POR_SEG, type Dir } from './motor';

// Janela de diálogo dos mapas do DEV (o HUB e a Prisão), no estilo dos RPGs de 16 bits: o nome de quem fala, o texto
// em máquina de escrever, páginas (▼) e, na última, as opções (▶). Espaço/Enter/Z avançam; ↑↓ escolhem; Esc fecha.
export type ConversaBase = { falante: string; paginas: string[]; opcoes: { rotulo: string }[] };

export function useDialogo<C extends ConversaBase>(onEscolher: (c: C, i: number) => void) {
  const [conversa, setConversa] = useState<C | null>(null);
  const [pagina, setPagina] = useState(0);
  const [letras, setLetras] = useState(0);
  const [opcao, setOpcao] = useState(0);
  // Espelho para o laço do jogo e o teclado, que não esperam o React.
  const atual = useRef({ conversa, pagina, letras, opcao });
  atual.current = { conversa, pagina, letras, opcao };
  const escolherRef = useRef(onEscolher);
  escolherRef.current = onEscolher;

  const texto = conversa?.paginas[pagina] ?? '';
  useEffect(() => {
    if (!conversa || letras >= texto.length) return undefined;
    const id = window.setTimeout(() => setLetras((n) => Math.min(texto.length, n + 1)), 1000 / LETRAS_POR_SEG);
    return () => window.clearTimeout(id);
  }, [conversa, letras, texto]);

  const abrir = useCallback((c: C) => { setConversa(c); setPagina(0); setLetras(0); setOpcao(0); }, []);
  const fechar = useCallback(() => setConversa(null), []);
  const escolher = useCallback((i: number) => {
    const c = atual.current.conversa;
    if (c) escolherRef.current(c, i);
  }, []);

  /** Espaço / Enter / Z com o diálogo aberto: completa o texto, vira a página, escolhe ou fecha. Falso se não há diálogo. */
  const avancar = useCallback(() => {
    const d = atual.current;
    if (!d.conversa) return false;
    const t = d.conversa.paginas[d.pagina];
    if (d.letras < t.length) setLetras(t.length);
    else if (d.pagina < d.conversa.paginas.length - 1) { setPagina(d.pagina + 1); setLetras(0); }
    else if (d.conversa.opcoes.length) escolher(d.opcao);
    else setConversa(null);
    return true;
  }, [escolher]);

  /** Setas com o diálogo aberto: ↑↓ escolhem a opção. Falso se não há diálogo. */
  const mover = useCallback((dir: Dir) => {
    const d = atual.current;
    if (!d.conversa) return false;
    const n = d.conversa.opcoes.length;
    const ultima = d.pagina === d.conversa.paginas.length - 1 && d.letras >= d.conversa.paginas[d.pagina].length;
    if (n && ultima && (dir === 'cima' || dir === 'baixo')) setOpcao((o) => (o + (dir === 'baixo' ? 1 : n - 1)) % n);
    return true;
  }, []);

  const aberto = useCallback(() => atual.current.conversa !== null, []);

  return { conversa, pagina, letras, opcao, setOpcao, abrir, fechar, escolher, avancar, mover, aberto };
}

type Estado = {
  conversa: ConversaBase | null; pagina: number; letras: number; opcao: number;
  setOpcao: (i: number) => void; escolher: (i: number) => void; avancar: () => boolean;
};

export function CaixaDialogo({ d, retrato }: { d: Estado; retrato?: ReactNode }) {
  const { conversa, pagina, letras, opcao } = d;
  if (!conversa) return null;
  const texto = conversa.paginas[pagina] ?? '';
  const ultima = pagina === conversa.paginas.length - 1;
  const completa = letras >= texto.length;
  const comOpcoes = ultima && completa && conversa.opcoes.length > 0;
  return (
    <div className="retro-dialogo" onClick={(e) => { e.stopPropagation(); if (!comOpcoes) d.avancar(); }}>
      <div className="retro-nome">{conversa.falante}</div>
      <div className="retro-janela">
        {retrato}
        <div className="retro-texto">
          {texto.slice(0, letras)}
          {completa && !ultima && <span className="retro-seta">▼</span>}
          {completa && ultima && !conversa.opcoes.length && <span className="retro-seta">■</span>}
        </div>
        {comOpcoes && (
          <div className="retro-opcoes">
            {conversa.opcoes.map((o, i) => (
              <button key={o.rotulo} type="button" className={i === opcao ? 'ativa' : ''}
                onMouseEnter={() => d.setOpcao(i)} onClick={(e) => { e.stopPropagation(); d.escolher(i); }}>
                {i === opcao ? '▶ ' : '  '}{o.rotulo}
              </button>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}
