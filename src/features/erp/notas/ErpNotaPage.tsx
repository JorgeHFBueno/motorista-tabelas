import { Fragment, useMemo, useState, type ReactNode } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { useTituloPagina } from '../../../components/cabecalhoPagina';
import '../erpElevor.css';
import { mensagemDoErro, useCatalogos } from '../cadastros/catalogosErp';
import { data, moeda, num } from '../estoques/estoquesExemplo';
import { formatarDoc } from '../financeiro/chequesRegras';
import { AVISO_GRAVA, useDocumentoErp, usePessoasPorCodigo, useProdutosPorCodigo } from '../leituraErp';
import { useAcessoErp } from '../useAcessoErp';
import { TIPOS_ESTOQUE } from '../produtos/produtosRegras';
import { cancelarNota, confirmarEntrega, desfazerEntrega } from './notaGravacao';
import { baixarXml, lerXmlRecebida } from './notaXml';
import { useNota, useTitulosDaNota } from './notasErp';
import {
  cstDoItem, dataHora, ehGerencial, entregueEm, estoquesDoItem, FORMAS_NOTA_ELEVOR, FRETES_NFE, impostosDaNota, impostosDoItem, linkDaNota, notasLigadas, retencoesDaNota,
  rotuloModelo, SITUACOES_NOTA, valoresDoXml, type ItemNota, type LinhaImposto, type NotaErp,
} from './notasRegras';

// /erp/notas/:numero: a nota (CL_NotasDetalhe do Elevor) com dados reais (erp-notas; 2026-12-23). Cancelar desfaz o estoque, os títulos,
// o faturado do pedido e a ligação com a carga (erpNotaCancelar); não há alteração: a nota errada se cancela e se lança de novo. O parâmetro da rota é o código
// da nota (o ID do documento), porque o número se repete entre séries, empresas e fornecedores. As seções sem dado não aparecem; o ▶ do
// item abre os impostos, o custo, a venda futura e os valores do XML do fornecedor. The Manuscript, 01_FIRESTORE/COLECOES/erp-comercial.md.

const CATALOGOS = ['empresas', 'naturezas-operacao', 'vendedores', 'centros-custo', 'subcentros-custo', 'plano-contas', 'contas-bancarias', 'meios-pagamento', 'condicoes-pagamento'];

/** O unitário com 2 casas, ou com até 4 quando ele tem mais. */
const unitario = (v: number) => (Math.abs(v * 100 - Math.round(v * 100)) < 1e-6 ? moeda(v) : num(v));
const linha = (rotulo: string, campo: ReactNode) => (campo === '' || campo === null || campo === undefined || campo === false ? null
  : <div className="form-linha"><div className="form-rotulo">{rotulo}</div><div className="form-controle">{campo}</div></div>);
const Secao = ({ titulo, children }: { titulo: string; children: ReactNode }) => <><div className="secao-titulo">{titulo}</div>{children}</>;

function TabelaImpostos({ linhas }: { linhas: LinhaImposto[] }) {
  return (
    <table className="grade compacta titulos-nota">
      <thead><tr><th>Imposto</th><th className="num">Base</th><th className="num">Alíquota</th><th className="num">Valor</th></tr></thead>
      <tbody>
        {linhas.map((l) => (
          <tr key={l.rotulo}>
            <td>{l.rotulo}</td><td className="num">{l.base ? moeda(l.base) : ''}</td><td className="num">{l.aliquota ? `${num(l.aliquota)}%` : ''}</td><td className="num">{moeda(l.valor)}</td>
          </tr>
        ))}
      </tbody>
    </table>
  );
}

function DetalheItem({ i }: { i: ItemNota }) {
  const impostos = impostosDoItem(i);
  const xml = valoresDoXml(i);
  const linhas = ([
    ['CST / CSOSN', cstDoItem(i)], ['CST IPI', i.cstIpi], ['CST PIS', i.cstPis], ['CST COFINS', i.cstCofins], ['CST CBS/IBS', i.cbsIbs?.cst],
    ['Desconto', i.valorDesconto && moeda(i.valorDesconto)], ['Acréscimo', i.valorAcrescimo && moeda(i.valorAcrescimo)], ['Frete', i.valorFrete && moeda(i.valorFrete)],
    ['Seguro', i.valorSeguro && moeda(i.valorSeguro)], ['Despesas', i.valorDespesas && moeda(i.valorDespesas)],
    ['Custo', i.custo && moeda(i.custo)], ['Custo médio', i.custoMedio && moeda(i.custoMedio)],
    ['Pedido do cliente', [i.pedidoCliente, i.itemPedidoCliente && `item ${i.itemPedidoCliente}`].filter(Boolean).join(', ')], ['Observação', i.observacao],
  ] as Array<[string, string | number | undefined]>).filter(([, v]) => v);
  return (
    <>
      {linhas.length > 0 && <p className="small">{linhas.map(([r, v], k) => <Fragment key={r}>{k > 0 && ' · '}{r}: <b>{v}</b></Fragment>)}</p>}
      {i.origem?.nota && <p className="small">Item da <Link className="linha-link" to={linkDaNota(i.origem.nota)}>nota de origem (código {i.origem.nota})</Link></p>}
      {(i.futura ?? []).map((v, k) => (
        <p key={k} className="small">Entrega futura{v.situacao === 'C' ? ' (cancelada)' : ''}: {num(v.quantidade ?? 0)} · remetida: {num(v.remetida ?? 0)}
          {v.movimentos?.length ? <> · notas: {v.movimentos.map((m, j) => <Fragment key={j}>{j > 0 && ', '}<Link className="linha-link" to={linkDaNota(m.nota)}>{m.nota}</Link> ({data(m.data)}, {num(m.quantidade)})</Fragment>)}</> : null}
        </p>
      ))}
      {impostos.length > 0 && <TabelaImpostos linhas={impostos} />}
      {xml.length > 0 && (
        <details className="small">
          <summary>Valores do XML do fornecedor</summary>
          <p>{xml.map(([r, v], k) => <Fragment key={r}>{k > 0 && ' · '}{r}: <b>{typeof v === 'number' ? num(v) : v}</b></Fragment>)}</p>
        </details>
      )}
      {!linhas.length && !impostos.length && !xml.length && !i.futura?.length && !i.origem?.nota && <span className="muted">Sem outros dados.</span>}
    </>
  );
}

function Nota({ n }: { n: NotaErp }) {
  const navigate = useNavigate();
  const [abertos, setAbertos] = useState<Set<number>>(new Set());
  const cat = useCatalogos(CATALOGOS);
  const { pessoas } = usePessoasPorCodigo();
  const { produtos } = useProdutosPorCodigo();
  const veTitulos = useAcessoErp('/erp/titulos').abre;
  const vePedidos = useAcessoErp('/erp/pedidos').abre;
  const { titulos, erro: erroTitulos } = useTitulosDaNota(veTitulos ? `${n.codigo}` : null, n.situacao);
  const [ocupado, setOcupado] = useState(false);
  const [problema, setProblema] = useState('');
  const [mensagem, setMensagem] = useState('');
  const adm2 = useAcessoErp('/erp/notas/recebidas').abre;
  const fazer = async (acao: () => Promise<string>) => {
    setOcupado(true); setProblema(''); setMensagem('');
    try { setMensagem(await acao()); } catch (e) { setProblema(mensagemDoErro(e)); } finally { setOcupado(false); }
  };
  const cancelar = () => {
    const fiscal = n.emissaoPropria && !ehGerencial(n) ? '\nNa SEFAZ ou na prefeitura, o cancelamento é feito no emissor.' : '';
    const motivo = window.prompt(`Cancelar a nota ${n.numero}? O estoque volta com data de hoje e os títulos dela são cancelados.${fiscal}\n\nMotivo:`)?.trim();
    if (motivo) void fazer(async () => { const r = await cancelarNota(n.codigo, motivo); return `Nota cancelada: ${r.movimentos} movimento(s) de estoque estornado(s) e ${r.titulos} título(s) cancelado(s).`; });
  };
  const entregar = () => {
    const recebedor = window.prompt(`Confirmar agora a entrega da nota ${n.numero}? Quem recebeu (pode ficar vazio):`);
    if (recebedor !== null) void fazer(async () => { await confirmarEntrega(n.codigo, '', recebedor); return 'Entrega confirmada.'; });
  };
  const desfazer = () => { if (window.confirm(`Desfazer a entrega da nota ${n.numero}?`)) void fazer(async () => { await desfazerEntrega(n.codigo); return 'Entrega desfeita.'; }); };
  const { dado: pedidos } = useDocumentoErp<{ itens?: Array<{ codigo: string; numero: string }> }>('erp-indices', n.pedidos?.length && vePedidos ? 'pedidos' : null);
  const numeroPedido = useMemo(() => new Map((pedidos?.itens ?? []).map((p) => [p.codigo, p.numero])), [pedidos]);
  const nome = (catalogo: string, codigo: string | undefined, campo = 'descricao') => (codigo ? cat[catalogo]?.find((i) => i.codigo === codigo)?.[campo] || codigo : '');
  const entrada = n.tipo === 'E';
  const pessoa = pessoas.get(n.pessoa ?? '');
  const linkPessoa = (codigo: string | undefined) => (codigo ? <Link className="linha-link" to={`/erp/pessoas/${codigo}`}>{codigo} - {pessoas.get(codigo)?.nome ?? ''}</Link> : '');
  const linkPedido = (codigo: string) => !vePedidos ? codigo : <Link className="linha-link" to={`/erp/pedidos/${codigo}`}>{numeroPedido.get(codigo) || codigo}</Link>;
  const plano = cat['plano-contas']?.find((p) => p.codigo === n.plano);
  const t = n.transporte ?? {};
  const uf = t.uf && t.uf !== '0' ? t.uf : ''; // o Elevor grava "0" na nota sem transportador
  const volumes = t.volumes ?? {};
  const temTransporte = Boolean((t.modalidade && t.modalidade !== '9') || t.transportador || t.nome || t.placa || t.motorista || t.pesoBruto || t.pesoLiquido || volumes.quantidade);
  const impostos = impostosDaNota(n);
  const retencoes = retencoesDaNota(n);
  const ligadas = notasLigadas(n);
  const total = (rotulo: string, v: number | undefined) => (v ? <span>{rotulo}: <b>{moeda(v)}</b></span> : null);
  const abrir = (k: number) => setAbertos((a) => { const s = new Set(a); if (s.has(k)) s.delete(k); else s.add(k); return s; });

  return (
    <div className="erp-elevor nota-detalhe">
      <div className="erp-aviso">{AVISO_GRAVA}</div>
      <div className="duas-colunas">
        <div>
          {linha('Número / Série:', <span><b>{n.numero}</b>{n.serie && ` / ${n.serie}`} · {rotuloModelo(n.modelo) || 'sem modelo'}{n.modelo === '55' ? ' (modelo 55)' : ''} · {entrada ? 'Entrada' : 'Saída'}
            {n.emissaoPropria ? ' · emissão própria' : ' · emitida pelo fornecedor'}</span>)}
          {linha(entrada ? 'Fornecedor:' : 'Cliente:', n.pessoa && <span>{linkPessoa(n.pessoa)}{pessoa?.documento && ` · ${formatarDoc(pessoa.documento)}`}</span>)}
          {linha('Cidade:', pessoa?.cidade && `${pessoa.cidade}${pessoa.uf ? ` / ${pessoa.uf}` : ''}`)}
          {linha('Empresa:', nome('empresas', n.empresa))}
          {linha('Natureza:', nome('naturezas-operacao', n.natureza))}
          {linha('CFOP:', [n.cfop, n.cfopServico && `serviço ${n.cfopServico}`].filter(Boolean).join(' · '))}
          {linha('Vendedor:', nome('vendedores', n.vendedor, 'nome'))}
          {linha('Pedidos:', n.pedidos?.length ? <span>{n.pedidos.map((p, k) => <Fragment key={p}>{k > 0 && ', '}{linkPedido(p)}</Fragment>)}</span> : '')}
        </div>
        <div>
          {linha('Situação:', <span className={`selo-situacao${n.situacao === 'normal' ? '' : ' cancelado'}`}>{SITUACOES_NOTA[n.situacao]}</span>)}
          {linha('Emissão:', `${data(n.emissao)}${n.horaEmissao ? ` ${n.horaEmissao.slice(0, 5)}` : ''}`)}
          {linha('Entrada:', data(n.entrada))}
          {linha('Saída:', n.saida && `${data(n.saida)}${n.horaSaida ? ` ${n.horaSaida.slice(0, 5)}` : ''}`)}
          {linha('Plano de Contas:', plano ? `${plano.conta} - ${plano.descricao}` : n.plano)}
          {linha('Banco:', nome('contas-bancarias', n.banco))}
          {linha('Código:', <span className="muted">{n.codigo}</span>)}
        </div>
      </div>
      {n.situacao !== 'normal' && n.cancelamento && (
        <Secao titulo="Cancelamento">
          {linha('Data:', data(n.cancelamento.quando))}
          {linha('Motivo:', n.cancelamento.motivo)}
          {linha('Protocolo:', n.cancelamento.protocolo || n.nfse?.protocoloCancelamento)}
        </Secao>
      )}
      <Secao titulo="Documento fiscal">
        {ehGerencial(n) && <p className="muted">Nota gerencial: não existe na SEFAZ.</p>}
        {!ehGerencial(n) && !n.chave && !n.protocolo && !n.nfse && <p className="muted">Sem chave nem protocolo nos dados do Elevor.</p>}
        {linha('Chave:', n.chave && <span className="small">{n.chave}</span>)}
        {linha('Protocolo:', n.protocolo)}
        {linha('Autorizada em:', dataHora(n.autorizadaEm))}
        {linha('NFS-e:', n.nfse?.numero)}
        {linha('Protocolo da NFS-e:', n.nfse?.protocolo)}
        {linha('NFS-e autorizada em:', dataHora(n.nfse?.autorizadaEm))}
        {linha('Código de verificação:', n.nfse?.codigoVerificacao)}
      </Secao>

      <div className="secao-titulo">Itens</div>
      <div className="pedido-rolagem">
        <table className="grade compacta">
          <thead>
            <tr>
              <th className="seta" /><th className="num">Item</th><th>Produto</th><th>CFOP</th><th>UN</th><th className="num">Qtd</th><th className="num">Unitário</th>
              <th className="num">Total</th><th className="num">ICMS</th><th className="num">IPI</th><th>Estoque</th><th>Pedido</th>
            </tr>
          </thead>
          <tbody>
            {(n.itens ?? []).map((i, k) => {
              const p = produtos.get(i.produto ?? '');
              return (
                <Fragment key={k}>
                  <tr>
                    <td className="seta"><button type="button" className="link-botao" aria-expanded={abertos.has(k)} aria-label="Impostos e custo do item" onClick={() => abrir(k)}>{abertos.has(k) ? '▼' : '▶'}</button></td>
                    <td className="num">{i.item}</td>
                    <td>
                      {i.produto && <Link className="linha-link" to={`/erp/produtos/${i.produto}`}>{i.produto} - {p?.descricao || i.descricao}</Link>}
                      {i.servico && <span className="etiqueta servico">Serviço</span>}
                      {i.descricao && p && i.descricao !== p.descricao && <div className="muted small">{i.descricao}</div>}
                    </td>
                    <td>{i.cfop}</td><td>{p?.unidade}</td><td className="num">{num(i.quantidade ?? 0)}</td><td className="num">{unitario(i.valorUnitario ?? 0)}</td>
                    <td className="num">{moeda(i.valorTotal ?? 0)}</td><td className="num">{i.valorIcms ? moeda(i.valorIcms) : ''}</td><td className="num">{i.valorIpi ? moeda(i.valorIpi) : ''}</td>
                    <td>{estoquesDoItem(i).map((e, j) => (
                      <div key={j}>{TIPOS_ESTOQUE[e.tipoEstoque] ?? e.tipoEstoque}{e.terceiro && <span className="muted small" title="Dono do estoque"> · {pessoas.get(e.terceiro)?.nome ?? e.terceiro}</span>}</div>
                    ))}</td>
                    <td>{i.pedido?.codigo && <>{linkPedido(i.pedido.codigo)}{i.pedido.item ? ` (item ${i.pedido.item})` : ''}</>}</td>
                  </tr>
                  {abertos.has(k) && <tr className="linha-detalhe"><td /><td colSpan={11}><DetalheItem i={i} /></td></tr>}
                </Fragment>
              );
            })}
            {!n.itens?.length && <tr><td colSpan={12} className="vazio">A nota não tem itens.</td></tr>}
          </tbody>
        </table>
      </div>
      <div className="totais">
        {total('Produtos', n.valorProdutos)}{total('Serviços', n.valorServicos)}{total('Frete', n.valorFrete)}{total('Seguro', n.valorSeguro)}{total('Despesas', n.valorDespesas)}
        {total('IPI', n.valorIpi)}{total('ST', n.valorIcmsSt)}{total('Acréscimo', n.valorAcrescimo)}{total('Desconto', n.valorDesconto)}
        <span className="total-geral">Total: <b>{moeda(n.valorTotal ?? 0)}</b></span>
      </div>
      {impostos.length > 0 && <Secao titulo="Impostos"><TabelaImpostos linhas={impostos} /></Secao>}
      {retencoes.length > 0 && <Secao titulo="Retenções"><TabelaImpostos linhas={retencoes} /></Secao>}

      {(n.formasPagamento?.length ?? 0) > 0 && (
        <Secao titulo="Formas de pagamento">
          <table className="grade compacta">
            <thead><tr><th>Forma</th><th>Vencimento</th><th className="num">Valor</th><th>Banco</th><th>Meio</th><th>Condição</th><th>Título</th><th>Observação</th></tr></thead>
            <tbody>
              {n.formasPagamento!.map((g, k) => {
                const titulo = g.titulo || (g.creditoTitulo ? String(g.creditoTitulo) : '');
                return (
                  <tr key={k}>
                    <td>{FORMAS_NOTA_ELEVOR[g.forma] ?? g.forma}{g.totalParcelasCartao ? ` (${g.totalParcelasCartao}x)` : ''}</td><td>{data(g.vencimento)}</td><td className="num">{moeda(g.valor ?? 0)}</td>
                    <td>{nome('contas-bancarias', g.banco)}</td><td>{nome('meios-pagamento', g.meio)}</td><td>{nome('condicoes-pagamento', g.condicao)}</td>
                    <td>{titulo && veTitulos && <Link className="linha-link" to={`/erp/titulos/${titulo}`}>{titulo}{g.titulo ? '' : ' (crédito usado)'}</Link>}</td>
                    <td>{[g.cheque?.numero && `cheque ${g.cheque.numero}`, g.cheque?.titular, g.observacao].filter(Boolean).join(' · ')}</td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </Secao>
      )}
      {veTitulos && <div className="secao-titulo">Títulos</div>}
      {!veTitulos ? null : !titulos || !titulos.length ? <p className={erroTitulos ? 'mensagem erro' : 'muted'}>{erroTitulos || (titulos ? 'A nota não gerou títulos.' : 'Carregando…')}</p> : (
        <table className="grade compacta titulos-nota">
          <thead><tr><th>Título</th><th>Vencimento</th><th className="num">Valor</th><th className="num">Saldo</th></tr></thead>
          <tbody>
            {titulos.map((x) => (
              <tr key={x.codigo} className={x.situacaoFinanceira === 'cancelado' ? 'cancelado' : undefined}>
                <td><Link className="linha-link" to={`/erp/titulos/${x.codigo}`}>{x.numero}/{x.sequencia}</Link></td><td>{data(x.vencimento)}</td>
                <td className="num">{moeda(x.valor)}</td><td className="num">{moeda(x.saldo)}</td>
              </tr>
            ))}
          </tbody>
        </table>
      )}
      {(n.rateio?.length ?? 0) > 0 && (
        <Secao titulo="Rateio por centro de custo">
          <table className="grade compacta titulos-nota">
            <thead><tr><th>Centro de Custo</th><th>Subcentro</th><th className="num">Valor</th></tr></thead>
            <tbody>{n.rateio!.map((r, k) => <tr key={k}><td>{nome('centros-custo', r.centro)}</td><td>{nome('subcentros-custo', r.subcentro)}</td><td className="num">{moeda(r.valor)}</td></tr>)}</tbody>
          </table>
        </Secao>
      )}
      {(temTransporte || t.modalidade) && (
        <Secao titulo="Transporte">
          {linha('Frete:', t.modalidade && (FRETES_NFE[t.modalidade] ?? t.modalidade))}
          {temTransporte && <>
            {linha('Transportador:', t.transportador ? linkPessoa(t.transportador) : t.nome)}
            {linha('CPF/CNPJ:', t.documento && formatarDoc(t.documento))}
            {linha('Cidade:', t.cidade)}
            {linha('Placa / UF:', [t.placa, uf].filter(Boolean).join(' / '))}
            {linha('Motorista:', t.motorista)}
            {linha('Volumes:', [volumes.quantidade && num(volumes.quantidade), volumes.especie, volumes.marca, volumes.numeracao && `nº ${volumes.numeracao}`].filter(Boolean).join(' · '))}
            {linha('Peso bruto:', t.pesoBruto && `${num(t.pesoBruto)} kg`)}
            {linha('Peso líquido:', t.pesoLiquido && `${num(t.pesoLiquido)} kg`)}
          </>}
        </Secao>
      )}
      {!entrada && n.entrega?.entregue && (
        <Secao titulo="Entrega"><p>Entregue{entregueEm(n) ? ` em ${dataHora(entregueEm(n))}` : ''}.{!entregueEm(n) && <span className="muted"> O Elevor não guardou a data.</span>}{n.entrega.recebedor && ` Recebido por ${n.entrega.recebedor}.`}</p></Secao>
      )}
      {(n.transferencia?.origem || n.transferencia?.destino) && (
        <Secao titulo="Transferência entre empresas">
          <p>{n.transferencia.origem ? 'Entrada criada pela ' : 'O estoque entrou pela '}<Link className="linha-link" to={linkDaNota((n.transferencia.origem ?? n.transferencia.destino)!)}>nota de código {n.transferencia.origem ?? n.transferencia.destino}</Link>.</p>
        </Secao>
      )}
      {ligadas.length > 0 && (
        <Secao titulo="Notas referenciadas">
          {ligadas.map((l) => <p key={l.nota || l.chave}>{l.rotulo}: {l.nota && <Link className="linha-link" to={linkDaNota(l.nota)}>código {l.nota}</Link>}{l.chave && <span className="small"> {l.chave}</span>}</p>)}
        </Secao>
      )}
      {(n.cartasCorrecao?.length ?? 0) > 0 && (
        <Secao titulo="Cartas de correção">
          {n.cartasCorrecao!.map((c, k) => <p key={k}>{c.sequencia ? `${c.sequencia}. ` : ''}{c.texto} <span className="muted small">{[dataHora(c.registradaEm), c.protocolo && `protocolo ${c.protocolo}`].filter(Boolean).join(' · ')}</span></p>)}
        </Secao>
      )}
      {(n.mensagem || n.mensagemAdicional || n.mensagemIcms) && (
        <Secao titulo="Mensagens">
          {linha('Mensagem:', n.mensagem)}
          {linha('Adicional:', n.mensagemAdicional)}
          {linha('ICMS:', n.mensagemIcms)}
        </Secao>
      )}
      {(n.arquivos?.length ?? 0) > 0 && (
        <Secao titulo="Arquivos">
          {n.arquivos!.map((a, k) => <p key={k}>{a.nome}{a.descricao && ` · ${a.descricao}`}{a.data && <span className="muted small"> {data(a.data)}</span>}</p>)}
          <p className="muted small">Só os nomes vieram: os arquivos não foram importados e ficaram no servidor do Elevor.</p>
        </Secao>
      )}
      {problema && <div className="mensagem erro" role="alert">{problema}</div>}
      {mensagem && <div className="mensagem">{mensagem}</div>}
      <div className="botoes">
        {n.situacao === 'normal' && <button data-grava className="btn" type="button" disabled={ocupado} onClick={cancelar}>{entrada ? 'Cancelar entrada' : 'Cancelar lançamento'}</button>}
        {n.situacao === 'normal' && !entrada && <button data-grava className="btn" type="button" disabled={ocupado} onClick={n.entrega?.entregue ? desfazer : entregar}>{n.entrega?.entregue ? 'Desfazer a entrega' : 'Confirmar Entrega'}</button>}
        {n.emissaoPropria && <button data-grava className="btn" type="button" title="Uma nota nova com os mesmos itens" onClick={() => navigate(`/erp/notas/emissao?copiar=${n.codigo}`)}>Copiar</button>}
        {adm2 && n.chave && !n.emissaoPropria && <button className="btn" type="button" disabled={ocupado} title="O XML do fornecedor; a abertura fica na Auditoria" onClick={() => void fazer(async () => { baixarXml(n.chave!, await lerXmlRecebida(n.chave!)); return 'XML baixado.'; })}>Baixar XML</button>}
        <button className="btn" type="button" onClick={() => navigate('/erp/notas')}>Consulta de Notas</button>
      </div>
    </div>
  );
}

export default function ErpNotaPage() {
  const { numero: codigo } = useParams();
  const navigate = useNavigate();
  const { dado: n, carregando, erro } = useNota(codigo ?? null);
  useTituloPagina(n ? `Nota ${n.numero}` : 'Nota Fiscal');
  // key: trocar de nota recomeça a tela (os itens abertos e os títulos).
  if (n) return <Nota key={n.codigo} n={n} />;
  return (
    <div className="erp-elevor">
      <div className={`mensagem${erro ? ' erro' : ''}`}>{erro || (carregando ? 'Carregando…' : 'Nota não encontrada.')}</div>
      {!carregando && <div className="botoes"><button className="btn" type="button" onClick={() => navigate('/erp/notas')}>Consulta de Notas</button></div>}
    </div>
  );
}
