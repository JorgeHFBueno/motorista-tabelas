import { useMemo, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { useTituloPagina } from '../../../components/cabecalhoPagina';
import '../erpElevor.css';
import { useItensCatalogo } from '../cadastros/catalogosErp';
import { Linha, Opcoes } from '../estoques/campos';
import { data, hoje, moeda } from '../estoques/estoquesExemplo';
import { AVISO_REAL, useIndiceErp, usePessoasPorCodigo, useProdutosPorCodigo } from '../leituraErp';
import Paginacao from '../Paginacao';
import { FILTRO_PRODUCAO, filtrarOps, statusDoCatalogo, type EntradaProducao, type FiltroProducao } from './producaoRegras';

// /erp/producoes: Consulta de Produções (CL_Producoes do Elevor), como a do ERP do Samuel: Empresa, Cliente, Pedido, Número, Produto, Status,
// Situação (abre em Normal) e Período (Abertura, Fechamento ou Previsão); a grade com a previsão em vermelho quando a OP aberta está
// atrasada. Desde 2026-12-23 lê os dados reais: o índice das OPs (1 leitura), filtrado no navegador, com os nomes dos índices de produtos e
// de pessoas. The Manuscript, 01_FIRESTORE/COLECOES/erp-producao.md e 03_APLICACAO_WEB/01_ROTAS_E_NAVEGACAO.md#erp.

export default function ErpProducoesPage() {
  useTituloPagina('Consulta de Produções');
  const navigate = useNavigate();
  const { itens: ops, carregando, erro } = useIndiceErp<EntradaProducao>('producoes');
  const { produtos } = useProdutosPorCodigo();
  const { pessoas } = usePessoasPorCodigo();
  const empresas = useItensCatalogo('empresas').itens;
  const catalogoStatus = useItensCatalogo('status-producao').itens;
  const status = useMemo(() => statusDoCatalogo(catalogoStatus), [catalogoStatus]);
  const [f, setF] = useState<FiltroProducao>(FILTRO_PRODUCAO);
  const [aplicado, setAplicado] = useState<FiltroProducao>(FILTRO_PRODUCAO);
  const [pagina, setPagina] = useState(0);
  const [porPagina, setPorPagina] = useState(50);
  const lista = useMemo(() => filtrarOps(ops, produtos, aplicado), [ops, produtos, aplicado]);
  const escolher = (k: keyof FiltroProducao) => (v: string) => setF((x) => ({ ...x, [k]: v }));
  const campo = (k: keyof FiltroProducao, rotulo: string, classe: string, extra: Record<string, string> = {}) => (
    <input className={classe} aria-label={rotulo} value={f[k]} onChange={(e) => escolher(k)(e.target.value)} {...extra} />
  );
  const dia = hoje();

  return (
    <div className="erp-elevor">
      <div className="erp-aviso">{AVISO_REAL}</div>
      <form className="form ficha-elevor consulta-producoes" onSubmit={(e) => { e.preventDefault(); setAplicado(f); setPagina(0); }}>
        <Linha rotulo="Empresa:">
          <select className="campo medio" aria-label="Empresa" value={f.empresa} onChange={(e) => escolher('empresa')(e.target.value)}>
            <option value="" />{empresas.map((x) => <option key={x.codigo} value={x.codigo}>{x.descricao ?? x.nome}</option>)}
          </select>
        </Linha>
        <Linha rotulo="Cliente:">{campo('cliente', 'Cliente', 'campo cheio', { placeholder: 'código ou nome do cliente' })}</Linha>
        <Linha rotulo="Pedido:">{campo('pedido', 'Pedido', 'campo curto', { inputMode: 'numeric', placeholder: 'código do pedido' })}</Linha>
        <Linha rotulo="Número:">{campo('numero', 'Número', 'campo mini', { inputMode: 'numeric' })}</Linha>
        <Linha rotulo="Número/Controle O.S.:"><input className="campo medio" aria-label="Número/Controle O.S." disabled title="Vazio em todas as OPs do Elevor: não há o que procurar" /></Linha>
        <Linha rotulo="Produto:">{campo('produto', 'Produto', 'campo cheio', { placeholder: 'código ou descrição' })}</Linha>
        <Linha rotulo="Status:">
          <select className="campo medio" aria-label="Status" value={f.status} onChange={(e) => escolher('status')(e.target.value)}>
            <option value="" />{status.map((s) => <option key={s.codigo} value={s.codigo}>{s.descricao}</option>)}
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
          <button className="btn" type="button" title="Abre o formulário de demonstração: a gravação ainda não foi ligada" onClick={() => navigate('/erp/producoes/novo')}>Novo</button>
        </div>
      </form>

      {erro && <div className="mensagem erro">{erro}</div>}
      <div className="pedido-rolagem">
        <table className="grade">
          <thead>
            <tr><th>Número</th><th>Abertura</th><th>Previsão</th><th>Fechamento</th><th>Cod</th><th>Cliente</th><th>Cidade UF</th><th>Cod</th><th>Produto</th><th>Pedido</th><th>Status</th><th className="num">Quantidade</th></tr>
          </thead>
          <tbody>
            {lista.slice(pagina * porPagina, (pagina + 1) * porPagina).map((o) => {
              const c = pessoas.get(o.cliente);
              const atrasada = o.situacao === 'normal' && !o.fechamento && o.previsao && o.previsao < dia;
              return (
                <tr key={o.codigo} className={o.situacao === 'cancelada' ? 'cancelado' : undefined}>
                  <td><Link className="linha-link" to={`/erp/producoes/${o.codigo}`}>{o.codigo}</Link></td>
                  <td>{data(o.abertura)}</td>
                  <td className={atrasada ? 'negativo' : undefined}>{data(o.previsao)}</td>
                  <td>{data(o.fechamento)}</td>
                  <td>{o.cliente}</td>
                  <td><Link className="linha-link" to={`/erp/producoes/${o.codigo}`}>{o.nomeCliente || c?.nome}</Link></td>
                  <td>{[c?.cidade, c?.uf].filter(Boolean).join(' - ')}</td>
                  <td>{o.produto}</td>
                  <td><Link className="linha-link" to={`/erp/produtos/${o.produto}`}>{produtos.get(o.produto)?.descricao}</Link></td>
                  <td>{o.pedidos.map((p, i) => <span key={p}>{i ? ', ' : ''}<Link className="linha-link" to={`/erp/pedidos/${p}`}>{p}</Link></span>)}</td>
                  <td>{o.situacao === 'cancelada' ? 'Cancelada' : status.find((s) => s.codigo === o.status)?.descricao ?? o.status}</td>
                  <td className="num">{moeda(o.quantidade)}</td>
                </tr>
              );
            })}
            {!lista.length && <tr><td colSpan={12} className="vazio">{carregando ? 'Carregando…' : 'Nenhuma ordem de produção encontrada.'}</td></tr>}
          </tbody>
        </table>
      </div>
      {lista.length > 0 && <Paginacao total={lista.length} pagina={pagina} porPagina={porPagina} onPagina={setPagina} onPorPagina={(x) => { setPorPagina(x); setPagina(0); }} />}
    </div>
  );
}
