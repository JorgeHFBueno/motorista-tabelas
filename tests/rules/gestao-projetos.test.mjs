import { after, before, test } from 'node:test';
import { readFile } from 'node:fs/promises';
import { assertFails, assertSucceeds, initializeTestEnvironment } from '@firebase/rules-unit-testing';
import { Timestamp, collection, deleteDoc, deleteField, doc, getDoc, getDocs, query, serverTimestamp, setDoc, updateDoc, where } from 'firebase/firestore';

// Gestão de Projetos (Manuscript 01_FIRESTORE/COLECOES/gestao-projetos.md): gestao-projetos (um documento por projeto,
// etapas num mapa) e gestao-projetos-config/status. Área gestao: 'ver' lê, 'editar' grava; ninguém apaga projeto.
const projectId = 'demo-firebase-rules';
let env;

const identities = {
  adm2: 'uid-gp-adm2',
  editar: 'uid-gp-editar',
  ver: 'uid-gp-ver',
  comercial: 'uid-gp-comercial', // só a área comercial
  inativo: 'uid-gp-inativo',
  participante: 'uid-gp-participante', // responsável numa etapa, sem área
  participanteInativo: 'uid-gp-participante-inativo',
  outro: 'uid-gp-outro', // ativo, sem área e fora dos projetos
};

const dbAs = (name) => env.authenticatedContext(identities[name]).firestore();
const pessoa = (name) => ({ uid: identities[name], nome: name });
const assina = (name, etapaAlterada = null) => ({ etapaAlterada, atualizadoPor: pessoa(name), atualizadoEm: serverTimestamp() });

const etapa = (extra = {}) => ({
  nome: 'Levantar o cenário', comoFazer: 'Mapear empresas', responsaveis: [{ uid: 'uid-x', nome: 'Willian' }],
  inicio: '2026-11-06', prazo: '2026-11-20', status: 'concluido', ordem: 0, adiamento: '', ...extra,
});

const projeto = (autor, extra = {}) => ({
  schemaVersion: 1, numero: 40, nome: 'Projeto novo', objetivo: { numero: 1, titulo: 'Ampliar a receita' }, etapas: {},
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
    await funcionario(identities.editar, {}, { gestao: 'editar' });
    await funcionario(identities.ver, {}, { gestao: 'ver' });
    await funcionario(identities.comercial, {}, { comercial: 'editar' });
    await funcionario(identities.inativo, {}, { gestao: 'editar' }, false);
    await funcionario(identities.participante, {});
    await funcionario(identities.participanteInativo, {}, {}, false);
    await funcionario(identities.outro, {});
    const t = Timestamp.fromMillis(1);
    await setDoc(doc(db, 'gestao-projetos', 'pe-1'), {
      ...projeto('adm2', { numero: 1, nome: 'Análise e estruturação da holding' }),
      etapas: { e1: etapa(), e2: etapa({ nome: 'Avaliar modelos', status: 'em-andamento', ordem: 1, inicio: 'A validar', prazo: null }) },
      registradoEm: t, atualizadoEm: t,
    });
    const nas = (uid) => ({ responsaveis: [{ uid, nome: uid }] });
    await setDoc(doc(db, 'gestao-projetos', 'pe-2'), {
      ...projeto('adm2', { numero: 2, nome: 'Projeto do participante' }), etapas: { e1: etapa(nas(identities.participante)) },
      participantes: [identities.participante, identities.participanteInativo], registradoEm: t, atualizadoEm: t,
    });
    await setDoc(doc(db, 'gestao-projetos', 'pe-3'), {
      ...projeto('adm2', { numero: 3, nome: 'Projeto de outros' }), etapas: { e1: etapa() }, participantes: ['uid-x'], registradoEm: t, atualizadoEm: t,
    });
  });
});

after(async () => env?.cleanup());

test('[firestore] gestao-projetos: the gestao area reads projects and labels; other areas and inactive people do not', async () => {
  await assertSucceeds(getDocs(collection(dbAs('ver'), 'gestao-projetos')));
  await assertSucceeds(getDoc(doc(dbAs('adm2'), 'gestao-projetos', 'pe-1')));
  await assertSucceeds(getDoc(doc(dbAs('ver'), 'gestao-projetos-config', 'status')));
  await assertFails(getDocs(collection(dbAs('comercial'), 'gestao-projetos')));
  await assertFails(getDoc(doc(dbAs('inativo'), 'gestao-projetos', 'pe-1')));
});

test('[firestore] gestao-projetos: the gestao area picks responsáveis from funcionarios', async () => {
  await assertSucceeds(getDocs(collection(dbAs('ver'), 'funcionarios')));
});

test('[firestore] gestao-projetos: editar changes one stage at a time, signed; the stage is checked whole', async () => {
  const ref = doc(dbAs('editar'), 'gestao-projetos', 'pe-1');
  await assertSucceeds(updateDoc(ref, { 'etapas.e1.status': 'em-andamento', ...assina('editar', 'e1') }));
  await assertSucceeds(updateDoc(ref, { 'etapas.e2.prazo': '2027-01-31', 'etapas.e2.adiamento': 'adiada de 20/11 (5 dias), pelo motivo de chuva', ...assina('editar', 'e2') }));
  await assertSucceeds(updateDoc(ref, { 'etapas.e3': etapa({ nome: 'Nova etapa', ordem: 2, responsaveis: [], inicio: null, prazo: null, status: 'nao-iniciado' }), ...assina('editar', 'e3') }));
  await assertSucceeds(updateDoc(ref, { 'etapas.e3': deleteField(), ...assina('editar', 'e3') }));
  await assertSucceeds(updateDoc(ref, { nome: 'Holding', ...assina('editar') }));
  // A responsible person without a UID (name only, e.g. the Planacon consultancy)
  await assertSucceeds(updateDoc(ref, { 'etapas.e2.responsaveis': [{ uid: null, nome: 'Planacon' }, { uid: 'uid-x', nome: 'Willian' }], ...assina('editar', 'e2') }));
  // Not signed, signed as someone else, two stages at once, an invalid stage, an extra field
  await assertFails(updateDoc(ref, { 'etapas.e1.status': 'concluido' }));
  await assertFails(updateDoc(ref, { 'etapas.e1.status': 'concluido', ...assina('adm2', 'e1') }));
  await assertFails(updateDoc(ref, { 'etapas.e1.status': 'concluido', 'etapas.e2.status': 'concluido', ...assina('editar', 'e1') }));
  // A stage changed without naming it (or naming another one)
  await assertFails(updateDoc(ref, { 'etapas.e1.status': 'concluido', ...assina('editar') }));
  await assertFails(updateDoc(ref, { 'etapas.e1.status': 'concluido', ...assina('editar', 'e2') }));
  await assertFails(updateDoc(ref, { 'etapas.e1.prazo': '20/11/2026', ...assina('editar', 'e1') }));
  await assertFails(updateDoc(ref, { 'etapas.e1.nome': '', ...assina('editar', 'e1') }));
  await assertFails(updateDoc(ref, { 'etapas.e1.extra': true, ...assina('editar', 'e1') }));
  await assertFails(updateDoc(ref, { 'etapas.e1.responsaveis': Array.from({ length: 11 }, (_, i) => ({ uid: `u${i}`, nome: 'x' })), ...assina('editar', 'e1') }));
  await assertFails(updateDoc(ref, { extra: true, ...assina('editar') }));
  await assertFails(updateDoc(ref, { criadoPor: pessoa('editar'), ...assina('editar') }));
  await assertFails(updateDoc(doc(dbAs('ver'), 'gestao-projetos', 'pe-1'), { 'etapas.e1.status': 'concluido', ...assina('ver', 'e1') }));
  await assertFails(updateDoc(doc(dbAs('comercial'), 'gestao-projetos', 'pe-1'), { 'etapas.e1.status': 'concluido', ...assina('comercial', 'e1') }));
});

test('[firestore] gestao-projetos: editar creates an empty project signed by itself; nobody deletes', async () => {
  await assertSucceeds(setDoc(doc(dbAs('editar'), 'gestao-projetos', 'novo-1'), projeto('editar')));
  await assertFails(setDoc(doc(dbAs('editar'), 'gestao-projetos', 'novo-2'), projeto('editar', { etapas: { e1: etapa() } })));
  await assertFails(setDoc(doc(dbAs('editar'), 'gestao-projetos', 'novo-2'), projeto('adm2')));
  await assertFails(setDoc(doc(dbAs('editar'), 'gestao-projetos', 'novo-2'), projeto('editar', { nome: '' })));
  await assertFails(setDoc(doc(dbAs('editar'), 'gestao-projetos', 'novo-2'), projeto('editar', { objetivo: { numero: 1 } })));
  await assertFails(setDoc(doc(dbAs('ver'), 'gestao-projetos', 'novo-2'), projeto('ver')));
  await assertFails(deleteDoc(doc(dbAs('adm2'), 'gestao-projetos', 'pe-1')));
});

test('[firestore] gestao-projetos-config: editar saves the status labels signed by itself; only the status document', async () => {
  const etiquetas = [{ id: 'nao-iniciado', nome: 'Não iniciado', cor: '#8191a7' }, { id: 'pausado', nome: 'Pausado', cor: '#c4c4c4' }];
  const config = (name) => ({ schemaVersion: 1, etiquetas, atualizadoPorUid: identities[name], atualizadoEm: serverTimestamp() });
  await assertSucceeds(setDoc(doc(dbAs('editar'), 'gestao-projetos-config', 'status'), config('editar')));
  await assertFails(setDoc(doc(dbAs('editar'), 'gestao-projetos-config', 'status'), config('adm2')));
  await assertFails(setDoc(doc(dbAs('editar'), 'gestao-projetos-config', 'outro'), config('editar')));
  await assertFails(setDoc(doc(dbAs('ver'), 'gestao-projetos-config', 'status'), config('ver')));
  await assertFails(deleteDoc(doc(dbAs('adm2'), 'gestao-projetos-config', 'status')));
});

test('[firestore] gestao-projetos: a participant without the area reads only their projects, read-only (2026-12-03)', async () => {
  const meus = (name) => query(collection(dbAs(name), 'gestao-projetos'), where('participantes', 'array-contains', identities[name]));
  const lidos = await assertSucceeds(getDocs(meus('participante')));
  if (lidos.docs.map((d) => d.id).join() !== 'pe-2') throw new Error(`esperava só pe-2, veio ${lidos.docs.map((d) => d.id)}`);
  await assertSucceeds(getDoc(doc(dbAs('participante'), 'gestao-projetos', 'pe-2')));
  await assertSucceeds(getDoc(doc(dbAs('participante'), 'gestao-projetos-config', 'status')));
  // Another project, the whole collection, a project without the list (pe-1), an inactive participant, someone outside
  await assertFails(getDoc(doc(dbAs('participante'), 'gestao-projetos', 'pe-3')));
  await assertFails(getDoc(doc(dbAs('participante'), 'gestao-projetos', 'pe-1')));
  await assertFails(getDocs(collection(dbAs('participante'), 'gestao-projetos')));
  await assertFails(getDocs(meus('participanteInativo')));
  await assertFails(getDoc(doc(dbAs('participanteInativo'), 'gestao-projetos-config', 'status')));
  await assertSucceeds(getDocs(meus('outro')));
  await assertFails(getDoc(doc(dbAs('outro'), 'gestao-projetos', 'pe-2')));
  // Read-only, and no access to the people list
  await assertFails(updateDoc(doc(dbAs('participante'), 'gestao-projetos', 'pe-2'), { 'etapas.e1.status': 'concluido', ...assina('participante', 'e1') }));
  await assertFails(getDocs(collection(dbAs('participante'), 'funcionarios')));
});

test('[firestore] gestao-projetos: editar rewrites participantes with the stage (a list of UIDs)', async () => {
  const ref = doc(dbAs('editar'), 'gestao-projetos', 'pe-2');
  await assertSucceeds(updateDoc(ref, { 'etapas.e1.responsaveis': [{ uid: identities.outro, nome: 'outro' }], participantes: [identities.outro], ...assina('editar', 'e1') }));
  await assertSucceeds(getDoc(doc(dbAs('outro'), 'gestao-projetos', 'pe-2')));
  await assertFails(getDoc(doc(dbAs('participante'), 'gestao-projetos', 'pe-2')));
  await assertFails(updateDoc(ref, { participantes: 'uid-x', ...assina('editar') }));
  await assertFails(updateDoc(ref, { participantes: Array.from({ length: 601 }, (_, i) => `u${i}`), ...assina('editar') }));
});
