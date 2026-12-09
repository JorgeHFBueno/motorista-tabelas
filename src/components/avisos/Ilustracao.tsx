import { useEffect, useState, type ReactNode } from 'react';
import Corvo from '../corvo/Corvo';
import type { Animacao } from '../corvo/quadros';
import { usaCorvo } from './preferenciaCorvo';
import './ilustracao.css';

// Desenhos dos avisos da WEB, no traço de obra e pré-fabricado (escolhidos pelo responsável em 2026-12-09):
// carregando = ponte em segmentos e galpão sendo erguido, alternando; vazio = prancheta em branco com a lupa;
// negado = cancela baixando; erro = bloco rachando; naoEncontrada = cone e placa de desvio.
// Quem tem a credencial Retr0 pode trocar pelo corvo em /perfil (preferenciaCorvo.ts).
export type Aviso = 'carregando' | 'vazio' | 'negado' | 'erro' | 'naoEncontrada';

const CENA_DO_CORVO: Record<Aviso, Animacao> = {
  carregando: 'teclando',
  vazio: 'cabeca',
  negado: 'grito',
  erro: 'grito',
  naoEncontrada: 'placa',
};

const atraso = (s: number) => ({ animationDelay: `${s}s` });

function Tela({ escala, children }: { escala: number; children: ReactNode }) {
  return (
    <svg className="aviso-ilustracao" width={96 * escala} height={72 * escala} viewBox="0 0 96 72" aria-hidden="true">
      {children}
    </svg>
  );
}

const Ponte = () => (
  <>
    <path className="s-cl" d="M6 62h84" strokeWidth="2" />
    <path className="s-ag" d="M8 67q4-3 8 0t8 0 8 0 8 0 8 0 8 0 8 0 8 0 8 0 8 0" fill="none" strokeWidth="2" />
    <rect className="f-cm" x="22" y="40" width="6" height="22" />
    <rect className="f-cm" x="45" y="40" width="6" height="22" />
    <rect className="f-cm" x="68" y="40" width="6" height="22" />
    <rect className="f-e av-surge" x="12" y="34" width="24" height="6" />
    <rect className="f-a av-surge" x="36" y="34" width="24" height="6" style={atraso(0.5)} />
    <rect className="f-e av-surge" x="60" y="34" width="24" height="6" style={atraso(1)} />
  </>
);

// A base (piso e sapatas) fica parada, como os pilares da ponte: o galpão nunca começa em branco.
const Galpao = () => (
  <>
    <path className="s-cl" d="M6 62h84" strokeWidth="2" />
    <rect className="f-cm" x="12" y="62" width="73" height="3" />
    {[14, 34, 54, 74].map((x) => <rect key={x} className="f-cm" x={x} y="58" width="9" height="4" rx="1" />)}
    <path className="f-c2 av-enche" d="M16 36L48 20 81 36z" style={atraso(1.6)} />
    <rect className="f-c1 av-enche" x="16" y="36" width="65" height="26" style={atraso(1.3)} />
    {[16, 36, 56, 76].map((x, i) => <rect key={x} className="f-e av-ergue" x={x} y="36" width="5" height="26" style={atraso(i * 0.15)} />)}
    <path className="s-a av-traca" d="M14 37L48 19 83 37" fill="none" strokeWidth="4" strokeLinejoin="round" style={atraso(0.3)} />
  </>
);

// Cada cena roda uma vez (até a última peça sumir) e dá a vez à outra. Como quase todo carregamento dura menos que uma
// cena, cada carregamento novo também começa pela cena seguinte à do anterior (senão só a ponte aparecia).
const CARREGANDO = [{ Cena: Ponte, ms: 4200 }, { Cena: Galpao, ms: 4800 }];
let proximaCena = 0;

const semMovimento = () => {
  try { return window.matchMedia('(prefers-reduced-motion: reduce)').matches; } catch { return false; }
};

function Carregando({ escala }: { escala: number }) {
  const [parado] = useState(semMovimento);
  const [vez, setVez] = useState(() => proximaCena);
  useEffect(() => { proximaCena = vez + 1; }, [vez]);
  const { Cena, ms } = CARREGANDO[vez % CARREGANDO.length];
  useEffect(() => {
    if (parado) return;
    const t = window.setTimeout(() => setVez((v) => v + 1), ms);
    return () => window.clearTimeout(t);
  }, [parado, vez, ms]);
  return <Tela escala={escala}><g key={vez}><Cena /></g></Tela>;
}

const Prancheta = () => (
  <>
    <rect className="f-p s-e" x="28" y="12" width="38" height="54" rx="4" strokeWidth="2.5" />
    <rect className="f-cm" x="39" y="8" width="16" height="8" rx="2" />
    <g className="s-c1" fill="none" strokeWidth="2.5" strokeLinecap="round">
      <rect x="34" y="24" width="6" height="6" rx="1" /><path d="M45 27h14" />
      <rect x="34" y="36" width="6" height="6" rx="1" /><path d="M45 39h14" />
      <rect x="34" y="48" width="6" height="6" rx="1" /><path d="M45 51h10" />
    </g>
    <g className="s-a av-lupa" fill="none" strokeWidth="2.5" strokeLinecap="round">
      <circle cx="72" cy="22" r="7" /><path d="M77 27l6 6" />
    </g>
  </>
);

const Cancela = () => (
  <>
    <rect className="f-e" x="16" y="30" width="8" height="34" rx="2" />
    <g className="av-braco">
      <rect className="f-p s-e" x="20" y="32" width="62" height="8" rx="2" strokeWidth="1.5" />
      {[30, 46, 62].map((x) => <rect key={x} className="f-v" x={x} y="32" width="8" height="8" />)}
    </g>
    <circle className="f-cl" cx="20" cy="36" r="3" />
  </>
);

const BlocoRachado = () => (
  <>
    <rect className="f-c1 s-cm" x="22" y="22" width="52" height="30" rx="2" strokeWidth="1.5" />
    <path className="s-e av-racha" d="M46 22l-4 9 7 5-5 8 4 8" fill="none" strokeWidth="2" />
    <rect className="f-cl av-lasca" x="40" y="52" width="4" height="4" />
    <rect className="f-cl av-lasca" x="48" y="52" width="3" height="3" style={atraso(0.15)} />
    <path className="s-cl" d="M14 66h68" strokeWidth="2" />
  </>
);

const ConeEPlaca = () => (
  <>
    <path className="f-am" d="M30 62l8-34h6l8 34z" />
    <path d="M35 48h14l1.5 6h-17z" fill="#FFFFFF" />
    <rect className="f-e" x="26" y="61" width="30" height="4" rx="1" />
    <g className="av-balanca">
      <rect className="f-cl" x="66" y="26" width="4" height="38" />
      <rect className="f-e" x="56" y="12" width="26" height="16" rx="3" />
      <path className="s-p" d="M62 20h12m-4-4l4 4-4 4" strokeWidth="2" fill="none" strokeLinecap="round" strokeLinejoin="round" />
    </g>
  </>
);

const DESENHOS: Record<Exclude<Aviso, 'carregando'>, () => ReactNode> = {
  vazio: Prancheta,
  negado: Cancela,
  erro: BlocoRachado,
  naoEncontrada: ConeEPlaca,
};

/** `pixel`: o tamanho do pixel do corvo; o desenho acompanha (pixel 3 = 96 × 72). */
export default function Ilustracao({ aviso, pixel = 4 }: { aviso: Aviso; pixel?: number }) {
  const [corvo] = useState(usaCorvo);
  if (corvo) return <Corvo animacao={CENA_DO_CORVO[aviso]} pixel={pixel} />;
  const escala = pixel / 3;
  if (aviso === 'carregando') return <Carregando escala={escala} />;
  const Desenho = DESENHOS[aviso];
  return <Tela escala={escala}><Desenho /></Tela>;
}
