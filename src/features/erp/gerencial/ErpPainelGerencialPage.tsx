import { useEffect, useRef, useState, type ReactNode } from 'react';
import { Link } from 'react-router-dom';
import WarningAmberIcon from '@mui/icons-material/WarningAmber';
import { useTituloPagina } from '../../../components/cabecalhoPagina';
import '../erpElevor.css';
import { hoje, moeda } from '../estoques/estoquesExemplo';
import { EMPRESAS_GERENCIAL, painelGerencial } from './gerencialExemplo';

// /erp/painel: Painel Gerencial, como o do ERP do Samuel (web/src/erp/PainelGerencial.tsx e server/src/erp/rotas_painel.ts), que junta os
// GR_Financeiro, GR_Vendas e GR_Estoques do Elevor: os números do dia por área (Financeiro com o saldo nos bancos, vencidos, próximos 7
// dias, resultado do mês, extrato a conciliar e o gráfico recebido × pago dos últimos 6 meses; Operação com carteira, pedidos, expedições
// OPs e estoque), cada um levando à tela que o detalha. Demonstração: a conta roda sobre os dados de exemplo (gerencialExemplo.ts).
// Cores do gráfico validadas para o fundo claro e o escuro (azul e laranja, --serie-1 e --serie-2), com legenda e a tabela com os mesmos
// números. The Manuscript, 03_APLICACAO_WEB/01_ROTAS_E_NAVEGACAO.md#erp.

const compacto = new Intl.NumberFormat('pt-BR', { notation: 'compact', maximumFractionDigits: 1 });
const reais = (v: number) => `R$ ${compacto.format(v)}`;
const MES = ['jan', 'fev', 'mar', 'abr', 'mai', 'jun', 'jul', 'ago', 'set', 'out', 'nov', 'dez'];
const nomeMes = (ym: string) => `${MES[Number(ym.slice(5, 7)) - 1]}/${ym.slice(2, 4)}`;

function Indicador({ rotulo, valor, cheio, para, alerta, sub }: { rotulo: string; valor: string; cheio?: string; para?: string; alerta?: boolean; sub?: ReactNode }) {
  const corpo = (
    <div className={`indicador${alerta ? ' indicador-alerta' : ''}`} title={cheio}>
      <div className="indicador-rotulo">{alerta && <WarningAmberIcon aria-label="atenção" />} {rotulo}</div>
      <div className="indicador-valor">{valor}</div>
      {sub && <div className="indicador-sub">{sub}</div>}
    </div>
  );
  return para ? <Link to={para} className="indicador-link">{corpo}</Link> : corpo;
}

function Grafico({ meses }: { meses: Array<{ mes: string; recebido: number; pago: number }> }) {
  const [foco, setFoco] = useState<number | null>(null);
  const [tabela, setTabela] = useState(false);
  // desenha na largura real (em px): colunas e textos ficam no tamanho certo em qualquer tela
  const area = useRef<HTMLDivElement>(null);
  const [L, setL] = useState(640);
  useEffect(() => {
    const el = area.current;
    if (!el) return undefined;
    const ro = new ResizeObserver(() => setL(Math.max(320, Math.round(el.clientWidth))));
    ro.observe(el);
    return () => ro.disconnect();
  }, [tabela]);
  const A = 240;
  const esq = 56;
  const base = A - 28;
  const topo = 12;
  const max = Math.max(1, ...meses.flatMap((m) => [m.recebido, m.pago]));
  // escala com topo "redondo" para os traços do eixo
  const passo = 10 ** Math.floor(Math.log10(max));
  const teto = Math.ceil(max / passo) * passo;
  const y = (v: number) => base - ((base - topo) * v) / teto;
  const faixa = (L - esq) / meses.length;
  const larg = Math.min(24, (faixa - 18) / 2);
  const ticks = [0, 0.25, 0.5, 0.75, 1].map((f) => f * teto);
  const coluna = (x: number, v: number, cor: string) => {
    const h = base - y(v);
    if (h <= 0) return null;
    const r = Math.min(4, h);
    return <path d={`M${x},${base} V${base - h + r} Q${x},${base - h} ${x + r},${base - h} H${x + larg - r} Q${x + larg},${base - h} ${x + larg},${base - h + r} V${base} Z`} fill={cor} />;
  };
  return (
    <div className="painel-grafico">
      <div className="painel-grafico-cabeca">
        <b>Recebido × pago por mês</b>
        <span className="legenda"><i style={{ background: 'var(--serie-1)' }} /> Recebido <i style={{ background: 'var(--serie-2)' }} /> Pago</span>
        <button className="btn" type="button" onClick={() => setTabela((t) => !t)}>{tabela ? 'Ver gráfico' : 'Ver tabela'}</button>
      </div>
      {!tabela ? (
        <div className="grafico-area" ref={area}>
          <svg width={L} height={A} viewBox={`0 0 ${L} ${A}`} role="img" aria-label="Recebido e pago nos últimos seis meses">
            {ticks.map((t) => (
              <g key={t}>
                <line x1={esq} x2={L} y1={y(t)} y2={y(t)} stroke="var(--grade-linha)" strokeWidth={1} />
                <text x={esq - 8} y={y(t) + 4} textAnchor="end" className="eixo">{compacto.format(t)}</text>
              </g>
            ))}
            {meses.map((m, i) => {
              const x0 = esq + i * faixa + (faixa - (2 * larg + 2)) / 2;
              return (
                <g key={m.mes} onMouseEnter={() => setFoco(i)} onMouseLeave={() => setFoco(null)}>
                  <rect x={esq + i * faixa} y={topo} width={faixa} height={base - topo} fill={foco === i ? 'var(--grade-hover)' : 'transparent'} />
                  {coluna(x0, m.recebido, 'var(--serie-1)')}
                  {coluna(x0 + larg + 2, m.pago, 'var(--serie-2)')}
                  <text x={esq + i * faixa + faixa / 2} y={A - 8} textAnchor="middle" className="eixo">{nomeMes(m.mes)}</text>
                </g>
              );
            })}
          </svg>
          {foco !== null && (
            <div className="grafico-dica" style={{ left: `${((esq + (foco + 0.5) * faixa) / L) * 100}%` }}>
              <b>{nomeMes(meses[foco].mes)}</b>
              <div><i style={{ background: 'var(--serie-1)' }} /> Recebido {moeda(meses[foco].recebido)}</div>
              <div><i style={{ background: 'var(--serie-2)' }} /> Pago {moeda(meses[foco].pago)}</div>
              <div>Resultado {moeda(meses[foco].recebido - meses[foco].pago)}</div>
            </div>
          )}
        </div>
      ) : (
        <table className="grade compacta">
          <thead><tr><th>Mês</th><th className="num">Recebido</th><th className="num">Pago</th><th className="num">Resultado</th></tr></thead>
          <tbody>
            {meses.map((m) => (
              <tr key={m.mes}><td>{nomeMes(m.mes)}</td><td className="num">{moeda(m.recebido)}</td><td className="num">{moeda(m.pago)}</td><td className="num">{moeda(m.recebido - m.pago)}</td></tr>
            ))}
          </tbody>
        </table>
      )}
      <p className="muted small">Baixas e lançamentos diretos no banco; transferências entre contas não entram.</p>
    </div>
  );
}

export default function ErpPainelGerencialPage() {
  useTituloPagina('Painel Gerencial');
  const [empresa, setEmpresa] = useState('');
  const d = painelGerencial(empresa, hoje());
  const f = d.financeiro;
  const c = d.comercial;
  const e = d.estoque;
  const p = d.producao;
  return (
    <div className="erp-elevor painel">
      <div className="erp-aviso">Demonstração: os números saem dos títulos, do banco, dos pedidos e do estoque de exemplo. Os dados reais virão do Elevor.</div>
      <div className="painel-filtro">
        <select className="campo medio" aria-label="Empresa" value={empresa} onChange={(x) => setEmpresa(x.target.value)}>
          <option value="">Todas as empresas</option>{EMPRESAS_GERENCIAL.map((x) => <option key={x.id} value={x.id}>{x.nome}</option>)}
        </select>
      </div>
      <section>
        <h3>Financeiro</h3>
        <div className="painel-heroi" title={moeda(f.saldoBancos)}>
          <div className="indicador-rotulo">Saldo hoje nos bancos e caixas</div>
          <div className="heroi-valor">{reais(f.saldoBancos)}</div>
          <Link to="/erp/bancos?aba=saldos" className="small">ver por conta</Link>
        </div>
        <div className="indicadores">
          <Indicador rotulo="A receber vencido" valor={reais(f.receberVencido)} cheio={moeda(f.receberVencido)} alerta={f.receberVencido > 0} para="/erp/titulos" />
          <Indicador rotulo="A pagar vencido" valor={reais(f.pagarVencido)} cheio={moeda(f.pagarVencido)} alerta={f.pagarVencido > 0} para="/erp/titulos" />
          <Indicador rotulo="A receber em 7 dias" valor={reais(f.receber7d)} cheio={moeda(f.receber7d)} para="/erp/financeiro/relatorios/fluxo-caixa" />
          <Indicador rotulo="A pagar em 7 dias" valor={reais(f.pagar7d)} cheio={moeda(f.pagar7d)} para="/erp/financeiro/relatorios/fluxo-caixa" />
          <Indicador rotulo="Resultado de caixa do mês" valor={reais(f.resultadoMes)} cheio={moeda(f.resultadoMes)} para="/erp/financeiro/relatorios/dre" />
          <Indicador rotulo="Extrato a conciliar" valor={String(f.extratoPendente)} sub="linhas sem lançamento" alerta={f.extratoPendente > 0} para="/erp/financeiro/conciliacao" />
        </div>
        <Grafico meses={f.meses} />
      </section>
      <section>
        <h3>Operação</h3>
        <div className="indicadores">
          <Indicador rotulo="Carteira a entregar" valor={reais(c.carteira)} cheio={moeda(c.carteira)} sub={`${c.pedidosAbertos} pedido(s) em aberto`} para="/erp/comercial/relatorios/carteira-entregar" />
          <Indicador rotulo="Pedidos no mês" valor={String(c.pedidosMes)} para="/erp/pedidos" />
          <Indicador rotulo="Expedições abertas" valor={String(c.expedicoesAbertas)} para="/erp/expedicoes" />
          <Indicador rotulo="OPs em aberto" valor={String(p.abertas)} sub={`${p.finalizadasMes} finalizada(s) no mês`} para="/erp/producoes/painel" />
          <Indicador rotulo="OPs atrasadas" valor={String(p.atrasadas)} alerta={p.atrasadas > 0} sub="previsão vencida" para="/erp/producao/relatorios/producoes" />
          <Indicador rotulo="Valor do estoque próprio" valor={reais(e.valor)} cheio={moeda(e.valor)} para="/erp/estoques/relatorios/posicao" />
          <Indicador rotulo="Produtos com saldo negativo" valor={String(e.negativos)} alerta={e.negativos > 0} para="/erp/estoques" />
        </div>
      </section>
    </div>
  );
}
