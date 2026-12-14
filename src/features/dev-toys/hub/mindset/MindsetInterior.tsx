import { useMemo } from 'react';
import CenaMapa, { type ConversaMapa } from '../CenaMapa';
import { MIN_A, MIN_L, alvoNoMindset, livreMindset, montarMindset, naPortaMindset, type AlvoMindset } from './mapaMindset';
import { desenharMindset } from './spritesMindset';

/**
 * O interior do MindSet (HUB do DEV, 2026-12-11): o guarda anda pelo salão e fala com o Mestre (ou numa mesa de xadrez)
 * para jogar Xadrez, com o Árbitro (ou na arena) para jogar o PROTOCOLO, vai à estante para montar os Baralhos e lê a
 * lousa. Os jogos abrem nas janelas de sempre. Pisar na porta, embaixo, ou Esc volta à praça.
 */
type Props = {
  onAbrir: (id: string) => void;
  onRegras: (aba: string) => void;
  onSair: () => void;
};

export default function MindsetInterior({ onAbrir, onRegras, onSair }: Props) {
  const mapa = useMemo(montarMindset, []);

  const falar = (alvo: AlvoMindset): ConversaMapa | (() => void) => {
    if (alvo === 'baralhos') return () => onAbrir('baralhos');
    if (alvo === 'lousa') {
      return {
        falante: 'Lousa',
        paginas: ['Alguém deixou um xeque-mate em duas pela metade e, embaixo, "3 rodadas · 2 vitórias".', 'Ninguém apaga a lousa: é a regra da casa.'],
        opcoes: [],
      };
    }
    if (alvo === 'xadrez') {
      return {
        falante: 'Mestre',
        paginas: ['Contra o bot, em três níveis (ou no aleatório), ou online, numa sala com outro Retr0. Pense antes de mexer.'],
        opcoes: [
          { rotulo: 'Jogar Xadrez', fazer: () => onAbrir('xadrez') },
          { rotulo: 'Ler as regras', fazer: () => onRegras('xadrez') },
          { rotulo: 'Voltar' },
        ],
      };
    }
    return {
      falante: 'Árbitro',
      paginas: ['PROTOCOLO: duelo de cartas em fileiras, melhor de três rodadas. O baralho se monta na estante.'],
      opcoes: [
        { rotulo: 'Jogar PROTOCOLO', fazer: () => onAbrir('protocolo') },
        { rotulo: 'Montar o baralho', fazer: () => onAbrir('baralhos') },
        { rotulo: 'Ler as regras', fazer: () => onRegras('protocolo') },
        { rotulo: 'Voltar' },
      ],
    };
  };

  return (
    <CenaMapa<AlvoMindset>
      largura={MIN_L}
      altura={MIN_A}
      inicio={mapa.entrada}
      livre={(x, y) => livreMindset(mapa, x, y)}
      alvo={(x, y, dir) => alvoNoMindset(mapa, x, y, dir)}
      falar={falar}
      fundo={(ctx, tempo) => desenharMindset(ctx, mapa, tempo)}
      aoPisar={(x, y) => { if (naPortaMindset(mapa, x, y)) onSair(); }}
      onEsc={onSair}
      rotulo="MindSet: setas ou WASD andam, Espaço fala com o Mestre e o Árbitro, a porta de baixo ou Esc voltam à praça"
      ajuda="←↑↓→ ou WASD: andar · Espaço, Enter ou Z: falar e escolher · a porta de baixo ou Esc: voltar à praça"
      convite="CLIQUE PARA ENTRAR"
    />
  );
}
