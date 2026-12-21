import { after, before, test } from 'node:test';
import { readFile } from 'node:fs/promises';
import { assertFails, assertSucceeds, initializeTestEnvironment } from '@firebase/rules-unit-testing';
import { Timestamp, addDoc, collection, deleteDoc, doc, getDoc, getDocs, query, serverTimestamp, setDoc, updateDoc, where } from 'firebase/firestore';

// Cronograma Mecânica (Manuscript 01_FIRESTORE/COLECOES/mecanica-tarefas.md): uma tarefa da oficina por documento.
// Área mecanica: 'ver' lê, 'editar' cria, corrige e apaga a que não começou; o mecânico lê e liga a tarefa à manutenção.
const projectId = 'demo-firebase-rules';
let env;

const identities = {
  adm2: 'uid-mt-adm2',
  editar: 'uid-mt-editar',
  ver: 'uid-mt-ver',
  mecanico: 'uid-mt-mecanico', // só a credencial mecanico, sem a área
  mecanico2: 'uid-mt-mecanico2',
  motorista: 'uid-mt-motorista',
  almox: 'uid-mt-almox',
  inativo: 'uid-mt-inativo',
};

const dbAs = (name) => env.authenticatedContext(identities[name]).firestore();
const pessoa = (name) => ({ uid: identities[name], nome: name });
const assina = (name) => ({ atualizadoPor: pessoa(name), atualizadoEm: serverTimestamp() });
const veiculo = { id: 'v-1', categoria: 'PLACA', identificador: 'IVK1A23', nome: 'Caminhão Munck' };

const nova = (autor, extra = {}) => ({
  schemaVersion: 1, nome: 'baixar câmbio', veiculo, categoria: 'cambio_transmissao', prioridade: 'alta', status: 'aguardando',
  aberta: true, mecanicos: [{ uid: 'm', nome: 'Welinton' }], data: '2026-12-20', observacao: '', manutencaoId: null,
  comecadaEm: null, comecadaPor: null, concluidaEm: null, origem: 'web', friday: null,
  criadoEm: serverTimestamp(), criadoPor: pessoa(autor), ...assina(autor), ...extra,
});

before(async () => {
  env = await initializeTestEnvironment({ projectId, firestore: { rules: await readFile('firestore.rules', 'utf8') } });
  await env.withSecurityRulesDisabled(async (context) => {
    const db = context.firestore();
    const funcionario = (uid, perfis, areas = {}, ativo = true) => setDoc(doc(db, 'funcionarios', uid), {
      nome: uid, email: `${uid}@example.com`, ativo, perfis: { frentista: false, adm2: false, motorista: false, ...perfis }, areas,
    });
    await funcionario(identities.adm2, { adm2: true });
    await funcionario(identities.editar, {}, { mecanica: 'editar' });
    await funcionario(identities.ver, {}, { mecanica: 'ver' });
    await funcionario(identities.mecanico, { mecanico: true });
    await funcionario(identities.mecanico2, { mecanico: true });
    await funcionario(identities.motorista, { motorista: true });
    await funcionario(identities.almox, {}, { almoxarifado: 'editar' });
    await funcionario(identities.inativo, { mecanico: true }, { mecanica: 'editar' }, false);
    const t = Timestamp.fromMillis(1);
    const base = { ...nova('adm2'), criadoEm: t, atualizadoEm: t };
    for (const id of ['t-1', 't-2', 't-3', 't-apagar']) await setDoc(doc(db, 'mecanica-tarefas', id), base);
    await setDoc(doc(db, 'mecanica-tarefas', 't-feita'), { ...base, status: 'feito', aberta: false, concluidaEm: '2026-12-10' });
    for (const id of ['t-comecada', 't-comecada-2']) {
      await setDoc(doc(db, 'mecanica-tarefas', id), { ...base, manutencaoId: 'r-1', comecadaEm: t, comecadaPor: pessoa('mecanico') });
    }
    await setDoc(doc(db, 'mecanica-tarefas', 't-friday'), { ...base, origem: 'friday', friday: { itemId: 1, pessoas: ['Welinton'], sessoes: [] } });
  });
});

after(async () => env?.cleanup());

test('[firestore] mecanica-tarefas: the mecanica area and the mecânico read; others do not', async () => {
  await assertSucceeds(getDocs(collection(dbAs('ver'), 'mecanica-tarefas')));
  await assertSucceeds(getDocs(query(collection(dbAs('mecanico'), 'mecanica-tarefas'), where('aberta', '==', true))));
  await assertSucceeds(getDoc(doc(dbAs('adm2'), 'mecanica-tarefas', 't-1')));
  await assertFails(getDocs(collection(dbAs('motorista'), 'mecanica-tarefas')));
  await assertFails(getDocs(collection(dbAs('almox'), 'mecanica-tarefas')));
  await assertFails(getDoc(doc(dbAs('inativo'), 'mecanica-tarefas', 't-1')));
});

test('[firestore] mecanica-tarefas: editar creates a web task signed by itself, not started', async () => {
  const col = collection(dbAs('editar'), 'mecanica-tarefas');
  await assertSucceeds(addDoc(col, nova('editar')));
  await assertSucceeds(addDoc(col, nova('editar', { veiculo: null, categoria: null, prioridade: null, data: null, mecanicos: [] })));
  await assertSucceeds(addDoc(col, nova('editar', { status: 'feito', aberta: false, concluidaEm: '2026-12-17' })));
  await assertFails(addDoc(col, nova('adm2')), 'signed by someone else');
  await assertFails(addDoc(collection(dbAs('ver'), 'mecanica-tarefas'), nova('ver')), 'ver does not write');
  await assertFails(addDoc(collection(dbAs('mecanico'), 'mecanica-tarefas'), nova('mecanico')), 'the mecânico does not create');
  await assertFails(addDoc(col, nova('editar', { origem: 'friday' })), 'only the import brings Friday tasks');
  await assertFails(addDoc(col, nova('editar', { friday: { itemId: 1 } })));
  await assertFails(addDoc(col, nova('editar', { manutencaoId: 'r-9' })), 'born not started');
  await assertFails(addDoc(col, { ...nova('editar'), criadoEm: Timestamp.fromMillis(5) }));
});

test('[firestore] mecanica-tarefas: invalid fields are refused', async () => {
  const col = collection(dbAs('editar'), 'mecanica-tarefas');
  await assertFails(addDoc(col, nova('editar', { nome: '' })));
  await assertFails(addDoc(col, nova('editar', { nome: 'x'.repeat(301) })));
  await assertFails(addDoc(col, nova('editar', { status: 'responsavel' })));
  await assertFails(addDoc(col, nova('editar', { status: 'feito' })), 'aberta follows the status');
  await assertFails(addDoc(col, nova('editar', { prioridade: 'urgente' })));
  await assertFails(addDoc(col, nova('editar', { categoria: 'pintura' })));
  await assertFails(addDoc(col, nova('editar', { data: '20/12/2026' })));
  await assertFails(addDoc(col, nova('editar', { veiculo: { id: 'v', placa: 'x' } })));
  await assertFails(addDoc(col, nova('editar', { observacao: 'x'.repeat(2001) })));
  await assertFails(addDoc(col, nova('editar', { extra: true })));
  const { data, ...semData } = nova('editar');
  void data;
  await assertFails(addDoc(col, semData), 'every field is present, even when empty');
});

test('[firestore] mecanica-tarefas: editar corrects and may only undo the link with the manutenção', async () => {
  const ref = (id, quem = 'editar') => doc(dbAs(quem), 'mecanica-tarefas', id);
  await assertSucceeds(updateDoc(ref('t-1'), { status: 'parado', prioridade: 'critica', ...assina('editar') }));
  await assertSucceeds(updateDoc(ref('t-1'), { status: 'feito', aberta: false, concluidaEm: '2026-12-17', ...assina('editar') }));
  await assertSucceeds(updateDoc(ref('t-friday'), { nome: 'corrigido', ...assina('editar') }));
  await assertFails(updateDoc(ref('t-friday'), { origem: 'web', ...assina('editar') }));
  await assertFails(updateDoc(ref('t-1'), { criadoPor: pessoa('editar'), ...assina('editar') }));
  await assertFails(updateDoc(ref('t-2'), { manutencaoId: 'r-5', ...assina('editar') }), 'editar does not start');
  await assertFails(updateDoc(ref('t-2'), { status: 'parado', ...assina('adm2') }), 'signed by someone else');
  await assertFails(updateDoc(ref('t-2', 'ver'), { status: 'parado', ...assina('ver') }));
  await assertSucceeds(updateDoc(ref('t-comecada'), { manutencaoId: null, comecadaEm: null, comecadaPor: null, ...assina('editar') }));
});

test('[firestore] mecanica-tarefas: the mecânico links an open task to the manutenção, and undoes only his own', async () => {
  const ref = (id, quem = 'mecanico') => doc(dbAs(quem), 'mecanica-tarefas', id);
  const comecar = (quem, id = 'r-2') => ({ manutencaoId: id, comecadaEm: serverTimestamp(), comecadaPor: pessoa(quem), ...assina(quem) });
  const desfazer = (quem) => ({ manutencaoId: null, comecadaEm: null, comecadaPor: null, ...assina(quem) });
  await assertFails(updateDoc(ref('t-feita'), comecar('mecanico')), 'a finished task is not started');
  await assertFails(updateDoc(ref('t-2'), { ...comecar('mecanico'), status: 'andamento' }), 'nothing else changes');
  await assertFails(updateDoc(ref('t-2'), comecar('mecanico2')), 'signed by someone else');
  await assertFails(updateDoc(ref('t-2', 'motorista'), comecar('motorista')));
  await assertSucceeds(updateDoc(ref('t-2'), comecar('mecanico')));
  await assertFails(updateDoc(ref('t-2', 'mecanico2'), comecar('mecanico2', 'r-3')), 'already started');
  await assertFails(updateDoc(ref('t-2', 'mecanico2'), desfazer('mecanico2')), 'only who started undoes');
  await assertSucceeds(updateDoc(ref('t-2'), desfazer('mecanico')));
  await assertSucceeds(updateDoc(ref('t-3', 'adm2'), comecar('adm2')));
});

test('[firestore] mecanica-tarefas: editar deletes a task that did not start', async () => {
  await assertFails(deleteDoc(doc(dbAs('editar'), 'mecanica-tarefas', 't-comecada-2')));
  await assertFails(deleteDoc(doc(dbAs('ver'), 'mecanica-tarefas', 't-apagar')));
  await assertFails(deleteDoc(doc(dbAs('mecanico'), 'mecanica-tarefas', 't-apagar')));
  await assertSucceeds(deleteDoc(doc(dbAs('editar'), 'mecanica-tarefas', 't-apagar')));
});

test('[firestore] mecanica-tarefas: a task opened from a checklist damage keeps the link (2026-12-17)', async () => {
  const col = collection(dbAs('editar'), 'mecanica-tarefas');
  const checklist = { id: 'chk-1', itemId: 'pneus', item: 'Pneus' };
  await assertFails(addDoc(col, nova('editar', { checklist: { ...checklist, fotos: [] } })));
  await assertFails(addDoc(col, nova('editar', { checklist: { id: 'chk-1', itemId: 'pneus' } })));
  await assertFails(addDoc(col, nova('editar', { checklist: { ...checklist, item: '' } })));
  await assertFails(addDoc(collection(dbAs('mecanico'), 'mecanica-tarefas'), nova('mecanico', { checklist })), 'still only editar creates');
  const ref = await assertSucceeds(addDoc(col, nova('editar', { checklist })));
  await assertSucceeds(getDocs(query(collection(dbAs('mecanico'), 'mecanica-tarefas'), where('checklist.id', '==', 'chk-1'))));
  await assertSucceeds(updateDoc(doc(dbAs('editar'), 'mecanica-tarefas', ref.id), { status: 'andamento', ...assina('editar') }));
  await assertFails(updateDoc(doc(dbAs('editar'), 'mecanica-tarefas', ref.id), { checklist: { ...checklist, item: 'Outro' }, ...assina('editar') }));
  await assertFails(updateDoc(doc(dbAs('editar'), 'mecanica-tarefas', 't-1'), { checklist, ...assina('editar') }));
});

test('[firestore] mecanica-tarefas: Fábrica ou Terceirizado is optional and only those two (2026-12-17)', async () => {
  const col = collection(dbAs('editar'), 'mecanica-tarefas');
  await assertFails(addDoc(col, nova('editar', { local: 'oficina' })));
  await assertFails(addDoc(col, nova('editar', { local: null })), 'whoever did not choose does not write the key');
  const ref = await assertSucceeds(addDoc(col, nova('editar', { local: 'terceirizado' })));
  await assertSucceeds(updateDoc(doc(dbAs('editar'), 'mecanica-tarefas', ref.id), { local: 'fabrica', ...assina('editar') }));
  await assertFails(updateDoc(doc(dbAs('editar'), 'mecanica-tarefas', ref.id), { local: 'outro', ...assina('editar') }));
  await assertSucceeds(updateDoc(doc(dbAs('editar'), 'mecanica-tarefas', 't-2'), { local: 'terceirizado', ...assina('editar') }), 'an old task gets it');
  await assertFails(updateDoc(doc(dbAs('mecanico'), 'mecanica-tarefas', 't-3'), { local: 'fabrica', ...assina('mecanico') }), 'the mecânico only links');
});
