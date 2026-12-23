import { Fragment, useEffect, useState, type ReactNode } from 'react';
import { Link } from 'react-router-dom';
import SearchIcon from '@mui/icons-material/Search';
import { useTituloPagina } from '../../../components/cabecalhoPagina';
import '../erpElevor.css';
import Paginacao from '../Paginacao';
import { useItensCatalogo } from '../cadastros/catalogosErp';
import { Opcoes } from '../estoques/campos';
import { data, hoje, moeda } from '../estoques/estoquesExemplo';
import { useIndicePessoas } from '../pessoas/pessoasErp';
import {
  buscaDosRecibos, filtrarRecibosErp, filtroRecibos, numeroDoRecibo, pessoasDoRecibo, SITUACOES_RECIBO, TIPOS_RECIBO, type FiltroRecibos, type ReciboConsulta,
} from './baixasRegras';
import { consultarRecibos } from './titulosErp';
import { AVISO_TITULOS_REAL, opcao } from './titulosRegras';

// /erp/recibos: Consulta de Recibos (FN_Recibos do Elevor) com dados reais (erp-recibos, 2026-12-15), como a do ERP do Samuel: filtros
// e grade do Elevor, ▶ com os títulos e a conta do recibo, Excluir e Imprimir. Pesquisar busca pelo número do recibo (o código e o
// número do Elevor), senão pelo cliente, senão pelo período (os 1.000 mais novos); os outros campos filtram o resultado. Excluir abre a Exclusão
// de Baixas com o recibo (lá a Function erpBaixaExcluir desfaz o recibo inteiro; conciliado não sai). O recibo do adiantamento e os
// cancelados não se excluem aqui. Fora: o Recibo Avulso (sem título nem banco), que a Ledur nunca usou no Elevor (nenhum dos 4.605
// recibos), e o usuário e a data de criação dos recibos do Elevor, que não vieram. The Manuscript, 01_FIRESTORE/COLECOES/erp-financeiro.md.

const linha = (rotulo: string, campo: ReactNode) => <div className="form-linha"><div className="form-rotulo">{rotulo}</div><div className="form-controle">{campo}</div></div>;

export default function ErpRecibosPage() {
  useTituloPagina('Consulta de Recibos');
  const [f, setF] = useState<FiltroRecibos>(() => filtroRecibos(hoje()));
  const [lista, setLista] = useState<ReciboConsulta[] | null>(null);
  const [abertos, setAbertos] = useState<Set<string>>(new Set());
  const [pagina, setPagina] = useState(0);
  const [porPagina, setPorPagina] = useState(50);
  const [mensagem, setMensagem] = useState<{ texto: string; erro?: boolean } | null>(null);
  const [ocupado, setOcupado] = useState(false);
  const empresas = useItensCatalogo('empresas').itens;
  const contas = useItensCatalogo('contas-bancarias').itens;
  const pessoas = useIndicePessoas().entradas;
  const nomeDe = (codigo: string) => pessoas.find((p) => p.codigo === codigo)?.nome ?? '';
  const nomeEmpresa = (c: string) => empresas.find((x) => x.codigo === c)?.descricao ?? c;
  const nomeConta = (c: string) => opcao(contas.find((x) => x.codigo === c)) || c;
  const mudar = (k: keyof FiltroRecibos) => (v: string) => setF((x) => ({ ...x, [k]: v }));
  const abrir = (c: string) => setAbertos((a) => { const s = new Set(a); if (s.has(c)) s.delete(c); else s.add(c); return s; });

  const pesquisar = async (filtro: FiltroRecibos) => {
    const busca = buscaDosRecibos(filtro);
    if (typeof busca === 'string') return setMensagem({ texto: busca, erro: true });
    setOcupado(true);
    setMensagem(null);
    try {
      const achados = await consultarRecibos(busca);
      const r = filtrarRecibosErp(achados, filtro);
      setLista(r);
      setPagina(0);
      setAbertos(new Set());
      if (busca.por === 'periodo' && achados.length >= 1000) setMensagem({ texto: 'Mostrando os 1.000 recibos mais novos do período; diminua o período para ver os outros.' });
    } catch {
      setMensagem({ texto: 'Não foi possível buscar os recibos.', erro: true });
    } finally {
      setOcupado(false);
    }
  };
  // Abre já pesquisando os últimos 30 dias.
  useEffect(() => { void pesquisar(filtroRecibos(hoje())); }, []);

  return (
    <div className="erp-elevor">
      <div className="erp-aviso">{AVISO_TITULOS_REAL}</div>
      <form className="ficha-elevor largo recibos-filtros" onSubmit={(e) => { e.preventDefault(); void pesquisar(f); }}>
        {linha('Empresa:', (
          <select className="campo cheio" aria-label="Empresa" value={f.empresa} onChange={(e) => mudar('empresa')(e.target.value)}>
            <option value="" />{empresas.map((e) => <option key={e.codigo} value={e.codigo}>{opcao(e)}</option>)}
          </select>
        ))}
        {linha('Cliente:', (
          <>
            <input className="campo mini" aria-label="Código do cliente/fornecedor" inputMode="numeric" title="Código" value={f.pessoa}
              onChange={(e) => mudar('pessoa')(e.target.value.replace(/\D/g, ''))} />{' '}
            <input className="campo medio" aria-label="Cliente" readOnly tabIndex={-1} value={f.pessoa ? nomeDe(f.pessoa) || 'código não encontrado' : ''} />
          </>
        ))}
        {linha('Período:', (
          <>
            <input type="date" className="campo" aria-label="Período: de" value={f.de} onChange={(e) => mudar('de')(e.target.value)} /> a{' '}
            <input type="date" className="campo" aria-label="Período: até" value={f.ate} onChange={(e) => mudar('ate')(e.target.value)} />
          </>
        ))}
        {linha('Número Recibo:', <input className="campo mini" aria-label="Número Recibo" inputMode="numeric" value={f.numero} onChange={(e) => mudar('numero')(e.target.value)} />)}
        {linha('Número Título:', <input className="campo mini" aria-label="Número Título" value={f.titulo} onChange={(e) => mudar('titulo')(e.target.value)} />)}
        {linha('Tipo:', <Opcoes nome="tipo-recibo" valor={f.tipo} onChange={mudar('tipo')} opcoes={TIPOS_RECIBO} />)}
        {linha('Situação:', <Opcoes nome="situacao-recibo" valor={f.situacao} onChange={mudar('situacao')} opcoes={SITUACOES_RECIBO} />)}
        <div className="botoes"><button className="btn primario" type="submit" disabled={ocupado}><SearchIcon /> Pesquisar</button></div>
      </form>
      <p className="muted small">Pesquise pelo número do recibo, pelo cliente ou pelo período; os outros campos filtram o resultado.</p>
      {mensagem && <div className={`mensagem${mensagem.erro ? ' erro' : ''}`}>{mensagem.texto}</div>}
      <table className="grade compacta recibos-elevor">
        <thead>
          <tr>
            <th className="seta" /><th /><th className="num">Numero</th><th>Data</th><th className="num">Cod</th><th>Cliente</th><th className="num">Valor</th><th className="num">Multa</th>
            <th className="num">Juros</th><th className="num">Desc</th><th className="num">Liquido</th><th>Situação</th><th>Moti. Canc.</th><th>Excluir</th><th>Imprimir</th>
          </tr>
        </thead>
        <tbody>
          {(lista ?? []).slice(pagina * porPagina, (pagina + 1) * porPagina).map((r) => {
            const quem = pessoasDoRecibo(r, nomeDe);
            const cancelado = r.situacao === 'C';
            return (
              <Fragment key={r.codigo}>
                <tr className={cancelado ? 'cancelado' : ''}>
                  <td className="seta">
                    <button type="button" className="link-botao" aria-expanded={abertos.has(r.codigo)} aria-label="Títulos e conta do recibo" onClick={() => abrir(r.codigo)}>{abertos.has(r.codigo) ? '▼' : '▶'}</button>
                  </td>
                  <td><span className={`selo-tipo ${r.tipo === 'R' ? 'receber' : 'pagar'}`} title={`${r.tipo === 'R' ? 'Receber' : 'Pagar'}${r.adiantamento ? ' · Adiantamento' : ''}`}>{r.tipo}</span></td>
                  <td className="num"><Link className="linha-link" to={`/erp/recibos/${r.codigo}`} title={r.numero ? `Código no ERP: ${r.codigo}` : undefined}>{numeroDoRecibo(r)}</Link></td>
                  <td>{data(r.data)}</td>
                  <td className="num">{quem.length === 1 ? quem[0].codigo : ''}</td>
                  <td>{quem.length === 1 ? quem[0].nome : quem.length ? `${quem.length} pessoas` : ''}</td>
                  <td className="num">{moeda(r.valor)}</td><td className="num">{moeda(r.multa)}</td><td className="num">{moeda(r.juros)}</td>
                  <td className="num">{moeda(r.desconto)}</td><td className="num">{moeda(r.total)}</td>
                  <td>{cancelado ? 'Cancelado' : 'Normal'}</td><td className="small">{r.motivoCancelamento ?? ''}</td>
                  <td>{!cancelado && r.baixas.length > 0 && (
                    <Link data-grava className="link-botao" to={`/erp/exclusao-baixas?pagamento=${r.codigo}`} title="Abre a Exclusão de Baixas com este recibo: os títulos voltam a ficar em aberto e o lançamento sai do banco (conciliado não sai)">Excluir</Link>
                  )}</td>
                  <td><Link className="link-botao" to={`/erp/recibos/${r.codigo}`}>Imprimir</Link></td>
                </tr>
                {abertos.has(r.codigo) && (
                  <tr className="linha-detalhe">
                    <td /><td colSpan={14}>
                      {r.baixas.length > 0 && <>Títulos: {r.baixas.map((b, i) => (
                        <Fragment key={b.titulo}>{i > 0 && ', '}<Link className="linha-link" to={`/erp/titulos/${b.titulo}`}>{b.numero}/{b.sequencia}</Link>{quem.length > 1 ? ` (${b.nomePessoa})` : ''}</Fragment>
                      ))} · </>}
                      {r.adiantamento && <>Adiantamento nº {r.adiantamento} · </>}
                      {r.conta && <>Conta: {nomeConta(r.conta)} · </>}Empresa: {nomeEmpresa(r.empresa)}{r.historico ? ` · ${r.historico}` : ''}
                      {r.movimento && <> · Lançamento no banco nº {r.movimento}</>}
                    </td>
                  </tr>
                )}
              </Fragment>
            );
          })}
          {lista && !lista.length && <tr><td colSpan={15} className="vazio">Nenhum recibo.</td></tr>}
          {!lista && <tr><td colSpan={15} className="vazio">{ocupado ? 'Buscando…' : ''}</td></tr>}
        </tbody>
      </table>
      <Paginacao total={lista?.length ?? 0} pagina={pagina} porPagina={porPagina} onPagina={setPagina} onPorPagina={(n) => { setPorPagina(n); setPagina(0); }} />
    </div>
  );
}
