import { useState } from 'react';
import { Link } from 'react-router-dom';
import FilterAltOutlinedIcon from '@mui/icons-material/FilterAltOutlined';
import RefreshIcon from '@mui/icons-material/Refresh';
import { useTituloPagina } from '../../../components/cabecalhoPagina';
import '../erpElevor.css';
import { hoje, num, produtoExemplo } from '../estoques/estoquesExemplo';
import { AVISO_PRODUCAO, EMPRESAS_PRODUCAO, painelProducoes } from './producaoExemplo';

// /erp/producoes/painel: Painel de Produções, como o do ERP do Samuel (web/src/erp/producao/PainelProducoes.tsx): Filtros (empresa) e
// Atualizar; uma coluna por status (com a quantidade total e o número de OPs), um cartão por OP em aberto, que abre a OP.
// Demonstração: as OPs de exemplo. The Manuscript, 03_APLICACAO_WEB/01_ROTAS_E_NAVEGACAO.md#erp.

export default function ErpPainelProducoesPage() {
  useTituloPagina('Painel de Produções');
  const [empresa, setEmpresa] = useState('');
  const [mostrarFiltros, setMostrarFiltros] = useState(false);
  const [, setVersao] = useState(0);
  const { colunas, cartoes } = painelProducoes(empresa, hoje());

  return (
    <div className="erp-elevor">
      <div className="erp-aviso">{AVISO_PRODUCAO}</div>
      <div className="painel-barra">
        <button className="btn" type="button" aria-expanded={mostrarFiltros} onClick={() => setMostrarFiltros((m) => !m)}><FilterAltOutlinedIcon /> Filtros</button>
        <button className="btn btn-icone" type="button" title="Atualizar" aria-label="Atualizar" onClick={() => setVersao((v) => v + 1)}><RefreshIcon /></button>
        {mostrarFiltros && (
          <select className="campo" aria-label="Empresa" value={empresa} onChange={(e) => setEmpresa(e.target.value)}>
            <option value="">Todas as empresas</option>{EMPRESAS_PRODUCAO.map((x) => <option key={x.id} value={x.id}>{x.nome}</option>)}
          </select>
        )}
      </div>
      {!cartoes.length ? <div className="mensagem">Nenhuma OP em aberto.</div> : (
        <div className="kanban">
          {colunas.map((c) => (
            <div key={c.status.id} className="kanban-coluna">
              <div className="kanban-cabecalho" title={`${c.ops} OPs`}>{c.status.descricao}: {num(c.quantidade)}<small> · {c.ops} OPs</small></div>
              <div className="kanban-cartoes">
                {cartoes.filter((x) => x.op.status === c.status.id).map((x) => (
                  <Link key={x.op.numero} to={`/erp/producoes/${x.op.numero}`} className="kanban-cartao">
                    <div className="kc-titulo">{x.cliente || 'Estoque'}</div>
                    <div>{x.op.produto} - {produtoExemplo(x.op.produto)?.descricao}</div>
                    <div>Quantidade: {num(x.op.quantidade)}{x.pedidos ? ` · Pedido ${x.pedidos}` : ''}</div>
                    <div className="kc-rodape"><b>#{x.op.numero}</b><span>{x.dias} dias</span></div>
                  </Link>
                ))}
                {!cartoes.some((x) => x.op.status === c.status.id) && <div className="kanban-vazio">—</div>}
              </div>
            </div>
          ))}
        </div>
      )}
      <p className="muted small">OPs não canceladas e não finalizadas.</p>
    </div>
  );
}
