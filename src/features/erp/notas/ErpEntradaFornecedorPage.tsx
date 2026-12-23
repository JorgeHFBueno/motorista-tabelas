import { useTituloPagina } from '../../../components/cabecalhoPagina';
import FormNota from './FormNota';

/** /erp/notas/entrada: Entrada de Fornecedor (CD_EntradaFornecedor do Elevor), pelo XML ou digitada (FormNota.tsx). */
export default function ErpEntradaFornecedorPage() {
  useTituloPagina('Entrada de Fornecedor');
  return <FormNota propria={false} />;
}
