import { after, before, test } from 'node:test';
import { readFile } from 'node:fs/promises';
import { assertFails, assertSucceeds, initializeTestEnvironment } from '@firebase/rules-unit-testing';
import {
  Timestamp, addDoc, collection, deleteDoc, doc, getDoc, getDocs, query, serverTimestamp, setDoc, updateDoc, where,
} from 'firebase/firestore';

// Almoxarifado › Movimentação (Manuscript 01_FIRESTORE/COLECOES/almoxarifado-movimentacoes.md): um documento por visita.
// Área almoxarifado: 'ver' lê; 'editar' abre a visita e a fecha uma vez com o motivo, assinando com o próprio uid.
const projectId = 'demo-firebase-rules';
let env;

const identities = {
  adm2: 'uid-mv-adm2',
  editar: 'uid-mv-editar',
  ver: 'uid-mv-ver',
  mecanica: 'uid-mv-mecanica',
  inativo: 'uid-mv-inativo',
};

const dbAs = (name) => env.authenticatedContext(identities[name]).firestore();
const pessoa = (name) => ({ uid: identities[name], nome: name });
const COL = 'almoxarifado-movimentacoes';

const entrada = (autor, extra = {}) => ({
  schemaVersion: 1, pessoa: { id: '123', nome: 'Ana Lima' }, entrouEm: serverTimestamp(), entradaPor: pessoa(autor),
  saiuEm: null, saidaPor: null, motivo: '', ...extra,
});
const saida = (autor, extra = {}) => ({ saiuEm: serverTimestamp(), saidaPor: pessoa(autor), motivo: 'Buscar luvas', ...extra });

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
    const t = Timestamp.fromMillis(1000);
    for (const id of ['aberta-1', 'aberta-2', 'aberta-3']) {
      await setDoc(doc(db, COL, id), { ...entrada('adm2'), entrouEm: t });
    }
    await setDoc(doc(db, COL, 'fechada'), { ...entrada('adm2'), entrouEm: t, saiuEm: Timestamp.fromMillis(2000), saidaPor: pessoa('adm2'), motivo: 'Luvas' });
  });
});

after(async () => env?.cleanup());

test('[firestore] almoxarifado-movimentacoes: the almoxarifado area reads (also the open-visits query); others do not', async () => {
  await assertSucceeds(getDocs(query(collection(dbAs('ver'), COL), where('saiuEm', '==', null))));
  await assertSucceeds(getDoc(doc(dbAs('adm2'), COL, 'fechada')));
  await assertFails(getDocs(collection(dbAs('mecanica'), COL)));
  await assertFails(getDoc(doc(dbAs('inativo'), COL, 'aberta-1')));
});

test('[firestore] almoxarifado-movimentacoes: editar opens a visit signed by itself, at server time, with no exit', async () => {
  const col = collection(dbAs('editar'), COL);
  await assertSucceeds(addDoc(col, entrada('editar')));
  await assertSucceeds(addDoc(collection(dbAs('adm2'), COL), entrada('adm2')));
  await assertFails(addDoc(col, entrada('adm2')));
  await assertFails(addDoc(col, entrada('editar', { entrouEm: Timestamp.fromMillis(5) })));
  await assertFails(addDoc(col, entrada('editar', { saiuEm: serverTimestamp(), saidaPor: pessoa('editar'), motivo: 'x' })));
  await assertFails(addDoc(col, entrada('editar', { motivo: 'x' })));
  await assertFails(addDoc(col, entrada('editar', { pessoa: { id: '', nome: 'Ana' } })));
  await assertFails(addDoc(col, entrada('editar', { pessoa: { id: '1', nome: '' } })));
  await assertFails(addDoc(col, entrada('editar', { pessoa: { id: '1', nome: 'Ana', extra: 1 } })));
  await assertFails(addDoc(col, entrada('editar', { extra: true })));
  await assertFails(addDoc(col, entrada('editar', { schemaVersion: 2 })));
  await assertFails(addDoc(collection(dbAs('ver'), COL), entrada('ver')));
  await assertFails(addDoc(collection(dbAs('mecanica'), COL), entrada('mecanica')));
  await assertFails(addDoc(collection(dbAs('inativo'), COL), entrada('inativo')));
});

test('[firestore] almoxarifado-movimentacoes: editar closes an open visit once, with a reason, signed by itself', async () => {
  const ref = (name, id) => doc(dbAs(name), COL, id);
  await assertFails(updateDoc(ref('ver', 'aberta-1'), saida('ver')));
  await assertFails(updateDoc(ref('editar', 'aberta-1'), saida('adm2')));
  await assertFails(updateDoc(ref('editar', 'aberta-1'), saida('editar', { motivo: '' })));
  await assertFails(updateDoc(ref('editar', 'aberta-1'), saida('editar', { motivo: 'x'.repeat(501) })));
  await assertFails(updateDoc(ref('editar', 'aberta-1'), saida('editar', { saiuEm: Timestamp.fromMillis(5) })));
  await assertFails(updateDoc(ref('editar', 'aberta-1'), { ...saida('editar'), pessoa: { id: '9', nome: 'Outro' } }));
  await assertFails(updateDoc(ref('editar', 'aberta-1'), { ...saida('editar'), entrouEm: serverTimestamp() }));
  await assertSucceeds(updateDoc(ref('editar', 'aberta-1'), saida('editar')));
  await assertFails(updateDoc(ref('editar', 'aberta-1'), saida('editar', { motivo: 'Outro motivo' })));
  await assertFails(updateDoc(ref('adm2', 'fechada'), saida('adm2')));
  await assertSucceeds(updateDoc(ref('adm2', 'aberta-2'), saida('adm2')));
});

test('[firestore] almoxarifado-movimentacoes: nobody deletes', async () => {
  await assertFails(deleteDoc(doc(dbAs('adm2'), COL, 'aberta-3')));
  await assertFails(deleteDoc(doc(dbAs('editar'), COL, 'fechada')));
});
