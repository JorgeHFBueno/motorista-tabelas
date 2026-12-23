import { useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import FilterAltOutlinedIcon from '@mui/icons-material/FilterAltOutlined';
import { useTituloPagina } from '../../../components/cabecalhoPagina';
import '../erpElevor.css';
import { useItensCatalogo } from '../cadastros/catalogosErp';
import { hoje, num } from '../estoques/estoquesExemplo';
import { AVISO_GRAVA, useIndiceErp, useProdutosPorCodigo } from '../leituraErp';
import { painelOps, statusDoCatalogo, type EntradaProducao } from './producaoRegras';

// /erp/producoes/painel: Painel de Produções, como o do ERP do Samuel: Filtros (empresa) e uma coluna por status (com a quantidade total e o
// número de OPs), um cartão por OP em aberto, que abre a OP. Desde 2026-12-23 lê o índice real, que chega sozinho (sem Atualizar). No backup
// de março não há OP em aberto. The Manuscript, 01_FIRESTORE/COLECOES/erp-producao.md.

export default function ErpPainelProducoesPage() {
  useTituloPagina('Painel de Produções');
  const { itens, carregando, erro } = useIndiceErp<EntradaProducao>('producoes');
  const { produtos } = useProdutosPorCodigo();
  const empresas = useItensCatalogo('empresas').itens;
  const catalogoStatus = useItensCatalogo('status-producao').itens;
  const [empresa, setEmpresa] = useState('');
  const [mostrarFiltros, setMostrarFiltros] = useState(false);
  const { colunas, total } = useMemo(() => painelOps(itens, statusDoCatalogo(catalogoStatus), empresa, hoje()), [itens, catalogoStatus, empresa]);

  return (
    <div className="erp-elevor">
      <div className="erp-aviso">{AVISO_GRAVA}</div>
      <div className="painel-barra">
        <button className="btn" type="button" aria-expanded={mostrarFiltros} onClick={() => setMostrarFiltros((m) => !m)}><FilterAltOutlinedIcon /> Filtros</button>
        {mostrarFiltros && (
          <select className="campo" aria-label="Empresa" value={empresa} onChange={(e) => setEmpresa(e.target.value)}>
            <option value="">Todas as empresas</option>{empresas.map((x) => <option key={x.codigo} value={x.codigo}>{x.descricao ?? x.nome}</option>)}
          </select>
        )}
      </div>
      {erro && <div className="mensagem erro">{erro}</div>}
      {!erro && !total ? <div className="mensagem">{carregando ? 'Carregando…' : 'Nenhuma OP em aberto: no backup de março, todas estavam finalizadas ou canceladas.'}</div> : (
        <div className="kanban">
          {colunas.map((c) => (
            <div key={c.status.codigo} className="kanban-coluna">
              <div className="kanban-cabecalho" title={`${c.cartoes.length} OPs`}>{c.status.descricao}: {num(c.quantidade)}<small> · {c.cartoes.length} OPs</small></div>
              <div className="kanban-cartoes">
                {c.cartoes.map(({ op, dias }) => (
                  <Link key={op.codigo} to={`/erp/producoes/${op.codigo}`} className="kanban-cartao">
                    <div className="kc-titulo">{op.nomeCliente || 'Estoque'}</div>
                    <div>{op.produto} - {produtos.get(op.produto)?.descricao}</div>
                    <div>Quantidade: {num(op.quantidade)}{op.pedidos.length ? ` · Pedido ${op.pedidos.join(', ')}` : ''}</div>
                    <div className="kc-rodape"><b>#{op.codigo}</b><span>{dias} dias</span></div>
                  </Link>
                ))}
                {!c.cartoes.length && <div className="kanban-vazio">—</div>}
              </div>
            </div>
          ))}
        </div>
      )}
      <p className="muted small">OPs não canceladas e não finalizadas.</p>
    </div>
  );
}
