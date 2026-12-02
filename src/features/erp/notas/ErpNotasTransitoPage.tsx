import { useState } from 'react';
import { Link } from 'react-router-dom';
import { useTituloPagina } from '../../../components/cabecalhoPagina';
import '../erpElevor.css';
import { Linha } from '../estoques/campos';
import { data, EMPRESAS, hoje, moeda } from '../estoques/estoquesExemplo';
import { AVISO_NOTAS_SAIDA, linkNota, notasEmTransito } from './notasSaidaExemplo';

// /erp/notas/transito: Notas em Trânsito (CL_NotasEmTransito do Elevor), como a do ERP do Samuel (Entregas.tsx): só a Empresa, e a lista muda
// ao escolher. Em trânsito = carga finalizada, com saída e sem chegada (a Data Chegada do Lançamento de Expedição tira a carga daqui); uma
// linha por nota da carga ou "sem nota". Demonstração: as cargas de exemplo. The Manuscript, 03_APLICACAO_WEB/01_ROTAS_E_NAVEGACAO.md#erp.

export default function ErpNotasTransitoPage() {
  useTituloPagina('Notas em Trânsito');
  const [empresa, setEmpresa] = useState('');
  const lista = notasEmTransito(empresa, hoje());
  return (
    <div className="erp-elevor">
      <div className="erp-aviso">{AVISO_NOTAS_SAIDA}</div>
      <form className="form ficha-elevor transito-filtros" onSubmit={(e) => e.preventDefault()}>
        <Linha rotulo="Empresa:">
          <select className="campo cheio" aria-label="Empresa" value={empresa} onChange={(e) => setEmpresa(e.target.value)}>
            <option value="" />{EMPRESAS.map((x) => <option key={x.id} value={x.id}>{x.nome}</option>)}
          </select>
          <button className="btn" type="button" onClick={() => window.print()}>Imprimir</button>
        </Linha>
      </form>
      <div className="pedido-rolagem">
        <table className="grade compacta">
          <thead>
            <tr>
              <th>Nota</th><th>Série</th><th>Emissão</th><th className="num">Cod.</th><th>Cliente</th><th>Cidade</th><th className="num">Valor</th><th>Pedido</th>
              <th>Expedição</th><th>Saída</th><th className="num">Dias</th><th>Transportador</th><th>Placa</th><th>Empresa</th>
            </tr>
          </thead>
          <tbody>
            {lista.map((l, i) => (
              <tr key={i}>
                <td>{l.nota ? <Link className="linha-link" to={linkNota(l.nota)}>{l.nota}</Link> : <span className="muted" title="O item da carga não tem nota ligada">sem nota</span>}</td>
                <td>{l.serie}</td><td>{data(l.emissao)}</td><td className="num">{l.pessoaCodigo ?? ''}</td><td>{l.pessoa}</td><td>{l.cidade}</td>
                <td className="num">{l.valor != null ? moeda(l.valor) : ''}</td>
                <td>{l.pedido ? <Link className="linha-link" to={`/erp/pedidos/${l.pedido}`}>{l.pedidos}</Link> : l.pedidos}</td>
                <td><Link className="linha-link" to={`/erp/expedicoes/${l.expedicao}`}>{l.expedicao}</Link></td>
                <td>{data(l.saida)}</td><td className="num">{l.dias}</td><td>{l.transportador}</td><td>{l.placa}</td><td>{l.empresa}</td>
              </tr>
            ))}
            {!lista.length && <tr><td colSpan={14} className="vazio">Nenhuma nota em trânsito (carga finalizada, com saída e sem chegada).</td></tr>}
          </tbody>
        </table>
      </div>
    </div>
  );
}
