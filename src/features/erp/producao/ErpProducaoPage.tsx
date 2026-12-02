import { useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import AssignmentOutlinedIcon from '@mui/icons-material/AssignmentOutlined';
import DeleteOutlineIcon from '@mui/icons-material/DeleteOutline';
import ExpandLessIcon from '@mui/icons-material/ExpandLess';
import ExpandMoreIcon from '@mui/icons-material/ExpandMore';
import { useTituloPagina } from '../../../components/cabecalhoPagina';
import '../erpElevor.css';
import { custoMedioAtual, data, hoje, num, produtoExemplo, PRODUTOS_EXEMPLO, TIPOS_ESTOQUE } from '../estoques/estoquesExemplo';
import { CLIENTES_PEDIDO, STATUS_PEDIDO } from '../pedidos/pedidosExemplo';
import {
  AVISO_PRODUCAO, componentesPrevistos, conferirOp, disponivelDo, EMPRESAS_PRODUCAO, opExemplo, pedidosDaOp, proximoNumeroOp, STATUS_INICIAL,
  STATUS_PRODUCAO, statusProducao, type OrdemProducao,
} from './producaoExemplo';

// /erp/producoes/:numero (e /erp/producoes/novo): Lançamento de Produção (CD_Producoes do Elevor), como o do ERP do Samuel
// (web/src/erp/producao/Producao.tsx): Número, Data Abertura, Status (na OP gravada, com Alterar status), Empresa, Data Fechamento, Data
// Previsão e Cliente (com os pedidos atendidos); o produto a produzir com a formulação, a quantidade e os estoques; Carregar Componentes
// monta a grade pela fórmula (previsto), que se ajusta para o consumo real até o estoque ser atualizado. Gravar, Alterar status, Excluir
// e Cancelar OP conferem como o ERP e só avisam. The Manuscript, 03_APLICACAO_WEB/01_ROTAS_E_NAVEGACAO.md#erp.

type Comp = { chave: string; produto: number; quantidade: string; previsto: number | null; custoMedio: number; tipoEstoque: number };
const fmtCusto = new Intl.NumberFormat('pt-BR', { minimumFractionDigits: 4, maximumFractionDigits: 4 });
const custo = (v: number) => fmtCusto.format(v);
const n = (s: string) => { const v = Number(String(s).trim().replace(/\.(?=\d{3}(\D|$))/g, '').replace(',', '.')); return Number.isFinite(v) ? v : 0; };
const campo = (v: number) => (v ? String(Math.round(v * 1e6) / 1e6).replace('.', ',') : '');
let seq = 0;
const PRODUZIVEIS = PRODUTOS_EXEMPLO.filter((p) => p.ativo);

function Ficha({ op: o }: { op: OrdemProducao | null }) {
  const navigate = useNavigate();
  const novo = !o;
  useTituloPagina(novo ? 'Lançamento de Produção' : `Ordem de Produção ${o.numero}`);
  const [f, setF] = useState({
    empresa: String(o?.empresa ?? EMPRESAS_PRODUCAO[0].id), produto: o ? String(o.produto) : '', quantidade: o ? campo(o.quantidade) : '', previsao: o?.previsao ?? '',
    observacao: o?.observacao ?? '', status: '', cliente: o?.cliente ? String(o.cliente) : '', estoqueProduto: '1', estoqueComponentes: '1',
  });
  const [comps, setComps] = useState<Comp[]>(() => (o ? o.componentes.map((c) => ({ chave: `c${++seq}`, produto: c.produto, quantidade: campo(c.quantidade), previsto: c.previsto, custoMedio: c.custoMedio, tipoEstoque: c.tipoEstoque })) : []));
  const [carregadoPara, setCarregadoPara] = useState<string | null>(null);
  const [novoStatus, setNovoStatus] = useState(String(o?.status ?? ''));
  const [addComp, setAddComp] = useState(false);
  const [erro, setErro] = useState('');
  const [aviso, setAviso] = useState('');
  const cancelada = o?.situacao === 'cancelada';
  const editavel = !cancelada;
  const chaveGrade = `${f.produto}|${n(f.quantidade)}|${f.empresa}|${f.estoqueComponentes}`;
  const gradeVelha = novo && carregadoPara !== null && carregadoPara !== chaveGrade;
  const gradeEditavel = novo ? editavel && carregadoPara !== null : editavel && !o.estoqueAtualizado;
  const qtdLivre = editavel && (novo || !o.estoqueAtualizado);
  const produto = f.produto ? produtoExemplo(Number(f.produto)) : undefined;
  const set = (k: keyof typeof f) => (e: { target: { value: string } }) => setF((x) => ({ ...x, [k]: e.target.value }));
  const avisar = (t: string) => { setErro(''); setAviso(t); };
  const falhar = (t: string) => { setAviso(''); setErro(t); };
  const custoTotal = comps.reduce((s, c) => s + n(c.quantidade) * c.custoMedio, 0);
  const statusAtual = o ? statusProducao(o.status) : undefined;

  const carregarComponentes = () => {
    if (!produto) { falhar('Escolha o produto a produzir.'); return; }
    if (!(n(f.quantidade) > 0)) { falhar('Informe a quantidade a produzir.'); return; }
    const previstos = componentesPrevistos(produto.codigo, n(f.quantidade), Number(f.empresa), Number(f.estoqueComponentes));
    setComps(previstos.map((c) => ({ chave: `n${++seq}`, produto: c.produto, quantidade: campo(c.previsto), previsto: c.previsto, custoMedio: c.custoMedio, tipoEstoque: c.tipoEstoque })));
    setCarregadoPara(chaveGrade);
    if (previstos.length) setErro(''); else avisar('Produto sem formulação: adicione os componentes à mão.');
  };
  const gravar = () => {
    const problema = conferirOp({ empresa: f.empresa, produto: f.produto, quantidade: f.quantidade, componentes: comps, gradeVelha });
    if (problema) { falhar(problema); return; }
    if (novo) {
      const st = statusProducao(f.status || STATUS_INICIAL.id)!;
      avisar(`Demonstração: nada foi gravado. No ERP, a OP ${proximoNumeroOp()} seria aberta em ${st.descricao}, ${carregadoPara === null ? 'com os componentes da formulação' : 'com esta grade de componentes'}.`);
      return;
    }
    if (o.estoqueAtualizado && (n(f.quantidade) !== o.quantidade || comps.some((c, k) => n(c.quantidade) !== o.componentes[k]?.quantidade) || comps.length !== o.componentes.length)) {
      falhar('O estoque desta OP já foi atualizado: volte o status para um que não atualiza estoque antes de mudar quantidades.');
      return;
    }
    avisar(`Demonstração: nada foi gravado. No ERP, a OP ${o.numero} seria gravada.`);
  };
  const mudarStatus = () => {
    const st = statusProducao(novoStatus)!;
    if (!o) return;
    if (st.atualizaEstoque && !o.estoqueAtualizado) {
      avisar(`Demonstração: nada foi gravado. No ERP, a OP iria para ${st.descricao} e o estoque seria atualizado: entrada de ${num(n(f.quantidade))} ${produto?.unidade ?? ''} de ${produto?.descricao} e saída dos componentes (custo total ${custo(custoTotal)}).`);
    } else if (!st.atualizaEstoque && o.estoqueAtualizado) {
      avisar(`Demonstração: nada foi gravado. No ERP, a OP iria para ${st.descricao} e os movimentos de estoque dela seriam estornados.`);
    } else avisar(`Demonstração: nada foi gravado. No ERP, a OP iria para ${st.descricao}.`);
  };
  const cancelar = () => {
    const motivo = window.prompt('Motivo do cancelamento da OP:');
    if (motivo?.trim()) avisar(`Demonstração: nada foi cancelado.${o?.estoqueAtualizado ? ' No ERP, os movimentos de estoque da OP seriam estornados.' : ''}`);
  };
  const excluir = () => {
    if (!o || !window.confirm(`Excluir a OP ${o.numero}?`)) return;
    if (o.estoqueAtualizado) { falhar('Esta OP já movimentou estoque: cancele em vez de excluir.'); return; }
    avisar('Demonstração: nada foi excluído.');
  };
  const pedidos = o ? pedidosDaOp(o) : [];

  return (
    <div className="erp-elevor">
      <div className="erp-aviso">{AVISO_PRODUCAO}</div>
      {cancelada && <div className="mensagem erro">OP cancelada{o.motivoCancelamento ? `: ${o.motivoCancelamento}` : ''}.</div>}
      <div className="op-cabeca">
        <span className="form-rotulo">Número:</span>
        <span className="op-numero">{novo ? '(ao gravar)' : o.numero}</span>
        <span className="form-rotulo">Data Abertura:</span>
        <b>{data(novo ? hoje() : o.abertura)}</b>
        <span className="form-rotulo">Status:</span>
        {novo ? (
          <select className="campo status-grande" aria-label="Status" value={f.status} onChange={set('status')}>
            <option value="">(primeiro status)</option>
            {STATUS_PRODUCAO.filter((s) => !s.atualizaEstoque && !s.finalizado).map((s) => <option key={s.id} value={s.id}>{s.descricao}</option>)}
          </select>
        ) : (
          <span className="op-status">
            <select className="campo status-grande" aria-label="Status" value={novoStatus} disabled={!editavel} onChange={(e) => setNovoStatus(e.target.value)}>
              {STATUS_PRODUCAO.map((s) => <option key={s.id} value={s.id}>{s.descricao}{s.atualizaEstoque ? ' (atualiza estoque)' : ''}</option>)}
            </select>
            {editavel && novoStatus !== String(o.status) && <button className="btn primario" type="button" onClick={mudarStatus}>Alterar status</button>}
          </span>
        )}
        <span className="form-rotulo">Empresa:</span>
        <select className="campo" aria-label="Empresa" value={f.empresa} disabled={!novo} onChange={set('empresa')}>
          {EMPRESAS_PRODUCAO.map((e) => <option key={e.id} value={e.id}>{e.nome}</option>)}
        </select>
        <span className="form-rotulo">Data Fechamento:</span>
        <b>{novo ? '' : data(o.fechamento)}</b>
        <span className="form-rotulo">Data Previsão:</span>
        <input type="date" className="campo curto" aria-label="Data Previsão" value={f.previsao} disabled={!editavel} onChange={set('previsao')} />
        <span className="form-rotulo">Cliente:</span>
        <span className="op-cliente">
          <select className="campo cheio" aria-label="Cliente" value={f.cliente} disabled={!editavel} onChange={set('cliente')}>
            <option value="" />{CLIENTES_PEDIDO.map((c) => <option key={c.codigo} value={c.codigo}>{c.codigo} - {c.nome}</option>)}
          </select>
          <span className="op-pedidos" title={novo ? 'Pedidos: OP de pedido é gerada na tela do Pedido (Gerar OPs)' : 'Pedidos atendidos por esta OP'}>
            <AssignmentOutlinedIcon className={pedidos.length ? undefined : 'icone-apagado'} />
            {pedidos.length > 0 && <>Pedido: {[...new Set(pedidos.map((p) => p.pedido))].map((p, i) => <span key={p}>{i ? ', ' : ''}<Link className="linha-link" to={`/erp/pedidos/${p}`}>{p}</Link></span>)}</>}
          </span>
        </span>
      </div>

      <div className="secao-titulo">Produto a ser produzido:</div>
      <div className="linha-entrada com-rotulos op-produto">
        <label className="entrada-produto"><span className="rotulo-coluna">Produto</span>
          <select className="campo cheio" aria-label="Produto" value={f.produto} disabled={!novo} onChange={(e) => { setF((x) => ({ ...x, produto: e.target.value })); setComps([]); setCarregadoPara(null); }}>
            <option value="" />{PRODUZIVEIS.map((p) => <option key={p.codigo} value={p.codigo}>{p.codigo} - {p.descricao}{p.componentes ? ' · 1 formulação' : ''}</option>)}
          </select>
        </label>
        <label><span className="rotulo-coluna">Formulação</span>
          <input className="campo medio" aria-label="Formulação" readOnly value={produto ? (produto.componentes ? 'Padrão' : 'sem formulação: componentes à mão') : ''} />
        </label>
        <label><span className="rotulo-coluna">Quantidade</span>
          <input className="campo curto num" aria-label="Quantidade" value={f.quantidade} disabled={!qtdLivre} onChange={set('quantidade')} />
        </label>
        <label><span className="rotulo-coluna">UN</span><span className="op-un">{produto?.unidade ?? ''}</span></label>
        {novo && (
          <>
            <label><span className="rotulo-coluna">Estoque do produto</span>
              <select className="campo curto" aria-label="Estoque do produto" value={f.estoqueProduto} onChange={set('estoqueProduto')}>
                {Object.entries(TIPOS_ESTOQUE).map(([k, r]) => <option key={k} value={k}>{r}</option>)}
              </select>
            </label>
            <label><span className="rotulo-coluna">Estoque dos componentes</span>
              <select className="campo curto" aria-label="Estoque dos componentes" value={f.estoqueComponentes} onChange={set('estoqueComponentes')}>
                {Object.entries(TIPOS_ESTOQUE).map(([k, r]) => <option key={k} value={k}>{r}</option>)}
              </select>
            </label>
            <button type="button" className="btn" disabled={!produto || !(n(f.quantidade) > 0)}
              title={!produto || !(n(f.quantidade) > 0) ? 'Escolha o produto e a quantidade' : 'Monta a grade com os componentes da formulação, para conferir e ajustar antes de gravar'}
              onClick={carregarComponentes}>Carregar Componentes</button>
          </>
        )}
      </div>
      <p className="op-custo"><span className="form-rotulo">Custo Unitário:</span> <b>{custo(n(f.quantidade) ? custoTotal / n(f.quantidade) : 0)}</b>
        {!novo && <span className="muted small"> · Estoque atualizado: {o.estoqueAtualizado ? 'Sim' : 'Não'}</span>}</p>

      <div className="secao-titulo">
        Componentes:{' '}
        {gradeEditavel && <button type="button" className="link-botao" aria-expanded={addComp} onClick={() => setAddComp((x) => !x)}>Adicionar Componente {addComp ? <ExpandLessIcon /> : <ExpandMoreIcon />}</button>}
        {!novo && gradeEditavel && <span className="muted small"> consumo real: corrija antes de ir para o status que atualiza estoque</span>}
        {novo && carregadoPara !== null && !gradeVelha && <span className="muted small"> a OP grava esta grade como está</span>}
      </div>
      {gradeVelha && <div className="mensagem erro">Produto, formulação, quantidade, empresa ou estoque mudou depois de carregar: clique em Carregar Componentes de novo.</div>}
      {gradeEditavel && addComp && (
        <div className="linha-entrada">
          <select className="campo cheio" aria-label="Adicionar componente" value="" onChange={(e) => {
            const c = Number(e.target.value);
            if (c) setComps((l) => [...l, { chave: `n${++seq}`, produto: c, quantidade: '', previsto: null, custoMedio: custoMedioAtual(Number(f.empresa), Number(f.estoqueComponentes), c) ?? 0, tipoEstoque: Number(f.estoqueComponentes) }]);
          }}>
            <option value="">Adicionar componente: escolha o produto</option>
            {PRODUZIVEIS.filter((p) => p.tipo !== 'peca').map((p) => <option key={p.codigo} value={p.codigo}>{p.codigo} - {p.descricao} · saldo {num(disponivelDo(p.codigo, Number(f.empresa)))}</option>)}
          </select>
        </div>
      )}
      <table className="grade compacta">
        <thead>
          <tr>
            <th className="num">Cod</th><th>Produto</th><th>UN</th><th className="num">Custo Médio</th><th className="num" title="Saldo no estoque da empresa da OP">Disponível</th>
            <th className="num">Previsto</th><th className="num">Quantidade</th><th className="num">Total</th>{gradeEditavel && <th />}
          </tr>
        </thead>
        <tbody>
          {comps.map((c) => {
            const pr = produtoExemplo(c.produto);
            const disp = disponivelDo(c.produto, Number(f.empresa), c.tipoEstoque);
            return (
              <tr key={c.chave}>
                <td className="num">{c.produto}</td>
                <td><Link className="linha-link" to={`/erp/estoques/kardex?produto=${c.produto}`} title="Ver Kardex">{pr?.descricao}</Link></td>
                <td>{pr?.unidade}</td>
                <td className="num">{custo(c.custoMedio)}</td>
                <td className={`num${disp < n(c.quantidade) ? ' negativo' : ''}`}>{num(disp)}</td>
                <td className="num">{c.previsto == null ? '' : num(c.previsto)}</td>
                <td className="num">
                  {gradeEditavel ? <input className="campo mini num" aria-label={`Quantidade de ${pr?.descricao}`} value={c.quantidade} onChange={(e) => setComps((l) => l.map((x) => (x.chave === c.chave ? { ...x, quantidade: e.target.value } : x)))} /> : num(n(c.quantidade))}
                </td>
                <td className="num">{custo(n(c.quantidade) * c.custoMedio)}</td>
                {gradeEditavel && <td><button className="btn btn-icone" type="button" aria-label="Tirar o componente" onClick={() => setComps((l) => l.filter((x) => x.chave !== c.chave))}><DeleteOutlineIcon /></button></td>}
              </tr>
            );
          })}
          {!comps.length && (
            <tr><td colSpan={9} className="vazio">{!novo ? 'OP sem componentes.' : carregadoPara === null
              ? 'Escolha o produto e a quantidade e clique em Carregar Componentes (sem carregar, a OP grava os componentes da formulação).' : 'Sem componentes: adicione à mão.'}</td></tr>
          )}
        </tbody>
      </table>
      <div className="totais">
        <span>Custo Total Componentes: <b>{custo(custoTotal)}</b></span>
        <span className="total-geral">Custo Unitário Produto Produzido: <b>{n(f.quantidade) ? custo(custoTotal / n(f.quantidade)) : '—'}</b></span>
      </div>
      {!novo && statusAtual?.atualizaEstoque && <p className="muted small">O estoque desta OP já foi movimentado (status "{statusAtual.descricao}").</p>}

      <div className="form rotulos-normais op-observacao">
        <div className="rotulo-coluna">Observações gerais da produção:</div>
        <textarea className="campo cheio area" rows={4} aria-label="Observações gerais da produção" value={f.observacao} disabled={!editavel} onChange={set('observacao')} />
      </div>
      {erro && <div className="mensagem erro">{erro}</div>}
      {aviso && <div className="mensagem">{aviso}</div>}
      <div className="botoes">
        <button className="btn primario" type="button" disabled={!editavel || (novo && !produto) || gradeVelha} onClick={gravar}>Gravar</button>
        <button className="btn" type="button" onClick={() => navigate('/erp/producoes/novo')}>Novo</button>
        {!novo && <button className="btn" type="button" disabled={!editavel || o.estoqueAtualizado} onClick={excluir}>Excluir</button>}
        {!novo && <button className="btn" type="button" disabled={!editavel} onClick={cancelar}>Cancelar OP</button>}
        <button className="btn" type="button" onClick={() => navigate('/erp/producoes')}>Consultar</button>
      </div>

      {o && (
        <>
          <div className="secao-titulo">Pedidos atendidos</div>
          {!pedidos.length ? <p className="muted">OP sem pedido ligado (produção para estoque).</p> : (
            <table className="grade compacta">
              <thead><tr><th className="num">Pedido</th><th>Data</th><th className="num">Item</th><th>Produto</th><th className="num">Quantidade</th><th>Status do pedido</th></tr></thead>
              <tbody>
                {pedidos.map((p) => (
                  <tr key={`${p.pedido}-${p.item}`}>
                    <td className="num"><Link className="linha-link" to={`/erp/pedidos/${p.pedido}`}>{p.pedido}</Link></td>
                    <td>{data(p.data)}</td><td className="num">{p.item}</td><td>{produto?.descricao}</td><td className="num">{num(p.quantidade)}</td>
                    <td>{STATUS_PEDIDO.find((s) => s.id === p.status)?.descricao ?? ''}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          )}
          <div className="secao-titulo">Movimentos de estoque desta OP</div>
          <p className="muted">
            {o.estoqueAtualizado
              ? `No ERP: entrada de ${num(o.quantidade)} ${produto?.unidade ?? ''} do produto e saída dos ${o.componentes.length} componentes em ${data(o.fechamento)}. O Kardex de exemplo não tem os movimentos das OPs.`
              : 'Nenhum movimento (a OP mexe no estoque ao chegar num status que atualiza estoque).'}
          </p>
        </>
      )}
    </div>
  );
}

export default function ErpProducaoPage() {
  const { numero = 'novo' } = useParams();
  const navigate = useNavigate();
  const o = numero === 'novo' ? null : opExemplo(numero);
  if (numero !== 'novo' && !o) {
    return (
      <div className="erp-elevor">
        <div className="mensagem">Ordem de produção não encontrada.</div>
        <div className="botoes"><button className="btn" type="button" onClick={() => navigate('/erp/producoes')}>Consultar</button></div>
      </div>
    );
  }
  // key: trocar de OP (ou Novo) recomeça a ficha.
  return <Ficha key={numero} op={o} />;
}
