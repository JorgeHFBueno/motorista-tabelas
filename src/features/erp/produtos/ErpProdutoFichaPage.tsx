import { useMemo, useState, type ReactNode } from 'react';
import { useLocation, useNavigate, useParams } from 'react-router-dom';
import '../erpElevor.css';
import { LinhaFicha } from '../FichaCampos';
import { montar, type Campo } from '../camposFicha';
import { lerCampos } from '../cadastros/cadastroSimples';
import { mensagemDoErro } from '../cadastros/catalogosErp';
import { data, num, ORIGENS } from '../estoques/estoquesExemplo';
import { gravarProduto, useCatalogosProduto, useProdutoErp } from './produtosErp';
import {
  AVISO_PRODUTOS, opcaoGrupo, opcaoUnidade, produtoDaFicha, R, TIPOS, valoresDoProduto, type CatalogosProduto, type ProdutoErp,
} from './produtosRegras';

// /erp/produtos/:codigo e /erp/produtos/novo: Cadastro de Produtos com dados reais (2026-12-07), nas abas do Elevor que o ERP
// guarda: Principal, Detalhes, Fiscais (NCM, CEST, origem, serviço e o ICMS por UF), Fornecedores (e os códigos do produto em cada
// um), Preços, Estoques e Formulações (estas duas virão com as fichas próprias) e Imagens e Arquivos (os arquivos ficaram no
// Elevor). Gravar vai para a Function erpProdutoGravar; o produto novo recebe o código ao gravar, com o dígito verificador do Elevor.
// As listas ainda não se editam aqui (a gravação as mantém). The Manuscript, 01_FIRESTORE/COLECOES/erp-produtos.md.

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
    Estoques: aviso('O estoque, o custo médio e o mínimo e máximo por empresa virão com a ficha de Estoques.'),
    Formulações: aviso('As formulações (os componentes da peça) virão com a ficha de Formulações.'),
    'Imagens e Arquivos': aviso('As imagens e os arquivos dos produtos ficaram no servidor do Elevor; entram quando os arquivos forem extraídos.'),
  };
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
            {listas[nome]}
          </div>
        ))}
        {erro && <div className="mensagem erro">{erro}</div>}
        {mensagem && <div className="mensagem">{mensagem}</div>}
        <div className="botoes">
          <button className="btn primario" type="submit" disabled={gravando}>{gravando ? 'Gravando…' : 'Gravar'}</button>
          <button className="btn" type="button" onClick={() => navigate('/erp/produtos/novo')}>Novo</button>
          <button className="btn" type="button" onClick={() => navigate('/erp/produtos')}>Consultar</button>
          {p && <button className="btn" type="button" onClick={() => navigate('/erp/produtos/novo', { state: { copia: p.codigo } })}>Copiar</button>}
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
