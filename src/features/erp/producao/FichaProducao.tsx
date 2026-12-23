import { useEffect, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { where } from 'firebase/firestore';
import AssignmentOutlinedIcon from '@mui/icons-material/AssignmentOutlined';
import { useTituloPagina } from '../../../components/cabecalhoPagina';
import { mensagemDoErro, useItensCatalogo } from '../cadastros/catalogosErp';
import { data, num } from '../estoques/estoquesExemplo';
import { AVISO_GRAVA, buscarErp, useDocumentoErp, useIndiceErp, usePesquisa, usePessoasPorCodigo, useProdutosPorCodigo } from '../leituraErp';
import { TIPOS_ESTOQUE, type ProdutoErp } from '../produtos/produtosRegras';
import FormProducao from './FormProducao';
import { cancelarOp, excluirOp, mudarStatusOp } from './producaoGravacao';
import { custoDaOp, previstoDaOp, statusDoCatalogo, type ProducaoErp } from './producaoRegras';

// A ficha da ordem de produção (2026-12-23): o cabeçalho com o status, o produto com a fórmula, os componentes usados contra o previsto pela
// fórmula de hoje, os pedidos atendidos e os movimentos dela no Kardex (lidos ao pedir). Alterar status lança ou estorna o estoque; Alterar abre
// o formulário (FormProducao.tsx); Cancelar OP desfaz o estoque; Excluir só vale para a do ERP que nunca o mexeu. Grava pelas Functions de
// functions/erpProducao.ts. The Manuscript, 01_FIRESTORE/COLECOES/erp-producao.md.

type Movimento = { codigo: string; seq: number; data: string; tipo: 'E' | 'S'; produto: string; quantidade: number; custo?: number };
type PedidoIndice = { codigo: string; numero: string; data: string; status: string };
const fmtCusto = new Intl.NumberFormat('pt-BR', { minimumFractionDigits: 4, maximumFractionDigits: 4 });
const custo = (v: number) => fmtCusto.format(v);
const lerMovimentos = async (op: string) => (await buscarErp<Movimento>('erp-kardex', [where('origem.tipo', '==', 'producao'), where('origem.codigo', '==', op)], 200)).lista
  .sort((a, b) => a.data.localeCompare(b.data) || a.seq - b.seq);

export default function FichaProducao({ codigo }: { codigo: string }) {
  const navigate = useNavigate();
  useTituloPagina(`Ordem de Produção ${codigo}`);
  const { dado: o, carregando, erro } = useDocumentoErp<ProducaoErp>('erp-producoes', codigo);
  const { dado: ficha } = useDocumentoErp<ProdutoErp>('erp-produtos', o?.produto ?? null);
  const { produtos } = useProdutosPorCodigo();
  const { pessoas } = usePessoasPorCodigo();
  const { itens: indicePedidos } = useIndiceErp<PedidoIndice>('pedidos');
  const empresas = useItensCatalogo('empresas').itens;
  const catalogoStatus = useItensCatalogo('status-producao').itens;
  const status = statusDoCatalogo(catalogoStatus);
  const statusPedido = useItensCatalogo('status-pedido').itens;
  const { resultado: movimentos, carregando: lendo, erro: erroMovimentos, pesquisar } = usePesquisa(lerMovimentos);
  const [aberto, setAberto] = useState(false);
  const [editando, setEditando] = useState(false);
  const [novoStatus, setNovoStatus] = useState('');
  const [mensagem, setMensagem] = useState('');
  const [problema, setProblema] = useState('');
  const [ocupado, setOcupado] = useState(false);
  // Relê os movimentos quando o estoque da OP muda.
  const estoque = `${o?.estoqueAtualizado ?? ''}|${o?.situacao ?? ''}`;
  useEffect(() => { if (aberto) pesquisar(codigo); }, [aberto, codigo, pesquisar, estoque]);
  const fazer = async (acao: () => Promise<string>) => {
    setProblema(''); setMensagem(''); setOcupado(true);
    try { setMensagem(await acao()); } catch (e) { setProblema(mensagemDoErro(e)); } finally { setOcupado(false); }
  };

  if (!o) {
    return (
      <div className="erp-elevor">
        <div className={`mensagem${erro ? ' erro' : ''}`}>{erro || (carregando ? 'Carregando…' : 'Ordem de produção não encontrada.')}</div>
        <div className="botoes"><button className="btn" type="button" onClick={() => navigate('/erp/producoes')}>Consultar</button></div>
      </div>
    );
  }
  if (editando) return <FormProducao op={o} aoGravar={() => { setEditando(false); setMensagem('Ordem de produção gravada.'); }} aoCancelar={() => setEditando(false)} />;
  const normal = o.situacao === 'normal';
  const escolhido = status.find((s) => s.codigo === novoStatus);
  const mudar = () => {
    if (!escolhido) return;
    const [lanca, desfaz] = [escolhido.atualizaEstoque && !o.estoqueAtualizado, !escolhido.atualizaEstoque && o.estoqueAtualizado];
    if (lanca && !window.confirm(`${escolhido.descricao} atualiza o estoque: saem os componentes e entra o produto, hoje. Continuar?`)) return;
    if (desfaz && !window.confirm(`${escolhido.descricao} não atualiza estoque: os movimentos desta OP serão estornados hoje. Continuar?`)) return;
    void fazer(async () => {
      const r = await mudarStatusOp(codigo, escolhido.codigo);
      setNovoStatus('');
      return `Status: ${escolhido.descricao}.${lanca ? ` ${r.movimentos} movimentos no Kardex; o produto entrou a ${custo(r.custo ?? 0)}.` : desfaz ? ` ${r.movimentos} movimentos estornados.` : ''}`;
    });
  };
  const cancelar = () => {
    const motivo = window.prompt(`Motivo do cancelamento da OP ${codigo}:`);
    if (motivo?.trim()) void fazer(async () => { const r = await cancelarOp(codigo, motivo); return `OP cancelada.${r.movimentos ? ` ${r.movimentos} movimentos estornados.` : ''}`; });
  };
  const excluir = () => {
    if (window.confirm(`Excluir a OP ${codigo}?`)) void fazer(async () => { await excluirOp(codigo); navigate('/erp/producoes'); return ''; });
  };
  const produto = produtos.get(o.produto ?? '');
  const previsto = previstoDaOp(o, ficha?.formulacoes);
  const total = custoDaOp(o);
  const formula = ficha?.formulacoes?.find((x) => x.codigo === o.formulacao);
  const empresa = empresas.find((e) => e.codigo === o.empresa);
  const pedidos = o.pedidos.map((p) => ({ ...p, indice: indicePedidos.find((x) => x.codigo === p.pedido) }));
  const valor = (rotulo: string, texto: string | undefined) => <><span className="form-rotulo">{rotulo}</span><b>{texto}</b></>;

  return (
    <div className="erp-elevor">
      <div className="erp-aviso">{AVISO_GRAVA}</div>
      {o.situacao === 'cancelada' && <div className="mensagem erro">OP cancelada{o.motivoCancelamento ? `: ${o.motivoCancelamento}` : ''}.</div>}
      <div className="op-cabeca">
        <span className="form-rotulo">Número:</span><span className="op-numero">{o.codigo}</span>
        {valor('Data Abertura:', data(o.abertura ?? ''))}
        <span className="form-rotulo">Status:</span>
        <span className="op-status">
          {normal ? (
            <select className="campo status-grande" aria-label="Status" value={novoStatus || o.status} disabled={ocupado} onChange={(e) => setNovoStatus(e.target.value === o.status ? '' : e.target.value)}>
              {status.map((s) => <option key={s.codigo} value={s.codigo}>{s.descricao}{s.atualizaEstoque ? ' (atualiza estoque)' : ''}</option>)}
            </select>
          ) : <b>{status.find((s) => s.codigo === o.status)?.descricao ?? o.status}</b>}
          {novoStatus && <button data-grava className="btn primario" type="button" disabled={ocupado} onClick={mudar}>{ocupado ? 'Gravando…' : 'Alterar status'}</button>}
        </span>
        {valor('Empresa:', empresa?.descricao ?? empresa?.nome ?? o.empresa)}
        {valor('Data Fechamento:', data(o.fechamento ?? ''))}
        {valor('Data Previsão:', data(o.previsao ?? ''))}
        <span className="form-rotulo">Cliente:</span>
        <span className="op-cliente">
          <b>{o.cliente ? <Link className="linha-link" to={`/erp/pessoas/${o.cliente}`}>{o.cliente} - {pessoas.get(o.cliente)?.nome}</Link> : ''}</b>
          <span className="op-pedidos" title="Pedidos atendidos por esta OP">
            <AssignmentOutlinedIcon className={pedidos.length ? undefined : 'icone-apagado'} />
            {pedidos.length > 0 && <>Pedido: {[...new Set(pedidos.map((p) => p.pedido))].map((p, i) => <span key={p}>{i ? ', ' : ''}<Link className="linha-link" to={`/erp/pedidos/${p}`}>{p}</Link></span>)}</>}
          </span>
        </span>
      </div>

      {problema && <div className="mensagem erro">{problema}</div>}
      {mensagem && <div className="mensagem">{mensagem}</div>}

      <div className="secao-titulo">Produto produzido:</div>
      <table className="grade compacta">
        <thead><tr><th className="num">Cod</th><th>Produto</th><th>Formulação</th><th className="num">Quantidade</th><th>UN</th><th>Estoque do produto</th><th>Estoque dos componentes</th></tr></thead>
        <tbody>
          <tr>
            <td className="num">{o.produto}</td><td><Link className="linha-link" to={`/erp/produtos/${o.produto}`}>{produto?.descricao}</Link></td>
            <td>{formula?.descricao || (o.formulacao ? `código ${o.formulacao}` : 'sem formulação')}</td><td className="num">{num(o.quantidade)}</td><td>{produto?.unidade}</td>
            <td>{TIPOS_ESTOQUE[o.tipoEstoqueProduto]}</td><td>{TIPOS_ESTOQUE[o.tipoEstoqueComponentes]}</td>
          </tr>
        </tbody>
      </table>
      <p className="op-custo"><span className="form-rotulo">Custo Unitário:</span> <b>{o.quantidade ? custo(total / o.quantidade) : '—'}</b>
        <span className="muted small"> · Estoque atualizado: {o.estoqueAtualizado ? `Sim, em ${data(o.estoqueAtualizadoEm ?? '')}` : 'Não'}</span></p>

      <div className="secao-titulo">Componentes:</div>
      <table className="grade compacta">
        <thead>
          <tr><th className="num">Cod</th><th>Produto</th><th>UN</th><th className="num">Custo Médio</th>
            <th className="num" title="Pela fórmula de hoje, que pode ter mudado depois da OP">Previsto</th><th className="num">Quantidade</th><th className="num">Total</th></tr>
        </thead>
        <tbody>
          {o.componentes.map((c, i) => {
            const p = produtos.get(c.produto);
            return (
              <tr key={`${c.produto}-${i}`}>
                <td className="num">{c.produto}</td><td><Link className="linha-link" to={`/erp/estoques/kardex?produto=${c.produto}`} title="Ver Kardex">{p?.descricao}</Link></td>
                <td>{p?.unidade}</td><td className="num">{custo(c.custoMedio)}</td><td className="num">{previsto.has(c.produto) ? num(previsto.get(c.produto)!) : ''}</td>
                <td className="num">{num(c.quantidade)}</td><td className="num">{custo(c.quantidade * c.custoMedio)}</td>
              </tr>
            );
          })}
          {!o.componentes.length && <tr><td colSpan={7} className="vazio">OP sem componentes.</td></tr>}
        </tbody>
      </table>
      <div className="totais">
        <span>Custo Total Componentes: <b>{custo(total)}</b></span>
        <span className="total-geral">Custo Unitário Produto Produzido: <b>{o.quantidade ? custo(total / o.quantidade) : '—'}</b></span>
      </div>
      <p className="muted small">{o.importadoEm
        ? 'O custo é o que o Elevor gravou na OP. Em parte das OPs antigas ele foi digitado em outra unidade: na dúvida, vale o do Kardex.'
        : 'O custo é o médio dos componentes no dia em que a OP atualizou o estoque.'}</p>

      {o.observacao && <><div className="secao-titulo">Observações gerais da produção</div><p>{o.observacao}</p></>}

      <div className="secao-titulo">Pedidos atendidos</div>
      {!pedidos.length ? <p className="muted">OP sem pedido ligado (produção para estoque).</p> : (
        <table className="grade compacta">
          <thead><tr><th className="num">Pedido</th><th>Data</th><th className="num">Item</th><th>Produto</th><th>Status do pedido</th></tr></thead>
          <tbody>
            {pedidos.map((p) => (
              <tr key={`${p.pedido}-${p.item}`}>
                <td className="num"><Link className="linha-link" to={`/erp/pedidos/${p.pedido}`}>{p.indice?.numero || p.pedido}</Link></td>
                <td>{data(p.indice?.data ?? '')}</td><td className="num">{p.item}</td><td>{produto?.descricao}</td>
                <td>{statusPedido.find((s) => s.codigo === p.indice?.status)?.descricao ?? ''}</td>
              </tr>
            ))}
          </tbody>
        </table>
      )}

      <div className="secao-titulo">Movimentos de estoque desta OP</div>
      {!aberto && <button type="button" className="link-botao" onClick={() => setAberto(true)}>Mostrar os movimentos</button>}
      {aberto && (erroMovimentos ? <div className="mensagem erro">{erroMovimentos}</div> : lendo || !movimentos ? <p className="muted">Carregando…</p> : (
        <table className="grade compacta">
          <thead><tr><th>Data</th><th className="num">Cod</th><th>Produto</th><th className="num">Entrada</th><th className="num">Saída</th><th className="num">Custo</th></tr></thead>
          <tbody>
            {movimentos.map((m) => (
              <tr key={m.codigo}>
                <td>{data(m.data)}</td><td className="num">{m.produto}</td><td>{produtos.get(m.produto)?.descricao}</td>
                <td className="num">{m.tipo === 'E' ? num(m.quantidade) : ''}</td><td className="num">{m.tipo === 'S' ? num(m.quantidade) : ''}</td><td className="num">{custo(m.custo ?? 0)}</td>
              </tr>
            ))}
            {!movimentos.length && <tr><td colSpan={6} className="vazio">Nenhum movimento.</td></tr>}
          </tbody>
        </table>
      ))}
      <div className="botoes">
        {normal && <button data-grava className="btn primario" type="button" disabled={ocupado} onClick={() => { setMensagem(''); setProblema(''); setEditando(true); }}>Alterar</button>}
        <button data-grava className="btn" type="button" onClick={() => navigate('/erp/producoes/novo')}>Novo</button>
        {normal && !o.importadoEm && !o.estoqueAtualizado && <button data-grava className="btn" type="button" disabled={ocupado} onClick={excluir}>Excluir</button>}
        {normal && <button data-grava className="btn" type="button" disabled={ocupado} onClick={cancelar}>Cancelar OP</button>}
        <button className="btn" type="button" onClick={() => navigate('/erp/producoes')}>Consultar</button>
      </div>
    </div>
  );
}
