import type { CSSProperties } from 'react';
import type { Resultado } from './automacoes';
import { COLUNAS, COR_MOLDURA, LINHAS, ROSTOS, corDoRosto, type Rosto } from './rostosLed';

/**
 * Central dos robôs: o estado do robô num rosto de LED (só lúdico). "painel" (os cards de /automacoes): só a tela, com LEDs
 * redondos. "monitor" (/automacoes/:id): a tela dentro de um monitor. As animações param com "reduzir movimento".
 */
type Props = { modelo: 'painel' | 'monitor'; rosto: Rosto; resultado: Resultado; largura: number };

export default function RoboLed({ modelo, rosto, resultado, largura }: Props) {
  const cor = corDoRosto(rosto, resultado);
  const painel = modelo === 'painel';
  const [w, h] = painel ? [112, 80] : [120, 112];
  return (
    <svg className={`led led-${rosto}`} width={largura} height={Math.round((largura * h) / w)} viewBox={`0 0 ${w} ${h}`} role="img" aria-label={ROSTOS[rosto].descricao}>
      <g className="led-corpo">
        {painel ? (
          <>
            <rect width="112" height="80" rx="10" fill="#12293b" />
            <rect x="3" y="3" width="106" height="74" rx="8" fill="#0c1419" />
            <Leds rosto={rosto} cor={cor} x={8.4} y={8.4} passo={8} redondo />
          </>
        ) : (
          <>
            {/* luz de cima, botões dos lados e base */}
            <rect x="44" y="4" width="32" height="10" rx="2" fill="#2b3a47" />
            <rect x="50" y="1" width="20" height="5" rx="2" fill={cor} />
            <rect x="2" y="44" width="12" height="26" rx="4" fill="#4a5b69" />
            <rect x="106" y="44" width="12" height="26" rx="4" fill="#4a5b69" />
            <rect x="50" y="92" width="20" height="10" fill="#2b3a47" />
            <rect x="36" y="100" width="48" height="8" rx="4" fill="#4a5b69" />
            {/* caixa e tela */}
            <rect x="9" y="12" width="102" height="82" rx="13" fill="#2b3a47" />
            <rect x="12" y="15" width="96" height="76" rx="11" fill="#5d6f7e" />
            <rect x="15" y="18" width="90" height="70" rx="9" fill="#35495a" />
            <rect x="20" y="23" width="80" height="58" rx="5" fill="#0c1419" />
            <Leds rosto={rosto} cor={cor} x={24.5} y={28.5} passo={6} />
            <circle cx="96" cy="84.5" r="1.7" fill={cor} />
          </>
        )}
      </g>
      {!painel && rosto === 'dorme' && (
        <path className="led-z" fill="#2f6b98" d={`${letraZ(99, 9, 1.6)}${letraZ(107, 0, 2.2)}`} />
      )}
    </svg>
  );
}

const quadrado = (x: number, y: number, l: number) => `M${x.toFixed(2)} ${y.toFixed(2)}h${l}v${l}h${-l}z`;
const letraZ = (x: number, y: number, l: number) =>
  ['####', '..#.', '.#..', '####'].flatMap((linha, r) => [...linha].map((c, i) => (c === '#' ? quadrado(x + i * l, y + r * l, l) : ''))).join('');

/** A grade de LEDs: um caminho para os apagados e um por grupo que acende junto. */
function Leds({ rosto, cor, x, y, passo, redondo = false }: { rosto: Rosto; cor: string; x: number; y: number; passo: number; redondo?: boolean }) {
  const { quadros, passo: ms, fixo } = ROSTOS[rosto];
  const lado = passo - 0.9;
  const led = (c: number, l: number) => {
    const [cx, cy] = [x + c * passo, y + l * passo];
    const r = lado / 2;
    return redondo ? `M${cx.toFixed(2)} ${(cy + r).toFixed(2)}a${r} ${r} 0 1 0 ${lado} 0a${r} ${r} 0 1 0 ${-lado} 0z` : quadrado(cx, cy, lado);
  };
  const caminho = (q: readonly string[], aceso: (c: string, coluna: number) => boolean) =>
    q.flatMap((linha, l) => [...linha].map((c, i) => (aceso(c, i) ? led(i, l) : ''))).join('');
  const fundo = caminho(Array.from({ length: LINHAS }, () => '.'.repeat(COLUNAS)), () => true);

  if (quadros.length > 1) {
    const total = quadros.length * ms;
    return (
      <>
        <path d={fundo} fill="#1d2b36" />
        {quadros.map((q, i) => (
          <g key={i} className={i === fixo ? 'led-quadro led-fixo' : 'led-quadro'}
            style={{ animationName: `led-quadro-${quadros.length}`, animationDuration: `${total}ms`, animationDelay: `${i * ms - total}ms` } as CSSProperties}>
            <path d={caminho(q, (c) => c === 'f')} fill={COR_MOLDURA} />
            <path d={caminho(q, (c) => c === '#')} fill={cor} />
          </g>
        ))}
      </>
    );
  }
  const q = quadros[0];
  return (
    <>
      <path d={fundo} fill="#1d2b36" />
      <path className="led-olho" d={caminho(q, (c) => c === 'o')} fill={cor} />
      <path className="led-aceso" d={caminho(q, (c) => c === '#')} fill={cor} />
      {q.some((linha) => linha.includes('s')) && Array.from({ length: COLUNAS }, (_, i) => (
        <path key={i} className="led-sequencia" style={{ animationDelay: `${i * 120}ms` }} d={caminho(q, (c, coluna) => c === 's' && coluna === i)} fill={cor} />
      ))}
    </>
  );
}
