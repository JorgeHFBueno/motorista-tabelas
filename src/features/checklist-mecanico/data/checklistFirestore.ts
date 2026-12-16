// Leituras do Firestore para começar um checklist, iguais às do app (data/checklist_repository.dart).
import { collection, doc, getDocs, limit, orderBy, query, runTransaction, serverTimestamp, where } from 'firebase/firestore';
import { getMetadata, ref, uploadBytes } from 'firebase/storage';
import { db, storage } from '../../../firebase';
import { assinaturaDepois, caminhoAssinaturaDepois } from '../domain/assinaturaDepois';
import { listVeiculosAtivos } from '../../../services/veiculos.service';
import type { ItemFrotaV2 } from '../../../utils/cadastrosV2';
import { normalizarChecklist, type Checklist } from '../../../services/checklist-normalizer';
import type { ChecklistMotorista, ChecklistVeiculo } from '../domain/rascunho';
import { naoSeAplicaDoUltimo } from '../domain/regras';
import { guardada, veiculoParaGuardar } from '../../saida-chegada/data/listasGuardadas';

/** Veículos (`PLACA`) e máquinas (`EXTRA`) ativos, por identificador; sem resposta, a cópia guardada no aparelho. */
export function listarVeiculosChecklist(): Promise<ItemFrotaV2[]> {
  return guardada('veiculos-checklist', async () => (await listVeiculosAtivos())
    .sort((a, b) => a.identificador.localeCompare(b.identificador, 'pt-BR'))
    .map(veiculoParaGuardar));
}

export const checklistVeiculoDe = (item: ItemFrotaV2): ChecklistVeiculo => ({
  id: item.id,
  categoria: item.categoria,
  identificador: item.identificador,
  nome: item.nome,
  medidorUltimo: item.quilometragemUltima,
});

/** Quem tem a credencial `motorista` (sugestão; o nome digitado continua aceito); sem resposta, a cópia guardada. */
export const listarMotoristasChecklist = (): Promise<ChecklistMotorista[]> => guardada('motoristas-checklist', lerMotoristasChecklist);

/** Por nome. */
async function lerMotoristasChecklist(): Promise<ChecklistMotorista[]> {
  const snapshot = await getDocs(query(collection(db, 'funcionarios'), where('ativo', '==', true), where('perfis.motorista', '==', true)));
  return snapshot.docs
    .map((d) => ({ uid: d.id, nome: typeof d.data().nome === 'string' ? (d.data().nome as string).trim() : '' }))
    .filter((m) => m.nome !== '')
    .sort((a, b) => a.nome.localeCompare(b.nome, 'pt-BR'));
}

/** Itens em "Não se aplica" no último checklist do veículo (filtrado e ordenado no cliente: sem índice composto). */
export async function naoSeAplicaDoUltimoChecklist(veiculoId: string): Promise<Set<string>> {
  const snapshot = await getDocs(query(collection(db, 'checklists-v2'), where('item_frota_id', '==', veiculoId)));
  return naoSeAplicaDoUltimo(snapshot.docs.map((d) => d.data()));
}

/** Histórico do mecânico: os checklists que ele fez, do mais novo ao mais antigo (ordenado no cliente: sem índice composto). */
export async function listarChecklistsDoAutor(uid: string): Promise<Checklist[]> {
  const snapshot = await getDocs(query(collection(db, 'checklists-v2'), where('criadoPorUid', '==', uid)));
  return snapshot.docs
    .map((d) => normalizarChecklist(d.data(), d.id))
    .sort((a, b) => (b.concluidoEm?.getTime() ?? 0) - (a.concluidoEm?.getTime() ?? 0));
}

/** Os checklists mais recentes, de qualquer mecânico (Meu histórico do mecânico; índice automático de campo único). */
export async function listarChecklistsRecentes(quantos: number): Promise<Checklist[]> {
  const snapshot = await getDocs(query(collection(db, 'checklists-v2'), orderBy('concluidoEm', 'desc'), limit(quantos)));
  return snapshot.docs.map((d) => normalizarChecklist(d.data(), d.id));
}

/**
 * Assinatura depois (até 48 h): envia a imagem (se ainda não estiver no Storage) e, numa transação, troca a assinatura
 * "ausente" pela assinada, guardando o motivo e a hora da ausência como estão no documento. Precisa de internet.
 */
export async function assinarDepois(checklistId: string, desenho: { jpeg: Blob; largura: number; altura: number }, colhidaPor: { uid: string; nome: string }) {
  if (!navigator.onLine) throw new Error('Sem internet: a assinatura depois precisa de conexão.');
  const arquivo = ref(storage, caminhoAssinaturaDepois(checklistId));
  try {
    await getMetadata(arquivo);
  } catch (error) {
    if ((error as { code?: string }).code !== 'storage/object-not-found') throw error;
    await uploadBytes(arquivo, desenho.jpeg, { contentType: 'image/jpeg' });
  }
  const documento = doc(db, 'checklists-v2', checklistId);
  await runTransaction(db, async (tx) => {
    const atual = (await tx.get(documento)).data()?.assinatura as { status?: unknown; motivo?: unknown; em?: unknown } | undefined;
    if (atual?.status !== 'ausente') throw new Error('Este checklist já tem assinatura.');
    tx.update(documento, {
      assinatura: assinaturaDepois({
        checklistId,
        ausencia: { motivo: atual.motivo, em: atual.em },
        desenho: { bytes: desenho.jpeg.size, largura: desenho.largura, altura: desenho.altura },
        colhidaPor,
        servidor: serverTimestamp(),
      }),
    });
  });
}
