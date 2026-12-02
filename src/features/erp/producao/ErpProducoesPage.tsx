import { useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { useTituloPagina } from '../../../components/cabecalhoPagina';
import '../erpElevor.css';
import { Linha, Opcoes } from '../estoques/campos';
import { data, hoje, moeda, produtoExemplo } from '../estoques/estoquesExemplo';
import { AVISO_PRODUCAO, clienteDaOp, EMPRESAS_PRODUCAO, FILTRO_PRODUCOES, filtrarProducoes, STATUS_PRODUCAO, statusProducao, type FiltroProducoes } from './producaoExemplo';

// /erp/producoes: Consulta de Produções (CL_Producoes do Elevor), como a do ERP do Samuel (web/src/erp/producao/ConsultaProducoes.tsx):
// Empresa, Cliente, Pedido, Número, Número/Controle O.S., Produto, Status, Situação (abre em Normal) e Período (Abertura, Fechamento ou
// Previsão); a grade com a previsão em vermelho quando a OP aberta está atrasada. Demonstração: filtra as OPs de exemplo.
// The Manuscript, 03_APLICACAO_WEB/01_ROTAS_E_NAVEGACAO.md#erp.

export default function ErpProducoesPage() {
  useTituloPagina('Consulta de Produções');
  const navigate = useNavigate();
  const [f, setF] = useState<FiltroProducoes>(FILTRO_PRODUCOES);
  const [lista, setLista] = useState(() => filtrarProducoes(FILTRO_PRODUCOES));
  const escolher = (k: keyof FiltroProducoes) => (v: string) => setF((x) => ({ ...x, [k]: v }));
  const campo = (k: keyof FiltroProducoes, rotulo: string, classe: string, extra: Record<string, string> = {}) => (
    <input className={classe} aria-label={rotulo} value={f[k]} onChange={(e) => escolher(k)(e.target.value)} {...extra} />
  );
  const dia = hoje();

  return (
    <div className="erp-elevor">
      <div className="erp-aviso">{AVISO_PRODUCAO}</div>
      <form className="form ficha-elevor consulta-producoes" onSubmit={(e) => { e.preventDefault(); setLista(filtrarProducoes(f)); }}>
        <Linha rotulo="Empresa:">
          <select className="campo medio" aria-label="Empresa" value={f.empresa} onChange={(e) => escolher('empresa')(e.target.value)}>
            <option value="" />{EMPRESAS_PRODUCAO.map((x) => <option key={x.id} value={x.id}>{x.nome}</option>)}
          </select>
        </Linha>
        <Linha rotulo="Cliente:">{campo('cliente', 'Cliente', 'campo cheio', { placeholder: 'nome do cliente' })}</Linha>
        <Linha rotulo="Pedido:">{campo('pedido', 'Pedido', 'campo curto', { inputMode: 'numeric', placeholder: 'nº do pedido' })}</Linha>
        <Linha rotulo="Número:">{campo('numero', 'Número', 'campo mini', { inputMode: 'numeric' })}</Linha>
        <Linha rotulo="Número/Controle O.S.:">{campo('controle', 'Número/Controle O.S.', 'campo medio', { title: 'O ERP não guarda o controle da O.S. do Elevor: procura no número e na observação' })}</Linha>
        <Linha rotulo="Produto:">{campo('produto', 'Produto', 'campo cheio', { placeholder: 'código ou descrição' })}</Linha>
        <Linha rotulo="Status:">
          <select className="campo medio" aria-label="Status" value={f.status} onChange={(e) => escolher('status')(e.target.value)}>
            <option value="" />{STATUS_PRODUCAO.map((s) => <option key={s.id} value={s.id}>{s.descricao}</option>)}
          </select>
        </Linha>
        <Linha rotulo="Situação:">
          <Opcoes nome="situacao" valor={f.situacao} onChange={escolher('situacao')}
            opcoes={[{ valor: 'normal', rotulo: 'Normal' }, { valor: 'cancelada', rotulo: 'Cancelados' }, { valor: 'ambas', rotulo: 'Ambos' }]} />
        </Linha>
        <Linha rotulo="Período:">
          <input type="date" className="campo" aria-label="Período: de" value={f.de} onChange={(e) => escolher('de')(e.target.value)} /> a
          <input type="date" className="campo" aria-label="Período: até" value={f.ate} onChange={(e) => escolher('ate')(e.target.value)} />
          <Opcoes nome="periodo" valor={f.periodo} onChange={escolher('periodo')}
            opcoes={[{ valor: 'abertura', rotulo: 'Data de Abertura' }, { valor: 'fechamento', rotulo: 'Data de Fechamento' }, { valor: 'previsao', rotulo: 'Data de Previsão' }]} />
        </Linha>
        <div className="botoes">
          <button className="btn primario" type="submit">Pesquisar</button>
          <button className="btn" type="button" onClick={() => navigate('/erp/producoes/novo')}>Novo</button>
        </div>
      </form>

      <div className="pedido-rolagem">
        <table className="grade">
          <thead>
            <tr><th>Número</th><th>Abertura</th><th>Previsão</th><th>Cod</th><th>Cliente</th><th>Cidade UF</th><th>Cod</th><th>Produto</th><th>Observação</th><th className="num">Quantidade</th></tr>
          </thead>
          <tbody>
            {lista.map((o) => {
              const c = clienteDaOp(o);
              const pr = produtoExemplo(o.produto);
              const atrasada = o.situacao === 'normal' && !o.fechamento && o.previsao && o.previsao < dia;
              return (
                <tr key={o.numero} className={o.situacao === 'cancelada' ? 'cancelado' : undefined}
                  title={[`Status: ${statusProducao(o.status)?.descricao ?? ''}`, o.fechamento && `Fechada em ${data(o.fechamento)}`].filter(Boolean).join(' · ')}>
                  <td><Link className="linha-link" to={`/erp/producoes/${o.numero}`}>{o.numero}</Link></td>
                  <td>{data(o.abertura)}</td>
                  <td className={atrasada ? 'negativo' : undefined}>{data(o.previsao)}</td>
                  <td>{c?.codigo ?? ''}</td>
                  <td><Link className="linha-link" to={`/erp/producoes/${o.numero}`}>{c?.nome ?? ''}</Link></td>
                  <td>{c ? `${c.cidade} - ${c.uf}` : ''}</td>
                  <td>{o.produto}</td>
                  <td><Link className="linha-link" to={`/erp/produtos/${o.produto}`}>{pr?.descricao}</Link></td>
                  <td>{o.observacao}</td>
                  <td className="num">{moeda(o.quantidade)}</td>
                </tr>
              );
            })}
            {!lista.length && <tr><td colSpan={10} className="vazio">Nenhuma ordem de produção encontrada.</td></tr>}
          </tbody>
        </table>
      </div>
    </div>
  );
}
