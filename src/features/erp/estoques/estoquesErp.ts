import { orderBy, where } from 'firebase/firestore';
import { buscarErp } from '../leituraErp';
import { LIMITE_MOVIMENTOS, type ContagemErp, type MovimentoKardex } from './estoquesRegras';

// Leituras dos Estoques do ERP com dados reais (2026-12-23), sempre ao clicar (nenhuma acompanhada): os movimentos (erp-kardex) e as
// contagens (erp-contagens). A posição e os índices vêm de leituraErp.ts. Usa os índices compostos de erp-kardex que já existem (produto ou
// empresa + data + seq). As regras puras ficam em estoquesRegras.ts. The Manuscript, 01_FIRESTORE/COLECOES/erp-comercial.md.

/** Os movimentos do período, do mais antigo ao mais novo (até 5.000): de um produto, de uma empresa ou de todos. */
export function buscarKardex(b: { produto?: string; empresa?: string; de?: string; ate?: string }) {
  const igual = b.produto ? [where('produto', '==', b.produto)] : b.empresa ? [where('empresa', '==', b.empresa)] : [];
  return buscarErp<MovimentoKardex>('erp-kardex', [...igual, ...(b.de ? [where('data', '>=', b.de)] : []), ...(b.ate ? [where('data', '<=', b.ate)] : []),
    orderBy('data'), ...(igual.length ? [orderBy('seq')] : [])], LIMITE_MOVIMENTOS);
}

/** Os movimentos de uma empresa depois do dia, para a posição numa data. */
export const buscarDepoisDe = ({ empresa, dia }: { empresa: string; dia: string }) => buscarErp<MovimentoKardex>('erp-kardex',
  [where('empresa', '==', empresa), where('data', '>', dia), orderBy('data'), orderBy('seq')], LIMITE_MOVIMENTOS)
  .then((r) => ({ ...r, empresa, dia }));

/** Todos os acertos, avulsos e de contagem (cerca de 2.600 documentos), pela origem: não há índice de origem com data. */
export const buscarAcertos = () => buscarErp<MovimentoKardex>('erp-kardex', [where('origem.tipo', 'in', ['acerto', 'contagem'])], LIMITE_MOVIMENTOS);

/** Todas as contagens (17 documentos). */
export const buscarContagens = async () => (await buscarErp<ContagemErp>('erp-contagens', [])).lista;
