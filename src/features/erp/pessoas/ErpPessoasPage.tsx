import { useMemo, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import AddCircleOutlineIcon from '@mui/icons-material/AddCircleOutline';
import ExpandLessIcon from '@mui/icons-material/ExpandLess';
import ExpandMoreIcon from '@mui/icons-material/ExpandMore';
import PersonOutlineOutlinedIcon from '@mui/icons-material/PersonOutlineOutlined';
import SearchIcon from '@mui/icons-material/Search';
import { formatarDocumento } from '../../portal-cliente/portalDominio';
import '../erpElevor.css';
import Paginacao from '../Paginacao';
import { UFS } from './pessoasExemplo';
import { useIndicePessoas } from './pessoasErp';
import { AVISO_PESSOAS, FILTROS_PESSOAS, filtrarPessoas, type FiltrosPessoas } from './pessoasRegras';

// /erp/pessoas: Consulta de Clientes e Fornecedores com dados reais (2026-12-08), no formato da CL_Clientes do Elevor: a Pesquisa (nome,
// nome fantasia ou CPF/CNPJ) com Pesquisar e Novo e o "Mais Filtros" (Código, Tipo, Papel, UF, Cidade e Situação). Lê só o índice
// compacto (pessoasErp.ts) e filtra no navegador. The Manuscript, 03_APLICACAO_WEB/01_ROTAS_E_NAVEGACAO.md#erp e
// 01_FIRESTORE/COLECOES/erp-pessoas.md.

export default function ErpPessoasPage() {
  const navigate = useNavigate();
  const { entradas, carregando, erro } = useIndicePessoas();
  const [form, setForm] = useState<FiltrosPessoas>(FILTROS_PESSOAS);
  const [aplicado, setAplicado] = useState<FiltrosPessoas>(FILTROS_PESSOAS);
  const [maisFiltros, setMaisFiltros] = useState(false);
  const [pagina, setPagina] = useState(0);
  const [porPagina, setPorPagina] = useState(25);
  const campo = (chave: keyof FiltrosPessoas) => ({ value: form[chave], onChange: (e: { target: { value: string } }) => setForm((f) => ({ ...f, [chave]: e.target.value })) });
  // Os campos de lista aplicam na hora, como no Elevor; os de texto, no Pesquisar.
  const aplicar = (f: FiltrosPessoas) => { setForm(f); setAplicado(f); setPagina(0); };
  const lista = (chave: keyof FiltrosPessoas) => ({ value: form[chave], onChange: (e: { target: { value: string } }) => aplicar({ ...form, [chave]: e.target.value }) });
  const linhas = useMemo(() => filtrarPessoas(entradas, aplicado), [entradas, aplicado]);

  return (
    <div className="erp-elevor">
      <div className="erp-aviso">{AVISO_PESSOAS}</div>
      <div className="consulta-cad largo">
        <form className="filtros-produtos" onSubmit={(e) => { e.preventDefault(); aplicar(form); }}>
          <label className="fp-rotulo" htmlFor="pessoas-pesquisa">Pesquisa:</label>
          <input id="pessoas-pesquisa" className="campo fp-largo" placeholder="nome, nome fantasia ou CPF/CNPJ" {...campo('busca')} autoFocus />
          <div className="fp-botoes">
            <button className="btn primario" type="submit"><SearchIcon /> Pesquisar</button>
            <button data-grava className="btn" type="button" onClick={() => navigate('/erp/pessoas/novo')}><AddCircleOutlineIcon /> Novo</button>
          </div>
          <div />
          <div className="fp-resto">
            <button className="btn" type="button" aria-expanded={maisFiltros} onClick={() => setMaisFiltros((m) => !m)}>
              Mais Filtros {maisFiltros ? <ExpandLessIcon /> : <ExpandMoreIcon />}
            </button>
          </div>
          {maisFiltros && <>
            <label className="fp-rotulo" htmlFor="pessoas-codigo">Código:</label>
            <input id="pessoas-codigo" className="campo fp-w359" inputMode="numeric" {...campo('codigo')} />
            <label className="fp-rotulo" htmlFor="pessoas-tipo">Tipo:</label>
            <select id="pessoas-tipo" className="campo" {...lista('tipo')}>
              <option value="">Todos</option><option value="F">Física</option><option value="J">Jurídica</option>
            </select>
            <div />

            <label className="fp-rotulo" htmlFor="pessoas-papel">Papel:</label>
            <select id="pessoas-papel" className="campo fp-w359" {...lista('papel')}>
              <option value="">Todos</option><option value="cliente">Cliente</option><option value="fornecedor">Fornecedor</option>
              <option value="transportador">Transportador</option>
            </select>
            <label className="fp-rotulo" htmlFor="pessoas-uf">UF:</label>
            <select id="pessoas-uf" className="campo" {...lista('uf')}>
              <option value="" />{UFS.map((u) => <option key={u}>{u}</option>)}
            </select>
            <div />

            <label className="fp-rotulo" htmlFor="pessoas-cidade">Cidade:</label>
            <input id="pessoas-cidade" className="campo fp-w359" {...campo('cidade')} />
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
            <tr><th className="icone-linha" /><th>Código</th><th>Descrição</th><th>Nome Fantasia</th><th>CPF/CNPJ</th><th>Cidade - UF</th><th>Telefone</th></tr>
          </thead>
          <tbody>
            {linhas.slice(pagina * porPagina, (pagina + 1) * porPagina).map((p) => (
              <tr key={p.codigo}>
                <td className="icone-linha"><Link to={`/erp/pessoas/${p.codigo}`} title={p.tipo === 'F' ? 'Física' : 'Jurídica'}><PersonOutlineOutlinedIcon /></Link></td>
                <td>{p.codigo}</td>
                <td><Link className="linha-link" to={`/erp/pessoas/${p.codigo}`}>{p.nome}</Link>{!p.ativo && <> <span className="etiqueta inativo">inativo</span></>}</td>
                <td>{p.fantasia}</td>
                <td>{formatarDocumento(p.documento)}</td>
                <td>{p.cidade}{p.uf ? ` - ${p.uf}` : ''}</td>
                <td>{p.telefone}</td>
              </tr>
            ))}
            {!linhas.length && <tr><td colSpan={7} className="vazio">{erro || (carregando ? 'Carregando…' : 'Nenhuma pessoa encontrada.')}</td></tr>}
          </tbody>
        </table>
        <Paginacao total={linhas.length} pagina={pagina} porPagina={porPagina} onPagina={setPagina}
          onPorPagina={(n) => { setPorPagina(n); setPagina(0); }} />
      </div>
    </div>
  );
}
