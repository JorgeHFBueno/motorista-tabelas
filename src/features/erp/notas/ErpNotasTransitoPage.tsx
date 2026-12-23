import { Fragment, useEffect, useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import { useTituloPagina } from '../../../components/cabecalhoPagina';
import '../erpElevor.css';
import { useCatalogos } from '../cadastros/catalogosErp';
import { Linha } from '../estoques/campos';
import { data, moeda } from '../estoques/estoquesExemplo';
import { opcao } from '../financeiro/titulosRegras';
import { AVISO_GRAVA, DIA_DOS_DADOS, useIndiceErp, usePesquisa, usePessoasPorCodigo } from '../leituraErp';
import { buscarCargasComSaida, lerNotas } from './notasErp';
import { emTransito, linhasEmTransito, linkDaNota } from './notasRegras';

// /erp/notas/transito: Notas em Trânsito (CL_NotasEmTransito do Elevor) com dados reais (2026-12-23): só a Empresa, e a lista muda ao
// escolher. Em trânsito = carga finalizada, com saída e sem chegada (a regra do Elevor, sobre erp-expedicoes); uma linha por nota da carga ou
// "sem nota". O Elevor quase não preenche a Data Saída da carga, e a tela diz quantas têm. The Manuscript, 01_FIRESTORE/COLECOES/erp-comercial.md.

const CATALOGOS = ['empresas'];
async function ler() {
  const cargas = await buscarCargasComSaida();
  const notas = await lerNotas(cargas.filter(emTransito).flatMap((c) => (c.itens ?? []).map((i) => i.nota ?? '')).filter(Boolean));
  return { cargas, notas };
}

export default function ErpNotasTransitoPage() {
  useTituloPagina('Notas em Trânsito');
  const [empresa, setEmpresa] = useState('');
  const { resultado, carregando, erro, pesquisar } = usePesquisa(ler);
  const { empresas = [] } = useCatalogos(CATALOGOS);
  const { pessoas } = usePessoasPorCodigo();
  const { itens: pedidos } = useIndiceErp<{ codigo: string; numero: string; cliente: string }>('pedidos');
  const { itens: expedicoes } = useIndiceErp<{ codigo: string }>('expedicoes');
  useEffect(() => { pesquisar(undefined); }, [pesquisar]);
  const porPedido = useMemo(() => new Map(pedidos.map((p) => [p.codigo, p])), [pedidos]);
  // Os dias contam até o dia do backup: em hoje, a carga pareceria parada há meses.
  const lista = useMemo(() => linhasEmTransito(resultado?.cargas ?? [], empresa, DIA_DOS_DADOS), [resultado, empresa]);
  return (
    <div className="erp-elevor">
      <div className="erp-aviso">{AVISO_GRAVA}</div>
      <form className="form ficha-elevor transito-filtros" onSubmit={(e) => e.preventDefault()}>
        <Linha rotulo="Empresa:">
          <select className="campo cheio" aria-label="Empresa" value={empresa} onChange={(e) => setEmpresa(e.target.value)}>
            <option value="" />{empresas.map((x) => <option key={x.codigo} value={x.codigo}>{opcao(x)}</option>)}
          </select>
          <button className="btn" type="button" onClick={() => window.print()}>Imprimir</button>
        </Linha>
      </form>
      {resultado && (
        <p className="muted small">
          Em trânsito é a carga finalizada, com Data Saída e sem Data Chegada. No Elevor, só {resultado.cargas.length}{expedicoes.length ? ` das ${expedicoes.length.toLocaleString('pt-BR')}` : ''} cargas
          têm a Data Saída: as outras não aparecem aqui, mesmo que tenham saído. Os dias contam até {data(DIA_DOS_DADOS)}.
        </p>
      )}
      <div className="pedido-rolagem">
        <table className="grade compacta">
          <thead>
            <tr>
              <th>Nota</th><th>Série</th><th>Emissão</th><th className="num">Cod.</th><th>Cliente</th><th>Cidade</th><th className="num">Valor</th><th>Pedido</th>
              <th>Expedição</th><th>Saída</th><th className="num">Dias</th><th>Transportador</th><th>Placa</th><th>Empresa</th>
            </tr>
          </thead>
          <tbody>
            {lista.map((l) => {
              const n = resultado?.notas.get(l.nota);
              const cliente = n?.pessoa || porPedido.get(l.pedidos[0] ?? '')?.cliente || '';
              const pessoa = pessoas.get(cliente);
              return (
                <tr key={`${l.carga.codigo}-${l.nota || l.pedidos.join()}`}>
                  <td>{l.nota ? <Link className="linha-link" to={linkDaNota(l.nota)}>{n?.numero ?? `código ${l.nota}`}</Link> : <span className="muted" title="O item da carga não tem nota ligada">sem nota</span>}</td>
                  <td>{n?.serie}</td><td>{data(n?.emissao)}</td><td className="num">{cliente}</td><td>{pessoa?.nome}</td><td>{pessoa?.cidade ? `${pessoa.cidade} / ${pessoa.uf}` : ''}</td>
                  <td className="num">{n ? moeda(n.valorTotal ?? 0) : ''}</td>
                  <td>{l.pedidos.map((p, k) => <Fragment key={p}>{k > 0 && ', '}<Link className="linha-link" to={`/erp/pedidos/${p}`}>{porPedido.get(p)?.numero || p}</Link></Fragment>)}</td>
                  <td><Link className="linha-link" to={`/erp/expedicoes/${l.carga.codigo}`}>{l.carga.codigo}</Link></td>
                  <td>{data(l.carga.dataSaida)}</td><td className="num">{l.dias}</td><td>{pessoas.get(l.carga.transportador ?? '')?.nome}</td><td>{l.carga.placa}</td>
                  <td>{empresas.find((e) => e.codigo === l.carga.empresa)?.descricao ?? l.carga.empresa}</td>
                </tr>
              );
            })}
            {!lista.length && <tr><td colSpan={14} className="vazio">{erro || (carregando || !resultado ? 'Carregando…' : 'Nenhuma nota em trânsito (carga finalizada, com saída e sem chegada).')}</td></tr>}
          </tbody>
        </table>
      </div>
    </div>
  );
}
