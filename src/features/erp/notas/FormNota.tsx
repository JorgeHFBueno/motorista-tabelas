import { useEffect, useMemo, useState, type ReactNode } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import DeleteOutlineIcon from '@mui/icons-material/DeleteOutline';
import FileUploadOutlinedIcon from '@mui/icons-material/FileUploadOutlined';
import '../erpElevor.css';
import CampoProduto from '../CampoProduto';
import { mensagemDoErro, useCatalogos } from '../cadastros/catalogosErp';
import { data, moeda, num } from '../estoques/estoquesExemplo';
import type { ContagemErp } from '../estoques/estoquesRegras';
import { AVISO_GRAVA, lerDocumentoErp, useIndiceErp, usePessoasPorCodigo, usePosicaoEstoque, useProdutosPorCodigo } from '../leituraErp';
import Escolha, { type Opcao } from '../pedidos/Escolha';
import { doNumero, type EntradaPedido, type ExpedicaoErp, type PedidoErp } from '../pedidos/pedidosErp';
import { doCampo, paraCampo } from '../pedidos/pedidosForm';
import { lerPorCodigos } from '../pedidos/pedidosLeitura';
import { UFS } from '../pessoas/pessoasExemplo';
import { produtoDigitado, TIPOS_ESTOQUE } from '../produtos/produtosRegras';
import CampoPessoa from './CampoPessoa';
import { gravarNota, lerProdutosDoFornecedor } from './notaGravacao';
import {
  cfopDoItem, comNatureza, efeitoNoEstoque, ehGerencialPropria, fatorSuspeito, formasDaNatureza, formDaExpedicao, formDaNota, formDasContagens, formDoPedido, formDoXml, formNotaVazio, geraTitulos, ligarItens,
  notaParaGravar, novaForma, novoItem, novoRateio, quantidadeDoItem, RETENCOES, totaisDaNota, totalDoItemNota, type CabNota, type FormaFormNota, type FormNotaErp, type ItemFormNota, type RateioForm,
} from './notasForm';
import { codigoDaPessoa, FORMAS_NOTA_ELEVOR, FRETES_NFE, type NotaErp } from './notasRegras';
import { lerNfe } from './nfeXml';

// O formulário da nota, com dados reais: a Entrada de Fornecedor (CD_EntradaFornecedor do Elevor) e a Emissão (CD_Notas). As mesmas abas nas
// duas; a natureza de operação decide o estoque e os títulos. A gerencial o ERP numera; a NF-e e a NFS-e próprias são registradas depois de
// autorizadas no emissor. Grava pela Function erpNotaGravar. The Manuscript, 01_FIRESTORE/COLECOES/erp-comercial.md#gravação-da-nota.

const CATALOGOS = ['empresas', 'naturezas-operacao', 'vendedores', 'plano-contas', 'centros-custo', 'subcentros-custo', 'contas-bancarias'];
const ABAS = [['nota', 'Nota'], ['produtos', 'Produtos'], ['impostos', 'Impostos'], ['transportador', 'Transportador'], ['pagamento', 'Forma Pagamento']] as const;
type Aba = (typeof ABAS)[number]['0'];
const MODELOS: Array<Opcao> = [{ codigo: '55', nome: '55 - NF-e' }, { codigo: 'NFS', nome: 'NFS-e' }, { codigo: '03', nome: '03 - Nota de serviço' }, { codigo: '01', nome: '01 - Nota em papel' }];
const ENTRADA = { produto: '', quantidade: '', valorUnitario: '', servico: false };
/** De onde a nota nova parte (os parâmetros do endereço): o código do pedido, da expedição ou da nota a copiar. */
export type OrigemNota = { pedido?: string; expedicao?: string; copiar?: string; contagens?: string[] };

const Linha = ({ r, children, r2, c2 }: { r: string; children: ReactNode; r2?: string; c2?: ReactNode }) => (
  <div className={`form-linha${r2 !== undefined ? ' dupla' : ''}`}>
    <div className="form-rotulo">{r}</div><div className="form-controle">{children}</div>
    {r2 !== undefined && <><div className="form-rotulo">{r2}</div><div className="form-controle">{c2}</div></>}
  </div>
);

export default function FormNota({ propria, origem = {} }: { propria: boolean; origem?: OrigemNota }) {
  const navigate = useNavigate();
  const cat = useCatalogos(CATALOGOS);
  const { pessoas } = usePessoasPorCodigo();
  const { produtos } = useProdutosPorCodigo();
  const { posicao } = usePosicaoEstoque();
  const pedidos = useIndiceErp<EntradaPedido>('pedidos');
  const [f, setF] = useState<FormNotaErp>(() => formNotaVazio(propria));
  const [aba, setAba] = useState<Aba>('nota');
  const [entrada, setEntrada] = useState(ENTRADA);
  const [digitados, setDigitados] = useState<Record<string, string>>({});
  const [doPedido, setDoPedido] = useState('');
  const [daCarga, setDaCarga] = useState('');
  const [erro, setErro] = useState('');
  const [aviso, setAviso] = useState('');
  const [ocupado, setOcupado] = useState('');
  const c = f.cab;
  const mudar = (x: Partial<CabNota>) => setF((a) => ({ ...a, cab: { ...a.cab, ...x } }));
  const set = (k: keyof CabNota) => (e: { target: { value: string } }) => mudar({ [k]: e.target.value });
  const mudarItem = (chave: string, x: Partial<ItemFormNota>) => setF((a) => ({ ...a, itens: a.itens.map((i) => (i.chave === chave ? { ...i, ...x } : i)) }));
  const mudarForma = (chave: string, x: Partial<FormaFormNota>) => setF((a) => ({ ...a, formas: a.formas.map((i) => (i.chave === chave ? { ...i, ...x } : i)) }));
  const mudarRateio = (chave: string, x: Partial<RateioForm>) => setF((a) => ({ ...a, rateio: a.rateio.map((i) => (i.chave === chave ? { ...i, ...x } : i)) }));

  const naturezas = useMemo(() => new Map((cat['naturezas-operacao'] ?? []).map((n) => [n.codigo, n])), [cat]);
  const o = useMemo(() => {
    const lista = (n: string, ativo: (i: Record<string, string>) => boolean = () => true, nome = (i: Record<string, string>) => i.descricao || i.nome || i.codigo): Opcao[] =>
      (cat[n] ?? []).filter(ativo).map((i) => ({ codigo: i.codigo, nome: nome(i) })).sort((a, b) => a.nome.localeCompare(b.nome, 'pt-BR', { numeric: true }));
    return {
      empresas: lista('empresas'), vendedores: lista('vendedores', (v) => v.ativo === '1' || v.ativo === 'true'), contas: lista('contas-bancarias', (x) => x.ativo === '1'),
      naturezas: lista('naturezas-operacao', (n) => n.inativo !== '1' && (propria || n.tipo === 'E')), centros: lista('centros-custo', (x) => x.situacao !== '1'),
      planos: lista('plano-contas', (p) => p.analitica === '1', (p) => `${p.conta} - ${p.descricao}`),
    };
  }, [cat, propria]);
  const obrasDo = (centro: string): Opcao[] => {
    const x = cat['centros-custo']?.find((i) => i.codigo === centro);
    const partes = (t: string | undefined) => (t ?? '').split(',').filter(Boolean);
    const fora = new Set(partes(x?.subcentrosDesativados));
    const nomes = new Map((cat['subcentros-custo'] ?? []).map((s) => [s.codigo, s.descricao]));
    return partes(x?.subcentros).filter((s) => !fora.has(s)).map((s) => ({ codigo: s, nome: nomes.get(s) ?? s })).sort((a, b) => a.nome.localeCompare(b.nome, 'pt-BR', { numeric: true }));
  };
  /** Sem os cadastros, o XML não acharia a pessoa nem os produtos. */
  const pronto = pessoas.size > 0 && produtos.size > 0 && naturezas.size > 0 && Boolean(cat.empresas?.length);
  const nat = naturezas.get(c.natureza);
  const gerencial = ehGerencialPropria(f, nat);
  const pessoa = pessoas.get(codigoDaPessoa(c.pessoa));
  const quem = propria ? 'Cliente' : 'Fornecedor';
  const t = totaisDaNota(f);
  const comXml = f.itens.some((i) => i.xml);
  const permitidas = formasDaNatureza(nat);
  const sai = nat?.tipo !== 'E';
  const semProduto = f.itens.filter((i) => !i.produto).length;

  // O estoque de onde o produto sai (ou onde entra): no Fábrica e no Retirado, o da pessoa da nota.
  const tipoEstoque = ([['estoqueProprio', '1'], ['estoqueRetirado', '3'], ['estoqueFabrica', '2']] as const).find(([k]) => nat?.[k] === '-')?.[1] ?? '1';
  const linhaEstoque = (produto: string) => posicao.find((x) => x.produto === produto && x.empresa === c.empresa && x.tipo === tipoEstoque && (tipoEstoque === '1' || x.cliente === pessoa?.codigo));
  const produto = produtoDigitado(entrada.produto, produtos);

  const trocar = (x: FormNotaErp | string, msg = '') => { if (typeof x === 'string') { setErro(x); return false; } setErro(''); setAviso(msg); setF(x); return true; };
  /** A natureza do pedido vem junto, quando ele tem; senão, a escolhida fica. */
  const comNaturezaDe = (x: FormNotaErp | string, natureza: string | undefined) => (typeof x === 'string' || !natureza || !naturezas.has(natureza) ? x : comNatureza(x, naturezas.get(natureza), nat));
  const ocupar = async (rotulo: string, fazer: () => Promise<void>) => {
    setOcupado(rotulo); setErro(''); setAviso('');
    try { await fazer(); } catch (e) { setErro(mensagemDoErro(e)); } finally { setOcupado(''); }
  };
  const ligar = async (x: FormNotaErp, fornecedor: string) => ({
    ...x, itens: ligarItens(x.itens, fornecedor, propria || !fornecedor ? [] : await lerProdutosDoFornecedor(fornecedor), produtos, propria),
  });
  const importar = (arquivo: File | undefined) => arquivo && ocupar('Lendo o XML…', async () => {
    let lido: FormNotaErp | string;
    let nome = '';
    try { const x = lerNfe(await arquivo.text()); nome = propria ? x.destinatario.nome ?? '' : x.emitente.nome; lido = formDoXml(x, propria, { empresas: cat.empresas ?? [], pessoas }); } catch (e) { setErro((e as Error).message); return; }
    if (typeof lido === 'string') { setErro(lido); return; }
    const dona = codigoDaPessoa(lido.cab.pessoa);
    const x = await ligar(lido, dona);
    setDigitados({});
    trocar(nat ? comNatureza(x, nat, undefined) : x, dona ? '' : `${nome} não está no cadastro: cadastre em Pessoas e escolha aqui.`);
  });
  const carregarPedido = (codigo: string) => ocupar('Lendo o pedido…', async () => {
    const p = await lerDocumentoErp<PedidoErp>('erp-pedidos', codigo);
    if (!p) { setErro(`Não existe o pedido ${codigo}.`); return; }
    if (trocar(comNaturezaDe(formDoPedido(f, p, pessoas), p.natureza), `Itens do pedido ${p.numero || p.codigo} carregados: o que falta faturar.`)) setAba('nota');
  });
  const carregarCarga = (codigo: string) => ocupar('Lendo a expedição…', async () => {
    const x = await lerDocumentoErp<ExpedicaoErp>('erp-expedicoes', codigo);
    if (!x) { setErro(`Não existe a expedição ${codigo}.`); return; }
    const dela = await lerPorCodigos<PedidoErp>('erp-pedidos', x.pedidos ?? []);
    const clientes = new Set((x.itens ?? []).filter((i) => !i.nota).map((i) => dela.find((p) => p.codigo === i.pedido)?.cliente));
    const novo = formDaExpedicao(f, x, dela, pessoas);
    const natureza = typeof novo === 'string' ? undefined : dela.find((p) => p.codigo === novo.itens[0]?.pedido?.codigo)?.natureza;
    if (trocar(comNaturezaDe(novo, natureza), `Itens da expedição ${x.codigo} carregados.${clientes.size > 1 ? ` Ela tem ${clientes.size} clientes: faça uma nota para cada um.` : ''}`)) setAba('nota');
  });

  // Aberta a partir de um pedido, de uma carga ou de outra nota: carrega uma vez, quando os cadastros chegam.
  const [iniciada, setIniciada] = useState(!origem.pedido && !origem.expedicao && !origem.copiar && !origem.contagens);
  useEffect(() => {
    if (iniciada || !pronto) return;
    setIniciada(true);
    if (origem.pedido) void carregarPedido(origem.pedido);
    else if (origem.expedicao) void carregarCarga(origem.expedicao);
    else if (origem.contagens) void ocupar('Lendo as contagens…', async () => {
      const lidas = await lerPorCodigos<ContagemErp>('erp-contagens', origem.contagens!);
      if (!lidas.length) { setErro('Não achei as contagens.'); return; }
      const x = formDasContagens(f, lidas, produtos);
      const semPreco = typeof x === 'string' ? 0 : x.itens.filter((i) => !i.valorUnitario).length;
      trocar(x, `Produtos ${lidas.length > 1 ? 'das contagens' : 'da contagem'} ${lidas.map((c) => c.codigo).join(', ')} carregados: escolha o cliente e a natureza.${semPreco ? ` ${semPreco} sem preço de venda no cadastro: digite o valor.` : ''}`);
    });
    else if (origem.copiar) void ocupar('Lendo a nota…', async () => {
      const n = await lerDocumentoErp<NotaErp>('erp-notas', origem.copiar!);
      if (!n) { setErro(`Não existe a nota ${origem.copiar}.`); return; }
      trocar(formDaNota(n, pessoas), `Cópia da nota ${n.numero}: confira${n.pedidos?.length ? ' (os pedidos não vêm: carregue do pedido para faturar)' : ''} e grave.`);
    });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [iniciada, pronto]);

  const escolherPessoa = (texto: string) => {
    mudar({ pessoa: texto });
    const codigo = codigoDaPessoa(texto);
    if (!propria && comXml && pessoas.has(codigo) && semProduto) void ocupar('Procurando os produtos do fornecedor…', async () => { const x = await ligar({ ...f, cab: { ...c, pessoa: texto } }, codigo); setF(x); });
  };
  const adicionar = () => {
    if (!produto) { setErro('Escolha o produto da lista ou digite o código.'); return; }
    if (!(doCampo(entrada.quantidade) > 0)) { setErro('Informe a quantidade.'); return; }
    setErro('');
    // Sem valor digitado, a saída que não é venda vai pelo custo médio, como a baixa por uso e consumo do Elevor.
    const custo = sai && !geraTitulos(nat) ? linhaEstoque(produto.codigo)?.custoMedio ?? 0 : 0;
    setF((a) => ({ ...a, itens: [...a.itens, novoItem({ ...entrada, produto: produto.codigo, valorUnitario: entrada.valorUnitario.trim() || paraCampo(custo, 6) })] }));
    setEntrada({ ...ENTRADA, servico: entrada.servico });
  };
  const gravar = () => {
    const dados = !c.empresa ? 'Escolha a empresa.' : !nat ? 'Escolha a natureza de operação.' : notaParaGravar(f, nat, pessoa);
    if (typeof dados === 'string') { setErro(dados); return; }
    // O Elevor aceitava (103 notas de 09/2025 a 03/2026), mas quase sempre é esquecimento.
    if (geraTitulos(nat) && !f.formas.length && !window.confirm('A natureza de operação gera título, e a nota está sem forma de pagamento. Gravar sem título?')) return;
    void ocupar('Gravando…', async () => { const { codigo } = await gravarNota(dados); navigate(`/erp/notas/${codigo}`, { replace: true }); });
  };
  const novo = () => { setF(formNotaVazio(propria)); setDigitados({}); setErro(''); setAviso(''); setAba('nota'); navigate(propria ? '/erp/notas/emissao' : '/erp/notas/entrada', { replace: true }); };

  const texto = (k: keyof CabNota, rotulo: string, classe = 'medio', extra: object = {}) => <input className={`campo ${classe}`} aria-label={rotulo} value={c[k]} onChange={set(k)} {...extra} />;
  const valor = (k: keyof CabNota, rotulo: string, extra: object = {}) => texto(k, rotulo, 'curto num ef-valor', { inputMode: 'decimal', ...extra });
  const area = (k: keyof CabNota, rotulo: string) => <textarea className="campo area ef-mensagem" rows={3} maxLength={4000} aria-label={rotulo} value={c[k]} onChange={set(k)} />;
  /** O valor que no XML vem por item: só mostra a soma. */
  const doTotal = (k: 'valorDesconto' | 'valorAcrescimo' | 'valorFrete' | 'valorSeguro' | 'valorDespesas' | 'valorIpi' | 'valorIcmsSt', rotulo: string) => (
    comXml ? <input className="campo curto num ef-valor" aria-label={rotulo} readOnly value={moeda(t[k])} /> : valor(k, rotulo));
  const somaXml = (k: 'icms' | 'baseIcms' | 'pis' | 'cofins') => <input className="campo curto num ef-valor" aria-label={k} readOnly value={moeda(f.itens.reduce((s, i) => s + (i.xml?.[k] ?? 0), 0))} />;

  return (
    <div className="erp-elevor ficha-entrada">
      <div className="erp-aviso">{AVISO_GRAVA}</div>
      <div className="abas" role="tablist">
        {ABAS.map(([id, rotulo]) => (
          <button key={id} type="button" role="tab" aria-selected={aba === id} className={`aba${aba === id ? ' ativa' : ''}`} onClick={() => setAba(id)}>{rotulo}{id === 'produtos' && f.itens.length ? ` (${f.itens.length})` : ''}</button>
        ))}
      </div>
      {erro && <div className="mensagem erro" role="alert">{erro}</div>}
      {(ocupado || aviso || !pronto) && <div className="mensagem">{ocupado || aviso || 'Carregando os cadastros…'}</div>}

      {/* Enquanto lê ou grava, os campos ficam presos: o que se digitasse agora seria perdido. */}
      <fieldset disabled={Boolean(ocupado)} style={{ border: 0, margin: 0, padding: 0, minWidth: 0 }}>
      {aba === 'nota' && (
        <div className="entrada-nota">
          <Linha r="">
            <label className={`btn${propria ? '' : ' primario'}`}><FileUploadOutlinedIcon /> Importar XML
              <input type="file" accept=".xml,.XML" hidden disabled={!pronto || Boolean(ocupado)} aria-label="Importar XML" onChange={(e) => { void importar(e.target.files?.[0]); e.target.value = ''; }} />
            </label>
            {propria && <>
              <input className="campo curto" inputMode="numeric" aria-label="Carregar do pedido" placeholder="nº do pedido" value={doPedido} onChange={(e) => setDoPedido(e.target.value)} />
              <button type="button" className="btn" disabled={!doPedido.trim() || Boolean(ocupado)} onClick={() => {
                const vendas = pedidos.itens.filter((p) => p.tipo === 'V');
                const achado = vendas.find(doNumero(vendas, doPedido));
                if (achado) void carregarPedido(achado.codigo); else setErro(`Não achei o pedido de venda ${doPedido.trim()}.`);
              }}>Carregar pedido</button>
              <input className="campo curto" inputMode="numeric" aria-label="Carregar da expedição" placeholder="nº da expedição" value={daCarga} onChange={(e) => setDaCarga(e.target.value.replace(/\D/g, ''))} />
              <button type="button" className="btn" disabled={!daCarga || Boolean(ocupado)} onClick={() => void carregarCarga(daCarga)}>Carregar expedição</button>
            </>}
          </Linha>
          {propria && <p className="muted small">A nota gerencial o ERP numera ao gravar. A NF-e e a NFS-e são emitidas no emissor e registradas aqui depois de autorizadas: importe o XML ou digite os dados.</p>}
          <Linha r="Empresa:"><Escolha rotulo="Empresa" classe="medio" valor={c.empresa} opcoes={o.empresas} onChange={(v) => mudar({ empresa: v })} /></Linha>
          <Linha r={`${quem}:`}>
            <CampoPessoa rotulo={quem} classe="campo medio" valor={c.pessoa} onChange={escolherPessoa} pessoas={pessoas} />
            {pessoa ? <Link className="etiqueta ok" to={`/erp/pessoas/${pessoa.codigo}`} target="_blank">cadastro</Link> : <Link className="etiqueta" to="/erp/pessoas/novo" target="_blank">cadastrar</Link>}
            {pessoa?.cidade && <span className="muted small">{pessoa.cidade} - {pessoa.uf}</span>}
          </Linha>
          <Linha r="Natureza Operação:">
            <Escolha rotulo="Natureza Operação" classe="medio ef-modelo" valor={c.natureza} opcoes={o.naturezas} onChange={(v) => setF((a) => comNatureza(a, naturezas.get(v), nat))} />
          </Linha>
          {nat && <Linha r=""><span className="muted small">Ao gravar: {efeitoNoEstoque(nat)}{geraTitulos(nat) ? `; gera título a ${nat.tipo === 'E' ? 'pagar' : 'receber'}` : '; não gera título'}.</span></Linha>}
          {['18', '19'].includes(c.natureza) && <Linha r=""><span className="muted small">A entrega futura segue só o estoque e os títulos da natureza: o ERP não controla quanto falta remeter.</span></Linha>}
          <Linha r="Data Emissão:" r2={propria ? 'Data Saída:' : 'Data Entrada:'} c2={<>
            <input type="date" className="campo curto" aria-label={propria ? 'Data Saída' : 'Data Entrada'} value={c.movimento} onChange={set('movimento')} />
            {propria && <input type="time" className="campo curto" aria-label="Hora Saída" value={c.horaSaida} onChange={set('horaSaida')} />}
          </>}><input type="date" className="campo curto" aria-label="Data Emissão" value={c.emissao} onChange={set('emissao')} readOnly={comXml} /></Linha>
          {gerencial ? <Linha r="Número:"><span className="muted">Gerencial (GER): o próximo número, ao gravar</span></Linha> : <>
            <Linha r="Número Nota:" r2="Série:" c2={texto('serie', 'Série', 'mini', { maxLength: 5, readOnly: comXml })}>{texto('numero', 'Número Nota', 'curto ef-numero', { inputMode: 'numeric', maxLength: 15, readOnly: comXml })}</Linha>
            <Linha r="Modelo:"><Escolha rotulo="Modelo" classe="medio" valor={c.modelo} opcoes={propria ? MODELOS.slice(0, 2) : MODELOS} onChange={(v) => mudar({ modelo: v })} /></Linha>
            <Linha r="ID NF-e:">{texto('chave', 'ID NF-e', 'medio ef-chave', { inputMode: 'numeric', placeholder: c.modelo === '55' ? 'chave de acesso, 44 números' : 'só na NF-e', readOnly: comXml })}</Linha>
          </>}
          <Linha r="Valor Produtos:" r2="Valor Nota:" c2={<b aria-label="Valor Nota">{moeda(t.total) || '0,00'}</b>}><span>{moeda(t.itens) || '0,00'}</span></Linha>
          <Linha r="Valor Desconto:" r2="Frete:" c2={doTotal('valorFrete', 'Frete')}>{doTotal('valorDesconto', 'Valor Desconto')}</Linha>
          <Linha r="Despesas Acessórias:" r2="Seguro:" c2={doTotal('valorSeguro', 'Seguro')}>{doTotal('valorDespesas', 'Despesas Acessórias')}</Linha>
          {!comXml && <Linha r="Acréscimo:">{doTotal('valorAcrescimo', 'Acréscimo')}<span className="muted small">Desconto, frete e os outros valores são repartidos entre os itens.</span></Linha>}
          <Linha r="Plano Contas:"><Escolha rotulo="Plano Contas" classe="medio ef-modelo" valor={c.plano} opcoes={o.planos} onChange={(v) => mudar({ plano: v })} /></Linha>
          {f.rateio.map((l, k) => {
            const obras = obrasDo(l.centro);
            return (
              <Linha key={l.chave} r={k ? '' : 'Centros de Custo:'}>
                <Escolha rotulo={`Centro de Custo ${k + 1}`} classe="medio" valor={l.centro} opcoes={o.centros} onChange={(v) => mudarRateio(l.chave, { centro: v, subcentro: '' })} />
                {(obras.length > 0 || l.subcentro) && <Escolha rotulo={`Subcentro ${k + 1}`} classe="medio" valor={l.subcentro} opcoes={obras} onChange={(v) => mudarRateio(l.chave, { subcentro: v })} />}
                <input className="campo curto num ef-valor" inputMode="decimal" aria-label={`Valor do centro ${k + 1}`} placeholder={f.rateio.length === 1 ? 'o total' : ''} value={l.valor} onChange={(e) => mudarRateio(l.chave, { valor: e.target.value })} />
                {f.rateio.length > 1 && <button type="button" className="btn btn-icone" aria-label={`Tirar o centro ${k + 1}`} onClick={() => setF((a) => ({ ...a, rateio: a.rateio.filter((x) => x.chave !== l.chave) }))}><DeleteOutlineIcon /></button>}
                {k === f.rateio.length - 1 && <button type="button" className="btn" onClick={() => setF((a) => ({ ...a, rateio: [...a.rateio, novoRateio()] }))}>Outro centro</button>}
              </Linha>
            );
          })}
          <Linha r="Vendedor:"><Escolha rotulo="Vendedor" classe="medio" valor={c.vendedor} opcoes={o.vendedores} onChange={(v) => mudar({ vendedor: v })} /></Linha>
          <Linha r="Mensagem:">{area('mensagem', 'Mensagem')}</Linha>
          <Linha r="Mensagem Adicional:">{area('mensagemAdicional', 'Mensagem Adicional')}</Linha>
          <Linha r="Mensagem ICMS:">{area('mensagemIcms', 'Mensagem ICMS')}</Linha>
        </div>
      )}

      {aba === 'produtos' && (
        <div className="entrada-produtos">
          {!comXml && (
            <div className="linha-entrada com-rotulos">
              <label className="entrada-produto"><span className="rotulo-coluna">Código / Descrição</span>
                <CampoProduto id="nota-produto" valor={entrada.produto} onChange={(v) => setEntrada((x) => ({ ...x, produto: v }))} produtos={produtos} />
              </label>
              <label><span className="rotulo-coluna">Quantidade</span><input className="campo mini" inputMode="decimal" aria-label="Quantidade" value={entrada.quantidade} onChange={(e) => setEntrada((x) => ({ ...x, quantidade: e.target.value }))} /></label>
              <label><span className="rotulo-coluna">Valor Uni.</span>
                <input className="campo curto" inputMode="decimal" aria-label="Valor Uni." placeholder={sai && !geraTitulos(nat) ? 'custo médio' : ''} value={entrada.valorUnitario} onChange={(e) => setEntrada((x) => ({ ...x, valorUnitario: e.target.value }))} />
              </label>
              <label className="opcao" title="Serviço não mexe no estoque"><input type="checkbox" checked={entrada.servico} onChange={(e) => setEntrada((x) => ({ ...x, servico: e.target.checked }))} /> Serviço</label>
              <button type="button" className="btn primario" onClick={adicionar}>Adicionar</button>
              {produto && c.empresa && <span className="muted small">Estoque {TIPOS_ESTOQUE[tipoEstoque]}: <b>{num(linhaEstoque(produto.codigo)?.saldo ?? 0)}</b> {produto.unidade}</span>}
            </div>
          )}
          {semProduto > 0 && <p className="negativo small">{semProduto === 1 ? '1 item sem produto ligado.' : `${semProduto} itens sem produto ligado.`} O código do fornecedor fica guardado ao gravar: na próxima nota, o item já vem ligado.</p>}
          <div className="pedido-rolagem">
            <table className="grade compacta">
              <thead>
                <tr>
                  <th className="num">Item</th>{comXml && <><th>Na nota</th><th className="num">Qtd.</th></>}<th>Produto</th>{comXml && <th className="num" title="Quantas unidades do estoque vêm em 1 unidade da nota (ex.: saco de 50 kg = 50)">Fator</th>}
                  <th className="num">{comXml ? 'Qtd no estoque' : 'Quantidade'}</th><th>UN</th><th className="num">Valor Uni.</th><th className="num">Total</th><th>CFOP</th><th>Serviço</th><th />
                </tr>
              </thead>
              <tbody>
                {f.itens.map((i, k) => {
                  const p = produtos.get(i.produto);
                  const x = i.xml;
                  const q = quantidadeDoItem(i);
                  return (
                    <tr key={i.chave}>
                      <td className="num">{k + 1}</td>
                      {x && <><td>{x.descricao}<div className="muted small">{x.codigo}{x.ncm ? ` · NCM ${x.ncm}` : ''}</div></td><td className="num">{num(x.quantidade)} {x.unidade}</td></>}
                      <td>
                        {x ? (
                          <CampoProduto id={`nota-item-${i.chave}`} classe="campo ligar-produto" rotulo={`Produto do item ${k + 1}`} valor={digitados[i.chave] ?? (p ? `${p.codigo} - ${p.descricao}` : '')} produtos={produtos}
                            onChange={(v) => { setDigitados((a) => ({ ...a, [i.chave]: v })); mudarItem(i.chave, { produto: produtoDigitado(v, produtos)?.codigo ?? '' }); }} />
                        ) : <>{i.produto} - {p?.descricao ?? i.descricao}{i.pedido && <span className="muted small"> · pedido {pedidos.itens.find((y) => y.codigo === i.pedido!.codigo)?.numero || i.pedido.codigo}, item {i.pedido.item}</span>}</>}
                      </td>
                      {x && <td className="num"><input className="campo mini num" inputMode="decimal" aria-label={`Fator do item ${k + 1}`} value={i.fator} onChange={(e) => mudarItem(i.chave, { fator: e.target.value })} />
                        {fatorSuspeito(i, p?.unidade) && <div className="negativo small">{x.unidade} → {p?.unidade}?</div>}</td>}
                      <td className="num">{x ? num(q) : <input className="campo mini num" inputMode="decimal" aria-label={`Quantidade do item ${k + 1}`} value={i.quantidade} onChange={(e) => mudarItem(i.chave, { quantidade: e.target.value })} />}</td>
                      <td>{p?.unidade}</td>
                      <td className="num">{x ? num(q ? x.valorTotal / q : 0) : <input className="campo curto num" inputMode="decimal" aria-label={`Valor unitário do item ${k + 1}`} value={i.valorUnitario} onChange={(e) => mudarItem(i.chave, { valorUnitario: e.target.value })} />}</td>
                      <td className="num">{moeda(totalDoItemNota(i))}</td>
                      <td><input className="campo mini" aria-label={`CFOP do item ${k + 1}`} maxLength={5} value={cfopDoItem(i, nat, pessoa)} onChange={(e) => mudarItem(i.chave, { cfop: e.target.value })} /></td>
                      <td><input type="checkbox" aria-label={`O item ${k + 1} é serviço`} title="Serviço não mexe no estoque" checked={i.servico} onChange={(e) => mudarItem(i.chave, { servico: e.target.checked })} /></td>
                      <td>{!x && <button type="button" className="btn btn-icone" aria-label={`Tirar o item ${k + 1}`} onClick={() => setF((a) => ({ ...a, itens: a.itens.filter((y) => y.chave !== i.chave) }))}><DeleteOutlineIcon /></button>}</td>
                    </tr>
                  );
                })}
                {!f.itens.length && <tr><td colSpan={12} className="vazio">{propria ? 'Escolha o produto acima, ou carregue um pedido ou uma expedição na aba Nota.' : 'Importe o XML na aba Nota, ou escolha o produto acima.'}</td></tr>}
              </tbody>
            </table>
          </div>
          <table className="grade compacta totais-produtos">
            <thead><tr><th className="num">Total dos Produtos</th><th className="num">Total da Nota</th></tr></thead>
            <tbody><tr><td className="num"><b>{moeda(t.itens) || '0,00'}</b></td><td className="num"><b>{moeda(t.total) || '0,00'}</b></td></tr></tbody>
          </table>
        </div>
      )}

      {aba === 'impostos' && (
        <div className="entrada-nota">
          <p className="muted small">{comXml ? 'Os impostos vêm do XML, item por item.' : 'O ERP não calcula imposto: informe os que estão no documento. O IPI e a ST entram no custo da compra.'}</p>
          {comXml && <>
            <Linha r="Base Cálculo ICMS:" r2="Valor ICMS:" c2={somaXml('icms')}>{somaXml('baseIcms')}</Linha>
            <Linha r="Valor PIS:" r2="Valor COFINS:" c2={somaXml('cofins')}>{somaXml('pis')}</Linha>
          </>}
          <Linha r="Valor IPI:" r2="Substituição Tributária:" c2={doTotal('valorIcmsSt', 'Substituição Tributária')}>{doTotal('valorIpi', 'Valor IPI')}</Linha>
          <div className="secao-titulo">Retenções</div>
          {RETENCOES.map(([k, r]) => <Linha key={k} r={`${r} retido:`}>{valor(k, `${r} retido`)}</Linha>)}
          <p className="muted small">As retenções saem das parcelas{propria ? '; na NFS-e, também do total da nota, como no Elevor' : ''}. A pagar ou a receber: <b>{moeda(t.aPagar) || '0,00'}</b>.</p>
        </div>
      )}

      {aba === 'transportador' && (
        <div className="entrada-nota">
          <Linha r="Tipo Frete:"><Escolha rotulo="Tipo Frete" classe="medio ef-modelo" valor={c.modalidade} opcoes={Object.entries(FRETES_NFE).map(([codigo, nome]) => ({ codigo, nome }))} onChange={(v) => mudar({ modalidade: v })} /></Linha>
          <Linha r="Transportador:">
            <Escolha rotulo="Transportador" classe="medio ef-modelo" valor={c.transportador} onChange={(v) => mudar({ transportador: v, nomeTransportador: '', documentoTransportador: '', cidadeTransportador: '' })}
              opcoes={[...pessoas.values()].filter((p) => p.transportador && p.ativo).map((p) => ({ codigo: p.codigo, nome: `${p.codigo} - ${p.nome}` }))} />
          </Linha>
          {!c.transportador && <>
            <Linha r="Descrição:" r2="CNPJ/CPF:" c2={texto('documentoTransportador', 'CNPJ/CPF', 'medio', { inputMode: 'numeric' })}>{texto('nomeTransportador', 'Descrição', 'medio', { maxLength: 120 })}</Linha>
            <Linha r="Cidade:">{texto('cidadeTransportador', 'Cidade', 'medio', { maxLength: 100 })}</Linha>
          </>}
          <Linha r="Placa:" r2="UF:" c2={<Escolha rotulo="UF da placa" classe="mini" valor={c.uf} opcoes={UFS.map((u) => ({ codigo: u, nome: u }))} onChange={(v) => mudar({ uf: v })} />}>{texto('placa', 'Placa', 'curto', { maxLength: 10 })}</Linha>
          <Linha r="Motorista:">{texto('motorista', 'Motorista', 'medio', { maxLength: 100 })}</Linha>
          <Linha r="Quantidade Volumes:" r2="Espécie:" c2={texto('especie', 'Espécie', 'curto', { maxLength: 60 })}>{valor('volumes', 'Quantidade Volumes')}</Linha>
          <Linha r="Marca:" r2="Numeração Volumes:" c2={texto('numeracao', 'Numeração Volumes', 'curto', { maxLength: 60 })}>{texto('marca', 'Marca', 'curto', { maxLength: 60 })}</Linha>
          <Linha r="Peso Bruto:" r2="Peso Líquido:" c2={valor('pesoLiquido', 'Peso Líquido')}>{valor('pesoBruto', 'Peso Bruto')}</Linha>
        </div>
      )}

      {aba === 'pagamento' && (
        <div className="entrada-nota">
          {nat && !geraTitulos(nat) ? <p className="muted">A natureza de operação não gera título: a nota não tem forma de pagamento.</p> : <>
            <table className="grade compacta parcelas-entrada">
              <thead><tr><th>Forma</th><th>Vencimento</th><th>Banco</th><th className="num">Valor</th><th /></tr></thead>
              <tbody>
                {f.formas.map((x, k) => (
                  <tr key={x.chave}>
                    <td><Escolha rotulo={`Forma ${k + 1}`} classe="cheio" vazio={false} valor={x.forma} opcoes={permitidas.map((p) => ({ codigo: p, nome: FORMAS_NOTA_ELEVOR[p] }))} onChange={(v) => mudarForma(x.chave, { forma: v })} /></td>
                    <td><input type="date" className="campo" aria-label={`Vencimento ${k + 1}`} value={x.vencimento} onChange={(e) => mudarForma(x.chave, { vencimento: e.target.value })} /></td>
                    <td><Escolha rotulo={`Banco ${k + 1}`} classe="cheio" valor={x.banco} opcoes={o.contas} onChange={(v) => mudarForma(x.chave, { banco: v })} /></td>
                    <td className="num"><input className="campo curto num" inputMode="decimal" aria-label={`Valor ${k + 1}`} value={x.valor} onChange={(e) => mudarForma(x.chave, { valor: e.target.value })} /></td>
                    <td><button type="button" className="btn btn-icone" aria-label={`Tirar a forma ${k + 1}`} onClick={() => setF((a) => ({ ...a, formas: a.formas.filter((y) => y.chave !== x.chave) }))}><DeleteOutlineIcon /></button></td>
                  </tr>
                ))}
                <tr className="linha-total"><td>Total</td><td /><td /><td className="num">{moeda(t.formas) || '0,00'}</td><td /></tr>
              </tbody>
            </table>
            <div className="botoes esquerda">
              <button type="button" className="btn" onClick={() => setF((a) => ({ ...a, formas: [...a.formas, novaForma({ forma: permitidas.includes('5') ? '5' : permitidas[0], vencimento: c.emissao, valor: paraCampo(Math.max(0, t.aPagar - t.formas), 2) })] }))}>Adicionar</button>
            </div>
            {Math.abs(t.aPagar - t.formas) > 0.005 && f.itens.length > 0 && <p className="negativo small">As formas somam {moeda(t.formas) || '0,00'}, e a nota é de {moeda(t.aPagar) || '0,00'}{t.retencoes ? ' sem as retenções' : ''}.</p>}
            <p className="muted small">Cada linha vira um título em aberto, com vencimento a partir de {data(c.emissao)}. O dinheiro e o cheque também: a baixa é na Baixa de Títulos.</p>
          </>}
        </div>
      )}

      </fieldset>

      <div className="botoes">
        <button type="button" className="btn primario" disabled={Boolean(ocupado) || !f.itens.length} onClick={gravar}>{ocupado === 'Gravando…' ? ocupado : 'Gravar'}</button>
        <button type="button" className="btn" disabled={Boolean(ocupado)} onClick={novo}>Novo</button>
        <Link className="btn" to="/erp/notas">Consulta de Notas</Link>
      </div>
    </div>
  );
}
