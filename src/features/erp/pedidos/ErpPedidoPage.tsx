import { useLocation, useParams } from 'react-router-dom';
import '../erpElevor.css';
import { useDocumentoErp } from '../leituraErp';
import ErpPedidoFicha from './ErpPedidoFicha';
import FormPedido from './FormPedido';
import type { PedidoErp } from './pedidosErp';

// /erp/pedidos/:numero (o código do pedido) abre a ficha e /erp/pedidos/novo, o Novo Pedido, vazio ou com a cópia de outro (o Copiar da ficha
// manda o código no estado da navegação). Dados reais, gravando desde 2026-12-23. The Manuscript, 03_APLICACAO_WEB/01_ROTAS_E_NAVEGACAO.md#erp.

function Copia({ codigo }: { codigo: string }) {
  const { dado, carregando, erro } = useDocumentoErp<PedidoErp>('erp-pedidos', codigo);
  if (dado) return <FormPedido pedido={null} copiaDe={dado} />;
  return <div className="erp-elevor"><div className={`mensagem${erro ? ' erro' : ''}`}>{erro || (carregando ? 'Carregando…' : 'Pedido não encontrado.')}</div></div>;
}

export default function ErpPedidoPage() {
  const { numero = 'novo' } = useParams();
  const { state, key } = useLocation();
  if (numero !== 'novo') return <ErpPedidoFicha key={numero} codigo={numero} />;
  const copia = (state as { copia?: string } | null)?.copia;
  return copia ? <Copia key={key} codigo={copia} /> : <FormPedido key={key} pedido={null} />;
}
