import { useMemo, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import AddCircleOutlineIcon from '@mui/icons-material/AddCircleOutline';
import ExpandLessIcon from '@mui/icons-material/ExpandLess';
import ExpandMoreIcon from '@mui/icons-material/ExpandMore';
import Inventory2OutlinedIcon from '@mui/icons-material/Inventory2Outlined';
import SearchIcon from '@mui/icons-material/Search';
import '../erpElevor.css';
import Paginacao from '../Paginacao';
import { num } from '../estoques/estoquesExemplo';
import { useCatalogosProduto, useIndiceFormulacoes, useIndiceProdutos } from './produtosErp';
import { AVISO_PRODUTOS, FILTROS_PADRAO, filtrarProdutos, SINAIS_ESTOQUE, TIPOS, type FiltrosProdutos } from './produtosRegras';

// /erp/produtos: Consulta de Produtos com dados reais (2026-12-07), no formato da CL_Produtos do Elevor: a Pesquisa com Pesquisar e
// Novo e o "Mais Filtros" (Código, Referência, Grupo com os de dentro, Marca, Tipo, Estoque, Componente e Situação). Lê só o índice
// compacto (produtosErp.ts) e filtra no navegador; o filtro Componente lê também o índice das formulações. O estoque é o próprio
// (tipo 1) somado nas empresas, da posição do backup do Elevor. The Manuscript,
// 03_APLICACAO_WEB/01_ROTAS_E_NAVEGACAO.md#erp e 01_FIRESTORE/COLECOES/erp-produtos.md.

export default function ErpProdutosPage() {
  const navigate = useNavigate();
  const { entradas, carregando, erro } = useIndiceProdutos();
  const { catalogos } = useCatalogosProduto();
  const [form, setForm] = useState<FiltrosProdutos>(FILTROS_PADRAO);
  const [aplicado, setAplicado] = useState<FiltrosProdutos>(FILTROS_PADRAO);
  const [maisFiltros, setMaisFiltros] = useState(false);
  const [pagina, setPagina] = useState(0);
  const [porPagina, setPorPagina] = useState(25);
  const campo = (chave: keyof FiltrosProdutos) => ({ value: form[chave], onChange: (e: { target: { value: string } }) => setForm((f) => ({ ...f, [chave]: e.target.value })) });
  // Os campos de lista aplicam na hora, como no Elevor; os de texto, no Pesquisar.
  const aplicar = (f: FiltrosProdutos) => { setForm(f); setAplicado(f); setPagina(0); };
  const lista = (chave: keyof FiltrosProdutos) => ({ value: form[chave], onChange: (e: { target: { value: string } }) => aplicar({ ...form, [chave]: e.target.value }) });

  const { formulacoes } = useIndiceFormulacoes(Boolean(aplicado.componente.trim()));
  const linhas = useMemo(() => filtrarProdutos(entradas, aplicado, catalogos.grupos, formulacoes), [entradas, aplicado, catalogos.grupos, formulacoes]);
  const grupos = useMemo(() => [...catalogos.caminhos].sort((a, b) => a[1].localeCompare(b[1], 'pt-BR')), [catalogos.caminhos]);

  return (
    <div className="erp-elevor">
      <div className="erp-aviso">{AVISO_PRODUTOS}</div>
      <div className="consulta-cad largo">
        <form className="filtros-produtos" onSubmit={(e) => { e.preventDefault(); aplicar(form); }}>
          <label className="fp-rotulo" htmlFor="produtos-pesquisa">Pesquisa:</label>
          <input id="produtos-pesquisa" className="campo fp-largo" placeholder="código, descrição, descrição reduzida ou referência" {...campo('busca')} autoFocus />
          <div className="fp-botoes">
            <button className="btn primario" type="submit"><SearchIcon /> Pesquisar</button>
            <button data-grava className="btn" type="button" onClick={() => navigate('/erp/produtos/novo')}><AddCircleOutlineIcon /> Novo</button>
          </div>
          <div />
          <div className="fp-resto">
            <button className="btn" type="button" aria-expanded={maisFiltros} onClick={() => setMaisFiltros((m) => !m)}>
              Mais Filtros {maisFiltros ? <ExpandLessIcon /> : <ExpandMoreIcon />}
            </button>
          </div>
          {maisFiltros && <>
            <label className="fp-rotulo" htmlFor="produtos-codigo">Código:</label>
            <input id="produtos-codigo" className="campo fp-w359" inputMode="numeric" {...campo('codigo')} />
            <label className="fp-rotulo" htmlFor="produtos-referencia">Referência:</label>
            <input id="produtos-referencia" className="campo" {...campo('referencia')} />
            <div />

            <label className="fp-rotulo" htmlFor="produtos-grupo">Grupo:</label>
            <select id="produtos-grupo" className="campo fp-877" {...lista('grupo')}>
              <option value="" />{grupos.map(([codigo, caminho]) => <option key={codigo} value={codigo}>{caminho}</option>)}
            </select>
            <label className="fp-rotulo" htmlFor="produtos-marca">Marca:</label>
            <select id="produtos-marca" className="campo fp-877" {...lista('marca')}>
              <option value="" />{catalogos.marcas.map((m) => <option key={m}>{m}</option>)}
            </select>

            <label className="fp-rotulo" htmlFor="produtos-tipo">Tipo:</label>
            <select id="produtos-tipo" className="campo fp-w359" {...lista('tipo')}>
              <option value="" />{Object.entries(TIPOS).map(([valor, rotulo]) => <option key={valor} value={valor}>{rotulo}</option>)}
            </select>
            <label className="fp-rotulo" htmlFor="produtos-estoque">Estoque:</label>
            <select id="produtos-estoque" className="campo fp-w359" title="O estoque próprio, somado nas empresas" {...lista('estoque')}>
              <option value="" />{SINAIS_ESTOQUE.map((s) => <option key={s.valor} value={s.valor}>{s.rotulo}</option>)}
            </select>
            <div />

            <label className="fp-rotulo" htmlFor="produtos-componente">Componente:</label>
            <input id="produtos-componente" className="campo fp-877" placeholder="código ou descrição do componente" {...campo('componente')} />
            <span className="fp-rotulo">Situação:</span>
            <div className="opcoes">
              {([['todos', 'Todos'], ['ativos', 'Ativos'], ['inativos', 'Inativos']] as const).map(([valor, rotulo]) => (
                <label key={valor} className="opcao">
                  <input type="radio" name="situacao" checked={form.situacao === valor} onChange={() => aplicar({ ...form, situacao: valor })} /> {rotulo}
                </label>
              ))}
            </div>
            <div />
          </>}
        </form>

        <table className="grade">
          <thead>
            <tr>
              <th className="icone-linha" /><th>Código</th><th>Produto</th><th>Referência</th><th>NCM</th><th>UN</th><th>Grupo</th><th>Marca</th>
              <th className="num">Estoque</th><th className="num">Custo</th><th className="num">Preço Venda</th>
            </tr>
          </thead>
          <tbody>
            {linhas.slice(pagina * porPagina, (pagina + 1) * porPagina).map((p) => (
              <tr key={p.codigo}>
                <td className="icone-linha">
                  <Link to={`/erp/produtos/${p.codigo}`} title={TIPOS[p.tipo] ?? ''}><Inventory2OutlinedIcon /></Link>
                </td>
                <td>{p.codigo}</td>
                <td><Link className="linha-link" to={`/erp/produtos/${p.codigo}`}>{p.descricao}</Link>{!p.ativo && <> <span className="etiqueta inativo">inativo</span></>}</td>
                <td>{p.referencia}</td>
                <td>{p.ncm}</td>
                <td>{p.unidade}</td>
                <td>{catalogos.caminhos.get(p.grupo) ?? p.grupo}</td>
                <td>{p.marca}</td>
                <td className={`num${(p.estoque ?? 0) < 0 ? ' negativo' : ''}`}>{num(p.estoque ?? 0)}</td>
                <td className="num">{p.custo ? num(p.custo) : ''}</td>
                <td className="num">{p.preco ? num(p.preco) : ''}</td>
              </tr>
            ))}
            {!linhas.length && <tr><td colSpan={11} className="vazio">{erro || (carregando ? 'Carregando…' : 'Nenhum produto encontrado.')}</td></tr>}
          </tbody>
        </table>
        <Paginacao total={linhas.length} pagina={pagina} porPagina={porPagina} onPagina={setPagina}
          onPorPagina={(n) => { setPorPagina(n); setPagina(0); }} />
      </div>
    </div>
  );
}
