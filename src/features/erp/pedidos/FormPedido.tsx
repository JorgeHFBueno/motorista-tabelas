import { Fragment, useEffect, useMemo, useState, type ReactNode } from 'react';
import { useNavigate } from 'react-router-dom';
import AddIcon from '@mui/icons-material/Add';
import ChevronRightIcon from '@mui/icons-material/ChevronRight';
import DeleteOutlineIcon from '@mui/icons-material/DeleteOutline';
import ExpandMoreIcon from '@mui/icons-material/ExpandMore';
import { useTituloPagina } from '../../../components/cabecalhoPagina';
import '../erpElevor.css';
import CampoProduto from '../CampoProduto';
import { mensagemDoErro, useCatalogos } from '../cadastros/catalogosErp';
import { moeda, num } from '../estoques/estoquesExemplo';
import { AVISO_GRAVA, useIndiceErp, usePesquisa, usePessoasPorCodigo, usePosicaoEstoque, useProdutosPorCodigo } from '../leituraErp';
import CampoPessoa from '../notas/CampoPessoa';
import { codigoDaPessoa, FORMAS_NOTA_ELEVOR, FRETES_NFE } from '../notas/notasRegras';
import { UFS } from '../pessoas/pessoasExemplo';
import { produtoDigitado } from '../produtos/produtosRegras';
import { gravarPedido } from './pedidoGravacao';
import { statusEmOrdem, TIPOS_ENTREGA, type EntradaPedido, type PedidoErp } from './pedidosErp';
import {
  doCampo, formDoPedido, formVazio, novaChave, paraCampo, paraGravar, totaisDoForm, totalDoItem, type CabecalhoForm, type FaseForm, type ItemForm, type PagamentoForm,
} from './pedidosForm';
import { lerReservado } from './pedidosLeitura';

// O formulário do pedido (CD_Pedidos, "Novo Pedido" do Elevor), com dados reais: o novo, a cópia e a alteração. Cabeçalho em duas colunas, a
// linha de inclusão com Estoque e Disponível, a grade dos itens com as fases da obra e a parte de baixo na ordem do Elevor. Grava pela Function
// erpPedidoGravar; o status de um pedido que existe muda na ficha (ErpPedidoFicha.tsx). The Manuscript, 01_FIRESTORE/COLECOES/erp-comercial.md.

const CATALOGOS = ['empresas', 'vendedores', 'naturezas-operacao', 'status-pedido', 'centros-custo', 'subcentros-custo', 'condicoes-pagamento', 'contas-bancarias', 'fases-obra'];
const FORMAS = ['1', '2', '3', '4', '5'];
const COLUNAS_FASE = [['pavimento', 'Pavimento'], ['fase', 'Fase'], ['subfase', 'SubFase']] as const;
const ENTRADA = { produto: '', quantidade: '', valorUnitario: '', desconto: '', dataEntrega: '' };
const PAGAMENTO = { forma: '1', vencimento: '', banco: '', condicao: '', observacao: '', valor: '' };
type Opcao = { codigo: string; nome: string };

const Linha2 = ({ rotulo, children }: { rotulo: string; children: ReactNode }) => (
  <div className="form-linha"><div className="form-rotulo">{rotulo}</div><div className="form-controle">{children}</div></div>
);
/** Uma escolha de catálogo; o código que saiu do catálogo (ou foi desativado) continua escolhido. */
function Escolha({ rotulo, valor, opcoes, onChange, classe, vazio = true }: { rotulo: string; valor: string; opcoes: Opcao[]; onChange: (v: string) => void; classe: string; vazio?: boolean }) {
  return (
    <select className={`campo ${classe}`} aria-label={rotulo} value={valor} onChange={(e) => onChange(e.target.value)}>
      {(vazio || !valor) && <option value="" />}
      {valor && !opcoes.some((o) => o.codigo === valor) && <option value={valor}>{valor}</option>}
      {opcoes.map((o) => <option key={o.codigo} value={o.codigo}>{o.nome}</option>)}
    </select>
  );
}

export default function FormPedido({ pedido: p, copiaDe, aoGravar, aoCancelar }: { pedido: PedidoErp | null; copiaDe?: PedidoErp | null; aoGravar?: () => void; aoCancelar?: () => void }) {
  const navigate = useNavigate();
  useTituloPagina(p ? `Alterar Pedido ${p.numero || p.codigo}` : 'Novo Pedido');
  const cat = useCatalogos(CATALOGOS);
  const { pessoas } = usePessoasPorCodigo();
  const { produtos } = useProdutosPorCodigo();
  const { posicao } = usePosicaoEstoque();
  const pedidos = useIndiceErp<EntradaPedido>('pedidos');
  const [f, setF] = useState(() => (p ? formDoPedido(p) : copiaDe ? formDoPedido(copiaDe, true) : formVazio('', '')));
  const [entrada, setEntrada] = useState(ENTRADA);
  const [pagamento, setPagamento] = useState(PAGAMENTO);
  const [aberta, setAberta] = useState({ mais: false, pagamento: true, frete: true });
  const [erro, setErro] = useState('');
  const [gravando, setGravando] = useState(false);
  const { cab, itens, pagamentos } = f;
  const mudar = (x: Partial<CabecalhoForm>) => setF((a) => ({ ...a, cab: { ...a.cab, ...x } }));
  const set = (k: keyof CabecalhoForm) => (e: { target: { value: string } }) => mudar({ [k]: e.target.value });
  const escolher = (k: keyof CabecalhoForm) => (v: string) => mudar({ [k]: v });
  const mudarItem = (chave: string, x: Partial<ItemForm>) => setF((a) => ({ ...a, itens: a.itens.map((i) => (i.chave === chave ? { ...i, ...x } : i)) }));
  const mudarPagamento = (chave: string, x: Partial<PagamentoForm>) => setF((a) => ({ ...a, pagamentos: a.pagamentos.map((g) => (g.chave === chave ? { ...g, ...x } : g)) }));

  const o = useMemo(() => {
    const itensDe = (n: string) => cat[n] ?? [];
    const lista = (n: string, ativo: (i: Record<string, string>) => boolean = () => true): Opcao[] =>
      itensDe(n).filter(ativo).map((i) => ({ codigo: i.codigo, nome: i.descricao || i.nome || i.codigo })).sort((a, b) => a.nome.localeCompare(b.nome, 'pt-BR', { numeric: true }));
    return {
      empresas: lista('empresas'), vendedores: lista('vendedores', (v) => v.ativo === '1' || v.ativo === 'true'), naturezas: lista('naturezas-operacao'), centros: lista('centros-custo', (c) => c.situacao !== '1'),
      condicoes: lista('condicoes-pagamento', (c) => c.ativo === '1'), contas: lista('contas-bancarias', (c) => c.ativo === '1'),
      status: statusEmOrdem(itensDe('status-pedido')).map((s) => ({ codigo: s.codigo, nome: s.descricao })),
      fases: lista('fases-obra'),
    };
  }, [cat]);
  const obras = useMemo(() => {
    const centro = cat['centros-custo']?.find((c) => c.codigo === cab.centro);
    const partes = (t: string | undefined) => (t ?? '').split(',').filter(Boolean);
    const fora = new Set(partes(centro?.subcentrosDesativados));
    const nomes = new Map((cat['subcentros-custo'] ?? []).map((s) => [s.codigo, s.descricao]));
    return partes(centro?.subcentros).filter((c) => !fora.has(c)).map((c) => ({ codigo: c, nome: nomes.get(c) ?? c })).sort((a, b) => a.nome.localeCompare(b.nome, 'pt-BR', { numeric: true }));
  }, [cat, cab.centro]);
  const transportadores = useMemo(() => [...pessoas.values()].filter((x) => x.transportador && x.ativo).map((x) => ({ codigo: x.codigo, nome: `${x.codigo} - ${x.nome}` }))
    .sort((a, b) => a.nome.localeCompare(b.nome, 'pt-BR', { numeric: true })), [pessoas]);

  // O pedido novo abre na primeira empresa e no status Aberto, quando os catálogos chegam.
  const empresa = cab.empresa || (p ? '' : o.empresas.find((e) => e.codigo === '1')?.codigo ?? o.empresas[0]?.codigo ?? '');
  const status = cab.status || (p ? '' : o.status.find((s) => /aberto/i.test(s.nome))?.codigo ?? o.status[0]?.codigo ?? '');
  const compra = cab.tipo === 'C';
  const quem = compra ? 'Fornecedor' : 'Cliente';
  const pessoa = pessoas.get(codigoDaPessoa(cab.cliente));
  const totais = totaisDoForm(f);
  const produto = produtoDigitado(entrada.produto, produtos);

  // Disponível: o estoque próprio da empresa menos o que falta entregar nos outros pedidos de venda que o reservam.
  const { resultado: reserva, pesquisar } = usePesquisa(lerReservado);
  const quemReserva = useMemo(() => {
    const reserva = new Set((cat['status-pedido'] ?? []).filter((s) => ['1', 'true'].includes(s.atualizaDisponivel)).map((s) => s.codigo));
    return produto ? pedidos.itens.filter((x) => x.tipo === 'V' && x.situacao === 'normal' && x.pendente > 0 && x.empresa === empresa && x.codigo !== p?.codigo && reserva.has(x.status)
      && x.produtos.includes(produto.codigo)).map((x) => x.codigo).join(',') : '';
  }, [cat, pedidos.itens, produto, empresa, p]);
  useEffect(() => { if (produto) pesquisar({ produto: produto.codigo, pedidos: quemReserva }); }, [produto, quemReserva, pesquisar]);
  const estoque = produto ? posicao.find((x) => x.produto === produto.codigo && x.empresa === empresa && x.tipo === '1')?.saldo ?? 0 : null;
  const disponivel = estoque !== null && reserva?.produto === produto?.codigo ? estoque - (reserva?.quantidade ?? 0) : null;

  const adicionar = () => {
    if (!produto) { setErro('Escolha o produto da lista ou digite o código.'); return; }
    if (!(doCampo(entrada.quantidade) > 0)) { setErro('Informe a quantidade.'); return; }
    setErro('');
    setF((a) => ({ ...a, itens: [...a.itens, { chave: novaChave(), entregue: 0, observacao: '', formulacao: '', fases: [], ...entrada, produto: produto.codigo }] }));
    setEntrada(ENTRADA);
  };
  const adicionarPagamento = () => {
    const falta = totais.total - totais.pagamentos;
    const valor = doCampo(pagamento.valor) > 0 ? pagamento.valor : falta > 0.005 ? paraCampo(falta, 2) : '';
    if (!valor) { setErro('Forma de Pagamento: informe o valor.'); return; }
    setErro('');
    setF((a) => ({ ...a, pagamentos: [...a.pagamentos, { chave: novaChave(), presa: false, ...pagamento, valor }] }));
    setPagamento((x) => ({ ...x, valor: '', vencimento: '' }));
  };
  const gravar = async () => {
    const dados = paraGravar({ ...f, cab: { ...cab, empresa, status } }, p?.codigo);
    if (typeof dados === 'string') { setErro(dados); return; }
    if (cab.cliente.trim() && !codigoDaPessoa(cab.cliente)) { setErro(`Escolha o ${quem.toLowerCase()} da lista ou digite o código.`); return; }
    setErro(''); setGravando(true);
    try {
      const { codigo } = await gravarPedido(dados);
      if (p) aoGravar?.(); else navigate(`/erp/pedidos/${codigo}`, { replace: true });
    } catch (e) { setErro(mensagemDoErro(e)); setGravando(false); }
  };

  const texto = (k: keyof CabecalhoForm, rotulo: string, classe: string, extra: object = {}) => <input className={`campo ${classe}`} aria-label={rotulo} value={cab[k]} onChange={set(k)} {...extra} />;
  const numero = (k: keyof CabecalhoForm, rotulo: string, classe = 'pb-valor num') => texto(k, rotulo, classe, { inputMode: 'decimal' });
  const secao = (k: keyof typeof aberta, rotulo: string) => (
    <button type="button" className="link-botao pb-secao" aria-expanded={aberta[k]} onClick={() => setAberta((x) => ({ ...x, [k]: !x[k] }))}>{rotulo} {aberta[k] ? '⌃' : '▾'}</button>
  );
  const formas = (atual: string): Opcao[] => [...FORMAS, ...(FORMAS.includes(atual) ? [] : [atual])].map((x) => ({ codigo: x, nome: FORMAS_NOTA_ELEVOR[x] ?? x }));

  const fasesDoItem = (i: ItemForm) => {
    const mudarFase = (k: number, x: Partial<FaseForm>) => mudarItem(i.chave, { fases: i.fases.map((y, j) => (j === k ? { ...y, ...x } : y)) });
    // Os 821 pedidos do Elevor só usam a Fase, com o catálogo inteiro (que lá está todo no tipo 1). Pavimento e SubFase aparecem se o item tiver.
    const colunas = COLUNAS_FASE.filter(([campo]) => campo === 'fase' || i.fases.some((x) => x[campo])).map(([campo, rotulo]) => ({ campo, rotulo }));
    return (
      <>
        <table className="grade compacta fases">
          <thead><tr>{colunas.map((c) => <th key={c.campo}>{c.rotulo}</th>)}<th className="num">Quantidade</th><th /></tr></thead>
          <tbody>
            {i.fases.map((x, k) => (
              <tr key={k}>
                {colunas.map((c) => <td key={c.campo}><Escolha rotulo={c.rotulo} classe="cheio" valor={x[c.campo]} opcoes={o.fases} onChange={(v) => mudarFase(k, { [c.campo]: v })} /></td>)}
                <td className="num"><input className="campo mini num" inputMode="decimal" aria-label="Quantidade da fase" value={x.quantidade} onChange={(e) => mudarFase(k, { quantidade: e.target.value })} /></td>
                <td><button type="button" className="btn btn-icone" aria-label="Tirar a fase" disabled={x.entregue > 0} onClick={() => mudarItem(i.chave, { fases: i.fases.filter((_, j) => j !== k) })}><DeleteOutlineIcon /></button></td>
              </tr>
            ))}
            {!i.fases.length && <tr><td colSpan={colunas.length + 2} className="muted">Sem divisão por fase da obra.</td></tr>}
          </tbody>
        </table>
        <button type="button" className="btn" onClick={() => mudarItem(i.chave, { fases: [...i.fases, { pavimento: '', fase: '', subfase: '', quantidade: i.fases.length ? '' : i.quantidade, entregue: 0 }] })}><AddIcon /> Fase</button>
        <span className="muted small"> As fases somam {num(i.fases.reduce((s, x) => s + (doCampo(x.quantidade) || 0), 0))} de {num(doCampo(i.quantidade) || 0)}.</span>
        <div className="form-linha">
          <div className="form-rotulo">Observação do item:</div>
          <div className="form-controle"><input className="campo cheio" aria-label="Observação do item" maxLength={2000} value={i.observacao} onChange={(e) => mudarItem(i.chave, { observacao: e.target.value })} /></div>
        </div>
      </>
    );
  };

  return (
    <div className="erp-elevor">
      <div className="erp-aviso">{AVISO_GRAVA}</div>
      {copiaDe && <div className="mensagem">Cópia do pedido {copiaDe.numero || copiaDe.codigo}: confira e grave.</div>}
      <div className="duas-colunas ficha-pedido">
        <div className="form rotulos-normais">
          <Linha2 rotulo="Empresa:"><Escolha rotulo="Empresa" classe="medio" vazio={false} valor={empresa} opcoes={o.empresas} onChange={escolher('empresa')} /></Linha2>
          <Linha2 rotulo="Número:">
            <input className="campo pedido-numero" aria-label="Número" value={p?.numero ?? '(ao gravar)'} readOnly />
            <span className="rotulo-inline">Número Origem:</span>{texto('numeroOrigem', 'Número Origem', 'curto', { maxLength: 60, title: 'Número de origem (proposta, ordem de compra do cliente)' })}
          </Linha2>
          <Linha2 rotulo="Data:"><input type="date" className="campo curto" aria-label="Data" value={cab.data} onChange={set('data')} /></Linha2>
          <Linha2 rotulo={`${quem}:`}><CampoPessoa rotulo={quem} valor={cab.cliente} onChange={escolher('cliente')} pessoas={pessoas} /></Linha2>
          {pessoa && <Linha2 rotulo=""><span className="muted small">{[pessoa.nome, pessoa.cidade && `${pessoa.cidade} - ${pessoa.uf}`].filter(Boolean).join(' · ')}</span></Linha2>}
          {cab.consumidorFinal && <Linha2 rotulo="Consumidor Final:">{texto('consumidorFinal', 'Consumidor Final', 'cheio', { maxLength: 200 })}</Linha2>}
          <Linha2 rotulo="Natureza de Operação:"><Escolha rotulo="Natureza de Operação" classe="pedido-natureza" valor={cab.natureza} opcoes={o.naturezas} onChange={escolher('natureza')} /></Linha2>
          <Linha2 rotulo="Vendedor:"><Escolha rotulo="Vendedor" classe="medio" valor={cab.vendedor} opcoes={o.vendedores} onChange={escolher('vendedor')} /></Linha2>
        </div>
        <div className="form rotulos-normais">
          <Linha2 rotulo="Tipo:">
            {p ? <input className="campo curto destaque" aria-label="Tipo" readOnly value={compra ? 'Compra' : 'Venda'} /> : (
              <div className="opcoes" role="radiogroup" aria-label="Tipo">
                {[['C', 'Compra'], ['V', 'Venda']].map(([v, r]) => (
                  <label key={v} className="opcao"><input type="radio" name="tipo-pedido" checked={cab.tipo === v} onChange={() => mudar({ tipo: v, cliente: '' })} /> {r}</label>
                ))}
              </div>
            )}
          </Linha2>
          <Linha2 rotulo="Status:">
            {p ? <input className="campo destaque status-grande" aria-label="Status" readOnly title="O status muda na ficha do pedido" value={o.status.find((s) => s.codigo === status)?.nome ?? status} />
              : <Escolha rotulo="Status" classe="destaque status-grande" vazio={false} valor={status} opcoes={o.status} onChange={escolher('status')} />}
          </Linha2>
          <Linha2 rotulo="Data Entrega Global:"><input type="date" className="campo curto" aria-label="Data Entrega Global" value={cab.dataEntrega} onChange={set('dataEntrega')} /></Linha2>
          <Linha2 rotulo="Centro de Custo:"><Escolha rotulo="Centro de Custo" classe="pedido-centro" valor={cab.centro} opcoes={o.centros} onChange={(v) => mudar({ centro: v, subcentro: '' })} /></Linha2>
          {(obras.length > 0 || cab.subcentro) && (
            <Linha2 rotulo="Obra (subcentro):"><Escolha rotulo="Obra (subcentro)" classe="pedido-centro" valor={cab.subcentro} opcoes={obras} onChange={escolher('subcentro')} /></Linha2>
          )}
        </div>
      </div>

      <div className="secao-titulo">Produtos</div>
      <div className="linha-entrada com-rotulos">
        <label className="entrada-produto"><span className="rotulo-coluna">Código / Descrição</span>
          <CampoProduto id="pedido-produto" valor={entrada.produto} onChange={(v) => setEntrada((x) => ({ ...x, produto: v }))} produtos={produtos} />
        </label>
        {([['quantidade', 'Quantidade', 'mini'], ['valorUnitario', 'Valor Uni.', 'curto'], ['desconto', 'Desconto ($)', 'mini']] as const).map(([k, r, c]) => (
          <label key={k}><span className="rotulo-coluna">{r}</span>
            <input className={`campo ${c}`} inputMode="decimal" aria-label={r} value={entrada[k]} onChange={(e) => setEntrada((x) => ({ ...x, [k]: e.target.value }))} />
          </label>
        ))}
        <label><span className="rotulo-coluna">Data Entrega</span>
          <input type="date" className="campo" aria-label="Data Entrega" title="Data de entrega do item" value={entrada.dataEntrega} onChange={(e) => setEntrada((x) => ({ ...x, dataEntrega: e.target.value }))} />
        </label>
        <button type="button" className="btn primario" onClick={adicionar}>Adicionar</button>
      </div>
      <div className="pedido-saldo">
        <div><span>Estoque:</span> <b>{estoque === null ? '' : num(estoque)}</b></div>
        <div title="O estoque próprio da empresa menos o que falta entregar nos outros pedidos de venda"><span>Disponível:</span> <b>{disponivel === null ? '' : num(disponivel)}</b></div>
        <div className="pedido-saldo-un"><span>Unidade:</span> <b>{produto?.unidade ?? ''}</b></div>
      </div>
      <div className="pedido-rolagem">
        <table className="grade compacta itens-pedido">
          <thead>
            <tr>
              <th /><th className="num">Item</th><th className="num">Código</th><th>Descrição</th><th className="num">Quantidade</th><th className="num">Entregue</th><th>UN</th><th className="num">Valor Uni.</th>
              <th className="num">Desc.</th><th className="num">Total</th><th>Entrega</th><th />
            </tr>
          </thead>
          <tbody>
            {itens.map((i, n) => {
              const r = `Item ${i.item ?? n + 1}`;
              const campo = (k: 'quantidade' | 'valorUnitario' | 'desconto', nome: string, classe: string) => (
                <input className={`campo ${classe} num`} inputMode="decimal" aria-label={`${r} ${nome}`} value={i[k]} onChange={(e) => mudarItem(i.chave, { [k]: e.target.value })} />
              );
              return (
                <Fragment key={i.chave}>
                  <tr>
                    <td>
                      <button type="button" className="btn-arvore" title="Fases da obra e observação" aria-label="Fases da obra" aria-expanded={!!i.aberto} onClick={() => mudarItem(i.chave, { aberto: !i.aberto })}>
                        {i.aberto ? <ExpandMoreIcon /> : <ChevronRightIcon />}
                      </button>
                      {i.fases.length ? <span className="muted small">{i.fases.length} fase{i.fases.length > 1 ? 's' : ''}</span> : null}
                    </td>
                    <td className="num">{i.item ?? '—'}</td><td className="num">{i.produto}</td><td>{produtos.get(i.produto)?.descricao ?? ''}</td>
                    <td className="num">{campo('quantidade', 'quantidade', 'mini')}</td><td className="num">{num(i.entregue)}</td><td>{produtos.get(i.produto)?.unidade ?? ''}</td>
                    <td className="num">{campo('valorUnitario', 'valor unitário', 'curto')}</td><td className="num">{campo('desconto', 'desconto', 'mini')}</td><td className="num">{moeda(totalDoItem(i))}</td>
                    <td><input type="date" className="campo" aria-label={`${r} data de entrega`} value={i.dataEntrega} onChange={(e) => mudarItem(i.chave, { dataEntrega: e.target.value })} /></td>
                    <td>
                      <button type="button" className="btn btn-icone" title="Tirar do pedido" aria-label={`Tirar o ${r.toLowerCase()}`} disabled={i.entregue > 0}
                        onClick={() => setF((a) => ({ ...a, itens: a.itens.filter((x) => x.chave !== i.chave) }))}><DeleteOutlineIcon /></button>
                    </td>
                  </tr>
                  {i.aberto && <tr className="linha-detalhe"><td /><td colSpan={11}>{fasesDoItem(i)}</td></tr>}
                </Fragment>
              );
            })}
            {!itens.length && <tr><td colSpan={12} className="vazio">Escolha o produto acima e clique em Adicionar.</td></tr>}
          </tbody>
        </table>
      </div>

      <div className="pedido-baixo">
        <div className="pb-linha pb-dupla">
          <span className="pb-rotulo">Desconto ($):</span>{numero('desconto', 'Desconto ($)')}
          <span className="pb-rotulo">Desconto (%):</span>
          <input className="campo pb-valor num" aria-label="Desconto (%)" inputMode="decimal" readOnly value={totais.produtos && doCampo(cab.desconto) ? paraCampo((doCampo(cab.desconto) / totais.produtos) * 100, 2) : ''} />
        </div>
        <div className="pb-linha pb-dupla">
          <span className="pb-rotulo">Acréscimo:</span>{numero('acrescimo', 'Acréscimo')}
          <span className="pb-rotulo">Valor Frete:</span>{numero('frete', 'Valor Frete')}
          <span className="pb-total" title={`Valor Produtos: ${moeda(totais.produtos)}`}>Valor Total: <b className="valor-grande">{moeda(totais.total) || '0,00'}</b></span>
        </div>
        {([['observacoes', 'Observações'], ['observacoesAdicionais', 'Observações Adicionais']] as const).map(([k, r]) => (
          <div key={k} className="pb-linha pb-area"><span className="pb-rotulo">{r}:</span><textarea className="campo pb-obs" rows={4} maxLength={4000} aria-label={r} value={cab[k]} onChange={set(k)} /></div>
        ))}

        {secao('mais', 'Mais Opções')}
        {aberta.mais && (
          <div className="pb-linha pb-dupla" title="Desconto se pagar em dia: fica guardado no pedido, não entra no Valor Total">
            <span className="pb-rotulo">Desconto Pontualidade($):</span>{numero('descontoPontualidade', 'Desconto Pontualidade($)')}
          </div>
        )}

        {secao('pagamento', 'Forma de Pagamento')}
        {aberta.pagamento && (
          <div className="pb-pagamento">
            <div className="pb-linha"><span className="pb-rotulo">Condição do pedido:</span><Escolha rotulo="Condição do pedido" classe="pb-banco" valor={cab.condicao} opcoes={o.condicoes} onChange={escolher('condicao')} /></div>
            <div className="pb-linha"><span className="pb-rotulo">Forma do pedido:</span><Escolha rotulo="Forma do pedido" classe="pb-forma" valor={cab.forma} opcoes={formas(cab.forma || '1')} onChange={escolher('forma')} /></div>
            <table className="grade compacta pb-pags">
              <thead><tr><th>Forma</th><th>Vencimento</th><th>Banco</th><th className="num">Valor</th><th /></tr></thead>
              <tbody>
                {pagamentos.map((g, k) => (
                  <tr key={g.chave}>
                    <td>{g.presa ? FORMAS_NOTA_ELEVOR[g.forma] ?? g.forma : <Escolha rotulo={`Forma ${k + 1}`} classe="cheio" vazio={false} valor={g.forma} opcoes={formas(g.forma)} onChange={(v) => mudarPagamento(g.chave, { forma: v })} />}</td>
                    <td><input type="date" className="campo" aria-label={`Vencimento ${k + 1}`} value={g.vencimento} onChange={(e) => mudarPagamento(g.chave, { vencimento: e.target.value })} /></td>
                    <td><Escolha rotulo={`Banco ${k + 1}`} classe="cheio" valor={g.banco} opcoes={o.contas} onChange={(v) => mudarPagamento(g.chave, { banco: v })} /></td>
                    <td className="num">{g.presa ? g.valor : <input className="campo mini num" inputMode="decimal" aria-label={`Valor ${k + 1}`} value={g.valor} onChange={(e) => mudarPagamento(g.chave, { valor: e.target.value })} />}</td>
                    <td><button type="button" className="btn btn-icone" aria-label={`Tirar a forma ${k + 1}`} disabled={g.presa} title={g.presa ? 'Ligada a um título' : undefined}
                      onClick={() => setF((a) => ({ ...a, pagamentos: a.pagamentos.filter((x) => x.chave !== g.chave) }))}><DeleteOutlineIcon /></button></td>
                  </tr>
                ))}
                <tr>
                  <td><Escolha rotulo="Forma nova" classe="cheio" vazio={false} valor={pagamento.forma} opcoes={formas('1')} onChange={(v) => setPagamento((x) => ({ ...x, forma: v }))} /></td>
                  <td><input type="date" className="campo" aria-label="Vencimento novo" value={pagamento.vencimento} onChange={(e) => setPagamento((x) => ({ ...x, vencimento: e.target.value }))} /></td>
                  <td><Escolha rotulo="Banco novo" classe="cheio" valor={pagamento.banco} opcoes={o.contas} onChange={(v) => setPagamento((x) => ({ ...x, banco: v }))} /></td>
                  <td className="num"><input className="campo mini num" inputMode="decimal" aria-label="Valor novo" placeholder="o que falta" value={pagamento.valor} onChange={(e) => setPagamento((x) => ({ ...x, valor: e.target.value }))} /></td>
                  <td><button type="button" className="btn" onClick={adicionarPagamento}>Adicionar</button></td>
                </tr>
              </tbody>
            </table>
            {pagamentos.length > 0 && Math.abs(totais.total - totais.pagamentos) > 0.005 && (
              <p className="muted small">As formas somam {moeda(totais.pagamentos)} e o pedido, {moeda(totais.total)}.</p>
            )}
          </div>
        )}

        {secao('frete', 'Dados do Frete e Transportador')}
        {aberta.frete && (
          <div className="pb-frete">
            <div className="pb-linha">
              <span className="pb-rotulo">Tipo da Entrega:</span>
              <div className="opcoes" role="radiogroup" aria-label="Tipo da Entrega">
                {Object.entries(TIPOS_ENTREGA).map(([v, r]) => (
                  <label key={v} className="opcao"><input type="radio" name="tipo-entrega" checked={cab.tipoEntrega === v} onChange={() => mudar({ tipoEntrega: v })} /> {r}</label>
                ))}
              </div>
            </div>
            <div className="pb-linha pb-dupla">
              <span className="pb-rotulo">Transportador:</span><Escolha rotulo="Transportador" classe="pb-transportador" valor={cab.transportador} opcoes={transportadores} onChange={escolher('transportador')} />
              <span className="pb-rotulo">Frete por Conta:</span>
              <Escolha rotulo="Frete por Conta" classe="pb-frete-conta" valor={cab.modalidadeFrete} opcoes={Object.entries(FRETES_NFE).map(([c, nome]) => ({ codigo: c, nome }))} onChange={escolher('modalidadeFrete')} />
            </div>
            <div className="pb-linha pb-dupla">
              <span className="pb-rotulo">Placa:</span>{texto('placa', 'Placa', 'pb-curto', { maxLength: 10 })}
              <span className="pb-rotulo">UF:</span><Escolha rotulo="UF da placa" classe="pb-uf" valor={cab.ufPlaca} opcoes={UFS.map((u) => ({ codigo: u, nome: u }))} onChange={escolher('ufPlaca')} />
            </div>
            <div className="pb-linha pb-dupla">
              <span className="pb-rotulo">Quantidade Volumes:</span>{numero('volumesQuantidade', 'Quantidade Volumes', 'pb-curto num')}
              <span className="pb-rotulo">Sequencia Entrega:</span>{numero('sequenciaEntrega', 'Sequencia Entrega', 'pb-mini num')}
            </div>
            <div className="pb-linha pb-dupla">
              <span className="pb-rotulo">Numeração Volumes:</span>{texto('volumesNumeracao', 'Numeração Volumes', 'pb-curto', { maxLength: 60 })}
              <span className="pb-rotulo">Data Saída:</span>
              <span className="pb-saida">
                <input type="date" className="campo pb-data" aria-label="Data Saída" value={cab.dataSaida} onChange={set('dataSaida')} />
                <span className="pb-rotulo">Hora Saída:</span><input className="campo pb-hora" type="time" aria-label="Hora Saída" value={cab.horaSaida.slice(0, 5)} onChange={set('horaSaida')} />
              </span>
            </div>
            <div className="pb-linha pb-dupla"><span className="pb-rotulo">Espécie:</span>{texto('volumesEspecie', 'Espécie', 'pb-curto', { maxLength: 60 })}</div>
          </div>
        )}
      </div>

      {erro && <div className="mensagem erro">{erro}</div>}
      <div className="botoes nao-imprimir pedido-botoes">
        <button className="btn primario" type="button" disabled={gravando || !itens.length} onClick={() => void gravar()}>{gravando ? 'Gravando…' : 'Gravar'}</button>
        <button className="btn" type="button" disabled={gravando} onClick={() => (aoCancelar ? aoCancelar() : navigate('/erp/pedidos'))}>{p ? 'Desistir' : 'Consultar'}</button>
      </div>
    </div>
  );
}
