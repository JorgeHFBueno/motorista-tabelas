import { useEffect, useRef, useState, type FormEvent, type ReactNode } from 'react';
import {
  Accordion, AccordionDetails, AccordionSummary, Alert, Box, Button, Chip, CircularProgress, Container, Dialog, DialogActions, DialogContent,
  DialogTitle, MenuItem, Paper, Stack, Tab, Table, TableBody, TableCell, TableContainer, TableHead, TableRow, Tabs, TextField, Typography,
} from '@mui/material';
import ExpandMoreIcon from '@mui/icons-material/ExpandMore';
import { useAuth } from '../../contexts/AuthContext';
import { editaArea } from '../../services/credenciais';
import {
  HISTORICO_MAX_DIAS, ROTULO_FILTRO, ROTULO_QUERY, SEM_FILTROS, avisoDeCobertura, compacto, custosPorCategoria, dataBr, dataHora, erroDoPeriodo,
  executivo, hojeIso, inteiro, mensagemDeErro, mesRotulo, moeda, percentual, periodoPadrao, rankingDeObras, regrasEmTexto, rotulosDosFiltros, temFiltro,
  type Auditoria, type Classificacao, type Dashboard, type Filtros, type Historico, type Metricas, type Regime, type SqlVersionado,
} from './dashboardFinanceiroCore';
import { consultarDashboard, consultarHistorico, consultarNotasDaObra, lerSqlVersionado } from './dashboardFinanceiroDados';
import type { NotasObra } from '../resultado-obras/resultadoObrasCore';
import './dashboard-financeiro.css';

// Gestão › Dashboard financeiro (2026-12-03; The Manuscript, 03_APLICACAO_WEB/23_DASHBOARD_FINANCEIRO.md): as abas Dashboard e
// Auditoria do /MKI do ledur-dashboard-financeiro. Dashboard: resultado das obras em competência e caixa, com tributos e reconciliação,
// lidos do ERP360 a cada consulta, filtrados por empresa, obra, classificação e regime tributário. Auditoria (área dashboard 'editar'):
// quais queries rodaram nesta consulta, quanto levaram, o que devolveram, as regras e o SQL versionado. Nada fica gravado.

const corDoSinal = (v: number) => (v < 0 ? 'error.main' : undefined);
const Num = ({ children, cor }: { children: ReactNode; cor?: string }) => <TableCell className="num" sx={{ color: cor }}>{children}</TableCell>;
const Th = ({ children, num }: { children: ReactNode; num?: boolean }) => <TableCell className={num ? 'num' : undefined} sx={{ fontWeight: 700, whiteSpace: 'nowrap' }}>{children}</TableCell>;

function Quadro({ titulo, descricao, children }: { titulo: ReactNode; descricao?: ReactNode; children: ReactNode }) {
  return (
    <Paper variant="outlined" sx={{ p: { xs: 2, md: 3 } }}>
      <Typography variant="h6" component="h2">{titulo}</Typography>
      {descricao && <Typography variant="body2" color="text.secondary" sx={{ mt: 0.5, mb: 2 }}>{descricao}</Typography>}
      {children}
    </Paper>
  );
}

function Cartoes({ itens }: { itens: Array<[string, string, string?, string?]> }) {
  return (
    <Box sx={{ display: 'grid', gap: 1.5, gridTemplateColumns: 'repeat(auto-fit, minmax(190px, 1fr))', mb: 2 }}>
      {itens.map(([rotulo, valor, nota, cor]) => (
        <Paper key={rotulo} variant="outlined" sx={{ p: 1.5, minWidth: 0 }}>
          <Typography variant="body2" color="text.secondary">{rotulo}</Typography>
          <Typography component="p" title={valor} sx={{ fontWeight: 800, fontSize: '1.2rem', color: cor, fontVariantNumeric: 'tabular-nums', whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>{valor}</Typography>
          {nota && <Typography variant="caption" color="text.secondary">{nota}</Typography>}
        </Paper>
      ))}
    </Box>
  );
}

function useLargura() {
  const ref = useRef<HTMLDivElement>(null);
  const [L, setL] = useState(700);
  useEffect(() => {
    const el = ref.current;
    if (!el) return undefined;
    const ro = new ResizeObserver(() => setL(Math.max(300, Math.round(el.clientWidth))));
    ro.observe(el);
    return () => ro.disconnect();
  }, []);
  return [ref, L] as const;
}

const Legenda = ({ itens }: { itens: Array<[string, string]> }) => (
  <Stack direction="row" spacing={2} sx={{ mt: 0.5 }}>
    {itens.map(([cor, rotulo]) => <Typography key={rotulo} variant="caption" sx={{ display: 'flex', alignItems: 'center', gap: 0.5 }}><i style={{ width: 10, height: 10, borderRadius: 2, background: cor, display: 'inline-block' }} /> {rotulo}</Typography>)}
  </Stack>
);

/** Diferença mensal entre as contribuições de caixa e de competência. */
function Descasamento({ mensal }: { mensal: Dashboard['mensal'] }) {
  const [ref, L] = useLargura();
  if (!mensal.length) return <Typography variant="body2" color="text.secondary">Sem meses no período.</Typography>;
  const meses = mensal.map((m) => ({ anoMes: m.anoMes, gap: m.caixa.contribuicao - m.competencia.contribuicao }));
  const zero = 70;
  const meia = 52;
  const maxAbs = Math.max(1, ...meses.map((m) => Math.abs(m.gap)));
  const faixa = L / meses.length;
  const larg = Math.min(48, faixa * 0.7);
  return (
    <div className="dfi-grafico" ref={ref}>
      <svg width={L} height={150} viewBox={`0 0 ${L} 150`} role="img" aria-label="Diferença mensal entre a contribuição de caixa e a de competência">
        <line className="dfi-zero" x1={0} x2={L} y1={zero} y2={zero} />
        {meses.map((m, i) => {
          const x = i * faixa + (faixa - larg) / 2;
          const h = Math.max(1, (Math.abs(m.gap) / maxAbs) * meia);
          const pos = m.gap >= 0;
          return (
            <g key={m.anoMes}>
              <rect x={x} y={pos ? zero - h : zero} width={larg} height={h} rx={2} fill={pos ? 'var(--dfi-receita)' : 'var(--dfi-custo)'}><title>{`${mesRotulo(m.anoMes)}: ${moeda(m.gap)} ${pos ? 'de caixa adiantado' : 'reconhecido sem movimentar caixa'}`}</title></rect>
              <text className="dfi-eixo" x={x + larg / 2} y={zero + meia + 20} textAnchor="middle">{mesRotulo(m.anoMes)}</text>
            </g>
          );
        })}
      </svg>
      <Legenda itens={[['var(--dfi-receita)', 'Caixa adiantado'], ['var(--dfi-custo)', 'Reconhecido sem movimentar caixa']]} />
    </div>
  );
}

/** Receita e custos lado a lado, mês a mês (um regime). */
function ReceitaCusto({ mensal, regime }: { mensal: Dashboard['mensal']; regime: Regime }) {
  const [ref, L] = useLargura();
  const base = 150;
  const topo = 16;
  const max = Math.max(1, ...mensal.flatMap((m) => [m[regime].receita, m[regime].custos]));
  const faixa = L / Math.max(1, mensal.length);
  const larg = Math.min(22, (faixa - 10) / 2);
  const h = (v: number) => (v > 0 ? Math.max(1, (v / max) * (base - topo)) : 0);
  return (
    <div className="dfi-grafico" ref={ref}>
      <svg width={L} height={176} viewBox={`0 0 ${L} 176`} role="img" aria-label={`Receita e custos por mês, ${regime === 'caixa' ? 'caixa' : 'competência'}`}>
        <line className="dfi-zero" x1={0} x2={L} y1={base} y2={base} />
        {mensal.map((m, i) => {
          const x = i * faixa + (faixa - 2 * larg - 2) / 2;
          const v = m[regime];
          return (
            <g key={m.anoMes}>
              <title>{`${mesRotulo(m.anoMes)}: receita ${moeda(v.receita)}, custos ${moeda(v.custos)}`}</title>
              <rect x={x} y={base - h(v.receita)} width={larg} height={h(v.receita)} rx={2} fill="var(--dfi-receita)" />
              <rect x={x + larg + 2} y={base - h(v.custos)} width={larg} height={h(v.custos)} rx={2} fill="var(--dfi-custo)" />
              <text className="dfi-eixo" x={x + larg + 1} y={base + 18} textAnchor="middle">{mesRotulo(m.anoMes)}</text>
            </g>
          );
        })}
      </svg>
    </div>
  );
}

/** Barras mês a mês de um valor (detalhe de categoria). */
function BarrasMes({ meses }: { meses: Array<{ anoMes: string; valor: number }> }) {
  const [ref, L] = useLargura();
  const base = 120;
  const max = Math.max(1, ...meses.map((m) => m.valor));
  const faixa = L / Math.max(1, meses.length);
  const larg = Math.min(52, faixa * 0.7);
  return (
    <div className="dfi-grafico" ref={ref}>
      <svg width={L} height={146} viewBox={`0 0 ${L} 146`} role="img" aria-label="Custo mês a mês">
        <line className="dfi-zero" x1={0} x2={L} y1={base} y2={base} />
        {meses.map((m, i) => {
          const x = i * faixa + (faixa - larg) / 2;
          const hh = m.valor > 0 ? Math.max(1, (m.valor / max) * (base - 22)) : 0;
          return (
            <g key={m.anoMes}>
              {hh > 0 && <rect x={x} y={base - hh} width={larg} height={hh} rx={3} fill="var(--dfi-custo)"><title>{`${mesRotulo(m.anoMes)}: ${moeda(m.valor)}`}</title></rect>}
              {hh > 0 && larg >= 26 && <text className="dfi-valor" x={x + larg / 2} y={base - hh - 6} textAnchor="middle">{compacto(m.valor)}</text>}
              <text className="dfi-eixo" x={x + larg / 2} y={base + 18} textAnchor="middle">{mesRotulo(m.anoMes)}</text>
            </g>
          );
        })}
      </svg>
    </div>
  );
}

function ListaBarras({ itens, total, ativo, aoClicar }: { itens: Array<{ rotulo: string; valor: number }>; total: number; ativo?: string | null; aoClicar?: (rotulo: string) => void }) {
  const max = Math.max(1, ...itens.map((i) => i.valor));
  return (
    <ul className="dfi-barras">
      {itens.map((i) => {
        const conteudo = (
          <>
            <span className="k">{i.rotulo}</span>
            <span className="t"><i style={{ width: `${(i.valor / max) * 100}%` }} /></span>
            <span className="v">{moeda(i.valor)}</span>
            <span className="p">{total ? percentual(i.valor / total) : '—'}</span>
          </>
        );
        return (
          <li key={i.rotulo} className={ativo === i.rotulo ? 'on' : undefined}>
            {aoClicar ? <button type="button" aria-pressed={ativo === i.rotulo} onClick={() => aoClicar(i.rotulo)}>{conteudo}</button> : <div>{conteudo}</div>}
          </li>
        );
      })}
    </ul>
  );
}

function PlanoDeContas({ classe, valorClasse }: { classe: { contas?: Classificacao['contas'] | null; contasTruncadas?: boolean; quantidadeContas?: number }; valorClasse: number }) {
  if (!classe.contas) return null;
  return (
    <Box sx={{ my: 1 }}>
      <Typography variant="subtitle2">Plano de contas agregado</Typography>
      {classe.contasTruncadas && <Alert severity="info" sx={{ my: 1 }}>{classe.contas.length} de {classe.quantidadeContas} contas exibidas: os valores abaixo podem não somar 100% da classificação.</Alert>}
      {classe.contas.map((c) => (
        <Accordion key={`${c.conta}-${c.contaDescricao}`} disableGutters variant="outlined" sx={{ '&:before': { display: 'none' } }}>
          <AccordionSummary expandIcon={<ExpandMoreIcon />}>
            <Stack direction="row" spacing={2} sx={{ width: '100%', pr: 1 }} alignItems="center">
              <Typography variant="body2" sx={{ flex: 1, minWidth: 0 }} noWrap><b>{c.conta || '(sem conta)'}</b> {c.contaDescricao || '(sem descrição)'}</Typography>
              <Typography variant="body2" sx={{ fontVariantNumeric: 'tabular-nums' }}>{moeda(c.valor)}</Typography>
              <Typography variant="body2" color="text.secondary" sx={{ width: 56, textAlign: 'right' }}>{valorClasse ? percentual(c.valor / valorClasse) : '—'}</Typography>
            </Stack>
          </AccordionSummary>
          <AccordionDetails sx={{ pt: 0 }}>
            <Stack direction="row" useFlexGap flexWrap="wrap" gap={1}>{c.mensal.map((m) => <Chip key={m.anoMes} size="small" variant="outlined" label={`${mesRotulo(m.anoMes)} ${moeda(m.valor)}`} />)}</Stack>
          </AccordionDetails>
        </Accordion>
      ))}
    </Box>
  );
}

/** Histórico completo de uma obra (competência), sob demanda. */
function HistoricoObra({ obras, inicial, codObraInicial }: { obras: Dashboard['filtros']['opcoes']['obras']; inicial: { inicio: string; fim: string }; codObraInicial: string | null }) {
  const [codObra, setCodObra] = useState(codObraInicial ?? '');
  const [inicio, setInicio] = useState(inicial.inicio);
  const [fim, setFim] = useState(inicial.fim);
  const [estado, setEstado] = useState<{ carregando: boolean; erro: string | null; dados: Historico | null }>({ carregando: false, erro: null, dados: null });
  useEffect(() => { if (codObraInicial) setCodObra(codObraInicial); }, [codObraInicial]);
  const consultar = async (e: FormEvent) => {
    e.preventDefault();
    const erro = !codObra ? 'Escolha a obra.' : erroDoPeriodo(inicio, fim, HISTORICO_MAX_DIAS);
    if (erro) { setEstado({ carregando: false, erro, dados: null }); return; }
    setEstado({ carregando: true, erro: null, dados: null });
    try { setEstado({ carregando: false, erro: null, dados: await consultarHistorico(codObra, inicio, fim) }); } catch (err) { console.error('Dashboard: histórico', err); setEstado({ carregando: false, erro: mensagemDeErro(err), dados: null }); }
  };
  const d = estado.dados;
  return (
    <Quadro titulo="Histórico completo da obra" descricao="Resultado acumulado em competência. Consulta só quando pedida, com até 1830 dias (cerca de 5 anos) entre as datas.">
      <Stack component="form" onSubmit={consultar} direction={{ xs: 'column', sm: 'row' }} spacing={1.5} alignItems={{ sm: 'center' }} useFlexGap flexWrap="wrap">
        <TextField select size="small" label="Obra" value={codObra} onChange={(e) => setCodObra(e.target.value)} sx={{ minWidth: 260 }} slotProps={{ select: { displayEmpty: true }, inputLabel: { shrink: true } }}>
          <MenuItem value="" disabled>Escolha a obra</MenuItem>
          {obras.map((o) => <MenuItem key={o.codObra} value={o.codObra}>{o.codObra} · {o.obra || '(sem obra)'}</MenuItem>)}
        </TextField>
        <TextField size="small" type="date" label="Início" value={inicio} onChange={(e) => setInicio(e.target.value)} slotProps={{ inputLabel: { shrink: true } }} />
        <TextField size="small" type="date" label="Fim" value={fim} onChange={(e) => setFim(e.target.value)} slotProps={{ inputLabel: { shrink: true } }} />
        <Button type="submit" variant="contained" disabled={estado.carregando}>{estado.carregando ? 'Consultando…' : 'Ver histórico completo'}</Button>
        {d && <Button onClick={() => setEstado({ carregando: false, erro: null, dados: null })}>Fechar histórico</Button>}
      </Stack>
      {estado.erro && <Alert severity="error" sx={{ mt: 2 }}>{estado.erro}</Alert>}
      {d && (d.linhas === 0 ? <Alert severity="info" sx={{ mt: 2 }}>Nenhum movimento para a obra e o período informados.</Alert> : (
        <Box sx={{ mt: 2 }}>
          <Typography variant="body2" color="text.secondary" sx={{ mb: 1 }}>{d.obra || `Obra ${d.codObra}`} · {dataBr(d.periodo.inicio)} a {dataBr(d.periodo.fim)} · competência</Typography>
          <Cartoes itens={[
            ['Receita acumulada', moeda(d.resumo.receita), 'Soma do período pedido.'],
            ['Custos, deduções e despesas', moeda(d.resumo.custos)],
            ['Contribuição acumulada', moeda(d.resumo.contribuicao), `Margem ${percentual(d.resumo.margemPercentual)}`, corDoSinal(d.resumo.contribuicao)],
          ]} />
          <Accordion disableGutters variant="outlined" sx={{ '&:before': { display: 'none' } }}>
            <AccordionSummary expandIcon={<ExpandMoreIcon />}><Typography variant="body2" fontWeight={600}>Série mensal</Typography></AccordionSummary>
            <AccordionDetails sx={{ p: 0 }}>
              <TableContainer sx={{ maxHeight: 420 }}>
                <Table size="small" stickyHeader>
                  <TableHead><TableRow><Th>Mês</Th><Th num>Receita</Th><Th num>Custos / deduções / despesas</Th><Th num>Contribuição</Th><Th num>Margem</Th></TableRow></TableHead>
                  <TableBody>{d.mensal.map((m) => <TableRow key={m.anoMes}><TableCell>{mesRotulo(m.anoMes)}</TableCell><Num>{moeda(m.receita)}</Num><Num>{moeda(m.custos)}</Num><Num cor={corDoSinal(m.contribuicao)}>{moeda(m.contribuicao)}</Num><Num>{percentual(m.margemPercentual)}</Num></TableRow>)}</TableBody>
                </Table>
              </TableContainer>
            </AccordionDetails>
          </Accordion>
          <Typography variant="subtitle2" sx={{ mt: 2, mb: 1 }}>Classificações</Typography>
          {d.classificacoes.map((c) => (
            <Accordion key={c.classificacao} disableGutters variant="outlined" sx={{ '&:before': { display: 'none' } }}>
              <AccordionSummary expandIcon={<ExpandMoreIcon />}><Typography variant="body2">{c.classificacao}: <b>{moeda(c.contribuicao)}</b></Typography></AccordionSummary>
              <AccordionDetails>{c.contas ? <PlanoDeContas classe={c} valorClasse={Math.abs(c.receita || c.custos)} /> : <Typography variant="body2" color="text.secondary">O plano de contas é só para quem edita a área Dashboard financeiro.</Typography>}</AccordionDetails>
            </Accordion>
          ))}
        </Box>
      ))}
    </Quadro>
  );
}

/** Origem da receita (editar): as notas que formam o valor de uma obra e conta. */
function OrigemDaReceita({ obras, codObraInicial }: { obras: Dashboard['filtros']['opcoes']['obras']; codObraInicial: string | null }) {
  const hoje = hojeIso();
  const [codObra, setCodObra] = useState(codObraInicial ?? '');
  const [conta, setConta] = useState('');
  const [inicio, setInicio] = useState(`${hoje.slice(0, 7)}-01`);
  const [fim, setFim] = useState(hoje);
  const [estado, setEstado] = useState<{ carregando: boolean; erro: string | null; dados: NotasObra | null }>({ carregando: false, erro: null, dados: null });
  useEffect(() => { if (codObraInicial) setCodObra(codObraInicial); }, [codObraInicial]);
  const consultar = async (e: FormEvent) => {
    e.preventDefault();
    const erro = !codObra ? 'Escolha a obra.' : !/^3\.1\.1(?:\.\d+)+$/.test(conta.trim()) ? 'Informe uma conta de receita (3.1.1.x).' : erroDoPeriodo(inicio, fim, 30);
    if (erro) { setEstado({ carregando: false, erro, dados: null }); return; }
    setEstado({ carregando: true, erro: null, dados: null });
    try { setEstado({ carregando: false, erro: null, dados: await consultarNotasDaObra(codObra, conta.trim(), inicio, fim) }); } catch (err) { console.error('Dashboard: notas', err); setEstado({ carregando: false, erro: mensagemDeErro(err), dados: null }); }
  };
  const d = estado.dados;
  return (
    <Quadro titulo="Origem da receita" descricao="Só para quem edita a área: quais notas formam o valor de uma obra e conta de receita. Até 31 dias e 200 notas.">
      <Stack component="form" onSubmit={consultar} direction={{ xs: 'column', sm: 'row' }} spacing={1.5} alignItems={{ sm: 'center' }} useFlexGap flexWrap="wrap">
        <TextField select size="small" label="Obra" value={codObra} onChange={(e) => setCodObra(e.target.value)} sx={{ minWidth: 240 }} slotProps={{ select: { displayEmpty: true }, inputLabel: { shrink: true } }}>
          <MenuItem value="" disabled>Escolha a obra</MenuItem>
          {obras.map((o) => <MenuItem key={o.codObra} value={o.codObra}>{o.codObra} · {o.obra || '(sem obra)'}</MenuItem>)}
        </TextField>
        <TextField size="small" label="Conta" placeholder="3.1.1.02" value={conta} onChange={(e) => setConta(e.target.value)} slotProps={{ htmlInput: { maxLength: 40, inputMode: 'decimal' }, inputLabel: { shrink: true } }} />
        <TextField size="small" type="date" label="Início" value={inicio} onChange={(e) => setInicio(e.target.value)} slotProps={{ inputLabel: { shrink: true } }} />
        <TextField size="small" type="date" label="Fim" value={fim} onChange={(e) => setFim(e.target.value)} slotProps={{ inputLabel: { shrink: true } }} />
        <Button type="submit" variant="contained" disabled={estado.carregando}>{estado.carregando ? 'Consultando…' : 'Consultar notas'}</Button>
        {d && <Button onClick={() => setEstado({ carregando: false, erro: null, dados: null })}>Fechar detalhe</Button>}
      </Stack>
      {estado.erro && <Alert severity="error" sx={{ mt: 2 }}>{estado.erro}</Alert>}
      {d && (
        <Box sx={{ mt: 2 }}>
          <Typography variant="body2" color="text.secondary">Obra {d.codObra} · conta {d.conta} · {dataBr(d.periodo.inicio)} a {dataBr(d.periodo.fim)} · {d.quantidade} nota(s)</Typography>
          {d.truncado && <Alert severity="warning" sx={{ mt: 1 }}>Mostrando só as primeiras {d.limite} notas. Reduza o período para ver o restante.</Alert>}
          <TableContainer sx={{ mt: 1 }}>
            <Table size="small">
              <TableHead><TableRow><Th>Data</Th><Th>Nota</Th><Th num>Valor</Th></TableRow></TableHead>
              <TableBody>
                {!d.notas.length && <TableRow><TableCell colSpan={3} sx={{ color: 'text.secondary' }}>Nenhuma nota para a obra, conta e período.</TableCell></TableRow>}
                {d.notas.map((n, i) => <TableRow key={`${n.numero}-${i}`}><TableCell>{dataBr(n.data)}</TableCell><TableCell>{n.numero}</TableCell><Num>{moeda(n.valor)}</Num></TableRow>)}
              </TableBody>
            </Table>
          </TableContainer>
        </Box>
      )}
    </Quadro>
  );
}

function CustosPorCategoria({ d }: { d: Dashboard }) {
  const [regime, setRegime] = useState<Regime>('competencia');
  const [sel, setSel] = useState<string | null>(null);
  const linhas = custosPorCategoria(d, regime);
  const total = linhas.reduce((s, l) => s + l.custos, 0);
  const aberta = linhas.find((l) => l.classificacao === sel) ?? null;
  const rotulos = rotulosDosFiltros(d);
  return (
    <Quadro titulo="Custos por categoria" descricao="Categorias de custo do plano de contas nos lançamentos do centro de custo das obras. A obra vem do filtro do topo; o regime alterna entre competência e caixa sem nova consulta. Clique numa categoria para ver mês a mês.">
      <Stack direction="row" spacing={2} alignItems="center" useFlexGap flexWrap="wrap" sx={{ mb: 1.5 }}>
        <TextField select size="small" label="Regime" value={regime} onChange={(e) => { setRegime(e.target.value as Regime); setSel(null); }} sx={{ minWidth: 160 }}>
          <MenuItem value="competencia">Competência</MenuItem><MenuItem value="caixa">Caixa</MenuItem>
        </TextField>
        <Typography variant="body2" color="text.secondary">Obra: {rotulos.codObra === 'Todos' ? 'todas' : rotulos.codObra}</Typography>
        {total > 0 && <Typography variant="body2"><b>Total de custos: {moeda(total)}</b></Typography>}
      </Stack>
      {!linhas.length ? <Typography variant="body2" color="text.secondary">Nenhum custo classificado para o regime, o período e os filtros.</Typography>
        : <ListaBarras itens={linhas.map((l) => ({ rotulo: l.classificacao, valor: l.custos }))} total={total} ativo={sel} aoClicar={(r) => setSel(sel === r ? null : r)} />}
      {aberta && (
        <Box sx={{ mt: 2, pl: { md: 2 }, borderLeft: { md: 2 }, borderColor: { md: 'divider' } }}>
          <Stack direction="row" justifyContent="space-between" alignItems="center">
            <Typography variant="subtitle1" fontWeight={700}>{aberta.classificacao}</Typography>
            <Button size="small" onClick={() => setSel(null)}>Fechar detalhe</Button>
          </Stack>
          <Typography variant="body2" color="text.secondary">
            {regime === 'caixa' ? 'Caixa' : 'Competência'} · {moeda(aberta.custos)} em {aberta.mensal.filter((m) => m.valor > 0).length} de {aberta.mensal.length} meses do período.
          </Typography>
          {d.comContas ? <PlanoDeContas classe={aberta} valorClasse={aberta.custos} /> : <Typography variant="body2" color="text.secondary" sx={{ my: 1 }}>O plano de contas é só para quem edita a área.</Typography>}
          <BarrasMes meses={aberta.mensal} />
          <ListaBarras itens={aberta.mensal.map((m) => ({ rotulo: mesRotulo(m.anoMes), valor: m.valor }))} total={aberta.custos} />
        </Box>
      )}
    </Quadro>
  );
}

function Regimes({ d }: { d: Dashboard }) {
  const bloco = (titulo: string, sub: string, m: Metricas) => (
    <Paper variant="outlined" sx={{ p: 2, flex: '1 1 240px' }}>
      <Typography variant="subtitle1" fontWeight={800}>{titulo}</Typography>
      <Typography variant="caption" color="text.secondary">{sub}</Typography>
      {([['Receita', m.receita, 'var(--dfi-receita)'], ['Custos', m.custos, 'var(--dfi-custo)']] as const).map(([r, v, cor]) => (
        <Stack key={r} direction="row" justifyContent="space-between" sx={{ mt: 1 }}><Typography variant="body2" sx={{ display: 'flex', alignItems: 'center', gap: 0.75 }}><i style={{ width: 10, height: 10, borderRadius: 2, background: cor, display: 'inline-block' }} />{r}</Typography><Typography variant="body2" sx={{ fontVariantNumeric: 'tabular-nums' }}>{moeda(v)}</Typography></Stack>
      ))}
      <Stack direction="row" justifyContent="space-between" sx={{ mt: 1, pt: 1, borderTop: 1, borderColor: 'divider' }}><Typography variant="body2" fontWeight={700}>Contribuição direta</Typography><Typography variant="body2" fontWeight={700} sx={{ color: corDoSinal(m.contribuicao), fontVariantNumeric: 'tabular-nums' }}>{moeda(m.contribuicao)}</Typography></Stack>
    </Paper>
  );
  const dv = d.resumo.divergencia;
  return (
    <Quadro titulo="Os dois regimes" descricao="Indicadores do ERP360 no período escolhido.">
      <Stack direction="row" useFlexGap flexWrap="wrap" gap={1.5}>
        {bloco('Competência', 'Notas pela data de emissão.', d.resumo.competencia)}
        {bloco('Caixa', 'Entradas e saídas nos bancos.', d.resumo.caixa)}
        <Paper variant="outlined" sx={{ p: 2, flex: '1 1 240px' }}>
          <Typography variant="subtitle1" fontWeight={800}>Divergência</Typography>
          <Typography variant="caption" color="text.secondary">Caixa menos competência: diferença matemática entre os regimes.</Typography>
          <Typography sx={{ fontWeight: 800, fontSize: '1.4rem', my: 1, color: corDoSinal(dv.contribuicao), fontVariantNumeric: 'tabular-nums' }}>{moeda(dv.contribuicao)}</Typography>
          <Stack direction="row" justifyContent="space-between"><Typography variant="body2">Receita</Typography><Typography variant="body2">{moeda(dv.receita)}</Typography></Stack>
          <Stack direction="row" justifyContent="space-between"><Typography variant="body2">Custos</Typography><Typography variant="body2">{moeda(dv.custos)}</Typography></Stack>
        </Paper>
      </Stack>
    </Quadro>
  );
}

function AbaDashboard({ d, podeEditar, aoFiltrarObra, periodoAtual }: { d: Dashboard; podeEditar: boolean; aoFiltrarObra: (codObra: string) => void; periodoAtual: { inicio: string; fim: string } }) {
  const ex = executivo(d);
  const c = d.resumo.competencia;
  const ranking = rankingDeObras(d.obras);
  const f = d.filtros.aplicados;
  const avisoTrib = avisoDeCobertura(f, 'tributos');
  const avisoRec = avisoDeCobertura(f, 'reconciliacao');
  return (
    <Stack spacing={2.5}>
      <Quadro titulo="Visão executiva" descricao="Resultado consolidado das empresas no período, em competência. Contribuição direta é a receita menos os custos diretos das obras: não inclui tributos.">
        <Cartoes itens={[
          ['Receita', moeda(c.receita), 'Competência, escopo operacional.'],
          ['Custo direto', moeda(c.custos), 'Custos, despesas e deduções das obras.'],
          ['Contribuição direta', moeda(c.contribuicao), 'Receita menos custo direto. Sem tributos.', corDoSinal(c.contribuicao)],
          ['Margem', percentual(c.margemPercentual), 'Contribuição sobre a receita.', corDoSinal(c.contribuicao)],
          ['Obras no azul', inteiro(ex.azul), 'Contribuição direta positiva.'],
          ['Obras no vermelho', inteiro(ex.vermelho), 'Contribuição direta negativa.', ex.vermelho ? 'error.main' : undefined],
          ['Drenagem', moeda(ex.drenagem), 'Soma da contribuição das obras no vermelho.', corDoSinal(ex.drenagem)],
          ['Fora do resultado', moeda(ex.excluido), ex.maiorMotivo ? `Maior motivo: ${ex.maiorMotivo}` : 'Nada excluído no período.'],
        ]} />
        <Typography variant="subtitle2" sx={{ mb: 0.5 }}>Descasamento entre caixa e competência</Typography>
        <Typography variant="body2" color="text.secondary" sx={{ mb: 1 }}>Diferença mensal da contribuição. Acima de zero, o caixa está adiantado em relação ao reconhecido; abaixo, o resultado já foi reconhecido e o dinheiro ainda não se moveu.</Typography>
        <Descasamento mensal={d.mensal} />
      </Quadro>

      <Quadro titulo="Obras por margem" descricao="Da pior para a melhor margem de contribuição em competência. Clique numa obra para filtrar o painel inteiro por ela.">
        {!ranking.length ? <Typography variant="body2" color="text.secondary">Nenhuma obra no período e nos filtros.</Typography> : (
          <TableContainer sx={{ maxHeight: 440 }}>
            <Table size="small" stickyHeader>
              <TableHead><TableRow><Th>Obra</Th><Th num>Margem</Th><Th num>Contribuição</Th><Th num>Contrib. caixa</Th></TableRow></TableHead>
              <TableBody>
                {ranking.map((o) => (
                  <TableRow key={o.codObra} hover sx={{ cursor: 'pointer' }} onClick={() => aoFiltrarObra(o.codObra)} tabIndex={0} onKeyDown={(e) => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); aoFiltrarObra(o.codObra); } }}
                    aria-label={`${o.obra || 'sem obra'}, margem ${percentual(o.competencia.margemPercentual)}. Filtrar o painel por esta obra.`}>
                    <TableCell sx={{ borderLeft: 4, borderLeftColor: o.competencia.contribuicao < 0 ? 'error.main' : 'success.main' }}>{o.obra || '(sem obra)'} <Typography component="span" variant="caption" color="text.secondary">cód. {o.codObra}</Typography></TableCell>
                    <Num cor={corDoSinal(o.competencia.contribuicao)}>{percentual(o.competencia.margemPercentual)}</Num>
                    <Num cor={corDoSinal(o.competencia.contribuicao)}>{moeda(o.competencia.contribuicao)}</Num>
                    <Num cor={corDoSinal(o.caixa.contribuicao)}>{moeda(o.caixa.contribuicao)}</Num>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          </TableContainer>
        )}
      </Quadro>

      <HistoricoObra obras={d.filtros.opcoes.obras} inicial={periodoAtual} codObraInicial={f.codObra} />
      {podeEditar && <OrigemDaReceita obras={d.filtros.opcoes.obras} codObraInicial={f.codObra} />}
      <Regimes d={d} />

      <Quadro titulo="Evolução mensal" descricao="Receita e custos de cada mês; passe o cursor para ver os valores.">
        <Box sx={{ display: 'grid', gap: 2, gridTemplateColumns: { xs: '1fr', lg: '1fr 1fr' } }}>
          <div><Typography variant="subtitle2">Competência</Typography><ReceitaCusto mensal={d.mensal} regime="competencia" /></div>
          <div><Typography variant="subtitle2">Caixa</Typography><ReceitaCusto mensal={d.mensal} regime="caixa" /></div>
        </Box>
        <Legenda itens={[['var(--dfi-receita)', 'Receita'], ['var(--dfi-custo)', 'Custos']]} />
      </Quadro>

      <Quadro titulo="Empresas" descricao="Totais por empresa nos dois regimes.">
        <TableContainer>
          <Table size="small">
            <TableHead><TableRow><Th>Empresa</Th><Th num>Receita comp.</Th><Th num>Custo comp.</Th><Th num>Contrib. comp.</Th><Th num>Receita caixa</Th><Th num>Custo caixa</Th><Th num>Contrib. caixa</Th></TableRow></TableHead>
            <TableBody>{d.empresas.map((e) => (
              <TableRow key={e.codEmpresa}><TableCell>{e.empresa || '(sem empresa)'}</TableCell><Num>{moeda(e.competencia.receita)}</Num><Num>{moeda(e.competencia.custos)}</Num><Num cor={corDoSinal(e.competencia.contribuicao)}>{moeda(e.competencia.contribuicao)}</Num><Num>{moeda(e.caixa.receita)}</Num><Num>{moeda(e.caixa.custos)}</Num><Num cor={corDoSinal(e.caixa.contribuicao)}>{moeda(e.caixa.contribuicao)}</Num></TableRow>
            ))}</TableBody>
          </Table>
        </TableContainer>
      </Quadro>

      <CustosPorCategoria key={`${d.periodo.inicio}-${JSON.stringify(f)}`} d={d} />

      <Quadro titulo="Tributos sobre serviços" descricao="Os valores que a consulta de impostos devolve.">
        {avisoTrib && <Alert severity="info" sx={{ mb: 2 }}>{avisoTrib}</Alert>}
        <Cartoes itens={[
          ['Receita bruta de serviços', moeda(d.tributos.receitaBrutaServico), 'Sem rateio por obra.'],
          ['Total de tributos', moeda(d.tributos.totalTributos), 'Soma dos valores da consulta.'],
          ['Quantidade de notas', inteiro(d.tributos.qtdNotas), 'Sem duplicar por tributo.'],
        ]} />
        <Box sx={{ display: 'grid', gap: 2, gridTemplateColumns: { xs: '1fr', lg: '1fr 1fr' } }}>
          <TableContainer><Table size="small"><TableHead><TableRow><Th>Tributo</Th><Th num>Retido</Th><Th num>Próprio</Th><Th num>Total</Th></TableRow></TableHead>
            <TableBody>{d.tributos.porTributo.map((t) => <TableRow key={t.tributo}><TableCell>{t.tributo}</TableCell><Num>{moeda(t.retido)}</Num><Num cor={t.proprio < 0 ? 'warning.main' : undefined}>{moeda(t.proprio)}</Num><Num>{moeda(t.total)}</Num></TableRow>)}</TableBody></Table></TableContainer>
          <TableContainer><Table size="small"><TableHead><TableRow><Th>Empresa</Th><Th num>Receita bruta serviços</Th><Th num>Notas</Th><Th num>Tributos</Th></TableRow></TableHead>
            <TableBody>{d.tributos.porEmpresa.map((e) => <TableRow key={e.codEmpresa}><TableCell>{e.empresa || '(sem empresa)'}</TableCell><Num>{moeda(e.receitaBrutaServico)}</Num><Num>{inteiro(e.qtdNotas)}</Num><Num>{moeda(e.totalTributos)}</Num></TableRow>)}</TableBody></Table></TableContainer>
        </Box>
      </Quadro>

      <Quadro titulo="Reconciliação" descricao="A movimentação de caixa por entrada, exclusão e motivo.">
        {avisoRec && <Alert severity="info" sx={{ mb: 2 }}>{avisoRec}</Alert>}
        <Cartoes itens={[
          ['Movimentação total', moeda(d.reconciliacao.totalMovimentado), `${inteiro(d.reconciliacao.qtdLancamentos)} lançamentos`],
          ['Entra no dashboard', moeda(d.reconciliacao.totalDashboard), `${inteiro(d.reconciliacao.qtdLancamentosDashboard)} lançamentos`],
          ['Fora do dashboard', moeda(d.reconciliacao.totalExcluido), `${inteiro(d.reconciliacao.qtdLancamentosExcluidos)} lançamentos`],
        ]} />
        <TableContainer><Table size="small"><TableHead><TableRow><Th>Situação</Th><Th>Motivo</Th><Th num>Valor</Th><Th num>Lançamentos</Th></TableRow></TableHead>
          <TableBody>{d.reconciliacao.porMotivo.map((m) => <TableRow key={`${m.entraNoDashboard}-${m.motivo}`}><TableCell sx={{ color: m.entraNoDashboard ? undefined : 'warning.main', fontWeight: 600 }}>{m.entraNoDashboard ? 'Entra' : 'Excluído'}</TableCell><TableCell>{m.motivo}</TableCell><Num>{moeda(m.valor)}</Num><Num>{inteiro(m.qtdLancamentos)}</Num></TableRow>)}</TableBody></Table></TableContainer>
      </Quadro>
    </Stack>
  );
}

function AbaAuditoria({ a, rotulos }: { a: Auditoria | null; rotulos: Record<keyof Filtros, string> | null }) {
  const [sql, setSql] = useState<{ aberto: boolean; carregando: boolean; dados: SqlVersionado | null; erro: string | null }>({ aberto: false, carregando: false, dados: null, erro: null });
  if (!a) return <Alert severity="info">Carregue o Dashboard para ver a auditoria da consulta.</Alert>;
  const abrirSql = async (alias: string) => {
    setSql({ aberto: true, carregando: true, dados: null, erro: null });
    try { setSql({ aberto: true, carregando: false, dados: await lerSqlVersionado(alias), erro: null }); } catch (e) { console.error('Dashboard: SQL', e); setSql({ aberto: true, carregando: false, dados: null, erro: 'Não foi possível carregar o SQL versionado.' }); }
  };
  const Lista = ({ titulo, itens }: { titulo: string; itens: readonly string[] }) => (
    <Box><Typography variant="caption" fontWeight={700} color="text.secondary">{titulo}</Typography>
      {itens.length ? <Box component="ul" sx={{ m: 0, pl: 2.5, '& li': { fontSize: 13, overflowWrap: 'anywhere' } }}>{itens.map((i) => <li key={i}>{i}</li>)}</Box> : <Typography variant="body2">—</Typography>}</Box>
  );
  const filtrosTexto = (Object.keys(ROTULO_FILTRO) as Array<keyof Filtros>).map((k) => `${ROTULO_FILTRO[k]}: ${a.postProcessingFilters[k] ? rotulos?.[k] ?? a.postProcessingFilters[k] : 'Todos'}`);
  const coberturaTexto = (Object.keys(ROTULO_FILTRO) as Array<keyof Filtros>).map((k) => `${ROTULO_FILTRO[k]}: ${(a.filterCoverage[k] ?? []).map((q) => ROTULO_QUERY[q] ?? q).join(', ') || 'não'}`);
  return (
    <Stack spacing={2.5}>
      <Quadro titulo="Auditoria da consulta" descricao="De onde vêm os números do Dashboard nesta consulta: quais queries do ERP360 rodaram, com que parâmetros, quanto levaram e o que devolveram.">
        <Cartoes itens={[
          ['Origem', `${a.source} / ${a.service}`], ['Período', `${dataBr(a.periodo.inicio)} a ${dataBr(a.periodo.fim)}`], ['Parâmetros ERP360', 'DataInicio, DataFim'],
          ['Filtros depois da query', 'Empresa, Obra, Classificação, Regime'], ['Duração total', `${a.totalDurationMs} ms`], ['Executado em', dataHora(a.executedAt)], ['Queries', String(a.queries.length)],
        ]} />
        <Typography variant="body2" color="text.secondary">{a.note}</Typography>
      </Quadro>
      <Box sx={{ display: 'grid', gap: 2, gridTemplateColumns: { xs: '1fr', lg: '1fr 1fr' } }}>
        {a.queries.map((q) => (
          <Paper key={q.alias} variant="outlined" sx={{ p: 2, minWidth: 0 }}>
            <Stack direction="row" justifyContent="space-between" alignItems="center"><Typography variant="h6" component="h3">{q.catalog.title}</Typography><Chip size="small" color={q.status === 'OK' ? 'success' : 'error'} label={q.status} /></Stack>
            <Typography variant="body2" color="text.secondary" sx={{ mb: 1 }}>{q.catalog.purpose}</Typography>
            <Box sx={{ display: 'grid', gridTemplateColumns: 'repeat(2, minmax(0, 1fr))', gap: 0.5, mb: 1.5, '& dt': { color: 'text.secondary', fontSize: 12 }, '& dd': { m: 0, fontSize: 13, fontWeight: 600, overflowWrap: 'anywhere' } }} component="dl">
              {([['Alias', q.alias], ['Query ERP360', String(q.queryCode)], ['Fonte', q.catalog.sourceFile], ['Linhas', inteiro(q.rowCount)], ['Duração', `${q.durationMs} ms`], ['Executado em', dataHora(q.executedAt)],
                ['Campos devolvidos', String(q.fields.length)], ['Campos usados no cálculo', String(q.catalog.dashboardUsedFields.length)]] as const).map(([k, v]) => <div key={k}><dt>{k}</dt><dd>{v}</dd></div>)}
            </Box>
            <Box sx={{ display: 'grid', gap: 1.5, gridTemplateColumns: { xs: '1fr', md: '1fr 1fr' } }}>
              <Lista titulo="Parâmetros" itens={Object.entries(q.parameters).map(([k, v]) => `${k}: ${v}`)} />
              <Lista titulo="Filtros aplicados depois da query" itens={filtrosTexto} />
              <Lista titulo="Cobertura dos filtros" itens={coberturaTexto} />
              <Lista titulo="Tabelas usadas" itens={q.catalog.tables} />
              <Lista titulo="Campos devolvidos pela query" itens={q.fields} />
              <Lista titulo="Campos usados pelo Dashboard" itens={q.catalog.dashboardUsedFields} />
              <Lista titulo="Seções alimentadas" itens={q.catalog.dashboardUses} />
              <Lista titulo="Regras de agregação" itens={regrasEmTexto(q.catalog.aggregationRules)} />
            </Box>
            <Button variant="outlined" size="small" sx={{ mt: 1.5 }} onClick={() => void abrirSql(q.alias)}>Ver SQL versionado</Button>
          </Paper>
        ))}
      </Box>
      <Quadro titulo="Origem dos indicadores" descricao="De que query e de que campos sai cada indicador do Dashboard.">
        <TableContainer><Table size="small"><TableHead><TableRow><Th>Indicador</Th><Th>Query</Th><Th>Campos</Th></TableRow></TableHead>
          <TableBody>{a.indicatorOrigins.map((o) => <TableRow key={o.indicator}><TableCell sx={{ fontWeight: 600 }}>{o.indicator}</TableCell><TableCell>{o.query}</TableCell><TableCell>{o.fields.join(' → ')}</TableCell></TableRow>)}</TableBody></Table></TableContainer>
      </Quadro>
      <Dialog open={sql.aberto} onClose={() => setSql((s) => ({ ...s, aberto: false }))} maxWidth="lg" fullWidth className="dashboard-financeiro">
        <DialogTitle>{sql.dados?.title ?? (sql.carregando ? 'Carregando SQL…' : 'SQL indisponível')}</DialogTitle>
        <DialogContent>
          {sql.erro && <Alert severity="error">{sql.erro}</Alert>}
          {sql.dados && (<><Typography variant="body2" color="text.secondary" sx={{ mb: 1 }}>{sql.dados.sourceFile} · {sql.dados.note}</Typography><pre className="dfi-sql">{sql.dados.sql}</pre></>)}
        </DialogContent>
        <DialogActions><Button onClick={() => setSql((s) => ({ ...s, aberto: false }))}>Fechar</Button></DialogActions>
      </Dialog>
    </Stack>
  );
}

export default function DashboardFinanceiroPage() {
  const { authorizationProfile } = useAuth();
  const podeEditar = editaArea(authorizationProfile, 'dashboard');
  const padrao = periodoPadrao(hojeIso());
  const [aba, setAba] = useState<'dashboard' | 'auditoria'>('dashboard');
  const [inicio, setInicio] = useState(padrao.inicio);
  const [fim, setFim] = useState(padrao.fim);
  const [filtros, setFiltros] = useState<Filtros>(SEM_FILTROS);
  const [estado, setEstado] = useState<{ carregando: boolean; erro: string | null; dados: Dashboard | null; quando: string }>({ carregando: true, erro: null, dados: null, quando: '' });
  const pedido = useRef(0);

  const carregar = async (f: Filtros = filtros, de = inicio, ate = fim) => {
    const erro = erroDoPeriodo(de, ate);
    if (erro) { setEstado((s) => ({ ...s, carregando: false, erro })); return; }
    const meu = ++pedido.current;
    setEstado((s) => ({ ...s, carregando: true, erro: null }));
    try {
      const dados = await consultarDashboard(de, ate, f);
      if (meu !== pedido.current) return;
      setFiltros(dados.filtros.aplicados);
      setEstado({ carregando: false, erro: null, dados, quando: new Intl.DateTimeFormat('pt-BR', { hour: '2-digit', minute: '2-digit', second: '2-digit' }).format(new Date()) });
    } catch (e) {
      console.error('Dashboard financeiro', e);
      if (meu === pedido.current) setEstado((s) => ({ ...s, carregando: false, erro: mensagemDeErro(e), dados: null }));
    }
  };

  // eslint-disable-next-line react-hooks/exhaustive-deps
  useEffect(() => { void carregar(SEM_FILTROS); }, []);

  const d = estado.dados;
  const o = d?.filtros.opcoes;
  const rotulos = d ? rotulosDosFiltros(d) : null;
  const muda = (k: keyof Filtros, v: string) => setFiltros((f) => ({ ...f, [k]: v || null }));
  const sel = (k: keyof Filtros, rotulo: string, opcoes: Array<{ valor: string; nome: string }>, largura = 180) => (
    <TextField select size="small" label={rotulo} value={filtros[k] ?? ''} onChange={(e) => muda(k, e.target.value)} sx={{ minWidth: largura, maxWidth: 320 }} slotProps={{ select: { displayEmpty: true }, inputLabel: { shrink: true } }}>
      <MenuItem value="">Todos</MenuItem>
      {opcoes.map((x) => <MenuItem key={x.valor} value={x.valor}>{x.nome}</MenuItem>)}
    </TextField>
  );

  return (
    <Container maxWidth="xl" sx={{ py: 3 }} className="dashboard-financeiro">
      <Stack spacing={2}>
        <Typography variant="body1" color="text.secondary">Resultado por obra em competência e caixa, lado a lado, com tributos e reconciliação de caixa, lidos do ERP360 a cada consulta. Período de até 1 ano.</Typography>
        <Paper variant="outlined" sx={{ p: 2 }}>
          <Stack component="form" onSubmit={(e: FormEvent) => { e.preventDefault(); void carregar(); }} direction="row" spacing={1.5} alignItems="center" useFlexGap flexWrap="wrap">
            <TextField size="small" type="date" label="Início" value={inicio} onChange={(e) => setInicio(e.target.value)} slotProps={{ inputLabel: { shrink: true } }} />
            <TextField size="small" type="date" label="Fim" value={fim} onChange={(e) => setFim(e.target.value)} slotProps={{ inputLabel: { shrink: true } }} />
            {sel('codEmpresa', 'Empresa', (o?.empresas ?? []).map((x) => ({ valor: x.codEmpresa, nome: x.empresa || x.codEmpresa })))}
            {sel('codObra', 'Obra', (o?.obras ?? []).map((x) => ({ valor: x.codObra, nome: `${x.codObra} · ${x.obra || '(sem obra)'}` })), 220)}
            {sel('classificacao', 'Classificação', (o?.classificacoes ?? []).map((x) => ({ valor: x, nome: x })), 200)}
            {sel('crt', 'Regime tributário', (o?.regimesTributarios ?? []).map((x) => ({ valor: x.crt, nome: x.regimeTributario || x.crt })), 180)}
            <Button type="submit" variant="contained" disabled={estado.carregando}>Aplicar filtros</Button>
            <Button onClick={() => { setFiltros(SEM_FILTROS); void carregar(SEM_FILTROS); }} disabled={estado.carregando || !temFiltro(filtros)}>Limpar filtros</Button>
            <Button onClick={() => void carregar(d?.filtros.aplicados ?? filtros)} disabled={estado.carregando}>Atualizar dados</Button>
          </Stack>
          {d && rotulos && (
            <Stack direction="row" useFlexGap flexWrap="wrap" gap={1} sx={{ mt: 1.5 }} alignItems="center">
              {(Object.keys(ROTULO_FILTRO) as Array<keyof Filtros>).filter((k) => d.filtros.aplicados[k]).map((k) => <Chip key={k} size="small" label={`${ROTULO_FILTRO[k]}: ${rotulos[k]}`} onDelete={() => { const f = { ...d.filtros.aplicados, [k]: null }; setFiltros(f); void carregar(f); }} />)}
              <Typography variant="caption" color="text.secondary">
                {dataBr(d.periodo.inicio)} a {dataBr(d.periodo.fim)} · {d.meta.obras} obras · {d.meta.empresas} empresas · linhas do ERP: caixa {d.meta.linhas.caixa}, competência {d.meta.linhas.competencia}, impostos {d.meta.linhas.impostos}, reconciliação {d.meta.linhas.reconciliacao}{estado.quando ? ` · atualizado às ${estado.quando}` : ''}
              </Typography>
            </Stack>
          )}
        </Paper>
        {podeEditar && (
          <Tabs value={aba} onChange={(_, v) => setAba(v)} aria-label="Abas do Dashboard financeiro">
            <Tab value="dashboard" label="Dashboard" />
            <Tab value="auditoria" label="Auditoria" />
          </Tabs>
        )}
        {estado.erro && <Alert severity="error" action={<Button color="inherit" size="small" onClick={() => void carregar()}>Tentar de novo</Button>}>{estado.erro}</Alert>}
        {estado.carregando && !d && <Box display="flex" justifyContent="center" py={6}><CircularProgress /></Box>}
        {d && (
          <Box sx={{ opacity: estado.carregando ? 0.5 : 1, transition: 'opacity 150ms' }} aria-busy={estado.carregando}>
            {aba === 'auditoria' && podeEditar
              ? <AbaAuditoria a={d.auditoria} rotulos={rotulos} />
              : <AbaDashboard d={d} podeEditar={podeEditar} periodoAtual={{ inicio, fim }} aoFiltrarObra={(cod) => { const f = { ...d.filtros.aplicados, codObra: cod }; setFiltros(f); void carregar(f); window.scrollTo({ top: 0, behavior: 'smooth' }); }} />}
          </Box>
        )}
      </Stack>
    </Container>
  );
}
