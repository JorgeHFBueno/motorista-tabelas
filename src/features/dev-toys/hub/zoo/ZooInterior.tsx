import { useEffect, useMemo, useRef, useState } from 'react';
import { EVENTO_VIVEIRO, FAMINTO, LENTIDAO_FAMINTO, espiarViveiro, fomeAgora, nomeDe, type Criatura } from '../../toys/crawler/criaturas';
import { NOME_ESTAGIO, NOME_PLANO, estagioDe, paramsDe, visualDe, type Visual } from '../../toys/crawler/genoma';
import { efeitos } from '../../toys/crawler/habilidades';
import { desenharCrawler, desenharOvo } from '../../toys/crawler/render';
import { criarCrawler, passo, type Crawler } from '../../toys/crawler/sim';
import CenaMapa, { type ConversaMapa } from '../CenaMapa';
import { CELAS_ZOO, ZOO_A, ZOO_L, alvoNoZoo, livreZoo, montarZoo, naPortaZoo, type AlvoZoo } from './mapaZoo';
import { desenharZoo, type DesenharDentro, type Ocupante } from './spritesZoo';

/**
 * O interior do Zoo (HUB do DEV, 2026-12-11): o Setor de Contenção, com uma cela de vidro para cada Anomalia do viveiro
 * (até 6; as do navegador, lidas sem chocar ovo nenhum). Dentro de cada cela a Anomalia anda solta, de verdade: o mesmo
 * motor e o mesmo desenho da janela das Anomalias (corpo, pernas e o que as skills dão), num terrário em escala menor;
 * faminta, anda mais devagar e a luz da cela pisca vermelho; antes de chocar, é o ovo balançando. O terminal abre as Anomalias; o Tratador e as celas, o
 * Setor de Contenção. Os jogos abrem nas janelas de sempre. Pisar na porta, embaixo, ou Esc volta à praça.
 */
type Props = {
  onAbrir: (id: string) => void;
  onSair: () => void;
};

type Detalhe = { ocupante: NonNullable<Ocupante>; fome: number; criatura: Criatura };

/** O terrário de cada cela, nas medidas da janela das Anomalias; na tela, ele é reduzido até caber na cela. */
const TERRARIO = { largura: 180, altura: 120 };
type Solta = { chave: string; c: Crawler; v: Visual; vel: number };

function lerCelas(): Array<Detalhe | null> {
  const agora = Date.now();
  const v = espiarViveiro(agora);
  return Array.from({ length: CELAS_ZOO }, (_, k) => {
    const c = v.criaturas[k];
    if (!c) return null;
    const fome = Math.round(fomeAgora(c, agora));
    return { fome, criatura: c, ocupante: { nome: nomeDe(c), plano: c.genoma.plano, estagio: estagioDe(c.xp, c.nasceu), faminta: fome >= FAMINTO } };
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

  // As Anomalias soltas nas celas: criadas uma vez (e de novo quando mudam de estágio ou de skills) e andando a cada quadro.
  const soltas = useRef(new Map<string, Solta>());
  const ultimo = useRef(0);
  const dentro: DesenharDentro = (ctx, k, r, tempo) => {
    const d = celas[k];
    if (!d) return;
    const { criatura: cr, ocupante: o } = d;
    ctx.save();
    ctx.beginPath();
    ctx.rect(r.x, r.y, r.w, r.h);
    ctx.clip();
    if (o.estagio === 'ovo') {
      ctx.translate(r.x + r.w / 2, r.y + r.h / 2);
      ctx.scale(0.4, 0.4);
      desenharOvo(ctx, 0, 0, tempo / 1000);
      ctx.restore();
      return;
    }
    const chave = `${o.estagio}|${JSON.stringify(cr.skills)}`;
    let s = soltas.current.get(cr.id);
    if (!s || s.chave !== chave) {
      const p = paramsDe(cr.genoma, o.estagio, cr.skills);
      s = { chave, c: criarCrawler({ ...p }, TERRARIO.largura / 2, TERRARIO.altura / 2, cr.seed), v: visualDe(cr.genoma, o.estagio, cr.skills), vel: p.velMax };
      soltas.current.set(cr.id, s);
    }
    s.c.params.velMax = s.vel * efeitos(cr.skills).movimento * (o.faminta ? LENTIDAO_FAMINTO : 1);
    const dt = ultimo.current ? Math.min(0.05, Math.max(0, tempo - ultimo.current) / 1000) : 1 / 60;
    passo(s.c, dt, null, TERRARIO);
    const e = r.w / TERRARIO.largura;
    ctx.translate(r.x, r.y + (r.h - TERRARIO.altura * e) / 2);
    ctx.scale(e, e);
    desenharCrawler(ctx, s.c, s.v);
    ctx.restore();
  };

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
      fundo={(ctx, tempo) => { desenharZoo(ctx, mapa, ocupantes, tempo, dentro); ultimo.current = tempo; }}
      aoPisar={(x, y) => { if (naPortaZoo(mapa, x, y)) onSair(); }}
      onEsc={onSair}
      rotulo="Zoo: setas ou WASD andam, Espaço fala com o Tratador e espia as celas, a porta de baixo ou Esc voltam à praça"
      ajuda="←↑↓→ ou WASD: andar · Espaço, Enter ou Z: falar e escolher · a porta de baixo ou Esc: voltar à praça"
      convite="CLIQUE PARA ENTRAR"
    />
  );
}
