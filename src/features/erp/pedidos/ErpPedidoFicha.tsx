import { Fragment, useMemo, useState, type ReactNode } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import ChevronRightIcon from '@mui/icons-material/ChevronRight';
import ExpandMoreIcon from '@mui/icons-material/ExpandMore';
import { useTituloPagina } from '../../../components/cabecalhoPagina';
import '../erpElevor.css';
import { mensagemDoErro, useCatalogos } from '../cadastros/catalogosErp';
import { data, moeda, num } from '../estoques/estoquesExemplo';
import { formatarDoc } from '../financeiro/chequesRegras';
import { AVISO_GRAVA, useDocumentoErp, useIndiceErp, usePessoasPorCodigo, useProdutosPorCodigo } from '../leituraErp';
import { dataHora, FORMAS_NOTA_ELEVOR, FRETES_NFE, linkDaNota, numeroDaNota, rotuloModelo, SITUACOES_NOTA } from '../notas/notasRegras';
import type { EntradaProducao } from '../producao/producaoRegras';
import { useAcessoErp } from '../useAcessoErp';
import FormPedido from './FormPedido';
import GerarOps from './GerarOps';
import { cancelarPedido, excluirPedido, mudarStatusPedido, reativarPedido } from './pedidoGravacao';
import {
  levaDoPedido, nomeDaFase, nomeEm, nomesDoCatalogo, partesDoItem, saldoDoItem, STATUS_EXPEDICAO, statusEmOrdem, TIPOS_ENTREGA, totaisDoPedido, type ItemPedidoErp,
  type PagamentoPedidoErp, type PedidoErp,
} from './pedidosErp';
import { useLigadosDoPedido } from './pedidosLeitura';

// /erp/pedidos/:numero: o pedido (CD_Pedidos do Elevor) com dados reais (erp-pedidos; 2026-12-23), na disposição do Novo Pedido:
// cabeçalho em duas colunas, os itens com as fases da obra, a parte de baixo e o que está ligado a ele (OPs, expedições, notas e os títulos
// delas). Alterar status, Alterar, Cancelar, Copiar, Excluir e Gerar OPs gravam pelas Functions.
// O parâmetro da rota é o código do Elevor (o ID do documento). Lê o pedido, as cargas, as notas e os títulos dele, o índice das OPs,
// os de pessoas e produtos (6) e 10 catálogos. The Manuscript, 01_FIRESTORE/COLECOES/erp-comercial.md.

const CATALOGOS = ['empresas', 'vendedores', 'naturezas-operacao', 'status-pedido', 'centros-custo', 'subcentros-custo', 'condicoes-pagamento', 'contas-bancarias',
  'fases-obra', 'status-producao'];
/** O unitário com 2 casas, ou com até 4 quando ele tem mais. */
const unitario = (v: number) => (Math.abs(v * 100 - Math.round(v * 100)) < 1e-6 ? moeda(v) : num(v));

const Linha2 = ({ rotulo, children }: { rotulo: string; children: ReactNode }) => (
  <div className="form-linha"><div className="form-rotulo">{rotulo}</div><div className="form-controle">{children}</div></div>
);
const Lido = ({ rotulo, valor, classe }: { rotulo: string; valor: string; classe: string }) => <input className={`campo ${classe}`} aria-label={rotulo} value={valor} readOnly />;

/** O que a forma de pagamento tem além do valor: o cheque, a parcela do cartão e a observação. */
const detalheDoPagamento = (g: PagamentoPedidoErp) => [
  g.cheque && ['Cheque', g.cheque.numero, g.cheque.banco, g.cheque.titular].filter(Boolean).join(' '),
  g.totalParcelasCartao ? `Parcela ${g.parcelaCartao ?? 1}/${g.totalParcelasCartao}` : '', g.observacao,
].filter(Boolean).join(' · ');

function Ficha({ p, mensagem, setMensagem, aoAlterar }: { p: PedidoErp; mensagem: string; setMensagem: (t: string) => void; aoAlterar: () => void }) {
  const navigate = useNavigate();
  useTituloPagina(`Pedido ${p.numero || p.codigo}`);
  const [gerando, setGerando] = useState(false);
  const [novoStatus, setNovoStatus] = useState('');
  const [problema, setProblema] = useState('');
  const [ocupado, setOcupado] = useState(false);
  const fazer = async (acao: () => Promise<string>) => {
    setProblema(''); setMensagem(''); setOcupado(true);
    try { setMensagem(await acao()); } catch (e) { setProblema(mensagemDoErro(e)); } finally { setOcupado(false); }
  };
  const [fasesAbertas, setFasesAbertas] = useState<Set<number>>(new Set());
  const [aberta, setAberta] = useState({ mais: false, pagamento: true, frete: true, arquivos: false, interacoes: false });
  const { pessoas } = usePessoasPorCodigo();
  const { produtos } = useProdutosPorCodigo();
  const ops = useIndiceErp<EntradaProducao>('producoes');
  const veNotas = useAcessoErp('/erp/notas').abre;
  const veTitulos = useAcessoErp('/erp/titulos').abre;
  const lancaOp = useAcessoErp('/erp/producoes').grava;
  const { ligados, carregando, erro } = useLigadosDoPedido(p.codigo, veNotas, veTitulos);
  const cat = useCatalogos(CATALOGOS);
  const nomes = useMemo(() => Object.fromEntries(CATALOGOS.map((c) => [c, nomesDoCatalogo(cat[c])])), [cat]);
  const nome = (catalogo: string, codigo: string | undefined) => nomeEm(nomes[catalogo], codigo);
  const doPedido = useMemo(() => ops.itens.filter((o) => o.pedidos.includes(p.codigo)), [ops.itens, p.codigo]);

  const compra = p.tipo === 'C';
  const quem = compra ? 'Fornecedor' : 'Cliente';
  const pessoa = pessoas.get(p.cliente ?? '');
  const transportador = pessoas.get(p.transportador ?? '');
  const cancelado = p.situacao === 'cancelado';
  const itens = p.itens ?? [];
  const cargas = ligados?.cargas ?? [];
  const t = totaisDoPedido(p);
  const descricao = (codigo: string) => produtos.get(codigo)?.descricao ?? '';
  const alternar = (k: number) => setFasesAbertas((a) => { const c = new Set(a); if (c.has(k)) c.delete(k); else c.add(k); return c; });
  const secao = (k: keyof typeof aberta, rotulo: string) => (
    <button type="button" className="link-botao pb-secao" aria-expanded={aberta[k]} onClick={() => setAberta((x) => ({ ...x, [k]: !x[k] }))}>{rotulo} {aberta[k] ? '⌃' : '▾'}</button>
  );
  const mudarStatus = () => {
    const texto = window.prompt(`Passar para ${nome('status-pedido', novoStatus)}. Observação (opcional):`, '');
    if (texto === null) return;
    void fazer(async () => { await mudarStatusPedido(p.codigo, novoStatus, texto); setNovoStatus(''); return `Status: ${nome('status-pedido', novoStatus)}.`; });
  };
  const cancelar = () => {
    const motivo = window.prompt(`Motivo do cancelamento do pedido ${p.numero || p.codigo}:`);
    if (motivo?.trim()) void fazer(async () => { await cancelarPedido(p.codigo, motivo); return 'Pedido cancelado.'; });
  };
  const reativar = () => { if (window.confirm(`Reativar o pedido ${p.numero || p.codigo}?`)) void fazer(async () => { await reativarPedido(p.codigo); return 'Pedido reativado.'; }); };
  const excluir = () => {
    if (window.confirm(`Excluir o pedido ${p.numero || p.codigo}? Isso não pode ser desfeito.`)) void fazer(async () => { await excluirPedido(p.codigo); navigate('/erp/pedidos'); return ''; });
  };
  const espera = carregando ? 'Carregando…' : erro;

  const detalheDoItem = (i: ItemPedidoErp) => (
    <>
      {i.fases?.length ? (
        <table className="grade compacta fases">
          <thead><tr><th>Fase</th><th className="num">Quantidade</th><th className="num" title="Pelas cargas finalizadas: o Elevor não guardou o entregue da fase">Entregue</th><th className="num">Falta</th></tr></thead>
          <tbody>
            {partesDoItem(p.codigo, i, cargas).map((x, k) => (
              <tr key={k}>
                <td>{nomeDaFase(x.fase, nomes['fases-obra'])}</td><td className="num">{num(x.quantidade)}</td>
                <td className="num">{ligados ? num(x.entregue) : '…'}</td><td className="num">{ligados ? num(x.falta) : '…'}</td>
              </tr>
            ))}
          </tbody>
        </table>
      ) : <p className="muted">Sem divisão por fase da obra.</p>}
      {i.componentes?.length ? <p className="small">Componentes: {i.componentes.map((c) => `${c.produto} - ${descricao(c.produto)} (${num(c.quantidade)})`).join('; ')}</p> : null}
      {i.observacao && <p className="small">Observação: {i.observacao}</p>}
    </>
  );

  return (
    <div className="erp-elevor">
      <div className="erp-aviso">{AVISO_GRAVA}</div>
      {cancelado && <div className="mensagem erro">Pedido cancelado{p.motivoCancelamento ? `: ${p.motivoCancelamento}` : ''}.</div>}
      <div className="duas-colunas ficha-pedido">
        <div className="form rotulos-normais">
          <Linha2 rotulo="Empresa:"><Lido rotulo="Empresa" classe="medio" valor={nome('empresas', p.empresa)} /></Linha2>
          <Linha2 rotulo="Número:">
            <Lido rotulo="Número" classe="pedido-numero" valor={p.numero || p.codigo} />
            <span className="rotulo-inline">Código:</span><Lido rotulo="Código" classe="curto" valor={p.codigo} />
            {p.numeroOrigem && <><span className="rotulo-inline">Número Origem:</span><Lido rotulo="Número Origem" classe="curto" valor={p.numeroOrigem} /></>}
          </Linha2>
          <Linha2 rotulo="Data:"><Lido rotulo="Data" classe="curto" valor={data(p.data)} /></Linha2>
          <Linha2 rotulo={`${quem}:`}>
            <span className="pedido-cliente">
              <Lido rotulo={`Código do ${quem.toLowerCase()}`} classe="pedido-cliente-cod" valor={p.cliente ?? ''} />
              <Lido rotulo={quem} classe="cheio" valor={pessoa ? `${pessoa.nome}${pessoa.fantasia && pessoa.fantasia !== pessoa.nome ? ` (${pessoa.fantasia})` : ''}` : ''} />
              {p.cliente && <Link className="linha-link" to={`/erp/pessoas/${p.cliente}`}>Abrir</Link>}
            </span>
          </Linha2>
          {pessoa && (
            <Linha2 rotulo="CNPJ/CPF · Cidade:">
              <Lido rotulo="CNPJ/CPF e Cidade" classe="cheio" valor={[formatarDoc(pessoa.documento), pessoa.cidade && `${pessoa.cidade} - ${pessoa.uf}`].filter(Boolean).join(' · ')} />
            </Linha2>
          )}
          {p.consumidorFinal && <Linha2 rotulo="Consumidor Final:"><Lido rotulo="Consumidor Final" classe="cheio" valor={p.consumidorFinal} /></Linha2>}
          <Linha2 rotulo="Natureza de Operação:"><Lido rotulo="Natureza de Operação" classe="pedido-natureza" valor={nome('naturezas-operacao', p.natureza)} /></Linha2>
          <Linha2 rotulo="Vendedor:"><Lido rotulo="Vendedor" classe="medio" valor={nome('vendedores', p.vendedor)} /></Linha2>
        </div>
        <div className="form rotulos-normais">
          <Linha2 rotulo="Tipo:"><Lido rotulo="Tipo" classe="curto destaque" valor={compra ? 'Compra' : 'Venda'} /></Linha2>
          <Linha2 rotulo="Status:">
            {cancelado ? <Lido rotulo="Status" classe="destaque status-grande" valor={nome('status-pedido', p.status)} /> : (
              <select className="campo destaque status-grande" aria-label="Status" value={novoStatus || p.status} disabled={ocupado} onChange={(e) => setNovoStatus(e.target.value === p.status ? '' : e.target.value)}>
                {!nomes['status-pedido'].has(p.status) && <option value={p.status}>{p.status}</option>}
                {statusEmOrdem(cat['status-pedido'] ?? []).map((s) => <option key={s.codigo} value={s.codigo}>{s.descricao}</option>)}
              </select>
            )}
            {novoStatus && <button data-grava className="btn primario" type="button" disabled={ocupado} onClick={mudarStatus}>Alterar status</button>}
          </Linha2>
          <Linha2 rotulo="Data Entrega Global:"><Lido rotulo="Data Entrega Global" classe="curto" valor={data(p.dataEntrega)} /></Linha2>
          <Linha2 rotulo="Centro de Custo:"><Lido rotulo="Centro de Custo" classe="pedido-centro" valor={nome('centros-custo', p.centro)} /></Linha2>
          {p.subcentro && <Linha2 rotulo="Obra (subcentro):"><Lido rotulo="Obra (subcentro)" classe="pedido-centro" valor={nome('subcentros-custo', p.subcentro)} /></Linha2>}
        </div>
      </div>

      <div className="secao-titulo">Produtos</div>
      <div className="pedido-rolagem">
        <table className="grade compacta itens-pedido">
          <thead>
            <tr>
              <th /><th className="num">Item</th><th className="num">Código</th><th>Descrição</th><th className="num">Quantidade</th><th className="num">Entregue</th>
              <th className="num" title="A soma das notas não canceladas do item">Faturado</th><th className="num" title="O que falta entregar">Saldo</th><th>UN</th>
              <th className="num">Valor Uni.</th><th className="num">Desc.</th><th className="num">Total</th><th>Entrega</th>
            </tr>
          </thead>
          <tbody>
            {itens.map((i, k) => {
              const temDetalhe = Boolean(i.fases?.length || i.componentes?.length || i.observacao);
              return (
                <Fragment key={k}>
                  <tr>
                    <td>
                      {temDetalhe && (
                        <button type="button" className="btn-arvore" title="Fases da obra" aria-label="Fases da obra" aria-expanded={fasesAbertas.has(k)} onClick={() => alternar(k)}>
                          {fasesAbertas.has(k) ? <ExpandMoreIcon /> : <ChevronRightIcon />}
                        </button>
                      )}
                      {i.fases?.length ? <span className="muted small">{i.fases.length} fase{i.fases.length > 1 ? 's' : ''}</span> : null}
                    </td>
                    <td className="num">{i.item}</td>
                    <td className="num">{i.produto}</td>
                    <td><Link className="linha-link" to={`/erp/produtos/${i.produto}`}>{i.descricaoProdutos || descricao(i.produto) || i.produto}</Link></td>
                    <td className="num">{num(i.quantidade)}</td>
                    <td className="num">{num(i.entregue ?? 0)}</td>
                    <td className="num">{num(i.faturado ?? 0)}</td>
                    <td className="num">{num(saldoDoItem(i))}</td>
                    <td>{produtos.get(i.produto)?.unidade ?? ''}</td>
                    <td className="num">{unitario(i.valorUnitario)}</td>
                    <td className="num">{moeda(i.desconto ?? 0)}</td>
                    <td className="num">{moeda(i.valorTotal)}</td>
                    <td>{data(i.dataEntrega)}</td>
                  </tr>
                  {fasesAbertas.has(k) && <tr className="linha-detalhe"><td /><td colSpan={12}>{detalheDoItem(i)}</td></tr>}
                </Fragment>
              );
            })}
            {!itens.length && <tr><td colSpan={13} className="vazio">Pedido sem itens.</td></tr>}
          </tbody>
        </table>
      </div>

      <div className="pedido-baixo">
        <div className="pb-linha pb-dupla">
          <span className="pb-rotulo">Desconto ($):</span><Lido rotulo="Desconto ($)" classe="pb-valor num" valor={moeda(t.desconto)} />
          <span className="pb-rotulo">Desconto (%):</span>
          <Lido rotulo="Desconto (%)" classe="pb-valor num" valor={t.produtos && t.desconto ? num(Math.round((t.desconto / t.produtos) * 10000) / 100) : ''} />
        </div>
        <div className="pb-linha pb-dupla">
          <span className="pb-rotulo">Acréscimo:</span><Lido rotulo="Acréscimo" classe="pb-valor num" valor={moeda(t.acrescimo)} />
          <span className="pb-rotulo">Valor Frete:</span><Lido rotulo="Valor Frete" classe="pb-valor num" valor={moeda(t.frete)} />
          <span className="pb-total" title={`Valor Produtos: ${moeda(t.produtos)}`}>Valor Total: <b className="valor-grande">{moeda(t.total)}</b></span>
        </div>
        <div className="pb-linha pb-area">
          <span className="pb-rotulo">Observações:</span><textarea className="campo pb-obs" rows={4} aria-label="Observações" value={p.observacoes ?? ''} readOnly />
        </div>
        <div className="pb-linha pb-area">
          <span className="pb-rotulo">Observações Adicionais:</span>
          <textarea className="campo pb-obs" rows={4} aria-label="Observações Adicionais" value={p.observacoesAdicionais ?? ''} readOnly />
        </div>

        {p.descontoPontualidade ? (
          <>
            {secao('mais', 'Mais Opções')}
            {aberta.mais && (
              <div className="pb-linha pb-dupla">
                <span className="pb-rotulo">Desconto Pontualidade($):</span><Lido rotulo="Desconto Pontualidade($)" classe="pb-valor num" valor={moeda(p.descontoPontualidade)} />
              </div>
            )}
          </>
        ) : null}

        {secao('pagamento', 'Forma de Pagamento')}
        {aberta.pagamento && (
          <div className="pb-pagamento">
            {p.forma && <div className="pb-linha"><span className="pb-rotulo">Forma:</span><Lido rotulo="Forma" classe="pb-forma" valor={FORMAS_NOTA_ELEVOR[p.forma] ?? p.forma} /></div>}
            {p.condicao && <div className="pb-linha"><span className="pb-rotulo">Condição:</span><Lido rotulo="Condição" classe="pb-banco" valor={nome('condicoes-pagamento', p.condicao)} /></div>}
            {p.banco && <div className="pb-linha"><span className="pb-rotulo">Banco:</span><Lido rotulo="Banco" classe="pb-banco" valor={nome('contas-bancarias', p.banco)} /></div>}
            {p.pagamentos?.length ? (
              <table className="grade compacta pb-pags">
                <thead><tr><th>Forma</th><th>Vencimento</th><th>Banco</th><th>Condição</th><th>Detalhe</th><th className="num">Valor</th></tr></thead>
                <tbody>
                  {p.pagamentos.map((g, k) => (
                    <tr key={k}>
                      <td>{FORMAS_NOTA_ELEVOR[g.forma] ?? g.forma}</td><td>{data(g.vencimento)}</td><td>{nome('contas-bancarias', g.banco)}</td>
                      <td>{nome('condicoes-pagamento', g.condicao)}</td>
                      <td>{detalheDoPagamento(g)}{g.titulo && veTitulos && <> <Link className="linha-link" to={`/erp/titulos/${g.titulo}`}>Título</Link></>}</td>
                      <td className="num">{moeda(g.valor)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            ) : !p.forma && !p.condicao && <p className="muted small">Pedido sem forma de pagamento.</p>}
          </div>
        )}

        {secao('frete', 'Dados do Frete e Transportador')}
        {aberta.frete && (
          <div className="pb-frete">
            <div className="pb-linha pb-dupla">
              <span className="pb-rotulo">Tipo da Entrega:</span>
              <Lido rotulo="Tipo da Entrega" classe="pb-transportador" valor={TIPOS_ENTREGA[p.tipoEntrega ?? '0'] ?? p.tipoEntrega ?? ''} />
            </div>
            <div className="pb-linha pb-dupla">
              <span className="pb-rotulo">Transportador:</span>
              <Lido rotulo="Transportador" classe="pb-transportador" valor={p.transportador ? `${p.transportador} - ${transportador?.nome ?? ''}` : ''} />
              <span className="pb-rotulo">Frete por Conta:</span>
              <Lido rotulo="Frete por Conta" classe="pb-frete-conta" valor={FRETES_NFE[p.modalidadeFrete ?? ''] ?? p.modalidadeFrete ?? ''} />
            </div>
            <div className="pb-linha pb-dupla">
              <span className="pb-rotulo">Placa:</span><Lido rotulo="Placa" classe="pb-curto" valor={[p.placa, p.ufPlaca].filter(Boolean).join(' - ')} />
              <span className="pb-rotulo">Data Saída:</span><Lido rotulo="Data Saída" classe="pb-curto" valor={[data(p.dataSaida), p.horaSaida].filter(Boolean).join(' ')} />
            </div>
            {(p.volumesQuantidade || p.volumesEspecie || p.volumesNumeracao || p.sequenciaEntrega) && (
              <div className="pb-linha pb-dupla">
                <span className="pb-rotulo">Volumes:</span>
                <Lido rotulo="Volumes" classe="pb-transportador" valor={[p.volumesQuantidade && num(p.volumesQuantidade), p.volumesEspecie, p.volumesNumeracao].filter(Boolean).join(' · ')} />
                <span className="pb-rotulo">Sequencia Entrega:</span><Lido rotulo="Sequencia Entrega" classe="pb-mini num" valor={String(p.sequenciaEntrega ?? '')} />
              </div>
            )}
          </div>
        )}

        {secao('arquivos', `Arquivos (${p.arquivos?.length ?? 0})`)}
        {aberta.arquivos && (
          <div className="pb-arquivos">
            {(p.arquivos ?? []).map((a, k) => <div key={k}>{a.descricao || a.nome}{a.descricao && a.nome ? <span className="muted small"> {a.nome}</span> : null}</div>)}
            <p className="muted small">{p.arquivos?.length ? 'Só os nomes: os arquivos ficaram no servidor do Elevor.' : 'Pedido sem arquivos.'}</p>
          </div>
        )}
      </div>

      {problema && <div className="mensagem erro">{problema}</div>}
      {mensagem && <div className="mensagem">{mensagem}</div>}
      {/* Botões na ordem do Elevor. */}
      <div className="botoes nao-imprimir pedido-botoes">
        {!cancelado && <button data-grava className="btn primario" type="button" disabled={ocupado} onClick={aoAlterar}>Alterar</button>}
        <button data-grava className="btn" type="button" onClick={() => navigate('/erp/pedidos/novo')}>Novo</button>
        {!p.importadoEm && <button data-grava className="btn" type="button" disabled={ocupado} onClick={excluir}>Excluir</button>}
        {cancelado ? <button data-grava className="btn" type="button" disabled={ocupado} onClick={reativar}>Reativar</button>
          : <button data-grava className="btn" type="button" disabled={ocupado} title="Cancelar o pedido (pede o motivo)" onClick={cancelar}>Cancelar</button>}
        <button data-grava className="btn" type="button" title="Um pedido novo com o mesmo cabeçalho, itens e fases" onClick={() => navigate('/erp/pedidos/novo', { state: { copia: p.codigo } })}>Copiar</button>
        <button className="btn" type="button" onClick={() => navigate('/erp/pedidos')}>Consultar</button>
        <button className="btn" type="button" onClick={() => window.print()} title="Imprimir o pedido">Imprimir ▾</button>
        {!cancelado && !compra && lancaOp && <button className="btn" type="button" disabled={ocupado || gerando || ops.carregando} onClick={() => setGerando(true)}>Gerar OPs</button>}
        {!cancelado && !compra && <button data-grava className="btn" type="button" title="Uma nota com o que falta faturar" onClick={() => navigate(`/erp/notas/emissao?pedido=${p.codigo}`)}>Emitir nota</button>}
      </div>
      {gerando && <GerarOps pedido={p} ops={doPedido.filter((o) => o.situacao !== 'cancelada').map((o) => o.codigo)} descricao={descricao} aoFechar={() => setGerando(false)}
        aoGerar={(m) => { setGerando(false); setProblema(''); setMensagem(m); }} />}
      {ligados?.aviso && <div className="mensagem">{ligados.aviso}</div>}

      <div className="secao-titulo">Ordens de produção</div>
      {!doPedido.length ? <p className="muted">{ops.erro || (ops.carregando ? 'Carregando…' : 'Nenhuma OP ligada a este pedido.')}</p> : (
        <table className="grade compacta">
          <thead><tr><th className="num">Número</th><th>Abertura</th><th>Fechamento</th><th>Produto</th><th className="num">Quantidade</th><th>Status</th></tr></thead>
          <tbody>
            {doPedido.map((o) => (
              <tr key={o.codigo}>
                <td className="num"><Link className="linha-link" to={`/erp/producoes/${o.codigo}`}>{o.codigo}</Link></td>
                <td>{data(o.abertura)}</td><td>{data(o.fechamento)}</td><td>{descricao(o.produto) || o.produto}</td><td className="num">{num(o.quantidade)}</td>
                <td>{o.situacao === 'cancelada' ? <span className="etiqueta cancelada">cancelada</span> : nome('status-producao', o.status)}</td>
              </tr>
            ))}
          </tbody>
        </table>
      )}

      <div className="secao-titulo">Expedições</div>
      {!cargas.length ? <p className="muted">{espera || 'Nenhuma expedição deste pedido.'}</p> : (
        <table className="grade compacta">
          <thead><tr><th className="num">Número</th><th>Data</th><th>Status</th><th>Transportador</th><th>Placa</th><th className="num">Itens</th><th className="num">Quantidade</th></tr></thead>
          <tbody>
            {cargas.map((x) => {
              const leva = levaDoPedido(x, p.codigo);
              return (
                <tr key={x.codigo}>
                  <td className="num"><Link className="linha-link" to={`/erp/expedicoes/${x.codigo}`}>{x.codigo}</Link></td>
                  <td>{data(x.data)}</td><td>{STATUS_EXPEDICAO[x.status]}</td><td>{pessoas.get(x.transportador ?? '')?.nome ?? x.transportador ?? ''}</td><td>{x.placa ?? ''}</td>
                  <td className="num">{leva.itens}</td><td className="num">{num(leva.quantidade)}</td>
                </tr>
              );
            })}
          </tbody>
        </table>
      )}

      {veNotas && <>
      <div className="secao-titulo">Notas</div>
      {!ligados?.notas.length ? <p className="muted">{espera || 'Nenhuma nota com itens deste pedido.'}</p> : (
        <table className="grade compacta">
          <thead><tr><th className="num">Número</th><th>Modelo</th><th>Emissão</th><th>Situação</th><th className="num" title="O valor da nota inteira">Valor</th></tr></thead>
          <tbody>
            {ligados.notas.map((n) => (
              <tr key={n.codigo}>
                <td className="num"><Link className="linha-link" to={linkDaNota(n.codigo)}>{numeroDaNota(n)}</Link></td>
                <td>{rotuloModelo(n.modelo)}</td><td>{data(n.emissao)}</td>
                <td>{n.situacao === 'normal' ? SITUACOES_NOTA.normal : <span className="etiqueta cancelada">{SITUACOES_NOTA[n.situacao]}</span>}</td>
                <td className="num">{moeda(n.valorTotal ?? 0)}</td>
              </tr>
            ))}
          </tbody>
        </table>
      )}
      </>}

      {veTitulos && <>
      <div className="secao-titulo">Financeiro do pedido</div>
      {!ligados?.titulos.length ? <p className="muted">{espera || 'Nenhum título das notas deste pedido.'}</p> : (
        <table className="grade compacta">
          <thead><tr><th>Título</th><th>Emissão</th><th>Vencimento</th><th>Situação</th><th className="num">Valor</th><th className="num">Saldo</th></tr></thead>
          <tbody>
            {ligados.titulos.map((x) => (
              <tr key={x.codigo}>
                <td><Link className="linha-link" to={`/erp/titulos/${x.codigo}`}>{x.numero}/{x.sequencia}</Link></td>
                <td>{data(x.emissao)}</td><td>{data(x.vencimento)}</td><td>{x.situacaoFinanceira}</td><td className="num">{moeda(x.valor)}</td><td className="num">{moeda(x.saldo)}</td>
              </tr>
            ))}
          </tbody>
        </table>
      )}
      </>}
      <p className="muted small">Os títulos são os das notas do pedido; o Elevor não liga nenhum título direto ao pedido.</p>

      {p.interacoes?.length ? (
        <>
          {secao('interacoes', `Interações (${p.interacoes.length})`)}
          {aberta.interacoes && (
            <table className="grade compacta">
              <thead><tr><th>Quando</th><th title="Nos que vieram do Elevor, o código do usuário de lá">Usuário</th><th>Status</th><th>Texto</th></tr></thead>
              <tbody>
                {[...p.interacoes].reverse().map((x, k) => (
                  <tr key={k}><td>{dataHora(x.quando)}</td><td>{x.nomeAutor ?? x.usuarioElevor}</td><td>{nome('status-pedido', x.status)}</td><td>{x.texto}</td></tr>
                ))}
              </tbody>
            </table>
          )}
        </>
      ) : null}
    </div>
  );
}

export default function ErpPedidoFicha({ codigo }: { codigo: string }) {
  const navigate = useNavigate();
  const { dado, carregando, erro } = useDocumentoErp<PedidoErp>('erp-pedidos', codigo);
  const [editando, setEditando] = useState(false);
  const [mensagem, setMensagem] = useState('');
  if (dado && editando) return <FormPedido pedido={dado} aoGravar={() => { setEditando(false); setMensagem('Pedido gravado.'); }} aoCancelar={() => setEditando(false)} />;
  if (dado) return <Ficha p={dado} mensagem={mensagem} setMensagem={setMensagem} aoAlterar={() => { setMensagem(''); setEditando(true); }} />;
  return (
    <div className="erp-elevor">
      <div className={`mensagem${erro ? ' erro' : ''}`}>{erro || (carregando ? 'Carregando…' : 'Pedido não encontrado.')}</div>
      {!carregando && <div className="botoes"><button className="btn" type="button" onClick={() => navigate('/erp/pedidos')}>Consultar</button></div>}
    </div>
  );
}
