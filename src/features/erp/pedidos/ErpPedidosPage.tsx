import { useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import AssignmentOutlinedIcon from '@mui/icons-material/AssignmentOutlined';
import ExpandLessIcon from '@mui/icons-material/ExpandLess';
import ExpandMoreIcon from '@mui/icons-material/ExpandMore';
import { useTituloPagina } from '../../../components/cabecalhoPagina';
import '../erpElevor.css';
import { Linha, Opcoes } from '../estoques/campos';
import { data, moeda } from '../estoques/estoquesExemplo';
import { expedicoesDoPedido } from './expedicoesDados';
import { opsDoPedido } from '../producao/producaoExemplo';
import {
  AVISO_PEDIDOS, CENTROS_PEDIDO, EMPRESAS_PEDIDO, FILTRO_PEDIDOS, filtrarPedidos, GRUPOS_PEDIDO, NATUREZAS_PEDIDO, obraDoPedido, pessoaDoPedido,
  STATUS_PEDIDO, statusPedido, TRANSPORTADORES, UFS_CLIENTES, valorPedido, VENDEDORES, type FiltroPedidos,
} from './pedidosExemplo';

// /erp/pedidos: Consulta de Pedidos (CL_Pedidos do Elevor), como a do ERP do Samuel (web/src/erp/pedidos/ConsultaPedidos.tsx): os
// filtros na ordem do Elevor (Transportador e Expedição pelas expedições do pedido), "Mais Opções" com os escondidos, Pesquisar | Novo e a grade (o ícone e o número abrem o pedido).
// Abre em Venda, Normal e Pendentes. Demonstração: filtra os pedidos de exemplo (pedidosExemplo.ts).
// The Manuscript, 03_APLICACAO_WEB/01_ROTAS_E_NAVEGACAO.md#erp.

const SEM_DADO = 'Na demonstração os clientes não têm rota nem região; o filtro não é usado.';

export default function ErpPedidosPage() {
  useTituloPagina('Consulta de Pedidos');
  const navigate = useNavigate();
  const [f, setF] = useState<FiltroPedidos>(FILTRO_PEDIDOS);
  const [lista, setLista] = useState(() => filtrarPedidos(FILTRO_PEDIDOS));
  const [mais, setMais] = useState(false);
  const escolher = (k: keyof FiltroPedidos) => (v: string) => setF((x) => ({ ...x, [k]: v }));
  const campo = (k: keyof FiltroPedidos, rotulo: string, classe = 'campo cheio') => (
    <input className={classe} aria-label={rotulo} value={f[k]} onChange={(e) => escolher(k)(e.target.value)} />
  );
  const marca = (k: 'compras' | 'vendas') => ({ checked: f[k] === '1', onChange: (e: { target: { checked: boolean } }) => escolher(k)(e.target.checked ? '1' : '') });

  return (
    <div className="erp-elevor">
      <div className="erp-aviso">{AVISO_PEDIDOS}</div>
      <form className="consulta-pedidos" onSubmit={(e) => { e.preventDefault(); setLista(filtrarPedidos(f)); }}>
        <Linha rotulo="Empresa:">
          <select className="campo cheio" aria-label="Empresa" value={f.empresa} onChange={(e) => escolher('empresa')(e.target.value)}>
            <option value="">Todas</option>{EMPRESAS_PEDIDO.map((x) => <option key={x.id} value={x.id}>{x.nome}</option>)}
          </select>
        </Linha>
        <div className="form-linha dupla">
          <div className="form-rotulo">Número:</div>
          <div className="form-controle">{campo('numero', 'Número', 'campo cp-curto')}</div>
          <div className="form-rotulo">Número de Origem:</div>
          <div className="form-controle">{campo('numeroOrigem', 'Número de Origem', 'campo cp-curto')}</div>
        </div>
        <Linha rotulo="Período:">
          <input type="date" className="campo" aria-label="Período: de" value={f.de} onChange={(e) => escolher('de')(e.target.value)} /> <span>à</span>
          <input type="date" className="campo" aria-label="Período: até" value={f.ate} onChange={(e) => escolher('ate')(e.target.value)} />
          <Opcoes nome="periodo" valor={f.periodo} onChange={escolher('periodo')} opcoes={[{ valor: 'data', rotulo: 'Emissão' }, { valor: 'entrega', rotulo: 'Data Entrega' }]} />
        </Linha>
        <Linha rotulo="Cliente:">
          <input className="campo cp-cliente" placeholder="Nome do cliente" aria-label="Cliente" value={f.cliente} onChange={(e) => escolher('cliente')(e.target.value)} />
        </Linha>
        <Linha rotulo="Vendedor:">
          <select className="campo cheio" aria-label="Vendedor" value={f.vendedor} onChange={(e) => escolher('vendedor')(e.target.value)}>
            <option value="">Todos</option>{VENDEDORES.map((v) => <option key={v.nome} value={v.nome}>{v.nome}{v.ativo ? '' : ' (inativo)'}</option>)}
          </select>
        </Linha>
        <Linha rotulo="Transportador:">
          <select className="campo cp-transportador" aria-label="Transportador" title="O transportador das expedições do pedido" value={f.transportador} onChange={(e) => escolher('transportador')(e.target.value)}>
            <option value="" />{TRANSPORTADORES.map((t) => <option key={t.codigo} value={t.codigo}>{t.nome}</option>)}
          </select>
        </Linha>
        <div className="form-linha dupla">
          <div className="form-rotulo">Tipo:</div>
          <div className="form-controle">
            <Opcoes nome="tipo" valor={f.tipo} onChange={escolher('tipo')} opcoes={[{ valor: '', rotulo: 'Todos' }, { valor: 'C', rotulo: 'Compra' }, { valor: 'V', rotulo: 'Venda' }]} />
          </div>
          <div className="form-rotulo">Situação:</div>
          <div className="form-controle">
            <Opcoes nome="situacao" valor={f.situacao} onChange={escolher('situacao')}
              opcoes={[{ valor: '', rotulo: 'Todos' }, { valor: 'normal', rotulo: 'Normal' }, { valor: 'cancelado', rotulo: 'Cancelados' }]} />
          </div>
        </div>
        <Linha rotulo="Opção:">
          <Opcoes nome="opcao" valor={f.opcao} onChange={escolher('opcao')}
            opcoes={[{ valor: '', rotulo: 'Geral' }, { valor: 'pendentes', rotulo: 'Pendentes' }, { valor: 'faturados', rotulo: 'Faturados' }]} />
        </Linha>
        <Linha rotulo="Status:">
          <select className="campo cheio" aria-label="Status" value={f.status} onChange={(e) => escolher('status')(e.target.value)}>
            <option value="">Todos</option>{STATUS_PEDIDO.map((s) => <option key={s.id} value={s.id}>{s.descricao}</option>)}
          </select>
        </Linha>
        <Linha rotulo="Expedição:">{campo('expedicao', 'Expedição', 'campo cp-curto')}</Linha>
        <Linha rotulo="Rota:"><select className="campo cheio" aria-label="Rota" disabled title={SEM_DADO}><option value="" /></select></Linha>
        <Linha rotulo="">
          <button type="button" className="btn" aria-expanded={mais} onClick={() => setMais((m) => !m)}>Mais Opções {mais ? <ExpandLessIcon /> : <ExpandMoreIcon />}</button>
        </Linha>
        {mais && (
          <>
            <Linha rotulo="Tipo de Entrega:">
              <fieldset className="sem-borda" disabled title="O pedido do ERP ainda não guarda se é para entregar ou retirar no estabelecimento.">
                <Opcoes nome="tipoEntrega" valor="" onChange={() => undefined}
                  opcoes={[{ valor: '', rotulo: 'Todos' }, { valor: 'entregar', rotulo: 'Entregar' }, { valor: 'retirar', rotulo: 'Retirar no Estabelecimento' }]} />
              </fieldset>
            </Linha>
            <Linha rotulo="Cidade-Estado:">
              <select className="campo" style={{ width: 90, flex: 'none' }} aria-label="Estado" value={f.uf} onChange={(e) => escolher('uf')(e.target.value)}>
                <option value="" />{UFS_CLIENTES.map((u) => <option key={u}>{u}</option>)}
              </select>
              <input className="campo cheio" placeholder="Cidade" aria-label="Cidade" value={f.cidade} onChange={(e) => escolher('cidade')(e.target.value)} />
            </Linha>
            <Linha rotulo="Observação:">{campo('observacao', 'Observação')}</Linha>
            <Linha rotulo="Região:"><select className="campo" style={{ width: 300, flex: 'none' }} aria-label="Região" disabled title={SEM_DADO}><option value="" /></select></Linha>
            <Linha rotulo="Rota de Entrega:"><input className="campo medio" aria-label="Rota de Entrega" disabled title={SEM_DADO} /></Linha>
            <Linha rotulo="Grupo:">
              <select className="campo cheio" aria-label="Grupo" value={f.grupo} onChange={(e) => escolher('grupo')(e.target.value)}>
                <option value="" />{GRUPOS_PEDIDO.map((g) => <option key={g}>{g}</option>)}
              </select>
            </Linha>
            <Linha rotulo="Produto:">
              <input className="campo cheio" placeholder="Código ou descrição" aria-label="Produto" value={f.produto} onChange={(e) => escolher('produto')(e.target.value)} />
            </Linha>
            <Linha rotulo="Centros de Custo:">
              <select className="campo cheio" aria-label="Centros de Custo" value={f.centro} onChange={(e) => escolher('centro')(e.target.value)}>
                <option value="" />{CENTROS_PEDIDO.map((c) => <option key={c.id} value={c.id}>{c.descricao}</option>)}
              </select>
            </Linha>
            <Linha rotulo="Naturezas:">
              <select className="campo cheio" aria-label="Naturezas" value={f.natureza} onChange={(e) => escolher('natureza')(e.target.value)}>
                <option value="" />{NATUREZAS_PEDIDO.map((n) => <option key={n.codigo} value={n.codigo}>{n.descricao}</option>)}
              </select>
              <label className="opcao caixa-borda"><input type="checkbox" {...marca('compras')} /> Compras</label>
              <label className="opcao caixa-borda"><input type="checkbox" {...marca('vendas')} /> Vendas</label>
            </Linha>
          </>
        )}
        <div className="botoes">
          <button className="btn primario" type="submit">Pesquisar</button>
          <button className="btn" type="button" onClick={() => navigate('/erp/pedidos/novo')}>Novo</button>
        </div>
      </form>

      <table className="grade">
        <thead>
          <tr>
            <th className="icone-linha" /><th className="num">Nr.</th><th>Data</th><th className="num">Cod</th><th>Cliente</th><th>Cidade</th><th>UF</th>
            <th>Vendedor</th><th>Status</th><th>Situação</th><th>Obra</th><th className="num">OPs</th><th>Expedição</th><th className="num">Valor Total</th>
          </tr>
        </thead>
        <tbody>
          {lista.map((p) => {
            const c = pessoaDoPedido(p);
            return (
              <tr key={p.numero}>
                <td className="icone-linha"><Link to={`/erp/pedidos/${p.numero}`} title="Abrir pedido" aria-label={`Abrir pedido ${p.numero}`}><AssignmentOutlinedIcon /></Link></td>
                <td className="num"><Link className="linha-link" to={`/erp/pedidos/${p.numero}`}>{p.numero}</Link></td>
                <td>{data(p.data)}</td>
                <td className="num">{c?.codigo ?? ''}</td>
                <td>{c?.nome ?? ''}</td>
                <td>{c?.cidade ?? ''}</td>
                <td>{c?.uf ?? ''}</td>
                <td>{p.vendedor}</td>
                <td>{statusPedido(p.status)?.descricao ?? ''}</td>
                <td>{p.situacao === 'cancelado' ? <span className="selo-situacao cancelado">Cancelado</span> : <span className="selo-situacao">Normal</span>}</td>
                <td>{obraDoPedido(p)?.nome ?? ''}</td>
                <td className="num">{opsDoPedido(p.numero).filter((o) => o.situacao === 'normal').length || ''}</td>
                <td>{expedicoesDoPedido(p.numero).map((x) => x.numero).join(', ')}</td>
                <td className="num">{moeda(valorPedido(p))}</td>
              </tr>
            );
          })}
          {!lista.length && <tr><td colSpan={14} className="vazio">Nenhum pedido encontrado.</td></tr>}
        </tbody>
      </table>
    </div>
  );
}
