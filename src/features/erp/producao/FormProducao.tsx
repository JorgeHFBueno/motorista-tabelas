import { useMemo, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import DeleteOutlineIcon from '@mui/icons-material/DeleteOutline';
import { useTituloPagina } from '../../../components/cabecalhoPagina';
import { mensagemDoErro, useItensCatalogo } from '../cadastros/catalogosErp';
import CampoProduto from '../CampoProduto';
import { data, hoje, lerNumero, num } from '../estoques/estoquesExemplo';
import { nomesDeEmpresas } from '../estoques/estoquesRegras';
import { AVISO_GRAVA, lerDocumentoErp, useDocumentoErp, usePesquisa, usePessoasPorCodigo, usePosicaoEstoque, useProdutosPorCodigo } from '../leituraErp';
import CampoPessoa from '../notas/CampoPessoa';
import { codigoDaPessoa } from '../notas/notasRegras';
import { useIndiceFormulacoes } from '../produtos/produtosErp';
import { produtoDigitado, type ProdutoErp } from '../produtos/produtosRegras';
import { gravarOp } from './producaoGravacao';
import { conferirForm, custoDoForm, previstoDaOp, statusDoCatalogo, type LinhaComponente, type ProducaoErp } from './producaoRegras';

// Lançamento de Produção (CD_Producoes do Elevor), como o do ERP do Samuel: a OP nova, e a alteração de uma que ainda não mexeu no estoque (com o
// estoque atualizado, só a previsão, o cliente, os pedidos e a observação). Carregar Componentes monta a grade pela fórmula, que se ajusta para o
// consumo real; o estoque só muda quando o status chega a um que o atualiza (FichaProducao.tsx). Grava pela Function erpProducaoGravar.
// The Manuscript, 01_FIRESTORE/COLECOES/erp-producao.md.

const fmtCusto = new Intl.NumberFormat('pt-BR', { minimumFractionDigits: 4, maximumFractionDigits: 4 });
const paraCampo = (v: number) => (v ? String(v).replace('.', ',') : '');
let seq = 0;
const linha = (produto: string, quantidade: string, previsto: number | null): LinhaComponente => ({ chave: `c${++seq}`, produto, quantidade, previsto });
type PedidoLido = { codigo: string; numero?: string; situacao: string; cliente?: string; itens?: Array<{ item: number; produto?: string; quantidade?: number }> };
const lerPedido = async ({ codigo, produto }: { codigo: string; produto: string }) => {
  const p = await lerDocumentoErp<PedidoLido>('erp-pedidos', codigo);
  return { codigo, situacao: p?.situacao ?? '', itens: (p?.itens ?? []).filter((i) => i.produto === produto), existe: Boolean(p) };
};

export default function FormProducao({ op: o, aoGravar, aoCancelar }: { op: ProducaoErp | null; aoGravar?: () => void; aoCancelar?: () => void }) {
  const navigate = useNavigate();
  useTituloPagina(o ? `Alterar Ordem de Produção ${o.codigo}` : 'Lançamento de Produção');
  const { produtos } = useProdutosPorCodigo();
  const { pessoas } = usePessoasPorCodigo();
  const { formulacoes } = useIndiceFormulacoes();
  const comFormula = useMemo(() => new Set(formulacoes.map((f) => f.produto)), [formulacoes]);
  const { posicao } = usePosicaoEstoque();
  const empresas = nomesDeEmpresas(useItensCatalogo('empresas').itens);
  const status = statusDoCatalogo(useItensCatalogo('status-producao').itens).filter((s) => !s.finalizado && !s.atualizaEstoque);
  const [f, setF] = useState({
    empresa: o?.empresa ?? '', produto: o?.produto ?? '', formulacao: o?.formulacao ?? '', quantidade: paraCampo(o?.quantidade ?? 0), previsao: o?.previsao ?? '', cliente: o?.cliente ?? '',
    observacao: o?.observacao ?? '', status: '',
  });
  const [comps, setComps] = useState<LinhaComponente[]>(() => (o?.componentes ?? []).map((c) => linha(c.produto, paraCampo(c.quantidade), null)));
  const [carregadoPara, setCarregadoPara] = useState<string | null>(null);
  const [pedidos, setPedidos] = useState(o?.pedidos ?? []);
  const [novoComp, setNovoComp] = useState('');
  const [codigoPedido, setCodigoPedido] = useState('');
  const { resultado: pedidoLido, pesquisar: procurarPedido, erro: erroPedido } = usePesquisa(lerPedido);
  const [erro, setErro] = useState('');
  const [gravando, setGravando] = useState(false);
  const preso = o?.estoqueAtualizado ?? false;
  const produto = produtoDigitado(f.produto, produtos);
  const { dado: ficha } = useDocumentoErp<ProdutoErp>('erp-produtos', produto?.codigo ?? null);
  const quantidade = lerNumero(f.quantidade) ?? 0;
  const formula = ficha?.formulacoes?.find((x) => x.codigo === f.formulacao) ?? ficha?.formulacoes?.find((x) => x.padrao) ?? ficha?.formulacoes?.[0];
  const chaveGrade = `${produto?.codigo ?? ''}|${quantidade}|${formula?.codigo ?? ''}`;
  const gradeVelha = !preso && carregadoPara !== null && carregadoPara !== chaveGrade;
  const saldos = useMemo(() => new Map(posicao.filter((e) => e.empresa === f.empresa && e.tipo === '1').map((e) => [e.produto, e])), [posicao, f.empresa]);
  const set = (k: keyof typeof f) => (e: { target: { value: string } }) => setF((x) => ({ ...x, [k]: e.target.value }));
  const total = custoDoForm(comps, saldos);

  const carregar = () => {
    if (!produto || !(quantidade > 0)) return;
    const previsto = previstoDaOp({ formulacao: formula?.codigo, quantidade }, ficha?.formulacoes);
    setComps([...previsto].map(([p, q]) => linha(p, paraCampo(q), q)));
    setCarregadoPara(chaveGrade);
    setErro(previsto.size ? '' : 'Produto sem formulação: adicione os componentes à mão.');
  };
  const adicionar = () => {
    const p = produtoDigitado(novoComp, produtos);
    if (!p) { setErro('Componente não encontrado.'); return; }
    setComps((l) => [...l, linha(p.codigo, '', null)]);
    setCarregadoPara((x) => x ?? chaveGrade);
    setNovoComp(''); setErro('');
  };
  const gravar = async () => {
    const problema = conferirForm({ empresa: f.empresa, produto: produto?.codigo ?? '', quantidade: f.quantidade, componentes: comps, gradeVelha });
    if (problema) { setErro(problema); return; }
    const semQuantidade = !comps.length && !preso && !window.confirm('A OP vai ficar sem componentes. Gravar assim mesmo?');
    if (semQuantidade) return;
    setErro(''); setGravando(true);
    try {
      const { codigo } = await gravarOp({
        ...(o ? { codigo: o.codigo } : {}), empresa: f.empresa, cliente: codigoDaPessoa(f.cliente), produto: produto!.codigo, formulacao: o && f.formulacao === o.formulacao ? f.formulacao : formula?.codigo ?? '', quantidade,
        ...(!o && f.status ? { status: f.status } : {}), previsao: f.previsao, observacao: f.observacao, componentes: comps.map((c) => ({ produto: c.produto, quantidade: lerNumero(c.quantidade) ?? 0 })), pedidos,
      });
      if (o) aoGravar?.(); else navigate(`/erp/producoes/${codigo}`, { replace: true });
    } catch (e) { setErro(mensagemDoErro(e)); setGravando(false); }
  };

  return (
    <div className="erp-elevor">
      <div className="erp-aviso">{AVISO_GRAVA}</div>
      {preso && <div className="mensagem">O estoque desta OP já foi atualizado: o produto, a quantidade e os componentes só mudam depois de voltar o status para um que não atualiza estoque.</div>}
      <div className="op-cabeca">
        <span className="form-rotulo">Número:</span><span className="op-numero">{o?.codigo ?? '(ao gravar)'}</span>
        <span className="form-rotulo">Data Abertura:</span><b>{data(o?.abertura ?? hoje())}</b>
        {!o && (
          <>
            <span className="form-rotulo">Status:</span>
            <select className="campo status-grande" aria-label="Status" value={f.status} onChange={set('status')}>
              <option value="">(primeiro status)</option>{status.map((s) => <option key={s.codigo} value={s.codigo}>{s.descricao}</option>)}
            </select>
          </>
        )}
        <span className="form-rotulo">Empresa:</span>
        <select className="campo" aria-label="Empresa" value={f.empresa} disabled={preso} onChange={set('empresa')}>
          <option value="" />{[...empresas].map(([c, n]) => <option key={c} value={c}>{n}</option>)}
        </select>
        <span className="form-rotulo">Data Previsão:</span>
        <input type="date" className="campo curto" aria-label="Data Previsão" value={f.previsao} onChange={set('previsao')} />
        <span className="form-rotulo" style={{ gridColumnStart: 1 }}>Cliente:</span>
        <span className="op-cliente"><CampoPessoa valor={f.cliente} onChange={(v) => setF((x) => ({ ...x, cliente: v }))} pessoas={pessoas} /></span>
      </div>

      <div className="secao-titulo">Produto a ser produzido:</div>
      <div className="linha-entrada com-rotulos op-produto">
        <label className="entrada-produto"><span className="rotulo-coluna">Produto</span>
          <CampoProduto id="op-produto" valor={f.produto} desabilitado={preso} produtos={produtos} soComFormula={comFormula.size ? comFormula : undefined}
            onChange={(v) => { setF((x) => ({ ...x, produto: v, formulacao: '' })); setPedidos([]); }} />
        </label>
        <label><span className="rotulo-coluna">Formulação</span>
          <select className="campo medio" aria-label="Formulação" value={formula?.codigo ?? ''} disabled={preso || !ficha?.formulacoes?.length} onChange={set('formulacao')}>
            {!ficha?.formulacoes?.length && <option value="">{produto ? 'sem formulação' : ''}</option>}
            {ficha?.formulacoes?.map((x) => <option key={x.codigo} value={x.codigo}>{x.descricao || x.codigo}{x.padrao ? ' (padrão)' : ''}</option>)}
          </select>
        </label>
        <label><span className="rotulo-coluna">Quantidade</span><input className="campo curto num" aria-label="Quantidade" inputMode="decimal" value={f.quantidade} disabled={preso} onChange={set('quantidade')} /></label>
        <label><span className="rotulo-coluna">UN</span><span className="op-un">{produto?.unidade ?? ''}</span></label>
        {!preso && <button type="button" className="btn" disabled={!ficha || !(quantidade > 0)} title="Monta a grade com os componentes da formulação, para conferir e ajustar antes de gravar" onClick={carregar}>Carregar Componentes</button>}
      </div>
      {produto && <p className="muted small">{produto.descricao}</p>}

      <div className="secao-titulo">Componentes:</div>
      {gradeVelha && <div className="mensagem erro">O produto, a formulação ou a quantidade mudou depois de carregar: clique em Carregar Componentes de novo.</div>}
      {!preso && (
        <div className="linha-entrada">
          <CampoProduto id="op-componente" rotulo="Adicionar componente" valor={novoComp} onChange={setNovoComp} produtos={produtos} />
          <button type="button" className="btn" onClick={adicionar}>Adicionar</button>
        </div>
      )}
      <table className="grade compacta">
        <thead>
          <tr><th className="num">Cod</th><th>Produto</th><th>UN</th><th className="num">Custo Médio</th><th className="num" title="Saldo próprio na empresa da OP">Disponível</th><th className="num">Previsto</th>
            <th className="num">Quantidade</th><th className="num">Total</th>{!preso && <th />}</tr>
        </thead>
        <tbody>
          {comps.map((c) => {
            const p = produtos.get(c.produto);
            const s = saldos.get(c.produto);
            const q = lerNumero(c.quantidade) ?? 0;
            return (
              <tr key={c.chave}>
                <td className="num">{c.produto}</td><td><Link className="linha-link" to={`/erp/estoques/kardex?produto=${c.produto}`} title="Ver Kardex">{p?.descricao}</Link></td><td>{p?.unidade}</td>
                <td className="num">{fmtCusto.format(s?.custoMedio ?? 0)}</td><td className={`num${!preso && (s?.saldo ?? 0) < q ? ' negativo' : ''}`}>{num(s?.saldo ?? 0)}</td><td className="num">{c.previsto === null ? '' : num(c.previsto)}</td>
                <td className="num">{preso ? num(q) : <input className="campo mini num" inputMode="decimal" aria-label={`Quantidade de ${p?.descricao}`} value={c.quantidade} onChange={(e) => setComps((l) => l.map((x) => (x.chave === c.chave ? { ...x, quantidade: e.target.value } : x)))} />}</td>
                <td className="num">{fmtCusto.format(q * (s?.custoMedio ?? 0))}</td>
                {!preso && <td><button className="btn btn-icone" type="button" aria-label="Tirar o componente" onClick={() => setComps((l) => l.filter((x) => x.chave !== c.chave))}><DeleteOutlineIcon /></button></td>}
              </tr>
            );
          })}
          {!comps.length && <tr><td colSpan={9} className="vazio">Escolha o produto e a quantidade e clique em Carregar Componentes.</td></tr>}
        </tbody>
      </table>
      <div className="totais">
        <span>Custo Total Componentes: <b>{fmtCusto.format(total)}</b></span>
        <span className="total-geral">Custo Unitário previsto: <b>{quantidade > 0 ? fmtCusto.format(total / quantidade) : '—'}</b></span>
      </div>

      <div className="secao-titulo">Pedidos atendidos</div>
      <div className="linha-entrada">
        <input className="campo curto" aria-label="Código do pedido" inputMode="numeric" placeholder="nº do pedido" value={codigoPedido} onChange={(e) => setCodigoPedido(e.target.value)} />
        <button type="button" className="btn" disabled={!produto || !/^\d+$/.test(codigoPedido.trim())} title={produto ? undefined : 'Escolha o produto antes'} onClick={() => procurarPedido({ codigo: codigoPedido.trim(), produto: produto!.codigo })}>Procurar itens</button>
        {pedidoLido && !erroPedido && (pedidoLido.itens.length ? pedidoLido.itens.filter((i) => !pedidos.some((p) => p.pedido === pedidoLido.codigo && p.item === i.item)).map((i) => (
          <button key={i.item} type="button" className="btn" onClick={() => setPedidos((l) => [...l, { pedido: pedidoLido.codigo, item: i.item }])}>+ Pedido {pedidoLido.codigo}, item {i.item} ({num(i.quantidade ?? 0)})</button>
        )) : <span className="muted">{pedidoLido.existe ? `O pedido ${pedidoLido.codigo} não tem este produto.` : `Não existe o pedido ${pedidoLido.codigo}.`}</span>)}
        {erroPedido && <span className="negativo">{erroPedido}</span>}
      </div>
      {pedidos.length > 0 && (
        <p>{pedidos.map((p) => (
          <span key={`${p.pedido}-${p.item}`} className="op-pedidos"><Link className="linha-link" to={`/erp/pedidos/${p.pedido}`}>Pedido {p.pedido}</Link>, item {p.item}{' '}
            <button type="button" className="link-botao" aria-label={`Tirar o pedido ${p.pedido}, item ${p.item}`} onClick={() => setPedidos((l) => l.filter((x) => x !== p))}><DeleteOutlineIcon /></button></span>
        ))}</p>
      )}

      <div className="form rotulos-normais op-observacao">
        <div className="rotulo-coluna">Observações gerais da produção:</div>
        <textarea className="campo cheio area" rows={3} maxLength={4000} aria-label="Observações gerais da produção" value={f.observacao} onChange={set('observacao')} />
      </div>
      {erro && <div className="mensagem erro">{erro}</div>}
      <div className="botoes">
        <button className="btn primario" type="button" disabled={gravando || !produto} onClick={() => void gravar()}>{gravando ? 'Gravando…' : 'Gravar'}</button>
        <button className="btn" type="button" disabled={gravando} onClick={() => (aoCancelar ? aoCancelar() : navigate('/erp/producoes'))}>{o ? 'Desistir' : 'Consultar'}</button>
      </div>
    </div>
  );
}
