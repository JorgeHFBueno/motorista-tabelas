import { HttpsError, onCall } from 'firebase-functions/v2/https';
import * as logger from 'firebase-functions/logger';
import { FieldPath, FieldValue, Timestamp } from 'firebase-admin/firestore';
import { db } from './firebaseAdmin.js';
import { exigirAdm2 } from './fridayMondayImport.js';
import { editaArea, temCredencial, veArea } from './credenciais.js';
import { dataLocal, novoId, quadroLiberado } from './fridayMondayConverter.js';
import {
  cadastroExistente, caminhoDaMarca, campoComRotuloNovo, gravarCaminho, itemDoRegistro, lerCaminho, mensagemChaveRepetida, novoRegistro, registroComMesmaChave, valorDesativado,
  valorParaContrato, valorParaGravarExistente, valorPeloTexto, type CadastroExistente, type CampoExistente, type ChaveConciliacao, type ItemConciliavel,
} from './fridayCadastrosExistentes.js';
import {
  acrescentarRotulos, camposDoItem, CHAVES_RESERVADAS, chaveValida, conflitoDeChave, dataDoFriday, entradaSubitem, indicePessoas, montarCampos, sincronizarRotulos, situacaoDoItem, valorDoOficial,
  valorOficial, type CampoOficial, type PedidoCampo,
} from './fridayCadastroConverter.js';

// Cadastros oficiais do Friday (etapa C1): promove um quadro livre a cadastro oficial no modo "novo".
// Cria friday-cadastros/{chave}, copia os valores das colunas escolhidas de cada item para cadastro-<chave>/{autoId},
// tira esses valores do item e grava nele o vínculo. Cada item e o seu registro oficial são gravados no mesmo lote,
// então a promoção pode ser repetida para continuar de onde parou. Contrato: The Manuscript,
// 03_APLICACAO_WEB/14_FRIDAY_CADASTROS_OFICIAIS.md.

type AnyRecord = Record<string, any>;
const REGIAO = 'southamerica-east1';
const ITENS_POR_LOTE = 200; // 2 escritas por item (registro + vínculo), abaixo do limite de 500 por lote

/** Nome do grupo do item (grupo oficial); null sem grupo. */
async function nomeDoGrupo(grupoId: unknown): Promise<string | null> {
  if (grupoId == null) return null;
  const g = (await db.collection('friday-grupos').doc(String(grupoId)).get()).data();
  return g ? String(g.nome ?? '') : null;
}
const grupoAtivo = (registro: AnyRecord | undefined) => (registro?.grupo?.situacao === 'ativo' ? String(registro.grupo.chave) : null);
const gruposDoQuadro = async (quadroId: number) =>
  new Map((await db.collection('friday-grupos').where('quadro_id', '==', quadroId).get()).docs.map(d => [Number(d.data().id), String(d.data().nome ?? '')]));

async function promover(uid: string, quadroId: number, chave: string, nome: string, pedidos: PedidoCampo[], grupoChave: string | null) {
  const colecao = `cadastro-${chave}`;
  const registroRef = db.collection('friday-cadastros').doc(chave);
  const quadroRef = db.collection('friday-quadros').doc(String(quadroId));
  const [registroSnap, quadroSnap] = await Promise.all([registroRef.get(), quadroRef.get()]);
  const quadro = quadroSnap.data();
  if (!quadro || quadro.excluido_em) throw new HttpsError('not-found', 'Quadro não encontrado.');
  if (quadro.tipo === 'subitens') throw new HttpsError('invalid-argument', 'Quadros de subitens não podem ser promovidos sozinhos.');
  if (quadro.cadastro && quadro.cadastro !== chave) throw new HttpsError('failed-precondition', `O quadro já é o cadastro oficial "${quadro.cadastro}".`);

  let registro = registroSnap.data();
  if (registro && (registro.situacao !== 'migrando' || registro.quadro_id !== quadroId)) {
    throw new HttpsError('already-exists', `Já existe um cadastro oficial com a chave "${chave}".`);
  }
  if (!registro) {
    // Primeira chamada: valida as colunas e cria o registro em "migrando".
    const colunas = (await db.collection('friday-colunas').where('quadro_id', '==', quadroId).get()).docs.map(d => d.data() as { id: number; titulo: string; tipo: string; config?: AnyRecord });
    const { campos, erros } = montarCampos(colunas, pedidos);
    if (erros.length) throw new HttpsError('invalid-argument', erros.join(' '));
    // Grupo oficial (opcional): o nome do grupo de cada item vira um campo do documento oficial.
    if (grupoChave) {
      if (!chaveValida(grupoChave) || CHAVES_RESERVADAS.has(grupoChave)) throw new HttpsError('invalid-argument', 'Chave do grupo inválida ou reservada.');
      const conflito = conflitoDeChave({ campos }, grupoChave);
      if (conflito) throw new HttpsError('invalid-argument', conflito);
    }
    registro = {
      chave, nome, modo: 'novo', colecao, quadro_id: quadroId, campos, versao: 1, situacao: 'migrando',
      ...(grupoChave ? { grupo: { chave: grupoChave, situacao: 'ativo' } } : {}),
      criado_por: uid, criado_em: FieldValue.serverTimestamp(), atualizado_em: FieldValue.serverTimestamp(),
    };
    await registroRef.create(registro);
  }
  // Retomada: usa os campos já gravados no registro (os pedidos da 2ª chamada são ignorados).
  const campos = registro.campos as ReturnType<typeof montarCampos>['campos'];
  const itens = (await db.collection('friday-itens').where('quadro_id', '==', quadroId).get()).docs;
  const grupo = grupoAtivo(registro);
  const grupos = grupo ? await gruposDoQuadro(quadroId) : new Map<number, string>();
  const agora = Timestamp.now();
  let migrados = 0, jaMigrados = 0, pessoasSemFuncionario = 0;
  for (let k = 0; k < itens.length; k += ITENS_POR_LOTE) {
    const lote = db.batch();
    for (const d of itens.slice(k, k + ITENS_POR_LOTE)) {
      const item = d.data();
      if (item.vinculo?.cadastro === chave) { jaMigrados++; continue; }
      const { valores, pessoasSemFuncionario: semFuncionario } = camposDoItem(campos, item.valores);
      pessoasSemFuncionario += semFuncionario;
      const oficialRef = db.collection(colecao).doc();
      const criadoEm = dataDoFriday(item.criado_em), atualizadoEm = dataDoFriday(item.atualizado_em);
      lote.set(oficialRef, {
        nome: String(item.nome ?? ''), ...valores, ...(grupo ? { [grupo]: grupos.get(Number(item.grupo_id)) ?? null } : {}), situacao: situacaoDoItem(item),
        criado_em: criadoEm ? Timestamp.fromDate(criadoEm) : agora, atualizado_em: atualizadoEm ? Timestamp.fromDate(atualizadoEm) : agora,
        criado_por: typeof item.criado_por === 'string' ? item.criado_por : null, atualizado_por: uid,
        origem: { friday_quadro_id: quadroId, friday_item_id: Number(item.id) },
      });
      // O valor oficial sai do mapa livre do item; atualizado_em do item não muda (é migração, não edição).
      const apagar = [...new Set(campos.map(c => c.coluna_id))].flatMap(id => [new FieldPath('valores', String(id)), FieldValue.delete()]); // secundário usa a mesma coluna
      lote.update(d.ref, 'vinculo', { cadastro: chave, id: oficialRef.id }, ...apagar);
      migrados++;
    }
    await lote.commit();
  }
  await quadroRef.update({ cadastro: chave });
  await registroRef.update({ situacao: 'ativo', atualizado_em: FieldValue.serverTimestamp() });
  const idAtividade = novoId();
  await db.collection('friday-atividades').doc(String(idAtividade)).set({
    id: idAtividade, quadro_id: quadroId, item_id: null, item_nome: null, usuario_id: uid, automacao_id: null, acao: 'oficializou',
    coluna_id: null, coluna_titulo: null, de: null, para: `cadastro oficial "${nome}" (${campos.length} campos, ${migrados + jaMigrados} itens)`, criado_em: dataLocal(),
  });
  return { chave, colecao, campos: campos.length, itens_migrados: migrados, itens_ja_migrados: jaMigrados, pessoas_sem_funcionario: pessoasSemFuncionario };
}

/** Promove um quadro do Friday a cadastro oficial (modo "novo"). Só adm2. Pode ser repetida para continuar. */
export const fridayCadastroPromover = onCall({ region: REGIAO, timeoutSeconds: 540, memory: '1GiB' }, async (request) => {
  const uid = await exigirAdm2(request.auth?.uid, 'tornar um quadro oficial');
  const d = (request.data ?? {}) as { quadroId?: unknown; chave?: unknown; nome?: unknown; campos?: unknown; grupo?: unknown };
  const quadroId = Number(d.quadroId);
  const chave = String(d.chave ?? '');
  const grupoChave = d.grupo ? String(d.grupo) : null;
  const nome = String(d.nome ?? '').trim().slice(0, 120);
  const campos = Array.isArray(d.campos) ? (d.campos as AnyRecord[]).map(c => ({ coluna_id: Number(c?.coluna_id), chave: String(c?.chave ?? '') })) : [];
  if (!Number.isSafeInteger(quadroId)) throw new HttpsError('invalid-argument', 'quadroId inválido.');
  if (!chaveValida(chave)) throw new HttpsError('invalid-argument', 'Chave do cadastro inválida: use minúsculas, números e "_", começando por letra.');
  if (!nome) throw new HttpsError('invalid-argument', 'Informe o nome do cadastro.');
  try {
    return await promover(uid, quadroId, chave, nome, campos, grupoChave);
  } catch (e) {
    if (e instanceof HttpsError) throw e;
    const mensagem = e instanceof Error ? e.message : String(e);
    logger.error('friday-cadastro:promover', { quadroId, chave, mensagem });
    throw new HttpsError('internal', mensagem.slice(0, 300));
  }
});

// ---------------------------------------------------------------- C2: gravação do quadro oficial
type Funcionario = Record<string, unknown> | undefined;
const entraNoFriday = (f: Funcionario) => veArea(f, 'friday');

/** Quem usa o Friday: área friday (ou adm2), como nas Rules `friday-*`; a gravação aceita também quem edita a Engenharia (CronoObra). */
async function exigirFuncionarioAtivo(uid: string | undefined, pode: (f: Funcionario) => boolean = entraNoFriday): Promise<string> {
  if (!uid) throw new HttpsError('unauthenticated', 'Autenticação obrigatória.');
  const f = await db.collection('funcionarios').doc(uid).get();
  if (!pode(f.data())) throw new HttpsError('permission-denied', 'Acesso não autorizado.');
  return uid;
}

/** Quadro restrito: só quem está na lista (`acesso`) ou é adm2 grava nele, como nas Rules por quadro (o Admin SDK não passa por elas). */
async function exigirAcessoAoQuadro(uid: string, quadroId: unknown) {
  const [f, q] = await Promise.all([db.collection('funcionarios').doc(uid).get(), db.collection('friday-quadros').doc(String(quadroId)).get()]);
  if (!quadroLiberado(q.data(), uid, temCredencial(f.data(), 'adm2'))) throw new HttpsError('permission-denied', 'Sem acesso a este quadro do Friday.');
}

/** Recalcula o índice `pessoas` do item: colunas de pessoa livres + campos oficiais de pessoa. */
async function atualizarIndicePessoas(itemRef: FirebaseFirestore.DocumentReference, item: AnyRecord, campos: CampoOficial[], oficial: AnyRecord | undefined) {
  const livres = new Set((await db.collection('friday-colunas').where('quadro_id', '==', item.quadro_id).where('tipo', '==', 'pessoa').get()).docs.map(d => String(d.data().id)));
  for (const c of campos) livres.delete(String(c.coluna_id));
  await itemRef.update({ pessoas: indicePessoas(item.valores, livres, campos, oficial) });
}

// Escopo de gravação: o quadro principal (campos na raiz do registro oficial) ou o quadro de subitens dele
// (campos dentro do mapa `subitens.chave` do registro do item pai, em `<chave>.<id do subitem>.<campo>`).
type Escopo = {
  chave: string; registroRef: FirebaseFirestore.DocumentReference; registro: AnyRecord; sub: boolean; subChave: string | null; quadroPrincipal: number;
  campos: CampoOficial[]; salvarCampos: (novos: CampoOficial[]) => Promise<unknown>;
};
async function escopoDoQuadro(quadroId: number): Promise<Escopo> {
  const quadro = (await db.collection('friday-quadros').doc(String(quadroId)).get()).data();
  if (!quadro) throw new HttpsError('not-found', 'Quadro não encontrado.');
  const sub = quadro.tipo === 'subitens';
  const principalId = sub ? Number(quadro.quadro_pai_id) : quadroId;
  const principal = sub ? (await db.collection('friday-quadros').doc(String(principalId)).get()).data() : quadro;
  const chave = principal?.cadastro;
  if (!chave) throw new HttpsError('failed-precondition', 'Este quadro não é um cadastro oficial.');
  const registroRef = db.collection('friday-cadastros').doc(String(chave));
  const registro = (await registroRef.get()).data();
  if (!registro || registro.situacao !== 'ativo') throw new HttpsError('failed-precondition', `O cadastro oficial "${chave}" não está ativo.`);
  const versao = { versao: FieldValue.increment(1), atualizado_em: FieldValue.serverTimestamp() };
  if (sub) {
    const s = registro.subitens;
    if (!s || s.situacao !== 'ativo' || Number(s.quadro_id) !== quadroId) throw new HttpsError('failed-precondition', 'Os subitens deste quadro não são oficiais.');
    return { chave, registroRef, registro, sub: true, subChave: String(s.chave), quadroPrincipal: principalId, campos: (s.campos ?? []) as CampoOficial[],
      salvarCampos: novos => registroRef.update({ 'subitens.campos': novos, ...versao }) };
  }
  return { chave, registroRef, registro, sub: false, subChave: null, quadroPrincipal: principalId, campos: (registro.campos ?? []) as CampoOficial[],
    salvarCampos: novos => registroRef.update({ campos: novos, ...versao }) };
}
const apagarValores = (campos: CampoOficial[]) => campos.flatMap(c => [new FieldPath('valores', String(c.coluna_id)), FieldValue.delete()]);

type Operacao = 'valor' | 'nome' | 'situacao' | 'vincular' | 'grupo';
const OPERACOES: Operacao[] = ['valor', 'nome', 'situacao', 'vincular', 'grupo'];

/** Gravação no cadastro oficial; usada também pelo executor de automações (fridayAutomacoes.ts), com o autor da automação. */
export async function gravarNoCadastro(uid: string, itemId: number, op: Operacao, colunaId: number | null, valor: unknown) {
  const itemRef = db.collection('friday-itens').doc(String(itemId));
  const item = (await itemRef.get()).data();
  if (!item) throw new HttpsError('not-found', 'Item não encontrado.');
  const e = await escopoDoQuadro(Number(item.quadro_id));
  const ativos = e.campos.filter(c => c.situacao === 'ativo');
  const colecao = String(e.registro.colecao);
  if (e.registro.modo === 'existente') return gravarExistente(uid, item, e, op, colunaId, valor);

  if (op === 'vincular') {
    // Item ou subitem criado (ou duplicado) num quadro oficial: os valores das colunas oficiais vão para o registro oficial.
    if (item.vinculo?.cadastro === e.chave) return { id: item.vinculo.id };
    const livres = { ...(item.valores ?? {}) };
    for (const c of ativos) delete livres[String(c.coluna_id)];
    const lote = db.batch();
    if (!e.sub) {
      const { valores } = camposDoItem(ativos, item.valores);
      const oficialRef = db.collection(colecao).doc();
      const grupo = grupoAtivo(e.registro);
      lote.set(oficialRef, {
        nome: String(item.nome ?? ''), ...valores, ...(grupo ? { [grupo]: await nomeDoGrupo(item.grupo_id) } : {}), situacao: situacaoDoItem(item), criado_em: FieldValue.serverTimestamp(), criado_por: uid,
        atualizado_em: FieldValue.serverTimestamp(), atualizado_por: uid, origem: { friday_quadro_id: item.quadro_id, friday_item_id: Number(item.id) },
      });
      lote.update(itemRef, 'vinculo', { cadastro: e.chave, id: oficialRef.id }, ...apagarValores(ativos));
      await lote.commit();
      await atualizarIndicePessoas(itemRef, { ...item, valores: livres }, ativos, valores);
      return { id: oficialRef.id };
    }
    const pai = item.item_pai_id != null ? (await db.collection('friday-itens').doc(String(item.item_pai_id)).get()).data() : undefined;
    if (pai?.vinculo?.cadastro !== e.chave) throw new HttpsError('failed-precondition', 'O item pai ainda não está vinculado ao cadastro oficial.');
    const { entrada } = entradaSubitem(ativos, item);
    const paiRef = db.collection(colecao).doc(String(pai.vinculo.id));
    lote.update(paiRef, new FieldPath(e.subChave!, String(item.id)), entrada, 'atualizado_em', FieldValue.serverTimestamp(), 'atualizado_por', uid);
    lote.update(itemRef, 'vinculo', { cadastro: e.chave, id: pai.vinculo.id, sub: String(item.id) }, ...apagarValores(ativos));
    await lote.commit();
    await atualizarIndicePessoas(itemRef, { ...item, valores: livres }, ativos, entrada);
    return { id: pai.vinculo.id, sub: String(item.id) };
  }

  if (item.vinculo?.cadastro !== e.chave) throw new HttpsError('failed-precondition', 'O item ainda não está vinculado ao cadastro oficial.');
  const oficialRef = db.collection(colecao).doc(String(item.vinculo.id));
  const caminho = (k: string) => (e.sub ? new FieldPath(e.subChave!, String(item.vinculo.sub), k) : new FieldPath(k));
  const meta: unknown[] = ['atualizado_em', FieldValue.serverTimestamp(), 'atualizado_por', uid];
  // Nome e situação são lidos do item já gravado pela tela (o item é a referência, não o que o cliente envia).
  if (op === 'nome') { await oficialRef.update(caminho('nome'), String(item.nome ?? ''), ...meta); return { ok: true }; }
  if (op === 'situacao') { await oficialRef.update(caminho('situacao'), situacaoDoItem(item), ...meta); return { ok: true }; }
  if (op === 'grupo') {
    // Item mudou de grupo: o grupo oficial acompanha (só no quadro principal).
    const grupo = grupoAtivo(e.registro);
    if (!grupo || e.sub) return { ok: true, grupo: null };
    const nome = await nomeDoGrupo(item.grupo_id);
    await oficialRef.update(grupo, nome, ...meta);
    return { ok: true, grupo: nome };
  }

  const indice = e.campos.findIndex(c => c.coluna_id === colunaId && c.situacao === 'ativo');
  if (indice < 0) throw new HttpsError('invalid-argument', 'Esta coluna não é um campo oficial ativo.');
  let campo = e.campos[indice];
  if (campo.tipo === 'status' || campo.tipo === 'lista') {
    // Rótulo criado ou renomeado no Friday depois da oficialização: o registro acompanha (o código não muda).
    const coluna = (await db.collection('friday-colunas').doc(String(colunaId)).get()).data();
    const r = sincronizarRotulos(campo, campo.tipo === 'status' ? coluna?.config?.rotulos : coluna?.config?.opcoes);
    if (r.mudou) {
      campo = r.campo;
      const novos = [...e.campos];
      novos[indice] = campo;
      await e.salvarCampos(novos);
    }
  }
  const v = valorOficial(campo, valor);
  await oficialRef.update(caminho(campo.chave), v === undefined ? FieldValue.delete() : v, ...meta);
  if (campo.tipo === 'pessoa') {
    const doc = (await oficialRef.get()).data();
    await atualizarIndicePessoas(itemRef, item, ativos, e.sub ? doc?.[e.subChave!]?.[String(item.vinculo.sub)] : doc);
  }
  return { ok: true, valor: v ?? null };
}

/**
 * Quadro ligado a um cadastro existente (C5): grava só os campos ligados, no caminho do contrato, sem metadados do
 * Friday no documento (só a marca `friday.ok`). Itens novos ficam sem vínculo até a próxima conciliação, a não ser que o
 * cadastro crie registros (`cria_registro`, ex.: obras-v2: o item vira registro na hora); arquivar ou excluir o item não
 * mexe no registro (em obras-v2 o status muda pela fórmula); o nome do item só é gravado quando ele é a chave de conciliação.
 */
async function gravarExistente(uid: string, item: AnyRecord, e: Escopo, op: Operacao, colunaId: number | null, valor: unknown) {
  void uid;
  // Subitens (ex.: LOTEs de obras-v2): cada subitem é a entrada `<mapa>.<vinculo.sub>` do documento do item pai.
  if (op === 'vincular') {
    if (e.sub) return vincularSubitemExistente(item, e);
    return cadastroExistente(String(e.registro.colecao))?.cria_registro ? criarRegistroDoItem(item, e) : { ok: true, livre: true };
  }
  if (op === 'grupo') return { ok: true, livre: false };
  const cadastro = cadastroExistente(String(e.registro.colecao));
  if (op === 'situacao' && !e.sub && (!cadastro?.arquivado_desativa || item.vinculo?.cadastro !== e.chave)) return { ok: true, livre: false };
  if (item.vinculo?.cadastro !== e.chave) throw new HttpsError('failed-precondition', 'O item não está vinculado ao cadastro.');
  const ref = db.collection(String(e.registro.colecao)).doc(String(item.vinculo.id));
  if (op === 'situacao' && !e.sub) {
    // Item arquivado ou na lixeira: o campo `arquivado_desativa` (ex.: cadastro.ativo) fica false; restaurado, recalcula.
    const v = valorDesativado(cadastro!, e.campos as CampoExistente[], (await ref.get()).data(), situacaoDoItem(item) === 'ativo');
    if (v) await ref.update(new FieldPath(...v[0].split('.')), v[1]);
    return { ok: true };
  }
  const prefixo = e.sub ? [e.subChave!, String(item.vinculo.sub)] : [];
  const caminhoNoDoc = (k: string) => new FieldPath(...prefixo, ...k.split('.'));
  if (op === 'situacao') {
    // Subitem arquivado ou na lixeira: a entrada fica, marcada (ativo = sem o campo).
    const s = situacaoDoItem(item);
    await ref.update(caminhoNoDoc('situacao'), s === 'ativo' ? FieldValue.delete() : s);
    return { ok: true };
  }
  if (op === 'nome') {
    const caminho = (e.sub ? e.registro.subitens?.nome_caminho : e.registro.nome_caminho) as string | null | undefined;
    if (!caminho) return { ok: true };
    const nome = String(item.nome ?? '').trim();
    if (!nome) throw new HttpsError('invalid-argument', 'O nome do item é gravado no cadastro e não pode ficar vazio.');
    // Nome que é a chave (obras-v2: nomeObra): renomear para o nome de outro registro é recusado, como na criação; a tela
    // volta o nome do item.
    if (!e.sub && cadastro && caminho === (e.registro.conciliacao as ChaveConciliacao | undefined)?.caminho) {
      await exigirChaveUnica(cadastro, String(e.registro.colecao), caminho, nome, String(item.vinculo.id));
    }
    await ref.update(caminhoNoDoc(caminho), nome);
    return { ok: true };
  }
  const indice = e.campos.findIndex(c => c.coluna_id === colunaId && c.situacao === 'ativo' && !(c as CampoExistente).secundario);
  if (indice < 0) throw new HttpsError('invalid-argument', 'Esta coluna não é um campo oficial ativo.');
  let campo = e.campos[indice] as CampoExistente;
  // Rótulo criado no Friday depois da conciliação: entra no campo se o contrato aceita (texto, opções abertas, grupo livre).
  if (campo.tipo === 'status' && valor != null && !campo.rotulos?.some(r => r.friday_id === String(valor))) {
    const r = campoComRotuloNovo(campo, (await db.collection('friday-colunas').doc(String(colunaId)).get()).data()?.config?.rotulos, valor);
    if (r.mudou) {
      campo = r.campo;
      const novos = [...e.campos];
      novos[indice] = campo;
      await e.salvarCampos(novos);
    }
  }
  const r = valorParaGravarExistente(campo, valor);
  if ('erro' in r) throw new HttpsError('invalid-argument', r.erro);
  // Secundários da mesma coluna: gravados junto; rótulo sem opção correspondente não bloqueia o principal.
  const extras = (e.campos as CampoExistente[]).filter(c => c.coluna_id === colunaId && c.situacao === 'ativo' && c.secundario)
    .flatMap(c => { const x = valorParaGravarExistente(c, valor); return 'erro' in x || valor == null ? [] : x.gravar; });
  let gravar = [...r.gravar, ...extras];
  // Item arquivado ou na lixeira continua fora do app mesmo se a situação mudar (ex.: cadastro.ativo dos veículos).
  if (!e.sub && cadastro?.arquivado_desativa && situacaoDoItem(item) !== 'ativo') gravar = gravar.map(([k, v]) => [k, k === cadastro.arquivado_desativa ? false : v]);
  await ref.update(...(gravar.flatMap(([caminho, v]) => [caminhoNoDoc(caminho), v]) as [FieldPath, unknown]));
  return { ok: true, valor: r.gravar[0][1] };
}

/**
 * Subitem novo (ou duplicado) num cadastro existente com subitens oficiais: vira uma entrada nova no mapa do registro
 * do item pai, com a chave = id do subitem, o nome, a ordem (depois da última) e os campos ligados. Subitem de item
 * ainda sem vínculo fica livre, como o próprio item. Entradas que já existiam (ex.: LOTEs vindos do monday) mantêm a
 * chave delas: o vínculo do subitem guarda essa chave em `sub`.
 */
async function vincularSubitemExistente(item: AnyRecord, e: Escopo) {
  if (item.vinculo?.cadastro === e.chave) return { id: item.vinculo.id, sub: item.vinculo.sub };
  const pai = item.item_pai_id != null ? (await db.collection('friday-itens').doc(String(item.item_pai_id)).get()).data() : undefined;
  if (pai?.vinculo?.cadastro !== e.chave) return { ok: true, livre: true };
  const sub = (e.registro.subitens ?? {}) as { nome_caminho?: string; ordem_caminho?: string };
  const ativos = (e.campos as CampoExistente[]).filter(c => c.situacao === 'ativo' && !c.secundario);
  const paiRef = db.collection(String(e.registro.colecao)).doc(String(pai.vinculo.id));
  const itemRef = db.collection('friday-itens').doc(String(item.id));
  const chaveSub = String(item.id);
  await db.runTransaction(async t => {
    const doc = (await t.get(paiRef)).data();
    if (!doc) throw new HttpsError('failed-precondition', 'O registro do item pai não existe mais.');
    const mapa = (doc[e.subChave!] ?? {}) as AnyRecord;
    const ordens = sub.ordem_caminho ? Object.values(mapa).map(x => Number(lerCaminho(x as AnyRecord, sub.ordem_caminho!))).filter(Number.isFinite) : [];
    t.update(paiRef, new FieldPath(e.subChave!, chaveSub), entradaDeSubitem(item, sub, ativos, Math.max(-1, ...ordens) + 1));
    t.update(itemRef, 'vinculo', { cadastro: e.chave, id: pai.vinculo.id, sub: chaveSub }, ...apagarValores(ativos));
  });
  return { id: pai.vinculo.id, sub: chaveSub };
}

/** Entrada do mapa de subitens do registro (ex.: um LOTE): nome, ordem, campos ligados e situação (só quando não ativo). */
function entradaDeSubitem(subitem: AnyRecord, sub: { nome_caminho?: string; ordem_caminho?: string }, campos: CampoExistente[], ordem: number) {
  const entrada: AnyRecord = {};
  if (sub.nome_caminho) gravarCaminho(entrada, sub.nome_caminho, String(subitem.nome ?? '').trim());
  if (sub.ordem_caminho) gravarCaminho(entrada, sub.ordem_caminho, ordem);
  for (const c of campos) {
    const r = valorParaContrato(c, subitem.valores?.[String(c.coluna_id)]);
    if (r.erro) throw new HttpsError('invalid-argument', r.erro);
    gravarCaminho(entrada, c.chave, r.vazio ? null : r.valor);
  }
  if (situacaoDoItem(subitem) !== 'ativo') entrada.situacao = situacaoDoItem(subitem);
  return entrada;
}

/**
 * Item novo (criado ou duplicado) num quadro ligado a um cadastro que cria registros (`cria_registro`, ex.: obras-v2):
 * vira um registro novo na hora, com os padrões do contrato, os valores das colunas ligadas, o nome e a marca
 * `friday.ok`, como o registro criado pela conciliação. Subitens dele ainda soltos entram no mapa do registro (ex.: LOTEs).
 * A situação e o status vêm logo depois, pelo gatilho da fórmula (fridayObrasSituacaoItem), quando o vínculo é gravado.
 */
/**
 * Recusa (already-exists) a chave de conciliação que outro registro da coleção já usa, sem diferença de maiúsculas,
 * acentos e espaços (2026-12-02). Lê o campo da chave de todos os documentos (obras-v2: um por contrato).
 */
async function exigirChaveUnica(cadastro: CadastroExistente, colecao: string, caminho: string, valor: unknown, exceto?: string) {
  if (valor == null || String(valor).trim() === '') return;
  const docs = (await db.collection(colecao).select(caminho).get()).docs.map(d => ({ id: d.id, valor: lerCaminho(d.data(), caminho) }));
  const achado = registroComMesmaChave(docs, valor, exceto);
  if (achado) throw new HttpsError('already-exists', mensagemChaveRepetida(cadastro, caminho, achado.valor));
}

async function criarRegistroDoItem(item: AnyRecord, e: Escopo) {
  if (item.vinculo?.cadastro === e.chave) return { id: item.vinculo.id };
  if (item.vinculo) throw new HttpsError('failed-precondition', 'O item já está vinculado a outro cadastro.');
  const cadastro = cadastroExistente(String(e.registro.colecao))!;
  const ativos = (e.campos as CampoExistente[]).filter(c => c.situacao === 'ativo' && !c.secundario);
  const chave = e.registro.conciliacao as ChaveConciliacao;
  const novo = novoRegistro(cadastro, ativos, item as ItemConciliavel, chave);
  if (novo.erros.length) throw new HttpsError('invalid-argument', novo.erros.join(' '));
  // Um registro por chave (ex.: o nome do contrato, a placa): item duplicado ou repetido não cria outro. Quem criou o
  // item o apaga ao receber a recusa (tela, fridayApi, automações: vincularSeOficial).
  await exigirChaveUnica(cadastro, String(e.registro.colecao), chave.caminho, lerCaminho(novo.doc, chave.caminho));
  gravarCaminho(novo.doc, caminhoDaMarca(cadastro), true);
  // Subitens do item ainda soltos (ex.: criados antes de o item virar registro).
  const s = e.registro.subitens as AnyRecord | undefined;
  const subAtivos = s?.situacao === 'ativo' ? ((s.campos ?? []) as CampoExistente[]).filter(c => c.situacao === 'ativo' && !c.secundario) : null;
  const subitens = subAtivos ? (await db.collection('friday-itens').where('item_pai_id', '==', Number(item.id)).get()).docs
    .filter(d => !d.data().vinculo && Number(d.data().quadro_id) === Number(s!.quadro_id))
    .sort((a, b) => Number(a.data().posicao) - Number(b.data().posicao) || Number(a.data().id) - Number(b.data().id)) : [];
  const registroRef = db.collection(String(e.registro.colecao)).doc();
  const itemRef = db.collection('friday-itens').doc(String(item.id));
  let id = registroRef.id;
  await db.runTransaction(async t => {
    const atual = (await t.get(itemRef)).data();
    if (!atual) throw new HttpsError('not-found', 'Item não encontrado.');
    if (atual.vinculo?.cadastro === e.chave) { id = String(atual.vinculo.id); return; } // outra chamada já criou
    const doc = structuredClone(novo.doc);
    if (s?.chave && doc[s.chave] === undefined) doc[s.chave] = {}; // o mapa existe mesmo sem subitens (ex.: `lotes`)
    subitens.forEach((d, ordem) => gravarCaminho(doc, `${s!.chave}.${d.id}`, entradaDeSubitem(d.data(), s!, subAtivos!, ordem)));
    t.create(registroRef, doc);
    t.update(itemRef, 'vinculo', { cadastro: e.chave, id: registroRef.id }, ...apagarValores(ativos));
    for (const d of subitens) t.update(d.ref, 'vinculo', { cadastro: e.chave, id: registroRef.id, sub: d.id }, ...apagarValores(subAtivos!));
  });
  return { id };
}

/**
 * Item, coluna e valor a partir do registro oficial: `{ colecao, id, sub? }`, a chave do campo e o texto do rótulo.
 * É o caminho de quem não lê as coleções do Friday (CronoObra: Status do LOTE em obras-v2/{id}.lotes.{sub}).
 */
async function alvoPeloRegistro(registro: unknown, campoChave: unknown, texto: unknown) {
  const r = (registro ?? {}) as { colecao?: unknown; id?: unknown; sub?: unknown };
  if (typeof r.colecao !== 'string' || !r.colecao || typeof r.id !== 'string' || !r.id || (r.sub != null && typeof r.sub !== 'string') || typeof campoChave !== 'string') {
    throw new HttpsError('invalid-argument', 'Registro inválido.');
  }
  const chaves = new Set((await db.collection('friday-cadastros').where('colecao', '==', r.colecao).get()).docs
    .map(d => d.data()).filter(x => x.modo === 'existente' && x.situacao === 'ativo').map(x => String(x.chave)));
  const itens = (await db.collection('friday-itens').where('vinculo.id', '==', r.id).get()).docs.map(d => d.data());
  const achado = itemDoRegistro(itens, chaves, (r.sub as string | undefined) ?? null);
  if ('erro' in achado) throw new HttpsError('failed-precondition', achado.erro);
  const e = await escopoDoQuadro(Number(achado.item.quadro_id));
  const campo = (e.campos as CampoExistente[]).find(c => c.chave === campoChave);
  const v = valorPeloTexto(campo, texto);
  if ('erro' in v) throw new HttpsError('invalid-argument', v.erro);
  return { itemId: Number(achado.item.id), colunaId: campo!.coluna_id, valor: v.valor };
}

/**
 * Gravação nos cadastros oficiais a partir do quadro do Friday: valor de campo, nome, situação ou vínculo de item novo.
 * Sem `itemId`, o valor pode vir pelo registro oficial (`registro`, `campo`, `texto`; só `op: 'valor'`).
 */
export const fridayCadastroGravar = onCall({ region: REGIAO, timeoutSeconds: 60, memory: '512MiB' }, async (request) => {
  const uid = await exigirFuncionarioAtivo(request.auth?.uid, (f) => entraNoFriday(f) || editaArea(f, 'engenharia'));
  const d = (request.data ?? {}) as { itemId?: unknown; op?: unknown; colunaId?: unknown; valor?: unknown; registro?: unknown; campo?: unknown; texto?: unknown };
  const op = String(d.op ?? '') as Operacao;
  if (!OPERACOES.includes(op)) throw new HttpsError('invalid-argument', 'Operação inválida.');
  if (d.registro != null && op !== 'valor') throw new HttpsError('invalid-argument', 'Pelo registro, só a operação valor.');
  let itemId = Number(d.itemId);
  try {
    let colunaId = d.colunaId == null ? null : Number(d.colunaId);
    let valor = d.valor;
    if (d.registro != null) ({ itemId, colunaId, valor } = await alvoPeloRegistro(d.registro, d.campo, d.texto));
    if (!Number.isSafeInteger(itemId)) throw new HttpsError('invalid-argument', 'itemId inválido.');
    // Pelo item, vale a permissão do quadro dele. Pelo registro (CronoObra, engenharia), vale a credencial.
    if (d.registro == null) {
      const item = (await db.collection('friday-itens').doc(String(itemId)).get()).data();
      if (!item) throw new HttpsError('not-found', 'Item não encontrado.');
      await exigirAcessoAoQuadro(uid, item.quadro_id);
    }
    return await gravarNoCadastro(uid, itemId, op, colunaId, valor);
  } catch (e) {
    if (e instanceof HttpsError) throw e;
    const mensagem = e instanceof Error ? e.message : String(e);
    logger.error('friday-cadastro:gravar', { itemId, op, mensagem });
    throw new HttpsError('internal', mensagem.slice(0, 300));
  }
});

// ---------------------------------------------------------------- C3: campos oficiais por coluna, subitens e rótulos
type OperacaoCampos = 'adicionar' | 'descontinuar' | 'subitens' | 'rotulos' | 'desfazer' | 'grupo' | 'grupo_descontinuar' | 'grupo_nome';
const OPERACOES_CAMPOS: OperacaoCampos[] = ['adicionar', 'descontinuar', 'subitens', 'rotulos', 'desfazer', 'grupo', 'grupo_descontinuar', 'grupo_nome'];
const OPERACOES_DE_FUNCIONARIO = new Set<OperacaoCampos>(['rotulos', 'grupo_nome']);

/** Itens do escopo (quadro principal ou de subitens) já vinculados, com o caminho do valor no registro oficial. */
async function itensVinculados(e: Escopo, quadroId: number) {
  const itens = (await db.collection('friday-itens').where('quadro_id', '==', quadroId).get()).docs.filter(d => d.data().vinculo?.cadastro === e.chave);
  return itens.map(d => ({ ref: d.ref, item: d.data(), oficialRef: db.collection(String(e.registro.colecao)).doc(String(d.data().vinculo.id)), sub: e.sub ? String(d.data().vinculo.sub) : null }));
}

async function mudarCampos(uid: string, quadroId: number, op: OperacaoCampos, colunaId: number | null, chave: string, pedidos: PedidoCampo[], grupoId: number | null) {
  if (op === 'subitens') return promoverSubitens(uid, quadroId, chave, pedidos);
  if (op === 'desfazer') return desfazer(uid, quadroId);
  if (op === 'grupo' || op === 'grupo_descontinuar' || op === 'grupo_nome') return mudarGrupo(uid, quadroId, op, chave, grupoId);
  const coluna = colunaId != null ? (await db.collection('friday-colunas').doc(String(colunaId)).get()).data() : undefined;
  if (!coluna) throw new HttpsError('not-found', 'Coluna não encontrada.');
  // O escopo vem da coluna: do quadro principal ou do quadro de subitens dele.
  const e = await escopoDoQuadro(Number(coluna.quadro_id));
  if (e.quadroPrincipal !== quadroId) throw new HttpsError('invalid-argument', 'A coluna não pertence a este quadro.');
  const indice = e.campos.findIndex(c => c.coluna_id === Number(coluna.id) && c.situacao === 'ativo');
  if (e.registro.modo === 'existente') {
    // Opções do contrato são fixas; mudar campos de um cadastro existente fica para depois.
    if (op === 'rotulos') return { mudou: false };
    throw new HttpsError('failed-precondition', 'Num cadastro existente, os campos mudam pela conciliação (ainda não disponível por coluna).');
  }

  if (op === 'rotulos') {
    if (indice < 0) return { mudou: false };
    const campo = e.campos[indice];
    if (campo.tipo !== 'status' && campo.tipo !== 'lista') return { mudou: false };
    const r = sincronizarRotulos(campo, campo.tipo === 'status' ? coluna.config?.rotulos : coluna.config?.opcoes);
    if (r.mudou) { const novos = [...e.campos]; novos[indice] = r.campo; await e.salvarCampos(novos); }
    return { mudou: r.mudou };
  }

  const vinculados = await itensVinculados(e, Number(coluna.quadro_id));
  const LOTE = 200;
  if (op === 'adicionar') {
    if (indice >= 0) throw new HttpsError('already-exists', `“${coluna.titulo}” já é um campo oficial.`);
    // No quadro principal, a chave não pode repetir campos, o mapa dos subitens nem o grupo; nos subitens, só os campos deles.
    const conflito = conflitoDeChave(e.sub ? { campos: e.campos } : e.registro, chave);
    if (conflito) throw new HttpsError('already-exists', conflito);
    const { campos: [campo], erros } = montarCampos([coluna as { id: number; titulo: string; tipo: string; config?: AnyRecord }], [{ coluna_id: Number(coluna.id), chave }]);
    if (erros.length) throw new HttpsError('invalid-argument', erros.join(' '));
    // Migra primeiro e só então registra o campo: repetir a operação continua de onde parou.
    let migrados = 0;
    for (let k = 0; k < vinculados.length; k += LOTE) {
      const lote = db.batch();
      for (const v of vinculados.slice(k, k + LOTE)) {
        const bruto = v.item.valores?.[String(coluna.id)];
        if (bruto === undefined) continue;
        const valor = valorOficial(campo, bruto);
        if (valor !== undefined) lote.update(v.oficialRef, v.sub ? new FieldPath(e.subChave!, v.sub, campo.chave) : new FieldPath(campo.chave), valor);
        lote.update(v.ref, new FieldPath('valores', String(coluna.id)), FieldValue.delete());
        migrados++;
      }
      await lote.commit();
    }
    await e.salvarCampos([...e.campos, campo]);
    return { chave: campo.chave, itens_migrados: migrados };
  }

  // op === 'descontinuar': os valores voltam para a coluna do Friday (que volta a ser livre); o registro oficial
  // mantém os dados antigos e deixa de receber gravações nesse campo.
  if (indice < 0) throw new HttpsError('failed-precondition', `“${coluna.titulo}” não é um campo oficial ativo.`);
  const campo = e.campos[indice];
  const docs = new Map<string, AnyRecord | undefined>();
  for (const v of vinculados) if (!docs.has(v.oficialRef.id)) docs.set(v.oficialRef.id, undefined);
  const ids = [...docs.keys()];
  for (let k = 0; k < ids.length; k += 100) {
    const snaps = await db.getAll(...ids.slice(k, k + 100).map(id => db.collection(String(e.registro.colecao)).doc(id)));
    for (const sn of snaps) docs.set(sn.id, sn.data());
  }
  let devolvidos = 0;
  for (let k = 0; k < vinculados.length; k += LOTE) {
    const lote = db.batch();
    let n = 0;
    for (const v of vinculados.slice(k, k + LOTE)) {
      const doc = docs.get(v.oficialRef.id);
      const origem = v.sub ? doc?.[e.subChave!]?.[v.sub] : doc;
      const valor = valorDoOficial(campo, origem?.[campo.chave]);
      if (valor === undefined) continue;
      lote.update(v.ref, new FieldPath('valores', String(coluna.id)), valor);
      n++;
    }
    if (n) await lote.commit();
    devolvidos += n;
  }
  const novos = [...e.campos];
  novos[indice] = { ...campo, situacao: 'descontinuado' };
  await e.salvarCampos(novos);
  return { chave: campo.chave, valores_devolvidos: devolvidos };
}

/** Torna oficiais os subitens de um quadro oficial: cada subitem vira uma entrada do mapa `<chave>` no registro do item pai. */
async function promoverSubitens(uid: string, quadroId: number, chave: string, pedidos: PedidoCampo[]) {
  const e = await escopoDoQuadro(quadroId);
  if (e.sub) throw new HttpsError('invalid-argument', 'Use o quadro principal.');
  if (e.registro.modo === 'existente') throw new HttpsError('failed-precondition', 'Subitens oficiais ainda não estão disponíveis num cadastro existente.');
  const atual = e.registro.subitens;
  if (atual && atual.situacao !== 'migrando') throw new HttpsError('already-exists', 'Os subitens deste quadro já são oficiais.');
  if (!chaveValida(chave) || CHAVES_RESERVADAS.has(chave)) throw new HttpsError('invalid-argument', 'Chave dos subitens inválida ou reservada.');
  const conflito = atual ? null : conflitoDeChave({ ...e.registro, subitens: null }, chave);
  if (conflito) throw new HttpsError('invalid-argument', conflito);
  const subQuadro = (await db.collection('friday-quadros').where('quadro_pai_id', '==', quadroId).where('tipo', '==', 'subitens').get()).docs.map(d => d.data())
    .sort((a, b) => Number(a.id) - Number(b.id))[0];
  if (!subQuadro) throw new HttpsError('failed-precondition', 'Este quadro ainda não tem subitens.');
  let campos: CampoOficial[];
  if (atual) {
    campos = atual.campos; // retomada: vale o que já foi registrado
  } else {
    const colunas = (await db.collection('friday-colunas').where('quadro_id', '==', Number(subQuadro.id)).get()).docs.map(d => d.data() as { id: number; titulo: string; tipo: string; config?: AnyRecord });
    const m = montarCampos(colunas, pedidos);
    if (m.erros.length) throw new HttpsError('invalid-argument', m.erros.join(' '));
    campos = m.campos;
    await e.registroRef.update({ subitens: { chave, quadro_id: Number(subQuadro.id), campos, situacao: 'migrando' }, versao: FieldValue.increment(1), atualizado_em: FieldValue.serverTimestamp() });
  }
  const subChave = atual ? String(atual.chave) : chave;
  const pais = new Map((await db.collection('friday-itens').where('quadro_id', '==', quadroId).get()).docs
    .filter(d => d.data().vinculo?.cadastro === e.chave).map(d => [Number(d.data().id), String(d.data().vinculo.id)]));
  const subitens = (await db.collection('friday-itens').where('quadro_id', '==', Number(subQuadro.id)).get()).docs;
  let migrados = 0, jaMigrados = 0, semPai = 0, pessoasSemFuncionario = 0;
  for (let k = 0; k < subitens.length; k += 200) {
    const lote = db.batch();
    for (const d of subitens.slice(k, k + 200)) {
      const s = d.data();
      if (s.vinculo?.cadastro === e.chave) { jaMigrados++; continue; }
      const paiId = pais.get(Number(s.item_pai_id));
      if (!paiId) { semPai++; continue; }
      const r = entradaSubitem(campos, s);
      pessoasSemFuncionario += r.pessoasSemFuncionario;
      lote.update(db.collection(String(e.registro.colecao)).doc(paiId), new FieldPath(subChave, String(s.id)), r.entrada);
      lote.update(d.ref, 'vinculo', { cadastro: e.chave, id: paiId, sub: String(s.id) }, ...apagarValores(campos));
      migrados++;
    }
    await lote.commit();
  }
  await e.registroRef.update({ 'subitens.situacao': 'ativo', atualizado_em: FieldValue.serverTimestamp() });
  return { chave: subChave, campos: campos.length, subitens_migrados: migrados, subitens_ja_migrados: jaMigrados, subitens_sem_pai: semPai, pessoas_sem_funcionario: pessoasSemFuncionario };
}

/**
 * Desfaz a oficialização de um quadro (C3b): os valores dos campos oficiais ativos voltam para as colunas dos itens e
 * dos subitens, os vínculos saem, o quadro deixa de ser oficial e o registro fica "arquivado". Os documentos oficiais
 * não são alterados nem apagados, e a chave do cadastro não pode ser reaproveitada. Repetir continua de onde parou
 * (itens já desvinculados são pulados).
 */
async function desfazer(uid: string, quadroId: number) {
  const quadroRef = db.collection('friday-quadros').doc(String(quadroId));
  const quadro = (await quadroRef.get()).data();
  if (!quadro) throw new HttpsError('not-found', 'Quadro não encontrado.');
  const chave = quadro.cadastro;
  if (!chave) throw new HttpsError('failed-precondition', 'Este quadro não é um cadastro oficial.');
  const registroRef = db.collection('friday-cadastros').doc(String(chave));
  const registro = (await registroRef.get()).data();
  if (!registro) throw new HttpsError('not-found', `Registro do cadastro "${chave}" não encontrado.`);
  const colecao = String(registro.colecao);
  const ativos = (lista: unknown) => ((lista ?? []) as CampoOficial[]).filter(c => c.situacao === 'ativo' && !(c as CampoExistente).secundario);
  const sub = registro.subitens as { chave: string; quadro_id: number; campos: CampoOficial[] } | undefined;
  // Cadastro existente: a marca `friday.ok` sai dos registros que deixam de estar ligados.
  const existente = registro.modo === 'existente' ? cadastroExistente(colecao) : undefined;
  const marca = existente ? new FieldPath(...caminhoDaMarca(existente).split('.')) : null;

  // Devolve um escopo (quadro principal ou de subitens): os valores voltam pela mesma conversão do "descontinuar".
  async function devolver(alvo: number, campos: CampoOficial[], origemDe: (doc: AnyRecord | undefined, item: AnyRecord) => AnyRecord | undefined, tirarMarca = false) {
    const colunasPessoa = new Set((await db.collection('friday-colunas').where('quadro_id', '==', alvo).where('tipo', '==', 'pessoa').get()).docs.map(d => String(d.data().id)));
    const itens = (await db.collection('friday-itens').where('quadro_id', '==', alvo).get()).docs.filter(d => d.data().vinculo?.cadastro === chave);
    const ids = [...new Set(itens.map(d => String(d.data().vinculo.id)))];
    const docs = new Map<string, AnyRecord | undefined>();
    for (let k = 0; k < ids.length; k += 100) {
      for (const sn of await db.getAll(...ids.slice(k, k + 100).map(id => db.collection(colecao).doc(id)))) docs.set(sn.id, sn.data());
    }
    for (let k = 0; k < itens.length; k += 200) {
      const lote = db.batch();
      for (const d of itens.slice(k, k + 200)) {
        const item = d.data();
        const origem = origemDe(docs.get(String(item.vinculo.id)), item);
        const valores = { ...(item.valores ?? {}) };
        const caminhos: unknown[] = [];
        for (const c of campos) {
          const v = valorDoOficial(c, lerCaminho(origem, c.chave));
          if (v === undefined) continue;
          valores[String(c.coluna_id)] = v;
          caminhos.push(new FieldPath('valores', String(c.coluna_id)), v);
        }
        lote.update(d.ref, 'vinculo', FieldValue.delete(), 'pessoas', indicePessoas(valores, colunasPessoa, [], undefined), ...caminhos);
        if (tirarMarca && marca && docs.get(String(item.vinculo.id))) lote.update(db.collection(colecao).doc(String(item.vinculo.id)), marca, FieldValue.delete());
      }
      await lote.commit();
    }
    return itens.length;
  }

  const subitens = sub?.quadro_id != null
    ? await devolver(Number(sub.quadro_id), ativos(sub.campos), (doc, item) => doc?.[sub.chave]?.[String(item.vinculo.sub)])
    : 0;
  const itens = await devolver(quadroId, ativos(registro.campos), doc => doc, true);
  await registroRef.update({ situacao: 'arquivado', arquivado_em: FieldValue.serverTimestamp(), arquivado_por: uid, versao: FieldValue.increment(1), atualizado_em: FieldValue.serverTimestamp() });
  await quadroRef.update({ cadastro: FieldValue.delete() });
  logger.info('friday-cadastro:desfeito', { chave, quadroId, itens, subitens, uid });
  return { chave, itens_devolvidos: itens, subitens_devolvidos: subitens };
}

/**
 * Grupo oficial num quadro já oficial:
 * - "grupo" (adm2): ativa o grupo como campo (na primeira vez com a chave pedida; depois, sempre a mesma chave) e
 *   grava o nome do grupo em todos os documentos oficiais;
 * - "grupo_descontinuar" (adm2): o campo deixa de ser mantido; os documentos guardam o último nome;
 * - "grupo_nome" (funcionário ativo): grupo renomeado no Friday; atualiza os documentos dos itens desse grupo.
 */
async function mudarGrupo(uid: string, quadroId: number, op: 'grupo' | 'grupo_descontinuar' | 'grupo_nome', chave: string, grupoId: number | null) {
  const e = await escopoDoQuadro(quadroId);
  if (e.sub) throw new HttpsError('invalid-argument', 'Use o quadro principal.');
  if (e.registro.modo === 'existente') {
    if (op === 'grupo_nome') return { itens: 0 };
    throw new HttpsError('failed-precondition', 'Grupo oficial ainda não está disponível num cadastro existente.');
  }
  const atual = e.registro.grupo as { chave: string; situacao: string } | undefined;
  const colecao = String(e.registro.colecao);
  const versao = { versao: FieldValue.increment(1), atualizado_em: FieldValue.serverTimestamp() };
  if (op === 'grupo_descontinuar') {
    if (atual?.situacao !== 'ativo') throw new HttpsError('failed-precondition', 'O grupo não é um campo oficial ativo.');
    await e.registroRef.update({ 'grupo.situacao': 'descontinuado', ...versao });
    return { chave: atual.chave };
  }
  // Atualiza o grupo nos documentos oficiais dos itens vinculados (todos, ou só os de um grupo).
  const sincronizar = async (grupoChave: string, soDoGrupo: number | null) => {
    let consulta = db.collection('friday-itens').where('quadro_id', '==', quadroId);
    if (soDoGrupo != null) consulta = consulta.where('grupo_id', '==', soDoGrupo);
    const itens = (await consulta.get()).docs.map(d => d.data()).filter(i => i.vinculo?.cadastro === e.chave && i.vinculo.sub == null);
    const nomes = await gruposDoQuadro(quadroId);
    for (let k = 0; k < itens.length; k += 400) {
      const lote = db.batch();
      for (const i of itens.slice(k, k + 400)) lote.update(db.collection(colecao).doc(String(i.vinculo.id)), grupoChave, nomes.get(Number(i.grupo_id)) ?? null, 'atualizado_em', FieldValue.serverTimestamp(), 'atualizado_por', uid);
      await lote.commit();
    }
    return itens.length;
  };
  if (op === 'grupo_nome') {
    if (atual?.situacao !== 'ativo' || grupoId == null) return { itens: 0 };
    return { chave: atual.chave, itens: await sincronizar(atual.chave, grupoId) };
  }
  // op === 'grupo'
  if (atual?.situacao === 'ativo') throw new HttpsError('already-exists', 'O grupo já é um campo oficial.');
  const grupoChave = atual?.chave ?? chave; // a chave do grupo nunca muda
  if (!atual) {
    if (!chaveValida(grupoChave) || CHAVES_RESERVADAS.has(grupoChave)) throw new HttpsError('invalid-argument', 'Chave do grupo inválida ou reservada.');
    const conflito = conflitoDeChave(e.registro, grupoChave);
    if (conflito) throw new HttpsError('already-exists', conflito);
  }
  // Grava primeiro e só então registra: repetir continua de onde parou.
  const itens = await sincronizar(grupoChave, null);
  await e.registroRef.update({ grupo: { chave: grupoChave, situacao: 'ativo' }, ...versao });
  return { chave: grupoChave, itens };
}

/** Mudanças nos campos de um cadastro oficial: tornar uma coluna oficial, descontinuar, subitens oficiais, rótulos, grupo e desfazer. */
export const fridayCadastroCampos = onCall({ region: REGIAO, timeoutSeconds: 540, memory: '1GiB' }, async (request) => {
  const d = (request.data ?? {}) as { quadroId?: unknown; op?: unknown; colunaId?: unknown; chave?: unknown; campos?: unknown; grupoId?: unknown };
  const op = String(d.op ?? '') as OperacaoCampos;
  if (!OPERACOES_CAMPOS.includes(op)) throw new HttpsError('invalid-argument', 'Operação inválida.');
  // Rótulos e nome de grupo acompanham edições comuns (qualquer funcionário); mudar campos e desfazer é de adm2.
  const uid = OPERACOES_DE_FUNCIONARIO.has(op) ? await exigirFuncionarioAtivo(request.auth?.uid) : await exigirAdm2(request.auth?.uid, 'mudar os campos de um cadastro oficial');
  const quadroId = Number(d.quadroId);
  if (!Number.isSafeInteger(quadroId)) throw new HttpsError('invalid-argument', 'quadroId inválido.');
  if (OPERACOES_DE_FUNCIONARIO.has(op)) await exigirAcessoAoQuadro(uid, quadroId);
  const colunaId = d.colunaId == null ? null : Number(d.colunaId);
  const chave = String(d.chave ?? '');
  if (op === 'adicionar' && !chaveValida(chave)) throw new HttpsError('invalid-argument', 'Chave inválida: use minúsculas, números e "_", começando por letra.');
  const pedidos = Array.isArray(d.campos) ? (d.campos as AnyRecord[]).map(c => ({ coluna_id: Number(c?.coluna_id), chave: String(c?.chave ?? '') })) : [];
  try {
    return await mudarCampos(uid, quadroId, op, colunaId, chave, pedidos, d.grupoId == null ? null : Number(d.grupoId));
  } catch (e) {
    if (e instanceof HttpsError) throw e;
    const mensagem = e instanceof Error ? e.message : String(e);
    logger.error('friday-cadastro:campos', { quadroId, op, mensagem });
    throw new HttpsError('internal', mensagem.slice(0, 300));
  }
});
