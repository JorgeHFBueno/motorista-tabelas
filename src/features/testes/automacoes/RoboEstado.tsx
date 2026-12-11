import type { Resultado } from './automacoes';

/**
 * /testes/automacoes: o desenho do estado do robô (só lúdico). Verde: feliz, barra do peito cheia. Amarelo (aguardando):
 * desconfiado, barra pela metade. Vermelho: olhos em X e fumaça; se nem rodou, dorme (Zzz). Cinza (sem leitura): parado, com
 * "…". As animações param com "reduzir movimento".
 */
const CORES: Record<Resultado, { luz: string; tela: string }> = {
  ok: { luz: '#2e9d6f', tela: '#3fbf8a' },
  aguardando: { luz: '#e79a25', tela: '#f0ae45' },
  erro: { luz: '#c13b3b', tela: '#e5675f' },
  sem_dados: { luz: '#8a96a3', tela: '#a3b0bc' },
};

export default function RoboEstado({ resultado, dormindo = false, tamanho = 120 }: { resultado: Resultado; dormindo?: boolean; tamanho?: number }) {
  const c = CORES[resultado];
  const olho = c.tela;
  return (
    <svg className={`robo robo-${dormindo ? 'dormindo' : resultado}`} width={tamanho} height={tamanho} viewBox="0 0 120 120" role="img"
      aria-label={dormindo ? 'Robô dormindo: não rodou' : resultado === 'ok' ? 'Robô feliz: tudo certo' : resultado === 'aguardando' ? 'Robô desconfiado: aguardando' : resultado === 'sem_dados' ? 'Robô parado: sem leitura' : 'Robô quebrado: erro'}>
      {/* sombra */}
      <ellipse cx="60" cy="112" rx="26" ry="4" fill="#12293b" opacity="0.15" />
      <g className="robo-corpo">
        {/* antena */}
        <line x1="60" y1="19" x2="60" y2="30" stroke="#12293b" strokeWidth="3" strokeLinecap="round" />
        <circle className="robo-luz" cx="60" cy="15" r="5" fill={c.luz} stroke="#12293b" strokeWidth="2" />
        {/* braços */}
        <path d={resultado === 'ok' && !dormindo ? 'M40 86 L26 72' : 'M40 86 L28 96'} stroke="#12293b" strokeWidth="4" strokeLinecap="round" />
        <path d={resultado === 'ok' && !dormindo ? 'M80 86 L94 72' : resultado === 'aguardando' && !dormindo ? 'M80 86 L92 76' : 'M80 86 L92 96'} stroke="#12293b" strokeWidth="4" strokeLinecap="round" />
        {/* corpo e barra do peito */}
        <rect x="40" y="76" width="40" height="28" rx="7" fill="#c9d3dc" stroke="#12293b" strokeWidth="2.5" />
        <rect x="46" y="86" width="28" height="7" rx="3" fill="#12293b" />
        <rect x="47" y="87" width={resultado === 'ok' ? 26 : resultado === 'aguardando' ? 13 : resultado === 'sem_dados' ? 0 : 4} height="5" rx="2" fill={c.luz} />
        {/* cabeça */}
        <rect x="28" y="30" width="64" height="44" rx="12" fill="#dde3e8" stroke="#12293b" strokeWidth="2.5" />
        <rect x="36" y="37" width="48" height="30" rx="8" fill="#12293b" />
        <Rosto resultado={resultado} dormindo={dormindo} olho={olho} />
        {/* rodinhas */}
        <circle cx="50" cy="106" r="4" fill="#12293b" />
        <circle cx="70" cy="106" r="4" fill="#12293b" />
      </g>
      <Extras resultado={resultado} dormindo={dormindo} cor={c.luz} />
    </svg>
  );
}

function Rosto({ resultado, dormindo, olho }: { resultado: Resultado; dormindo: boolean; olho: string }) {
  const traco = { stroke: olho, strokeWidth: 3, strokeLinecap: 'round' as const, fill: 'none' };
  if (dormindo) {
    return (
      <g {...traco}>
        <path d="M44 51 Q49 54 54 51" />
        <path d="M66 51 Q71 54 76 51" />
        <path d="M55 60 Q60 62 65 60" />
      </g>
    );
  }
  if (resultado === 'ok') {
    return (
      <g {...traco}>
        <path d="M44 51 Q49 45 54 51" />
        <path d="M66 51 Q71 45 76 51" />
        <path d="M51 58 Q60 65 69 58" />
      </g>
    );
  }
  if (resultado === 'sem_dados') {
    return (
      <g {...traco}>
        <path d="M44 50 L54 50" />
        <path d="M66 50 L76 50" />
        <path d="M54 60 L66 60" />
      </g>
    );
  }
  if (resultado === 'aguardando') {
    return (
      <g {...traco}>
        <circle className="robo-olho" cx="49" cy="50" r="3.5" fill={olho} stroke="none" />
        <path d="M65 50 L76 50" />
        <path d="M64 44 L76 46" strokeWidth="2.5" />
        <path d="M51 60 Q55 57 60 60 T69 60" />
      </g>
    );
  }
  return (
    <g {...traco}>
      <path d="M44 46 L53 55 M53 46 L44 55" />
      <path d="M67 46 L76 55 M76 46 L67 55" />
      <path d="M50 62 L54 59 L58 62 L62 59 L66 62 L70 59" strokeWidth="2.5" />
    </g>
  );
}

function Extras({ resultado, dormindo, cor }: { resultado: Resultado; dormindo: boolean; cor: string }) {
  if (dormindo) {
    return (
      <g fill="#2f6b98" fontWeight="700" fontFamily="inherit">
        <text className="robo-z robo-z1" x="88" y="30" fontSize="12">z</text>
        <text className="robo-z robo-z2" x="96" y="20" fontSize="15">z</text>
        <text className="robo-z robo-z3" x="104" y="9" fontSize="18">Z</text>
      </g>
    );
  }
  if (resultado === 'ok') {
    return (
      <g fill={cor}>
        <path className="robo-brilho robo-brilho1" d="M18 40 l2 5 l5 2 l-5 2 l-2 5 l-2 -5 l-5 -2 l5 -2z" />
        <path className="robo-brilho robo-brilho2" d="M102 34 l1.5 4 l4 1.5 l-4 1.5 l-1.5 4 l-1.5 -4 l-4 -1.5 l4 -1.5z" />
      </g>
    );
  }
  if (resultado === 'sem_dados') {
    return <text x="92" y="30" fontSize="18" fontWeight="800" fill={cor} fontFamily="inherit">…</text>;
  }
  if (resultado === 'aguardando') {
    return (
      <text className="robo-duvida" x="94" y="32" fontSize="22" fontWeight="800" fill={cor} fontFamily="inherit">?</text>
    );
  }
  return (
    <g>
      <circle className="robo-fumaca robo-fumaca1" cx="44" cy="24" r="6" fill="#8a96a3" />
      <circle className="robo-fumaca robo-fumaca2" cx="78" cy="22" r="7" fill="#8a96a3" />
      <path className="robo-faisca" d="M96 56 l6 -4 l-3 6 l6 -2" stroke={cor} strokeWidth="2.5" fill="none" strokeLinecap="round" strokeLinejoin="round" />
    </g>
  );
}
