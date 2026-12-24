// Escritório › DDA › Lançar no ERP (2026-12-23; Manuscript 01_FIRESTORE/COLECOES/escritorio-dda.md#lançamento). A fila entre a tela e o robô:
// - escritorioDdaLancar (callable, a tela): pedir, aprovar, cancelar e resolver, só quem edita a área Escritório;
// - as rotas da escritorioApi (o robô): GET /lancamentos e POST /lancamentos/{id}, em escritorio.ts.
// escritorio-dda-lancamentos/{id do boleto} e escritorio-dda-robo/lancador só são gravados aqui, em transação; a tela lê ao vivo.
import { HttpsError, onCall } from 'firebase-functions/v2/https';
import * as logger from 'firebase-functions/logger';
import { FieldValue, Timestamp } from 'firebase-admin/firestore';
import { getStorage } from 'firebase-admin/storage';
import { db } from './firebaseAdmin.js';
import { editaArea } from './credenciais.js';
import {
  LancamentoRecusado, STATUS_DO_ROBO, VALIDADE_MS, conferirAntesDeAprovar, montarLancamento, montarNota, notaLivre, parcelasLivres, passoDoRobo, podeAprovar, podeCancelar, podePedir, resolverIncerto,
  type StatusLancamento, type TipoLancamento,
} from './escritorioLancamentoDominio.js';

type AnyRecord = Record<string, any>;
type PessoaRef = { uid: string; nome: string };

export const LANCAMENTOS = 'escritorio-dda-lancamentos';
const ROBO = db.collection('escritorio-dda-robo').doc('lancador');
const hojeEmBrasilia = () => new Date().toLocaleDateString('en-CA', { timeZone: 'America/Sao_Paulo' });
const ms = (v: unknown) => (v instanceof Timestamp ? v.toMillis() : null);

async function lerJson(caminho: string): Promise<AnyRecord | null> {
  const arquivo = getStorage().bucket().file(caminho);
  const [existe] = await arquivo.exists();
  return existe ? JSON.parse((await arquivo.download())[0].toString('utf8')) as AnyRecord : null;
}
const fontesDoStorage = async () => {
  const [retrato, conferencia, lancador] = await Promise.all(['dda', 'conferencia', 'lancador'].map((n) => lerJson(`escritorio/${n}.json`)));
  return { retrato, conferencia, lancador };
};

/** Uma ação da pessoa sobre o lançamento de um boleto. Devolve o status em que ele ficou. */
async function agir(pessoa: PessoaRef, pedido: AnyRecord): Promise<{ status: StatusLancamento; versao: number }> {
  const { acao } = pedido;
  if (!['pedir', 'aprovar', 'cancelar', 'resolver'].includes(acao)) throw new LancamentoRecusado('Ação desconhecida.');
  if (typeof pedido.boleto !== 'string' || !/^[0-9a-f]{16}$/.test(pedido.boleto)) throw new LancamentoRecusado('Boleto inválido.');
  // Pedir e aprovar conferem de novo contra o DDA, a conferência e o lançador de agora: o título ou a nota podem ter aparecido nesse meio-tempo.
  const fontes = acao === 'pedir' || acao === 'aprovar' ? await fontesDoStorage() : null;
  const base = acao !== 'pedir' ? null : pedido.tipo === 'nota' ? montarNota(pedido.boleto, pedido.dados, fontes!, hojeEmBrasilia()) : montarLancamento(pedido.boleto, pedido.dados, fontes!);
  const ref = db.collection(LANCAMENTOS).doc(pedido.boleto);
  const agora = FieldValue.serverTimestamp();
  return db.runTransaction(async (t) => {
    const [atualSnap, robo] = await t.getAll(ref, ROBO);
    const atual = atualSnap.data();
    const status = atual?.status as StatusLancamento | undefined;
    const versao = Number(atual?.versao ?? 0);
    if (acao === 'pedir') {
      podePedir(status);
      if (base!.tipo === 'nota') {
        const outros = async (campo: string, valor: string) => (await t.get(db.collection(LANCAMENTOS).where(campo, '==', valor))).docs.filter((d) => d.id !== ref.id).map((d) => d.data());
        notaLivre(await outros('dados.nota.id', base!.dados.nota.id));
        parcelasLivres(base!.dados.parcelas, await outros('documento', base!.documento));
      }
      t.set(ref, {
        ...base!, status: 'pedido', versao: versao + 1, simulacao: null, simuladoEm: null, titulo: null, mensagem: '',
        pedidoPor: pessoa, pedidoEm: agora, aprovadoPor: null, aprovadoEm: null, atualizadoEm: agora,
      });
      return { status: 'pedido' as const, versao: versao + 1 };
    }
    if (acao === 'aprovar') {
      conferirAntesDeAprovar(atual, ref.id, fontes!);
      podeAprovar(atual, pedido.versao, ms(atual?.simuladoEm), Date.now(), robo.data());
      t.update(ref, { status: 'aprovado', aprovadoPor: pessoa, aprovadoEm: agora, atualizadoEm: agora });
      return { status: 'aprovado' as const, versao };
    }
    if (acao === 'cancelar') {
      podeCancelar(status);
      t.update(ref, { status: 'cancelado', mensagem: `Cancelado por ${pessoa.nome}.`.slice(0, 300), atualizadoEm: agora });
      return { status: 'cancelado' as const, versao };
    }
    const fim = resolverIncerto(status, pedido.titulo ?? null);
    t.update(ref, { ...fim, mensagem: `Conferido no ERP por ${pessoa.nome}.`.slice(0, 300), atualizadoEm: agora });
    return { status: fim.status, versao };
  });
}

export const escritorioDdaLancar = onCall({ region: 'southamerica-east1', timeoutSeconds: 60, memory: '256MiB' }, async (request) => {
  const uid = request.auth?.uid;
  if (!uid) throw new HttpsError('unauthenticated', 'Autenticação obrigatória.');
  const funcionario = (await db.collection('funcionarios').doc(uid).get()).data();
  if (!editaArea(funcionario, 'escritorio')) throw new HttpsError('permission-denied', 'Acesso não autorizado.');
  const pedido = (request.data ?? {}) as AnyRecord;
  try {
    const r = await agir({ uid, nome: String(funcionario.nome ?? '').slice(0, 200) }, pedido);
    logger.info('escritorio-lancar', { uid, acao: pedido.acao, boleto: pedido.boleto, ...r });
    return r;
  } catch (e) {
    if (e instanceof LancamentoRecusado) throw new HttpsError('failed-precondition', e.message);
    throw e;
  }
});

// ---------------------------------------------------------------- o robô (rotas da escritorioApi)

const iso = (v: unknown) => (v instanceof Timestamp ? v.toDate().toISOString() : null);

/** GET /lancamentos?grava=0|titulo|titulo,nota: a fila, e o sinal de vida do robô. A aprovação de mais de um dia vira erro, sem chegar a ele. */
export async function filaDoRobo(tipos: TipoLancamento[], pessoa: PessoaRef) {
  await ROBO.set({ grava: tipos.length > 0, tipos, vistoEm: FieldValue.serverTimestamp(), pessoa });
  const s = await db.collection(LANCAMENTOS).where('status', 'in', [...STATUS_DO_ROBO]).get();
  const lancamentos: AnyRecord[] = [];
  for (const d of s.docs) {
    const l = d.data();
    if (l.status === 'aprovado' && Date.now() - (ms(l.aprovadoEm) ?? 0) > VALIDADE_MS) {
      await db.runTransaction(async (t) => {
        if ((await t.get(d.ref)).get('status') === 'aprovado') t.update(d.ref, { status: 'erro', mensagem: 'A aprovação passou de um dia sem o robô gravar. Peça de novo.', atualizadoEm: FieldValue.serverTimestamp() });
      });
      continue;
    }
    const { status, versao, tipo, empresa, fornecedor, valor, vencimento, dados } = l;
    lancamentos.push({ id: d.id, status, versao, tipo, empresa, fornecedor, valor, vencimento, dados, pedidoEm: iso(l.pedidoEm), atualizadoEm: iso(l.atualizadoEm) });
  }
  lancamentos.sort((a, b) => String(a.pedidoEm).localeCompare(String(b.pedidoEm)));
  return { ok: true, lancamentos };
}

/** POST /lancamentos/{id}: o robô avança um lançamento, em transação. null = não existe. */
export async function avancarLancamento(id: string, corpo: unknown): Promise<{ ok: true; status: StatusLancamento } | null> {
  if (!/^[0-9a-f]{16}$/.test(id)) return null;
  const ref = db.collection(LANCAMENTOS).doc(id);
  return db.runTransaction(async (t) => {
    const atual = (await t.get(ref)).data();
    if (!atual) return null;
    const passo = passoDoRobo(atual, corpo, ms(atual.aprovadoEm), Date.now());
    const agora = FieldValue.serverTimestamp();
    t.update(ref, { ...passo, ...(passo.status === 'simulado' ? { simuladoEm: agora } : {}), mensagem: 'mensagem' in passo ? passo.mensagem : '', atualizadoEm: agora });
    return { ok: true as const, status: passo.status };
  });
}
