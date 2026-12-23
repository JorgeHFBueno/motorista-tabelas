import { useMemo, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import ChatBubbleOutlineIcon from '@mui/icons-material/ChatBubbleOutline';
import ExpandLessIcon from '@mui/icons-material/ExpandLess';
import ExpandMoreIcon from '@mui/icons-material/ExpandMore';
import { useTituloPagina } from '../../../components/cabecalhoPagina';
import '../erpElevor.css';
import Paginacao from '../Paginacao';
import { useItensCatalogo } from '../cadastros/catalogosErp';
import { Opcoes } from '../estoques/campos';
import { data, hoje, moeda } from '../estoques/estoquesExemplo';
import { useIndicePessoas } from '../pessoas/pessoasErp';
import { buscarTitulos, useTitulosAbertos } from './titulosErp';
import { AVISO_TITULOS_REAL, buscaGeral, FILTRO_TITULOS, filtrarTitulos, opcao, vencido, type FiltroTitulos, type LinhaTitulo } from './titulosRegras';

// /erp/titulos: Consulta Contas a Pagar/Receber (FN_LancamentosConsulta do Elevor) com dados reais (Módulo 2 — Financeiro, parte 1,
// 2026-12-10). "Em aberto" lê a fonte dos abertos (titulosErp.ts; escolha E) e filtra no navegador; "Geral" busca no banco por
// período (emissão ou vencimento) ou pelo cliente. Tipo, Títulos, Empresa e Cliente no alto e "Mais Opções" na ordem do Elevor;
// embaixo, Novo | Pagar marcados (a baixa, /erp/baixa, parte 2). The Manuscript, 01_FIRESTORE/COLECOES/erp-financeiro.md.

const SEM_DADO = 'Ainda não existe no ERP; o filtro não é usado.';

export default function ErpTitulosPage() {
  useTituloPagina('Consulta Contas a Pagar/Receber');
  const navigate = useNavigate();
  const [f, setF] = useState<FiltroTitulos>(FILTRO_TITULOS);
  const [aplicado, setAplicado] = useState<FiltroTitulos>(FILTRO_TITULOS);
  const [geral, setGeral] = useState<{ linhas: LinhaTitulo[]; erro: string; buscando: boolean } | null>(null);
  const [mais, setMais] = useState(false);
  const [marcados, setMarcados] = useState<Set<string>>(new Set());
  const [pagina, setPagina] = useState(0);
  const [porPagina, setPorPagina] = useState(50);
  const tipos = (aplicado.tipo ? [aplicado.tipo] : ['P', 'R']) as Array<'P' | 'R'>;
  const abertos = useTitulosAbertos(aplicado.abertos === '1' ? tipos : []);
  const empresas = useItensCatalogo('empresas').itens;
  const contas = useItensCatalogo('contas-bancarias').itens;
  const situacoes = useItensCatalogo('situacoes-titulo').itens;
  const planos = useItensCatalogo('plano-contas').itens;
  const centros = useItensCatalogo('centros-custo').itens;
  const tiposDoc = useItensCatalogo('tipos-documento').itens;
  const pessoas = useIndicePessoas().entradas;
  const nomeEmpresa = useMemo(() => new Map(empresas.map((e) => [e.codigo, e.abreviatura || e.descricao])), [empresas]);
  const abrevDoc = useMemo(() => new Map(tiposDoc.map((d) => [d.codigo, d.abreviatura || d.descricao])), [tiposDoc]);
  // A coluna ST: em branco na situação normal (tipo 0 do Elevor), a abreviatura nas outras (descontado, crédito/adiantamento...).
  const marcaSituacao = useMemo(() => new Map(situacoes.map((s) => [s.codigo, s.tipo === '0' ? '' : s.abreviatura || s.descricao])), [situacoes]);

  const lista = useMemo(() => filtrarTitulos(aplicado.abertos === '1' ? abertos.linhas : geral?.linhas ?? [], aplicado), [abertos.linhas, geral, aplicado]);
  const erro = aplicado.abertos === '1' ? abertos.erro : geral?.erro ?? '';
  const carregando = aplicado.abertos === '1' ? abertos.carregando : Boolean(geral?.buscando);

  const escolher = (k: keyof FiltroTitulos) => (v: string) => setF((x) => ({ ...x, [k]: v }));
  const campo = (k: keyof FiltroTitulos, rotulo: string, classe: string) => (
    <input className={`campo ${classe}`} aria-label={rotulo} value={f[k]} onChange={(e) => escolher(k)(e.target.value)} />
  );
  const listaCat = (k: keyof FiltroTitulos, rotulo: string, itens: Array<Record<string, string>>, classe: string, filtro: (i: Record<string, string>) => boolean = () => true) => (
    <select className={`campo ${classe}`} aria-label={rotulo} value={f[k]} onChange={(e) => escolher(k)(e.target.value)}>
      <option value="" />{itens.filter(filtro).map((i) => <option key={i.codigo} value={i.codigo}>{opcao(i)}</option>)}
    </select>
  );
  const pesquisar = async () => {
    setAplicado(f);
    setMarcados(new Set());
    setPagina(0);
    if (f.abertos === '1') { setGeral(null); return; }
    const busca = buscaGeral(f);
    if (typeof busca === 'string') { setGeral({ linhas: [], erro: busca, buscando: false }); return; }
    setGeral({ linhas: [], erro: '', buscando: true });
    try {
      setGeral({ linhas: await buscarTitulos((f.tipo ? [f.tipo] : ['P', 'R']) as Array<'P' | 'R'>, busca), erro: '', buscando: false });
    } catch {
      setGeral({ linhas: [], erro: 'Não foi possível buscar os títulos.', buscando: false });
    }
  };
  const visiveis = lista.slice(pagina * porPagina, (pagina + 1) * porPagina);
  const selecionados = lista.filter((t) => marcados.has(t.codigo));
  const marcaveis = visiveis.filter((t) => t.saldo > 0 && (t.situacaoFinanceira === 'aberto' || t.situacaoFinanceira === 'parcial'));
  const marcar = (codigo: string, sim: boolean) => setMarcados((m) => { const n = new Set(m); if (sim) n.add(codigo); else n.delete(codigo); return n; });
  const dia = hoje();

  return (
    <div className="erp-elevor">
      <div className="erp-aviso">{AVISO_TITULOS_REAL}</div>
      <form className="consulta-titulos" onSubmit={(e) => { e.preventDefault(); void pesquisar(); }}>
        <div className="ct-topo">
          <div className="ct-linha">
            <span className="ct-rotulo">Tipo:</span>
            <Opcoes nome="tipo" valor={f.tipo} onChange={escolher('tipo')} opcoes={[{ valor: 'P', rotulo: 'Pagar' }, { valor: 'R', rotulo: 'Receber' }, { valor: '', rotulo: 'Ambos' }]} />
          </div>
          <div className="ct-linha">
            <span>Títulos:</span>
            <Opcoes nome="abertos" valor={f.abertos} onChange={escolher('abertos')} opcoes={[{ valor: '0', rotulo: 'Geral' }, { valor: '1', rotulo: 'Em aberto' }]} />
          </div>
          <div className="ct-linha">
            <span className="ct-rotulo">Empresa:</span>
            {listaCat('empresa', 'Empresa', empresas, 'ct-w450')}
          </div>
          <div />
          <div className="ct-linha">
            <span className="ct-rotulo">Cliente:</span>
            <input className="campo ct-w450" aria-label="Cliente" list="titulos-pessoas" placeholder="código ou nome"
              value={f.pessoa ? opcao(pessoas.find((p) => p.codigo === f.pessoa) as Record<string, string> | undefined, 'nome') || f.pessoa : ''}
              onChange={(e) => escolher('pessoa')(e.target.value.split(' - ')[0].trim())} />
            <datalist id="titulos-pessoas">{pessoas.map((p) => <option key={p.codigo} value={`${p.codigo} - ${p.nome}`} />)}</datalist>
          </div>
          <div className="ct-linha"><button className="btn primario" type="submit">Pesquisar</button></div>
        </div>
        <button type="button" className="link-botao" aria-expanded={mais} onClick={() => setMais((m) => !m)}>Mais Opções {mais ? <ExpandLessIcon /> : <ExpandMoreIcon />}</button>
        {mais && (
          <div className="ct-mais">
            <span className="ct-rot">Nosso Nro/Cod.Barras:</span>
            <div className="ct-ctl"><input className="campo ct-w400" aria-label="Nosso Nro/Cod.Barras" disabled title={SEM_DADO} /></div>
            <span className="ct-rot">Qualquer:</span>
            <div className="ct-ctl">{campo('qualquer', 'Qualquer', 'ct-w150')}</div>

            <span className="ct-rot">Número:</span>
            <div className="ct-ctl">{campo('numero', 'Número', 'ct-w100')}</div>
            <span className="ct-rot">Categoria:</span>
            <div className="ct-ctl"><select className="campo ct-w46" aria-label="Categoria" disabled title={SEM_DADO}><option /></select></div>

            <span className="ct-rot">Valor:</span>
            <div className="ct-ctl ct-resto">{campo('valorDe', 'Valor de', 'ct-w80 num')} a {campo('valorAte', 'Valor até', 'ct-w80 num')}</div>

            <span className="ct-rot">Período:</span>
            <div className="ct-ctl">
              <input type="date" className="campo" aria-label="Período: de" value={f.de} onChange={(e) => escolher('de')(e.target.value)} /> a{' '}
              <input type="date" className="campo" aria-label="Período: até" value={f.ate} onChange={(e) => escolher('ate')(e.target.value)} />
            </div>
            <div className="ct-ctl ct-span2">
              <Opcoes nome="periodo" valor={f.periodo} onChange={escolher('periodo')} opcoes={[{ valor: 'emissao', rotulo: 'Emissão' },
                { valor: 'vencimento', rotulo: 'Vencimento' }, { valor: 'programacao', rotulo: 'Programação' }]} />
            </div>

            <span className="ct-rot">Banco:</span>
            <div className="ct-ctl">{listaCat('banco', 'Banco', contas, 'ct-w298')}</div>
            <span className="ct-rot">Situação:</span>
            <div className="ct-ctl">{listaCat('situacao', 'Situação', situacoes, 'ct-w298')}</div>

            <span className="ct-rot">Plano de Contas:</span>
            <div className="ct-ctl">{listaCat('plano', 'Plano de Contas', planos, 'ct-w448', (i) => i.analitica === '1')}</div>
            <span className="ct-rot">Vendedor:</span>
            <div className="ct-ctl"><select className="campo ct-w298" aria-label="Vendedor" disabled title={SEM_DADO}><option /></select></div>

            <span className="ct-rot">Centro de Custo:</span>
            <div className="ct-ctl">{listaCat('centro', 'Centro de Custo', centros, 'ct-w348')}</div>
            <span className="ct-rot">Tipo Doc.:</span>
            <div className="ct-ctl">{listaCat('tipoDocumento', 'Tipo Doc.', tiposDoc, 'ct-w298', (i) => !f.tipo || i.tipo === f.tipo)}</div>
          </div>
        )}
      </form>
      <table className="grade titulos-elevor">
        <thead>
          <tr>
            <th>Cod</th><th>Cliente</th><th>Número</th><th>ST</th><th>Hist.</th><th>Seq.</th><th>Emp.</th><th>Doc.</th><th>Emissão</th><th>Dt. Prog.</th>
            <th className="num">Valor</th><th className="num">Saldo</th><th /><th>
              <input type="checkbox" aria-label="Marcar todos" checked={marcaveis.length > 0 && marcaveis.every((t) => marcados.has(t.codigo))}
                onChange={(e) => setMarcados(e.target.checked ? new Set(marcaveis.map((t) => t.codigo)) : new Set())} />
            </th>
          </tr>
        </thead>
        <tbody>
          {visiveis.map((t) => (
            <tr key={t.codigo} className={t.situacaoFinanceira === 'cancelado' ? 'cancelado' : undefined}>
              <td>{t.pessoa}</td>
              <td><Link className="linha-link" to={`/erp/titulos/${t.codigo}`}>{t.nomePessoa}</Link></td>
              <td>{t.numero}{t.tipo === 'R' && !aplicado.tipo ? <span className="etiqueta ok">R</span> : null}</td>
              <td>{t.situacaoFinanceira === 'cancelado' ? <span className="etiqueta cancelada">canc.</span> : marcaSituacao.get(t.situacao) ?? ''}</td>
              <td className="icone-hist" title={t.historico}><ChatBubbleOutlineIcon /></td>
              <td>{t.sequencia}{t.parcelas > 1 ? `/${t.parcelas}` : ''}</td>
              <td className="emp">{nomeEmpresa.get(t.empresa) ?? t.empresa}</td>
              <td>{abrevDoc.get(t.tipoDocumento) ?? t.tipoDocumento}</td>
              <td>{data(t.emissao)}</td>
              <td className={vencido(t, dia) ? 'negativo' : undefined}>{data(t.programacao || t.vencimento)}</td>
              <td className="num">{moeda(t.valor)}</td>
              <td className="num">{moeda(t.saldo)}</td>
              <td className="ver-pgtos"><Link className="linha-link" to={`/erp/titulos/${t.codigo}`}>Ver Pgtos</Link></td>
              <td><input type="checkbox" aria-label={`Marcar o título ${t.numero}/${t.sequencia}`} checked={marcados.has(t.codigo)}
                disabled={!(t.saldo > 0) || t.situacaoFinanceira === 'cancelado' || t.situacaoFinanceira === 'baixado'} onChange={(e) => marcar(t.codigo, e.target.checked)} /></td>
            </tr>
          ))}
          {!lista.length && <tr><td colSpan={14} className="vazio">{erro || (carregando ? 'Carregando…' : 'Nenhum título encontrado.')}</td></tr>}
        </tbody>
        {lista.length > 0 && (
          <tfoot>
            <tr className="linha-total">
              <td colSpan={10}>Total Duplicatas ({lista.length})</td>
              <td className="num">{moeda(lista.reduce((s, t) => s + t.valor, 0))}</td>
              <td className="num">{moeda(lista.reduce((s, t) => s + t.saldo, 0))}</td><td colSpan={2} />
            </tr>
          </tfoot>
        )}
      </table>
      <Paginacao total={lista.length} pagina={pagina} porPagina={porPagina} onPagina={setPagina} onPorPagina={(n) => { setPorPagina(n); setPagina(0); }} />
      <div className="ct-acoes">
        <button data-grava type="button" className="link-botao" onClick={() => navigate('/erp/titulos/novo')}>Novo</button>
        <span className="ct-sep">|</span>
        <button data-grava type="button" className="link-botao" disabled={!selecionados.length}
          title={selecionados.length ? 'Pagar ou receber os títulos marcados num recibo só' : 'Marque os títulos que quer pagar ou receber'}
          onClick={() => navigate(`/erp/baixa?titulos=${selecionados.map((t) => t.codigo).join(',')}`)}>
          {selecionados[0]?.tipo === 'R' ? 'Receber' : 'Pagar'} marcados{selecionados.length ? ` (${selecionados.length} · ${moeda(selecionados.reduce((s, t) => s + t.saldo, 0))})` : ''}
        </button>
      </div>
    </div>
  );
}
