import { useState } from 'react';
import { Link } from 'react-router-dom';
import FilterAltOutlinedIcon from '@mui/icons-material/FilterAltOutlined';
import RefreshIcon from '@mui/icons-material/Refresh';
import { useTituloPagina } from '../../../components/cabecalhoPagina';
import '../erpElevor.css';
import { data, moeda } from '../estoques/estoquesExemplo';
import { AVISO_PEDIDOS, CENTROS_PEDIDO, EMPRESAS_PEDIDO, painelPedidos, VENDEDORES } from './pedidosExemplo';

// /erp/pedidos/painel: Painel de Pedidos (CL_PedidosPainel do Elevor), como o do ERP do Samuel (web/src/erp/pedidos/PainelPedidos.tsx):
// CCusto à vista, Filtros (empresa e vendedor) e Atualizar; uma coluna por status marcado "Mostrar Painel" e um cartão por pedido
// não cancelado, que abre o pedido. Demonstração: os pedidos de exemplo (pedidosExemplo.ts).
// The Manuscript, 03_APLICACAO_WEB/01_ROTAS_E_NAVEGACAO.md#erp.

export default function ErpPainelPedidosPage() {
  useTituloPagina('Painel de Pedidos');
  const [centro, setCentro] = useState('');
  const [empresa, setEmpresa] = useState('');
  const [vendedor, setVendedor] = useState('');
  const [mostrarFiltros, setMostrarFiltros] = useState(false);
  const [, setVersao] = useState(0);
  const { colunas, cartoes } = painelPedidos({ empresa, vendedor, centro });

  return (
    <div className="erp-elevor">
      <div className="erp-aviso">{AVISO_PEDIDOS}</div>
      <div className="painel-barra">
        <span className="painel-rotulo">CCusto:</span>
        <select className="campo painel-ccusto" aria-label="CCusto" value={centro} onChange={(e) => setCentro(e.target.value)}>
          <option value="" />{CENTROS_PEDIDO.map((c) => <option key={c.id} value={c.id}>{c.descricao}</option>)}
        </select>
        <button className="btn" type="button" aria-expanded={mostrarFiltros} onClick={() => setMostrarFiltros((m) => !m)}><FilterAltOutlinedIcon /> Filtros</button>
        <button className="btn btn-icone" type="button" title="Atualizar" aria-label="Atualizar" onClick={() => setVersao((v) => v + 1)}><RefreshIcon /></button>
        {mostrarFiltros && (
          <>
            <select className="campo" aria-label="Empresa" value={empresa} onChange={(e) => setEmpresa(e.target.value)}>
              <option value="">Todas as empresas</option>{EMPRESAS_PEDIDO.map((x) => <option key={x.id} value={x.id}>{x.nome}</option>)}
            </select>
            <select className="campo" aria-label="Vendedor" value={vendedor} onChange={(e) => setVendedor(e.target.value)}>
              <option value="">Todos os vendedores</option>{VENDEDORES.map((v) => <option key={v.nome} value={v.nome}>{v.nome}</option>)}
            </select>
          </>
        )}
      </div>
      <div className="kanban">
        {colunas.map((s) => {
          const daColuna = cartoes.filter((x) => x.pedido.status === s.id);
          return (
            <div key={s.id} className="kanban-coluna">
              <div className="kanban-cabecalho">{s.descricao}: {daColuna.length}</div>
              <div className="kanban-cartoes">
                {daColuna.map((x) => (
                  <Link key={x.pedido.numero} to={`/erp/pedidos/${x.pedido.numero}`} className="kanban-cartao">
                    <div className="kc-titulo">{x.cliente || 'Sem cliente'}</div>
                    {x.obra && <div>{x.obra}</div>}
                    <div>Data: {data(x.pedido.data)}{x.pedido.dataEntrega ? ` · Entrega: ${data(x.pedido.dataEntrega)}` : ''}</div>
                    <div>Valor: {moeda(x.valor)}</div>
                    <div className="kc-rodape"><b>#{x.pedido.numero}</b><span>{x.dias} dias</span></div>
                  </Link>
                ))}
                {!daColuna.length && <div className="kanban-vazio">—</div>}
              </div>
            </div>
          );
        })}
      </div>
      <p className="muted small">Pedidos não cancelados, nos status marcados para o painel.</p>
    </div>
  );
}
