import { useEffect, useMemo, useState } from 'react';
import { doc, onSnapshot } from 'firebase/firestore';
import { connectFunctionsEmulator, httpsCallable } from 'firebase/functions';
import { db, functions } from '../../../firebase';
import { defDoCatalogo, type DefCadastro } from './cadastroSimples';

// Catálogos reais do ERP (erp-catalogos/{catálogo}, The Manuscript 01_FIRESTORE/COLECOES/erp-catalogos.md): a consulta e a ficha
// de /erp/cad/:cadastro leem o documento inteiro (uma leitura, e as mudanças chegam sozinhas) e gravam pela Function
// erpCatalogoGravar, porque as Rules não deixam o cliente gravar. Os cadastros sem `real` continuam em demonstração.
if (import.meta.env.VITE_USE_FIREBASE_EMULATORS === 'true') {
  try { connectFunctionsEmulator(functions, '127.0.0.1', 5001); } catch { /* já conectado */ }
}

export type EstadoCatalogo = { def: DefCadastro; carregando: boolean; erro: string };

/** A definição com os registros do catálogo real (ou a própria definição, se é demonstração). */
export function useCadastro(def: DefCadastro | null): EstadoCatalogo | null {
  const real = def?.real;
  const [estado, setEstado] = useState<{ catalogo: string; itens: unknown; erro: string } | null>(null);
  useEffect(() => {
    if (!real) return undefined;
    return onSnapshot(doc(db, 'erp-catalogos', real.catalogo),
      (snap) => setEstado({ catalogo: real.catalogo, itens: snap.get('itens'), erro: '' }),
      (e) => setEstado({ catalogo: real.catalogo, itens: [], erro: e.code === 'permission-denied' ? 'Sem acesso a este cadastro.' : 'Não foi possível ler o cadastro.' }));
  }, [real]);
  const atual = real && estado?.catalogo === real.catalogo ? estado : null;
  const montada = useMemo(() => (def && real ? defDoCatalogo(def, atual?.itens) : def), [def, real, atual]);
  if (!def || !montada) return null;
  if (!real) return { def, carregando: false, erro: '' };
  return { def: montada, carregando: !atual, erro: atual?.erro ?? '' };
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

export async function gravarItemCatalogo(catalogo: string, novo: boolean, item: Record<string, string>) {
  const r = await httpsCallable<{ catalogo: string; novo: boolean; item: Record<string, string> }, { item: Record<string, string> }>(
    functions, 'erpCatalogoGravar')({ catalogo, novo, item });
  return r.data.item;
}

/** A mensagem da Function para a ficha (as de conferência vêm prontas). */
export function mensagemDoErro(e: unknown): string {
  const erro = e as { code?: string; message?: string };
  if (erro?.code === 'functions/permission-denied') return 'Sem permissão para gravar este cadastro.';
  if (['functions/invalid-argument', 'functions/already-exists', 'functions/not-found'].includes(erro?.code ?? '')) return erro.message ?? 'Não foi possível gravar.';
  return 'Não foi possível gravar. Tente de novo.';
}
