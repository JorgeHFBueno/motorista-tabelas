import { useEffect, useRef, useState } from 'react';
import type { Objetivo } from './projetosDominio';
import './sumario-objetivos.css';

/**
 * Sumário dos Objetivos (pedido do responsável, 2026-12-02), em /gestao/projetos (Cronograma, Lista e Edição): uma faixa que gruda
 * no topo enquanto a página rola, com um botão por Objetivo na tela. O clique leva ao Objetivo; o botão do Objetivo que
 * está passando fica marcado (e visível na faixa, quando ela não cabe na largura). O id de cada seção de Objetivo é
 * `${prefixo}${numero}`.
 */
export function SumarioObjetivos({ objetivos, prefixo }: { objetivos: readonly Objetivo[]; prefixo: string }) {
  const nav = useRef<HTMLElement>(null);
  const [ativo, setAtivo] = useState<number | null>(null);

  // O ativo é o último Objetivo cujo título já passou por baixo da faixa.
  useEffect(() => {
    const medir = () => {
      const limite = (nav.current?.getBoundingClientRect().bottom ?? 0) + 24;
      let atual: number | null = objetivos[0]?.numero ?? null;
      for (const o of objetivos) {
        const secao = document.getElementById(`${prefixo}${o.numero}`);
        if (secao && secao.getBoundingClientRect().top <= limite) atual = o.numero;
      }
      setAtivo(atual);
    };
    medir();
    window.addEventListener('scroll', medir, { passive: true });
    window.addEventListener('resize', medir);
    return () => { window.removeEventListener('scroll', medir); window.removeEventListener('resize', medir); };
  }, [objetivos, prefixo]);

  // Mantém o botão ativo à vista dentro da faixa (rolagem só na horizontal, sem mexer na página).
  useEffect(() => {
    const faixa = nav.current?.querySelector<HTMLElement>('.gp-sumario-lista');
    const botao = faixa?.querySelector<HTMLElement>('.is-ativo');
    if (!faixa || !botao) return;
    const esquerda = botao.offsetLeft - faixa.offsetLeft;
    if (esquerda < faixa.scrollLeft || esquerda + botao.offsetWidth > faixa.scrollLeft + faixa.clientWidth) {
      faixa.scrollTo({ left: esquerda - 12, behavior: 'smooth' });
    }
  }, [ativo]);

  const irPara = (numero: number) => {
    const secao = document.getElementById(`${prefixo}${numero}`);
    if (!secao) return;
    const altura = nav.current?.getBoundingClientRect().height ?? 0;
    window.scrollTo({ top: secao.getBoundingClientRect().top + window.scrollY - altura - 8, behavior: 'smooth' });
  };

  if (objetivos.length < 2) return null;
  return (
    <nav ref={nav} className="gp-sumario" aria-label="Ir para o Objetivo">
      <span className="gp-sumario-rotulo">Objetivos</span>
      <div className="gp-sumario-lista">
        {objetivos.map((o) => (
          <button key={o.numero} type="button" className={o.numero === ativo ? 'is-ativo' : ''} aria-current={o.numero === ativo ? 'true' : undefined}
            title={`Objetivo ${o.numero}: ${o.titulo}`} onClick={() => irPara(o.numero)}>
            <strong>{o.numero}</strong><span>{o.titulo}</span>
          </button>
        ))}
      </div>
    </nav>
  );
}
