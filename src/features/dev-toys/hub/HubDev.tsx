import { useMemo } from 'react';
import CenaMapa, { type ConversaMapa, type OpcaoMapa } from './CenaMapa';
import { HUB_A, HUB_L, alvoNoHub, livreHub, montarHub, type AlvoHub, type PredioId } from './mapaHub';
import { desenharTileHub, letreiro } from './spritesHub';

/**
 * O HUB do DEV (/dev, MKII, 2026-12-11): a cidade com o Cassino, o MindSet, o Zoo e a Prisão (desenho do responsável,
 * mapaHub.ts), no mesmo pixel art da Prisão. Anda com as setas ou WASD; Espaço, Enter ou Z na porta entra no prédio (cada um tem o mapa dele, com os jogos
 * que abrem nas janelas de sempre). A placa da entrada abre o Sobre o DEV.
 */
type Props = {
  onAbrir: (id: string) => void;
  /** Entrar num prédio (todos têm mapa). */
  onEntrar: (predio: PredioId) => void;
  podePrisao: boolean;
  /** De volta de um prédio: começa na frente da porta dele. */
  vindoDe: PredioId | null;
};

export default function HubDev({ onAbrir, onEntrar, podePrisao, vindoDe }: Props) {
  const mapa = useMemo(montarHub, []);
  const p = vindoDe ? mapa.predios.find((q) => q.id === vindoDe) : null;
  const inicio = p ? ([p.portas[0][0], p.portas[0][1] + 1, 'baixo'] as const) : ([mapa.inicio[0], mapa.inicio[1], 'direita'] as const);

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
    if (id !== 'prisao' || podePrisao) return () => onEntrar(id);
    return { falante: 'Guarda', paginas: ['Área restrita. Só entra quem vê a Central dos robôs.'], opcoes: [] };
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
