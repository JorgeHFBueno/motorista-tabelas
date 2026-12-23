import { useMemo, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import AssignmentOutlinedIcon from '@mui/icons-material/AssignmentOutlined';
import ExpandLessIcon from '@mui/icons-material/ExpandLess';
import ExpandMoreIcon from '@mui/icons-material/ExpandMore';
import { useTituloPagina } from '../../../components/cabecalhoPagina';
import '../erpElevor.css';
import Paginacao from '../Paginacao';
import { useCatalogos } from '../cadastros/catalogosErp';
import { caminhosDosGrupos } from '../cadastros/definicoesCadastros';
import { Linha, Opcoes } from '../estoques/campos';
import { data, moeda, num } from '../estoques/estoquesExemplo';
import { AVISO_GRAVA, useIndiceErp, usePessoasPorCodigo, useProdutosPorCodigo } from '../leituraErp';
import CampoPessoa from '../notas/CampoPessoa';
import type { EntradaProducao } from '../producao/producaoRegras';
import {
  FILTRO_PEDIDOS_ERP, filtrarPedidosErp, nomeEm, nomesDoCatalogo, porPedido, statusEmOrdem, type EntradaExpedicao, type EntradaPedido, type FiltroPedidosErp,
} from './pedidosErp';

// /erp/pedidos: Consulta de Pedidos (CL_Pedidos do Elevor) com dados reais desde 2026-12-23: os filtros na ordem do Elevor (Transportador e
// Expedição pelas cargas do pedido), "Mais Opções" com os escondidos, Pesquisar | Novo e a grade (o ícone e o número abrem o pedido). Abre em
// Venda, Normal e Pendentes. Filtra no navegador o índice dos pedidos (1 leitura; com os das cargas, OPs, pessoas e produtos e os 6
// catálogos, 15); os filtros que o índice não tem ficam desligados. The Manuscript, 01_FIRESTORE/COLECOES/erp-comercial.md.

const CATALOGOS = ['empresas', 'vendedores', 'status-pedido', 'centros-custo', 'subcentros-custo', 'grupos-produtos'];
const SEM_ROTA = 'O ERP não guarda rota nem região; o filtro não é usado.';
const SO_NA_FICHA = 'A consulta não guarda esse dado (ele aparece na ficha do pedido); o filtro não é usado.';

export default function ErpPedidosPage() {
  useTituloPagina('Consulta de Pedidos');
  const navigate = useNavigate();
  const [f, setF] = useState<FiltroPedidosErp>(FILTRO_PEDIDOS_ERP);
  const [aplicado, setAplicado] = useState<FiltroPedidosErp>(FILTRO_PEDIDOS_ERP);
  const [mais, setMais] = useState(false);
  const [pagina, setPagina] = useState(0);
  const [porPagina, setPorPagina] = useState(50);
  const pedidos = useIndiceErp<EntradaPedido>('pedidos');
  const cargas = useIndiceErp<EntradaExpedicao>('expedicoes');
  const ops = useIndiceErp<EntradaProducao>('producoes');
  const { pessoas } = usePessoasPorCodigo();
  const { produtos } = useProdutosPorCodigo();
  const cat = useCatalogos(CATALOGOS);
  const nomes = useMemo(() => ({
    vendedores: nomesDoCatalogo(cat.vendedores), status: nomesDoCatalogo(cat['status-pedido']), subcentros: nomesDoCatalogo(cat['subcentros-custo']),
  }), [cat]);
  const cargasPorPedido = useMemo(() => porPedido(cargas.itens), [cargas.itens]);
  const opsPorPedido = useMemo(() => porPedido(ops.itens.filter((o) => o.situacao === 'normal')), [ops.itens]);
  const grupos = useMemo(() => [...caminhosDosGrupos(cat['grupos-produtos'] ?? [])].sort((a, b) => a[1].localeCompare(b[1], 'pt-BR')), [cat]);
  const { transportadores, ufs } = useMemo(() => ({
    transportadores: [...new Set(cargas.itens.map((x) => x.transportador).filter(Boolean))].map((c) => ({ codigo: c, descricao: pessoas.get(c)?.nome ?? c }))
      .sort((a, b) => a.descricao.localeCompare(b.descricao, 'pt-BR')),
    ufs: [...new Set(pedidos.itens.map((p) => pessoas.get(p.cliente)?.uf ?? '').filter(Boolean))].sort(),
  }), [cargas.itens, pedidos.itens, pessoas]);
  const lista = useMemo(() => filtrarPedidosErp(pedidos.itens, aplicado, { pessoas, produtos, grupos: cat['grupos-produtos'] ?? [], cargasPorPedido }),
    [pedidos.itens, aplicado, pessoas, produtos, cat, cargasPorPedido]);

  const escolher = (k: keyof FiltroPedidosErp) => (v: string) => setF((x) => ({ ...x, [k]: v }));
  const campo = (k: keyof FiltroPedidosErp, rotulo: string, classe = 'campo cheio') => (
    <input className={classe} aria-label={rotulo} value={f[k]} onChange={(e) => escolher(k)(e.target.value)} />
  );
  const opcoesDe = (k: keyof FiltroPedidosErp, rotulo: string, itens: Array<Record<string, string>> | undefined, vazio = '', classe = 'campo cheio') => (
    <select className={classe} aria-label={rotulo} value={f[k]} onChange={(e) => escolher(k)(e.target.value)}>
      <option value="">{vazio}</option>{(itens ?? []).map((i) => <option key={i.codigo} value={i.codigo}>{i.descricao || i.nome}</option>)}
    </select>
  );
  const erro = pedidos.erro || cargas.erro || ops.erro;

  return (
    <div className="erp-elevor">
      <div className="erp-aviso">{AVISO_GRAVA}</div>
      <form className="consulta-pedidos" onSubmit={(e) => { e.preventDefault(); setAplicado(f); setPagina(0); }}>
        <Linha rotulo="Empresa:">{opcoesDe('empresa', 'Empresa', cat.empresas, 'Todas')}</Linha>
        <div className="form-linha dupla">
          <div className="form-rotulo">Número:</div>
          <div className="form-controle">
            <input className="campo cp-curto" aria-label="Número" title="O número do pedido; se nenhum tiver esse número, o código do Elevor" value={f.numero} onChange={(e) => escolher('numero')(e.target.value)} />
          </div>
          <div className="form-rotulo">Número de Origem:</div>
          <div className="form-controle"><input className="campo cp-curto" aria-label="Número de Origem" disabled title="Vazio em todos os pedidos do Elevor; o filtro não é usado." /></div>
        </div>
        <Linha rotulo="Período:">
          <input type="date" className="campo" aria-label="Período: de" value={f.de} onChange={(e) => escolher('de')(e.target.value)} /> <span>à</span>
          <input type="date" className="campo" aria-label="Período: até" value={f.ate} onChange={(e) => escolher('ate')(e.target.value)} />
          <Opcoes nome="periodo" valor={f.periodo} onChange={escolher('periodo')} opcoes={[{ valor: 'data', rotulo: 'Emissão' }, { valor: 'entrega', rotulo: 'Data Entrega' }]} />
        </Linha>
        <Linha rotulo="Cliente:"><CampoPessoa classe="campo cp-cliente" valor={f.cliente} onChange={escolher('cliente')} pessoas={pessoas} /></Linha>
        <Linha rotulo="Vendedor:">{opcoesDe('vendedor', 'Vendedor', cat.vendedores, 'Todos')}</Linha>
        <Linha rotulo="Transportador:">
          <span title="O transportador das expedições do pedido">{opcoesDe('transportador', 'Transportador', transportadores, '', 'campo cp-transportador')}</span>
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
          <span title="Pendentes: ainda há quantidade a entregar. Entregues: não falta entregar nada.">
            <Opcoes nome="opcao" valor={f.opcao} onChange={escolher('opcao')}
              opcoes={[{ valor: '', rotulo: 'Geral' }, { valor: 'pendentes', rotulo: 'Pendentes' }, { valor: 'entregues', rotulo: 'Entregues' }]} />
          </span>
        </Linha>
        <Linha rotulo="Status:">{opcoesDe('status', 'Status', statusEmOrdem(cat['status-pedido'] ?? []), 'Todos')}</Linha>
        <Linha rotulo="Expedição:">{campo('expedicao', 'Expedição', 'campo cp-curto')}</Linha>
        <Linha rotulo="Rota:"><select className="campo cheio" aria-label="Rota" disabled title={SEM_ROTA}><option value="" /></select></Linha>
        <Linha rotulo="">
          <button type="button" className="btn" aria-expanded={mais} onClick={() => setMais((m) => !m)}>Mais Opções {mais ? <ExpandLessIcon /> : <ExpandMoreIcon />}</button>
        </Linha>
        {mais && (
          <>
            <Linha rotulo="Tipo de Entrega:">
              <fieldset className="sem-borda" disabled title={SO_NA_FICHA}>
                <Opcoes nome="tipoEntrega" valor="" onChange={() => undefined}
                  opcoes={[{ valor: '', rotulo: 'Todos' }, { valor: 'entregar', rotulo: 'Entregar' }, { valor: 'retirar', rotulo: 'Retirar no Estabelecimento' }]} />
              </fieldset>
            </Linha>
            <Linha rotulo="Cidade-Estado:">
              <select className="campo" style={{ width: 90, flex: 'none' }} aria-label="Estado" value={f.uf} onChange={(e) => escolher('uf')(e.target.value)}>
                <option value="" />{ufs.map((u) => <option key={u}>{u}</option>)}
              </select>
              <input className="campo cheio" placeholder="Cidade" aria-label="Cidade" value={f.cidade} onChange={(e) => escolher('cidade')(e.target.value)} />
            </Linha>
            <Linha rotulo="Observação:"><input className="campo cheio" aria-label="Observação" disabled title={SO_NA_FICHA} /></Linha>
            <Linha rotulo="Região:"><select className="campo" style={{ width: 300, flex: 'none' }} aria-label="Região" disabled title={SEM_ROTA}><option value="" /></select></Linha>
            <Linha rotulo="Rota de Entrega:"><input className="campo medio" aria-label="Rota de Entrega" disabled title={SEM_ROTA} /></Linha>
            <Linha rotulo="Grupo:">{opcoesDe('grupo', 'Grupo', grupos.map(([codigo, descricao]) => ({ codigo, descricao })))}</Linha>
            <Linha rotulo="Produto:">
              <input className="campo cheio" placeholder="Código ou descrição" aria-label="Produto" value={f.produto} onChange={(e) => escolher('produto')(e.target.value)} />
            </Linha>
            <Linha rotulo="Centros de Custo:">{opcoesDe('centro', 'Centros de Custo', cat['centros-custo'])}</Linha>
            <Linha rotulo="Obra (subcentro):">{opcoesDe('subcentro', 'Obra (subcentro)', cat['subcentros-custo'])}</Linha>
            <Linha rotulo="Naturezas:">
              <select className="campo cheio" aria-label="Naturezas" disabled title={SO_NA_FICHA}><option value="" /></select>
              <label className="opcao caixa-borda" title={SO_NA_FICHA}><input type="checkbox" disabled /> Compras</label>
              <label className="opcao caixa-borda" title={SO_NA_FICHA}><input type="checkbox" disabled /> Vendas</label>
            </Linha>
          </>
        )}
        <div className="botoes">
          <button className="btn primario" type="submit">Pesquisar</button>
          <button data-grava className="btn" type="button" onClick={() => navigate('/erp/pedidos/novo')}>Novo</button>
        </div>
      </form>

      <table className="grade">
        <thead>
          <tr>
            <th className="icone-linha" /><th className="num">Nr.</th><th>Data</th><th className="num">Cod</th><th>Cliente</th><th>Cidade</th><th>UF</th>
            <th>Vendedor</th><th>Status</th><th>Situação</th><th title="O subcentro de custo do pedido">Obra</th><th className="num">OPs</th><th>Expedição</th>
            <th className="num" title="A quantidade que falta entregar, somando os itens">A Entregar</th><th className="num">Valor Total</th>
          </tr>
        </thead>
        <tbody>
          {lista.slice(pagina * porPagina, (pagina + 1) * porPagina).map((p) => {
            const c = pessoas.get(p.cliente);
            return (
              <tr key={p.codigo}>
                <td className="icone-linha"><Link to={`/erp/pedidos/${p.codigo}`} title="Abrir pedido" aria-label={`Abrir pedido ${p.numero}`}><AssignmentOutlinedIcon /></Link></td>
                <td className="num"><Link className="linha-link" to={`/erp/pedidos/${p.codigo}`}>{p.numero || p.codigo}</Link></td>
                <td>{data(p.data)}</td>
                <td className="num">{p.cliente}</td>
                <td>{c?.nome ?? p.nomeCliente}</td>
                <td>{c?.cidade ?? ''}</td>
                <td>{c?.uf ?? ''}</td>
                <td>{nomeEm(nomes.vendedores, p.vendedor)}</td>
                <td>{nomeEm(nomes.status, p.status)}</td>
                <td>{p.situacao === 'cancelado' ? <span className="selo-situacao cancelado">Cancelado</span> : <span className="selo-situacao">Normal</span>}</td>
                <td>{nomeEm(nomes.subcentros, p.subcentro)}</td>
                <td className="num">{opsPorPedido.get(p.codigo)?.length ?? ''}</td>
                <td>{(cargasPorPedido.get(p.codigo) ?? []).map((x) => x.codigo).join(', ')}</td>
                <td className="num">{p.pendente > 0 ? num(p.pendente) : ''}</td>
                <td className="num">{moeda(p.valor)}</td>
              </tr>
            );
          })}
          {!lista.length && <tr><td colSpan={15} className="vazio">{erro || (pedidos.carregando ? 'Carregando…' : 'Nenhum pedido encontrado.')}</td></tr>}
        </tbody>
        {lista.length > 0 && (
          <tfoot><tr className="linha-total"><td colSpan={14}>Total ({lista.length})</td><td className="num">{moeda(lista.reduce((s, p) => s + p.valor, 0))}</td></tr></tfoot>
        )}
      </table>
      <Paginacao total={lista.length} pagina={pagina} porPagina={porPagina} onPagina={setPagina} onPorPagina={(n) => { setPorPagina(n); setPagina(0); }} />
    </div>
  );
}
