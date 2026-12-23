import { useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import FilterAltOutlinedIcon from '@mui/icons-material/FilterAltOutlined';
import RefreshIcon from '@mui/icons-material/Refresh';
import { useTituloPagina } from '../../../components/cabecalhoPagina';
import '../erpElevor.css';
import { useCatalogos } from '../cadastros/catalogosErp';
import { data, moeda } from '../estoques/estoquesExemplo';
import { AVISO_GRAVA, DIA_DOS_DADOS, useIndiceErp } from '../leituraErp';
import { nomeEm, nomesDoCatalogo, painelPedidosErp, type EntradaPedido } from './pedidosErp';

// /erp/pedidos/painel: Painel de Pedidos (CL_PedidosPainel do Elevor) com dados reais desde 2026-12-23: CCusto à vista, Filtros (empresa e
// vendedor), uma coluna por status marcado "Mostrar Painel" (menos o Finalizado) e um cartão por pedido não cancelado, que abre o pedido.
// Lê o índice dos pedidos e 5 catálogos (6 leituras), acompanhados. The Manuscript, 01_FIRESTORE/COLECOES/erp-comercial.md.

const CATALOGOS = ['status-pedido', 'centros-custo', 'subcentros-custo', 'empresas', 'vendedores'];

export default function ErpPainelPedidosPage() {
  useTituloPagina('Painel de Pedidos');
  const [centro, setCentro] = useState('');
  const [empresa, setEmpresa] = useState('');
  const [vendedor, setVendedor] = useState('');
  const [mostrarFiltros, setMostrarFiltros] = useState(false);
  const { itens, carregando, erro } = useIndiceErp<EntradaPedido>('pedidos');
  const cat = useCatalogos(CATALOGOS);
  const status = cat['status-pedido'];
  const obras = useMemo(() => nomesDoCatalogo(cat['subcentros-custo']), [cat]);
  const colunas = useMemo(() => painelPedidosErp(itens, status ?? [], { empresa, vendedor, centro }, DIA_DOS_DADOS), [itens, status, empresa, vendedor, centro]);

  return (
    <div className="erp-elevor">
      <div className="erp-aviso">{AVISO_GRAVA}</div>
      <div className="painel-barra">
        <span className="painel-rotulo">CCusto:</span>
        <select className="campo painel-ccusto" aria-label="CCusto" value={centro} onChange={(e) => setCentro(e.target.value)}>
          <option value="" />{(cat['centros-custo'] ?? []).map((c) => <option key={c.codigo} value={c.codigo}>{c.descricao}</option>)}
        </select>
        <button className="btn" type="button" aria-expanded={mostrarFiltros} onClick={() => setMostrarFiltros((m) => !m)}><FilterAltOutlinedIcon /> Filtros</button>
        <button className="btn btn-icone" type="button" disabled title="O painel se atualiza sozinho" aria-label="Atualizar"><RefreshIcon /></button>
        {mostrarFiltros && (
          <>
            <select className="campo" aria-label="Empresa" value={empresa} onChange={(e) => setEmpresa(e.target.value)}>
              <option value="">Todas as empresas</option>{(cat.empresas ?? []).map((x) => <option key={x.codigo} value={x.codigo}>{x.descricao}</option>)}
            </select>
            <select className="campo" aria-label="Vendedor" value={vendedor} onChange={(e) => setVendedor(e.target.value)}>
              <option value="">Todos os vendedores</option>{(cat.vendedores ?? []).map((v) => <option key={v.codigo} value={v.codigo}>{v.nome}</option>)}
            </select>
          </>
        )}
      </div>
      {erro && <div className="mensagem erro">{erro}</div>}
      {!erro && (carregando || !status) && <div className="mensagem">Carregando…</div>}
      {!erro && !carregando && status && (
        <div className="kanban">
          {colunas.map((s) => (
            <div key={s.codigo} className="kanban-coluna">
              <div className="kanban-cabecalho">{s.descricao}: {s.cartoes.length}</div>
              <div className="kanban-cartoes">
                {s.cartoes.map(({ pedido: p, dias }) => (
                  <Link key={p.codigo} to={`/erp/pedidos/${p.codigo}`} className="kanban-cartao">
                    <div className="kc-titulo">{p.nomeCliente || 'Sem cliente'}</div>
                    {p.subcentro && <div>{nomeEm(obras, p.subcentro)}</div>}
                    <div>Data: {data(p.data)}{p.dataEntrega ? ` · Entrega: ${data(p.dataEntrega)}` : ''}</div>
                    <div>Valor: {moeda(p.valor)}</div>
                    <div className="kc-rodape"><b>#{p.numero || p.codigo}</b><span title={`Desde a data do pedido até ${data(DIA_DOS_DADOS)}, o dia do backup`}>{dias} dias</span></div>
                  </Link>
                ))}
                {!s.cartoes.length && <div className="kanban-vazio">—</div>}
              </div>
            </div>
          ))}
          {!colunas.length && <div className="kanban-vazio">Nenhum status marcado para o painel.</div>}
        </div>
      )}
      <p className="muted small">Pedidos não cancelados, nos status marcados para o painel, menos o Finalizado. Os dias contam até {data(DIA_DOS_DADOS)}, o dia do backup.</p>
    </div>
  );
}
