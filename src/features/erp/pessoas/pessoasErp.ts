import { useEffect, useMemo, useState } from 'react';
import { doc, onSnapshot } from 'firebase/firestore';
import { httpsCallable } from 'firebase/functions';
import { db, functions } from '../../../firebase';
import { useItensCatalogo } from '../cadastros/catalogosErp';
import { PARTES_INDICE_PESSOAS, type CampoSensivel, type ContaPessoa, type EntradaPessoa, type PessoaErp } from './pessoasRegras';

export type SensiveisPessoa = Partial<Record<CampoSensivel, string>> & { dadosBancarios?: ContaPessoa[] };

// Pessoas do ERP com dados reais (2026-12-08; The Manuscript, 01_FIRESTORE/COLECOES/erp-pessoas.md): a consulta de /erp/pessoas lê só
// o índice compacto (erp-indices/pessoas-0..1, 2 leituras) e filtra no navegador; a ficha lê a pessoa (1 leitura) e as cidades
// (erp-catalogos/cidades, 1 leitura) e grava pela Function erpPessoaGravar. RG e nascimento vão cifrados pela mesma Function e só
// aparecem pela erpPessoaRevelar (adm2; quem viu fica registrado). As regras puras ficam em pessoasRegras.ts.

/** O índice inteiro (as 2 partes, acompanhadas). */
export function useIndicePessoas(): { entradas: EntradaPessoa[]; carregando: boolean; erro: string } {
  const [partes, setPartes] = useState<Record<number, EntradaPessoa[]>>({});
  const [erro, setErro] = useState('');
  useEffect(() => {
    const parar = Array.from({ length: PARTES_INDICE_PESSOAS }, (_, n) => onSnapshot(doc(db, 'erp-indices', `pessoas-${n}`), (snap) => {
      const itens = snap.get('itens');
      setPartes((p) => ({ ...p, [n]: Array.isArray(itens) ? (itens as EntradaPessoa[]) : [] }));
    }, (e) => setErro(e.code === 'permission-denied' ? 'Sem acesso às pessoas.' : 'Não foi possível ler as pessoas.')));
    return () => parar.forEach((f) => f());
  }, []);
  const carregando = !erro && Object.keys(partes).length < PARTES_INDICE_PESSOAS;
  return { entradas: carregando ? [] : Object.values(partes).flat(), carregando, erro };
}

/** Uma pessoa (null na nova). */
export function usePessoaErp(codigo: string | null): { pessoa: PessoaErp | null; carregando: boolean; erro: string } {
  const [estado, setEstado] = useState<{ codigo: string; pessoa: PessoaErp | null; erro: string } | null>(null);
  useEffect(() => {
    if (!codigo) return undefined;
    return onSnapshot(doc(db, 'erp-pessoas', codigo), (snap) => setEstado({ codigo, pessoa: snap.exists() ? (snap.data() as PessoaErp) : null, erro: '' }),
      (e) => setEstado({ codigo, pessoa: null, erro: e.code === 'permission-denied' ? 'Sem acesso às pessoas.' : 'Não foi possível ler a pessoa.' }));
  }, [codigo]);
  if (!codigo) return { pessoa: null, carregando: false, erro: '' };
  const atual = estado?.codigo === codigo ? estado : null;
  return { pessoa: atual?.pessoa ?? null, carregando: !atual, erro: atual?.erro ?? '' };
}

export type Cidade = { codigo: string; nome: string; uf: string };

/** As cidades (o catálogo inteiro, 1 leitura), pelo código. */
export function useCidades(): { cidades: Map<string, Cidade>; carregando: boolean; erro: string } {
  const { itens, carregando, erro } = useItensCatalogo('cidades');
  const cidades = useMemo(() => new Map(itens.map((c) => [c.codigo, { codigo: c.codigo, nome: c.nome, uf: c.uf }])), [itens]);
  return { cidades, carregando, erro };
}

export async function gravarPessoa(codigo: string | null, pessoa: Record<string, unknown>, sensiveis: SensiveisPessoa = {}):
  Promise<{ codigo: string; aviso: string }> {
  const r = await httpsCallable<{ codigo: string | null; pessoa: Record<string, unknown>; sensiveis: SensiveisPessoa }, { codigo: string; aviso: string }>(
    functions, 'erpPessoaGravar')({ codigo, pessoa, sensiveis });
  return r.data;
}

/** O valor de um dado sensível da pessoa ('' quando não informado); a Function registra quem viu. */
export async function revelarDado(codigo: string, campo: CampoSensivel): Promise<string> {
  const r = await httpsCallable<{ codigo: string; campo: CampoSensivel }, { valor: string }>(functions, 'erpPessoaRevelar')({ codigo, campo });
  return String(r.data.valor ?? '');
}

/** As contas da pessoa ([] quando não informadas); a Function registra quem viu. */
export async function revelarContas(codigo: string): Promise<ContaPessoa[]> {
  const r = await httpsCallable<{ codigo: string; campo: 'dadosBancarios' }, { valor: ContaPessoa[] }>(functions, 'erpPessoaRevelar')({ codigo, campo: 'dadosBancarios' });
  return Array.isArray(r.data.valor) ? r.data.valor : [];
}
