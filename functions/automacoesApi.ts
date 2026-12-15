// API da Central dos robôs (/automacoes; área Central dos robôs, `automacoes`) para o vigia do Samuel. O vigia lê os robôs
// na máquina do robô e, no fim de cada volta, manda o que viu: o estado de todos os robôs, as rodadas novas ou mudadas e
// os problemas novos. A resposta traz o que mudou na WEB (problemas fechados lá) e, na fase 2, o "Pode fazer".
// Cada chave pertence a uma pessoa (automacoes-chaves-api/{sha256 da chave}), criada e revogada pelo adm2 em Cadastros →
// APIs; o banco guarda só o hash. Cabeçalho: `X-Automacoes-Chave: auto_...`. Consultar pede ver a área; gravar, editá-la
// (o adm2 sempre). O Admin SDK não passa pelas Rules: a permissão é conferida aqui.
// Rotas: GET /eu; PUT /cadastro; POST /voltas; PUT /rodadas/{id} (a rodada avulsa: o robô avisa na hora em que começa e
// termina, sem esperar a volta); PUT /avisos/{id} (o robô avisa pessoas, no sino, na hora); PUT /processos/{robo} (o que o robô
// acompanha, como as licitações do portal_compras, com o último registro de cada); PUT /casos; e as do chat do Samuel:
// PUT /problemas/{id}/diagnostico, PUT /rodadas/{id}/revisao e PUT /correcoes/{id}.
// Contrato: The Manuscript, 02_APIS_FUNCTIONS/12_CENTRAL_DOS_ROBOS.md. Regras puras: automacoesApiDominio.ts.
import { onRequest } from 'firebase-functions/v2/https';
import * as logger from 'firebase-functions/logger';
import { FieldValue, Timestamp } from 'firebase-admin/firestore';
import { db } from './firebaseAdmin.js';
import { editaArea } from './credenciais.js';
import { dataLocal } from './fridayMondayConverter.js';
import { comGrupo } from './avisosGrupo.js';
import {
  EntradaInvalida, avisoDoGerente, avisoDoProblema, avisoDoRobo, avisoSemTextos, avulsaPodeGravar, conferirAviso, conferirProcessos, destinatariosDoRobo, idAvisoDoRobo, idDoProcesso, marcaDoProcesso, mesclarMensagens, processoDoAviso, processoSemTextos, type MensagemDoAviso, cadastroComOsQueSairam, conferirCadastro, conferirCasos, conferirCorrecao,
  conferirDiagnostico, conferirRevisao, conferirRodadaAvulsa, conferirVolta, destinatariosDoAviso, quemEditaDoAviso, estadoComAvulsa, estadoDosRobos, expiraEm,
  formatoChaveAutomacoes, gerenteNoEstado, hashChaveAutomacoes, idAvisoDoProblema, idValido, LIMITES, marcaDoCaso, pessoaDaChaveAutomacoes, problemasParaAvisar, semTextos, voltaPodeGravar, type Rodada,
} from './automacoesApiDominio.js';

type AnyRecord = Record<string, any>;
type Pessoa = { uid: string; nome: string; adm2: boolean };

const CADASTRO = db.collection('automacoes').doc('cadastro');
const ESTADO = db.collection('automacoes').doc('estado');
const RODADAS = db.collection('automacoes-rodadas');
const PROBLEMAS = db.collection('automacoes-problemas');
const CASOS = db.collection('automacoes-casos');
const CORRECOES = db.collection('automacoes-correcoes');
const AVISOS = db.collection('automacoes-avisos');
const PROCESSOS = db.collection('automacoes-processos');
/** Quem recebe o aviso de cada robô, escolhido na tela: `{ robos: { <robo>: [uid] } }`. */
const DESTINOS = db.collection('automacoes').doc('destinos');

class Recusa extends Error {
  constructor(readonly status: number, mensagem: string) { super(mensagem); }
}

/** Pessoa da chave do cabeçalho; sem chave válida, 401 sem detalhes. Marca o último uso no máximo uma vez por hora. */
async function pessoaDoPedido(chave: unknown): Promise<{ pessoa: Pessoa; chaveId: string; edita: boolean }> {
  if (!formatoChaveAutomacoes(chave)) throw new Recusa(401, 'Não autorizado.');
  const hash = hashChaveAutomacoes(chave);
  const ref = db.collection('automacoes-chaves-api').doc(hash);
  const registro = (await ref.get()).data();
  const funcionario = registro?.uid ? (await db.collection('funcionarios').doc(String(registro.uid)).get()).data() : undefined;
  const pessoa = pessoaDaChaveAutomacoes(registro, funcionario);
  if (!pessoa) throw new Recusa(401, 'Não autorizado.');
  const agora = dataLocal();
  if (String(registro!.ultimo_uso ?? '').slice(0, 13) !== agora.slice(0, 13)) await ref.update({ ultimo_uso: agora }).catch(() => undefined);
  return { pessoa, chaveId: hash.slice(0, 12), edita: editaArea(funcionario, 'automacoes') };
}

const quem = (p: Pessoa) => ({ uid: p.uid, nome: p.nome });
const ts = (d: Date | null) => (d ? Timestamp.fromDate(d) : null);
const iso = (v: unknown) => (v && typeof (v as AnyRecord).toDate === 'function' ? (v as AnyRecord).toDate().toISOString() : null);

/** O documento da rodada; `via` diz se quem gravou foi a volta (o vigia já conferiu o log) ou a rodada avulsa. */
const docDaRodada = (r: Rodada, via: 'volta' | 'avulsa') => ({
  robo: r.robo, inicio: ts(r.inicio), fim: ts(r.fim), estado: r.estado, resumo: r.resumo, etapas: r.etapas, saidas: r.saidas, log: r.log,
  relatorio: r.relatorio, agendador: r.agendador ? { ...r.agendador, ultimaExecucao: ts(r.agendador.ultimaExecucao) } : null,
  origem: r.origem, prevista: r.prevista, codigo: r.codigo, erro: r.erro, maquina: r.maquina, motivo: r.motivo,
  // Sem trecho, o campo fica de fora: reenviar a rodada sem ele não apaga o trecho final já gravado.
  ...(r.trecho && { trecho: { ...r.trecho, desde: ts(r.trecho.desde), ultima: ts(r.trecho.ultima) } }),
  via, recebidaEm: FieldValue.serverTimestamp(), expiraEm: Timestamp.fromDate(expiraEm(r.inicio)),
});
/** Troca a rodada inteira, menos a revisão do chat, que é de outra rota. */
const gravarRodada = (tx: FirebaseFirestore.Transaction, r: Rodada, via: 'volta' | 'avulsa') => {
  const dados = docDaRodada(r, via);
  tx.set(RODADAS.doc(r.id), dados, { mergeFields: Object.keys(dados) });
};
const sensiveisDe = (estado: AnyRecord) => new Set<string>(Array.isArray(estado.sensiveis) ? estado.sensiveis : []);
const dataDe = (v: unknown): Date | null => (v && typeof (v as AnyRecord).toDate === 'function' ? (v as AnyRecord).toDate() : null);

/** PUT /cadastro: troca o cadastro dos robôs; os que saíram ficam inativos. A versão e os sensíveis vão para o estado. */
async function trocarCadastro(corpo: unknown, pessoa: Pessoa) {
  const { versao, robos, camposIgnorados } = conferirCadastro(corpo);
  const anterior = (await CADASTRO.get()).data();
  const todos = cadastroComOsQueSairam(robos, anterior?.robos);
  const lote = db.batch();
  lote.set(CADASTRO, { versao, robos: todos, enviadoPor: quem(pessoa), enviadoEm: FieldValue.serverTimestamp() });
  lote.set(ESTADO, { cadastroVersao: versao, sensiveis: robos.filter((r) => r.sensivel).map((r) => r.id) }, { merge: true });
  await lote.commit();
  return { ok: true, robos: robos.length, inativos: todos.length - robos.length, camposIgnorados };
}

/**
 * POST /voltas: grava o estado de todos os robôs (volta mais velha que a última não muda o estado), as rodadas (o mesmo id
 * atualiza) e os problemas novos (um problema já registrado não entra de novo), fecha os tratados pelo chat, confirma os
 * fechados que o vigia recebeu e manda para o sino os problemas abertos há 30 minutos. Responde os fechados na WEB.
 */
async function receberVolta(corpo: unknown, pessoa: Pessoa) {
  const volta = conferirVolta(corpo);
  // Em transação: a rodada avulsa (PUT /rodadas/{id}) mexe no mesmo estado, e nenhuma das duas pode apagar a outra.
  const { estadoAntes, maisNova } = await db.runTransaction(async (tx) => {
    const antes = (await tx.get(ESTADO)).data() ?? {};
    const rodando = volta.rodadas.filter((r) => r.estado === 'rodando').map((r) => RODADAS.doc(r.id));
    const guardadas = new Map((rodando.length ? await tx.getAll(...rodando) : []).map((d) => [d.id, d.data()]));
    const sensiveis = sensiveisDe(antes);
    const ultimaVolta = dataDe(antes.voltaEm);
    const nova = !ultimaVolta || volta.voltaEm.getTime() >= ultimaVolta.getTime();
    if (nova) {
      const { gerente, avisar } = gerenteNoEstado(volta, antes.gerente);
      // O aviso vai só para o dono da chave (o Samuel), na mesma transação: ou fica avisado e marcado, ou nada.
      if (avisar && volta.gerente?.desde) {
        const { id, aviso } = avisoDoGerente(volta.gerente.desde);
        tx.set(db.collection('avisos').doc(pessoa.uid).collection('itens').doc(id), { ...comGrupo(aviso, id, [pessoa.uid]), criadoEm: FieldValue.serverTimestamp() });
      }
      tx.set(ESTADO, {
        voltaEm: ts(volta.voltaEm), recebidaEm: FieldValue.serverTimestamp(), vigia: volta.vigia, enviadaPor: quem(pessoa),
        robos: estadoDosRobos(volta, antes.robos, sensiveis), gerente,
      // mergeFields: estes campos são trocados inteiros (robô que não veio na volta sai do mapa e fica "sem leitura"); a
      // versão do cadastro e os sensíveis, gravados pelo PUT /cadastro, ficam.
      }, { mergeFields: ['voltaEm', 'recebidaEm', 'vigia', 'enviadaPor', 'robos', 'gerente'] });
    }
    for (const r of volta.rodadas) {
      // Robô sensível (hoje, o do ponto): só o estado e o horário, mesmo que o envio traga mais.
      if (voltaPodeGravar(guardadas.get(r.id), r)) gravarRodada(tx, sensiveis.has(r.robo) ? semTextos(r) : r, 'volta');
    }
    return { estadoAntes: antes, maisNova: nova };
  });

  // Problemas novos: create() não sobrescreve o que já existe (o vigia não repete, mas uma volta reenviada pode).
  const novos = (await Promise.all(volta.problemas.map((p) => PROBLEMAS.doc(p.id).create({
    robo: p.robo, rodada: p.rodada, titulo: p.titulo, causa: p.causa, oQueFazer: p.oQueFazer, comoConferir: p.comoConferir, caso: p.caso, acoes: p.acoes,
    status: 'aberto', abertoEm: FieldValue.serverTimestamp(), avisadoEm: null, vigiaRecebeuEm: null, diagnostico: null,
  }).then(() => p.id, (e) => { if (/ALREADY_EXISTS/i.test(String((e as AnyRecord)?.message)) || (e as AnyRecord)?.code === 6) return null; throw e; })))).filter(Boolean);

  // O chat fechou (chat.py tratado): fecha aqui também, se ainda aberto. O vigia já sabe, então não volta na resposta.
  for (const t of volta.tratados) {
    await db.runTransaction(async (tx) => {
      const ref = PROBLEMAS.doc(t.id);
      const p = await tx.get(ref);
      if (!p.exists || p.get('status') !== 'aberto') return;
      tx.update(ref, {
        status: 'fechado', fechadoPeloChat: true, fechadoPor: quem(pessoa), fechadoEm: t.em ? Timestamp.fromDate(t.em) : FieldValue.serverTimestamp(),
        caso: t.caso ?? p.get('caso') ?? null, vigiaRecebeuEm: FieldValue.serverTimestamp(),
      });
    });
  }
  if (volta.fechadosRecebidos.length) {
    const recebidos = db.batch();
    const docs = await db.getAll(...volta.fechadosRecebidos.map((idp) => PROBLEMAS.doc(idp)));
    docs.filter((d) => d.exists && d.get('status') === 'fechado').forEach((d) => recebidos.update(d.ref, { vigiaRecebeuEm: FieldValue.serverTimestamp() }));
    await recebidos.commit();
  }

  // Uma consulta só: os problemas que o vigia ainda não recebeu de volta (os abertos e os fechados na WEB).
  const pendentes = (await PROBLEMAS.where('vigiaRecebeuEm', '==', null).get()).docs.map((d) => ({ id: d.id, data: d.data() }));
  await avisarNoSino(problemasParaAvisar(pendentes, new Date()));
  const problemasFechados = pendentes.filter((p) => p.data.status === 'fechado').map((p) => ({
    id: p.id, por: p.data.fechadoPor?.nome ?? null, em: iso(p.data.fechadoEm), caso: p.data.caso ?? null, nota: p.data.nota ?? null,
  }));

  return {
    ok: true,
    cadastroDesatualizado: !!volta.cadastroVersao && volta.cadastroVersao !== estadoAntes.cadastroVersao,
    voltaAntiga: !maisNova,
    rodadas: volta.rodadas.length, problemasNovos: novos.length,
    problemasFechados,
    autorizacoes: [] as unknown[],
    camposIgnorados: volta.camposIgnorados,
  };
}

/**
 * PUT /rodadas/{id}: o robô (pelo invólucro registrar.py) avisa que começou e, depois, que terminou. Grava a rodada e o
 * estado só daquele robô. Não conta como volta (o "Vigia sem sinal" segue a POST /voltas) e não abre problema (é o vigia
 * quem abre). Aviso atrasado não desfaz o que é mais novo: `gravada` e `estadoAtualizado` dizem o que valeu.
 */
async function receberRodada(idRodada: string, corpo: unknown) {
  if (!idValido(idRodada, LIMITES.ids)) throw new EntradaInvalida(`id da rodada inválido (letras, números, "-", "_" e "." até ${LIMITES.ids}).`);
  const { rodada: enviada, camposIgnorados } = conferirRodadaAvulsa(idRodada, corpo);
  const ref = RODADAS.doc(idRodada);
  const r = await db.runTransaction(async (tx) => {
    const [docEstado, docRodada] = await tx.getAll(ESTADO, ref);
    const estado = docEstado.data() ?? {};
    const rodada = sensiveisDe(estado).has(enviada.robo) ? semTextos(enviada) : enviada;
    if (!avulsaPodeGravar(docRodada.data(), rodada)) return { gravada: false, estadoAtualizado: false };
    gravarRodada(tx, rodada, 'avulsa');
    const doRobo = estadoComAvulsa(rodada, estado.robos?.[rodada.robo], dataDe(estado.voltaEm));
    if (doRobo) tx.set(ESTADO, { robos: { ...estado.robos, [rodada.robo]: doRobo } }, { mergeFields: ['robos'] });
    return { gravada: true, estadoAtualizado: !!doRobo };
  });
  return { ok: true, rodada: idRodada, ...r, camposIgnorados };
}

/**
 * PUT /rodadas/{id}/revisao: o chat conferiu se a tela bate com o log. Não muda a cor: a rodada errada é reenviada antes, com
 * o estado certo. Guarda o estado revisado: se ele mudar depois, a tela volta a mostrá-la como não revisada.
 */
async function gravarRevisao(idRodada: string, corpo: unknown, pessoa: Pessoa) {
  const { revisao, camposIgnorados } = conferirRevisao(corpo);
  if (!idValido(idRodada, LIMITES.ids)) throw new Recusa(404, 'Rodada não encontrada.');
  await db.runTransaction(async (tx) => {
    const [estado, rodada] = await tx.getAll(ESTADO, RODADAS.doc(idRodada));
    if (!rodada.exists) throw new Recusa(404, 'Rodada não encontrada.');
    const nota = sensiveisDe(estado.data() ?? {}).has(rodada.get('robo')) ? null : revisao.nota;
    tx.update(rodada.ref, { revisao: { confere: revisao.confere, nota, estado: rodada.get('estado'), por: quem(pessoa), em: FieldValue.serverTimestamp() } });
  });
  return { ok: true, camposIgnorados };
}

/** PUT /correcoes/{id}: um conserto de código, com o commit; repetir atualiza a mesma correção. */
async function gravarCorrecao(idCorrecao: string, corpo: unknown, pessoa: Pessoa) {
  if (!idValido(idCorrecao, LIMITES.ids)) throw new EntradaInvalida(`id da correção inválido (letras, números, "-", "_" e "." até ${LIMITES.ids}).`);
  const { correcao, camposIgnorados } = conferirCorrecao(corpo);
  await CORRECOES.doc(idCorrecao).set({ ...correcao, em: ts(correcao.em), enviadaPor: quem(pessoa), recebidaEm: FieldValue.serverTimestamp() });
  return { ok: true, link: correcao.link, camposIgnorados };
}

/** Quem vê a Central (o adm2 e quem tem a área) e, entre eles, quem a edita. */
async function pessoasDaCentral(): Promise<{ veem: string[]; editam: string[] }> {
  const [adm2, comArea] = await Promise.all([
    db.collection('funcionarios').where('perfis.adm2', '==', true).get(),
    db.collection('funcionarios').where('areas.automacoes', 'in', ['ver', 'editar']).get(),
  ]);
  const todos = [...adm2.docs, ...comArea.docs].map((d) => ({ id: d.id, data: d.data() }));
  return { veem: destinatariosDoAviso(todos), editam: quemEditaDoAviso(todos) };
}
/** Quem recebe os problemas e o "máquina sem sinal": quem edita a Central; quem só vê, não (2026-12-15). */
export const quemEditaACentral = async () => (await pessoasDaCentral()).editam;

/**
 * PUT /avisos/{id}: o robô avisa pessoas (o primeiro: chat novo numa licitação do portal_compras). Vai para o sino na hora, sem
 * os 30 minutos do problema, de quem foi escolhido para o robô na tela (sem escolha, de quem vê a Central), e fica na página do
 * robô; o aviso que traz o processo também atualiza o cartão dele. O mesmo id avisa uma vez só: o reenvio (o robô manda de novo
 * quando não recebe a resposta) responde `gravado: false`.
 */
async function receberAviso(idAviso: string, corpo: unknown, pessoa: Pessoa) {
  if (!idValido(idAviso, LIMITES.ids)) throw new EntradaInvalida(`id do aviso inválido (letras, números, "-", "_" e "." até ${LIMITES.ids}).`);
  const { aviso: enviado, camposIgnorados } = conferirAviso(idAviso, corpo);
  const { veem, editam } = await pessoasDaCentral();
  const ref = AVISOS.doc(idAviso);
  const processo = processoDoAviso(enviado);
  const refProcesso = processo && PROCESSOS.doc(idDoProcesso(enviado.robo, processo.chave));
  const r = await db.runTransaction(async (tx) => {
    const [docEstado, docCadastro, docDestinos, docAviso, docProcesso] = await tx.getAll(ESTADO, CADASTRO, DESTINOS, ref, ...(refProcesso ? [refProcesso] : []));
    if (docAviso.exists) return { gravado: false, avisados: 0 };
    if (!((docCadastro.get('robos') ?? []) as AnyRecord[]).some((c) => c.id === enviado.robo)) throw new EntradaInvalida(`aviso.robo: "${enviado.robo}" não está no cadastro.`);
    const aviso = sensiveisDe(docEstado.data() ?? {}).has(enviado.robo) ? avisoSemTextos(enviado) : enviado;
    const uids = destinatariosDoRobo(docDestinos.get('robos')?.[enviado.robo], veem, editam);
    tx.create(ref, {
      ...aviso, em: ts(aviso.em), mensagens: mensagensParaGravar(aviso.mensagens),
      avisados: uids.length, enviadoPor: quem(pessoa), recebidoEm: FieldValue.serverTimestamp(),
    });
    if (refProcesso && processo) {
      const { chave, ...dados } = processo;
      tx.set(refProcesso, {
        robo: enviado.robo, chave, ...Object.fromEntries(Object.entries(dados).filter(([, v]) => v !== null)),
        situacao: 'lido', mensagens: mensagensParaGravar(mesclarMensagens(docProcesso?.get('mensagens'), aviso.mensagens)),
        ativo: true, avisadoEm: FieldValue.serverTimestamp(), ultimoAviso: idAviso,
      }, { merge: true });
    }
    const noSino = comGrupo(avisoDoRobo(aviso), `automacoes:aviso:${idAviso}`, uids);
    for (const uid of uids) tx.set(db.collection('avisos').doc(uid).collection('itens').doc(idAvisoDoRobo(idAviso, uid)), { ...noSino, criadoEm: FieldValue.serverTimestamp() });
    return { gravado: true, avisados: uids.length };
  });
  if (r.gravado) logger.info('automacoes-api: aviso', { aviso: idAviso, robo: enviado.robo, destinatarios: r.avisados });
  return { ok: true, aviso: idAviso, ...r, camposIgnorados };
}

const mensagensParaGravar = (ms: MensagemDoAviso[]) => ms.map((m) => ({ ...m, em: ts(m.em) }));

/**
 * PUT /processos/{robo}: a lista inteira do que o robô acompanha, com o último registro de cada (pedido do Jorge, 2026-12-15).
 * Grava só o processo que mudou (pela marca, sem a hora da leitura) e esconde (`ativo: false`) o que saiu da lista; mantém o
 * "visto" de cada pessoa e, quando o robô não manda as mensagens (leitura com erro), as que já estavam.
 */
async function trocarProcessos(robo: string, corpo: unknown, pessoa: Pessoa) {
  if (!idValido(robo)) throw new EntradaInvalida('id do robô inválido (letras, números, "-", "_" e "." até 40).');
  const { processos: enviados, camposIgnorados } = conferirProcessos(corpo);
  const [cadastro, estado, atuais] = await Promise.all([CADASTRO.get(), ESTADO.get(), PROCESSOS.where('robo', '==', robo).get()]);
  if (!((cadastro.get('robos') ?? []) as AnyRecord[]).some((c) => c.id === robo)) throw new EntradaInvalida(`"${robo}" não está no cadastro.`);
  const sensivel = sensiveisDe(estado.data() ?? {}).has(robo);
  const porId = new Map(atuais.docs.map((d) => [d.id, d.data()]));
  const lote = db.batch();
  let gravados = 0;
  for (const enviado of enviados) {
    const p = sensivel ? processoSemTextos(enviado) : enviado;
    const marca = marcaDoProcesso(p);
    const idp = idDoProcesso(robo, p.chave);
    const atual = porId.get(idp);
    if (atual?.marca === marca && atual.ativo === true) continue;
    gravados++;
    lote.set(PROCESSOS.doc(idp), {
      robo, chave: p.chave, numero: p.numero, municipio: p.municipio, uf: p.uf, abertura: p.abertura, link: p.link, situacao: p.situacao, lidoEm: ts(p.lidoEm),
      ...(p.mensagens && { mensagens: mensagensParaGravar(p.mensagens) }),
      marca, ativo: true, enviadoPor: quem(pessoa), recebidoEm: FieldValue.serverTimestamp(),
    }, { merge: true });
  }
  const ids = new Set(enviados.map((p) => idDoProcesso(robo, p.chave)));
  const sairam = [...porId.entries()].filter(([idp, d]) => !ids.has(idp) && d.ativo !== false).map(([idp]) => idp);
  sairam.forEach((idp) => lote.update(PROCESSOS.doc(idp), { ativo: false }));
  if (gravados || sairam.length) await lote.commit();
  return { ok: true, processos: enviados.length, gravados, removidos: sairam.length, camposIgnorados };
}

/** O problema aberto há 30 minutos vai para o sino de quem vê a área; `avisadoEm` evita repetir. */
async function avisarNoSino(problemas: { id: string; data: AnyRecord }[]) {
  if (!problemas.length) return;
  const [uids, cadastro] = await Promise.all([quemEditaACentral(), CADASTRO.get()]);
  const nomes = new Map<string, string>((cadastro.get('robos') ?? []).map((r: AnyRecord) => [r.id, r.nome]));
  for (const p of problemas) {
    const aviso = comGrupo(avisoDoProblema(p.id, p.data, nomes.get(p.data.robo) ?? null), `automacoes:${p.id}`, uids);
    await Promise.all(uids.map((uid) => db.collection('avisos').doc(uid).collection('itens').doc(idAvisoDoProblema(p.id, uid))
      .create({ ...aviso, criadoEm: FieldValue.serverTimestamp() })
      .catch((e) => { if (!/ALREADY_EXISTS/i.test(String(e?.message)) && e?.code !== 6) throw e; })));
    await PROBLEMAS.doc(p.id).update({ avisadoEm: FieldValue.serverTimestamp() });
  }
  logger.info('automacoes-api: sino', { problemas: problemas.map((p) => p.id), destinatarios: uids.length });
}

/** PUT /casos: o caderno inteiro; grava só as fichas que mudaram e arquiva as que sumiram. */
async function trocarCasos(corpo: unknown, pessoa: Pessoa) {
  const { casos, camposIgnorados } = conferirCasos(corpo);
  const atuais = new Map((await CASOS.get()).docs.map((d) => [d.id, d.data()]));
  const operacoes: ((lote: FirebaseFirestore.WriteBatch) => void)[] = [];
  let gravados = 0;
  for (const c of casos) {
    const marca = marcaDoCaso(c);
    const atual = atuais.get(c.id);
    if (atual?.marca === marca && atual.arquivada !== true) continue;
    gravados++;
    const dados = { ...c, ultimaEm: ts(c.ultimaEm), marca, arquivada: false, enviadoPor: quem(pessoa), recebidaEm: FieldValue.serverTimestamp() };
    operacoes.push((lote) => lote.set(CASOS.doc(c.id), dados));
  }
  const ids = new Set(casos.map((c) => c.id));
  const arquivar = [...atuais.entries()].filter(([idc, d]) => !ids.has(idc) && d.arquivada !== true).map(([idc]) => idc);
  arquivar.forEach((idc) => operacoes.push((lote) => lote.update(CASOS.doc(idc), { arquivada: true })));
  for (let i = 0; i < operacoes.length; i += 400) {
    const lote = db.batch();
    operacoes.slice(i, i + 400).forEach((op) => op(lote));
    await lote.commit();
  }
  return { ok: true, casos: casos.length, gravados, arquivados: arquivar.length, camposIgnorados };
}

/** PUT /problemas/{id}/diagnostico (fase 1.5): o chat do Samuel escreve o diagnóstico no problema. */
async function gravarDiagnostico(idProblema: string, corpo: unknown, pessoa: Pessoa) {
  if (!idValido(idProblema, LIMITES.ids)) throw new Recusa(404, 'Problema não encontrado.');
  const { diagnostico, camposIgnorados } = conferirDiagnostico(corpo);
  const ref = PROBLEMAS.doc(idProblema);
  if (!(await ref.get()).exists) throw new Recusa(404, 'Problema não encontrado.');
  await ref.update({ diagnostico: { ...diagnostico, por: quem(pessoa), em: FieldValue.serverTimestamp() } });
  return { ok: true, camposIgnorados };
}

const CONHECIDAS = [
  'GET /eu', 'PUT /cadastro', 'POST /voltas', 'PUT /rodadas/{id}', 'PUT /rodadas/{id}/revisao', 'PUT /correcoes/{id}', 'PUT /avisos/{id}', 'PUT /processos/{id}', 'PUT /casos',
  'PUT /problemas/{id}/diagnostico',
];
/** O caminho do pedido como está em CONHECIDAS, com `{id}` no lugar do id. */
const caminhoDaRota = (partes: string[]) => {
  const comId = [partes[0], '{id}', ...partes.slice(2)].join('/');
  return partes.length > 1 && CONHECIDAS.some((r) => r.endsWith(` /${comId}`)) ? comId : partes.join('/');
};

export const automacoesApi = onRequest({ region: 'southamerica-east1', timeoutSeconds: 60, memory: '256MiB', maxInstances: 2, invoker: 'public' }, async (req, res) => {
  try {
    const partes = req.path.split('/').filter(Boolean);
    const rota = `${req.method} /${caminhoDaRota(partes)}`;
    if (!CONHECIDAS.includes(rota)) {
      const existe = CONHECIDAS.some((r) => r.split(' ')[1] === rota.split(' ')[1]);
      throw new Recusa(existe ? 405 : 404, `${existe ? 'Método não aceito' : 'Rota desconhecida'}. ${CONHECIDAS.join('; ')}.`);
    }
    const { pessoa, chaveId, edita } = await pessoaDoPedido(req.get('x-automacoes-chave'));
    logger.info('automacoes-api', { uid: pessoa.uid, chave: chaveId, metodo: req.method, rota: req.path });
    if (rota === 'GET /eu') { res.status(200).json({ uid: pessoa.uid, nome: pessoa.nome, adm2: pessoa.adm2, edita }); return; }
    if (!edita) throw new Recusa(403, 'A chave precisa ser de quem edita a área Central dos robôs.');
    let resposta: AnyRecord;
    if (rota === 'PUT /cadastro') resposta = await trocarCadastro(req.body, pessoa);
    else if (rota === 'POST /voltas') resposta = await receberVolta(req.body, pessoa);
    else if (rota === 'PUT /rodadas/{id}') resposta = await receberRodada(partes[1], req.body);
    else if (rota === 'PUT /rodadas/{id}/revisao') resposta = await gravarRevisao(partes[1], req.body, pessoa);
    else if (rota === 'PUT /correcoes/{id}') resposta = await gravarCorrecao(partes[1], req.body, pessoa);
    else if (rota === 'PUT /avisos/{id}') resposta = await receberAviso(partes[1], req.body, pessoa);
    else if (rota === 'PUT /processos/{id}') resposta = await trocarProcessos(partes[1], req.body, pessoa);
    else if (rota === 'PUT /casos') resposta = await trocarCasos(req.body, pessoa);
    else resposta = await gravarDiagnostico(partes[1], req.body, pessoa);
    if (resposta.camposIgnorados?.length) logger.warn('automacoes-api: campos ignorados', { rota, campos: resposta.camposIgnorados.slice(0, 50) });
    res.status(200).json(resposta);
  } catch (e) {
    const status = e instanceof Recusa ? e.status : e instanceof EntradaInvalida ? 400 : 500;
    const mensagem = e instanceof Error ? e.message : String(e);
    logger[status >= 500 ? 'error' : 'warn']('automacoes-api', { rota: req.path, metodo: req.method, status, mensagem });
    res.status(status).json({ ok: false, erro: status >= 500 ? 'Erro interno.' : mensagem });
  }
});
