import { useEffect, useMemo, useState, type ReactNode } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import AddCircleOutlineIcon from '@mui/icons-material/AddCircleOutline';
import SearchIcon from '@mui/icons-material/Search';
import { useTituloPagina } from '../../../components/cabecalhoPagina';
import '../erpElevor.css';
import { useCatalogos } from '../cadastros/catalogosErp';
import { Opcoes } from '../estoques/campos';
import { data, moeda } from '../estoques/estoquesExemplo';
import { opcao } from '../financeiro/titulosRegras';
import { AVISO_GRAVA, DIA_DOS_DADOS, usePesquisa, usePessoasPorCodigo, useProdutosPorCodigo } from '../leituraErp';
import Paginacao from '../Paginacao';
import CampoPessoa from './CampoPessoa';
import { buscarNotas } from './notasErp';
import { buscaDasNotas, ehGerencial, FILTRO_NOTAS, filtrarNotas, linkDaNota, rotuloModelo, SITUACOES_NOTA, type FiltroNotas } from './notasRegras';

// /erp/notas: Consulta de Notas (CL_Notas do Elevor) com dados reais (erp-notas; 2026-12-23), só consulta. Pesquisar busca pelo número ou
// pela chave; senão pelo cliente; senão pelo período; os outros filtros são no navegador (notasRegras.ts). Abre já no último mês do backup.
// Duas em cada três notas são gerenciais (modelo GER, sem SEFAZ): a coluna e o filtro Modelo separam das fiscais. Saíram da grade as colunas
// E-mail, Danfe e XML, que não têm dado importado. The Manuscript, 01_FIRESTORE/COLECOES/erp-comercial.md.

const PADRAO: FiltroNotas = { ...FILTRO_NOTAS, de: `${DIA_DOS_DADOS.slice(0, 7)}-01`, ate: DIA_DOS_DADOS };
const CATALOGOS = ['empresas', 'naturezas-operacao', 'vendedores', 'centros-custo'];

/** Lê e devolve com o filtro usado, para a grade não misturar o filtro novo com as notas da pesquisa anterior. */
async function ler(f: FiltroNotas) {
  const busca = buscaDasNotas(f);
  return { filtro: f, ...(typeof busca === 'string' ? { lista: [], aviso: busca } : await buscarNotas(busca)) };
}

export default function ErpNotasPage() {
  useTituloPagina('Consulta de Notas');
  const navigate = useNavigate();
  const [f, setF] = useState<FiltroNotas>(PADRAO);
  const [pagina, setPagina] = useState(0);
  const [porPagina, setPorPagina] = useState(50);
  const { resultado, carregando, erro, pesquisar } = usePesquisa(ler);
  const { empresas = [], 'naturezas-operacao': naturezas = [], vendedores = [], 'centros-custo': centros = [] } = useCatalogos(CATALOGOS);
  const { pessoas } = usePessoasPorCodigo();
  const { produtos } = useProdutosPorCodigo();
  useEffect(() => { pesquisar(PADRAO); }, [pesquisar]);

  const porNatureza = useMemo(() => new Map(naturezas.map((n) => [n.codigo, n])), [naturezas]);
  const lista = useMemo(() => (resultado ? filtrarNotas(resultado.lista, resultado.filtro, {
    naturezas: porNatureza, nomePessoa: (c) => pessoas.get(c)?.nome ?? '', descricaoProduto: (c) => produtos.get(c)?.descricao ?? '',
  }) : []), [resultado, porNatureza, pessoas, produtos]);

  const escolher = (k: keyof FiltroNotas) => (v: string) => setF((x) => ({ ...x, [k]: v }));
  const campo = (k: keyof FiltroNotas, rotulo: string, classe = 'campo cheio', dica?: string) => (
    <input className={classe} aria-label={rotulo} title={dica} value={f[k]} onChange={(e) => escolher(k)(e.target.value)} />
  );
  const listaCat = (k: keyof FiltroNotas, rotulo: string, itens: Array<Record<string, string>>, vazio = '', nome = 'descricao') => (
    <select className="campo cheio" aria-label={rotulo} value={f[k]} onChange={(e) => escolher(k)(e.target.value)}>
      <option value="">{vazio}</option>{itens.map((i) => <option key={i.codigo} value={i.codigo}>{opcao(i, nome)}</option>)}
    </select>
  );
  const marca = (k: 'compras' | 'vendas', rotulo: string) => (
    <label className="opcao caixa-borda"><input type="checkbox" checked={f[k] === '1'} onChange={(e) => escolher(k)(e.target.checked ? '1' : '')} /> {rotulo}</label>
  );
  const dupla = (r1: string, c1: ReactNode, r2: string, c2: ReactNode) => (
    <div className="form-linha dupla">
      <div className="form-rotulo">{r1}</div><div className="form-controle">{c1}</div>
      <div className="form-rotulo">{r2}</div><div className="form-controle">{c2}</div>
    </div>
  );
  const linha = (r: string, c: ReactNode) => <div className="form-linha"><div className="form-rotulo">{r}</div><div className="form-controle">{c}</div></div>;
  const nomeEmpresa = (c: string | undefined) => { const e = empresas.find((x) => x.codigo === c); return e ? e.abreviatura || e.descricao : c ?? ''; };
  const visiveis = lista.slice(pagina * porPagina, (pagina + 1) * porPagina);

  return (
    <div className="erp-elevor">
      <div className="erp-aviso">{AVISO_GRAVA}</div>
      <form className="consulta-notas" onSubmit={(e) => { e.preventDefault(); pesquisar(f); setPagina(0); }}>
        {dupla('Empresa:', listaCat('empresa', 'Empresa', empresas, 'Todas'), 'Cliente:',
          <CampoPessoa classe="campo cheio cn-cliente" valor={f.pessoa} onChange={escolher('pessoa')} pessoas={pessoas} />)}
        {dupla('Número:', campo('numero', 'Número', 'campo cheio', 'O número da nota ou a chave de acesso (44 dígitos)'), 'Modelo:', (
          <Opcoes nome="modelo" valor={f.modelo} onChange={escolher('modelo')}
            opcoes={[{ valor: '', rotulo: 'Todos' }, { valor: '55', rotulo: 'NF-e' }, { valor: 'NFS', rotulo: 'NFS-e' }, { valor: 'GER', rotulo: 'Gerencial' },
              { valor: 'outros', rotulo: 'Outros' }, { valor: 'referenciada', rotulo: 'Referenciada' }]} />
        ))}
        {dupla('Série:', campo('serie', 'Série'), '', null)}
        {linha('Produto:', campo('produto', 'Produto', 'campo cheio', 'O código ou uma parte da descrição'))}
        {linha('Descrição Produto:', campo('descricaoProduto', 'Descrição Produto'))}
        {linha('Naturezas:', <>{listaCat('natureza', 'Naturezas', naturezas)}{marca('compras', 'Compras')}{marca('vendas', 'Vendas')}</>)}
        {dupla('Tipo:', <Opcoes nome="tipo" valor={f.tipo} onChange={escolher('tipo')} opcoes={[{ valor: '', rotulo: 'Todas' }, { valor: 'E', rotulo: 'Entrada' }, { valor: 'S', rotulo: 'Saída' }]} />,
          'Situação:', <Opcoes nome="situacao" valor={f.situacao} onChange={escolher('situacao')} opcoes={[{ valor: '', rotulo: 'Todas' }, { valor: 'normal', rotulo: 'Normal' }, { valor: 'cancelada', rotulo: 'Canceladas' }]} />)}
        {dupla('Período:', (
          <div className="coluna-campo">
            <Opcoes nome="periodo" valor={f.periodo} onChange={escolher('periodo')}
              opcoes={[{ valor: 'emissao', rotulo: 'Data Emissão' }, { valor: 'entrada', rotulo: 'Data Entrada' }, { valor: 'saida', rotulo: 'Data Saída' }]} />
            <div className="linha-datas">
              <input type="date" className="campo curto" aria-label="Período: de" value={f.de} onChange={(e) => escolher('de')(e.target.value)} /> a{' '}
              <input type="date" className="campo curto" aria-label="Período: até" value={f.ate} onChange={(e) => escolher('ate')(e.target.value)} />
            </div>
          </div>
        ), 'CFOP:', campo('cfop', 'CFOP', 'campo curto'))}
        {linha('Vendedor:', listaCat('vendedor', 'Vendedor', vendedores, '', 'nome'))}
        {linha('Mensagem:', campo('mensagem', 'Mensagem'))}
        {linha('Centros de Custo:', listaCat('centro', 'Centros de Custo', centros))}
        <div className="botoes">
          <button className="btn primario" type="submit" disabled={carregando}><SearchIcon /> Pesquisar</button>
          <button data-grava className="btn" type="button" onClick={() => navigate('/erp/notas/emissao')}><AddCircleOutlineIcon /> Emissão de Nota Fiscal</button>
          <button data-grava className="btn" type="button" onClick={() => navigate('/erp/notas/entrada')}><AddCircleOutlineIcon /> Entrada de Fornecedor (XML)</button>
        </div>
      </form>
      <p className="muted small">Pesquise pelo número ou pela chave (o período e a situação não contam), pelo cliente ou pelo período; os outros campos filtram o resultado.</p>
      {(erro || resultado?.aviso) && <div className={`mensagem${erro ? ' erro' : ''}`}>{erro || resultado?.aviso}</div>}
      <table className="grade notas-elevor">
        <thead>
          <tr>
            <th>Número</th><th>Modelo</th><th>Tipo</th><th>Data Emissão</th><th>Série</th><th>Emp.</th><th>Cod.</th><th>Cliente</th><th>Natureza</th><th className="num">Valor Total</th>
            <th>Situação</th><th>CC-e</th>
          </tr>
        </thead>
        <tbody>
          {!carregando && visiveis.map((n) => (
            <tr key={n.codigo} title={`Código ${n.codigo} · ${n.entrada ? `entrada em ${data(n.entrada)} · ` : ''}${n.itens?.length ?? 0} itens`}>
              <td><Link className="linha-link" to={linkDaNota(n.codigo)}>{n.numero}</Link></td>
              <td>{ehGerencial(n) ? <span className="etiqueta" title="Nota gerencial: não existe na SEFAZ">Gerencial</span> : rotuloModelo(n.modelo)}</td>
              <td>{n.tipo === 'E' ? 'Entrada' : 'Saída'}</td><td>{data(n.emissao)}</td><td>{n.serie}</td><td>{nomeEmpresa(n.empresa)}</td><td>{n.pessoa}</td>
              <td><Link className="linha-link" to={linkDaNota(n.codigo)}>{pessoas.get(n.pessoa ?? '')?.nome ?? ''}</Link></td>
              <td className="natureza">{porNatureza.get(n.natureza ?? '')?.descricao ?? n.natureza}</td><td className="num">{moeda(n.valorTotal ?? 0)}</td>
              <td><span className={`selo-situacao${n.situacao === 'normal' ? '' : ' cancelado'}`}>{SITUACOES_NOTA[n.situacao]}</span></td>
              <td>{n.cartasCorrecao?.length ?? ''}</td>
            </tr>
          ))}
          {(carregando || !lista.length) && <tr><td colSpan={12} className="vazio">{carregando ? 'Buscando…' : 'Nenhuma nota com esses filtros.'}</td></tr>}
        </tbody>
      </table>
      <Paginacao total={lista.length} pagina={pagina} porPagina={porPagina} onPagina={setPagina} onPorPagina={(n) => { setPorPagina(n); setPagina(0); }} />
    </div>
  );
}
