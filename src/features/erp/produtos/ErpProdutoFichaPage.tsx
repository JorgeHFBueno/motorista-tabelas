import { useMemo, useState, type ReactNode } from 'react';
import { Link, useLocation, useNavigate, useParams } from 'react-router-dom';
import '../erpElevor.css';
import { LinhaFicha } from '../FichaCampos';
import { montar, type Campo } from '../camposFicha';
import { lerCampos } from '../cadastros/cadastroSimples';
import { mensagemDoErro } from '../cadastros/catalogosErp';
import { data, num, ORIGENS } from '../estoques/estoquesExemplo';
import { gravarProduto, useCatalogosProduto, useIndiceFormulacoes, useIndiceProdutos, useProdutoErp } from './produtosErp';
import {
  AVISO_PRODUTOS, opcaoGrupo, opcaoUnidade, produtoDaFicha, R, TIPOS, TIPOS_ESTOQUE, usadoEm, valoresDoProduto, type CatalogosProduto, type ProdutoErp,
} from './produtosRegras';

// /erp/produtos/:codigo e /erp/produtos/novo: Cadastro de Produtos com dados reais (2026-12-07), nas abas do Elevor que o ERP
// guarda: Principal, Detalhes, Fiscais (NCM, CEST, origem, serviço e o ICMS por UF), Fornecedores (e os códigos do produto em cada
// um), Preços, Estoques (a posição do backup do Elevor por empresa, tipo e cliente), Formulações (as fórmulas com os componentes e
// onde o produto entra como componente) e Imagens e Arquivos (os arquivos ficaram no Elevor). Gravar vai para a Function
// erpProdutoGravar; o produto novo recebe o código ao gravar, com o dígito verificador do Elevor. As listas ainda não se editam
// aqui (a gravação as mantém). The Manuscript, 01_FIRESTORE/COLECOES/erp-produtos.md.

const t = (rotulo: string, extra: Partial<Campo> = {}): Campo => ({ rotulo, largura: 'medio', ...extra });
const nume = (rotulo: string, extra: Partial<Campo> = {}): Campo => ({ rotulo, tipo: 'numero', ...extra });

function campos(cat: CatalogosProduto): Record<string, Campo[]> {
  const grupos = [...cat.caminhos.keys()].map((c) => opcaoGrupo(c, cat.caminhos)).sort((a, b) => a.split(' - ')[1].localeCompare(b.split(' - ')[1], 'pt-BR'));
  const unidades = cat.unidades.map((u) => opcaoUnidade(u.sigla, cat.unidades));
  return {
    Principal: [
      t(R.descricao, { largura: 'cheio' }), t(R.reduzida, { largura: 'cheio' }),
      { rotulo: R.tipo, tipo: 'opcoes', opcoes: Object.values(TIPOS), largura: 'medio', ajuda: 'Do ERP (o Elevor não tem): veio do grupo do produto.' },
      { rotulo: R.ativo, tipo: 'caixa', junto: true },
      { rotulo: R.grupo, tipo: 'opcoes', opcoes: grupos, largura: 'cheio' },
      { rotulo: R.marca, tipo: 'opcoes', opcoes: cat.marcas, largura: 'cheio' },
      t(R.referencia, { largura: 'cheio', ajuda: 'Nas peças, a obra ou o cliente.' }),
      { rotulo: R.unidadeVenda, tipo: 'opcoes', opcoes: unidades, largura: 'medio' },
      { rotulo: R.unidadeCompra, tipo: 'opcoes', opcoes: unidades, largura: 'medio', junto: true },
      nume(R.pesoBruto), nume(R.pesoLiquido, { junto: true }),
      { rotulo: R.fracionada, tipo: 'caixa' },
    ],
    Detalhes: [
      nume(R.largura, { secao: 'Medidas da peça' }), nume(R.altura, { junto: true }), nume(R.comprimento, { junto: true }),
      { rotulo: R.observacoes, tipo: 'longo', secao: 'Observações' },
    ],
    Fiscais: [
      t(R.ncm, { largura: 'curto' }), t(R.cest, { largura: 'curto', junto: true }),
      { rotulo: R.origem, tipo: 'opcoes', opcoes: ORIGENS, largura: 'cheio' },
      t(R.lc116, { largura: 'curto', secao: 'Serviço', ajuda: 'No formato 07.02.' }), t(R.cnae, { largura: 'curto', junto: true }),
      { rotulo: R.calcularISS, tipo: 'caixa' }, { rotulo: R.aliquotaISS, tipo: 'percentual', junto: true },
      { rotulo: R.calcularIRRF, tipo: 'caixa' }, { rotulo: R.aliquotaIRRF, tipo: 'percentual', junto: true },
      { rotulo: R.reterCSLL, tipo: 'caixa' },
    ],
    Preços: [{ rotulo: R.precoVenda, tipo: 'moeda' }, { rotulo: R.custo, tipo: 'moeda', junto: true }],
  };
}

const ABAS = ['Principal', 'Detalhes', 'Fiscais', 'Fornecedores', 'Preços', 'Estoques', 'Formulações', 'Imagens e Arquivos'];
const UFS_ICMS: Record<string, string> = { I: 'Interno (dentro do estado)', R1: 'Região 1 (Sul/Sudeste)', R2: 'Região 2 (Norte/Nordeste)', EX: 'Exterior' };
const aviso = (texto: string) => <p className="muted fc-propria">{texto}</p>;

/** As listas e avisos de cada aba (só leitura nesta versão). */
function listasDe(p: ProdutoErp | null): Record<string, ReactNode> {
  return {
    Fiscais: (
      <div className="fc-propria">
        <div className="fc-secao">ICMS por UF</div>
        <table className="grade compacta">
          <thead><tr><th>Empresa</th><th>UF/Região</th><th>CST</th><th>CSOSN</th><th className="num">Base</th><th className="num">Alíquota</th><th className="num">MVA</th></tr></thead>
          <tbody>
            {(p?.icms ?? []).map((i, n) => (
              <tr key={n}><td>{i.empresa || 'Todas'}</td><td>{UFS_ICMS[i.uf] ?? i.uf}</td><td>{i.cst}</td><td>{i.csosn}</td>
                <td className="num">{num(i.base)}</td><td className="num">{num(i.aliquota)}</td><td className="num">{num(i.mva)}</td></tr>
            ))}
            {!p?.icms?.length && <tr><td colSpan={7} className="vazio">Nenhum ICMS por UF.</td></tr>}
          </tbody>
        </table>
        <p className="muted small">O ICMS por UF ainda não se edita aqui; a gravação mantém o que veio do Elevor.</p>
      </div>
    ),
    Fornecedores: (
      <div className="fc-propria">
        <div className="fc-secao">Fornecedores</div>
        <table className="grade compacta">
          <thead><tr><th>Código da pessoa</th></tr></thead>
          <tbody>
            {(p?.fornecedores ?? []).map((f) => <tr key={f}><td>{f}</td></tr>)}
            {!p?.fornecedores?.length && <tr><td className="vazio">Nenhum fornecedor.</td></tr>}
          </tbody>
        </table>
        <div className="fc-secao">Código do produto no fornecedor (para importar a nota de compra)</div>
        <table className="grade compacta">
          <thead><tr><th>Fornecedor</th><th>Código no fornecedor</th><th className="num">Multiplicador</th><th className="num">Divisor</th><th>Código de barras</th></tr></thead>
          <tbody>
            {(p?.codigosFornecedor ?? []).map((c, n) => (
              <tr key={n}><td>{c.fornecedor}</td><td>{c.codigo}</td><td className="num">{num(c.multiplicador)}</td><td className="num">{num(c.divisor)}</td><td>{c.codigoBarras}</td></tr>
            ))}
            {!p?.codigosFornecedor?.length && <tr><td colSpan={5} className="vazio">Nenhum código no fornecedor.</td></tr>}
          </tbody>
        </table>
        <p className="muted small">O nome do fornecedor virá com o cadastro de Pessoas. As listas ainda não se editam aqui; a gravação as mantém.</p>
      </div>
    ),
    Estoques: (
      <div className="fc-propria">
        <div className="fc-secao">Posição de estoque em 18/03/2026 (backup do Elevor)</div>
        <table className="grade compacta">
          <thead><tr><th>Empresa</th><th>Tipo</th><th>Cliente</th><th className="num">Estoque</th><th className="num">Custo</th><th className="num">Custo Médio</th>
            <th className="num">Mínimo</th><th className="num">Máximo</th><th>Última entrada</th><th>Última saída</th><th>Última compra</th></tr></thead>
          <tbody>
            {(p?.estoques ?? []).map((e, n) => (
              <tr key={n}><td>{e.empresa}</td><td>{TIPOS_ESTOQUE[e.tipo] ?? e.tipo}</td><td>{e.cliente}</td>
                <td className={`num${e.saldo < 0 ? ' negativo' : ''}`}>{num(e.saldo)}</td><td className="num">{num(e.custo)}</td><td className="num">{num(e.custoMedio)}</td>
                <td className="num">{e.minimo ? num(e.minimo) : ''}</td><td className="num">{e.maximo ? num(e.maximo) : ''}</td>
                <td>{data(e.ultimaEntrada)}</td><td>{data(e.ultimaSaida)}</td><td>{data(e.ultimaCompra)}</td></tr>
            ))}
            {!p?.estoques?.length && <tr><td colSpan={11} className="vazio">Sem estoque nem custo.</td></tr>}
          </tbody>
        </table>
        <p className="muted small">Só leitura: os movimentos (entradas, saídas e acertos) virão com o módulo de Estoques, e na virada a posição da puxada real vira o saldo inicial. O nome da empresa e do cliente virá com os cadastros de Empresas e Pessoas.</p>
      </div>
    ),
    'Imagens e Arquivos': aviso('As imagens e os arquivos dos produtos ficaram no servidor do Elevor; entram quando os arquivos forem extraídos.'),
  };
}

/** Formulações: as fórmulas do produto (a padrão primeiro) com os componentes, e onde ele entra como componente. Lê os índices de
 * produtos (para os nomes) e de formulações só quando a aba é aberta. */
function AbaFormulacoes({ p }: { p: ProdutoErp | null }) {
  const { entradas, carregando } = useIndiceProdutos();
  const { formulacoes } = useIndiceFormulacoes();
  const nomes = useMemo(() => new Map(entradas.map((e) => [e.codigo, e])), [entradas]);
  const usa = p ? usadoEm(p.codigo, formulacoes) : [];
  const produto = (codigo: string) => <Link className="linha-link" to={`/erp/produtos/${codigo}`}>{codigo} - {nomes.get(codigo)?.descricao ?? (carregando ? '…' : '?')}</Link>;
  return (
    <div className="fc-propria">
      {(p?.formulacoes ?? []).map((f) => (
        <div key={f.codigo}>
          <div className="fc-secao">Formulação {f.codigo} - {f.descricao}{f.padrao ? ' (padrão)' : ''}{f.observacao ? ` · ${f.observacao}` : ''}</div>
          <table className="grade compacta">
            <thead><tr><th className="num">Ordem</th><th>Componente</th><th>UN</th><th className="num">Quantidade</th><th className="num">Perda %</th><th>Por unidade</th><th>Arredondar</th></tr></thead>
            <tbody>
              {f.itens.map((i) => (
                <tr key={`${i.ordem}-${i.componente}`}><td className="num">{i.ordem}</td><td>{produto(i.componente)}</td><td>{nomes.get(i.componente)?.unidade}</td>
                  <td className="num">{num(i.quantidade)}</td><td className="num">{i.perda ? num(i.perda) : ''}</td><td>{i.porUnidade ? 'Sim' : ''}</td><td>{i.arredondar ? 'Sim' : ''}</td></tr>
              ))}
              {!f.itens.length && <tr><td colSpan={7} className="vazio">Sem componentes.</td></tr>}
            </tbody>
          </table>
        </div>
      ))}
      {!p?.formulacoes?.length && <p className="muted">Nenhuma formulação.</p>}
      <div className="fc-secao">Usado em (formulações em que este produto entra como componente)</div>
      {usa.length ? <ul className="lista-simples">{usa.map((c) => <li key={c}>{produto(c)}</li>)}</ul> : <p className="muted">Nenhuma formulação usa este produto.</p>}
      <p className="muted small">As formulações ainda não se editam aqui; a gravação do produto as mantém.</p>
    </div>
  );
}

function Ficha({ produto: p, copia, catalogos }: { produto: ProdutoErp | null; copia: ProdutoErp | null; catalogos: CatalogosProduto }) {
  const navigate = useNavigate();
  const vindo = useLocation().state as { mensagem?: string } | null;
  const [aba, setAba] = useState(ABAS[0]);
  const [mensagem, setMensagem] = useState(vindo?.mensagem ?? '');
  const [erro, setErro] = useState('');
  const [gravando, setGravando] = useState(false);
  const porAba = useMemo(() => campos(catalogos), [catalogos]);
  const valores = valoresDoProduto(p ?? copia, catalogos);
  const listas = listasDe(p);

  const gravar = async (form: HTMLFormElement) => {
    setMensagem('');
    const produto = produtoDaFicha(lerCampos(form, Object.values(porAba).flat()));
    if (typeof produto === 'string') { setErro(produto); return; }
    setErro('');
    setGravando(true);
    try {
      const codigo = await gravarProduto(p?.codigo ?? null, produto);
      if (p) setMensagem('Produto gravado.');
      else navigate(`/erp/produtos/${codigo}`, { state: { mensagem: `Produto gravado com o código ${codigo}.` } });
    } catch (e) {
      setErro(mensagemDoErro(e));
    } finally {
      setGravando(false);
    }
  };

  return (
    <div className="erp-elevor">
      <div className="erp-aviso">{AVISO_PRODUTOS}</div>
      {p && <div className="ficha-titulo">{p.codigo} - {p.descricao}{p.dataCadastro && <span className="muted"> · cadastrado em {data(p.dataCadastro)}</span>}</div>}
      {!p && copia && <div className="ficha-titulo">Novo produto, copiado de {copia.codigo} - {copia.descricao}</div>}
      <div className="abas" role="tablist" aria-label="Abas do cadastro">
        {ABAS.map((nome) => (
          <button key={nome} type="button" role="tab" aria-selected={aba === nome} className={`aba${aba === nome ? ' ativa' : ''}`} onClick={() => setAba(nome)}>{nome}</button>
        ))}
      </div>
      <form className={`ficha-cad negrito${aba === 'Detalhes' ? ' tres' : ''}`} onSubmit={(e) => { e.preventDefault(); void gravar(e.currentTarget); }}>
        {/* Todas as abas ficam montadas (só escondidas), para o que foi digitado não sumir ao trocar de aba. */}
        {ABAS.map((nome) => (
          <div key={nome} className="fc-aba" hidden={aba !== nome} role="tabpanel">
            {nome === 'Principal' && (
              <div className="fc-linha">
                <div className="fc-rotulo">Código:</div>
                <div className="fc-controle largo">
                  <input className="campo curto" aria-label="Código" value={p?.codigo ?? ''} placeholder={p ? '' : 'dado ao gravar'} readOnly />
                </div>
              </div>
            )}
            {montar(porAba[nome] ?? [], undefined, nome === 'Detalhes' ? 3 : 2).map((linha, n) => (Array.isArray(linha)
              ? <LinhaFicha key={linha[0][0].rotulo + n} linha={linha} valores={valores} especiais={{}} />
              : null))}
            {nome === 'Formulações' ? aba === nome && <AbaFormulacoes p={p} /> : listas[nome]}
          </div>
        ))}
        {erro && <div className="mensagem erro">{erro}</div>}
        {mensagem && <div className="mensagem">{mensagem}</div>}
        <div className="botoes">
          <button data-grava className="btn primario" type="submit" disabled={gravando}>{gravando ? 'Gravando…' : 'Gravar'}</button>
          <button data-grava className="btn" type="button" onClick={() => navigate('/erp/produtos/novo')}>Novo</button>
          <button className="btn" type="button" onClick={() => navigate('/erp/produtos')}>Consultar</button>
          {p && <button data-grava className="btn" type="button" onClick={() => navigate('/erp/produtos/novo', { state: { copia: p.codigo } })}>Copiar</button>}
        </div>
      </form>
    </div>
  );
}

export default function ErpProdutoFichaPage() {
  const { codigo = '' } = useParams();
  const navigate = useNavigate();
  const copiaDe = (useLocation().state as { copia?: string } | null)?.copia ?? null;
  const novo = codigo === 'novo';
  const { produto, carregando, erro } = useProdutoErp(novo ? copiaDe : codigo);
  const cat = useCatalogosProduto();
  if (carregando || cat.carregando || erro || cat.erro) {
    return <div className="erp-elevor"><div className="mensagem">{erro || cat.erro || 'Carregando…'}</div></div>;
  }
  if (!novo && !produto) {
    return (
      <div className="erp-elevor">
        <div className="mensagem">Produto não encontrado.</div>
        <div className="botoes"><button className="btn" type="button" onClick={() => navigate('/erp/produtos')}>Consultar</button></div>
      </div>
    );
  }
  // key: trocar de produto (ou Novo, ou Copiar) recomeça a ficha.
  return <Ficha key={`${codigo}-${copiaDe ?? ''}`} produto={novo ? null : produto} copia={novo ? produto : null} catalogos={cat.catalogos} />;
}
