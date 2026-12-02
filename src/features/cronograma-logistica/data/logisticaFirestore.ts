import {
  arrayRemove, arrayUnion, collection, deleteDoc, deleteField, doc, getDocs, onSnapshot, query, runTransaction, serverTimestamp, setDoc,
  updateDoc, where, writeBatch, type Timestamp,
} from 'firebase/firestore';
import { connectFunctionsEmulator, httpsCallable } from 'firebase/functions';
import { deleteObject, getDownloadURL, ref as refArquivo, uploadBytes } from 'firebase/storage';
import { db, functions, storage } from '../../../firebase';
import {
  MAX_NOTAS, pessoaDoDocumento, veiculosDoDocumento, type AnexoObservacao, type LocalProgramacao, type NotaProgramacao, type Observacao, type Programacao, type ProgramacaoEditavel, type RefCadastro,
  type RefPessoa, type Semana,
} from '../domain/models';
import { codigoConvertido, codigoDaProgramacao } from '../domain/codigo';
import { motoristaGravado } from '../domain/motoristas';
import { semanaDoId, semanaIdValido } from '../domain/semanas';
import { ETIQUETAS_PADRAO, type EtiquetaStatus } from '../domain/status';

if (import.meta.env.VITE_USE_FIREBASE_EMULATORS === 'true') {
  try { connectFunctionsEmulator(functions, '127.0.0.1', 5001); } catch { /* já conectado */ }
}

// Cronograma Logístico (The Manuscript, 01_FIRESTORE/COLECOES/logistica.md). logistica, mecanico ou adm2 lê e grava.
export const SEMANAS = 'logistica-semanas';
export const PROGRAMACOES = 'logistica-programacoes';
export const OBSERVACOES = 'logistica-observacoes';
export const CONFIG = 'logistica-config';

export const LIMITE_ARQUIVO = 25 * 1024 * 1024;
export const MAX_ANEXOS = 10;
export const MAX_TEXTO_OBSERVACAO = 2000;

const data = (value: unknown) => (typeof value === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(value) ? value : null);
const texto = (value: unknown) => (typeof value === 'string' ? value : '');

function refPessoa(value: unknown): RefPessoa | null {
  const ref = value as { uid?: unknown; nome?: unknown } | null;
  return ref && typeof ref.uid === 'string' && ref.uid ? { uid: ref.uid, nome: texto(ref.nome) } : null;
}

function refCadastro(value: unknown): RefCadastro | null {
  const ref = value as { id?: unknown; nome?: unknown } | null;
  return ref && typeof ref.id === 'string' && ref.id ? { id: ref.id, nome: texto(ref.nome) } : null;
}

const milis = (value: unknown) => {
  const horario = value as Timestamp | null | undefined;
  return horario && typeof horario.toMillis === 'function' ? horario.toMillis() : null;
};

function notaDo(value: unknown): NotaProgramacao | null {
  const nota = value as Partial<NotaProgramacao> | null | undefined;
  return nota && typeof nota.caminho === 'string' && typeof nota.url === 'string'
    ? { caminho: nota.caminho, url: nota.url, nome: texto(nota.nome) || 'nota.pdf', tamanho: typeof nota.tamanho === 'number' ? nota.tamanho : 0 }
    : null;
}

/** `nota` (um PDF só, de antes da lista; marcado como antigo, primeiro por ser o mais velho) e `notas`, sem repetir o caminho. */
function notasDo(lista: unknown, antiga: unknown): NotaProgramacao[] {
  const notas = (Array.isArray(lista) ? lista : []).map(notaDo).filter((nota): nota is NotaProgramacao => nota !== null);
  const velha = notaDo(antiga);
  return velha && !notas.some((nota) => nota.caminho === velha.caminho) ? [{ ...velha, antiga: true }, ...notas] : notas;
}

function localDo(value: unknown): LocalProgramacao | null {
  const local = value as Partial<LocalProgramacao> | null | undefined;
  return local && typeof local.link === 'string' && typeof local.lat === 'number' && typeof local.lng === 'number'
    ? { link: local.link, lat: local.lat, lng: local.lng, cidade: texto(local.cidade), uf: texto(local.uf) }
    : null;
}

/** Quem criou/alterou: o UID e o nome gravado junto (as linhas de antes têm só o UID). */
function autoria(uid: unknown, nome: unknown): RefPessoa | null {
  return typeof uid === 'string' && uid ? { uid, nome: texto(nome) } : null;
}

export function programacaoDoDocumento(id: string, value: Record<string, unknown>): Programacao | null {
  if (typeof value.semanaId !== 'string') return null;
  const codAntigo = typeof value.cod === 'string' && value.cod ? value.cod : null;
  return {
    id,
    cod: typeof value.cod === 'number' ? value.cod : codAntigo ? codigoConvertido(value.semanaId, codAntigo) : null,
    codAntigo,
    semanaId: value.semanaId,
    item: texto(value.item),
    status: texto(value.status),
    inicio: data(value.inicio),
    fim: data(value.fim),
    motorista: pessoaDoDocumento(value.motorista),
    auxiliar: pessoaDoDocumento(value.auxiliar),
    veiculos: veiculosDoDocumento(value),
    obra: refCadastro(value.obra),
    local: localDo(value.local),
    expedicao: texto(value.expedicao),
    adiamento: texto(value.adiamento),
    notas: notasDo(value.notas, value.nota),
    posicao: typeof value.posicao === 'number' ? value.posicao : 0,
    conflitosIgnorados: Array.isArray(value.conflitosIgnorados) ? value.conflitosIgnorados.filter((chave): chave is string => typeof chave === 'string') : [],
    criadoPor: autoria(value.criadoPorUid, value.criadoPorNome),
    criadoEm: milis(value.criadoEm),
    modificadoPor: autoria(value.atualizadoPorUid, value.atualizadoPorNome),
    modificadoEm: milis(value.atualizadoEm),
  };
}

function anexoDo(value: unknown): AnexoObservacao | null {
  const anexo = value as Partial<Record<keyof AnexoObservacao, unknown>> | null;
  if (!anexo || typeof anexo.caminho !== 'string' || typeof anexo.url !== 'string') return null;
  return {
    caminho: anexo.caminho,
    url: anexo.url,
    nome: texto(anexo.nome) || anexo.caminho.split('/').pop() || 'arquivo',
    tipo: texto(anexo.tipo),
    tamanho: typeof anexo.tamanho === 'number' ? anexo.tamanho : 0,
  };
}

export function observacaoDoDocumento(id: string, value: Record<string, unknown>): Observacao | null {
  const autor = refPessoa(value.autor);
  if (typeof value.programacaoId !== 'string' || !autor) return null;
  return {
    id,
    programacaoId: value.programacaoId,
    texto: texto(value.texto),
    anexos: (Array.isArray(value.anexos) ? value.anexos : []).map(anexoDo).filter((anexo): anexo is AnexoObservacao => anexo !== null),
    autor,
    criadoEm: milis(value.criadoEm),
    editadoEm: value.editadoEm ? milis(value.editadoEm) : null,
  };
}

export function observarSemanas(onData: (semanas: Semana[]) => void, onError: (error: Error) => void) {
  return onSnapshot(collection(db, SEMANAS), (snapshot) => {
    onData(snapshot.docs
      .filter((item) => semanaIdValido(item.id))
      .map((item) => {
        const value = item.data();
        const semana = semanaDoId(item.id);
        return { id: item.id, inicio: data(value.inicio) ?? semana.inicio, fim: data(value.fim) ?? semana.fim, abertura: value.abertura === 'manual' ? 'manual' : 'automatica' };
      }));
  }, onError);
}

/**
 * `doServidor` diz se a lista já veio do servidor: a primeira pode vir só do cache do navegador, sem as linhas criadas
 * enquanto a página estava fechada (o aviso que abre numa delas espera o servidor antes de dizer que ela não existe).
 */
export function observarProgramacoes(onData: (programacoes: Programacao[], doServidor: boolean) => void, onError: (error: Error) => void) {
  let doCacheAntes: boolean | null = null;
  return onSnapshot(collection(db, PROGRAMACOES), { includeMetadataChanges: true }, (snapshot) => {
    const doCache = snapshot.metadata.fromCache;
    // Com as mudanças de metadados, só a passagem do cache ao servidor conta; o resto (gravação confirmada) não muda a lista.
    if (doCache === doCacheAntes && snapshot.docChanges().length === 0) return;
    doCacheAntes = doCache;
    onData(snapshot.docs
      .map((item) => programacaoDoDocumento(item.id, item.data({ serverTimestamps: 'estimate' })))
      .filter((item): item is Programacao => item !== null), !doCache);
  }, onError);
}

export function observarObservacoes(onData: (observacoes: Observacao[]) => void, onError: (error: Error) => void) {
  return onSnapshot(collection(db, OBSERVACOES), (snapshot) => {
    onData(snapshot.docs
      .map((item) => observacaoDoDocumento(item.id, item.data({ serverTimestamps: 'estimate' })))
      .filter((item): item is Observacao => item !== null));
  }, onError);
}

/** `uid`: o funcionário ligado ao item do quadro FUNCIONARIOS (só nos motoristas). */
export interface PessoaFriday { id: string; nome: string; funcao?: string; uid?: string }
export interface PessoasFriday { motoristas: PessoaFriday[]; auxiliares: PessoaFriday[] }

/** Motoristas (quadro FUNCIONARIOS, com o UID do funcionário ligado) e auxiliares (Banco de Currículos, com a função) do Friday (Function). */
export async function pessoasDoFriday(): Promise<PessoasFriday> {
  const resultado = await httpsCallable<void, PessoasFriday>(functions, 'logisticaPessoasFriday')();
  return { motoristas: resultado.data?.motoristas ?? [], auxiliares: resultado.data?.auxiliares ?? [] };
}

/** Lê o link do Google Maps colado (a Function abre o link curto e acha cidade e estado); erro quando não acha o local. */
export async function localDoMaps(texto: string): Promise<LocalProgramacao> {
  const resultado = await httpsCallable<{ link: string }, LocalProgramacao>(functions, 'logisticaLocal', { timeout: 30_000 })({ link: texto });
  const { link, lat, lng, cidade, uf } = resultado.data;
  return { link, lat, lng, cidade: cidade ?? '', uf: uf ?? '' };
}

/** Etiquetas de status (logistica-config/status); sem o documento, as padrão. */
export function observarEtiquetas(onData: (etiquetas: EtiquetaStatus[]) => void, onError: (error: Error) => void) {
  return onSnapshot(doc(db, CONFIG, 'status'), (snapshot) => {
    const lista = snapshot.exists() && Array.isArray(snapshot.data().etiquetas) ? snapshot.data().etiquetas as unknown[] : null;
    if (!lista) { onData([...ETIQUETAS_PADRAO]); return; }
    onData(lista.flatMap((item) => {
      const etiqueta = item as Partial<Record<keyof EtiquetaStatus, unknown>> | null;
      return etiqueta && typeof etiqueta.id === 'string' && typeof etiqueta.nome === 'string'
        ? [{ id: etiqueta.id, nome: etiqueta.nome, cor: typeof etiqueta.cor === 'string' ? etiqueta.cor : '#c4c4c4' }]
        : [];
    }));
  }, onError);
}

/**
 * Quem recebe os avisos (logistica-config/pedidoNota), por papel, sem limite na tela (até 50 cada, pelas Rules):
 * ADMINISTRATIVO em `atribuidos` ("Novo Pedido de Nota" em "Ag. NF" e "Nota anexada"; logistica ou adm2) e ENGENHARIA
 * em `engenharia` ("Ag. Lista de Materiais"; engenharia ou adm2). Os avisos são gravados pela Function logisticaPedidoNota.
 */
export const MAX_POR_PAPEL = 50;

export interface PapeisAvisos { administrativo: string[]; engenharia: string[] }

const uids = (lista: unknown) => (Array.isArray(lista) ? lista.filter((uid): uid is string => typeof uid === 'string' && uid !== '') : []);

export function observarAtribuidosNota(onData: (papeis: PapeisAvisos) => void, onError: (error: Error) => void) {
  return onSnapshot(doc(db, CONFIG, 'pedidoNota'), (snapshot) => {
    const dados = snapshot.exists() ? snapshot.data() : {};
    onData({ administrativo: uids(dados.atribuidos), engenharia: uids(dados.engenharia) });
  }, onError);
}

export async function salvarAtribuidosNota(papeis: PapeisAvisos, eu: RefPessoa): Promise<void> {
  await setDoc(doc(db, CONFIG, 'pedidoNota'), {
    schemaVersion: 1,
    atribuidos: [...new Set(papeis.administrativo)].slice(0, MAX_POR_PAPEL),
    engenharia: [...new Set(papeis.engenharia)].slice(0, MAX_POR_PAPEL),
    atualizadoPorUid: eu.uid,
    atualizadoEm: serverTimestamp(),
  });
}

/** Quem altera uma programação assina: UID, o nome no momento (coluna "Modificado por") e o horário do servidor. */
const assinatura = (eu: RefPessoa) => ({ atualizadoPorUid: eu.uid, atualizadoPorNome: eu.nome.slice(0, 200), atualizadoEm: serverTimestamp() });

/** Grava a lista de etiquetas e, no mesmo lote, o status das programações que precisam acompanhar. */
export async function salvarEtiquetas(etiquetas: readonly EtiquetaStatus[], mudancas: readonly { id: string; status: string }[], eu: RefPessoa): Promise<void> {
  const lote = writeBatch(db);
  lote.set(doc(db, CONFIG, 'status'), { schemaVersion: 1, etiquetas, atualizadoPorUid: eu.uid, atualizadoEm: serverTimestamp() });
  for (const mudanca of mudancas) {
    lote.update(doc(db, PROGRAMACOES, mudanca.id), { status: mudanca.status, ...assinatura(eu) });
  }
  await lote.commit();
}

/** Cria a semana se ainda não existir; quem chegar depois (outra aba, outro usuário) não faz nada. */
export async function abrirSemana(semanaId: string, abertura: Semana['abertura'], uid: string): Promise<void> {
  const semana = semanaDoId(semanaId);
  const ref = doc(db, SEMANAS, semanaId);
  await runTransaction(db, async (transaction) => {
    if ((await transaction.get(ref)).exists()) return;
    transaction.set(ref, { schemaVersion: 1, inicio: semana.inicio, fim: semana.fim, abertura, criadoPorUid: uid, criadoEm: serverTimestamp() });
  });
}

/**
 * A linha nasce com o código: o contador da semana sobe um na mesma transação, então duas pessoas criando ao mesmo
 * tempo não repetem número.
 */
export async function criarProgramacao(semanaId: string, item: string, posicao: number, eu: RefPessoa): Promise<string> {
  const semanaRef = doc(db, SEMANAS, semanaId);
  const ref = doc(collection(db, PROGRAMACOES));
  await runTransaction(db, async (transaction) => {
    const semana = await transaction.get(semanaRef);
    if (!semana.exists()) throw new Error('A semana não está aberta.');
    const numero = (typeof semana.data().contador === 'number' ? semana.data().contador : 0) + 1;
    transaction.update(semanaRef, { contador: numero });
    transaction.set(ref, {
      schemaVersion: 1, cod: codigoDaProgramacao(semanaId, numero), semanaId, item, status: '', inicio: null, fim: null,
      motorista: null, auxiliar: null, veiculos: [], obra: null, expedicao: '', posicao, conflitosIgnorados: [],
      criadoPorUid: eu.uid, criadoPorNome: eu.nome.slice(0, 200), criadoEm: serverTimestamp(), ...assinatura(eu),
    });
  });
  return ref.id;
}

/**
 * Duplica a linha: cria a cópia (com o item e o próximo código da semana) e grava as partes dela uma de cada vez
 * (domain/preencher.ts: partesDaCopia). Devolve o id da cópia.
 */
export async function duplicarProgramacao(
  programacao: Pick<Programacao, 'semanaId' | 'item'>, partes: readonly Partial<ProgramacaoEditavel>[], posicao: number, eu: RefPessoa,
): Promise<string> {
  const id = await criarProgramacao(programacao.semanaId, programacao.item, posicao, eu);
  for (const parte of partes) await atualizarProgramacao(id, parte, eu);
  return id;
}

/**
 * Dá código a uma linha de antes do código (uma vez; quem chegar depois, noutra aba, não faz nada). Só o código muda:
 * não é alteração de ninguém, então não assina (as regras aceitam o código sozinho).
 */
export async function darCodigo(id: string): Promise<void> {
  const ref = doc(db, PROGRAMACOES, id);
  await runTransaction(db, async (transaction) => {
    const programacao = await transaction.get(ref);
    if (!programacao.exists() || programacao.data().cod != null) return;
    const semanaId = programacao.data().semanaId as string;
    const semanaRef = doc(db, SEMANAS, semanaId);
    const semana = await transaction.get(semanaRef);
    if (!semana.exists()) return;
    const numero = (typeof semana.data().contador === 'number' ? semana.data().contador : 0) + 1;
    transaction.update(semanaRef, { contador: numero });
    transaction.update(ref, { cod: codigoDaProgramacao(semanaId, numero) });
  });
}

/** Código do formato anterior (texto) gravado no atual (número, mesma ordem); também sem assinar. */
export async function converterCodigo(programacao: Pick<Programacao, 'id' | 'cod'>): Promise<void> {
  if (programacao.cod === null) return;
  await updateDoc(doc(db, PROGRAMACOES, programacao.id), { cod: programacao.cod });
}

export async function atualizarProgramacao(id: string, alteracao: Partial<ProgramacaoEditavel>, eu: RefPessoa): Promise<void> {
  // Gravar a lista de veículos aposenta o campo antigo `veiculo` do documento.
  const extra = 'veiculos' in alteracao ? { veiculo: deleteField() } : {};
  // Motorista: `{uid, nome}` do funcionário ou `{id, nome}` do item do Friday sem ligação (domain/motoristas.ts).
  const motorista = 'motorista' in alteracao ? { motorista: motoristaGravado(alteracao.motorista ?? null) } : {};
  await updateDoc(doc(db, PROGRAMACOES, id), { ...alteracao, ...extra, ...motorista, ...assinatura(eu) });
}

/**
 * Ignorar grava a chave na programação de onde se ignorou (o conflito some nas duas). Voltar a avisar tira a chave
 * de cada lado que a tiver.
 */
export async function ignorarConflito(
  programacao: Pick<Programacao, 'id'>,
  chave: string,
  ignorar: boolean,
  eu: RefPessoa,
  outra?: { id: string; chave: string },
): Promise<void> {
  if (ignorar) {
    await updateDoc(doc(db, PROGRAMACOES, programacao.id), { conflitosIgnorados: arrayUnion(chave), ...assinatura(eu) });
    return;
  }
  const lote = writeBatch(db);
  lote.update(doc(db, PROGRAMACOES, programacao.id), { conflitosIgnorados: arrayRemove(chave), ...assinatura(eu) });
  if (outra) lote.update(doc(db, PROGRAMACOES, outra.id), { conflitosIgnorados: arrayRemove(outra.chave), ...assinatura(eu) });
  await lote.commit();
}

async function apagarArquivos(anexos: readonly Pick<AnexoObservacao, 'caminho'>[]): Promise<void> {
  // Arquivo que já não existe não impede a exclusão da observação.
  await Promise.all(anexos.map((anexo) => deleteObject(refArquivo(storage, anexo.caminho)).catch((error: { code?: string }) => {
    if (error?.code !== 'storage/object-not-found') throw error;
  })));
}

export const ehPdf = (arquivo: File) => arquivo.type === 'application/pdf' || /\.pdf$/i.test(arquivo.name);

const semMarca = ({ caminho, url, nome, tamanho }: NotaProgramacao) => ({ caminho, url, nome, tamanho });

/**
 * Envia o PDF para logistica/notas/{programação}/ e o acrescenta em `notas` (até MAX_NOTAS), com o que mais vier na
 * mesma gravação (o status da automação). A gravação lê a linha na hora (transação): dois PDFs enviados juntos, por
 * pessoas diferentes, ficam os dois. Se a gravação falhar, o PDF novo é apagado.
 */
export async function enviarNota(
  programacao: Pick<Programacao, 'id'>,
  arquivo: File,
  extra: Partial<ProgramacaoEditavel>,
  eu: RefPessoa,
): Promise<void> {
  if (!ehPdf(arquivo)) throw new Error(`“${arquivo.name}” não é PDF.`);
  if (arquivo.size > LIMITE_ARQUIVO) throw new Error(`“${arquivo.name}” passa de 25 MB, o limite por arquivo.`);
  const nome = arquivo.name.slice(0, 200);
  const caminho = `logistica/notas/${programacao.id}/${Date.now()}-${nome.replace(/[/\\]/g, '_')}`;
  const alvo = refArquivo(storage, caminho);
  await uploadBytes(alvo, arquivo, { contentType: 'application/pdf', contentDisposition: `inline; filename*=UTF-8''${encodeURIComponent(nome)}` });
  const nota = { caminho, url: await getDownloadURL(alvo), nome, tamanho: arquivo.size };
  try {
    await runTransaction(db, async (transacao) => {
      const linha = doc(db, PROGRAMACOES, programacao.id);
      const atual = await transacao.get(linha);
      if (!atual.exists()) throw new Error('A programação não existe mais.');
      const notas = (Array.isArray(atual.data().notas) ? atual.data().notas : []).map(notaDo).filter(Boolean) as NotaProgramacao[];
      if (notas.length + (notaDo(atual.data().nota) ? 1 : 0) >= MAX_NOTAS) throw new Error(`A nota já tem ${MAX_NOTAS} PDFs, o máximo.`);
      transacao.update(linha, { ...extra, notas: [...notas.map(semMarca), nota], ...assinatura(eu) });
    });
  } catch (error) {
    await apagarArquivos([nota]).catch(() => undefined);
    throw error;
  }
}

/** Tira um PDF da nota (pelo caminho, lendo a linha na hora) e apaga o arquivo. */
export async function removerNota(programacao: Pick<Programacao, 'id'>, nota: NotaProgramacao, eu: RefPessoa): Promise<void> {
  await runTransaction(db, async (transacao) => {
    const linha = doc(db, PROGRAMACOES, programacao.id);
    const atual = await transacao.get(linha);
    if (!atual.exists()) return;
    const dados = atual.data();
    const alteracao: Record<string, ReturnType<typeof serverTimestamp> | string | null | object> = { ...assinatura(eu) };
    if (notaDo(dados.nota)?.caminho === nota.caminho) alteracao.nota = null;
    const notas = (Array.isArray(dados.notas) ? dados.notas : []).map(notaDo).filter(Boolean) as NotaProgramacao[];
    if (notas.some((item) => item.caminho === nota.caminho)) alteracao.notas = notas.filter((item) => item.caminho !== nota.caminho).map(semMarca);
    transacao.update(linha, alteracao);
  });
  await apagarArquivos([nota]).catch(() => undefined);
}

async function excluirObservacaoComArquivos(observacao: Pick<Observacao, 'id' | 'anexos'>): Promise<void> {
  await apagarArquivos(observacao.anexos);
  await deleteDoc(doc(db, OBSERVACOES, observacao.id));
}

/** Apaga as observações (e os arquivos) da programação, os PDFs da nota e depois a programação. */
export async function excluirProgramacao(programacao: Pick<Programacao, 'id' | 'notas'>): Promise<void> {
  const observacoes = await getDocs(query(collection(db, OBSERVACOES), where('programacaoId', '==', programacao.id)));
  for (const item of observacoes.docs) {
    const observacao = observacaoDoDocumento(item.id, item.data());
    await excluirObservacaoComArquivos({ id: item.id, anexos: observacao?.anexos ?? [] });
  }
  await apagarArquivos(programacao.notas);
  await deleteDoc(doc(db, PROGRAMACOES, programacao.id));
}

/**
 * Envia os arquivos para logistica/observacoes/{id}/ e grava a observação com os endereços. Se a gravação falhar,
 * os arquivos enviados são apagados. `marcados`: os UIDs marcados com @ no texto (domain/mencoes.ts); a Function
 * logisticaObservacaoMencao avisa cada um no sino.
 */
export async function publicarObservacao(
  programacaoId: string,
  textoObservacao: string,
  arquivos: readonly File[],
  autor: RefPessoa,
  aoEnviar?: (enviados: number) => void,
  marcados: readonly string[] = [],
): Promise<void> {
  const grande = arquivos.find((arquivo) => arquivo.size > LIMITE_ARQUIVO);
  if (grande) throw new Error(`“${grande.name}” passa de 25 MB, o limite por arquivo.`);
  if (arquivos.length > MAX_ANEXOS) throw new Error(`No máximo ${MAX_ANEXOS} arquivos por observação.`);
  const ref = doc(collection(db, OBSERVACOES));
  const anexos: AnexoObservacao[] = [];
  try {
    for (const [indice, arquivo] of arquivos.entries()) {
      const caminho = `logistica/observacoes/${ref.id}/${indice + 1}-${arquivo.name.replace(/[/\\]/g, '_')}`;
      const tipo = arquivo.type || 'application/octet-stream';
      const alvo = refArquivo(storage, caminho);
      await uploadBytes(alvo, arquivo, { contentType: tipo, contentDisposition: `inline; filename*=UTF-8''${encodeURIComponent(arquivo.name)}` });
      anexos.push({ caminho, url: await getDownloadURL(alvo), nome: arquivo.name, tipo, tamanho: arquivo.size });
      aoEnviar?.(indice + 1);
    }
    await setDoc(ref, {
      schemaVersion: 1, programacaoId, texto: textoObservacao, anexos, autor, criadoEm: serverTimestamp(),
      ...(marcados.length ? { marcados: [...marcados] } : {}),
    });
  } catch (error) {
    await apagarArquivos(anexos).catch(() => undefined);
    throw error;
  }
}

/**
 * O autor corrige o texto (os arquivos ficam). `marcados` é a lista nova: quem entrou agora recebe o aviso no sino
 * (Function logisticaObservacaoMencaoEditada); sem ninguém marcado, o campo sai.
 */
export async function editarObservacao(observacaoId: string, textoObservacao: string, marcados: readonly string[]): Promise<void> {
  await updateDoc(doc(db, OBSERVACOES, observacaoId), {
    texto: textoObservacao,
    marcados: marcados.length ? [...marcados] : deleteField(),
    editadoEm: serverTimestamp(),
  });
}

export async function excluirObservacao(observacao: Observacao): Promise<void> {
  await excluirObservacaoComArquivos(observacao);
}
