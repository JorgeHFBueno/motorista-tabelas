// Marcação por página (piloto de 2026-12-08): no painel de Avisos, "Marcar alguém nesta página". marcacaoPessoas lista
// quem pode ser marcado (a tela de quem não lê funcionarios não monta a lista); marcacaoCriar grava a marcação
// (marcacoes/{id}) e o aviso de cada marcado (avisos/{uid}/itens), num lote só; o push sai pela avisosPush. A abertura
// (abertoEm) é gravada pela tela de quem foi marcado, pelas Rules. Regras: marcacoesDominio.ts.
// Versão 2 (UpDog, 2026-12-08): a marcação é uma tarefa com conversa. marcacaoResponder grava a mensagem
// (marcacoes/{id}/mensagens), marca mais gente e troca o aviso de cada participante pelo da última mensagem (um aviso
// por tarefa e pessoa, novo a cada vez, para sair o push); marcacaoConcluir, só de quem iniciou, fecha a conversa.
// Quem vê (2026-12-09): a tarefa pode ficar visível a todos com acesso à página ou a quem tem certas áreas; quem a vê
// responde e entra na conversa; marcacaoTarefasDaPagina lista as tarefas da página que a pessoa vê ("Tarefas da página").
// Cada participante escolhe receber o aviso de toda resposta ou só quando é marcado (notificar.{uid}, pelas Rules).
// Contrato: The Manuscript, 01_FIRESTORE/COLECOES/marcacoes.md, avisos.md e 02_APIS_FUNCTIONS/01_FUNCTIONS_VIGENTES.md.
import { HttpsError, onCall } from 'firebase-functions/v2/https';
import * as logger from 'firebase-functions/logger';
import { FieldValue, type DocumentData, type Transaction } from 'firebase-admin/firestore';
import { db } from './firebaseAdmin.js';
import { comGrupo } from './avisosGrupo.js';
import {
  avisadosDaResposta, avisoDeConclusao, avisoDeMarcacao, avisoDeResposta, caminhoDe, estaAberta, idAvisoConversa, idAvisoMarcacao,
  lerPedido, lerResposta, nomeDe, participantesDe, usaWeb, veTarefaPelaArea,
} from './marcacoesDominio.js';

const REGIAO = 'southamerica-east1';

async function quemMarca(uid: string | undefined) {
  if (!uid) throw new HttpsError('unauthenticated', 'Autenticação obrigatória.');
  const eu = (await db.collection('funcionarios').doc(uid).get()).data();
  if (!usaWeb(eu)) throw new HttpsError('permission-denied', 'Acesso não autorizado.');
  return { uid, nome: nomeDe(eu, uid), funcionario: eu };
}

const itens = (uid: string) => db.collection('avisos').doc(uid).collection('itens');

/** Quem usa a WEB (ativo, com adm2 ou alguma área), menos quem pede, por nome: só uid e nome. */
export const marcacaoPessoas = onCall({ region: REGIAO }, async req => {
  const eu = await quemMarca(req.auth?.uid);
  const snap = await db.collection('funcionarios').where('ativo', '==', true).get();
  return snap.docs
    .filter(d => d.id !== eu.uid && usaWeb(d.data()))
    .map(d => ({ uid: d.id, nome: nomeDe(d.data(), d.id) }))
    .sort((a, b) => a.nome.localeCompare(b.nome, 'pt-BR'));
});

/** { para: uid[], rota, titulo, campo?, mensagem, origem?, visibilidade?, areas?, areasPagina? }: grava a marcação e avisa quem usa a WEB entre os marcados. */
export const marcacaoCriar = onCall({ region: REGIAO }, async req => {
  const eu = await quemMarca(req.auth?.uid);
  const pedido = lerPedido(req.data, eu.uid);
  if (typeof pedido === 'string') throw new HttpsError('invalid-argument', pedido);

  const snaps = await db.getAll(...pedido.para.map(u => db.collection('funcionarios').doc(u)));
  const para = snaps.filter(s => usaWeb(s.data())).map(s => s.id);
  if (!para.length) throw new HttpsError('failed-precondition', 'Nenhuma das pessoas usa a WEB.');

  const ref = db.collection('marcacoes').doc();
  const lote = db.batch();
  const avisoAtual = Object.fromEntries(para.map(u => [u, idAvisoMarcacao(ref.id, u)]));
  lote.create(ref, {
    schemaVersion: 2, deUid: eu.uid, deNome: eu.nome, para, participantes: [eu.uid, ...para], origem: pedido.origem,
    rota: pedido.rota, caminho: caminhoDe(pedido.rota), titulo: pedido.titulo, campo: pedido.campo, mensagem: pedido.mensagem,
    visibilidade: pedido.visibilidade, areas: pedido.areas, areasPagina: pedido.areasPagina,
    situacao: 'aberta', mensagens: 0, ultimaEm: FieldValue.serverTimestamp(),
    criadoEm: FieldValue.serverTimestamp(), abertoEm: {}, abertoVia: {}, avisoAtual,
  });
  // Grupo do acontecimento (reações): quem marcou e quem foi marcado.
  const aviso = comGrupo(avisoDeMarcacao({ marcacaoId: ref.id, pedido, deUid: eu.uid, deNome: eu.nome }), `marcacao:${ref.id}`, [eu.uid, ...para]);
  for (const u of para) lote.create(itens(u).doc(avisoAtual[u]), { ...aviso, criadoEm: FieldValue.serverTimestamp() });
  await lote.commit();
  logger.info('marcacaoCriar: marcação gravada', { marcacao: ref.id, pedidos: pedido.para.length, avisados: para.length, origem: pedido.origem, visibilidade: pedido.visibilidade });
  return { id: ref.id, avisados: para.length, ignorados: pedido.para.length - para.length };
});

/**
 * Troca o aviso de cada pessoa da lista pelo aviso novo: apaga o atual da tarefa (se houver) e cria outro, para o push
 * sair de novo (a avisosPush só dispara na criação). Devolve o mapa avisoAtual atualizado.
 */
function trocarAvisos(t: Transaction, a: {
  marcacaoId: string; marcacao: DocumentData; chave: string; para: string[]; aviso: (uid: string) => DocumentData;
}) {
  const atual: Record<string, string> = { ...(a.marcacao.avisoAtual ?? {}) };
  for (const u of a.para) {
    if (typeof atual[u] === 'string') t.delete(itens(u).doc(atual[u]));
    atual[u] = idAvisoConversa(a.marcacaoId, u, a.chave);
    t.create(itens(u).doc(atual[u]), { ...a.aviso(u), criadoEm: FieldValue.serverTimestamp() });
  }
  return atual;
}

/**
 * { id, texto, marcar?: uid[], via? }: um participante (ou quem vê a tarefa pela área, que entra na conversa) responde
 * numa tarefa aberta. Quem é marcado entra na conversa (ou, se já estava, recebe o aviso mesmo com "só quando marcado").
 */
export const marcacaoResponder = onCall({ region: REGIAO }, async req => {
  const eu = await quemMarca(req.auth?.uid);
  const pedido = lerResposta(req.data, eu.uid);
  if (typeof pedido === 'string') throw new HttpsError('invalid-argument', pedido);

  const marcadosSnaps = pedido.marcar.length ? await db.getAll(...pedido.marcar.map(u => db.collection('funcionarios').doc(u))) : [];
  const usam = marcadosSnaps.filter(s => usaWeb(s.data())).map(s => s.id);

  const ref = db.collection('marcacoes').doc(pedido.id);
  const resultado = await db.runTransaction(async t => {
    const snap = await t.get(ref);
    const m = snap.data();
    if (!m) throw new HttpsError('not-found', 'Tarefa não encontrada.');
    const antes = participantesDe(m);
    const entrou = !antes.includes(eu.uid);
    if (entrou && !veTarefaPelaArea(m, eu.funcionario)) throw new HttpsError('permission-denied', 'Você não está nesta tarefa.');
    if (!estaAberta(m)) throw new HttpsError('failed-precondition', 'Esta tarefa já foi concluída.');
    const novos = usam.filter(u => !antes.includes(u));
    if ((m.para?.length ?? 0) + novos.length > 50) throw new HttpsError('invalid-argument', 'A tarefa chegou ao limite de pessoas.');

    const participantes = [...new Set([...antes, ...(entrou ? [eu.uid] : []), ...novos])];
    const msg = ref.collection('mensagens').doc();
    t.create(msg, {
      deUid: eu.uid, deNome: eu.nome, texto: pedido.texto, marcou: usam, via: pedido.via, criadoEm: FieldValue.serverTimestamp(),
    });
    const grupo = `marcacao:${ref.id}`;
    const avisados = avisadosDaResposta(m, participantes, eu.uid, usam);
    const marcadoNesta = new Set(avisados.filter(a => a.marcado).map(a => a.uid));
    const avisoAtual = trocarAvisos(t, {
      marcacaoId: ref.id, marcacao: m, chave: msg.id, para: avisados.map(a => a.uid),
      aviso: u => comGrupo(avisoDeResposta({ marcacaoId: ref.id, marcacao: m, texto: pedido.texto, deUid: eu.uid, deNome: eu.nome, novo: marcadoNesta.has(u) }), grupo, participantes),
    });
    t.update(ref, {
      participantes, para: [...new Set([...(m.para ?? []), ...novos])], situacao: 'aberta', avisoAtual,
      mensagens: FieldValue.increment(1), ultimaEm: FieldValue.serverTimestamp(),
      ultima: { deUid: eu.uid, deNome: eu.nome, texto: pedido.texto.slice(0, 200), marcou: usam },
      [`mensagensVia.${pedido.via}`]: FieldValue.increment(1),
      [`autoresVia.${pedido.via}`]: FieldValue.arrayUnion(eu.uid),
    });
    return { mensagem: msg.id, marcados: novos.length, avisados: avisados.length, entrou };
  });
  logger.info('marcacaoResponder: mensagem gravada', { marcacao: ref.id, ...resultado, via: pedido.via });
  return { ...resultado, ignorados: pedido.marcar.length - usam.length };
});

/** { id, via? }: quem iniciou conclui a tarefa; a conversa fecha e os participantes são avisados. */
export const marcacaoConcluir = onCall({ region: REGIAO }, async req => {
  const eu = await quemMarca(req.auth?.uid);
  const id = typeof req.data?.id === 'string' ? req.data.id.trim() : '';
  if (!id || id.includes('/')) throw new HttpsError('invalid-argument', 'Tarefa inválida.');
  const via = req.data?.via === 'updog' ? 'updog' : 'web';
  const ref = db.collection('marcacoes').doc(id);
  await db.runTransaction(async t => {
    const m = (await t.get(ref)).data();
    if (!m) throw new HttpsError('not-found', 'Tarefa não encontrada.');
    if (m.deUid !== eu.uid) throw new HttpsError('permission-denied', 'Só quem iniciou a tarefa pode concluí-la.');
    if (!estaAberta(m)) throw new HttpsError('failed-precondition', 'Esta tarefa já foi concluída.');
    const participantes = participantesDe(m);
    const avisoAtual = trocarAvisos(t, {
      marcacaoId: ref.id, marcacao: m, chave: 'concluida', para: participantes.filter(u => u !== eu.uid),
      aviso: () => comGrupo(avisoDeConclusao({ marcacaoId: ref.id, marcacao: m, deUid: eu.uid, deNome: eu.nome }), `marcacao:${ref.id}`, participantes),
    });
    t.update(ref, {
      participantes, situacao: 'concluida', concluidaEm: FieldValue.serverTimestamp(), concluidaPor: eu.uid, concluidaVia: via, avisoAtual,
    });
  });
  logger.info('marcacaoConcluir: tarefa concluída', { marcacao: ref.id, via });
  return { ok: true };
});

/** Até quantas tarefas a lista da página devolve (abertas primeiro). */
const MAX_LISTA = 60;

/**
 * { caminho }: as tarefas da página (mesmo caminho, sem a busca) que quem chama vê: as suas (participa) e as abertas a
 * todos da página ou à área dele. As só dos marcados de outras pessoas ficam de fora, também para o adm2.
 */
export const marcacaoTarefasDaPagina = onCall({ region: REGIAO }, async req => {
  const eu = await quemMarca(req.auth?.uid);
  const caminho = typeof req.data?.caminho === 'string' ? caminhoDe(req.data.caminho.trim()) : '';
  if (!caminho.startsWith('/') || caminho.length > 300) throw new HttpsError('invalid-argument', 'Página inválida.');
  const snap = await db.collection('marcacoes').where('caminho', '==', caminho).get();
  const ms = (v: unknown) => (v && typeof (v as { toMillis?: unknown }).toMillis === 'function' ? (v as { toMillis: () => number }).toMillis() : null);
  const tarefas = snap.docs
    .map(d => ({ id: d.id, m: d.data() }))
    .filter(({ m }) => participantesDe(m).includes(eu.uid) || veTarefaPelaArea(m, eu.funcionario))
    .map(({ id, m }) => ({
      id, titulo: typeof m.titulo === 'string' ? m.titulo : 'uma página', rota: typeof m.rota === 'string' ? m.rota : caminho,
      campo: typeof m.campo === 'string' && m.campo ? m.campo : null, deUid: m.deUid, deNome: typeof m.deNome === 'string' ? m.deNome : '',
      mensagem: typeof m.mensagem === 'string' ? m.mensagem.slice(0, 200) : '',
      ultima: m.ultima && typeof m.ultima.texto === 'string' ? { deNome: String(m.ultima.deNome ?? ''), texto: m.ultima.texto } : null,
      situacao: estaAberta(m) ? 'aberta' : 'concluida', mensagens: typeof m.mensagens === 'number' ? m.mensagens : 0,
      visibilidade: m.visibilidade === 'todos' || m.visibilidade === 'areas' ? m.visibilidade : 'marcados',
      participo: participantesDe(m).includes(eu.uid),
      ultimaEm: ms(m.ultimaEm) ?? ms(m.criadoEm), concluidaEm: ms(m.concluidaEm),
    }))
    .sort((a, b) => (a.situacao === b.situacao ? 0 : a.situacao === 'aberta' ? -1 : 1) || (b.ultimaEm ?? 0) - (a.ultimaEm ?? 0))
    .slice(0, MAX_LISTA);
  return { tarefas };
});
