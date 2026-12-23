import { Fragment, useMemo, useState, type ReactNode } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import AddCircleOutlineIcon from '@mui/icons-material/AddCircleOutline';
import SearchIcon from '@mui/icons-material/Search';
import { useTituloPagina } from '../../../components/cabecalhoPagina';
import '../erpElevor.css';
import Paginacao from '../Paginacao';
import { useItensCatalogo } from '../cadastros/catalogosErp';
import { Opcoes } from '../estoques/campos';
import { data, moeda } from '../estoques/estoquesExemplo';
import { buscarAdiantamentos } from './chequesErp';
import { FILTRO_ADIANTAMENTOS, filtrarAdiantamentos, type FiltroAdiantamentos } from './chequesRegras';
import { AVISO_TITULOS_REAL, type TituloErp } from './titulosRegras';

// /erp/adiantamentos: Consulta de Adiantamentos/Empréstimos (FN_AdiantamentosConsulta do Elevor) com dados reais (Módulo 2 —
// Financeiro, parte 5, 2026-12-11). Como no Elevor (que liga cada adiantamento a um título) e no ERP do Samuel, o adiantamento é um
// título com a situação de tipo 99 (CRÉDITO/ADIANTAMENTO): a pagar = adiantamento recebido (de cliente), a receber = adiantamento
// concedido ou empréstimo. Novo abre o Lançamento de Títulos com essa situação; cancelar é o do título; o uso é a baixa. A consulta lê
// os títulos dessa situação (cerca de 400 no Elevor) e filtra aqui. The Manuscript, 03_APLICACAO_WEB/24_ERP_IMPLANTACAO.md.

const TIPOS = [{ valor: 'P' as const, rotulo: 'Pagar(Adiantamento Recebido)' }, { valor: 'R' as const, rotulo: 'Receber(Adiantamento Concedido)' }, { valor: 'A' as const, rotulo: 'Ambos' }];
const SITUACOES = [{ valor: 'abertos' as const, rotulo: 'Abertos' }, { valor: 'cancelados' as const, rotulo: 'Cancelados' }, { valor: 'ambos' as const, rotulo: 'Ambos' }];
const linha = (rotulo: string, campo: ReactNode) => <div className="form-linha"><div className="form-rotulo">{rotulo}</div><div className="form-controle">{campo}</div></div>;

export default function ErpAdiantamentosPage() {
  useTituloPagina('Consulta de Adiantamentos/Empréstimos');
  const navigate = useNavigate();
  const empresas = useItensCatalogo('empresas').itens;
  const situacoes = useItensCatalogo('situacoes-titulo').itens;
  const deAdiantamento = useMemo(() => situacoes.filter((s) => s.tipo === '99').map((s) => s.codigo), [situacoes]);
  const [f, setF] = useState<FiltroAdiantamentos>(FILTRO_ADIANTAMENTOS);
  const [titulos, setTitulos] = useState<TituloErp[] | null>(null);
  const [aplicado, setAplicado] = useState<FiltroAdiantamentos>(FILTRO_ADIANTAMENTOS);
  const [abertos, setAbertos] = useState<Set<string>>(new Set());
  const [pagina, setPagina] = useState(0);
  const [porPagina, setPorPagina] = useState(50);
  const [erro, setErro] = useState('');
  const [ocupado, setOcupado] = useState(false);
  const escolher = <K extends keyof FiltroAdiantamentos>(k: K) => (v: FiltroAdiantamentos[K]) => setF((x) => ({ ...x, [k]: v }));
  const abrir = (id: string) => setAbertos((a) => { const n = new Set(a); if (n.has(id)) n.delete(id); else n.add(id); return n; });
  const nomeEmpresa = (c: string) => empresas.find((e) => e.codigo === c)?.descricao ?? c;
  const pessoas = useMemo(() => [...new Map((titulos ?? []).map((t) => [t.pessoa, t.nomePessoa])).entries()].sort((a, b) => a[1].localeCompare(b[1], 'pt-BR')), [titulos]);
  const lista = titulos ? filtrarAdiantamentos(titulos, aplicado) : [];
  const visiveis = lista.slice(pagina * porPagina, (pagina + 1) * porPagina);
  const novo = () => navigate(`/erp/titulos/novo?tipo=${f.tipo === 'P' ? 'P' : 'R'}&situacao=${encodeURIComponent(deAdiantamento[0] ?? '')}`);

  const pesquisar = async () => {
    setAplicado(f);
    setPagina(0);
    if (titulos) return;
    setOcupado(true);
    try {
      setTitulos(await buscarAdiantamentos(deAdiantamento));
      setErro('');
    } catch {
      setErro('Não foi possível ler os adiantamentos.');
    } finally {
      setOcupado(false);
    }
  };

  return (
    <div className="erp-elevor">
      <div className="erp-aviso">{AVISO_TITULOS_REAL}</div>
      <form className="ficha-elevor largo adiantamentos-filtros" onSubmit={(e) => { e.preventDefault(); void pesquisar(); }}>
        {linha('Empresa:', (
          <select className="campo cheio" aria-label="Empresa" value={f.empresa} onChange={(e) => escolher('empresa')(e.target.value)}>
            <option value="" />{empresas.map((e) => <option key={e.codigo} value={e.codigo}>{e.descricao}</option>)}
          </select>
        ))}
        {linha('Cliente:', (
          <select className="campo cheio" aria-label="Cliente" value={f.pessoa} onChange={(e) => escolher('pessoa')(e.target.value)}>
            <option value="" />{pessoas.map(([codigo, nome]) => <option key={codigo} value={codigo}>{codigo} - {nome}</option>)}
          </select>
        ))}
        <div className="form-linha dupla">
          <div className="form-rotulo">Período:</div>
          <div className="form-controle">
            <input type="date" className="campo" aria-label="Período: de" value={f.de} onChange={(e) => escolher('de')(e.target.value)} /> a{' '}
            <input type="date" className="campo" aria-label="Período: até" value={f.ate} onChange={(e) => escolher('ate')(e.target.value)} />
          </div>
          <div className="form-rotulo">Número:</div>
          <div className="form-controle"><input className="campo cheio" aria-label="Número" value={f.numero} onChange={(e) => escolher('numero')(e.target.value)} /></div>
        </div>
        {linha('Tipo:', <Opcoes nome="tipo-adto" valor={f.tipo} onChange={escolher('tipo')} opcoes={TIPOS} />)}
        {linha('Situação:', <Opcoes nome="situacao-adto" valor={f.situacao} onChange={escolher('situacao')} opcoes={SITUACOES} />)}
        <div className="botoes">
          <button className="btn primario" type="submit" disabled={ocupado || !deAdiantamento.length}><SearchIcon /> Pesquisar</button>
          <button data-grava className="btn" type="button" disabled={!deAdiantamento.length} onClick={novo} title="Lançamento de Títulos com a situação Crédito/Adiantamento"><AddCircleOutlineIcon /> Novo</button>
        </div>
      </form>
      {erro && <div className="mensagem erro">{erro}</div>}
      {titulos && (
        <>
          <table className="grade adiantamentos-elevor">
            <thead>
              <tr><th className="seta" /><th>Número</th><th>Data</th><th className="num">Código</th><th>Cliente</th><th className="num">Valor</th><th className="num">Saldo</th><th /><th /></tr>
            </thead>
            <tbody>
              {visiveis.map((t) => (
                <Fragment key={t.codigo}>
                  <tr className={t.cancelamento ? 'cancelado' : undefined}>
                    <td className="seta">
                      <button type="button" className="link-botao" aria-expanded={abertos.has(t.codigo)} aria-label="Detalhes do adiantamento" onClick={() => abrir(t.codigo)}>{abertos.has(t.codigo) ? '▼' : '▶'}</button>
                    </td>
                    <td><Link className="linha-link" to={`/erp/titulos/${t.codigo}`}>{t.numero}</Link></td>
                    <td>{data(t.emissao)}</td><td className="num">{t.pessoa}</td><td>{t.nomePessoa}</td>
                    <td className="num">{moeda(t.valor)}</td><td className="num">{moeda(t.saldo)}</td>
                    <td className="tipo-adto">{t.tipo === 'P' ? 'Adiant. Recebido' : 'Adiant. Concedido'}</td>
                    <td><span className={`selo-situacao${t.cancelamento ? ' cancelado' : ''}`} title={t.cancelamento ? `Motivo: ${t.cancelamento.motivo}` : undefined}>{t.cancelamento ? 'Cancelado' : 'Normal'}</span></td>
                  </tr>
                  {abertos.has(t.codigo) && (
                    <tr className="linha-detalhe">
                      <td /><td colSpan={8}>
                        Empresa: {nomeEmpresa(t.empresa)} · Título: <Link className="linha-link" to={`/erp/titulos/${t.codigo}`}>{t.numero}/{t.sequencia}</Link>
                        {' '}· Vencimento: {data(t.vencimento)} · Usado: {moeda(t.cancelamento ? 0 : t.valor - t.saldo)}
                        {t.historico ? ` · ${t.historico}` : ''}{t.cancelamento ? ` · Motivo do cancelamento: ${t.cancelamento.motivo}` : ''}
                        {' '}· Cancelar e usar (baixa) ficam na ficha do título.
                      </td>
                    </tr>
                  )}
                </Fragment>
              ))}
              {!lista.length && <tr><td colSpan={9} className="vazio">Nenhum adiantamento.</td></tr>}
            </tbody>
            {lista.length > 0 && (
              <tfoot><tr className="linha-total"><td colSpan={6} className="num">Total Saldo:</td><td className="num">{moeda(lista.reduce((s, t) => s + t.saldo, 0))}</td><td colSpan={2} /></tr></tfoot>
            )}
          </table>
          <Paginacao total={lista.length} pagina={pagina} porPagina={porPagina} onPagina={setPagina} onPorPagina={(n) => { setPorPagina(n); setPagina(0); }} />
        </>
      )}
    </div>
  );
}
