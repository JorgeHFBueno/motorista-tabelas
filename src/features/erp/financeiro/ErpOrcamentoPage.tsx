import { Fragment, useEffect, useMemo, useRef, useState } from 'react';
import ChevronLeftIcon from '@mui/icons-material/ChevronLeft';
import ChevronRightIcon from '@mui/icons-material/ChevronRight';
import CloseIcon from '@mui/icons-material/Close';
import FilterAltOutlinedIcon from '@mui/icons-material/FilterAltOutlined';
import PrintOutlinedIcon from '@mui/icons-material/PrintOutlined';
import RefreshIcon from '@mui/icons-material/Refresh';
import { useTituloPagina } from '../../../components/cabecalhoPagina';
import '../erpElevor.css';
import { mensagemDoErro, useItensCatalogo } from '../cadastros/catalogosErp';
import { hoje, moeda } from '../estoques/estoquesExemplo';
import { gravarOrcamento, somarRealizado, useOrcado, useRealizado } from './orcamentoErp';
import { filtroOrcamentoPadrao, matrizOrcamento, MESES_ORCAMENTO, pedidoDoOrcamento, variacaoOrcamento, type FiltroOrcamento } from './orcamentoRegras';
import { AVISO_TITULOS_REAL, opcao } from './titulosRegras';

// /erp/financeiro/orcamento: Orçamento Financeiro (FN_Orcamento do Elevor) com dados reais (2026-12-15), como o do ERP do Samuel: matriz
// plano de contas × meses, cada mês com Orçado / Realizado / Variação %, 3 meses por vez (as setas passam) e o Total no fim. Filtros numa
// janela (Tipo de Data Anual ou Mês/Ano, Empresa, Centro de Custo, só contas com movimento). Editar troca o Orçado das contas analíticas
// por campos e Gravar grava para a empresa e o centro do filtro (erpOrcamentoGravar, erp-orcamento/{ano}; começa vazio: no Elevor a
// Ledur quase não usou). O realizado vem pronto de erp-indices/realizado-{ano} (1 leitura); a tela pede a soma quando o ano ainda não
// tem e no "Atualizar realizado" (erpOrcamentoRealizado). No ano atual a tela abre nos 3 meses do mês de hoje (o Elevor abre em Jan).
// The Manuscript, 01_FIRESTORE/COLECOES/erp-financeiro.md.

const POR_VEZ = 3;
const chave = (conta: string, mes: number) => `${conta}-${mes}`;
/** Primeiro mês da janela de 3 que contém o mês de hoje, no ano de hoje; nos outros anos, Jan. */
const inicioPara = (f: FiltroOrcamento, dia: string) => (f.tipo === 'anual' && f.ano === dia.slice(0, 4) ? Math.floor((Number(dia.slice(5, 7)) - 1) / POR_VEZ) * POR_VEZ : 0);

export default function ErpOrcamentoPage() {
  useTituloPagina('Orçamento Financeiro');
  const dia = hoje();
  const [filtro, setFiltro] = useState<FiltroOrcamento>(() => filtroOrcamentoPadrao(dia));
  const [form, setForm] = useState<FiltroOrcamento>(filtro);
  const [janela, setJanela] = useState(false);
  const [inicio, setInicio] = useState(() => inicioPara(filtro, dia));
  const [editando, setEditando] = useState(false);
  const [edicao, setEdicao] = useState<Record<string, string>>({});
  const [erro, setErro] = useState('');
  const [aviso, setAviso] = useState('');
  const [ocupado, setOcupado] = useState(false);
  const [somando, setSomando] = useState(false);
  const ano = Number(filtro.ano);
  const empresas = useItensCatalogo('empresas').itens;
  const centros = useItensCatalogo('centros-custo').itens;
  const planos = useItensCatalogo('plano-contas');
  const orcado = useOrcado(ano);
  const realizado = useRealizado(ano);
  const nomeEmpresa = (c: string) => empresas.find((x) => x.codigo === c)?.descricao ?? c;
  const dados = useMemo(() => matrizOrcamento(filtro, planos.itens, orcado.itens, realizado.realizado?.valores ?? {}), [filtro, planos.itens, orcado.itens, realizado.realizado]);
  const meses = dados.meses;
  const somar = async () => {
    setSomando(true);
    try { await somarRealizado(ano); } catch (e) { setErro(`Não foi possível somar o realizado: ${mensagemDoErro(e)}`); } finally { setSomando(false); }
  };
  // O ano que ainda não tem o realizado somado pede a soma uma vez, sozinho.
  const pedidos = useRef(new Set<number>());
  useEffect(() => {
    if (realizado.carregando || realizado.existe || realizado.erro || pedidos.current.has(ano)) return;
    pedidos.current.add(ano);
    void somar();
  });

  const pesquisar = () => {
    if (!/^\d{4}$/.test(form.ano)) { setErro('Informe o ano com 4 dígitos.'); return; }
    setErro(''); setJanela(false); setEditando(false); setAviso('');
    setFiltro({ ...form }); setInicio(inicioPara(form, dia));
  };
  const editar = () => {
    const e: Record<string, string> = {};
    for (const l of dados.linhas) if (l.proprio) meses.forEach((m, i) => { e[chave(l.codigo, m)] = l.proprio![i] ? moeda(l.proprio![i]) : ''; });
    setEdicao(e); setEditando(true); setAviso(''); setErro('');
  };
  const gravar = async () => {
    const pedido = pedidoDoOrcamento(dados, filtro, edicao);
    if (pedido === null) { setEditando(false); return; }
    if (typeof pedido === 'string') { setErro(pedido); return; }
    setOcupado(true);
    try {
      const r = await gravarOrcamento(pedido);
      setEditando(false); setErro('');
      setAviso(`Orçamento gravado: ${r.gravados} valor${r.gravados === 1 ? '' : 'es'}${r.apagados ? ` e ${r.apagados} apagado${r.apagados === 1 ? '' : 's'}` : ''}.`);
    } catch (e) {
      setErro(mensagemDoErro(e));
    } finally {
      setOcupado(false);
    }
  };

  // Grade: com `todos`, os meses todos de uma vez (a que vai para a impressão); sem, a da tela (3 meses e as setas).
  const grade = (todos: boolean) => {
    const lista = todos ? meses : meses.slice(inicio, inicio + POR_VEZ);
    const idx = lista.map((m) => meses.indexOf(m));
    const setas = !todos && meses.length > POR_VEZ;
    return (
      <table className={`grade orc-grade ${todos ? 'orc-completa' : 'orc-tela'}`}>
        <thead>
          <tr className="orc-meses">
            <th rowSpan={2} className="orc-cod">Cod</th><th rowSpan={2} className="orc-conta">Conta</th>
            {lista.map((m) => <th key={m} colSpan={3} className="orc-mes">{MESES_ORCAMENTO[m - 1]}/{dados.ano}</th>)}
            {setas && (
              <th rowSpan={2} className="orc-setas">
                {inicio > 0 && <button type="button" className="orc-seta" title="Meses anteriores" aria-label="Meses anteriores" onClick={() => setInicio((i) => Math.max(0, i - POR_VEZ))}><ChevronLeftIcon /></button>}
                {inicio + POR_VEZ < meses.length && <button type="button" className="orc-seta" title="Próximos meses" aria-label="Próximos meses" onClick={() => setInicio((i) => i + POR_VEZ)}><ChevronRightIcon /></button>}
              </th>
            )}
            <th colSpan={3} className="orc-mes orc-total">Total</th>
          </tr>
          <tr className="orc-colunas">
            {[...lista, 0].map((m) => <Fragment key={m}><th className="num">Orçado</th><th className="num">Realizado</th><th className="num">Variação %</th></Fragment>)}
          </tr>
        </thead>
        <tbody>
          {dados.linhas.map((l) => (
            <tr key={l.codigo} className={l.analitica ? 'analitica' : 'sintetica'}>
              <td className="orc-cod" style={{ ['--nivel' as string]: l.nivel }}>{l.codigo}</td>
              <td className="orc-conta" title={l.classificacao}>{l.descricao}</td>
              {idx.map((i, k) => {
                const m = lista[k];
                const outros = l.proprio ? Math.round((l.orcado[i] - l.proprio[i]) * 100) / 100 : 0;
                return (
                  <Fragment key={m}>
                    <td className="num">
                      {editando && !todos && l.proprio ? (
                        <input className="campo orc-campo" inputMode="decimal" aria-label={`Orçado ${l.descricao} ${MESES_ORCAMENTO[m - 1]}`} value={edicao[chave(l.codigo, m)] ?? ''}
                          title={outros ? `O orçado mostrado inclui ${moeda(outros)} de outras empresas/centros; aqui grava só o do filtro.` : undefined}
                          onChange={(e) => setEdicao((x) => ({ ...x, [chave(l.codigo, m)]: e.target.value }))} />
                      ) : moeda(l.orcado[i])}
                    </td>
                    <td className="num">{moeda(l.realizado[i])}</td>
                    <td className="num">{moeda(variacaoOrcamento(l.orcado[i], l.realizado[i]))}</td>
                  </Fragment>
                );
              })}
              {setas && <td className="orc-setas" />}
              <td className="num orc-total">{moeda(l.totalOrcado)}</td>
              <td className="num">{moeda(l.totalRealizado)}</td>
              <td className="num">{moeda(variacaoOrcamento(l.totalOrcado, l.totalRealizado))}</td>
            </tr>
          ))}
          {!dados.linhas.length && <tr><td colSpan={lista.length * 3 + 6} className="vazio">{planos.carregando ? 'Carregando…' : 'Nenhuma conta encontrada.'}</td></tr>}
        </tbody>
      </table>
    );
  };

  return (
    <div className="erp-elevor">
      <div className="erp-aviso">{AVISO_TITULOS_REAL}</div>
      <div className="orc-botoes nao-imprimir">
        <button className="btn" type="button" title="Selecionar Filtros" onClick={() => { setForm(filtro); setErro(''); setJanela(true); }}><FilterAltOutlinedIcon /> Filtros</button>
        {editando ? (
          <>
            <button data-grava className="btn primario" type="button" disabled={ocupado} onClick={() => void gravar()}>Gravar</button>
            <button className="btn" type="button" onClick={() => { setEditando(false); setErro(''); }}>Cancelar</button>
          </>
        ) : (
          <button data-grava className="btn" type="button" onClick={editar} disabled={planos.carregando || orcado.carregando} title="Passa o Orçado das contas analíticas para campos editáveis">Editar</button>
        )}
        <button className="btn" type="button" onClick={() => window.print()}><PrintOutlinedIcon /> Imprimir</button>
        <button data-grava className="btn" type="button" disabled={somando} onClick={() => void somar()}
          title="Soma de novo os lançamentos no banco do ano (o realizado fica guardado; some de novo depois de baixar ou lançar)"><RefreshIcon /> Atualizar realizado</button>
      </div>
      <div className="orc-resumo">
        {filtro.tipo === 'mes' ? `${MESES_ORCAMENTO[Number(filtro.mes) - 1]}/${filtro.ano}` : `Ano ${filtro.ano}`}
        {' · '}{filtro.empresa ? nomeEmpresa(filtro.empresa) : 'Todas as empresas'}
        {' · '}{filtro.centro ? `Centro de custo ${filtro.centro}` : 'Todos os centros de custo'}
        {filtro.soMovimento ? ' · Só contas com movimento' : ''}
        <div className="muted small">
          {somando ? 'Somando o realizado do ano…' : realizado.realizado
            ? `Realizado: ${realizado.realizado.movimentos} lançamentos no banco, somados em ${realizado.realizado.calculadoEm?.toLocaleString('pt-BR') ?? '—'}.`
            : realizado.carregando ? '' : 'O realizado deste ano ainda não foi somado.'}
        </div>
      </div>
      {editando && (
        <div className="orc-dica nao-imprimir">
          Gravando o orçado de <b>{filtro.empresa ? nomeEmpresa(filtro.empresa) : 'grupo todo (sem empresa)'}</b>, centro de custo <b>{filtro.centro ? opcao(centros.find((c) => c.codigo === filtro.centro)) || filtro.centro : 'nenhum'}</b>.
          Conta sintética é a soma das analíticas. Valor vazio ou zero apaga.
        </div>
      )}
      {[planos.erro, orcado.erro, realizado.erro].filter(Boolean).map((x) => <div key={x} className="mensagem erro">{x}</div>)}
      {erro && !janela && <div className="mensagem erro">{erro}</div>}
      {aviso && <div className="mensagem">{aviso}</div>}
      <div className="orc-rolagem">{grade(false)}</div>
      <div className="orc-rolagem">{grade(true)}</div>

      {janela && (
        <div className="modal-fundo" onClick={() => setJanela(false)}>
          <div className="modal orc-filtros" role="dialog" aria-label="Filtros" onClick={(e) => e.stopPropagation()}>
            <div className="orc-filtros-topo">
              <h3>Filtros</h3>
              <button type="button" className="orc-fechar" aria-label="Fechar" onClick={() => setJanela(false)}><CloseIcon /></button>
            </div>
            <form onSubmit={(e) => { e.preventDefault(); pesquisar(); }}>
              <div className="orc-filtro-linha">
                <span className="orc-rotulo">Tipo de Data:</span>
                <select className="campo" aria-label="Tipo de Data" value={form.tipo} onChange={(e) => setForm((f) => ({ ...f, tipo: e.target.value as FiltroOrcamento['tipo'] }))}>
                  <option value="anual">Anual</option><option value="mes">Mês/Ano</option>
                </select>
                {form.tipo === 'mes' && (
                  <select className="campo" aria-label="Mês" value={form.mes} onChange={(e) => setForm((f) => ({ ...f, mes: e.target.value }))}>
                    {MESES_ORCAMENTO.map((n, i) => <option key={n} value={i + 1}>{n}</option>)}
                  </select>
                )}
                <input className="campo orc-ano" aria-label="Ano" inputMode="numeric" maxLength={4} value={form.ano}
                  onChange={(e) => setForm((f) => ({ ...f, ano: e.target.value.replace(/\D/g, '') }))} />
              </div>
              <div className="orc-filtro-linha">
                <span className="orc-rotulo">Empresa:</span>
                <select className="campo orc-lista" aria-label="Empresa" value={form.empresa} onChange={(e) => setForm((f) => ({ ...f, empresa: e.target.value }))}>
                  <option value="" />{empresas.map((x) => <option key={x.codigo} value={x.codigo}>{opcao(x)}</option>)}
                </select>
              </div>
              <div className="orc-filtro-linha">
                <span className="orc-rotulo">Centro de Custo:</span>
                <select className="campo orc-lista" aria-label="Centro de Custo" value={form.centro} onChange={(e) => setForm((f) => ({ ...f, centro: e.target.value }))}>
                  <option value="" />{centros.map((c) => <option key={c.codigo} value={c.codigo}>{opcao(c)}</option>)}
                </select>
              </div>
              <label className="orc-marcar">
                <input type="checkbox" checked={form.soMovimento} onChange={(e) => setForm((f) => ({ ...f, soMovimento: e.target.checked }))} /> Mostrar apenas contas com movimento
              </label>
              {erro && <div className="mensagem erro">{erro}</div>}
              <div className="botoes orc-pesquisar"><button className="btn primario" type="submit">Pesquisar</button></div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
