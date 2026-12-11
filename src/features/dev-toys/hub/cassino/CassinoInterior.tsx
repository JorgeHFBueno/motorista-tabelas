import { useMemo } from 'react';
import { DEV_TOYS } from '../../registry';
import CenaMapa, { type ConversaMapa } from '../CenaMapa';
import { CAS_A, CAS_L, jogoNaFrente, livreCassino, montarCassino, naPorta, type JogoCassino } from './mapaCassino';
import { desenharCassino } from './spritesCassino';

/**
 * O interior do Cassino (HUB do DEV, 2026-12-11, o primeiro prédio "mapa a mapa"): o guarda anda pelo salão e fala com
 * o crupiê de cada mesa (21, Poker, NEO), com o caixa (a Carteira), ou vai direto à Slot Machine e ao Placar. Os jogos
 * abrem nas janelas de sempre. Pisar na porta, embaixo, ou Esc volta à praça.
 */
const toy = (id: string) => DEV_TOYS.find((t) => t.id === id);

const FALAS: Partial<Record<JogoCassino, { falante: string; texto: string; jogar: string }>> = {
  vinteum: { falante: 'Crupiê do 21', texto: 'Mesa de 21: chegue o mais perto de 21 sem passar. As fichas são as da Carteira.', jogar: 'Jogar 21' },
  poker: { falante: 'Crupiê do Poker', texto: "Texas Hold'em contra três bots. Quem fica sem fichas sai da mesa.", jogar: 'Jogar Poker' },
  neo: { falante: 'Crupiê do NEO', texto: 'NEO: livre-se das cartas antes dos outros. Contra os bots ou online, numa sala.', jogar: 'Jogar NEO' },
  carteira: { falante: 'Caixa', texto: 'Suas fichas, o extrato e a mesada do dia. As mesmas em todos os jogos.', jogar: 'Ver a Carteira' },
};

type Props = {
  onAbrir: (id: string) => void;
  onRegras: (aba: string) => void;
  onSair: () => void;
};

export default function CassinoInterior({ onAbrir, onRegras, onSair }: Props) {
  const mapa = useMemo(montarCassino, []);

  const falar = (jogo: JogoCassino): ConversaMapa | (() => void) => {
    const fala = FALAS[jogo];
    if (!fala) return () => onAbrir(jogo); // a Slot Machine e o Placar abrem direto
    const regras = toy(jogo)?.regras;
    return {
      falante: fala.falante,
      paginas: [fala.texto],
      opcoes: [
        { rotulo: fala.jogar, fazer: () => onAbrir(jogo) },
        ...(regras ? [{ rotulo: 'Ler as regras', fazer: () => onRegras(regras) }] : []),
        { rotulo: 'Voltar' },
      ],
    };
  };

  return (
    <CenaMapa<JogoCassino>
      largura={CAS_L}
      altura={CAS_A}
      inicio={mapa.entrada}
      livre={(x, y) => livreCassino(mapa, x, y)}
      alvo={(x, y, dir) => jogoNaFrente(mapa, x, y, dir)}
      falar={falar}
      fundo={(ctx, tempo) => desenharCassino(ctx, mapa, tempo)}
      aoPisar={(x, y) => { if (naPorta(mapa, x, y)) onSair(); }}
      onEsc={onSair}
      rotulo="Cassino: setas ou WASD andam, Espaço fala com o crupiê, a porta de baixo ou Esc voltam à praça"
      ajuda="←↑↓→ ou WASD: andar · Espaço, Enter ou Z: falar e escolher · a porta de baixo ou Esc: voltar à praça"
      convite="CLIQUE PARA ENTRAR"
    />
  );
}
