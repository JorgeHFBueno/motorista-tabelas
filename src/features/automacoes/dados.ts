// Central dos robôs: leitura do Firestore (o que o vigia gravou pela automacoesApi) e a única escrita da tela, "Marcar como
// resolvido". Leituras: o painel escuta 3 coisas (cadastro, estado e os problemas abertos): 3 leituras ao abrir e 1 a cada
// volta do vigia (~130 por dia útil com a tela aberta o dia todo), e 1 a cada aviso de início ou fim de um robô, mais a última rodada dos robôs sem rodada na volta (até
// 3 por robô ao abrir, e de novo só quando essa lista muda); o detalhe lê até 30 rodadas do robô, as fichas e até 20 correções dele, ao abrir e
// quando a rodada atual muda. O robô que acompanha processos (as licitações do portal_compras) escuta os dele (poucos: 5 hoje),
// e o documento de quem recebe os avisos (1 leitura); quem edita a área lê, ao abrir a escolha, quem vê a Central.
// Contrato: The Manuscript, 02_APIS_FUNCTIONS/12_CENTRAL_DOS_ROBOS.md.
import { useEffect, useState } from 'react';
import { collection, doc, getDocs, limit, onSnapshot, orderBy, query, serverTimestamp, setDoc, updateDoc, where, type DocumentData } from 'firebase/firestore';
import { db } from '../../firebase';
import { agoraBrasilia, ordenarProcessos, ordenarRodadas, type AvisoDoRobo, type Correcao, type ProcessoAcompanhado } from './automacoes';
import { avisoDoDoc, correcaoDoDoc, montarCentral, processoDoDoc, rodadaDoDoc, semRodada, type Central, type RodadaDoc } from './adaptar';

// Documentos do Firestore como vieram (o adaptador confere cada campo).
// eslint-disable-next-line @typescript-eslint/no-explicit-any
type AnyRecord = Record<string, any>;
export type EstadoCentral = Central & { carregando: boolean; erro: string | null; cadastro: AnyRecord | undefined };

/** O painel ao vivo: cadastro, estado e problemas abertos; comUltimas busca a última rodada de quem veio sem rodada na volta. */
export function useCentral(comUltimas = true): EstadoCentral {
  const [cadastro, setCadastro] = useState<AnyRecord | undefined>();
  const [estado, setEstado] = useState<AnyRecord | undefined>();
  const [abertos, setAbertos] = useState<{ id: string; data: DocumentData }[]>([]);
  const [ultimas, setUltimas] = useState<Record<string, RodadaDoc> | null>(null);
  const [prontos, setProntos] = useState(0);
  const [erro, setErro] = useState<string | null>(null);

  useEffect(() => {
    const falhou = (e: Error) => setErro(e.message);
    const marcar = (n: number) => setProntos((p) => p | n);
    const parar = [
      onSnapshot(doc(db, 'automacoes', 'cadastro'), (s) => { setCadastro(s.data()); marcar(1); }, falhou),
      onSnapshot(doc(db, 'automacoes', 'estado'), (s) => { setEstado(s.data()); marcar(2); }, falhou),
      onSnapshot(query(collection(db, 'automacoes-problemas'), where('status', '==', 'aberto')), (s) => {
        setAbertos(s.docs.map((d) => ({ id: d.id, data: d.data() })));
        marcar(4);
      }, falhou),
    ];
    return () => parar.forEach((p) => p());
  }, []);

  const faltam = comUltimas ? semRodada(estado).join(',') : '';
  useEffect(() => {
    if (!faltam) return undefined;
    let vivo = true;
    Promise.all(faltam.split(',').map((id) =>
      getDocs(query(collection(db, 'automacoes-rodadas'), where('robo', '==', id), orderBy('inicio', 'desc'), limit(3)))
        // 3, e não 1: a rodada refeita à mão pode ter o início do horário, antes do da que falhou.
        .then((s) => ordenarRodadas(s.docs.map((d) => rodadaDoDoc(d.id, d.data()))).slice(0, 1).map((r) => [id, r] as const))))
      .then((r) => { if (vivo) setUltimas(Object.fromEntries(r.flat())); })
      .catch((e: Error) => { if (vivo) { setUltimas({}); setErro(e.message); } });
    return () => { vivo = false; };
  }, [faltam]);

  const carregando = (prontos !== 7 || (Boolean(faltam) && !ultimas)) && !erro;
  return { ...montarCentral(cadastro, estado, abertos, ultimas ?? {}), cadastro, carregando, erro };
}

/**
 * As últimas 30 rodadas do robô, as fichas do caderno, as últimas 20 correções ligadas a ele e os últimos 10 avisos que ele mandou. `marca` identifica a rodada atual: quando ela muda (o
 * robô começou ou terminou), lê de novo, para o log e o histórico acompanharem o estado ao vivo; null espera o painel.
 */
export function useDetalhe(roboId: string | undefined, marca: string | null) {
  const [rodadas, setRodadas] = useState<RodadaDoc[]>([]);
  const [casos, setCasos] = useState<AnyRecord[]>([]);
  const [correcoes, setCorrecoes] = useState<Correcao[]>([]);
  const [avisos, setAvisos] = useState<AvisoDoRobo[]>([]);
  const [carregando, setCarregando] = useState(true);
  const [erro, setErro] = useState<string | null>(null);

  useEffect(() => { setRodadas([]); setCasos([]); setCorrecoes([]); setAvisos([]); setCarregando(true); }, [roboId]);

  useEffect(() => {
    if (!roboId || marca === null) return undefined;
    let vivo = true;
    Promise.all([
      getDocs(query(collection(db, 'automacoes-rodadas'), where('robo', '==', roboId), orderBy('inicio', 'desc'), limit(30))),
      getDocs(query(collection(db, 'automacoes-casos'), where('robos', 'array-contains', roboId))),
      getDocs(query(collection(db, 'automacoes-correcoes'), where('robos', 'array-contains', roboId), orderBy('em', 'desc'), limit(20))),
      getDocs(query(collection(db, 'automacoes-avisos'), where('robo', '==', roboId), orderBy('em', 'desc'), limit(10))),
    ]).then(([r, c, k, v]) => {
      if (!vivo) return;
      setRodadas(r.docs.map((d) => rodadaDoDoc(d.id, d.data())));
      setCasos(c.docs.map((d) => ({ id: d.id, ...d.data() })));
      setCorrecoes(k.docs.map((d) => correcaoDoDoc(d.id, d.data())));
      setAvisos(v.docs.map((d) => avisoDoDoc(d.id, d.data())));
    }).catch((e: Error) => { if (vivo) setErro(e.message); }).finally(() => { if (vivo) setCarregando(false); });
    return () => { vivo = false; };
  }, [roboId, marca]);

  return { rodadas, casos, correcoes, avisos, carregando, erro };
}

/** "Marcar como resolvido": fecha o problema aberto, assinado (as Rules conferem); a volta seguinte avisa o vigia. */
export async function fecharProblema(problemaId: string, pessoa: { uid: string; nome: string }, nota?: string) {
  const texto = nota?.trim().slice(0, 500);
  await updateDoc(doc(db, 'automacoes-problemas', problemaId), {
    status: 'fechado', fechadoPor: { uid: pessoa.uid, nome: pessoa.nome.slice(0, 200) }, fechadoEm: serverTimestamp(), ...(texto ? { nota: texto } : {}),
  });
}

/** Agora em Brasília (AAAA-MM-DDTHH:MM), atualizado a cada minuto (próxima execução e vigia sem sinal). */
export function useAgora() {
  const [agora, setAgora] = useState(agoraBrasilia);
  useEffect(() => {
    const id = window.setInterval(() => setAgora(agoraBrasilia()), 60_000);
    return () => window.clearInterval(id);
  }, []);
  return agora;
}

/** Os processos que o robô acompanha (automacoes-processos), ao vivo, na ordem da tela, vistos por `uid`. */
export function useProcessos(roboId: string | undefined, uid: string | null | undefined) {
  const [processos, setProcessos] = useState<ProcessoAcompanhado[]>([]);
  const [erro, setErro] = useState<string | null>(null);
  useEffect(() => {
    setProcessos([]);
    if (!roboId) return undefined;
    return onSnapshot(query(collection(db, 'automacoes-processos'), where('robo', '==', roboId), where('ativo', '==', true)),
      (s) => { setProcessos(ordenarProcessos(s.docs.map((d) => processoDoDoc(d.id, d.data(), uid)))); setErro(null); },
      (e) => setErro(e.message));
  }, [roboId, uid]);
  return { processos, erro };
}

/** "Visto": o aviso do processo deixa de estar em destaque para esta pessoa (as Rules só deixam gravar o próprio, com a hora do servidor). */
export const marcarVisto = (processoId: string, uid: string) =>
  updateDoc(doc(db, 'automacoes-processos', processoId), { [`vistoPor.${uid}`]: serverTimestamp() });

/** Quem recebe o aviso de cada robô (automacoes/destinos), ao vivo. */
export function useDestinos() {
  const [destinos, setDestinos] = useState<Record<string, string[]>>({});
  useEffect(() => onSnapshot(doc(db, 'automacoes', 'destinos'), (s) => {
    const robos = s.get('robos');
    setDestinos(robos && typeof robos === 'object' ? Object.fromEntries(Object.entries(robos).map(([k, v]) => [k, Array.isArray(v) ? v.filter((u): u is string => typeof u === 'string') : []])) : {});
  }, () => setDestinos({})), []);
  return destinos;
}

/** Troca quem recebe o aviso do robô; lista vazia volta a avisar todos que veem a Central. Assinado (as Rules conferem). */
export const salvarDestinos = (robo: string, uids: string[], por: { uid: string; nome: string }) =>
  setDoc(doc(db, 'automacoes', 'destinos'), { robos: { [robo]: uids }, por, em: serverTimestamp() }, { merge: true });

/** Quem vê a Central (adm2 e a área): as pessoas que podem receber os avisos dos robôs. Só quem edita a área chama. */
export async function pessoasDaCentral(): Promise<{ uid: string; nome: string }[]> {
  const [adm2, area] = await Promise.all([
    getDocs(query(collection(db, 'funcionarios'), where('perfis.adm2', '==', true))),
    getDocs(query(collection(db, 'funcionarios'), where('areas.automacoes', 'in', ['ver', 'editar']))),
  ]);
  const porUid = new Map<string, string>();
  for (const d of [...adm2.docs, ...area.docs]) if (d.get('ativo') !== false) porUid.set(d.id, String(d.get('nome') ?? d.id));
  return [...porUid.entries()].map(([uid, nome]) => ({ uid, nome })).sort((a, b) => a.nome.localeCompare(b.nome, 'pt-BR'));
}
