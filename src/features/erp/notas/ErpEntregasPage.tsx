import { Fragment, useEffect, useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import KeyboardDoubleArrowRightIcon from '@mui/icons-material/KeyboardDoubleArrowRight';
import SearchIcon from '@mui/icons-material/Search';
import { useTituloPagina } from '../../../components/cabecalhoPagina';
import '../erpElevor.css';
import { mensagemDoErro, useCatalogos } from '../cadastros/catalogosErp';
import { Linha, Opcoes } from '../estoques/campos';
import { data, moeda, num } from '../estoques/estoquesExemplo';
import { opcao } from '../financeiro/titulosRegras';
import { AVISO_GRAVA, DIA_DOS_DADOS, lerItens, useIndiceErp, usePesquisa, usePessoasPorCodigo, useProdutosPorCodigo } from '../leituraErp';
import Paginacao from '../Paginacao';
import CampoPessoa from './CampoPessoa';
import { confirmarEntrega, desfazerEntrega } from './notaGravacao';
import { buscarNotas, buscarNotasDosPedidos, buscarNotasPorNumero, type ResultadoNotas } from './notasErp';
import {
  cargasDaNota, dataHora, entregueEm, FILTRO_ENTREGAS_REAL, filtrarEntregas, linkDaNota, numeroDaNota, quantidadeDaNota, transportadoresDaNota, type EntradaExpedicao,
  type FiltroEntregasReal, type NotaErp,
} from './notasRegras';

// /erp/notas/entregas: Controle de Entregas (CL_NotasEntregas do Elevor) com dados reais (erp-notas; 2026-12-23): as notas de
// saída não canceladas do período, ou as dos números (o Número junta vários com >>, por Nota ou Pedido); a seta abre os itens. As expedições
// são as cargas dos pedidos da nota (erp-indices/expedicoes). O Elevor não tem a entrega por item, e marcou como entregue quase toda nota
// própria, sem a data. Confirmar Entrega guarda quando e quem recebeu (erpNotaEntrega). The Manuscript, 01_FIRESTORE/COLECOES/erp-comercial.md.

const PADRAO: FiltroEntregasReal = { ...FILTRO_ENTREGAS_REAL, de: `${DIA_DOS_DADOS.slice(0, 7)}-01`, ate: DIA_DOS_DADOS };
const CATALOGOS = ['empresas', 'vendedores'];
type EntradaPedido = { codigo: string; numero: string; tipo: string };

async function ler(f: FiltroEntregasReal): Promise<ResultadoNotas & { filtro: FiltroEntregasReal }> {
  if (f.numeros.length && f.documento === 'nota') return { filtro: f, ...(await buscarNotasPorNumero(f.numeros)) };
  if (f.numeros.length) {
    // A equipe digita o número do pedido; a nota guarda o código.
    const codigos = (await lerItens<EntradaPedido>('erp-indices', ['pedidos'])).filter((p) => p.tipo === 'V' && f.numeros.includes(p.numero)).map((p) => p.codigo);
    return { filtro: f, ...(await buscarNotasDosPedidos(codigos)) };
  }
  if (!f.de && !f.ate) return { filtro: f, lista: [], aviso: 'Informe o número ou o período.' };
  return { filtro: f, ...(await buscarNotas({ por: 'periodo', campo: 'emissao', de: f.de, ate: f.ate })) };
}

export default function ErpEntregasPage() {
  useTituloPagina('Controle de Entregas');
  const [f, setF] = useState<FiltroEntregasReal>(PADRAO);
  const [digitado, setDigitado] = useState('');
  const [abertos, setAbertos] = useState<Set<string>>(new Set());
  const [pagina, setPagina] = useState(0);
  const [porPagina, setPorPagina] = useState(50);
  const { resultado, carregando, erro, pesquisar } = usePesquisa(ler);
  const { empresas = [], vendedores = [] } = useCatalogos(CATALOGOS);
  const { pessoas } = usePessoasPorCodigo();
  const { produtos } = useProdutosPorCodigo();
  const { itens: pedidos } = useIndiceErp<EntradaPedido>('pedidos');
  const { itens: expedicoes } = useIndiceErp<EntradaExpedicao>('expedicoes');
  useEffect(() => { pesquisar(PADRAO); }, [pesquisar]);

  const numeroPedido = useMemo(() => new Map(pedidos.map((p) => [p.codigo, p.numero])), [pedidos]);
  const cargasPorPedido = useMemo(() => {
    const m = new Map<string, EntradaExpedicao[]>();
    for (const x of expedicoes) for (const p of x.pedidos) m.set(p, [...(m.get(p) ?? []), x]);
    return m;
  }, [expedicoes]);
  const transportadores = useMemo(() => [...pessoas.values()].filter((p) => p.transportador), [pessoas]);
  const nomeVendedor = useMemo(() => new Map(vendedores.map((v) => [v.codigo, v.nomeReduzido || v.nome])), [vendedores]);
  const nome = (codigo: string | undefined) => pessoas.get(codigo ?? '')?.nome ?? codigo ?? '';
  const lista = useMemo(() => (resultado ? filtrarEntregas(resultado.lista, resultado.filtro, (c) => pessoas.get(c)?.nome ?? '',
    (n) => transportadoresDaNota(n, cargasDaNota(n, cargasPorPedido))) : []), [resultado, pessoas, cargasPorPedido]);

  const escolher = (k: Exclude<keyof FiltroEntregasReal, 'numeros'>) => (v: string) => setF((x) => ({ ...x, [k]: v }));
  const comDigitado = () => { const n = digitado.trim(); return n && !f.numeros.includes(n) ? { ...f, numeros: [...f.numeros, n] } : f; };
  const adicionar = () => { setF(comDigitado()); setDigitado(''); };
  const enviar = () => {
    const novo = comDigitado(); // número digitado e não adicionado com >> também vale
    setDigitado(''); setF(novo); setAbertos(new Set()); setPagina(0);
    pesquisar(novo);
  };
  const abrir = (k: string) => setAbertos((a) => { const c = new Set(a); if (c.has(k)) c.delete(k); else c.add(k); return c; });
  const [entregando, setEntregando] = useState<{ codigo: string; em: string; recebedor: string } | null>(null);
  const [gravando, setGravando] = useState(false);
  const [problema, setProblema] = useState('');
  const gravar = async (acao: () => Promise<unknown>) => {
    setGravando(true); setProblema('');
    try { await acao(); setEntregando(null); if (resultado) pesquisar(resultado.filtro); } catch (e) { setProblema(mensagemDoErro(e)); } finally { setGravando(false); }
  };
  const agora = () => new Date(Date.now() - 3 * 3600_000).toISOString().slice(0, 16);
  const situacao = (n: NotaErp) => (n.entrega?.entregue
    ? <><span title={entregueEm(n) ? undefined : 'O Elevor marcou a nota como entregue, sem guardar a data'}>Entregue {dataHora(entregueEm(n)) || <span className="muted">(sem data)</span>}{n.entrega.recebedor && <div className="muted small">{n.entrega.recebedor}</div>}</span>
      {' '}<button data-grava type="button" className="link-botao nao-imprimir" disabled={gravando} onClick={() => { if (window.confirm(`Desfazer a entrega da nota ${numeroDaNota(n)}?`)) void gravar(() => desfazerEntrega(n.codigo)); }}>Desfazer</button></>
    : entregando?.codigo === n.codigo ? (
      <form onSubmit={(e) => { e.preventDefault(); void gravar(() => confirmarEntrega(n.codigo, entregando.em, entregando.recebedor)); }}>
        <input type="datetime-local" className="campo" aria-label="Quando foi entregue" required value={entregando.em} onChange={(e) => setEntregando({ ...entregando, em: e.target.value })} />
        <input className="campo" aria-label="Quem recebeu" placeholder="quem recebeu" maxLength={100} value={entregando.recebedor} onChange={(e) => setEntregando({ ...entregando, recebedor: e.target.value })} />
        <button data-grava type="submit" className="btn primario" disabled={gravando}>Confirmar</button>
        <button type="button" className="link-botao" onClick={() => setEntregando(null)}>desistir</button>
      </form>
    ) : <button data-grava type="button" className="link-botao" disabled={gravando} onClick={() => setEntregando({ codigo: n.codigo, em: agora(), recebedor: '' })}>Confirmar Entrega</button>);

  return (
    <div className="erp-elevor">
      <div className="erp-aviso">{AVISO_GRAVA}</div>
      <form className="form ficha-elevor entregas-filtros" onSubmit={(e) => { e.preventDefault(); enviar(); }}>
        <Linha rotulo="Empresa:">
          <select className="campo medio" aria-label="Empresa" value={f.empresa} onChange={(e) => escolher('empresa')(e.target.value)}>
            <option value="" />{empresas.map((x) => <option key={x.codigo} value={x.codigo}>{opcao(x)}</option>)}
          </select>
        </Linha>
        <Linha rotulo="Cliente:"><CampoPessoa valor={f.pessoa} onChange={escolher('pessoa')} pessoas={pessoas} /></Linha>
        <Linha rotulo="Vendedor:">
          <select className="campo medio" aria-label="Vendedor" value={f.vendedor} onChange={(e) => escolher('vendedor')(e.target.value)}>
            <option value="" />{vendedores.map((v) => <option key={v.codigo} value={v.codigo}>{opcao(v, 'nome')}{v.ativo === '1' ? '' : ' (inativo)'}</option>)}
          </select>
        </Linha>
        <Linha rotulo="Número:">
          <input className="campo curto" inputMode="numeric" aria-label="Número" value={digitado} onChange={(e) => setDigitado(e.target.value)} />
          <button type="button" className="btn btn-icone" aria-label="Adicionar Número do Documento" title="Adicionar Número do Documento" onClick={adicionar}><KeyboardDoubleArrowRightIcon /></button>
          <div className="opcoes" role="radiogroup" aria-label="Documento">
            <label className="opcao"><input type="radio" name="documento" checked={f.documento === 'nota'} onChange={() => escolher('documento')('nota')} /> Nota</label>
            <label className="opcao"><input type="radio" name="documento" checked={f.documento === 'pedido'} onChange={() => escolher('documento')('pedido')} /> Pedido</label>
            <label className="opcao" title="A Pré-Venda não foi importada: a Ledur não a usava no Elevor"><input type="radio" name="documento" disabled /> Pré-Venda</label>
          </div>
          {f.numeros.map((n) => (
            <span key={n} className="etiqueta">{n} <button type="button" className="link-botao" aria-label={`Tirar ${n}`} onClick={() => setF((x) => ({ ...x, numeros: x.numeros.filter((y) => y !== n) }))}>×</button></span>
          ))}
        </Linha>
        <Linha rotulo="Transportador:">
          <select className="campo cheio" aria-label="Transportador" value={f.transportador} onChange={(e) => escolher('transportador')(e.target.value)}>
            <option value="" />{transportadores.map((t) => <option key={t.codigo} value={t.codigo}>{t.codigo} - {t.nome}{t.cidade ? ` - ${t.cidade} / ${t.uf}` : ''}</option>)}
          </select>
        </Linha>
        <Linha rotulo="Período:">
          <input type="date" className="campo" aria-label="Período: de" value={f.de} onChange={(e) => escolher('de')(e.target.value)} /> a
          <input type="date" className="campo" aria-label="Período: até" value={f.ate} onChange={(e) => escolher('ate')(e.target.value)} />
        </Linha>
        <Linha rotulo="Tipo:">
          <Opcoes nome="tipo" valor={f.tipo} onChange={escolher('tipo')}
            opcoes={[{ valor: '', rotulo: 'Todas' }, { valor: 'nao_entregues', rotulo: 'Não Entregues' }, { valor: 'entregues', rotulo: 'Entregues' }]} />
        </Linha>
        <div className="botoes">
          <button className="btn primario" type="submit" disabled={carregando}><SearchIcon /> Pesquisar</button>
          <button className="btn" type="button" onClick={() => window.print()}>Imprimir</button>
        </div>
      </form>
      <p className="muted small">O Elevor marcou como entregue quase toda nota de saída, sem a data: a marca não confirma que a entrega foi conferida. Pelo número, o período não conta.</p>

      {problema && <div className="mensagem erro" role="alert">{problema}</div>}
      {(erro || resultado?.aviso) && <div className={`mensagem${erro ? ' erro' : ''}`}>{erro || resultado?.aviso}</div>}
      <div className="pedido-rolagem">
        <table className="grade compacta entregas-elevor">
          <thead>
            <tr>
              <th className="seta" /><th>Número</th><th>Data</th><th className="num">Cod.</th><th>Cliente</th><th>Vendedor</th><th>Pedido</th><th className="num">Valor</th>
              <th className="num">Quantidade</th><th>Expedições</th><th>Transportador</th><th>Saída</th><th>Entrega</th>
            </tr>
          </thead>
          <tbody>
            {!carregando && lista.slice(pagina * porPagina, (pagina + 1) * porPagina).map((n) => {
              const cargas = cargasDaNota(n, cargasPorPedido);
              const aberto = abertos.has(n.codigo);
              return (
                <Fragment key={n.codigo}>
                  <tr>
                    <td className="seta"><button type="button" className="link-botao" aria-expanded={aberto} aria-label="Itens Nota" title="Itens Nota" onClick={() => abrir(n.codigo)}>{aberto ? '▼' : '▶'}</button></td>
                    <td><Link className="linha-link" to={linkDaNota(n.codigo)}>{numeroDaNota(n)}</Link></td>
                    <td>{data(n.emissao)}</td><td className="num">{n.pessoa}</td><td>{nome(n.pessoa)}</td><td>{nomeVendedor.get(n.vendedor ?? '') ?? n.vendedor}</td>
                    <td>{n.pedidos?.length ? n.pedidos.map((p, k) => <Fragment key={p}>{k > 0 && ', '}<Link className="linha-link" to={`/erp/pedidos/${p}`}>{numeroPedido.get(p) || p}</Link></Fragment>)
                      : <span className="muted">sem pedido</span>}</td>
                    <td className="num">{moeda(n.valorTotal ?? 0)}</td><td className="num">{num(quantidadeDaNota(n))}</td>
                    <td title={cargas.length ? 'As cargas dos pedidos da nota' : undefined}>{cargas.map((c, k) => <Fragment key={c.codigo}>{k > 0 && ', '}<Link className="linha-link" to={`/erp/expedicoes/${c.codigo}`}>{c.codigo}</Link></Fragment>)}</td>
                    <td>{transportadoresDaNota(n, cargas).map(nome).join(', ') || n.transporte?.nome}</td><td>{data(n.saida)}</td>
                    <td className="entregas-situacao">{situacao(n)}</td>
                  </tr>
                  {aberto && (
                    <tr className="linha-detalhe">
                      <td />
                      <td colSpan={12}>
                        <div className="secao-titulo">Itens Nota</div>
                        <table className="grade compacta">
                          <thead><tr><th className="num">Item</th><th>Produto</th><th>UN</th><th className="num">Quantidade</th></tr></thead>
                          <tbody>
                            {(n.itens ?? []).map((i, k) => {
                              const p = produtos.get(i.produto ?? '');
                              return <tr key={k}><td className="num">{i.item}</td><td>{i.produto} - {p?.descricao ?? i.descricao}</td><td>{p?.unidade}</td><td className="num">{num(i.quantidade ?? 0)}</td></tr>;
                            })}
                          </tbody>
                        </table>
                      </td>
                    </tr>
                  )}
                </Fragment>
              );
            })}
            {(carregando || !lista.length) && <tr><td colSpan={13} className="vazio">{carregando ? 'Buscando…' : 'Nenhuma nota de saída.'}</td></tr>}
          </tbody>
        </table>
      </div>
      <Paginacao total={lista.length} pagina={pagina} porPagina={porPagina} onPagina={setPagina} onPorPagina={(n) => { setPorPagina(n); setPagina(0); }} />
    </div>
  );
}
