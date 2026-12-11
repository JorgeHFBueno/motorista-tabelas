import { useMemo } from 'react';
import { DEV_TOYS } from '../registry';
import CenaMapa, { type ConversaMapa, type OpcaoMapa } from './CenaMapa';
import { HUB_A, HUB_L, alvoNoHub, livreHub, montarHub, type AlvoHub, type PredioId } from './mapaHub';
import { desenharTileHub, letreiro } from './spritesHub';

/**
 * O HUB do DEV (/dev, MKII, 2026-12-11): a praça com o Cassino, o MindSet, o Zoo e a Prisão, no mesmo pixel art da
 * Prisão. Anda com as setas ou WASD; Espaço, Enter ou Z na porta abre o prédio. O Cassino e a Prisão entram no mapa
 * deles; o MindSet e o Zoo, por ora, abrem um menu com os jogos, que abrem nas janelas de sempre. A placa da entrada
 * abre o Sobre o DEV.
 */
const nomeDoJogo = (id: string) => DEV_TOYS.find((t) => t.id === id)?.nome ?? id;

type Props = {
  onAbrir: (id: string) => void;
  onRegras: (aba: string) => void;
  /** Entrar num prédio que tem mapa (o Cassino e a Prisão). */
  onEntrar: (predio: PredioId) => void;
  podePrisao: boolean;
  /** De volta de um prédio: começa na frente da porta dele. */
  vindoDe: PredioId | null;
};

export default function HubDev({ onAbrir, onRegras, onEntrar, podePrisao, vindoDe }: Props) {
  const mapa = useMemo(montarHub, []);
  const p = vindoDe ? mapa.predios.find((q) => q.id === vindoDe) : null;
  const inicio = p ? ([p.porta[0], p.porta[1] + 1, 'baixo'] as const) : ([mapa.inicio[0], mapa.inicio[1], 'cima'] as const);

  const jogo = (id: string): OpcaoMapa => ({ rotulo: nomeDoJogo(id), fazer: () => onAbrir(id) });
  const regras = (aba: string): OpcaoMapa => ({ rotulo: 'Regras', fazer: () => onRegras(aba) });
  const voltar: OpcaoMapa = { rotulo: 'Voltar' };

  const falar = (alvo: NonNullable<AlvoHub>): ConversaMapa | (() => void) => {
    if (alvo.tipo === 'placa') {
      return {
        falante: 'Placa',
        paginas: ['HUB DO DEV · MKII\nCassino, MindSet, Zoo e Prisão. Ande até a porta de um prédio e aperte Espaço.'],
        opcoes: [{ rotulo: 'Ler o Sobre o DEV', fazer: () => onAbrir('sobre') }, voltar],
      };
    }
    const id = alvo.predio.id;
    if (id === 'cassino') return () => onEntrar('cassino');
    if (id === 'prisao') {
      if (podePrisao) return () => onEntrar('prisao');
      return { falante: 'Guarda', paginas: ['Área restrita. Só entra quem vê a Central dos robôs.'], opcoes: [] };
    }
    if (id === 'mindset') {
      return {
        falante: 'Mestre',
        paginas: ['Silêncio: aqui se pensa. Escolha o tabuleiro.'],
        opcoes: [jogo('protocolo'), jogo('baralhos'), jogo('xadrez'), regras('protocolo'), voltar],
      };
    }
    return {
      falante: 'Tratador',
      paginas: ['Aqui ficam as Anomalias. Alimente-as com texto no terminal ou visite o Setor de Contenção.'],
      opcoes: [jogo('crawler'), jogo('viveiro'), voltar],
    };
  };

  return (
    <CenaMapa<NonNullable<AlvoHub>>
      largura={HUB_L}
      altura={HUB_A}
      inicio={inicio}
      livre={(x, y) => livreHub(mapa, x, y)}
      alvo={(x, y, dir) => alvoNoHub(mapa, x, y, dir)}
      falar={falar}
      fundo={(ctx, tempo) => { for (let ty = 0; ty < HUB_A; ty++) for (let tx = 0; tx < HUB_L; tx++) desenharTileHub(ctx, mapa, tx, ty, tempo); }}
      frente={(ctx) => { for (const q of mapa.predios) letreiro(ctx, q); }}
      rotulo="HUB do DEV: setas ou WASD andam, Espaço abre a porta da frente"
      ajuda="←↑↓→ ou WASD: andar · Espaço, Enter ou Z: abrir a porta e escolher · Esc: fechar"
      convite="CLIQUE PARA ANDAR"
    />
  );
}
