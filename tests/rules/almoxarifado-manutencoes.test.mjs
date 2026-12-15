import { after, before, test } from 'node:test';
import { readFile } from 'node:fs/promises';
import { assertFails, assertSucceeds, initializeTestEnvironment } from '@firebase/rules-unit-testing';
import { Timestamp, addDoc, collection, deleteDoc, doc, getDoc, getDocs, serverTimestamp, setDoc, updateDoc } from 'firebase/firestore';

// Almoxarifado › Manutenções (Manuscript 01_FIRESTORE/COLECOES/almoxarifado-manutencoes.md): um documento por manutenção.
// Área almoxarifado: 'ver' lê, 'editar' cria, corrige e apaga, assinando com o próprio uid.
const projectId = 'demo-firebase-rules';
let env;

const identities = {
  adm2: 'uid-am-adm2',
  editar: 'uid-am-editar',
  ver: 'uid-am-ver',
  mecanica: 'uid-am-mecanica', // só a área mecanica
  inativo: 'uid-am-inativo',
};

const dbAs = (name) => env.authenticatedContext(identities[name]).firestore();
const pessoa = (name) => ({ uid: identities[name], nome: name });
const assina = (name) => ({ atualizadoPor: pessoa(name), atualizadoEm: serverTimestamp() });

const manutencao = (autor, extra = {}) => ({
  schemaVersion: 1, numeroItem: 'FER-01', nomeItem: 'Furadeira', descricao: 'Troca da escova', data: '2026-12-01',
  criadoPor: pessoa(autor), registradoEm: serverTimestamp(), ...assina(autor), ...extra,
});

before(async () => {
  env = await initializeTestEnvironment({ projectId, firestore: { rules: await readFile('firestore.rules', 'utf8') } });
  await env.withSecurityRulesDisabled(async (context) => {
    const db = context.firestore();
    const funcionario = (uid, perfis, areas = {}, ativo = true) => setDoc(doc(db, 'funcionarios', uid), {
      nome: uid, email: `${uid}@example.com`, ativo, perfis: { frentista: false, adm2: false, motorista: false, ...perfis }, areas,
    });
    await funcionario(identities.adm2, { adm2: true });
    await funcionario(identities.editar, {}, { almoxarifado: 'editar' });
    await funcionario(identities.ver, {}, { almoxarifado: 'ver' });
    await funcionario(identities.mecanica, {}, { mecanica: 'editar' });
    await funcionario(identities.inativo, {}, { almoxarifado: 'editar' }, false);
    const t = Timestamp.fromMillis(1);
    for (const id of ['m-1', 'm-2']) {
      await setDoc(doc(db, 'almoxarifado-manutencoes', id), { ...manutencao('adm2'), registradoEm: t, atualizadoEm: t });
    }
  });
});

after(async () => env?.cleanup());

test('[firestore] almoxarifado-manutencoes: the almoxarifado area reads; other areas and inactive people do not', async () => {
  await assertSucceeds(getDocs(collection(dbAs('ver'), 'almoxarifado-manutencoes')));
  await assertSucceeds(getDoc(doc(dbAs('adm2'), 'almoxarifado-manutencoes', 'm-1')));
  await assertFails(getDocs(collection(dbAs('mecanica'), 'almoxarifado-manutencoes')));
  await assertFails(getDoc(doc(dbAs('inativo'), 'almoxarifado-manutencoes', 'm-1')));
});

test('[firestore] almoxarifado-manutencoes: editar creates signed by itself, with every field valid', async () => {
  const col = collection(dbAs('editar'), 'almoxarifado-manutencoes');
  await assertSucceeds(addDoc(col, manutencao('editar')));
  await assertSucceeds(addDoc(collection(dbAs('adm2'), 'almoxarifado-manutencoes'), manutencao('adm2')));
  await assertFails(addDoc(col, manutencao('adm2')));
  await assertFails(addDoc(col, { ...manutencao('editar'), criadoPor: pessoa('adm2') }));
  await assertFails(addDoc(col, manutencao('editar', { numeroItem: '' })));
  await assertFails(addDoc(col, manutencao('editar', { numeroItem: 'x'.repeat(41) })));
  await assertFails(addDoc(col, manutencao('editar', { nomeItem: '' })));
  await assertFails(addDoc(col, manutencao('editar', { descricao: '' })));
  await assertFails(addDoc(col, manutencao('editar', { descricao: 'x'.repeat(2001) })));
  await assertFails(addDoc(col, manutencao('editar', { data: '01/12/2026' })));
  await assertSucceeds(addDoc(col, manutencao('editar', { emUsoPor: 'Ana Lima' })));
  await assertSucceeds(addDoc(col, manutencao('editar', { emUsoPor: '' })));
  await assertFails(addDoc(col, manutencao('editar', { emUsoPor: 'x'.repeat(201) })));
  await assertFails(addDoc(col, manutencao('editar', { emUsoPor: 7 })));
  await assertFails(addDoc(col, manutencao('editar', { extra: true })));
  await assertFails(addDoc(col, manutencao('editar', { schemaVersion: 2 })));
  await assertFails(addDoc(collection(dbAs('ver'), 'almoxarifado-manutencoes'), manutencao('ver')));
  await assertFails(addDoc(collection(dbAs('mecanica'), 'almoxarifado-manutencoes'), manutencao('mecanica')));
  await assertFails(addDoc(collection(dbAs('inativo'), 'almoxarifado-manutencoes'), manutencao('inativo')));
});

test('[firestore] almoxarifado-manutencoes: editar corrects signed by itself; who created and when stay', async () => {
  const ref = doc(dbAs('editar'), 'almoxarifado-manutencoes', 'm-1');
  await assertSucceeds(updateDoc(ref, { descricao: 'Troca da escova e do cabo', data: '2026-11-30', ...assina('editar') }));
  // Documento antigo, sem emUsoPor: a correção pode acrescentá-lo.
  await assertSucceeds(updateDoc(ref, { emUsoPor: 'Bruno', ...assina('editar') }));
  await assertFails(updateDoc(ref, { emUsoPor: 'x'.repeat(201), ...assina('editar') }));
  await assertFails(updateDoc(ref, { descricao: 'Sem assinatura' }));
  await assertFails(updateDoc(ref, { descricao: 'Assinado por outro', ...assina('adm2') }));
  await assertFails(updateDoc(ref, { criadoPor: pessoa('editar'), ...assina('editar') }));
  await assertFails(updateDoc(ref, { registradoEm: serverTimestamp(), ...assina('editar') }));
  await assertFails(updateDoc(ref, { nomeItem: '', ...assina('editar') }));
  await assertFails(updateDoc(doc(dbAs('ver'), 'almoxarifado-manutencoes', 'm-1'), { descricao: 'x', ...assina('ver') }));
});

test('[firestore] almoxarifado-manutencoes: externa goes through its stages, with every field valid', async () => {
  const col = collection(dbAs('editar'), 'almoxarifado-manutencoes');
  const externa = (extra = {}) => ({
    status: 'aguardando', problema: 'Parou de funcionar', oficina: '', enviadoEm: '', orcamento: null, concluidoEm: '', compradoEm: '', precoNovo: null, ...extra,
  });
  const nova = (extra, campos = {}) => manutencao('editar', { descricao: '', externa: externa(extra), ...campos });
  const ref = await assertSucceeds(addDoc(col, nova()));
  const enviado = externa({ status: 'enviado', oficina: 'COPARE', enviadoEm: '2026-12-02', orcamento: 111.72, precoNovo: 880 });
  await assertSucceeds(updateDoc(ref, { externa: enviado, ...assina('editar') }));
  await assertSucceeds(updateDoc(ref, { externa: { ...enviado, status: 'reparado', concluidoEm: '2026-12-05' }, descricao: 'Troca do cabo', ...assina('editar') }));
  await assertFails(updateDoc(ref, { externa: externa(), ...assina('adm2') }));
  await assertFails(updateDoc(doc(dbAs('ver'), 'almoxarifado-manutencoes', ref.id), { externa: externa(), ...assina('ver') }));
  for (const ruim of [{ status: 'perdido' }, { problema: '' }, { problema: 'x'.repeat(1001) }, { oficina: 'x'.repeat(101) }, { enviadoEm: '02/12/2026' },
    { concluidoEm: null }, { orcamento: -1 }, { precoNovo: '880' }, { extra: 1 }]) await assertFails(addDoc(col, nova(ruim)));
  const semStatus = externa();
  delete semStatus.status;
  await assertFails(addDoc(col, nova({}, { externa: semStatus })));
  await assertFails(addDoc(col, nova({}, { externa: null })));
  await assertFails(addDoc(col, nova({}, { descricao: 'x'.repeat(2001) })));
});

test('[firestore] almoxarifado-manutencoes: editar deletes; ver and other areas do not', async () => {
  await assertFails(deleteDoc(doc(dbAs('ver'), 'almoxarifado-manutencoes', 'm-2')));
  await assertFails(deleteDoc(doc(dbAs('mecanica'), 'almoxarifado-manutencoes', 'm-2')));
  await assertSucceeds(deleteDoc(doc(dbAs('editar'), 'almoxarifado-manutencoes', 'm-2')));
});
