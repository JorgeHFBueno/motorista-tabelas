import { useLocation, useParams } from 'react-router-dom';
import ErpExpedicaoFicha from './ErpExpedicaoFicha';
import FormExpedicao from './FormExpedicao';

// /erp/expedicoes/:numero abre a ficha da carga e /erp/expedicoes/nova, a Nova Expedição. Dados reais, gravando desde 2026-12-23.
// The Manuscript, 03_APLICACAO_WEB/01_ROTAS_E_NAVEGACAO.md#erp.

export default function ErpExpedicaoPage() {
  const { numero = 'nova' } = useParams();
  const { key } = useLocation();
  return numero === 'nova' ? <FormExpedicao key={key} expedicao={null} /> : <ErpExpedicaoFicha key={numero} codigo={numero} />;
}
