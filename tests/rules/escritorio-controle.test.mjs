import { after, before, test } from 'node:test';
import { readFile } from 'node:fs/promises';
import { assertFails, assertSucceeds, initializeTestEnvironment } from '@firebase/rules-unit-testing';
import { Timestamp, addDoc, collection, deleteDoc, doc, getDoc, getDocs, serverTimestamp, setDoc, updateDoc, writeBatch } from 'firebase/firestore';

// Escritório › Controle (Manuscript 01_FIRESTORE/COLECOES/escritorio-controle.md): um documento por lançamento.
// Área escritorio: 'ver' lê, 'editar' cria, corrige, paga e apaga, assinando com o próprio uid. Nada é obrigatório.
const projectId = 'demo-firebase-rules';
let env;

const identities = {
  adm2: 'uid-ec-adm2',
  editar: 'uid-ec-editar',
  ver: 'uid-ec-ver',
  engenharia: 'uid-ec-engenharia', // só a área engenharia
  almox: 'uid-ec-almox', // só a área almoxarifado
  inativo: 'uid-ec-inativo',
};

const dbAs = (name) => env.authenticatedContext(identities[name]).firestore();
const pessoa = (name) => ({ uid: identities[name], nome: name });
const assina = (name) => ({ atualizadoPor: pessoa(name), atualizadoEm: serverTimestamp() });

const vazio = (autor, extra = {}) => ({
  schemaVersion: 1, tipo: '', obraId: '', obraNome: '', mestreId: '', mestreNome: '', descricao: '', valor: null,
  vencimento: '', pagoEm: '', serieId: '', serieOrdem: 0,
  criadoPor: pessoa(autor), registradoEm: serverTimestamp(), ...assina(autor), ...extra,
});
const completo = (autor, extra = {}) => vazio(autor, {
  tipo: 'aluguel', obraId: 'obra-1', obraNome: 'SINIMBU', mestreId: 'dine', mestreNome: 'DINE', descricao: 'Casa', valor: 1500,
  vencimento: '2026-12-10', ...extra,
});

before(async () => {
  env = await initializeTestEnvironment({ projectId, firestore: { rules: await readFile('firestore.rules', 'utf8') } });
  await env.withSecurityRulesDisabled(async (context) => {
    const db = context.firestore();
    const funcionario = (uid, perfis, areas = {}, ativo = true) => setDoc(doc(db, 'funcionarios', uid), {
      nome: uid, email: `${uid}@example.com`, ativo, perfis: { frentista: false, adm2: false, motorista: false, ...perfis }, areas,
    });
    await funcionario(identities.adm2, { adm2: true });
    await funcionario(identities.editar, {}, { escritorio: 'editar' });
    await funcionario(identities.ver, {}, { escritorio: 'ver' });
    await funcionario(identities.engenharia, {}, { engenharia: 'editar' });
    await funcionario(identities.almox, {}, { almoxarifado: 'editar' });
    await funcionario(identities.inativo, {}, { escritorio: 'editar' }, false);
    const t = Timestamp.fromMillis(1);
    for (const id of ['c-1', 'c-2']) {
      await setDoc(doc(db, 'escritorio-controle', id), { ...completo('adm2'), registradoEm: t, atualizadoEm: t });
    }
    await setDoc(doc(db, 'monday-mestres', 'dine'), { nome: 'DINE', cor: '376f55' });
  });
});

after(async () => env?.cleanup());

test('[firestore] escritorio-controle: the escritorio area reads; other areas and inactive people do not', async () => {
  await assertSucceeds(getDocs(collection(dbAs('ver'), 'escritorio-controle')));
  await assertSucceeds(getDoc(doc(dbAs('adm2'), 'escritorio-controle', 'c-1')));
  await assertFails(getDocs(collection(dbAs('almox'), 'escritorio-controle')));
  await assertFails(getDoc(doc(dbAs('inativo'), 'escritorio-controle', 'c-1')));
});

test('[firestore] escritorio-controle: editar creates signed by itself; nothing is required', async () => {
  const col = collection(dbAs('editar'), 'escritorio-controle');
  await assertSucceeds(addDoc(col, vazio('editar')));
  await assertSucceeds(addDoc(col, completo('editar')));
  await assertSucceeds(addDoc(collection(dbAs('adm2'), 'escritorio-controle'), completo('adm2', { pagoEm: '2026-12-09', valor: 89.9 })));
  await assertFails(addDoc(col, completo('adm2')), 'signed by someone else');
  await assertFails(addDoc(collection(dbAs('ver'), 'escritorio-controle'), completo('ver')), 'ver does not write');
  await assertFails(addDoc(collection(dbAs('inativo'), 'escritorio-controle'), completo('inativo')));
});

test('[firestore] escritorio-controle: invalid fields are refused', async () => {
  const col = collection(dbAs('editar'), 'escritorio-controle');
  await assertFails(addDoc(col, completo('editar', { tipo: 'piscina' })));
  await assertFails(addDoc(col, completo('editar', { valor: -1 })));
  await assertFails(addDoc(col, completo('editar', { valor: '1500' })));
  await assertFails(addDoc(col, completo('editar', { vencimento: '10/12/2026' })));
  await assertFails(addDoc(col, completo('editar', { pagoEm: 'hoje' })));
  await assertFails(addDoc(col, completo('editar', { serieOrdem: 61 })));
  await assertFails(addDoc(col, completo('editar', { descricao: 'x'.repeat(501) })));
  await assertFails(addDoc(col, completo('editar', { extra: true })));
  const { valor, ...semValor } = completo('editar');
  void valor;
  await assertFails(addDoc(col, semValor), 'every field is present, even when empty');
  await assertFails(addDoc(col, { ...completo('editar'), registradoEm: Timestamp.fromMillis(5) }));
});

test('[firestore] escritorio-controle: a series is created in one batch', async () => {
  const db = dbAs('editar');
  const refs = [0, 1, 2].map(() => doc(collection(db, 'escritorio-controle')));
  const lote = writeBatch(db);
  refs.forEach((ref, i) => lote.set(ref, completo('editar', { vencimento: `2027-0${i + 1}-10`, serieId: refs[0].id, serieOrdem: i })));
  await assertSucceeds(lote.commit());
});

test('[firestore] escritorio-controle: editar corrects and pays; author, creation and series do not change', async () => {
  const ref = doc(dbAs('editar'), 'escritorio-controle', 'c-1');
  await assertSucceeds(updateDoc(ref, { pagoEm: '2026-12-14', ...assina('editar') }));
  await assertSucceeds(updateDoc(ref, { valor: 1600, descricao: 'Casa nova', pagoEm: '', ...assina('editar') }));
  await assertFails(updateDoc(ref, { pagoEm: '2026-12-14', ...assina('adm2') }), 'signed by someone else');
  await assertFails(updateDoc(ref, { criadoPor: pessoa('editar'), ...assina('editar') }));
  await assertFails(updateDoc(ref, { serieId: 'outra', ...assina('editar') }));
  await assertFails(updateDoc(ref, { serieOrdem: 3, ...assina('editar') }));
  await assertFails(updateDoc(doc(dbAs('ver'), 'escritorio-controle', 'c-1'), { pagoEm: '2026-12-14', ...assina('ver') }));
});

test('[firestore] escritorio-controle: paid in the caixa or the banco; old records without pagoNo still update', async () => {
  const col = collection(dbAs('editar'), 'escritorio-controle');
  await assertSucceeds(addDoc(col, completo('editar', { pagoEm: '2026-12-16', pagoNo: 'caixa' })));
  await assertSucceeds(addDoc(col, completo('editar', { pagoNo: '' })));
  await assertFails(addDoc(col, completo('editar', { pagoEm: '2026-12-16', pagoNo: 'pix' })), 'unknown place');
  await assertFails(addDoc(col, completo('editar', { pagoNo: 'banco' })), 'pagoNo while unpaid');
  const ref = doc(dbAs('editar'), 'escritorio-controle', 'c-1');
  await assertSucceeds(updateDoc(ref, { pagoEm: '2026-12-16', pagoNo: 'banco', ...assina('editar') }));
  await assertFails(updateDoc(ref, { pagoEm: '', ...assina('editar') }), 'unpaid keeps the banco');
  await assertSucceeds(updateDoc(ref, { pagoEm: '', pagoNo: '', ...assina('editar') }));
});

test('[firestore] escritorio-controle: editar deletes; ver and other areas do not', async () => {
  await assertFails(deleteDoc(doc(dbAs('ver'), 'escritorio-controle', 'c-2')));
  await assertFails(deleteDoc(doc(dbAs('almox'), 'escritorio-controle', 'c-2')));
  await assertSucceeds(deleteDoc(doc(dbAs('editar'), 'escritorio-controle', 'c-2')));
});

test('[firestore] monday-mestres: the escritorio area reads the mestres (to pick one) but does not write', async () => {
  await assertSucceeds(getDocs(collection(dbAs('ver'), 'monday-mestres')));
  await assertSucceeds(getDocs(collection(dbAs('engenharia'), 'monday-mestres')));
  await assertFails(getDocs(collection(dbAs('almox'), 'monday-mestres')));
  await assertFails(setDoc(doc(dbAs('editar'), 'monday-mestres', 'novo'), { nome: 'NOVO', cor: '123456' }));
});
