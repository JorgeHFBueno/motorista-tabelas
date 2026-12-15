import { after, before, test } from 'node:test';
import { readFile } from 'node:fs/promises';
import { assertFails, assertSucceeds, initializeTestEnvironment } from '@firebase/rules-unit-testing';
import { collection, deleteDoc, doc, getDoc, getDocs, serverTimestamp, setDoc, updateDoc } from 'firebase/firestore';

// Central dos robôs (Manuscript 02_APIS_FUNCTIONS/12_CENTRAL_DOS_ROBOS.md, 2026-12-11): a automacoesApi grava tudo; quem vê
// a área automacoes lê; quem edita fecha um problema aberto ("Marcar como resolvido"), assinando; chaves auto_ só do adm2.
const projectId = 'demo-firebase-rules';
let env;

const identities = { adm2: 'uid-au-adm2', editar: 'uid-au-editar', ver: 'uid-au-ver', outra: 'uid-au-outra', inativo: 'uid-au-inativo' };
const dbAs = (name) => env.authenticatedContext(identities[name]).firestore();
const fechar = (name, extra = {}) => ({ status: 'fechado', fechadoPor: { uid: identities[name], nome: name }, fechadoEm: serverTimestamp(), ...extra });

before(async () => {
  env = await initializeTestEnvironment({ projectId, firestore: { rules: await readFile('firestore.rules', 'utf8') } });
  await env.withSecurityRulesDisabled(async (context) => {
    const db = context.firestore();
    const funcionario = (uid, perfis, areas = {}, ativo = true) => setDoc(doc(db, 'funcionarios', uid), {
      nome: uid, email: `${uid}@example.com`, ativo, perfis: { frentista: false, adm2: false, motorista: false, ...perfis }, areas,
    });
    await funcionario(identities.adm2, { adm2: true });
    await funcionario(identities.editar, {}, { automacoes: 'editar' });
    await funcionario(identities.ver, {}, { automacoes: 'ver' });
    await funcionario(identities.outra, {}, { logistica: 'editar' });
    await funcionario(identities.inativo, {}, { automacoes: 'editar' }, false);
    await setDoc(doc(db, 'automacoes', 'estado'), { robos: {} });
    await setDoc(doc(db, 'automacoes', 'cadastro'), { robos: [] });
    await setDoc(doc(db, 'automacoes-rodadas', 'conciliacao_20261210T0720'), { robo: 'conciliacao', estado: 'falha' });
    await setDoc(doc(db, 'automacoes-correcoes', 'central-robos_bee6a58'), { robos: ['conciliacao'], descricao: 'x' });
    await setDoc(doc(db, 'automacoes-avisos', 'portal_compras_525794_37355'), { robo: 'portal_compras', titulo: 'Chat novo' });
    await setDoc(doc(db, 'automacoes-processos', 'portal_compras_528056'), { robo: 'portal_compras', chave: '528056', ativo: true, vistoPor: { 'uid-au-outra-pessoa': new Date('2026-12-15T17:00:00Z') } });
    await setDoc(doc(db, 'automacoes-casos', 'pix'), { nome: 'Pix sem Aceitar' });
    for (const id of ['p1', 'p2', 'p3']) await setDoc(doc(db, 'automacoes-problemas', id), { robo: 'conciliacao', titulo: 'Pix', status: 'aberto', vigiaRecebeuEm: null });
    await setDoc(doc(db, 'automacoes-problemas', 'fechado'), { robo: 'conciliacao', titulo: 'Pix', status: 'fechado', vigiaRecebeuEm: null });
  });
});

after(async () => env?.cleanup());

test('[firestore] automacoes: the area reads everything; other areas and inactive people do not', async () => {
  for (const name of ['ver', 'editar', 'adm2']) {
    await assertSucceeds(getDoc(doc(dbAs(name), 'automacoes', 'estado')));
    await assertSucceeds(getDocs(collection(dbAs(name), 'automacoes-rodadas')));
    await assertSucceeds(getDocs(collection(dbAs(name), 'automacoes-problemas')));
    await assertSucceeds(getDocs(collection(dbAs(name), 'automacoes-casos')));
    await assertSucceeds(getDocs(collection(dbAs(name), 'automacoes-correcoes')));
    await assertSucceeds(getDocs(collection(dbAs(name), 'automacoes-avisos')));
  }
  for (const name of ['outra', 'inativo']) {
    await assertFails(getDoc(doc(dbAs(name), 'automacoes', 'estado')));
    await assertFails(getDocs(collection(dbAs(name), 'automacoes-problemas')));
    await assertFails(getDocs(collection(dbAs(name), 'automacoes-correcoes')));
    await assertFails(getDocs(collection(dbAs(name), 'automacoes-avisos')));
  }
});

test('[firestore] automacoes: only the Function writes state, rounds, reviews, fixes, notices, cases and new problems', async () => {
  const adm = dbAs('adm2');
  await assertFails(setDoc(doc(adm, 'automacoes', 'estado'), { robos: { x: 1 } }));
  await assertFails(setDoc(doc(adm, 'automacoes-rodadas', 'r1'), { robo: 'x' }));
  await assertFails(setDoc(doc(adm, 'automacoes-casos', 'c1'), { nome: 'x' }));
  await assertFails(setDoc(doc(adm, 'automacoes-correcoes', 'c1'), { robos: ['x'] }));
  await assertFails(setDoc(doc(adm, 'automacoes-avisos', 'a1'), { robo: 'x' }));
  await assertFails(deleteDoc(doc(adm, 'automacoes-avisos', 'portal_compras_525794_37355')));
  await assertFails(updateDoc(doc(adm, 'automacoes-rodadas', 'conciliacao_20261210T0720'), { revisao: { confere: true } }));
  await assertFails(setDoc(doc(adm, 'automacoes-problemas', 'novo'), { status: 'aberto' }));
  await assertFails(deleteDoc(doc(adm, 'automacoes-problemas', 'p1')));
});

test('[firestore] automacoes-problemas: whoever edits the area closes an open problem, signed, at server time', async () => {
  await assertFails(updateDoc(doc(dbAs('ver'), 'automacoes-problemas', 'p1'), fechar('ver')), 'só ver');
  await assertFails(updateDoc(doc(dbAs('editar'), 'automacoes-problemas', 'p1'), fechar('adm2')), 'em nome de outra pessoa');
  await assertFails(updateDoc(doc(dbAs('editar'), 'automacoes-problemas', 'p1'), fechar('editar', { titulo: 'Outro' })), 'mexer no título');
  await assertFails(updateDoc(doc(dbAs('editar'), 'automacoes-problemas', 'p1'), fechar('editar', { vigiaRecebeuEm: serverTimestamp() })), 'campo do vigia');
  await assertFails(updateDoc(doc(dbAs('editar'), 'automacoes-problemas', 'p1'), fechar('editar', { nota: 'x'.repeat(501) })), 'nota longa');
  await assertFails(updateDoc(doc(dbAs('editar'), 'automacoes-problemas', 'p1'), fechar('editar', { fechadoEm: new Date('2026-01-01') })), 'hora do cliente');
  await assertSucceeds(updateDoc(doc(dbAs('editar'), 'automacoes-problemas', 'p1'), fechar('editar', { nota: 'Conciliei à mão.' })));
  await assertSucceeds(updateDoc(doc(dbAs('adm2'), 'automacoes-problemas', 'p2'), fechar('adm2')));
  await assertFails(updateDoc(doc(dbAs('adm2'), 'automacoes-problemas', 'fechado'), fechar('adm2')), 'já fechado');
  await assertFails(updateDoc(doc(dbAs('outra'), 'automacoes-problemas', 'p3'), fechar('outra')), 'sem a área');
});

test('[firestore] automacoes-chaves-api: listed, created and revoked only by adm2, never deleted', async () => {
  const hash = 'e'.repeat(64);
  const chave = (extra = {}) => ({ uid: identities.adm2, nome: 'Vigia', sufixo: 'abcd', criado_por: identities.adm2, criado_em: '2026-12-11 10:00:00', revogada_em: null, ...extra });
  await assertFails(setDoc(doc(dbAs('editar'), 'automacoes-chaves-api', hash), chave({ criado_por: identities.editar })));
  await assertFails(getDocs(collection(dbAs('editar'), 'automacoes-chaves-api')));
  const adm = dbAs('adm2');
  await assertFails(setDoc(doc(adm, 'automacoes-chaves-api', 'nao-e-hash'), chave()));
  await assertFails(setDoc(doc(adm, 'automacoes-chaves-api', hash), chave({ criado_por: identities.editar })), 'em nome de outra pessoa');
  await assertFails(setDoc(doc(adm, 'automacoes-chaves-api', hash), chave({ revogada_em: '2026-12-11 10:00:00' })), 'já nasce revogada');
  await assertSucceeds(setDoc(doc(adm, 'automacoes-chaves-api', hash), chave()));
  await assertSucceeds(getDocs(collection(adm, 'automacoes-chaves-api')));
  await assertFails(updateDoc(doc(adm, 'automacoes-chaves-api', hash), { uid: identities.editar }), 'trocar a pessoa');
  await assertSucceeds(updateDoc(doc(adm, 'automacoes-chaves-api', hash), { revogada_em: '2026-12-11 11:00:00', revogada_por: identities.adm2 }));
  await assertFails(deleteDoc(doc(adm, 'automacoes-chaves-api', hash)));
});

test('[firestore] automacoes processes: who sees the area reads and marks as seen only for themselves, with the server time', async () => {
  const ref = (name) => doc(dbAs(name), 'automacoes-processos', 'portal_compras_528056');
  await assertSucceeds(getDoc(ref('ver')));
  await assertFails(getDoc(ref('outra')));
  await assertSucceeds(updateDoc(ref('ver'), { [`vistoPor.${identities.ver}`]: serverTimestamp() }));
  await assertSucceeds(updateDoc(ref('adm2'), { [`vistoPor.${identities.adm2}`]: serverTimestamp() }));
  await assertFails(updateDoc(ref('ver'), { [`vistoPor.${identities.adm2}`]: serverTimestamp() }), 'o visto de outra pessoa');
  await assertFails(updateDoc(ref('ver'), { 'vistoPor.uid-au-outra-pessoa': serverTimestamp() }));
  await assertFails(updateDoc(ref('ver'), { [`vistoPor.${identities.ver}`]: new Date('2026-12-15T12:00:00Z') }), 'hora inventada');
  await assertFails(updateDoc(ref('ver'), { [`vistoPor.${identities.ver}`]: serverTimestamp(), ativo: false }));
  await assertFails(updateDoc(ref('outra'), { [`vistoPor.${identities.outra}`]: serverTimestamp() }));
  await assertFails(setDoc(doc(dbAs('adm2'), 'automacoes-processos', 'novo'), { robo: 'x' }));
  await assertFails(deleteDoc(ref('adm2')));
});

test('[firestore] automacoes destinos: who edits the area chooses who receives each robot notice, signed', async () => {
  const destinos = (name) => doc(dbAs(name), 'automacoes', 'destinos');
  const dados = (name, extra = {}) => ({ robos: { portal_compras: ['uid-diego'] }, por: { uid: identities[name], nome: name }, em: serverTimestamp(), ...extra });
  await assertSucceeds(setDoc(destinos('editar'), dados('editar')));
  await assertSucceeds(setDoc(destinos('adm2'), dados('adm2', { robos: { portal_compras: [] } }), { merge: true }));
  await assertFails(setDoc(destinos('ver'), dados('ver')), 'só vê');
  await assertFails(setDoc(destinos('adm2'), dados('editar')), 'assinado por outro');
  await assertFails(setDoc(destinos('adm2'), dados('adm2', { em: new Date('2026-12-15T12:00:00Z') })));
  await assertFails(setDoc(destinos('adm2'), dados('adm2', { extra: 1 })));
  await assertFails(setDoc(doc(dbAs('adm2'), 'automacoes', 'estado'), dados('adm2')), 'só o documento destinos');
  await assertFails(deleteDoc(destinos('adm2')));
  await assertSucceeds(getDoc(destinos('ver')));
});
