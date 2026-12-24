import { useSearchParams } from 'react-router-dom';
import { useTituloPagina } from '../../../components/cabecalhoPagina';
import FormNota from './FormNota';

/** /erp/notas/emissao: Emissão de Nota Fiscal (CD_Notas do Elevor; FormNota.tsx). ?pedido=, ?expedicao= e ?copiar= trazem o código de onde ela parte; ?contagens=, os códigos separados por vírgula. */
export default function ErpEmissaoNotaPage() {
  useTituloPagina('Emissão de Nota Fiscal');
  const [busca] = useSearchParams();
  const codigo = (k: string) => { const v = busca.get(k) ?? ''; return /^\d+$/.test(v) ? v : undefined; };
  const contagens = busca.get('contagens') ?? '';
  // key: chegar de outro pedido, expedição ou nota recomeça o formulário.
  return <FormNota key={busca.toString()} propria origem={{ pedido: codigo('pedido'), expedicao: codigo('expedicao'), copiar: codigo('copiar'), contagens: /^\d+(,\d+)*$/.test(contagens) ? contagens.split(',') : undefined }} />;
}
