import { Fragment, useEffect, useState, type ReactNode } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import SearchIcon from '@mui/icons-material/Search';
import { useTituloPagina } from '../../../components/cabecalhoPagina';
import '../erpElevor.css';
import Paginacao from '../Paginacao';
import { useItensCatalogo } from '../cadastros/catalogosErp';
import { data, hoje, moeda } from '../estoques/estoquesExemplo';
import { useIndicePessoas } from '../pessoas/pessoasErp';
import { opcao } from '../financeiro/titulosRegras';
import { AVISO_CONTABIL, consultarLancamentos } from './contabilidadeErp';
import { buscaDosLancamentos, filtrarLancamentos, filtroLancamentos, ORIGENS_CONTABIL, type FiltroLancamentos, type LancamentoContabil } from './contabilidadeRegras';

// /erp/contabilidade: Consulta de Lançamentos Contábeis (2026-12-15), só leitura, sobre erp-contabilidade (a contabilidade do Elevor). O
// Elevor não tinha esta tela no mapa do ERP do Samuel; ela segue o padrão das consultas do ERP (filtros em cima, grade, ▶ com as linhas
// de débito e crédito). Pesquisar busca pelo número; senão pela conta no período; senão pelo período (os 1.000 mais novos); empresa,
// origem e texto filtram o resultado. ?numero= abre já no lançamento (o link do Razão). The Manuscript, 01_FIRESTORE/COLECOES/erp-contabilidade.md.

const linha = (rotulo: string, campo: ReactNode) => <div className="form-linha"><div className="form-rotulo">{rotulo}</div><div className="form-controle">{campo}</div></div>;

export default function ErpLancamentosContabeisPage() {
  useTituloPagina('Consulta de Lançamentos Contábeis');
  const [params] = useSearchParams();
  const inicial = (): FiltroLancamentos => ({ ...filtroLancamentos(hoje()), numero: params.get('numero') ?? '' });
  const [f, setF] = useState<FiltroLancamentos>(inicial);
  const [lista, setLista] = useState<LancamentoContabil[] | null>(null);
  const [abertos, setAbertos] = useState<Set<string>>(new Set());
  const [pagina, setPagina] = useState(0);
  const [porPagina, setPorPagina] = useState(50);
  const [mensagem, setMensagem] = useState<{ texto: string; erro?: boolean } | null>(null);
  const [ocupado, setOcupado] = useState(false);
  const empresas = useItensCatalogo('empresas').itens;
  const planos = useItensCatalogo('plano-contas').itens;
  const historicos = useItensCatalogo('historicos').itens;
  const pessoas = useIndicePessoas().entradas;
  const nomePessoa = (c: string) => pessoas.find((p) => p.codigo === c)?.nome ?? '';
  const conta = (c: string) => { const p = planos.find((x) => x.codigo === c); return p ? `${p.conta} - ${p.descricao}` : c; };
  const mudar = (k: keyof FiltroLancamentos) => (v: string) => setF((x) => ({ ...x, [k]: v }));
  const abrir = (n: string) => setAbertos((a) => { const s = new Set(a); if (s.has(n)) s.delete(n); else s.add(n); return s; });

  const pesquisar = async (filtro: FiltroLancamentos) => {
    const busca = buscaDosLancamentos(filtro);
    if (typeof busca === 'string') return setMensagem({ texto: busca, erro: true });
    setOcupado(true);
    setMensagem(null);
    try {
      const { lista: achados, cheio } = await consultarLancamentos(busca);
      const r = filtrarLancamentos(achados, filtro);
      setLista(r);
      setPagina(0);
      setAbertos(new Set(busca.por === 'numero' ? r.map((l) => l.codigo) : []));
      if (cheio) setMensagem({ texto: 'A busca parou no limite de lançamentos; diminua o período para ver os outros.' });
    } catch {
      setMensagem({ texto: 'Não foi possível buscar os lançamentos.', erro: true });
    } finally {
      setOcupado(false);
    }
  };
  // Abre já pesquisando (o mês atual, ou o número do link).
  useEffect(() => { void pesquisar(inicial()); }, [params]); // eslint-disable-line react-hooks/exhaustive-deps

  return (
    <div className="erp-elevor">
      <div className="erp-aviso">{AVISO_CONTABIL}</div>
      <form className="ficha-elevor largo recibos-filtros" onSubmit={(e) => { e.preventDefault(); void pesquisar(f); }}>
        {linha('Empresa:', (
          <select className="campo cheio" aria-label="Empresa" value={f.empresa} onChange={(e) => mudar('empresa')(e.target.value)}>
            <option value="" />{empresas.map((e) => <option key={e.codigo} value={e.codigo}>{opcao(e)}</option>)}
          </select>
        ))}
        {linha('Período:', (
          <>
            <input type="date" className="campo" aria-label="Período: de" value={f.de} onChange={(e) => mudar('de')(e.target.value)} /> a{' '}
            <input type="date" className="campo" aria-label="Período: até" value={f.ate} onChange={(e) => mudar('ate')(e.target.value)} />
          </>
        ))}
        {linha('Conta:', (
          <select className="campo cheio" aria-label="Conta" value={f.conta} onChange={(e) => mudar('conta')(e.target.value)}>
            <option value="" />{planos.filter((p) => p.analitica === '1').sort((x, y) => x.conta.localeCompare(y.conta, 'pt-BR', { numeric: true })).map((p) => <option key={p.codigo} value={p.codigo}>{`${p.conta} - ${p.descricao}`}</option>)}
          </select>
        ))}
        {linha('Origem:', (
          <select className="campo" aria-label="Origem" value={f.origem} onChange={(e) => mudar('origem')(e.target.value)}>
            <option value="">Todas</option>{Object.entries(ORIGENS_CONTABIL).map(([v, r]) => <option key={v} value={v}>{r}</option>)}
          </select>
        ))}
        {linha('Histórico:', <input className="campo medio" aria-label="Texto do histórico" value={f.texto} onChange={(e) => mudar('texto')(e.target.value)} />)}
        {linha('Número Lançamento:', <input className="campo mini" aria-label="Número Lançamento" inputMode="numeric" value={f.numero} onChange={(e) => mudar('numero')(e.target.value)} />)}
        <div className="botoes"><button className="btn primario" type="submit" disabled={ocupado}><SearchIcon /> Pesquisar</button></div>
      </form>
      <p className="muted small">Pesquise pelo número, pela conta no período ou só pelo período; empresa, origem e histórico filtram o resultado.</p>
      {mensagem && <div className={`mensagem${mensagem.erro ? ' erro' : ''}`}>{mensagem.texto}</div>}
      <table className="grade compacta">
        <thead>
          <tr>
            <th className="seta" /><th className="num">Lançamento</th><th>Data</th><th>Emp.</th><th>Origem</th><th>Histórico</th><th>Cliente/Fornecedor</th><th className="num">Valor</th>
          </tr>
        </thead>
        <tbody>
          {(lista ?? []).slice(pagina * porPagina, (pagina + 1) * porPagina).map((l) => (
            <Fragment key={l.codigo}>
              <tr>
                <td className="seta">
                  <button type="button" className="link-botao" aria-expanded={abertos.has(l.codigo)} aria-label="Débitos e créditos" onClick={() => abrir(l.codigo)}>{abertos.has(l.codigo) ? '▼' : '▶'}</button>
                </td>
                <td className="num">{l.numero}</td>
                <td>{data(l.data)}</td>
                <td>{l.empresa}</td>
                <td>{ORIGENS_CONTABIL[l.origem.tipo]}</td>
                <td>{[historicos.find((h) => h.codigo === l.historico)?.descricao, l.complemento].filter(Boolean).join(' · ')}</td>
                <td>{l.pessoa ? `${l.pessoa} - ${nomePessoa(l.pessoa)}` : ''}</td>
                <td className="num">{moeda(l.valor)}</td>
              </tr>
              {abertos.has(l.codigo) && (
                <tr className="linha-detalhe">
                  <td /><td colSpan={7}>
                    <table className="grade compacta">
                      <thead><tr><th>D/C</th><th>Conta</th><th>Centro</th><th className="num">Débito</th><th className="num">Crédito</th></tr></thead>
                      <tbody>
                        {l.linhas.map((x, i) => (
                          <tr key={i}>
                            <td>{x.natureza}</td><td>{conta(x.conta)}</td><td>{x.centro}</td>
                            <td className="num">{x.natureza === 'D' ? moeda(x.valor) : ''}</td><td className="num">{x.natureza === 'C' ? moeda(x.valor) : ''}</td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                    <div className="small">
                      {l.origem.titulo && <>Título: <Link className="linha-link" to={`/erp/titulos/${l.origem.titulo}`}>{l.origem.titulo}</Link> · </>}
                      {l.origem.baixa && <>Baixa nº {l.origem.baixa} (Elevor) · </>}
                      {l.origem.movimento && <>Lançamento no banco nº {l.origem.movimento} (Elevor) · </>}
                      {l.origem.numeroNota && <>Nota nº {l.origem.numeroNota} · </>}
                      Origem: {ORIGENS_CONTABIL[l.origem.tipo]}
                    </div>
                  </td>
                </tr>
              )}
            </Fragment>
          ))}
          {lista && !lista.length && <tr><td colSpan={8} className="vazio">Nenhum lançamento.</td></tr>}
          {!lista && <tr><td colSpan={8} className="vazio">{ocupado ? 'Buscando…' : ''}</td></tr>}
        </tbody>
      </table>
      <Paginacao total={lista?.length ?? 0} pagina={pagina} porPagina={porPagina} onPagina={setPagina} onPorPagina={(n) => { setPorPagina(n); setPagina(0); }} />
    </div>
  );
}
