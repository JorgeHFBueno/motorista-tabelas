import { lazy, type ComponentType, type LazyExoticComponent } from 'react';

// Brinquedos da área DEV: cada um abre numa janela, pelo prédio dele no HUB (hub/HubDev.tsx) ou pelo menu Setores.
// Tudo fica no navegador, menos as salas online do Xadrez e do NEO (dev-salas, ver toys/online).
export type DevToy = {
  id: string;
  nome: string;
  /** `aba`: só a das Regras usa (a aba que o botão de regras de outra janela pediu). */
  componente: LazyExoticComponent<ComponentType<{ aba?: string }>>;
  /** Largura da janela a 100% (a tela usa vezes ESCALA). */
  largura: number;
  /** A aba das Regras deste jogo: a janela ganha o botão de regras na barra de título. */
  regras?: string;
  /** Visual da janela: o do prédio do HUB (hub/temas.css); sem tema, o Mac âmbar do DEV. */
  tema?: 'cassino' | 'mindset' | 'zoo';
};

export const DEV_TOYS: DevToy[] = [
  {
    id: 'sobre',
    nome: 'Sobre o DEV',
    componente: lazy(() => import('./toys/sobre/SobreToy')),
    largura: 340,
  },
  {
    id: 'crawler',
    nome: 'Anomalias',
    componente: lazy(() => import('./toys/crawler/CrawlerToy')),
    largura: 526, // área 480 + a moldura do monitor + margens
    tema: 'zoo',
  },
  {
    id: 'viveiro',
    nome: 'Setor de Contencao',
    componente: lazy(() => import('./toys/viveiro/ViveiroToy')),
    largura: 430, // duas fichas por linha
    tema: 'zoo',
  },
  {
    id: 'vinteum',
    nome: '21',
    componente: lazy(() => import('./toys/vinteum/VinteUmToy')),
    largura: 560, // mesa larga: nove cartas por linha
    regras: '21',
    tema: 'cassino',
  },
  {
    id: 'poker',
    nome: 'Poker',
    componente: lazy(() => import('./toys/poker/PokerToy')),
    largura: 820,
    regras: 'poker',
    tema: 'cassino',
  },
  {
    id: 'slot',
    nome: 'Slot Machine',
    componente: lazy(() => import('./toys/slot/SlotToy')),
    largura: 520,
    tema: 'cassino',
  },
  {
    id: 'xadrez',
    nome: 'Xadrez',
    componente: lazy(() => import('./toys/xadrez/XadrezToy')),
    largura: 560,
    regras: 'xadrez',
    tema: 'mindset',
  },
  {
    id: 'neo',
    nome: 'NEO',
    componente: lazy(() => import('./toys/neo/NeoToy')),
    largura: 820, // a mesa do poker
    regras: 'neo',
    tema: 'cassino',
  },
  {
    id: 'protocolo',
    nome: 'PROTOCOLO',
    componente: lazy(() => import('./toys/protocolo/ProtocoloToy')),
    largura: 900,
    regras: 'protocolo',
  },
  {
    id: 'baralhos',
    nome: 'Baralhos',
    componente: lazy(() => import('./toys/protocolo/BaralhosToy')),
    largura: 760,
    regras: 'protocolo',
  },
  {
    id: 'placar',
    nome: 'Placar de Lideres',
    componente: lazy(() => import('./toys/placar/PlacarToy')),
    largura: 400,
    tema: 'cassino',
  },
  {
    id: 'carteira',
    nome: 'Carteira',
    componente: lazy(() => import('./toys/carteira/CarteiraToy')),
    largura: 520,
    tema: 'cassino',
  },
  {
    id: 'regras',
    nome: 'Regras',
    componente: lazy(() => import('./toys/regras/RegrasToy')),
    largura: 600,
  },
];
