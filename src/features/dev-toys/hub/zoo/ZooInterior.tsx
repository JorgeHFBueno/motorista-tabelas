import { useEffect, useMemo, useState } from 'react';
import { EVENTO_VIVEIRO, FAMINTO, espiarViveiro, fomeAgora, nomeDe } from '../../toys/crawler/criaturas';
import { NOME_ESTAGIO, NOME_PLANO, estagioDe } from '../../toys/crawler/genoma';
import CenaMapa, { type ConversaMapa } from '../CenaMapa';
import { CELAS_ZOO, ZOO_A, ZOO_L, alvoNoZoo, livreZoo, montarZoo, naPortaZoo, type AlvoZoo } from './mapaZoo';
import { desenharZoo, type Ocupante } from './spritesZoo';

/**
 * O interior do Zoo (HUB do DEV, 2026-12-11): o Setor de Contenção, com uma cela de vidro para cada Anomalia do viveiro
 * (até 6; as do navegador, lidas sem chocar ovo nenhum). Cada cela mostra o formato do corpo, o estágio (ovo, maior a
 * cada estágio) e acende vermelho quando ela está faminta. O terminal abre as Anomalias; o Tratador e as celas, o
 * Setor de Contenção. Os jogos abrem nas janelas de sempre. Pisar na porta, embaixo, ou Esc volta à praça.
 */
type Props = {
  onAbrir: (id: string) => void;
  onSair: () => void;
};

type Detalhe = { ocupante: NonNullable<Ocupante>; fome: number };

function lerCelas(): Array<Detalhe | null> {
  const agora = Date.now();
  const v = espiarViveiro(agora);
  return Array.from({ length: CELAS_ZOO }, (_, k) => {
    const c = v.criaturas[k];
    if (!c) return null;
    const fome = Math.round(fomeAgora(c, agora));
    return { fome, ocupante: { nome: nomeDe(c), plano: c.genoma.plano, estagio: estagioDe(c.xp, c.nasceu), faminta: fome >= FAMINTO } };
  });
}

export default function ZooInterior({ onAbrir, onSair }: Props) {
  const mapa = useMemo(montarZoo, []);
  const [celas, setCelas] = useState(lerCelas);

  // As janelas das Anomalias e do Setor de Contenção avisam a cada gravação; a fome sobe sozinha com o tempo.
  useEffect(() => {
    const atualizar = () => setCelas(lerCelas());
    window.addEventListener(EVENTO_VIVEIRO, atualizar);
    window.addEventListener('storage', atualizar);
    const relogio = window.setInterval(atualizar, 60_000);
    return () => { window.removeEventListener(EVENTO_VIVEIRO, atualizar); window.removeEventListener('storage', atualizar); window.clearInterval(relogio); };
  }, []);

  const contencao = { rotulo: 'Abrir o Setor de Contenção', fazer: () => onAbrir('viveiro') };
  const falar = (alvo: AlvoZoo): ConversaMapa | (() => void) => {
    if (alvo.tipo === 'terminal') return () => onAbrir('crawler');
    if (alvo.tipo === 'tratador') {
      return {
        falante: 'Tratador',
        paginas: ['Elas comem texto. No terminal, a Anomalia ativa lê, aprende e escreve o xerox dela.', 'No Setor de Contenção você escolhe quem come, choca ovos e gasta os pontos das skills.'],
        opcoes: [{ rotulo: 'Abrir as Anomalias', fazer: () => onAbrir('crawler') }, contencao, { rotulo: 'Voltar' }],
      };
    }
    const d = celas[alvo.indice];
    if (!d) {
      return {
        falante: 'Cela vazia',
        paginas: ['Ninguém aqui. Cabem seis Anomalias; os ovos se chocam no Setor de Contenção.'],
        opcoes: [contencao, { rotulo: 'Voltar' }],
      };
    }
    const o = d.ocupante;
    const estado = o.estagio === 'ovo' ? 'Um ovo, ainda. Choca na primeira palavra que ler.' : `${NOME_PLANO[o.plano]} · ${NOME_ESTAGIO[o.estagio]}. Fome ${d.fome} de 100${o.faminta ? ': faminta, anda devagar e o xerox não rende experiência' : ''}.`;
    return {
      falante: o.nome,
      paginas: [estado],
      opcoes: [{ rotulo: 'Alimentar no terminal', fazer: () => onAbrir('crawler') }, contencao, { rotulo: 'Voltar' }],
    };
  };

  const ocupantes = celas.map((d) => d?.ocupante ?? null);
  return (
    <CenaMapa<AlvoZoo>
      largura={ZOO_L}
      altura={ZOO_A}
      inicio={mapa.entrada}
      livre={(x, y) => livreZoo(mapa, x, y)}
      alvo={(x, y, dir) => alvoNoZoo(mapa, x, y, dir)}
      falar={falar}
      fundo={(ctx, tempo) => desenharZoo(ctx, mapa, ocupantes, tempo)}
      aoPisar={(x, y) => { if (naPortaZoo(mapa, x, y)) onSair(); }}
      onEsc={onSair}
      rotulo="Zoo: setas ou WASD andam, Espaço fala com o Tratador e espia as celas, a porta de baixo ou Esc voltam à praça"
      ajuda="←↑↓→ ou WASD: andar · Espaço, Enter ou Z: falar e escolher · a porta de baixo ou Esc: voltar à praça"
      convite="CLIQUE PARA ENTRAR"
    />
  );
}
