import { after, before, test } from 'node:test';
import { readFile } from 'node:fs/promises';
import { assertFails, assertSucceeds, initializeTestEnvironment } from '@firebase/rules-unit-testing';
import { Timestamp, addDoc, collection, deleteDoc, doc, getDoc, getDocs, query, serverTimestamp, setDoc, updateDoc, where } from 'firebase/firestore';

// Documentos do veículo (Manuscript 01_FIRESTORE/COLECOES/veiculos-documentos.md): um documento por IPVA, tacógrafo ou AET.
// Áreas mecanica ou logistica: 'ver' lê, 'editar' cria, corrige e apaga, assinando com o próprio uid; o adm2 sempre.
const projectId = 'demo-firebase-rules';
const COL = 'veiculos-documentos';
let env;

const identities = {
  adm2: 'uid-vd-adm2',
  mecanica: 'uid-vd-mecanica', // mecanica editar
  logistica: 'uid-vd-logistica', // logistica editar
  ver: 'uid-vd-ver', // mecanica ver
  almox: 'uid-vd-almox', // só almoxarifado
  inativo: 'uid-vd-inativo',
};

const dbAs = (name) => env.authenticatedContext(identities[name]).firestore();
const pessoa = (name) => ({ uid: identities[name], nome: name });
const assina = (name) => ({ atualizadoPor: pessoa(name), atualizadoEm: serverTimestamp() });

const documento = (autor, extra = {}) => ({
  schemaVersion: 1, veiculoId: 'v-1', tipo: 'tacografo', vencimento: '2027-01-14', dataAConfirmar: true,
  ano: null, valorCentavos: null, dataPagamento: '', esfera: null, implemento: '', aguardandoAprovacao: false, observacao: '',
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
    await funcionario(identities.mecanica, {}, { mecanica: 'editar' });
    await funcionario(identities.logistica, {}, { logistica: 'editar' });
    await funcionario(identities.ver, {}, { mecanica: 'ver', logistica: 'ver' });
    await funcionario(identities.almox, {}, { almoxarifado: 'editar' });
    await funcionario(identities.inativo, {}, { mecanica: 'editar' }, false);
    await setDoc(doc(db, 'veiculos-v2', 'v-1'), { identificacao: { identificador: 'JDD2J24' } });
    const t = Timestamp.fromMillis(1);
    for (const id of ['d-1', 'd-2']) await setDoc(doc(db, COL, id), { ...documento('adm2'), registradoEm: t, atualizadoEm: t });
  });
});

after(async () => env?.cleanup());

test('[firestore] veiculos-documentos: mecanica or logistica read (ver is enough); other areas and inactive people do not', async () => {
  await assertSucceeds(getDocs(query(collection(dbAs('ver'), COL), where('veiculoId', '==', 'v-1'))));
  await assertSucceeds(getDoc(doc(dbAs('logistica'), COL, 'd-1')));
  await assertSucceeds(getDoc(doc(dbAs('adm2'), COL, 'd-1')));
  await assertFails(getDocs(collection(dbAs('almox'), COL)));
  await assertFails(getDoc(doc(dbAs('inativo'), COL, 'd-1')));
});

test('[firestore] veiculos-documentos: editar creates signed by itself, for an existing vehicle, with valid fields', async () => {
  const col = (name) => collection(dbAs(name), COL);
  await assertSucceeds(addDoc(col('mecanica'), documento('mecanica')));
  await assertSucceeds(addDoc(col('logistica'), documento('logistica')));
  await assertSucceeds(addDoc(col('adm2'), documento('adm2')));
  await assertSucceeds(addDoc(col('mecanica'), documento('mecanica', { tipo: 'ipva', vencimento: '', dataAConfirmar: false, ano: 2026, valorCentavos: 123456, dataPagamento: '2026-02-10' })));
  await assertSucceeds(addDoc(col('mecanica'), documento('mecanica', { tipo: 'aet', vencimento: '', esfera: 'estadual', implemento: 'Carreta Ext IRI2453', aguardandoAprovacao: true })));
  await assertFails(addDoc(col('mecanica'), documento('logistica')));
  await assertFails(addDoc(col('mecanica'), { ...documento('mecanica'), criadoPor: pessoa('adm2') }));
  await assertFails(addDoc(col('mecanica'), documento('mecanica', { veiculoId: 'nao-existe' })));
  await assertFails(addDoc(col('mecanica'), documento('mecanica', { tipo: 'seguro' })));
  await assertFails(addDoc(col('mecanica'), documento('mecanica', { vencimento: '14/01/2027' })));
  await assertFails(addDoc(col('mecanica'), documento('mecanica', { ano: 2026.5 })));
  await assertFails(addDoc(col('mecanica'), documento('mecanica', { valorCentavos: -1 })));
  await assertFails(addDoc(col('mecanica'), documento('mecanica', { valorCentavos: 12.5 })));
  await assertFails(addDoc(col('mecanica'), documento('mecanica', { esfera: 'municipal' })));
  await assertFails(addDoc(col('mecanica'), documento('mecanica', { implemento: 'x'.repeat(61) })));
  await assertFails(addDoc(col('mecanica'), documento('mecanica', { observacao: 'x'.repeat(1001) })));
  await assertFails(addDoc(col('mecanica'), documento('mecanica', { dataAConfirmar: 'sim' })));
  await assertFails(addDoc(col('mecanica'), documento('mecanica', { extra: true })));
  await assertFails(addDoc(col('mecanica'), documento('mecanica', { schemaVersion: 2 })));
  const { dataAConfirmar: _, ...semCampo } = documento('mecanica');
  await assertFails(addDoc(col('mecanica'), semCampo));
  await assertFails(addDoc(col('ver'), documento('ver')));
  await assertFails(addDoc(col('almox'), documento('almox')));
  await assertFails(addDoc(col('inativo'), documento('inativo')));
});

test('[firestore] veiculos-documentos: editar corrects signed by itself; vehicle, creator and creation time stay', async () => {
  const ref = doc(dbAs('logistica'), COL, 'd-1');
  await assertSucceeds(updateDoc(ref, { vencimento: '2027-02-01', dataAConfirmar: false, ...assina('logistica') }));
  await assertFails(updateDoc(ref, { vencimento: '2027-02-02' }));
  await assertFails(updateDoc(ref, { vencimento: '2027-02-02', ...assina('adm2') }));
  await assertFails(updateDoc(ref, { veiculoId: 'v-1b', ...assina('logistica') }));
  await assertFails(updateDoc(ref, { criadoPor: pessoa('logistica'), ...assina('logistica') }));
  await assertFails(updateDoc(ref, { registradoEm: serverTimestamp(), ...assina('logistica') }));
  await assertFails(updateDoc(doc(dbAs('ver'), COL, 'd-1'), { observacao: 'x', ...assina('ver') }));
});

test('[firestore] veiculos-documentos: editar deletes; ver and other areas do not', async () => {
  await assertFails(deleteDoc(doc(dbAs('ver'), COL, 'd-2')));
  await assertFails(deleteDoc(doc(dbAs('almox'), COL, 'd-2')));
  await assertSucceeds(deleteDoc(doc(dbAs('mecanica'), COL, 'd-2')));
});
