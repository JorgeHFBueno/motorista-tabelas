import { useEffect, useMemo, useState } from 'react';
import { doc, onSnapshot } from 'firebase/firestore';
import { connectFunctionsEmulator, httpsCallable } from 'firebase/functions';
import { db, functions } from '../../../firebase';
import { catalogosDaDefinicao, defDoCatalogo, type DefCadastro } from './cadastroSimples';

// Catálogos reais do ERP (erp-catalogos/{catálogo}, The Manuscript 01_FIRESTORE/COLECOES/erp-catalogos.md): a consulta e a ficha
// de /erp/cad/:cadastro leem o documento inteiro (uma leitura, e as mudanças chegam sozinhas) e gravam pela Function
// erpCatalogoGravar, porque as Rules não deixam o cliente gravar. Os cadastros sem `real` continuam em demonstração.
if (import.meta.env.VITE_USE_FIREBASE_EMULATORS === 'true') {
  try { connectFunctionsEmulator(functions, '127.0.0.1', 5001); } catch { /* já conectado */ }
}

export type EstadoCatalogo = { def: DefCadastro; carregando: boolean; erro: string };

/**
 * A definição com os registros do catálogo real (ou a própria definição, se é demonstração). Lê também os catálogos de onde vêm as
 * opções da ficha (`deOutros`: uma leitura por catálogo).
 */
export function useCadastro(def: DefCadastro | null): EstadoCatalogo | null {
  const real = def?.real;
  const nomes = useMemo(() => (def ? catalogosDaDefinicao(def) : []), [def]);
  const [estado, setEstado] = useState<{ chave: string; lidos: Record<string, unknown>; erro: string } | null>(null);
  const chave = nomes.join('|');
  useEffect(() => {
    if (!nomes.length) return undefined;
    const lidos: Record<string, unknown> = {};
    const paradas = nomes.map((nome) => onSnapshot(doc(db, 'erp-catalogos', nome),
      (snap) => { lidos[nome] = snap.get('itens') ?? []; setEstado({ chave, lidos: { ...lidos }, erro: '' }); },
      (e) => setEstado({ chave, lidos: {}, erro: e.code === 'permission-denied' ? 'Sem acesso a este cadastro.' : 'Não foi possível ler o cadastro.' })));
    return () => paradas.forEach((parar) => parar());
  }, [nomes, chave]);
  const atual = real && estado?.chave === chave ? estado : null;
  const completo = Boolean(atual && (atual.erro || nomes.every((n) => n in atual.lidos)));
  const montada = useMemo(() => (def && real ? defDoCatalogo(def, atual?.lidos[real.catalogo], atual?.lidos) : def), [def, real, atual]);
  if (!def || !montada) return null;
  if (!real) return { def, carregando: false, erro: '' };
  return { def: montada, carregando: !completo, erro: atual?.erro ?? '' };
}

/** Os itens de um catálogo (texto), para as fichas que escolhem dele (Produtos: grupos, marcas e unidades). */
export function useItensCatalogo(catalogo: string): { itens: Array<Record<string, string>>; carregando: boolean; erro: string } {
  const [estado, setEstado] = useState<{ catalogo: string; itens: Array<Record<string, string>>; erro: string } | null>(null);
  useEffect(() => onSnapshot(doc(db, 'erp-catalogos', catalogo), (snap) => {
    const lidos = snap.get('itens');
    const itens = (Array.isArray(lidos) ? lidos : []).filter((i) => i && typeof i === 'object')
      .map((i: Record<string, unknown>) => Object.fromEntries(Object.entries(i).map(([k, v]) => [k, String(v ?? '')])));
    setEstado({ catalogo, itens, erro: '' });
  }, (e) => setEstado({ catalogo, itens: [], erro: e.code === 'permission-denied' ? 'Sem acesso ao catálogo.' : 'Não foi possível ler o catálogo.' })), [catalogo]);
  const atual = estado?.catalogo === catalogo ? estado : null;
  return { itens: atual?.itens ?? [], carregando: !atual, erro: atual?.erro ?? '' };
}

/** Os itens de vários catálogos (texto), pelo nome, acompanhados: os filtros dos relatórios com dados reais. */
export function useCatalogos(nomes: string[]): Record<string, Array<Record<string, string>>> {
  const chave = nomes.join('|');
  const [lidos, setLidos] = useState<Record<string, Array<Record<string, string>>>>({});
  useEffect(() => {
    const paradas = (chave ? chave.split('|') : []).map((nome) => onSnapshot(doc(db, 'erp-catalogos', nome), (snap) => {
      const itens = snap.get('itens');
      setLidos((x) => ({ ...x, [nome]: (Array.isArray(itens) ? itens : []).filter((i) => i && typeof i === 'object')
        .map((i: Record<string, unknown>) => Object.fromEntries(Object.entries(i).map(([k, v]) => [k, String(v ?? '')]))) }));
    }, () => setLidos((x) => ({ ...x, [nome]: [] }))));
    return () => paradas.forEach((p) => p());
  }, [chave]);
  return lidos;
}

export async function gravarItemCatalogo(catalogo: string, novo: boolean, item: Record<string, string>) {
  const r = await httpsCallable<{ catalogo: string; novo: boolean; item: Record<string, string> }, { item: Record<string, string> }>(
    functions, 'erpCatalogoGravar')({ catalogo, novo, item });
  return r.data.item;
}

/** Exclui um item do catálogo (a Function recusa o que está em uso; procurar nos lançamentos pode demorar). */
export async function excluirItemCatalogo(catalogo: string, chave: string) {
  await httpsCallable<{ catalogo: string; excluir: string }, { item: Record<string, string> }>(functions, 'erpCatalogoGravar', { timeout: 180_000 })({ catalogo, excluir: chave });
}

/** A mensagem da Function para a ficha (as de conferência vêm prontas). */
export function mensagemDoErro(e: unknown): string {
  const erro = e as { code?: string; message?: string };
  if (erro?.code === 'functions/permission-denied') return 'Sem permissão para gravar este cadastro.';
  if (['functions/invalid-argument', 'functions/already-exists', 'functions/not-found', 'functions/failed-precondition'].includes(erro?.code ?? '')) return erro.message ?? 'Não foi possível gravar.';
  return 'Não foi possível gravar. Tente de novo.';
}
