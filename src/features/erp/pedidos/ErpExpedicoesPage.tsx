import { Fragment, useState } from 'react';
import { Link } from 'react-router-dom';
import ExpandLessIcon from '@mui/icons-material/ExpandLess';
import ExpandMoreIcon from '@mui/icons-material/ExpandMore';
import { useTituloPagina } from '../../../components/cabecalhoPagina';
import '../erpElevor.css';
import { Linha, Opcoes } from '../estoques/campos';
import { data, moeda } from '../estoques/estoquesExemplo';
import { AVISO_EXPEDICOES, FILTRO_EXPEDICOES, filtrarExpedicoes, totaisDaExpedicao, type FiltroExpedicoes } from './expedicoesExemplo';
import { EMPRESAS_PEDIDO, STATUS_PEDIDO, TRANSPORTADORES } from './pedidosExemplo';

// /erp/expedicoes: Consulta de Expedições (CL_Expedicao do Elevor), como a do ERP do Samuel (web/src/erp/expedicao/ConsultaExpedicoes.tsx):
// Empresa, Número e Número do Documento, Data (Emissão ou Saída), Status (abre em Aberto), Status Pedidos, Transportador e Mais Opções;
// a grade com a seta que mostra os pedidos da carga, e Separar (aberta) ou Abrir. Demonstração: filtra as cargas de exemplo.
// The Manuscript, 03_APLICACAO_WEB/01_ROTAS_E_NAVEGACAO.md#erp.

export default function ErpExpedicoesPage() {
  useTituloPagina('Consulta de Expedições');
  const [f, setF] = useState<FiltroExpedicoes>(FILTRO_EXPEDICOES);
  const [lista, setLista] = useState(() => filtrarExpedicoes(FILTRO_EXPEDICOES));
  const [mais, setMais] = useState(false);
  const [abertas, setAbertas] = useState<Set<number>>(new Set());
  const escolher = (k: keyof FiltroExpedicoes) => (v: string) => setF((x) => ({ ...x, [k]: v }));
  const abrir = (n: number) => setAbertas((a) => { const c = new Set(a); if (c.has(n)) c.delete(n); else c.add(n); return c; });

  return (
    <div className="erp-elevor">
      <div className="erp-aviso">{AVISO_EXPEDICOES}</div>
      <form className="form ficha-elevor expedicoes-filtros" onSubmit={(e) => { e.preventDefault(); setLista(filtrarExpedicoes(f)); }}>
        <Linha rotulo="Empresa:">
          <select className="campo exp-largo" aria-label="Empresa" value={f.empresa} onChange={(e) => escolher('empresa')(e.target.value)}>
            <option value="" />{EMPRESAS_PEDIDO.map((x) => <option key={x.id} value={x.id}>{x.nome}</option>)}
          </select>
        </Linha>
        <div className="form-linha dupla">
          <div className="form-rotulo">Número:</div>
          <div className="form-controle"><input className="campo curto" inputMode="numeric" aria-label="Número" value={f.numero} onChange={(e) => escolher('numero')(e.target.value)} /></div>
          <div className="form-rotulo">Número do Documento:</div>
          <div className="form-controle">
            <input className="campo curto" inputMode="numeric" aria-label="Número do Documento" title="Número da nota fiscal da carga" value={f.documento} onChange={(e) => escolher('documento')(e.target.value)} />
          </div>
        </div>
        <Linha rotulo="Data:">
          <input type="date" className="campo" aria-label="Data: de" value={f.de} onChange={(e) => escolher('de')(e.target.value)} /> a
          <input type="date" className="campo" aria-label="Data: até" value={f.ate} onChange={(e) => escolher('ate')(e.target.value)} />
          <Opcoes nome="periodo" valor={f.periodo} onChange={escolher('periodo')} opcoes={[{ valor: 'data', rotulo: 'Emissão' }, { valor: 'saida', rotulo: 'Saída' }]} />
        </Linha>
        <Linha rotulo="Status:">
          <select className="campo status-expedicao" aria-label="Status" value={f.status} onChange={(e) => escolher('status')(e.target.value)}>
            <option value="" /><option value="aberta">Aberto</option><option value="finalizada">Finalizado</option>
          </select>
        </Linha>
        <Linha rotulo="Status Pedidos:">
          <select className="campo cheio" aria-label="Status Pedidos" value={f.statusPedido} onChange={(e) => escolher('statusPedido')(e.target.value)}>
            <option value="" />{STATUS_PEDIDO.map((s) => <option key={s.id} value={s.id}>{s.descricao}</option>)}
          </select>
        </Linha>
        <Linha rotulo="Transportador:">
          <select className="campo exp-largo" aria-label="Transportador" value={f.transportador} onChange={(e) => escolher('transportador')(e.target.value)}>
            <option value="" />{TRANSPORTADORES.map((t) => <option key={t.codigo} value={t.codigo}>{t.nome}</option>)}
          </select>
        </Linha>
        <Linha rotulo="">
          <button type="button" className="link-botao mais-opcoes" aria-expanded={mais} onClick={() => setMais((m) => !m)}>Mais Opções {mais ? <ExpandLessIcon /> : <ExpandMoreIcon />}</button>
        </Linha>
        {mais && (
          <>
            <Linha rotulo="Funcionário:">
              <select className="campo exp-448" aria-label="Funcionário" disabled title="A expedição não guarda funcionário no ERP (a cópia do Elevor não traz esse campo): filtro ainda sem efeito."><option value="" /></select>
            </Linha>
            <Linha rotulo="Produto:"><input className="campo exp-448" placeholder="Código ou descrição" aria-label="Produto" value={f.produto} onChange={(e) => escolher('produto')(e.target.value)} /></Linha>
            <Linha rotulo="Identificação:">
              <input className="campo exp-448" aria-label="Identificação" title="No ERP a identificação da carga é a placa do veículo" value={f.identificacao} onChange={(e) => escolher('identificacao')(e.target.value)} />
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
            <th className="seta" /><th>Número</th><th>Identificação</th><th>Data</th><th>Data<br />Saída</th><th>Status</th><th>Transportador</th>
            <th className="num">Qtd Total</th><th className="num">Cubagem Total</th><th className="num" title="Quantidade × peso bruto do cadastro do produto">Peso Total</th>
            <th className="num">Valor Total</th><th>Observações</th><th />
          </tr>
        </thead>
        <tbody>
          {lista.map((x) => {
            const t = totaisDaExpedicao(x);
            return (
              <Fragment key={x.numero}>
                <tr>
                  <td className="seta"><button type="button" className="link-botao" aria-label="Pedidos da carga" title="Pedidos da carga" onClick={() => abrir(x.numero)}>{abertas.has(x.numero) ? '▼' : '▶'}</button></td>
                  <td><Link className="linha-link" to={`/erp/expedicoes/${x.numero}`}>{x.numero}</Link></td>
                  <td>{x.placa}</td>
                  <td>{data(x.data)}</td>
                  <td>{data(x.dataSaida)}</td>
                  <td>{x.status === 'aberta' ? 'Aberto' : 'Finalizado'}</td>
                  <td>{TRANSPORTADORES.find((p) => p.codigo === x.transportador)?.nome ?? ''}</td>
                  <td className="num">{moeda(t.quantidade)}</td>
                  <td className="num" />
                  <td className="num">{moeda(t.peso)} Kg</td>
                  <td className="num">{moeda(t.valor)}</td>
                  <td>{x.observacao}</td>
                  <td className="num"><Link className="linha-link" to={`/erp/expedicoes/${x.numero}`}>{x.status === 'aberta' ? 'Separar' : 'Abrir'}</Link></td>
                </tr>
                {abertas.has(x.numero) && <tr className="linha-detalhe"><td /><td colSpan={12}>Pedidos: {t.pedidos.join(', ') || 'nenhum'}</td></tr>}
              </Fragment>
            );
          })}
          {!lista.length && <tr><td colSpan={13} className="vazio">Nenhuma expedição encontrada.</td></tr>}
        </tbody>
      </table>
      </div>
    </div>
  );
}
