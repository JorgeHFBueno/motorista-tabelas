import { after, before, test } from 'node:test';
import { readFile } from 'node:fs/promises';
import { assertFails, assertSucceeds, initializeTestEnvironment } from '@firebase/rules-unit-testing';
import { Timestamp, collection, deleteDoc, doc, getDoc, getDocs, serverTimestamp, setDoc, updateDoc } from 'firebase/firestore';

// Escritório › DDA (Manuscript 01_FIRESTORE/COLECOES/escritorio-dda.md): decisão por boleto e regra por fornecedor.
// Só quem EDITA o Escritório lê e grava; 'ver' (o Controle) não vê os boletos. Dados sintéticos.
let env;
const identities = { adm2: 'uid-dda-adm2', editar: 'uid-dda-editar', ver: 'uid-dda-ver', compras: 'uid-dda-compras', inativo: 'uid-dda-inativo' };
const dbAs = (name) => env.authenticatedContext(identities[name]).firestore();
const pessoa = (name) => ({ uid: identities[name], nome: name });
const assina = (name) => ({ atualizadoPor: pessoa(name), atualizadoEm: serverTimestamp() });
const nasce = (name) => ({ criadoPor: pessoa(name), registradoEm: serverTimestamp(), ...assina(name) });
const ID = '0123456789abcdef';
const CNPJ = '12345678000199';
const decisao = (autor, extra = {}) => ({
  schemaVersion: 1, boleto: ID, empresa: 'Empresa A', fornecedor: 'Fornecedor A', documento: CNPJ, valor: 100.5, vencimento: '2026-12-28', numero: 'NF 1',
  decisao: 'lancar', responsavel: { uid: 'outra', nome: 'Outra pessoa' }, observacao: '', ...nasce(autor), ...extra,
});
const regra = (autor, extra = {}) => ({ schemaVersion: 1, documento: CNPJ, nome: 'Fornecedor A', indevida: true, observacao: 'oferta', ...nasce(autor), ...extra });
const D = 'escritorio-dda-decisoes';
const R = 'escritorio-dda-regras';

before(async () => {
  env = await initializeTestEnvironment({ projectId: 'demo-firebase-rules', firestore: { rules: await readFile('firestore.rules', 'utf8') } });
  await env.withSecurityRulesDisabled(async (context) => {
    const db = context.firestore();
    const funcionario = (uid, perfis, areas = {}, ativo = true) => setDoc(doc(db, 'funcionarios', uid), {
      nome: uid, email: `${uid}@example.com`, ativo, perfis: { frentista: false, adm2: false, motorista: false, ...perfis }, areas,
    });
    await funcionario(identities.adm2, { adm2: true });
    await funcionario(identities.editar, {}, { escritorio: 'editar' });
    await funcionario(identities.ver, {}, { escritorio: 'ver' });
    await funcionario(identities.compras, {}, { compras: 'editar' });
    await funcionario(identities.inativo, {}, { escritorio: 'editar' }, false);
    const t = Timestamp.fromMillis(1);
    await setDoc(doc(db, D, 'aaaaaaaaaaaaaaaa'), { ...decisao('adm2', { boleto: 'aaaaaaaaaaaaaaaa' }), registradoEm: t, atualizadoEm: t });
    await setDoc(doc(db, 'escritorio-dda-lancamentos', ID), { status: 'simulado' });
    await setDoc(doc(db, 'escritorio-dda-robo', 'lancador'), { grava: false });
    await setDoc(doc(db, R, '99888777000166'), { ...regra('adm2', { documento: '99888777000166' }), registradoEm: t, atualizadoEm: t });
  });
});
after(async () => env?.cleanup());

test('[firestore] escritorio-dda: only who edits the escritorio area reads (ver does not see the boletos)', async () => {
  for (const c of [D, R]) {
    await assertSucceeds(getDocs(collection(dbAs('editar'), c)));
    await assertSucceeds(getDocs(collection(dbAs('adm2'), c)));
    for (const n of ['ver', 'compras', 'inativo']) await assertFails(getDocs(collection(dbAs(n), c)));
  }
  await assertFails(getDoc(doc(dbAs('ver'), D, 'aaaaaaaaaaaaaaaa')));
});

test('[firestore] escritorio-dda-lancamentos and -robo: who edits reads; only the Functions write', async () => {
  for (const [c, id] of [['escritorio-dda-lancamentos', ID], ['escritorio-dda-robo', 'lancador']]) {
    await assertSucceeds(getDoc(doc(dbAs('editar'), c, id)));
    await assertFails(getDoc(doc(dbAs('ver'), c, id)));
    await assertFails(updateDoc(doc(dbAs('adm2'), c, id), { status: 'aprovado' }));
    await assertFails(setDoc(doc(dbAs('editar'), c, 'novo'), { status: 'aprovado' }));
    await assertFails(deleteDoc(doc(dbAs('adm2'), c, id)));
  }
});

test('[firestore] escritorio-dda-decisoes: created signed, with the boleto id; invalid fields are refused', async () => {
  const ref = doc(dbAs('editar'), D, ID);
  const ruins = [
    decisao('adm2'), decisao('editar', { boleto: 'ffffffffffffffff' }), decisao('editar', { decisao: 'pagar' }), decisao('editar', { valor: -1 }), decisao('editar', { valor: '1' }),
    decisao('editar', { documento: '12345678901' }), decisao('editar', { vencimento: '28/12/2026' }), decisao('editar', { observacao: 'x'.repeat(501) }),
    decisao('editar', { responsavel: { uid: 'u' } }), decisao('editar', { responsavel: 'Ana' }), decisao('editar', { codigoBarras: '1' }), decisao('editar', { registradoEm: Timestamp.fromMillis(5) }),
  ];
  for (const r of ruins) await assertFails(setDoc(ref, r));
  await assertFails(setDoc(doc(dbAs('editar'), D, 'nao-e-id'), decisao('editar', { boleto: 'nao-e-id' })));
  await assertFails(setDoc(doc(dbAs('ver'), D, ID), decisao('ver')));
  await assertFails(setDoc(doc(dbAs('inativo'), D, ID), decisao('inativo')));
  await assertSucceeds(setDoc(ref, decisao('editar', { responsavel: null, documento: 'CPF oculto', valor: 0 })));
});

test('[firestore] escritorio-dda-decisoes: the decision changes, the boleto and the author do not; never deleted', async () => {
  const ref = doc(dbAs('editar'), D, 'aaaaaaaaaaaaaaaa');
  await assertSucceeds(updateDoc(ref, { decisao: 'aguardar_carga', responsavel: pessoa('editar'), observacao: 'chega dia 28', ...assina('editar') }));
  await assertSucceeds(updateDoc(ref, { decisao: '', responsavel: null, ...assina('editar') }));
  await assertFails(updateDoc(ref, { decisao: 'lancar' }), 'not signed now');
  await assertFails(updateDoc(ref, { decisao: 'lancar', ...assina('adm2') }), 'signed by someone else');
  for (const extra of [{ valor: 1 }, { fornecedor: 'B' }, { vencimento: '2027-01-01' }, { criadoPor: pessoa('editar') }]) await assertFails(updateDoc(ref, { ...extra, ...assina('editar') }));
  await assertFails(updateDoc(doc(dbAs('ver'), D, 'aaaaaaaaaaaaaaaa'), { decisao: 'lancar', ...assina('ver') }));
  await assertFails(deleteDoc(doc(dbAs('adm2'), D, 'aaaaaaaaaaaaaaaa')));
});

test('[firestore] escritorio-dda-regras: one per CNPJ, signed; changed and deleted by who edits', async () => {
  const ref = doc(dbAs('editar'), R, CNPJ);
  for (const r of [regra('adm2'), regra('editar', { documento: '99888777000166' }), regra('editar', { indevida: 'sim' }), regra('editar', { observacao: 'x'.repeat(501) }), regra('editar', { extra: 1 })]) await assertFails(setDoc(ref, r));
  await assertFails(setDoc(doc(dbAs('editar'), R, '12345678901'), regra('editar', { documento: '12345678901' })), 'no CPF');
  await assertSucceeds(setDoc(ref, regra('editar')));
  await assertSucceeds(updateDoc(ref, { indevida: false, observacao: 'nota menos 5%', ...assina('editar') }));
  await assertFails(updateDoc(ref, { documento: '99888777000166', ...assina('editar') }));
  await assertFails(deleteDoc(doc(dbAs('ver'), R, '99888777000166')));
  await assertSucceeds(deleteDoc(doc(dbAs('editar'), R, '99888777000166')));
});
