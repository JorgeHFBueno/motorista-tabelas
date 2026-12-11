import { HttpsError, onCall } from 'firebase-functions/v2/https';
import { db } from './firebaseAdmin.js';
import { veArea } from './credenciais.js';
import { erpToken, queryErp } from './vehicleReport.js';

// Máquinas do almoxarifado vindas do ERP (Elevor), para /almoxarifado/maquinas (2026-12-11; consultas cadastradas pelo
// Samuel). Contrato: The Manuscript, 03_APLICACAO_WEB/19_ALMOXARIFADO.md#almoxarifadomaquinas e
// 02_APIS_FUNCTIONS/01_FUNCTIONS_VIGENTES.md.
// - `acao: 'lista'`: as máquinas (Query 113, CentroCusto 8: no Elevor cada máquina é um subcentro do centro MAQUINAS) e as
//   pessoas (Query 114: quem tem a marca Funcionário mais quem retirou material pela natureza 22 nos últimos 12 meses);
// - `acao: 'gastos'` com `subcentro`: as notas da máquina (Query 54, CentroCusto 8, SubCentro, desde 2000-01-01).
// Os IDs das consultas são fixos aqui, nunca vêm do cliente. Datas nos parâmetros com espaço, nunca com "T".
type AnyRecord = Record<string, unknown>;

export const CENTRO_MAQUINAS = '8';
export const QUERY_MAQUINAS = 113;
export const QUERY_PESSOAS = 114;
export const QUERY_GASTOS = 54;
export const GASTOS_DESDE = '2000-01-01 00:00:00';
/** A tela fica aberta no almoxarifado: só a primeira chamada da janela consulta o ERP. Item novo aparece em até 10 minutos. */
export const CACHE_ERP_MS = 10 * 60 * 1000;

export type MaquinaErp = {
  codigo: string;
  nome: string;
  /** situacao_subcentro do Elevor (0 = ativo). */
  situacao: number | null;
  situacaoVinculo: number | null;
  centroCusto: string;
  centrosLigados: string;
  ultimaAlteracao: string | null;
  aquisicao: { data: string | null; empresa: string | null; nota: string | null; fornecedor: string | null; valor: number | null };
  notas: { quantidade: number; primeira: string | null; ultima: string | null; gasto: number };
};
export type PessoaErp = { id: string; nome: string; funcionario: boolean; ativo: boolean; notasAlmox12m: number; ultimaNotaAlmox: string | null };
export type GastoErp = {
  data: string | null; empresa: string; conta: string; contaDescricao: string; natureza: string; numeroNota: string; fornecedor: string;
  /** valor_resultado: negativo na DESPESA. */
  valor: number;
};

const texto = (v: unknown) => (v === null || v === undefined ? '' : String(v).trim().replace(/\s+/g, ' '));
const opcional = (v: unknown) => texto(v) || null;
const inteiro = (v: unknown): number | null => (v === null || v === undefined || v === '' || !Number.isFinite(Number(v)) ? null : Math.trunc(Number(v)));
const valor = (v: unknown): number | null => {
  if (v === null || v === undefined || v === '') return null;
  const n = typeof v === 'number' ? v : Number(String(v).replace(',', '.'));
  return Number.isFinite(n) ? Math.round(n * 100) / 100 : null;
};
/** "2026-08-21T14:14:10" → "2026-08-21T14:14"; "2026-09-30T00:00:00" (só dia) → "2026-09-30". */
export function dataDoErp(v: unknown): string | null {
  const m = /^(\d{4}-\d{2}-\d{2})(?:[T ](\d{2}:\d{2}))?/.exec(texto(v));
  if (!m) return null;
  return m[2] && m[2] !== '00:00' ? `${m[1]}T${m[2]}` : m[1];
}

export function maquinaDoErp(l: AnyRecord): MaquinaErp | null {
  const codigo = inteiro(l.cod_subcentro);
  if (codigo === null) return null;
  return {
    codigo: String(codigo),
    nome: texto(l.descricao) || `Subcentro ${codigo}`,
    situacao: inteiro(l.situacao_subcentro),
    situacaoVinculo: inteiro(l.situacao_vinculo),
    centroCusto: [texto(l.cod_centro_custo), texto(l.centro_custo)].filter(Boolean).join(' - '),
    centrosLigados: texto(l.centros_ligados),
    ultimaAlteracao: dataDoErp(l.ultima_alteracao),
    aquisicao: {
      data: dataDoErp(l.data_aquisicao), empresa: opcional(l.cod_empresa_aquisicao), nota: opcional(l.numero_nota_aquisicao),
      fornecedor: opcional(l.fornecedor_aquisicao), valor: valor(l.valor_aquisicao),
    },
    notas: { quantidade: inteiro(l.qtd_notas) ?? 0, primeira: dataDoErp(l.primeira_nota), ultima: dataDoErp(l.ultima_nota), gasto: valor(l.gasto_notas) ?? 0 },
  };
}

export function pessoaDoErp(l: AnyRecord): PessoaErp | null {
  const id = inteiro(l.cod_pessoa);
  const nome = texto(l.nome) || texto(l.fantasia);
  if (id === null || !nome) return null;
  return {
    id: String(id), nome, funcionario: inteiro(l.funcionario) === 1, ativo: inteiro(l.ativo) === 1,
    notasAlmox12m: inteiro(l.notas_almox_12m) ?? 0, ultimaNotaAlmox: dataDoErp(l.ultima_nota_almox),
  };
}

export function gastoDoErp(l: AnyRecord): GastoErp {
  return {
    data: dataDoErp(l.data), empresa: texto(l.empresa), conta: texto(l.conta), contaDescricao: texto(l.conta_descricao),
    natureza: texto(l.natureza).toUpperCase(), numeroNota: texto(l.numero_nota), fornecedor: texto(l.fornecedor),
    valor: valor(l.valor_resultado) ?? 0,
  };
}

const porNome = (a: { nome: string }, b: { nome: string }) => a.nome.localeCompare(b.nome, 'pt-BR');

/** Hoje em Brasília (UTC-3, sem horário de verão), como "AAAA-MM-DD 23:59:59". */
export const fimDeHojeBrasilia = (agora: number) => `${new Date(agora - 3 * 3600e3).toISOString().slice(0, 10)} 23:59:59`;

export interface AlmoxarifadoMaquinasStore {
  getEmployee(uid: string): Promise<AnyRecord | undefined>;
  consultar(queryId: number, parametros: Record<string, string>): Promise<AnyRecord[]>;
}

export function createAlmoxarifadoMaquinasService(store: AlmoxarifadoMaquinasStore, agora: () => number = Date.now) {
  const cache = new Map<string, { ate: number; valor: Promise<unknown> }>();
  function emCache<T>(chave: string, carregar: () => Promise<T>): Promise<T> {
    let atual = cache.get(chave);
    if (!atual || atual.ate <= agora()) {
      const valorAtual = carregar();
      const entrada = { ate: agora() + CACHE_ERP_MS, valor: valorAtual as Promise<unknown> };
      atual = entrada;
      cache.set(chave, entrada);
      valorAtual.catch(() => { if (cache.get(chave) === entrada) cache.delete(chave); });
    }
    return atual.valor as Promise<T>;
  }

  return async (uid: string | undefined, data?: unknown) => {
    if (!uid) throw new HttpsError('unauthenticated', 'Autenticação obrigatória.');
    const pedido = (data ?? {}) as AnyRecord;
    const acao = pedido.acao ?? 'lista';
    if (acao !== 'lista' && acao !== 'gastos') throw new HttpsError('invalid-argument', 'Ação desconhecida.');
    const subcentro = acao === 'gastos' ? String(pedido.subcentro ?? '') : '';
    if (acao === 'gastos' && !/^\d{1,9}$/.test(subcentro)) throw new HttpsError('invalid-argument', 'Subcentro inválido.');
    if (!veArea(await store.getEmployee(uid), 'almoxarifado')) throw new HttpsError('permission-denied', 'Acesso não autorizado.');

    if (acao === 'gastos') {
      const gastos = await emCache(`gastos:${subcentro}`, async () =>
        (await store.consultar(QUERY_GASTOS, { CentroCusto: CENTRO_MAQUINAS, SubCentro: subcentro, DataInicial: GASTOS_DESDE, DataFinal: fimDeHojeBrasilia(agora()) }))
          .map(gastoDoErp).sort((a, b) => (b.data ?? '').localeCompare(a.data ?? '')));
      return { gastos };
    }
    const [maquinas, pessoas] = await Promise.all([
      emCache('maquinas', async () => (await store.consultar(QUERY_MAQUINAS, { CentroCusto: CENTRO_MAQUINAS }))
        .map(maquinaDoErp).filter((m): m is MaquinaErp => m !== null).sort(porNome)),
      emCache('pessoas', async () => (await store.consultar(QUERY_PESSOAS, {}))
        .map(pessoaDoErp).filter((p): p is PessoaErp => p !== null).sort(porNome)),
    ]);
    return { maquinas, pessoas };
  };
}

const service = createAlmoxarifadoMaquinasService({
  async getEmployee(uid) {
    const snapshot = await db.collection('funcionarios').doc(uid).get();
    return snapshot.exists ? snapshot.data() : undefined;
  },
  async consultar(queryId, parametros) {
    return await queryErp(queryId, parametros, erpToken.value()) as AnyRecord[];
  },
});

export const almoxarifadoMaquinasErp = onCall({ region: 'southamerica-east1', secrets: [erpToken], timeoutSeconds: 60 },
  (request) => service(request.auth?.uid, request.data));
