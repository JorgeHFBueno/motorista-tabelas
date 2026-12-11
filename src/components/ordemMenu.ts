import { useCallback, useState } from 'react';
import { menuPrincipal } from './menuPrincipal';

// Order of the areas that each person sets by dragging, on the Home and in the side menu (the same order in both).
// It lives only in this browser (localStorage): without it, or in another browser, the default order of menuPrincipal applies.
const CHAVE = 'ledur:ordem-menu';
const PADRAO = menuPrincipal.map((item) => item.label);

// Groups renamed after people saved an order: the old name keeps its place under the new one (Cadastros → Gerencial, 2026-12-11).
export const RENOMEADOS: Record<string, string> = { Cadastros: 'Gerencial' };

// The saved order without unknown or repeated names; an area missing from it (a new one) goes to its default position.
export function mesclarOrdem(padrao: string[], salva: unknown): string[] {
  const lista = Array.isArray(salva) ? salva.filter((l): l is string => typeof l === 'string').map((l) => RENOMEADOS[l] ?? l) : [];
  const ordem = lista.filter((l, i) => padrao.includes(l) && lista.indexOf(l) === i);
  padrao.forEach((l, i) => { if (!ordem.includes(l)) ordem.splice(Math.min(i, ordem.length), 0, l); });
  return ordem;
}

// Dropping "de" on "para" puts it in that place; the others between them move one step.
export function moverNaOrdem(ordem: string[], de: string, para: string): string[] {
  const i = ordem.indexOf(de);
  const j = ordem.indexOf(para);
  if (i < 0 || j < 0 || i === j) return ordem;
  const nova = [...ordem];
  nova.splice(i, 1);
  nova.splice(j, 0, de);
  return nova;
}

const ler = () => {
  try { return mesclarOrdem(PADRAO, JSON.parse(localStorage.getItem(CHAVE) ?? 'null')); } catch { return PADRAO; }
};

export function useOrdemMenu() {
  const [ordem, setOrdem] = useState(ler);
  const ordenar = useCallback(<T extends { label: string }>(itens: T[]) =>
    [...itens].sort((a, b) => ordem.indexOf(a.label) - ordem.indexOf(b.label)), [ordem]);
  const mover = useCallback((de: string, para: string) => {
    setOrdem((atual) => {
      const nova = moverNaOrdem(atual, de, para);
      try { localStorage.setItem(CHAVE, JSON.stringify(nova)); } catch { /* without localStorage, it lasts only on this page */ }
      return nova;
    });
  }, []);
  // Back to the default order: the saved one is erased, so a new default (or a new area) applies right away.
  const restaurar = useCallback(() => {
    try { localStorage.removeItem(CHAVE); } catch { /* nothing saved to erase */ }
    setOrdem(PADRAO);
  }, []);
  const personalizada = ordem.some((label, i) => label !== PADRAO[i]);
  return { ordenar, mover, restaurar, personalizada };
}
