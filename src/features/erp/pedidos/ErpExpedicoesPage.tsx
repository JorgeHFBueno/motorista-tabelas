import { Fragment, useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import ExpandLessIcon from '@mui/icons-material/ExpandLess';
import ExpandMoreIcon from '@mui/icons-material/ExpandMore';
import { useTituloPagina } from '../../../components/cabecalhoPagina';
import '../erpElevor.css';
import Paginacao from '../Paginacao';
import { useCatalogos } from '../cadastros/catalogosErp';
import { Linha, Opcoes } from '../estoques/campos';
import { data, num } from '../estoques/estoquesExemplo';
import { AVISO_GRAVA, useIndiceErp, usePessoasPorCodigo } from '../leituraErp';
import {
  FILTRO_EXPEDICOES_ERP, filtrarExpedicoesErp, nomeEm, nomesDoCatalogo, STATUS_EXPEDICAO, statusEmOrdem, type EntradaExpedicao, type EntradaPedido, type ExpedicaoErp,
  type FiltroExpedicoesErp,
} from './pedidosErp';

// /erp/expedicoes: Consulta de Expedições (CL_Expedicao do Elevor) com dados reais desde 2026-12-23: Empresa, Número, Data, Status (abre em
// Aberto), Status Pedidos, Transportador e Mais Opções; a grade com a seta que mostra os pedidos da carga. Filtra no navegador o índice das
// expedições (com o dos pedidos, as pessoas e 2 catálogos, 6 leituras). A saída, a observação e os itens não estão no índice: ficam na
// ficha, e os filtros deles, desligados. The Manuscript, 01_FIRESTORE/COLECOES/erp-comercial.md.

const CATALOGOS = ['empresas', 'status-pedido'];
const SO_NA_FICHA = 'A consulta não guarda esse dado (ele aparece na ficha da expedição); o filtro não é usado.';

export default function ErpExpedicoesPage() {
  useTituloPagina('Consulta de Expedições');
  const [f, setF] = useState<FiltroExpedicoesErp>(FILTRO_EXPEDICOES_ERP);
  const [aplicado, setAplicado] = useState<FiltroExpedicoesErp>(FILTRO_EXPEDICOES_ERP);
  const [mais, setMais] = useState(false);
  const [abertas, setAbertas] = useState<Set<string>>(new Set());
  const [pagina, setPagina] = useState(0);
  const [porPagina, setPorPagina] = useState(50);
  const cargas = useIndiceErp<EntradaExpedicao>('expedicoes');
  const indicePedidos = useIndiceErp<EntradaPedido>('pedidos');
  const { pessoas } = usePessoasPorCodigo();
  const cat = useCatalogos(CATALOGOS);
  const nomeStatus = useMemo(() => nomesDoCatalogo(cat['status-pedido']), [cat]);
  const pedidos = useMemo(() => new Map(indicePedidos.itens.map((p) => [p.codigo, p])), [indicePedidos.itens]);
  const transportadores = useMemo(() => [...new Set(cargas.itens.map((x) => x.transportador).filter(Boolean))].map((c) => ({ codigo: c, nome: pessoas.get(c)?.nome ?? c }))
    .sort((a, b) => a.nome.localeCompare(b.nome, 'pt-BR')), [cargas.itens, pessoas]);
  const lista = useMemo(() => filtrarExpedicoesErp(cargas.itens, aplicado, pedidos), [cargas.itens, aplicado, pedidos]);
  const escolher = (k: keyof FiltroExpedicoesErp) => (v: string) => setF((x) => ({ ...x, [k]: v }));
  const abrir = (n: string) => setAbertas((a) => { const c = new Set(a); if (c.has(n)) c.delete(n); else c.add(n); return c; });
  const erro = cargas.erro || indicePedidos.erro;

  return (
    <div className="erp-elevor">
      <div className="erp-aviso">{AVISO_GRAVA}</div>
      <form className="form ficha-elevor expedicoes-filtros" onSubmit={(e) => { e.preventDefault(); setAplicado(f); setPagina(0); }}>
        <Linha rotulo="Empresa:">
          <select className="campo exp-largo" aria-label="Empresa" value={f.empresa} onChange={(e) => escolher('empresa')(e.target.value)}>
            <option value="" />{(cat.empresas ?? []).map((x) => <option key={x.codigo} value={x.codigo}>{x.descricao}</option>)}
          </select>
        </Linha>
        <div className="form-linha dupla">
          <div className="form-rotulo">Número:</div>
          <div className="form-controle"><input className="campo curto" inputMode="numeric" aria-label="Número" value={f.numero} onChange={(e) => escolher('numero')(e.target.value)} /></div>
          <div className="form-rotulo">Número do Documento:</div>
          <div className="form-controle"><input className="campo curto" aria-label="Número do Documento" disabled title={SO_NA_FICHA} /></div>
        </div>
        <Linha rotulo="Data:">
          <input type="date" className="campo" aria-label="Data: de" value={f.de} onChange={(e) => escolher('de')(e.target.value)} /> a
          <input type="date" className="campo" aria-label="Data: até" value={f.ate} onChange={(e) => escolher('ate')(e.target.value)} />
          <fieldset className="sem-borda" disabled title="A consulta usa a data da expedição; a de saída só está na ficha (o Elevor quase não a preenche).">
            <Opcoes nome="periodo" valor="data" onChange={() => undefined} opcoes={[{ valor: 'data', rotulo: 'Emissão' }, { valor: 'saida', rotulo: 'Saída' }]} />
          </fieldset>
        </Linha>
        <Linha rotulo="Status:">
          <select className="campo status-expedicao" aria-label="Status" value={f.status} onChange={(e) => escolher('status')(e.target.value)}>
            <option value="" />{Object.entries(STATUS_EXPEDICAO).map(([v, r]) => <option key={v} value={v}>{r}</option>)}
          </select>
        </Linha>
        <Linha rotulo="Status Pedidos:">
          <select className="campo cheio" aria-label="Status Pedidos" value={f.statusPedido} onChange={(e) => escolher('statusPedido')(e.target.value)}>
            <option value="" />{statusEmOrdem(cat['status-pedido'] ?? []).map((s) => <option key={s.codigo} value={s.codigo}>{s.descricao}</option>)}
          </select>
        </Linha>
        <Linha rotulo="Transportador:">
          <select className="campo exp-largo" aria-label="Transportador" value={f.transportador} onChange={(e) => escolher('transportador')(e.target.value)}>
            <option value="" />{transportadores.map((t) => <option key={t.codigo} value={t.codigo}>{t.nome}</option>)}
          </select>
        </Linha>
        <Linha rotulo="">
          <button type="button" className="link-botao mais-opcoes" aria-expanded={mais} onClick={() => setMais((m) => !m)}>Mais Opções {mais ? <ExpandLessIcon /> : <ExpandMoreIcon />}</button>
        </Linha>
        {mais && (
          <>
            <Linha rotulo="Funcionário:"><select className="campo exp-448" aria-label="Funcionário" disabled title={SO_NA_FICHA}><option value="" /></select></Linha>
            <Linha rotulo="Produto:"><input className="campo exp-448" aria-label="Produto" disabled title={SO_NA_FICHA} /></Linha>
            <Linha rotulo="Identificação:">
              <input className="campo exp-448" aria-label="Identificação" title="Pela placa do veículo: o Elevor só preencheu a identificação em 3 cargas" value={f.identificacao} onChange={(e) => escolher('identificacao')(e.target.value)} />
            </Linha>
          </>
        )}
        <div className="botoes">
          <button className="btn primario" type="submit">Pesquisar</button>
          <button className="btn" type="button" onClick={() => window.print()}>Imprimir</button>
        </div>
      </form>

      <div className="pedido-rolagem">
      <table className="grade expedicoes-elevor">
        <thead>
          <tr>
            <th className="seta" /><th>Número</th><th title="A placa do veículo">Identificação</th><th>Data</th><th>Status</th><th>Transportador</th><th className="num">Pedidos</th>
            <th className="num">Qtd Total</th><th />
          </tr>
        </thead>
        <tbody>
          {lista.slice(pagina * porPagina, (pagina + 1) * porPagina).map((x) => (
            <Fragment key={x.codigo}>
              <tr>
                <td className="seta"><button type="button" className="link-botao" aria-label="Pedidos da carga" title="Pedidos da carga" onClick={() => abrir(x.codigo)}>{abertas.has(x.codigo) ? '▼' : '▶'}</button></td>
                <td><Link className="linha-link" to={`/erp/expedicoes/${x.codigo}`}>{x.codigo}</Link></td>
                <td>{x.placa}</td>
                <td>{data(x.data)}</td>
                <td>{STATUS_EXPEDICAO[x.status as ExpedicaoErp['status']] ?? x.status}</td>
                <td>{pessoas.get(x.transportador)?.nome ?? x.transportador}</td>
                <td className="num">{x.pedidos.length}</td>
                <td className="num">{num(x.quantidade)}</td>
                <td className="num"><Link className="linha-link" to={`/erp/expedicoes/${x.codigo}`}>Abrir</Link></td>
              </tr>
              {abertas.has(x.codigo) && (
                <tr className="linha-detalhe">
                  <td />
                  <td colSpan={8}>
                    Pedidos: {x.pedidos.length ? x.pedidos.map((c, k) => {
                      const p = pedidos.get(c);
                      return (
                        <span key={c}>
                          {k > 0 && ' · '}<Link className="linha-link" to={`/erp/pedidos/${c}`}>{p?.numero || c}</Link>
                          {p && ` ${p.nomeCliente} (${nomeEm(nomeStatus, p.status)})`}
                        </span>
                      );
                    }) : 'nenhum'}
                  </td>
                </tr>
              )}
            </Fragment>
          ))}
          {!lista.length && <tr><td colSpan={9} className="vazio">{erro || (cargas.carregando ? 'Carregando…' : 'Nenhuma expedição encontrada.')}</td></tr>}
        </tbody>
      </table>
      </div>
      <Paginacao total={lista.length} pagina={pagina} porPagina={porPagina} onPagina={setPagina} onPorPagina={(n) => { setPorPagina(n); setPagina(0); }} />
    </div>
  );
}
