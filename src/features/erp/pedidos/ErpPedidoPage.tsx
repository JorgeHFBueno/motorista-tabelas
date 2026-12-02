import { Fragment, useMemo, useState, type ReactNode } from 'react';
import { Link, useLocation, useNavigate, useParams } from 'react-router-dom';
import AddIcon from '@mui/icons-material/Add';
import ChevronRightIcon from '@mui/icons-material/ChevronRight';
import DeleteOutlineIcon from '@mui/icons-material/DeleteOutline';
import ExpandMoreIcon from '@mui/icons-material/ExpandMore';
import MonetizationOnOutlinedIcon from '@mui/icons-material/MonetizationOnOutlined';
import { useTituloPagina } from '../../../components/cabecalhoPagina';
import '../erpElevor.css';
import { data, hoje, moeda, num, produtoExemplo } from '../estoques/estoquesExemplo';
import { CONTAS_BANCARIAS_EXEMPLO } from '../financeiro/contasBancariasExemplo';
import { FASES_EXEMPLO } from '../obras/obrasExemplo';
import { expedicoesDoPedido } from './expedicoesDados';
import { opsDoPedido, statusProducao } from '../producao/producaoExemplo';
import { UFS } from '../pessoas/pessoasExemplo';
import {
  AVISO_PEDIDOS, CENTROS_PEDIDO, CLIENTES_PEDIDO, conferirPedido, EMPRESAS_PEDIDO, FORMAS_PAGAMENTO, FORNECEDORES_PEDIDO, lerValor, MODALIDADES_FRETE,
  NATUREZAS_PEDIDO, pedidoExemplo, pessoaDoPedido, PRODUTOS_PEDIDO, proximoNumeroPedido, rotuloForma, saldoParaPedido, STATUS_PEDIDO, totalItem, TRANSPORTADORES,
  VENDEDORES, type PedidoExemplo,
} from './pedidosExemplo';

// /erp/pedidos/:numero (e /erp/pedidos/novo): o pedido no formato da tela "Novo Pedido" (CD_Pedidos) do Elevor, como o do ERP do
// Samuel (web/src/erp/pedidos/Pedido.tsx): cabeçalho em duas colunas, linha de inclusão de produto com Estoque/Disponível, a grade
// dos itens com as fases da obra, a parte de baixo (descontos, observações, Mais Opções, Forma de Pagamento, Frete e Transportador,
// Arquivos) e os botões na ordem do Elevor. Demonstração: Gravar confere como o ERP (conferirPedido) e só avisa; Copiar abre um
// Novo já preenchido; as expedições do pedido vêm das cargas de exemplo; OP e títulos do pedido ainda não existem aqui. The Manuscript, 03_APLICACAO_WEB/01_ROTAS_E_NAVEGACAO.md#erp.

type FaseForm = { pavimento: string; fase: string; subfase: string; quantidade: string; entregue: number };
type ItemForm = {
  chave: string; item?: number; produto: number; quantidade: string; entregue: number; valorUnitario: string; desconto: string; dataEntrega: string;
  fases: FaseForm[]; aberto?: boolean;
};
type Pag = { forma: string; banco: string; valor: string };

const n = (s: string) => { if (!s || !s.trim()) return 0; const v = lerValor(s); return Number.isFinite(v) ? v : 0; };
const campo = (v: number, min = 0, max = 4) => (v ? v.toLocaleString('pt-BR', { minimumFractionDigits: min, maximumFractionDigits: max, useGrouping: false }) : '');
const id = (v: number | null) => (v == null ? '' : String(v));
const documento = (d: string) => (d.length === 14 ? d.replace(/^(\d{2})(\d{3})(\d{3})(\d{4})(\d{2})$/, '$1.$2.$3/$4-$5')
  : d.length === 11 ? d.replace(/^(\d{3})(\d{3})(\d{3})(\d{2})$/, '$1.$2.$3-$4') : d);
let seq = 0;
const novaChave = () => `n${++seq}`;

const CAB_VAZIO: Record<string, string> = {
  empresa: String(EMPRESAS_PEDIDO[0].id), tipo: 'V', status: String(STATUS_PEDIDO[0].id), data: '', dataEntrega: '', cliente: '', vendedor: '', natureza: '',
  centro: '', obra: '', numeroOrigem: '', desconto: '', acrescimo: '', frete: '', observacoes: '', observacoesAdicionais: '', descontoPontualidade: '',
  formaModo: 'D', forma: '', tipoEntrega: 'E', transportador: '', modalidadeFrete: '9', placa: '', ufPlaca: '', expedicao: '', volumesQuantidade: '',
  sequenciaEntrega: '', volumesNumeracao: '', dataSaida: '', horaSaida: '', volumesEspecie: '',
};
function doPedido(p: PedidoExemplo, copia: boolean) {
  const cab: Record<string, string> = {
    empresa: String(p.empresa), tipo: p.tipo, status: String(p.status), data: copia ? hoje() : p.data, dataEntrega: copia ? '' : p.dataEntrega, cliente: String(p.cliente),
    vendedor: p.vendedor, natureza: id(p.natureza), centro: id(p.centro), obra: id(p.obra), numeroOrigem: p.numeroOrigem, desconto: campo(p.desconto, 2, 2),
    acrescimo: campo(p.acrescimo, 2, 2), frete: campo(p.frete, 2, 2), observacoes: p.observacoes, observacoesAdicionais: p.observacoesAdicionais,
    descontoPontualidade: campo(p.descontoPontualidade, 2, 2), formaModo: p.formaModo, forma: p.forma, tipoEntrega: p.tipoEntrega, transportador: id(p.transportador),
    modalidadeFrete: p.modalidadeFrete, placa: p.placa, ufPlaca: p.ufPlaca, expedicao: p.expedicao, volumesQuantidade: p.volumesQuantidade,
    sequenciaEntrega: copia ? '' : p.sequenciaEntrega, volumesNumeracao: p.volumesNumeracao, dataSaida: copia ? '' : p.dataSaida, horaSaida: copia ? '' : p.horaSaida,
    volumesEspecie: p.volumesEspecie,
  };
  // A cópia do ERP do Samuel é um pedido novo, na data de hoje, com o mesmo cabeçalho, itens, fases e pagamentos; sem entregas, sem as datas de
  // entrega e sem data/hora de saída e sequência.
  const itens: ItemForm[] = p.itens.map((i) => ({
    chave: novaChave(), item: copia ? undefined : i.item, produto: i.produto, quantidade: campo(i.quantidade), entregue: copia ? 0 : i.entregue,
    valorUnitario: campo(i.valorUnitario, 2, 4), desconto: campo(i.desconto, 2, 2), dataEntrega: copia ? '' : i.dataEntrega,
    fases: i.fases.map((f) => ({ pavimento: id(f.pavimento), fase: id(f.fase), subfase: id(f.subfase), quantidade: campo(f.quantidade), entregue: copia ? 0 : f.entregue })),
  }));
  const pags: Pag[] = p.pagamentos.map((g) => ({ forma: g.forma, banco: id(g.banco), valor: campo(g.valor, 2, 2) }));
  return { cab, itens, pags };
}

function Linha2({ rotulo, children }: { rotulo: string; children: ReactNode }) {
  return <div className="form-linha"><div className="form-rotulo">{rotulo}</div><div className="form-controle">{children}</div></div>;
}

function Ficha({ pedido: p, copiaDe }: { pedido: PedidoExemplo | null; copiaDe: PedidoExemplo | null }) {
  const navigate = useNavigate();
  const novo = !p;
  useTituloPagina(novo ? 'Novo Pedido' : `Pedido ${p.numero}`);
  const inicial = useMemo(() => {
    if (p) return doPedido(p, false);
    if (copiaDe) return doPedido(copiaDe, true);
    return { cab: { ...CAB_VAZIO, data: hoje() }, itens: [] as ItemForm[], pags: [] as Pag[] };
  }, [p, copiaDe]);
  const [cab, setCab] = useState(inicial.cab);
  const [itens, setItens] = useState<ItemForm[]>(inicial.itens);
  const [pags, setPags] = useState<Pag[]>(inicial.pags);
  const [pagNovo, setPagNovo] = useState<Pag>({ forma: 'dinheiro', banco: '', valor: '' });
  const [codCliente, setCodCliente] = useState(inicial.cab.cliente);
  const [entrada, setEntrada] = useState({ produto: '', quantidade: '', valorUnitario: '', desconto: '', dataEntrega: '' });
  const [aberta, setAberta] = useState({ mais: false, pagamento: true, frete: true, arquivos: false });
  const [erro, setErro] = useState('');
  const [aviso, setAviso] = useState(copiaDe ? `Cópia do pedido ${copiaDe.numero}: confira e grave.` : '');

  const cancelado = p?.situacao === 'cancelado';
  const ro = cancelado;
  const compra = cab.tipo === 'C';
  const quem = compra ? 'Fornecedor' : 'Cliente';
  const pessoas = compra ? FORNECEDORES_PEDIDO : CLIENTES_PEDIDO;
  const pessoa = pessoaDoPedido({ cliente: Number(cab.cliente) });
  const set = (k: string) => (e: { target: { value: string } }) => setCab((c) => ({ ...c, [k]: e.target.value }));
  const escolherCliente = (codigo: string) => { setCab((c) => ({ ...c, cliente: codigo })); setCodCliente(codigo); };
  // Digitou o código e saiu do campo: carrega o cliente pelo código (como o txtCodClientes do Elevor).
  const sairDoCodigo = () => {
    const c = codCliente.trim();
    if (c === cab.cliente) return;
    if (!c) { escolherCliente(''); return; }
    if (pessoas.some((x) => String(x.codigo) === c)) { setErro(''); escolherCliente(c); } else { escolherCliente(''); setErro(`${quem} de código ${c} não encontrado.`); }
  };
  const mudarItem = (chave: string, ajuste: Partial<ItemForm>) => setItens((l) => l.map((i) => (i.chave === chave ? { ...i, ...ajuste } : i)));
  const totalDe = (i: ItemForm) => totalItem({ quantidade: n(i.quantidade), valorUnitario: n(i.valorUnitario), desconto: n(i.desconto) });
  const produtos = itens.reduce((s, i) => s + totalDe(i), 0);
  const total = Math.round((produtos - n(cab.desconto) + n(cab.acrescimo) + n(cab.frete)) * 100) / 100;
  const saldo = entrada.produto ? saldoParaPedido(Number(entrada.produto), Number(cab.empresa)) : null;
  const produtoEntrada = entrada.produto ? produtoExemplo(Number(entrada.produto)) : undefined;

  const adicionar = () => {
    if (!entrada.produto) { setErro('Escolha o produto.'); return; }
    if (!(n(entrada.quantidade) > 0)) { setErro('Informe a quantidade.'); return; }
    setErro('');
    setItens((l) => [...l, {
      chave: novaChave(), produto: Number(entrada.produto), quantidade: entrada.quantidade, entregue: 0, valorUnitario: entrada.valorUnitario || '0',
      desconto: entrada.desconto, dataEntrega: entrada.dataEntrega, fases: [],
    }]);
    setEntrada({ produto: '', quantidade: '', valorUnitario: '', desconto: '', dataEntrega: '' });
  };
  const adicionarPag = () => {
    const falta = Math.round((total - pags.reduce((s, g) => s + n(g.valor), 0)) * 100) / 100;
    const valor = n(pagNovo.valor) > 0 ? pagNovo.valor : falta > 0 ? campo(falta, 2, 2) : '';
    if (!(n(valor) > 0)) { setErro('Forma de Pagamento: informe o valor.'); return; }
    setErro('');
    setPags((l) => [...l, { ...pagNovo, valor }]);
    setPagNovo((x) => ({ ...x, valor: '' }));
  };
  const avisar = (texto: string) => { setErro(''); setAviso(texto); };
  const gravar = () => {
    const problema = conferirPedido({ cab, itens: itens.map((i) => ({ ...i, entregue: i.item ? i.entregue : undefined })), pags });
    setErro(problema);
    setAviso(problema ? '' : novo
      ? `Demonstração: nada foi gravado. No ERP, o pedido seria gravado com o número ${proximoNumeroPedido(cab.tipo)}.`
      : `Demonstração: nada foi gravado. No ERP, o pedido ${p.numero} seria gravado.`);
  };
  const excluir = () => {
    if (!p || !window.confirm(`Excluir o pedido ${p.numero}? Isso não pode ser desfeito.`)) return;
    if (p.itens.some((i) => i.entregue > 0) || opsDoPedido(p.numero).some((o) => o.situacao === 'normal')) {
      setAviso(''); setErro('O pedido tem OP, expedição ou entrega: não dá para excluir. Cancele em vez de excluir.'); return;
    }
    avisar('Demonstração: nada foi excluído.');
  };
  const cancelar = () => {
    const motivo = window.prompt('Motivo do cancelamento:');
    if (!motivo?.trim()) return;
    const abertas = p ? opsDoPedido(p.numero).filter((o) => o.situacao === 'normal' && !statusProducao(o.status)?.finalizado).length : 0;
    if (abertas) { setAviso(''); setErro(`O pedido tem ${abertas} OP(s) em aberto. Cancele as OPs antes.`); return; }
    avisar(`Demonstração: nada foi cancelado. Motivo informado: ${motivo.trim()}.`);
  };
  // Quanto do item ainda não tem OP (as OPs não canceladas que atendem o item).
  const semOpDe = (i: ItemForm) => (p && i.item ? n(i.quantidade) - opsDoPedido(p.numero, i.item).filter((o) => o.situacao === 'normal')
    .flatMap((o) => o.pedidos).filter((x) => x.pedido === p.numero && x.item === i.item).reduce((s, x) => s + x.quantidade, 0) : 0);
  const gerarOps = () => {
    const semOp = itens.filter((i) => i.item && semOpDe(i) > 0);
    const escolhidos = window.prompt(`Gerar OP para quais itens? (números separados por vírgula)\nItens sem OP: ${semOp.map((i) => i.item).join(', ') || 'nenhum'}`,
      semOp.map((i) => i.item).join(', '));
    if (!escolhidos) return;
    const nums = escolhidos.split(/[,; ]+/).map(Number).filter(Boolean);
    const escolhidosItens = itens.filter((i) => i.item && nums.includes(i.item));
    if (!escolhidosItens.length) { setAviso(''); setErro('Nenhum item escolhido.'); return; }
    const cheio = escolhidosItens.find((i) => semOpDe(i) <= 0);
    if (cheio) { setAviso(''); setErro(`Item ${cheio.item}: já tem OP para toda a quantidade.`); return; }
    avisar(`Demonstração: nenhuma OP foi gerada. No ERP, sairia uma OP por item: ${escolhidosItens.map((i) => `item ${i.item} (${num(semOpDe(i))})`).join(', ')}.`);
  };
  const fasesDoTipo = (tipo: string) => FASES_EXEMPLO.filter((f) => f.tipo === tipo && f.ativo);
  const bancos = CONTAS_BANCARIAS_EXEMPLO.filter((b) => !cab.empresa || !b.empresa || String(b.empresa) === cab.empresa);

  return (
    <div className="erp-elevor">
      <div className="erp-aviso">{AVISO_PEDIDOS}</div>
      {cancelado && <div className="mensagem erro">Pedido cancelado{p.motivoCancelamento ? `: ${p.motivoCancelamento}` : ''}.</div>}
      <div className="duas-colunas ficha-pedido">
        <div className="form rotulos-normais">
          <Linha2 rotulo="Empresa:">
            <select className="campo medio" aria-label="Empresa" value={cab.empresa} onChange={set('empresa')} disabled={ro}>
              {EMPRESAS_PEDIDO.map((e) => <option key={e.id} value={e.id}>{e.nome}</option>)}
            </select>
          </Linha2>
          <Linha2 rotulo="Número:">
            <input className="campo pedido-numero" aria-label="Número" value={p?.numero ?? '(novo)'} readOnly />
            <span className="rotulo-inline">Número Origem:</span>
            <input className="campo curto" aria-label="Número Origem" value={cab.numeroOrigem} onChange={set('numeroOrigem')} disabled={ro}
              title="Número de origem (proposta, ordem de compra do cliente)" />
          </Linha2>
          <Linha2 rotulo="Data:"><input type="date" className="campo curto" aria-label="Data" value={cab.data} onChange={set('data')} disabled={ro} /></Linha2>
          <Linha2 rotulo={`${quem}:`}>
            <span className="pedido-cliente">
              <input className="campo pedido-cliente-cod" inputMode="numeric" aria-label={`Código do ${quem.toLowerCase()}`} value={codCliente} disabled={ro}
                title={`Código do ${quem.toLowerCase()}: digite e saia do campo`} onChange={(e) => setCodCliente(e.target.value.replace(/\D/g, ''))}
                onBlur={sairDoCodigo} onKeyDown={(e) => { if (e.key === 'Enter') { e.preventDefault(); e.currentTarget.blur(); } }} />
              <select className="campo cheio" aria-label={quem} value={cab.cliente} disabled={ro} onChange={(e) => escolherCliente(e.target.value)}>
                <option value="" />{pessoas.map((x) => <option key={x.codigo} value={x.codigo}>{x.codigo} - {x.nome}{x.fantasia ? ` (${x.fantasia})` : ''}</option>)}
              </select>
              {cab.cliente
                ? <Link className="btn btn-icone" to="/erp/financeiro/relatorios/contas-pagar-receber" title={`Posição Financeira do ${quem} (Contas a Pagar/Receber)`}
                    aria-label="Posição Financeira"><MonetizationOnOutlinedIcon /></Link>
                : <button type="button" className="btn btn-icone" disabled title={`Posição Financeira: escolha o ${quem.toLowerCase()}`} aria-label="Posição Financeira"><MonetizationOnOutlinedIcon /></button>}
            </span>
          </Linha2>
          {p && pessoa && (
            <Linha2 rotulo="CNPJ/CPF · Cidade:">
              <input className="campo cheio" aria-label="CNPJ/CPF e Cidade" readOnly value={`${documento(pessoa.documento)}${pessoa.cidade ? ` · ${pessoa.cidade} - ${pessoa.uf}` : ''}`} />
            </Linha2>
          )}
          <Linha2 rotulo="Natureza de Operação:">
            <select className="campo pedido-natureza" aria-label="Natureza de Operação" value={cab.natureza} onChange={set('natureza')} disabled={ro}>
              <option value="" />{NATUREZAS_PEDIDO.map((x) => <option key={x.codigo} value={x.codigo}>{x.descricao}</option>)}
            </select>
          </Linha2>
          <Linha2 rotulo="Vendedor:">
            <select className="campo medio" aria-label="Vendedor" value={cab.vendedor} onChange={set('vendedor')} disabled={ro}>
              <option value="" />{VENDEDORES.filter((v) => v.ativo || v.nome === cab.vendedor).map((v) => <option key={v.nome}>{v.nome}</option>)}
            </select>
          </Linha2>
        </div>
        <div className="form rotulos-normais">
          <Linha2 rotulo="Tipo:">
            {!novo ? <input className="campo curto destaque" aria-label="Tipo" readOnly value={compra ? 'Compra' : 'Venda'} /> : (
              <div className="opcoes" role="radiogroup" aria-label="Tipo">
                {[['C', 'Compra'], ['V', 'Venda']].map(([v, r]) => (
                  <label key={v} className="opcao">
                    <input type="radio" name="tipo-pedido" checked={cab.tipo === v}
                      onChange={() => { setCab((c) => ({ ...c, tipo: v, cliente: '' })); setCodCliente(''); }} /> {r}
                  </label>
                ))}
              </div>
            )}
          </Linha2>
          <Linha2 rotulo="Status:">
            <select className="campo destaque status-grande" aria-label="Status" value={cab.status} onChange={set('status')} disabled={ro}>
              {STATUS_PEDIDO.filter((s) => s.ativo).map((s) => <option key={s.id} value={s.id}>{s.descricao}</option>)}
            </select>
          </Linha2>
          <Linha2 rotulo="Data Entrega Global:">
            <input type="date" className="campo curto" aria-label="Data Entrega Global" value={cab.dataEntrega} onChange={set('dataEntrega')} disabled={ro} />
          </Linha2>
          <Linha2 rotulo="Centro de Custo:">
            <select className="campo pedido-centro" aria-label="Centro de Custo" value={cab.centro} onChange={set('centro')} disabled={ro}>
              <option value="" />{CENTROS_PEDIDO.map((x) => <option key={x.id} value={x.id}>{x.descricao}</option>)}
            </select>
          </Linha2>
          {/* A Obra saiu da tela no ERP do Samuel (17/11/2026: "deixar somente o centro de custo"); o pedido que já tem obra a mantém. */}
        </div>
      </div>

      <div className="secao-titulo">Produtos</div>
      {!ro && (
        <>
          <div className="linha-entrada com-rotulos">
            <label className="entrada-produto"><span className="rotulo-coluna">Código / Descrição</span>
              <select className="campo cheio" aria-label="Produto" value={entrada.produto} onChange={(e) => setEntrada((x) => ({ ...x, produto: e.target.value }))}>
                <option value="" />{PRODUTOS_PEDIDO.filter((x) => x.ativo).map((x) => <option key={x.codigo} value={x.codigo}>{x.codigo} - {x.descricao} · {x.unidade}</option>)}
              </select>
            </label>
            <label><span className="rotulo-coluna">Quantidade</span>
              <input className="campo mini" inputMode="decimal" aria-label="Quantidade" value={entrada.quantidade} onChange={(e) => setEntrada((x) => ({ ...x, quantidade: e.target.value }))} />
            </label>
            <label><span className="rotulo-coluna">Valor Uni.</span>
              <input className="campo curto" inputMode="decimal" aria-label="Valor Uni." value={entrada.valorUnitario} onChange={(e) => setEntrada((x) => ({ ...x, valorUnitario: e.target.value }))} />
            </label>
            <label><span className="rotulo-coluna">Desconto ($)</span>
              <input className="campo mini" inputMode="decimal" aria-label="Desconto ($)" value={entrada.desconto} onChange={(e) => setEntrada((x) => ({ ...x, desconto: e.target.value }))} />
            </label>
            <label><span className="rotulo-coluna">Data Entrega</span>
              <input type="date" className="campo" aria-label="Data Entrega" title="Data de entrega do item" value={entrada.dataEntrega}
                onChange={(e) => setEntrada((x) => ({ ...x, dataEntrega: e.target.value }))} />
            </label>
            <button type="button" className="btn primario" onClick={adicionar}>Adicionar</button>
          </div>
          <div className="pedido-saldo">
            <div><span>Estoque:</span> <b>{saldo ? num(saldo.estoque) : ''}</b></div>
            <div><span>Disponível:</span> <b>{saldo ? num(saldo.disponivel) : ''}</b></div>
            <div className="pedido-saldo-un"><span>Unidade:</span> <b>{produtoEntrada?.unidade ?? ''}</b></div>
          </div>
        </>
      )}
      <div className="pedido-rolagem">
      <table className="grade compacta itens-pedido">
        <thead>
          <tr>
            <th /><th className="num">Item</th><th className="num">Código</th><th>Descrição</th><th className="num">Quantidade</th><th className="num">Entregue</th><th>UN</th>
            <th className="num">Valor Uni.</th><th className="num">Desc.</th><th className="num">Total</th><th>Entrega</th><th>OPs</th>{!ro && <th />}
          </tr>
        </thead>
        <tbody>
          {itens.map((i) => {
            const pr = produtoExemplo(i.produto);
            return (
              <Fragment key={i.chave}>
                <tr>
                  <td>
                    <button type="button" className="btn-arvore" title="Fases da obra" aria-label="Fases da obra" aria-expanded={!!i.aberto} onClick={() => mudarItem(i.chave, { aberto: !i.aberto })}>
                      {i.aberto ? <ExpandMoreIcon /> : <ChevronRightIcon />}
                    </button>
                    {i.fases.length ? <span className="muted small">{i.fases.length} fase{i.fases.length > 1 ? 's' : ''}</span> : null}
                  </td>
                  <td className="num">{i.item ?? '—'}</td>
                  <td className="num">{i.produto}</td>
                  <td><Link className="linha-link" to={`/erp/produtos/${i.produto}`}>{pr?.descricao}</Link></td>
                  <td className="num">{ro ? num(n(i.quantidade)) : <input className="campo mini num" aria-label={`Item ${i.item ?? ''} quantidade`} value={i.quantidade} onChange={(e) => mudarItem(i.chave, { quantidade: e.target.value })} />}</td>
                  <td className="num">{num(i.entregue)}</td>
                  <td>{pr?.unidade}</td>
                  <td className="num">{ro ? moeda(n(i.valorUnitario)) : <input className="campo curto num" aria-label={`Item ${i.item ?? ''} valor unitário`} value={i.valorUnitario} onChange={(e) => mudarItem(i.chave, { valorUnitario: e.target.value })} />}</td>
                  <td className="num">{ro ? moeda(n(i.desconto)) : <input className="campo mini num" aria-label={`Item ${i.item ?? ''} desconto`} value={i.desconto} onChange={(e) => mudarItem(i.chave, { desconto: e.target.value })} />}</td>
                  <td className="num">{moeda(totalDe(i))}</td>
                  <td>{ro ? data(i.dataEntrega) : <input type="date" className="campo" aria-label={`Item ${i.item ?? ''} data de entrega`} value={i.dataEntrega} onChange={(e) => mudarItem(i.chave, { dataEntrega: e.target.value })} />}</td>
                  <td>{p && i.item ? opsDoPedido(p.numero, i.item).filter((o) => o.situacao === 'normal').map((o) => o.numero).join(', ') : ''}</td>
                  {!ro && (
                    <td>
                      <button type="button" className="btn btn-icone" title="Tirar do pedido" aria-label="Tirar do pedido" disabled={i.entregue > 0}
                        onClick={() => setItens((l) => l.filter((x) => x.chave !== i.chave))}><DeleteOutlineIcon /></button>
                    </td>
                  )}
                </tr>
                {i.aberto && (
                  <tr className="linha-detalhe">
                    <td />
                    <td colSpan={ro ? 11 : 12}>
                      <table className="grade compacta fases">
                        <thead><tr><th>Pavimento</th><th>Fase</th><th>SubFase</th><th className="num">Quantidade</th><th className="num">Entregue</th>{!ro && <th />}</tr></thead>
                        <tbody>
                          {i.fases.map((f, k) => {
                            const mudar = (aj: Partial<FaseForm>) => mudarItem(i.chave, { fases: i.fases.map((x, j) => (j === k ? { ...x, ...aj } : x)) });
                            const sel = (c: 'pavimento' | 'fase' | 'subfase', tipo: string) => (
                              <select className="campo cheio" aria-label={tipo} value={f[c]} disabled={ro} onChange={(e) => mudar({ [c]: e.target.value })}>
                                <option value="" />{fasesDoTipo(tipo).map((x) => <option key={x.id} value={x.id}>{x.descricao}</option>)}
                              </select>
                            );
                            return (
                              <tr key={k}>
                                <td>{sel('pavimento', 'Pavimento')}</td><td>{sel('fase', 'Fase')}</td><td>{sel('subfase', 'SubFase')}</td>
                                <td className="num">{ro ? num(n(f.quantidade)) : <input className="campo mini num" aria-label="Quantidade da fase" value={f.quantidade} onChange={(e) => mudar({ quantidade: e.target.value })} />}</td>
                                <td className="num">{num(f.entregue)}</td>
                                {!ro && (
                                  <td>
                                    <button type="button" className="btn btn-icone" aria-label="Tirar a fase" disabled={f.entregue > 0}
                                      onClick={() => mudarItem(i.chave, { fases: i.fases.filter((_, j) => j !== k) })}><DeleteOutlineIcon /></button>
                                  </td>
                                )}
                              </tr>
                            );
                          })}
                          {!i.fases.length && <tr><td colSpan={6} className="muted">Sem divisão por fase da obra.</td></tr>}
                        </tbody>
                      </table>
                      {!ro && (
                        <>
                          <button type="button" className="btn" onClick={() => mudarItem(i.chave, { fases: [...i.fases, { pavimento: '', fase: '', subfase: '', quantidade: '', entregue: 0 }] })}>
                            <AddIcon /> Fase
                          </button>
                          <span className="muted small"> As fases somam {num(i.fases.reduce((s, f) => s + n(f.quantidade), 0))} de {num(n(i.quantidade))}.</span>
                        </>
                      )}
                    </td>
                  </tr>
                )}
              </Fragment>
            );
          })}
          {!itens.length && <tr><td colSpan={13} className="vazio">{ro ? 'Pedido sem itens.' : 'Escolha o produto acima e clique em Adicionar.'}</td></tr>}
        </tbody>
      </table>
      </div>

      {/* Parte de baixo na ordem do Novo Pedido do Elevor (revisão de 18/11 do ERP do Samuel). */}
      <div className="pedido-baixo">
        <div className="pb-linha pb-dupla">
          <span className="pb-rotulo">Desconto ($):</span><input className="campo pb-valor num" aria-label="Desconto ($)" value={cab.desconto} onChange={set('desconto')} disabled={ro} />
          <span className="pb-rotulo">Desconto (%):</span>
          <input className="campo pb-valor num" aria-label="Desconto (%)" disabled={ro || !produtos}
            value={produtos && n(cab.desconto) ? campo((n(cab.desconto) / produtos) * 100, 0, 2) : ''}
            onChange={(e) => setCab((c) => ({ ...c, desconto: e.target.value.trim() ? campo((n(e.target.value) / 100) * produtos, 2, 2) : '' }))} />
        </div>
        <div className="pb-linha pb-dupla">
          <span className="pb-rotulo">Acréscimo:</span><input className="campo pb-valor num" aria-label="Acréscimo" value={cab.acrescimo} onChange={set('acrescimo')} disabled={ro} />
          <span className="pb-rotulo">Valor Frete:</span><input className="campo pb-valor num" aria-label="Valor Frete" value={cab.frete} onChange={set('frete')} disabled={ro} />
          <span className="pb-total" title={`Valor Produtos: ${moeda(produtos)}`}>Valor Total: <b className="valor-grande">{moeda(total) || '0,00'}</b></span>
        </div>
        <div className="pb-linha pb-area">
          <span className="pb-rotulo">Observações:</span>
          <textarea className="campo pb-obs" rows={4} aria-label="Observações" value={cab.observacoes} onChange={set('observacoes')} disabled={ro} />
        </div>
        <div className="pb-linha pb-area">
          <span className="pb-rotulo">Observações Adicionais:</span>
          <textarea className="campo pb-obs" rows={4} aria-label="Observações Adicionais" value={cab.observacoesAdicionais} onChange={set('observacoesAdicionais')} disabled={ro} />
        </div>

        <button type="button" className="link-botao pb-secao" aria-expanded={aberta.mais} onClick={() => setAberta((x) => ({ ...x, mais: !x.mais }))}>Mais Opções {aberta.mais ? '⌃' : '▾'}</button>
        {aberta.mais && (
          <div className="pb-linha pb-dupla">
            <span className="pb-rotulo">Desconto Pontualidade($):</span>
            <input className="campo pb-valor num" aria-label="Desconto Pontualidade($)" value={cab.descontoPontualidade} onChange={set('descontoPontualidade')} disabled={ro}
              title="Desconto se pagar em dia: fica guardado no pedido, não entra no Valor Total" />
            <span className="pb-rotulo">Desconto Pontualidade(%):</span>
            <input className="campo pb-valor num" aria-label="Desconto Pontualidade(%)" disabled={ro || !total}
              value={total && n(cab.descontoPontualidade) ? campo((n(cab.descontoPontualidade) / total) * 100, 0, 2) : ''}
              onChange={(e) => setCab((c) => ({ ...c, descontoPontualidade: e.target.value.trim() ? campo((n(e.target.value) / 100) * total, 2, 2) : '' }))} />
          </div>
        )}

        {/* Forma de Pagamento: só guarda e mostra; o "Gerar financeiro" segue pela condição de pagamento. */}
        <button type="button" className="link-botao pb-secao" aria-expanded={aberta.pagamento} onClick={() => setAberta((x) => ({ ...x, pagamento: !x.pagamento }))}>
          Forma de Pagamento {aberta.pagamento ? '⌃' : '▾'}
        </button>
        {aberta.pagamento && (
          <div className="pb-pagamento">
            <div className="opcoes" role="radiogroup" aria-label="Forma de Pagamento">
              {[['S', 'Simples'], ['D', 'Detalhada']].map(([v, r]) => (
                <label key={v} className="opcao">
                  <input type="radio" name="forma-modo" checked={cab.formaModo === v} disabled={ro} onChange={() => setCab((c) => ({ ...c, formaModo: v }))} /> {r}
                </label>
              ))}
            </div>
            {cab.formaModo === 'S' ? (
              <div className="pb-linha">
                <span className="pb-rotulo">Forma:</span>
                <select className="campo pb-forma" aria-label="Forma" value={cab.forma} onChange={set('forma')} disabled={ro}>
                  <option value="" />{FORMAS_PAGAMENTO.map(([v, r]) => <option key={v} value={v}>{r}</option>)}
                </select>
              </div>
            ) : (
              <>
                <div className="pb-linha">
                  <span className="pb-rotulo">Forma:</span>
                  <select className="campo pb-forma" aria-label="Forma" value={pagNovo.forma} disabled={ro} onChange={(e) => setPagNovo((x) => ({ ...x, forma: e.target.value }))}>
                    {FORMAS_PAGAMENTO.map(([v, r]) => <option key={v} value={v}>{r}</option>)}
                  </select>
                </div>
                <div className="pb-linha">
                  <span className="pb-rotulo">Banco:</span>
                  <select className="campo pb-banco" aria-label="Banco" value={pagNovo.banco} disabled={ro} onChange={(e) => setPagNovo((x) => ({ ...x, banco: e.target.value }))}>
                    <option value="" />{bancos.map((b) => <option key={b.id} value={b.id}>{b.descricao}</option>)}
                  </select>
                </div>
                <div className="pb-linha">
                  <span className="pb-rotulo">Valor:</span>
                  <input className="campo pb-valor-pag num" inputMode="decimal" aria-label="Valor" placeholder="0,00" value={pagNovo.valor} disabled={ro}
                    onChange={(e) => setPagNovo((x) => ({ ...x, valor: e.target.value }))} />
                </div>
                <div className="pb-botao"><button type="button" className="btn" disabled={ro} onClick={adicionarPag}>Adicionar</button></div>
                {pags.length > 0 && (
                  <table className="grade compacta pb-pags">
                    <thead><tr><th>Forma</th><th>Banco</th><th className="num">Valor</th>{!ro && <th />}</tr></thead>
                    <tbody>
                      {pags.map((g, k) => (
                        <tr key={k}>
                          <td>{rotuloForma(g.forma)}</td>
                          <td>{CONTAS_BANCARIAS_EXEMPLO.find((b) => String(b.id) === g.banco)?.descricao ?? ''}</td>
                          <td className="num">{moeda(n(g.valor))}</td>
                          {!ro && <td><button type="button" className="btn btn-icone" aria-label="Tirar" onClick={() => setPags((l) => l.filter((_, j) => j !== k))}><DeleteOutlineIcon /></button></td>}
                        </tr>
                      ))}
                    </tbody>
                  </table>
                )}
              </>
            )}
            <div className="pb-botao">
              <button type="button" className="btn primario" disabled title="Gerar Crédito Adiantamento: o ERP ainda não tem crédito de adiantamento de cliente">Gerar Crédito Adiantamento</button>
            </div>
          </div>
        )}

        <button type="button" className="link-botao pb-secao" aria-expanded={aberta.frete} onClick={() => setAberta((x) => ({ ...x, frete: !x.frete }))}>
          Dados do Frete e Transportador {aberta.frete ? '⌃' : '▾'}
        </button>
        {aberta.frete && (
          <div className="pb-frete">
            <div className="pb-linha">
              <span className="pb-rotulo">Tipo da Entrega:</span>
              <div className="opcoes" role="radiogroup" aria-label="Tipo da Entrega">
                {[['E', 'Entregar'], ['R', 'Retirar no Estabelecimento']].map(([v, r]) => (
                  <label key={v} className="opcao">
                    <input type="radio" name="tipo-entrega" checked={cab.tipoEntrega === v} disabled={ro} onChange={() => setCab((c) => ({ ...c, tipoEntrega: v }))} /> {r}
                  </label>
                ))}
              </div>
            </div>
            <div className="pb-linha pb-dupla">
              <span className="pb-rotulo">Transportador:</span>
              <select className="campo pb-transportador" aria-label="Transportador" value={cab.transportador} onChange={set('transportador')} disabled={ro}>
                <option value="" />{TRANSPORTADORES.map((t) => <option key={t.codigo} value={t.codigo}>{t.codigo} - {t.nome}</option>)}
              </select>
              <span className="pb-rotulo">Frete por Conta:</span>
              <select className="campo pb-frete-conta" aria-label="Frete por Conta" value={cab.modalidadeFrete} onChange={set('modalidadeFrete')} disabled={ro}>
                <option value="" />{MODALIDADES_FRETE.map(([v, r]) => <option key={v} value={v}>{r}</option>)}
              </select>
            </div>
            <div className="pb-linha pb-dupla">
              <span className="pb-rotulo">Placa:</span><input className="campo pb-curto" aria-label="Placa" value={cab.placa} onChange={set('placa')} disabled={ro} maxLength={10} />
            </div>
            <div className="pb-linha pb-dupla">
              <span className="pb-rotulo">UF:</span>
              <select className="campo pb-uf" aria-label="UF da placa" value={cab.ufPlaca} onChange={set('ufPlaca')} disabled={ro}>
                <option value="" />{UFS.map((u) => <option key={u}>{u}</option>)}
              </select>
              <span className="pb-rotulo">Expedição:</span><input className="campo pb-curto" aria-label="Expedição" value={cab.expedicao} onChange={set('expedicao')} disabled={ro} maxLength={20} />
            </div>
            <div className="pb-linha pb-dupla">
              <span className="pb-rotulo">Quantidade Volumes:</span>
              <input className="campo pb-curto num" inputMode="decimal" aria-label="Quantidade Volumes" value={cab.volumesQuantidade} onChange={set('volumesQuantidade')} disabled={ro} />
              <span className="pb-rotulo">Sequencia Entrega:</span>
              <input className="campo pb-mini num" inputMode="numeric" aria-label="Sequencia Entrega" value={cab.sequenciaEntrega} onChange={set('sequenciaEntrega')} disabled={ro} />
            </div>
            <div className="pb-linha pb-dupla">
              <span className="pb-rotulo">Numeração Volumes:</span>
              <input className="campo pb-curto" aria-label="Numeração Volumes" value={cab.volumesNumeracao} onChange={set('volumesNumeracao')} disabled={ro} maxLength={60} />
              <span className="pb-rotulo">Data Saída:</span>
              <span className="pb-saida">
                <input type="date" className="campo pb-data" aria-label="Data Saída" value={cab.dataSaida} onChange={set('dataSaida')} disabled={ro} />
                <span className="pb-rotulo">Hora Saída:</span>
                <input className="campo pb-hora" type="time" aria-label="Hora Saída" value={cab.horaSaida} onChange={set('horaSaida')} disabled={ro} />
              </span>
            </div>
            <div className="pb-linha pb-dupla">
              <span className="pb-rotulo">Espécie:</span><input className="campo pb-curto" aria-label="Espécie" value={cab.volumesEspecie} onChange={set('volumesEspecie')} disabled={ro} maxLength={60} />
            </div>
          </div>
        )}

        <button type="button" className="link-botao pb-secao" aria-expanded={aberta.arquivos} onClick={() => setAberta((x) => ({ ...x, arquivos: !x.arquivos }))}>Arquivos {aberta.arquivos ? '⌃' : '▾'}</button>
        {aberta.arquivos && <p className="muted small pb-arquivos">Arquivos do pedido ainda não existem no ERP (só nas notas e nos títulos).</p>}
        <label className="opcao pb-email" title="Enviar E-mail: o ERP ainda não envia o pedido por e-mail"><input type="checkbox" disabled /> Enviar E-mail</label>
      </div>

      {erro && <div className="mensagem erro">{erro}</div>}
      {aviso && <div className="mensagem">{aviso}</div>}
      {/* Botões na ordem do Elevor: Gravar, Novo, Excluir, Cancelar (ou Reativar), Copiar, Consultar, Imprimir, o modelo e Gerar OPs. */}
      <div className="botoes nao-imprimir pedido-botoes">
        <button className="btn primario" type="button" disabled={ro} onClick={gravar}>Gravar</button>
        <button className="btn" type="button" onClick={() => navigate('/erp/pedidos/novo')}>Novo</button>
        <button className="btn" type="button" disabled={novo} onClick={excluir}>Excluir</button>
        {!cancelado && <button className="btn" type="button" disabled={novo} onClick={cancelar} title="Cancelar o pedido (pede o motivo)">Cancelar</button>}
        {cancelado && <button className="btn" type="button" onClick={() => avisar('Demonstração: nada foi reativado.')}>Reativar</button>}
        <button className="btn" type="button" disabled={novo} title="Copiar: pedido novo com o mesmo cabeçalho e itens"
          onClick={() => navigate('/erp/pedidos/novo', { state: { copia: p?.numero } })}>Copiar ▾</button>
        <button className="btn" type="button" onClick={() => navigate('/erp/pedidos')}>Consultar</button>
        <button className="btn" type="button" disabled={novo} onClick={() => window.print()} title="Imprimir o pedido">Imprimir ▾</button>
        <select className="campo pedido-modelo" aria-label="Modelo de impressão" disabled={novo} title="Modelo de impressão: no ERP só o modelo padrão"><option>Pedido</option></select>
        {!novo && <button className="btn" type="button" disabled={ro} onClick={gerarOps}>Gerar OPs</button>}
      </div>

      {p && (
        <>
          <div className="secao-titulo">Ordens de produção</div>
          {opsDoPedido(p.numero).length === 0 ? <p className="muted">Nenhuma OP ligada a este pedido.</p> : (
            <table className="grade compacta">
              <thead><tr><th className="num">Número</th><th>Abertura</th><th>Fechamento</th><th>Produto</th><th className="num">Quantidade</th><th>Status</th></tr></thead>
              <tbody>
                {opsDoPedido(p.numero).map((o) => (
                  <tr key={o.numero}>
                    <td className="num"><Link className="linha-link" to={`/erp/producoes/${o.numero}`}>{o.numero}</Link></td>
                    <td>{data(o.abertura)}</td><td>{data(o.fechamento)}</td><td>{produtoExemplo(o.produto)?.descricao}</td><td className="num">{num(o.quantidade)}</td>
                    <td>{o.situacao === 'cancelada' ? <span className="etiqueta erro">cancelada</span> : statusProducao(o.status)?.descricao}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          )}
          <div className="secao-titulo">Expedições</div>
          {expedicoesDoPedido(p.numero).length === 0 ? <p className="muted">Nenhuma expedição deste pedido.</p> : (
            <table className="grade compacta">
              <thead><tr><th className="num">Número</th><th>Data</th><th>Status</th><th>Transportador</th><th>Placa</th><th className="num">Itens</th><th className="num">Quantidade</th></tr></thead>
              <tbody>
                {expedicoesDoPedido(p.numero).map((x) => {
                  const doPedido = x.itens.filter((i) => i.pedido === p.numero);
                  return (
                    <tr key={x.numero}>
                      <td className="num"><Link className="linha-link" to={`/erp/expedicoes/${x.numero}`}>{x.numero}</Link></td>
                      <td>{data(x.data)}</td><td>{x.status === 'aberta' ? 'Aberto' : 'Finalizado'}</td>
                      <td>{TRANSPORTADORES.find((t) => t.codigo === x.transportador)?.nome ?? ''}</td><td>{x.placa}</td>
                      <td className="num">{doPedido.length}</td><td className="num">{num(doPedido.reduce((s, i) => s + i.quantidade, 0))}</td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          )}
          {p.notas.length > 0 && <p className="muted">Notas ligadas ao pedido: {p.notas.join(', ')}.</p>}
          <div className="secao-titulo">Financeiro do pedido</div>
          <p className="muted">
            Nenhum título gerado para este pedido. {total > 0.005 && <>Falta gerar <b>{moeda(total)}</b> de {moeda(total)}. </>}
            {total > 0.005 && !cancelado && (
              <button className="btn" type="button"
                onClick={() => avisar(`Demonstração: nenhum título foi gerado. No ERP, o pedido geraria títulos ${compra ? 'a pagar' : 'a receber'} pela condição de pagamento.`)}>
                Gerar financeiro
              </button>
            )}
          </p>
        </>
      )}
    </div>
  );
}

export default function ErpPedidoPage() {
  const { numero = 'novo' } = useParams();
  const navigate = useNavigate();
  const copia = (useLocation().state as { copia?: number } | null)?.copia;
  const pedido = numero === 'novo' ? null : pedidoExemplo(numero);
  if (numero !== 'novo' && !pedido) {
    return (
      <div className="erp-elevor">
        <div className="mensagem">Pedido não encontrado.</div>
        <div className="botoes"><button className="btn" type="button" onClick={() => navigate('/erp/pedidos')}>Consultar</button></div>
      </div>
    );
  }
  const copiaDe = numero === 'novo' && copia ? pedidoExemplo(copia) : null;
  // key: trocar de pedido (ou Novo, ou Copiar) recomeça a ficha.
  return <Ficha key={`${numero}-${copia ?? ''}`} pedido={pedido} copiaDe={copiaDe} />;
}
