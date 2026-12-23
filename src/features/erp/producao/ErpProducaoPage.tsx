import { useParams } from 'react-router-dom';
import '../erpElevor.css';
import FichaProducao from './FichaProducao';
import FormProducao from './FormProducao';

// /erp/producoes/:numero (o código da OP) e /erp/producoes/novo: a ficha da ordem de produção, com o status, a alteração, o cancelamento e a
// exclusão, e o Lançamento de Produção. Dados reais, gravando desde 2026-12-23. The Manuscript, 03_APLICACAO_WEB/01_ROTAS_E_NAVEGACAO.md#erp.
export default function ErpProducaoPage() {
  const { numero = 'novo' } = useParams();
  // key: trocar de OP (ou Novo) recomeça a tela.
  return numero === 'novo' ? <FormProducao key="novo" op={null} /> : <FichaProducao key={numero} codigo={numero} />;
}
