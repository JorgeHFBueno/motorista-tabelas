import { useMemo, useState, type ReactNode } from 'react';
import { Link, useLocation, useNavigate, useParams } from 'react-router-dom';
import AssignmentOutlinedIcon from '@mui/icons-material/AssignmentOutlined';
import DeleteOutlineIcon from '@mui/icons-material/DeleteOutline';
import { useTituloPagina } from '../../../components/cabecalhoPagina';
import '../erpElevor.css';
import { data, EMPRESAS, hoje, moeda, num, precoNaTabela, produtoExemplo, PRODUTOS_EXEMPLO, saldoEm, TABELAS_PRECO } from '../estoques/estoquesExemplo';
import { CONTAS_BANCARIAS_EXEMPLO } from '../financeiro/contasBancariasExemplo';
import { AVISO_FORMULARIO } from '../leituraErp';
import { CLIENTES_PEDIDO, MODALIDADES_FRETE, TRANSPORTADORES, VENDEDORES } from '../pedidos/pedidosExemplo';
import { PESSOAS_EXEMPLO, UFS } from '../pessoas/pessoasExemplo';
import { NATUREZAS } from './notasExemplo';
import {
  CAB_NOTA, calcularNota, conferirNota, FORMAS_NOTA, formasPermitidas, itensDoPedido, notaSaida, PLANOS_NOTA, PRESENCA, proximoNumeroNota,
  serieDa, valoresNatureza, vencimentoDaForma, type FormNota, type ItemNotaForm, type NotaSaida, type PagNotaForm,
} from './notasSaidaExemplo';

// /erp/notas/emissao (e /erp/notas/emissao/:numero, a nota gravada): Emissão de Nota Fiscal (CD_Notas do Elevor), como a do ERP do Samuel
// (web/src/erp/fiscal/EmissaoNota.tsx): abas Nota, Produtos, Outros, Transportador, Forma Pagamento e Arquivos, com Gravar, Novo e Consultar
// embaixo. Os impostos saem do cálculo do ERP (natureza, produto, UF do cliente e da empresa, calcularNota); Gravar confere como o ERP
// (conferirNota) e só avisa. O ERP só lança e grava a nota: a transmissão à SEFAZ fica com o emissor de notas.
// The Manuscript, 03_APLICACAO_WEB/01_ROTAS_E_NAVEGACAO.md#erp.

const ABAS: Array<[string, string]> = [['nota', 'Nota'], ['produtos', 'Produtos'], ['outros', 'Outros'], ['transportador', 'Transportador'], ['pagamento', 'Forma Pagamento'], ['arquivos', '☁ Arquivos']];
const TIPOS_ESTOQUE: Array<[string, string]> = [['1', 'Próprio'], ['2', 'Fábrica'], ['3', 'Retirado']];
const n0 = (s: string) => { if (!s.trim()) return 0; const v = Number(s.trim().replace(/\.(?=\d{3}(\D|$))/g, '').replace(',', '.')); return Number.isFinite(v) ? v : 0; };
const r2 = (v: number) => Math.round((v + Number.EPSILON) * 100) / 100;
const campo2 = (v: number) => (v ? r2(v).toLocaleString('pt-BR', { minimumFractionDigits: 2, maximumFractionDigits: 2, useGrouping: false }) : '');
const campoPct = (v: number) => r2(v).toLocaleString('pt-BR', { minimumFractionDigits: 2, maximumFractionDigits: 4, useGrouping: false });
const NOVO = { produto: '', quantidade: '', tabela: String(TABELAS_PRECO[0].codigo), valorUnitario: '0', desconto: '', pct: '', tipoEstoque: '1' };

function Emissao({ salva }: { salva: NotaSaida | null }) {
  const navigate = useNavigate();
  useTituloPagina('Emissão de Nota Fiscal');
  const [aba, setAba] = useState('nota');
  const [f, setF] = useState<FormNota>(() => (salva ? structuredClone({ cab: salva.cab, itens: salva.itens, pags: salva.pags }) : { cab: CAB_NOTA(hoje()), itens: [], pags: [] }));
  const [novo, setNovo] = useState(NOVO);
  const [maisOpcoes, setMaisOpcoes] = useState(true);
  const [pagNovo, setPagNovo] = useState({ forma: 'boleto', banco: '', valor: '' });
  const [pedidoNum, setPedidoNum] = useState('');
  const [verPedido, setVerPedido] = useState(false);
  const [erro, setErro] = useState('');
  const [aviso, setAviso] = useState('');
  const c = f.cab;
  const set = (k: string) => (e: { target: { value: string } }) => setF((x) => ({ ...x, cab: { ...x.cab, [k]: e.target.value } }));
  const pôr = (ajuste: Record<string, string>) => setF((x) => ({ ...x, cab: { ...x.cab, ...ajuste } }));
  const calc = useMemo(() => (f.itens.length && c.cliente && c.natureza ? calcularNota(f) : null), [f, c.cliente, c.natureza]);
  const calculo = typeof calc === 'string' ? null : calc;
  const serie = serieDa(c);
  const numero = salva ? salva.numero : proximoNumeroNota(c.empresa, serie);
  const cliente = PESSOAS_EXEMPLO.find((p) => String(p.codigo) === c.cliente);
  const totalProdutos = f.itens.reduce((s, i) => s + r2(n0(i.quantidade) * n0(i.valorUnitario)), 0);
  const totalNota = calculo?.totais.total ?? 0;
  const somaPags = r2(f.pags.reduce((s, p) => s + n0(p.valor), 0));
  const restante = r2(totalNota - somaPags);
  const permitidas = formasPermitidas(c.natureza);
  const movimenta = valoresNatureza(c.natureza).Próprio === 'Diminui' ? -1 : valoresNatureza(c.natureza).Próprio === 'Soma' ? 1 : 0;

  const escolherCliente = (codigo: string) => {
    const p = PESSOAS_EXEMPLO.find((x) => String(x.codigo) === codigo);
    if (codigo && !p) { setErro(`Cliente de código ${codigo} não encontrado.`); pôr({ cliente: '' }); return; }
    setErro('');
    // como o ERP: o vendedor do cadastro do cliente quando a nota ainda não tem
    pôr({ cliente: codigo, vendedor: c.vendedor || p?.vendedor || '' });
  };
  const escolherNatureza = (codigo: string) => {
    const v = valoresNatureza(codigo);
    pôr({ natureza: codigo, serie: v.Série || c.serie, especie: v.Espécie || c.especie, presenca: (v['Indicador Presença'] ?? '').slice(0, 1) || c.presenca,
      plano: v['Plano de Contas'] || c.plano, observacao: c.observacao || v['Mensagem Nota Fiscal'] || '' });
  };
  const escolherProduto = (codigo: string, tabela = novo.tabela) => {
    const p = produtoExemplo(Number(codigo));
    const preco = p ? precoNaTabela(p, Number(tabela)) : undefined;
    setNovo((x) => ({ ...x, produto: codigo, tabela, valorUnitario: preco != null ? campo2(preco) || '0' : x.valorUnitario }));
  };
  const brutoNovo = n0(novo.quantidade) * n0(novo.valorUnitario);
  const adicionar = () => {
    if (!novo.produto) { setErro('Escolha o produto.'); return; }
    if (!(n0(novo.quantidade) > 0)) { setErro('Informe a quantidade.'); return; }
    setErro('');
    setF((x) => ({ ...x, itens: [...x.itens, { produto: Number(novo.produto), quantidade: novo.quantidade, valorUnitario: novo.valorUnitario, desconto: novo.desconto, tipoEstoque: novo.tipoEstoque, pedidoItem: null }] }));
    setNovo({ ...NOVO, tabela: novo.tabela });
  };
  const carregarPedido = () => {
    const r = itensDoPedido(pedidoNum, salva?.numero);
    if (typeof r === 'string') { setErro(r); return; }
    setErro('');
    const p = r.pedido;
    setF((x) => ({ ...x, itens: r.itens, cab: { ...x.cab, pedido: String(p.numero), empresa: String(p.empresa), vendedor: p.vendedor || x.cab.vendedor, cliente: String(p.cliente) } }));
    if (p.natureza) escolherNatureza(String(p.natureza));
    setVerPedido(false); setPedidoNum('');
    setAviso(`Itens do pedido ${p.numero} carregados. A saída do estoque desses itens é feita pela Expedição.`);
  };
  const adicionarPag = () => {
    const valor = n0(pagNovo.valor) > 0 ? pagNovo.valor : restante > 0 ? campo2(restante) : '';
    if (!(n0(valor) > 0)) { setErro('Informe o valor da forma de pagamento.'); return; }
    if ((pagNovo.forma === 'dinheiro' || pagNovo.forma === 'cheque') && !pagNovo.banco) {
      setErro(`Escolha o Banco/Caixa onde entra o ${pagNovo.forma === 'cheque' ? 'cheque' : 'dinheiro'}: a baixa é à vista.`); return;
    }
    setErro('');
    const linha: PagNotaForm = { forma: pagNovo.forma, banco: pagNovo.banco, vencimento: vencimentoDaForma(pagNovo.forma, c.emissao), valor };
    setF((x) => ({ ...x, pags: [...x.pags, linha] }));
    setPagNovo((x) => ({ ...x, valor: '' }));
  };
  const gravar = () => {
    const problema = conferirNota(f, salva?.numero);
    setErro(problema);
    if (problema) { setAviso(''); return; }
    const titulos = f.pags.length ? `${f.pags.length} título(s) a receber` : 'sem títulos';
    const estoque = c.pedido ? 'sem movimento de estoque (a saída é pela Expedição)' : c.baixarEstoque === 'true' && movimenta ? `${f.itens.length} ${movimenta < 0 ? 'saída(s)' : 'entrada(s)'} de estoque` : 'sem movimento de estoque';
    setAviso(`Demonstração: nada foi gravado. No ERP, a nota ${numero} seria ${salva ? 'regravada' : 'gravada'}: ${titulos}, ${estoque}.`);
  };

  const linha = (r1: string, c1: ReactNode, r2_?: string, c2?: ReactNode) => (
    <div className={`form-linha${r2_ !== undefined ? ' dupla' : ''}`}>
      <div className="form-rotulo">{r1}</div><div className="form-controle">{c1}</div>
      {r2_ !== undefined && <><div className="form-rotulo">{r2_}</div><div className="form-controle">{c2}</div></>}
    </div>
  );
  const txt = (k: string, rotulo: string, classe = 'campo medio', extra: Record<string, string> = {}) => (
    <input className={classe} aria-label={rotulo} value={c[k] ?? ''} onChange={set(k)} {...extra} />
  );
  const valor = (k: string, rotulo: string) => txt(k, rotulo, 'campo curto num', { inputMode: 'decimal' });
  // valor ⇄ percentual: digitar um calcula o outro (Desconto, Acréscimo, Comissão e Desconto Pontualidade)
  const ligado = (kv: string, kp: string, sobre: number, rv: string, rp: string) => ({
    valor: <input className="campo curto num" inputMode="decimal" aria-label={rv} value={c[kv]} onChange={(e) => { const v = e.target.value; pôr({ [kv]: v, [kp]: sobre && n0(v) ? campoPct((n0(v) / sobre) * 100) : '' }); }} />,
    pct: <input className="campo curto num" inputMode="decimal" aria-label={rp} value={c[kp]} onChange={(e) => { const v = e.target.value; pôr({ [kp]: v, [kv]: n0(v) ? campo2((sobre * n0(v)) / 100) : '' }); }} />,
  });
  const desc = ligado('descontoValor', 'descontoPct', totalProdutos, 'Desconto Valor', 'Desconto (%)');
  const acr = ligado('acrescimoValor', 'acrescimoPct', totalProdutos, 'Acréscimo Valor', 'Acréscimo (%)');
  const com = ligado('comissaoValor', 'comissaoPct', totalProdutos, 'Comissão ($)', 'Comissão (%)');
  const pont = ligado('pontValor', 'pontPct', totalNota, 'Desconto Pontualidade($)', 'Desconto Pontualidade(%)');
  const selUf = (k: string, rotulo: string) => (
    <select className="campo" style={{ width: 80, flex: 'none' }} aria-label={rotulo} value={c[k]} onChange={set(k)}><option value="" />{UFS.map((u) => <option key={u}>{u}</option>)}</select>
  );
  const bancos = CONTAS_BANCARIAS_EXEMPLO.filter((b) => !b.empresa || String(b.empresa) === c.empresa);
  const estoque = novo.produto ? saldoEm(Number(c.empresa), Number(novo.tipoEstoque), Number(novo.produto)) : null;
  const produtoNovo = novo.produto ? produtoExemplo(Number(novo.produto)) : undefined;
  const mudarItem = (k: number, ajuste: Partial<ItemNotaForm>) => setF((x) => ({ ...x, itens: x.itens.map((y, j) => (j === k ? { ...y, ...ajuste } : y)) }));

  return (
    <div className="erp-elevor emissao-nota">
      <div className="erp-aviso">{AVISO_FORMULARIO}</div>
      <div className="abas emissao-abas" role="tablist" aria-label="Abas da nota">
        {ABAS.map(([id, rotulo]) => <button key={id} type="button" role="tab" aria-selected={aba === id} className={`aba${aba === id ? ' ativa' : ''}`} onClick={() => setAba(id)}>{rotulo}</button>)}
      </div>
      {erro && <div className="mensagem erro">{erro}</div>}
      {aviso && <div className="mensagem">{aviso}</div>}
      {salva && <p className="muted small">Nota gravada no ERP. A transmissão para a SEFAZ é feita pelo emissor de notas.</p>}

      {aba === 'nota' && (
        <div className="form ficha-elevor emissao-form">
          {linha('Empresa:', (
            <select className="campo medio" aria-label="Empresa" value={c.empresa} disabled={!!salva} onChange={set('empresa')}>
              {EMPRESAS.map((e) => <option key={e.id} value={e.id}>{e.nome}</option>)}
            </select>
          ))}
          {linha('Cliente:', (
            <span className="emissao-cliente">
              <input className="campo emissao-cod" inputMode="numeric" aria-label="Código do cliente" title="Código do cliente: digite e saia do campo" defaultValue={c.cliente} key={c.cliente}
                onBlur={(e) => { if (e.target.value !== c.cliente) escolherCliente(e.target.value.replace(/\D/g, '')); }} />
              <select className="campo cheio" aria-label="Cliente" value={c.cliente} onChange={(e) => escolherCliente(e.target.value)}>
                <option value="" />{CLIENTES_PEDIDO.map((p) => <option key={p.codigo} value={p.codigo}>{p.codigo} - {p.nome}</option>)}
              </select>
              {c.cliente && <Link className="btn" to={`/erp/pessoas/${c.cliente}`}>Cadastro</Link>}
            </span>
          ))}
          {cliente && linha('', <span className="muted small">{cliente.cidade ? `${cliente.cidade} - ${cliente.uf}` : 'Cliente sem cidade no cadastro'}{calculo ? ` · ${calculo.dentro ? 'dentro do estado' : 'fora do estado'}` : ''}</span>)}
          {linha('Natureza De Operação:', (
            <span className="emissao-cliente">
              <input className="campo emissao-cod" aria-label="Código da natureza" value={c.natureza} readOnly />
              <select className="campo cheio" aria-label="Natureza De Operação" value={c.natureza} onChange={(e) => escolherNatureza(e.target.value)}>
                <option value="" />{NATUREZAS.map((n) => <option key={n.codigo} value={n.codigo}>{n.descricao}</option>)}
              </select>
            </span>
          ))}
          {linha('Número:', <span className="emissao-numero" title={salva ? '' : 'Próximo número da série: o número é reservado ao gravar'}>{numero}</span>)}
          <button type="button" className="link-botao" aria-expanded={maisOpcoes} onClick={() => setMaisOpcoes((m) => !m)}>Mais Opções {maisOpcoes ? '▴' : '▾'}</button>
          {maisOpcoes && (
            <>
              {linha('Série:', <input className="campo mini" aria-label="Série" value={serie} disabled={!!salva} onChange={set('serie')} />, 'Espécie:', txt('especie', 'Espécie', 'campo mini'))}
              {linha('Data Emissão:', <input type="date" className="campo curto" aria-label="Data Emissão" value={c.emissao} onChange={set('emissao')} />,
                'Indicador de Presença', (
                  <select className="campo medio" aria-label="Indicador de Presença" value={c.presenca} onChange={set('presenca')}>
                    <option value="" />{PRESENCA.map(([v, r]) => <option key={v} value={v}>{r}</option>)}
                  </select>
                ))}
              {linha('Data Saída:', <input type="date" className="campo curto" aria-label="Data Saída" value={c.saida} onChange={set('saida')} />,
                'Hora Saída:', <input type="time" className="campo" style={{ width: 110, flex: 'none' }} aria-label="Hora Saída" value={c.horaSaida} onChange={set('horaSaida')} />)}
              {linha('Plano de Contas:', (
                <select className="campo cheio" aria-label="Plano de Contas" value={c.plano} onChange={set('plano')}><option value="" />{PLANOS_NOTA.map((p) => <option key={p}>{p}</option>)}</select>
              ))}
            </>
          )}
          {linha('Vendedor:', (
            <select className="campo medio" aria-label="Vendedor" value={c.vendedor} onChange={set('vendedor')}><option value="" />{VENDEDORES.filter((v) => v.ativo).map((v) => <option key={v.nome}>{v.nome}</option>)}</select>
          ))}
          {linha('Mensagem:', <textarea className="campo cheio area" rows={4} aria-label="Mensagem" value={c.observacao} onChange={set('observacao')} />)}
          {linha('', (
            <label className="opcao" title="Só do ERP: no Elevor a natureza decide sozinha">
              <input type="checkbox" checked={c.baixarEstoque === 'true' && !c.pedido && movimenta !== 0} disabled={!!c.pedido || movimenta === 0}
                onChange={(e) => pôr({ baixarEstoque: e.target.checked ? 'true' : '' })} />
              {c.pedido ? `Nota do pedido ${c.pedido}: a saída do estoque é feita pela Expedição (a nota não baixa de novo)`
                : movimenta === 0 ? 'A natureza de operação não movimenta estoque'
                  : movimenta < 0 ? 'Baixar o estoque ao gravar (natureza movimenta estoque; nota sem pedido)' : 'Dar entrada no estoque ao gravar (natureza soma no estoque)'}
            </label>
          ))}
        </div>
      )}

      {aba === 'produtos' && (
        <div className="emissao-produtos">
          <div className="linha-entrada com-rotulos">
            <label className="entrada-produto"><span className="rotulo-coluna">Código / Descrição</span>
              <select className="campo cheio" aria-label="Produto" value={novo.produto} onChange={(e) => escolherProduto(e.target.value)}>
                <option value="" />{PRODUTOS_EXEMPLO.filter((p) => p.ativo).map((p) => <option key={p.codigo} value={p.codigo}>{p.codigo} - {p.descricao}</option>)}
              </select>
            </label>
            <label><span className="rotulo-coluna">Quantidade</span>
              <input className="campo mini num" inputMode="decimal" aria-label="Quantidade" value={novo.quantidade}
                onChange={(e) => { const q = e.target.value; setNovo((x) => ({ ...x, quantidade: q, desconto: x.pct ? campo2((n0(q) * n0(x.valorUnitario) * n0(x.pct)) / 100) : x.desconto })); }} />
            </label>
            <label><span className="rotulo-coluna">Tabela Preço</span>
              <select className="campo" style={{ width: 160, flex: 'none' }} aria-label="Tabela Preço" value={novo.tabela} onChange={(e) => (novo.produto ? escolherProduto(novo.produto, e.target.value) : setNovo((x) => ({ ...x, tabela: e.target.value })))}>
                <option value="" />{TABELAS_PRECO.map((t) => <option key={t.codigo} value={t.codigo}>{t.descricao}</option>)}
              </select>
            </label>
            <label><span className="rotulo-coluna">Valor Uni.</span><input className="campo curto num" inputMode="decimal" aria-label="Valor Uni." value={novo.valorUnitario} onChange={(e) => setNovo((x) => ({ ...x, valorUnitario: e.target.value }))} /></label>
            <label><span className="rotulo-coluna">Desc. Vlr</span>
              <input className="campo mini num" inputMode="decimal" aria-label="Desc. Vlr" value={novo.desconto}
                onChange={(e) => { const v = e.target.value; setNovo((x) => ({ ...x, desconto: v, pct: brutoNovo && n0(v) ? campoPct((n0(v) / brutoNovo) * 100) : '' })); }} />
            </label>
            <label><span className="rotulo-coluna">% Desc.</span>
              <input className="campo mini num" inputMode="decimal" aria-label="% Desc." value={novo.pct}
                onChange={(e) => { const v = e.target.value; setNovo((x) => ({ ...x, pct: v, desconto: n0(v) ? campo2((brutoNovo * n0(v)) / 100) : '' })); }} />
            </label>
            <button type="button" className="btn primario" disabled={!novo.produto} onClick={adicionar}>Adicionar</button>
          </div>
          <div className="emissao-estoque">
            <div>
              Estoque: <b>{estoque != null ? `${num(estoque)} ${produtoNovo?.unidade ?? ''}` : ''}</b>{' '}
              <select className="campo" style={{ width: 120, flex: 'none' }} aria-label="Tipo de estoque" title="Tipo de estoque (Próprio, Fábrica, Retirado)" value={novo.tipoEstoque}
                onChange={(e) => setNovo((x) => ({ ...x, tipoEstoque: e.target.value }))}>
                {TIPOS_ESTOQUE.map(([v, r]) => <option key={v} value={v}>{r}</option>)}
              </select>
            </div>
            <button type="button" className="link-botao" title="Carregar os itens de um pedido de venda" aria-label="Carregar os itens de um pedido de venda" onClick={() => setVerPedido((v) => !v)}><AssignmentOutlinedIcon /></button>
          </div>
          {verPedido && (
            <form className="linha-entrada" onSubmit={(e) => { e.preventDefault(); carregarPedido(); }}>
              <input className="campo curto" autoFocus inputMode="numeric" placeholder="Nº do pedido" aria-label="Nº do pedido" value={pedidoNum} onChange={(e) => setPedidoNum(e.target.value.replace(/\D/g, ''))} />
              <button className="btn primario" type="submit" disabled={!pedidoNum}>Carregar</button>
              <span className="muted small">Substitui os itens da nota pelo saldo a faturar do pedido. A saída do estoque desses itens é pela Expedição.</span>
            </form>
          )}
          {c.pedido && (
            <p className="small">Pedido <Link className="linha-link" to={`/erp/pedidos/${c.pedido}`}>{c.pedido}</Link>{' '}
              <button type="button" className="link-botao" onClick={() => setF((x) => ({ ...x, cab: { ...x.cab, pedido: '' }, itens: x.itens.map((i) => ({ ...i, pedidoItem: null })) }))}>(desligar)</button>
            </p>
          )}
          {typeof calc === 'string' && <div className="mensagem erro">{calc}</div>}
          {f.itens.length > 0 && (
            <div className="pedido-rolagem">
              <table className="grade compacta">
                <thead>
                  <tr>
                    <th className="num">Item</th><th>Código</th><th>Descrição</th><th>CFOP</th><th>CST</th><th className="num">Quantidade</th><th>UN</th><th className="num">Valor Uni.</th>
                    <th className="num">Desconto</th><th className="num">Total</th><th className="num">%ICMS</th><th className="num">ICMS</th><th className="num">%IPI</th><th className="num">IPI</th><th>Estoque</th><th />
                  </tr>
                </thead>
                <tbody>
                  {f.itens.map((i, k) => {
                    const pr = produtoExemplo(i.produto);
                    const ci = calculo?.itens[k];
                    return (
                      <tr key={k}>
                        <td className="num">{k + 1}</td><td>{i.produto}</td><td>{pr?.descricao}</td><td>{ci?.cfop ?? ''}</td><td>{ci?.cst ?? ''}</td>
                        <td className="num"><input className="campo mini num" inputMode="decimal" aria-label={`Item ${k + 1} quantidade`} value={i.quantidade} onChange={(e) => mudarItem(k, { quantidade: e.target.value })} /></td>
                        <td>{pr?.unidade}</td><td className="num">{moeda(n0(i.valorUnitario))}</td><td className="num">{moeda(n0(i.desconto))}</td>
                        <td className="num">{moeda(r2(n0(i.quantidade) * n0(i.valorUnitario)))}</td>
                        <td className="num">{ci ? num(ci.aliqIcms) : ''}</td><td className="num">{moeda(ci?.icms)}</td><td className="num">{ci ? num(ci.aliqIpi) : ''}</td><td className="num">{moeda(ci?.ipi)}</td>
                        <td>{i.pedidoItem ? 'pedido' : TIPOS_ESTOQUE.find(([v]) => v === i.tipoEstoque)?.[1]}</td>
                        <td><button type="button" className="link-botao" aria-label="Excluir o item" title="Excluir o item" onClick={() => setF((x) => ({ ...x, itens: x.itens.filter((_, j) => j !== k) }))}><DeleteOutlineIcon /></button></td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          )}
          <table className="grade compacta emissao-totais">
            <thead><tr><th className="num">Total dos Produtos</th><th className="num">Total da Nota</th></tr></thead>
            <tbody><tr><td className="num">{moeda(totalProdutos) || '0,00'}</td><td className="num">{moeda(totalNota) || '0,00'}</td></tr></tbody>
          </table>
          {calculo && <p className="muted small">ICMS {moeda(calculo.totais.icms) || '0,00'} · IPI {moeda(calculo.totais.ipi) || '0,00'} · Desconto {moeda(calculo.totais.desconto) || '0,00'}</p>}
          <p className="muted small">
            Impostos como no ERP do Samuel: pela natureza, pelo produto, pela UF do cliente e pelos dados fiscais da empresa. As empresas de exemplo
            não têm UF nem regime no cadastro (virão do Elevor), então o ICMS e o IPI saem zerados.
          </p>
        </div>
      )}

      {aba === 'outros' && (
        <div className="form ficha-elevor emissao-form">
          <div className="secao-titulo">Descontos/Acréscimos</div>
          {linha('Desconto Valor:', desc.valor, 'Desconto (%):', desc.pct)}
          {linha('Acréscimo Valor:', acr.valor, 'Acréscimo (%):', acr.pct)}
          {linha('Despesas Acessórias:', valor('despesas', 'Despesas Acessórias'), 'Comissão (%):', com.pct)}
          {linha('Comissão ($):', com.valor, 'Seguro ($):', valor('seguro', 'Seguro ($)'))}
          {linha('Desconto Pontualidade($):', pont.valor, 'Desconto Pontualidade(%):', pont.pct)}
          {linha('Valor II ($):', valor('ii', 'Valor II ($)'))}
          {linha('Mensagem Boleto:', txt('mensagemBoleto', 'Mensagem Boleto', 'campo cheio'))}
        </div>
      )}

      {aba === 'transportador' && (
        <div className="form ficha-elevor emissao-form">
          {linha('Transportador:', (
            <select className="campo cheio" aria-label="Transportador" value={c.transportador} onChange={(e) => {
              const t = PESSOAS_EXEMPLO.find((p) => String(p.codigo) === e.target.value);
              pôr({ transportador: e.target.value, transpDescricao: t ? t.nome : c.transpDescricao, transpDocumento: t?.documento ?? c.transpDocumento,
                transpCidade: t?.cidade ?? c.transpCidade, ufPlaca: c.ufPlaca || (t?.uf ?? '') });
            }}>
              <option value="" />{TRANSPORTADORES.map((t) => <option key={t.codigo} value={t.codigo}>{t.codigo} - {t.nome}</option>)}
            </select>
          ))}
          {linha('Placa:', (
            <span className="emissao-cliente">
              {txt('placa', 'Placa', 'campo curto')}<span>UF:</span>{selUf('ufPlaca', 'UF da placa')}
              <button type="button" className="btn" disabled={!cliente} title="Preenche Descrição, CNPJ/CPF e Cidade com os dados do cliente (cliente retira)"
                onClick={() => cliente && pôr({ transpDescricao: cliente.nome, transpDocumento: cliente.documento, transpCidade: cliente.cidade, ufPlaca: c.ufPlaca || cliente.uf })}>Dados do Cliente</button>
            </span>
          ))}
          {linha('Cidade:', txt('transpCidade', 'Cidade'))}
          {linha('Descrição:', txt('transpDescricao', 'Descrição'))}
          {linha('CNPJ/CPF:', txt('transpDocumento', 'CNPJ/CPF', 'campo curto'))}
          {linha('Valor Frete:', valor('frete', 'Valor Frete'))}
          {linha('Motorista:', txt('motorista', 'Motorista', 'campo cheio'))}
          {linha('Frete Por Conta:', (
            <select className="campo cheio" aria-label="Frete Por Conta" value={c.modalidadeFrete} onChange={set('modalidadeFrete')}>{MODALIDADES_FRETE.map(([v, r]) => <option key={v} value={v}>{r}</option>)}</select>
          ))}
          {linha('Quantidade Volumes:', txt('volumesQuantidade', 'Quantidade Volumes', 'campo curto num', { inputMode: 'decimal' }))}
          {linha('Espécie:', txt('volumesEspecie', 'Espécie dos volumes', 'campo curto'))}
          {linha('Marca:', txt('volumesMarca', 'Marca', 'campo curto'))}
          {linha('Numeração Volumes:', txt('volumesNumeracao', 'Numeração Volumes', 'campo curto'))}
          {linha('Data Previsão Entrega:', <input type="date" className="campo curto" aria-label="Data Previsão Entrega" value={c.previsaoEntrega} onChange={set('previsaoEntrega')} />)}
          {linha('Local Embarque:', txt('localEmbarque', 'Local Embarque'))}
          {linha('UF Embarque:', selUf('ufEmbarque', 'UF Embarque'))}
          <div className="secao-titulo">Retenção do ICMS do Transporte</div>
          {linha('Cidade de Inicio da Prestação:', txt('retCidade', 'Cidade de Inicio da Prestação'))}
          {linha('Natureza de Operação:', txt('retCfop', 'CFOP da retenção', 'campo curto', { placeholder: 'CFOP' }))}
          {linha('Valor do Serviço:', valor('retValorServico', 'Valor do Serviço'))}
          {linha('Base de Cálculo da Retenção:', valor('retBase', 'Base de Cálculo da Retenção'))}
          {linha('Alíquota da Retenção:', valor('retAliquota', 'Alíquota da Retenção'))}
          {linha('Valor do ICMS Retido:', valor('retIcms', 'Valor do ICMS Retido'))}
        </div>
      )}

      {aba === 'pagamento' && (
        <div className="form ficha-elevor emissao-form">
          <div className="secao-titulo">Saldo em adiantamentos: 0,00</div>
          {linha('Forma:', (
            <select className="campo" style={{ width: 160, flex: 'none' }} aria-label="Forma" value={pagNovo.forma} onChange={(e) => setPagNovo((x) => ({ ...x, forma: e.target.value }))}>
              {FORMAS_NOTA.map(([v, r]) => <option key={v} value={v} disabled={!permitidas.includes(v)}>{r}</option>)}
            </select>
          ))}
          {linha('Banco:', (
            <select className="campo medio" aria-label="Banco" value={pagNovo.banco} onChange={(e) => setPagNovo((x) => ({ ...x, banco: e.target.value }))}>
              <option value="" />{bancos.map((b) => <option key={b.id} value={b.id}>{b.descricao}</option>)}
            </select>
          ))}
          {linha('Valor:', <input className="campo curto num" inputMode="decimal" aria-label="Valor" placeholder={campo2(Math.max(restante, 0)) || '0,00'} value={pagNovo.valor} onChange={(e) => setPagNovo((x) => ({ ...x, valor: e.target.value }))} />)}
          <div className="botoes esquerda"><button type="button" className="btn" onClick={adicionarPag}>Adicionar</button></div>
          <table className="grade compacta">
            <thead><tr><th>Forma</th><th>Banco</th><th>Data</th><th className="num">Valor</th><th /></tr></thead>
            <tbody>
              {f.pags.map((p, k) => (
                <tr key={k}>
                  <td>{FORMAS_NOTA.find(([v]) => v === p.forma)?.[1]}</td><td>{CONTAS_BANCARIAS_EXEMPLO.find((b) => String(b.id) === p.banco)?.descricao ?? ''}</td>
                  <td><input type="date" className="campo curto" aria-label={`Vencimento da forma ${k + 1}`} value={p.vencimento}
                    onChange={(e) => setF((x) => ({ ...x, pags: x.pags.map((y, j) => (j === k ? { ...y, vencimento: e.target.value } : y)) }))} /></td>
                  <td className="num">{moeda(n0(p.valor))}</td>
                  <td><button type="button" className="link-botao" aria-label="Excluir a forma" onClick={() => setF((x) => ({ ...x, pags: x.pags.filter((_, j) => j !== k) }))}><DeleteOutlineIcon /></button></td>
                </tr>
              ))}
              <tr className="linha-total"><td>Total</td><td /><td /><td className="num">{moeda(somaPags) || '0,00'}</td><td /></tr>
            </tbody>
          </table>
          {f.itens.length > 0 && Math.abs(restante) > 0.009 && (
            <p className="muted small">{restante > 0 ? `Faltam ${moeda(restante)} para o total da nota (${moeda(totalNota)}).` : `As formas passam ${moeda(-restante)} do total da nota.`}</p>
          )}
          <p className="muted small">
            Cada linha vira uma parcela do título a receber da nota. Dinheiro e cheque são baixados à vista ao gravar, no Banco/Caixa da linha; cartão,
            boleto e a prazo ficam em aberto até a Baixa de Títulos. As formas que a natureza não permite ficam desligadas.
          </p>
        </div>
      )}

      {aba === 'arquivos' && <p className="muted">Arquivos da nota (XML, PDF e outros anexos): na demonstração não há arquivos guardados.</p>}

      <div className="botoes">
        <button className="btn primario" type="button" disabled={!f.itens.length} onClick={gravar}>Gravar</button>
        <button className="btn" type="button" onClick={() => navigate('/erp/notas/emissao')}>Novo</button>
        <button className="btn" type="button" onClick={() => navigate('/erp/notas')}>Consultar</button>
      </div>
      {salva && <p className="muted small">Emitida em {data(salva.cab.emissao)}.</p>}
      {!salva && <p className="muted small">Transmissão pelo emissor de notas: o ERP só grava a nota.</p>}
    </div>
  );
}

export default function ErpEmissaoNotaPage() {
  const { numero } = useParams();
  const navigate = useNavigate();
  const { key } = useLocation();
  const salva = numero ? notaSaida(numero) : null;
  if (numero && !salva) {
    return (
      <div className="erp-elevor">
        <div className="mensagem">Nota não encontrada entre as emitidas no ERP.</div>
        <div className="botoes"><button className="btn" type="button" onClick={() => navigate('/erp/notas')}>Consultar</button></div>
      </div>
    );
  }
  // key: trocar de nota (ou Novo) recomeça a tela.
  return <Emissao key={numero ?? `nova-${key}`} salva={salva} />;
}
