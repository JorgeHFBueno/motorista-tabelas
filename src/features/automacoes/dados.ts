// Central dos robôs: leitura do Firestore (o que o vigia gravou pela automacoesApi) e a única escrita da tela, "Marcar como
// resolvido". Leituras: o painel escuta 3 coisas (cadastro, estado e os problemas abertos): 3 leituras ao abrir e 1 a cada
// volta do vigia (~130 por dia útil com a tela aberta o dia todo), mais a última rodada dos robôs sem rodada na volta (até 1
// por robô ao abrir, e de novo só quando essa lista muda); o detalhe lê até 30 rodadas do robô e as fichas dele.
// Contrato: The Manuscript, 02_APIS_FUNCTIONS/12_CENTRAL_DOS_ROBOS.md.
import { useEffect, useState } from 'react';
import { collection, doc, getDocs, limit, onSnapshot, orderBy, query, serverTimestamp, updateDoc, where, type DocumentData } from 'firebase/firestore';
import { db } from '../../firebase';
import { agoraBrasilia } from './automacoes';
import { montarCentral, rodadaDoDoc, semRodada, type Central, type RodadaDoc } from './adaptar';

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
      getDocs(query(collection(db, 'automacoes-rodadas'), where('robo', '==', id), orderBy('inicio', 'desc'), limit(1)))
        .then((s) => s.docs.map((d) => [id, rodadaDoDoc(d.id, d.data())] as const))))
      .then((r) => { if (vivo) setUltimas(Object.fromEntries(r.flat())); })
      .catch((e: Error) => { if (vivo) { setUltimas({}); setErro(e.message); } });
    return () => { vivo = false; };
  }, [faltam]);

  const carregando = (prontos !== 7 || (Boolean(faltam) && !ultimas)) && !erro;
  return { ...montarCentral(cadastro, estado, abertos, ultimas ?? {}), cadastro, carregando, erro };
}

/** As últimas 30 rodadas do robô e as fichas do caderno ligadas a ele. */
export function useDetalhe(roboId: string | undefined) {
  const [rodadas, setRodadas] = useState<RodadaDoc[]>([]);
  const [casos, setCasos] = useState<AnyRecord[]>([]);
  const [carregando, setCarregando] = useState(true);
  const [erro, setErro] = useState<string | null>(null);

  useEffect(() => {
    if (!roboId) return undefined;
    let vivo = true;
    setCarregando(true);
    Promise.all([
      getDocs(query(collection(db, 'automacoes-rodadas'), where('robo', '==', roboId), orderBy('inicio', 'desc'), limit(30))),
      getDocs(query(collection(db, 'automacoes-casos'), where('robos', 'array-contains', roboId))),
    ]).then(([r, c]) => {
      if (!vivo) return;
      setRodadas(r.docs.map((d) => rodadaDoDoc(d.id, d.data())));
      setCasos(c.docs.map((d) => ({ id: d.id, ...d.data() })));
    }).catch((e: Error) => { if (vivo) setErro(e.message); }).finally(() => { if (vivo) setCarregando(false); });
    return () => { vivo = false; };
  }, [roboId]);

  return { rodadas, casos, carregando, erro };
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
