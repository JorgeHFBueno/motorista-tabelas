import { useEffect, useRef, useState, type FormEvent, type ReactNode } from 'react';
import {
  Alert, Autocomplete, Box, Breadcrumbs, Button, CircularProgress, Container, Link, MenuItem, Paper, Stack, Table, TableBody, TableCell,
  TableContainer, TableFooter, TableHead, TableRow, TextField, Typography,
} from '@mui/material';
import { useAuth } from '../../contexts/AuthContext';
import { editaArea } from '../../services/credenciais';
import {
  categorias, compacto, dataBr, erroDoPeriodo, hojeIso, mensagemDeErro, mesRotulo, moeda, obrasPorMargem, percentual,
  periodoDoMes, periodoPadrao, recorteDeMargens, resumoHistorico,
  type Categoria, type Conta, type Metricas, type NotasObra, type Obra, type Resultado, type Tipo,
} from './resultadoObrasCore';
import { consultarNotasObra, consultarResultado } from './resultadoObrasDados';
import './resultado-obras.css';

// Gestão › Resultado por obra (2026-12-03; The Manuscript, 03_APLICACAO_WEB/22_RESULTADO_POR_OBRA.md): receita, custo direto,
// contribuição e margem de cada obra, por competência e por caixa, lidos do ERP360 a cada consulta (Functions resultadoObras e
// resultadoObrasNotas). As melhores e piores margens; escolher uma obra consulta de novo só com ela; o detalhe desce de receita ou
// custo → categoria → conta (editar) → mês → notas (editar, com obra e conta). Veio do Painel de Obras do ledur-dashboard-financeiro.

const corDoSinal = (v: number) => (v < 0 ? 'error.main' : 'success.main');

function Indicadores({ itens }: { itens: Array<[string, string, string?]> }) {
  return (
    <Box sx={{ display: 'grid', gap: 1.5, gridTemplateColumns: 'repeat(auto-fit, minmax(150px, 1fr))', mb: 2 }}>
      {itens.map(([rotulo, valor, cor]) => (
        <Paper key={rotulo} variant="outlined" sx={{ p: 1.5 }}>
          <Typography variant="body2" color="text.secondary">{rotulo}</Typography>
          <Typography component="p" sx={{ fontWeight: 800, fontSize: '1.15rem', color: cor, fontVariantNumeric: 'tabular-nums', whiteSpace: 'nowrap' }}>{valor}</Typography>
        </Paper>
      ))}
    </Box>
  );
}

const Rotulo = ({ children }: { children: ReactNode }) => <Typography variant="subtitle2" component="h3" sx={{ mt: 2, mb: 1 }}>{children}</Typography>;
const Nota = ({ children }: { children: ReactNode }) => <Typography variant="body2" color="text.secondary" sx={{ my: 1 }}>{children}</Typography>;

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

/** Barras mês a mês; com `aoClicar`, cada barra abre as notas do mês. */
function Barras({ meses, tipo, aoClicar, mesAtivo }: { meses: Array<{ anoMes: string; valor: number }>; tipo: Tipo; aoClicar?: (anoMes: string) => void; mesAtivo?: string | null }) {
  const [ref, L] = useLargura();
  const A = 150;
  const base = 120;
  const topo = 20;
  const max = Math.max(1, ...meses.map((m) => m.valor));
  const faixa = L / meses.length;
  const larg = Math.min(56, faixa * 0.7);
  return (
    <div className="res-grafico" ref={ref}>
      <svg width={L} height={A} viewBox={`0 0 ${L} ${A}`} role="img" aria-label={tipo === 'receita' ? 'Receita mês a mês' : 'Custo mês a mês'}>
        <line className="res-linha-zero" x1={0} x2={L} y1={base} y2={base} />
        {meses.map((m, i) => {
          const x = i * faixa + (faixa - larg) / 2;
          const h = m.valor > 0 ? Math.max(1, (m.valor / max) * (base - topo)) : 0;
          const clicavel = Boolean(aoClicar) && h > 0;
          return (
            <g key={m.anoMes}>
              {h > 0 && (
                <rect x={x} y={base - h} width={larg} height={h} rx={3} fill={tipo === 'receita' ? 'var(--res-receita)' : 'var(--res-custo)'}
                  className={clicavel ? `res-barra-clicavel${mesAtivo === m.anoMes ? ' on' : ''}` : undefined}
                  {...(clicavel ? {
                    role: 'button', tabIndex: 0, 'aria-label': `Receita de ${mesRotulo(m.anoMes)}, ${moeda(m.valor)}. Ver notas.`,
                    onClick: () => aoClicar!(m.anoMes), onKeyDown: (e: React.KeyboardEvent) => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); aoClicar!(m.anoMes); } },
                  } : {})}>
                  <title>{`${mesRotulo(m.anoMes)}: ${moeda(m.valor)}${clicavel ? ' — clique para ver as notas' : ''}`}</title>
                </rect>
              )}
              {h > 0 && larg >= 26 && <text className="res-valor" x={x + larg / 2} y={base - h - 6} textAnchor="middle">{compacto(m.valor)}</text>}
              <text className="res-eixo" x={x + larg / 2} y={base + 18} textAnchor="middle">{mesRotulo(m.anoMes)}</text>
            </g>
          );
        })}
      </svg>
    </div>
  );
}

/** Diferença mensal entre a contribuição de caixa e a de competência (acima: caixa adiantado; abaixo: reconhecido sem caixa). */
function Descasamento({ mensal }: { mensal: Resultado['mensal'] }) {
  const [ref, L] = useLargura();
  const meses = mensal.map((m) => ({ anoMes: m.anoMes, gap: m.caixa.contribuicao - m.competencia.contribuicao }));
  const A = 160;
  const zero = 70;
  const meia = 52;
  const maxAbs = Math.max(1, ...meses.map((m) => Math.abs(m.gap)));
  const faixa = L / meses.length;
  const larg = Math.min(48, faixa * 0.7);
  return (
    <div className="res-grafico" ref={ref}>
      <svg width={L} height={A} viewBox={`0 0 ${L} ${A}`} role="img" aria-label="Diferença mensal entre a contribuição de caixa e a de competência">
        <line className="res-linha-zero" x1={0} x2={L} y1={zero} y2={zero} />
        {meses.map((m, i) => {
          const x = i * faixa + (faixa - larg) / 2;
          const h = Math.max(1, (Math.abs(m.gap) / maxAbs) * meia);
          const positivo = m.gap >= 0;
          return (
            <g key={m.anoMes}>
              <rect x={x} y={positivo ? zero - h : zero} width={larg} height={h} rx={2} fill={positivo ? 'var(--res-receita)' : 'var(--res-custo)'}>
                <title>{`${mesRotulo(m.anoMes)}: ${moeda(m.gap)} ${positivo ? 'de caixa adiantado' : 'reconhecido sem movimentar caixa'}`}</title>
              </rect>
              <text className="res-eixo" x={x + larg / 2} y={zero + meia + 20} textAnchor="middle">{mesRotulo(m.anoMes)}</text>
            </g>
          );
        })}
      </svg>
      <Stack direction="row" spacing={2}>
        <Typography variant="caption" sx={{ display: 'flex', alignItems: 'center', gap: 0.5 }}><i style={{ width: 10, height: 10, borderRadius: 2, background: 'var(--res-receita)', display: 'inline-block' }} /> Caixa adiantado</Typography>
        <Typography variant="caption" sx={{ display: 'flex', alignItems: 'center', gap: 0.5 }}><i style={{ width: 10, height: 10, borderRadius: 2, background: 'var(--res-custo)', display: 'inline-block' }} /> Reconhecido sem movimentar caixa</Typography>
      </Stack>
    </div>
  );
}

function LinhaDrill({ rotulo, sub, valor, fatia, max, ativo, aoClicar }: { rotulo: string; sub?: string; valor: number; fatia: number; max: number; ativo: boolean; aoClicar: () => void }) {
  return (
    <li className={ativo ? 'on' : undefined}>
      <button type="button" onClick={aoClicar} aria-pressed={ativo}>
        <span className="k">{rotulo}{sub && <em>{sub}</em>}</span>
        <span className="barra"><i style={{ width: `${max ? (valor / max) * 100 : 0}%` }} /></span>
        <span className="v">{moeda(valor)}</span>
        <span className="p">{percentual(fatia)}</span>
        <span aria-hidden="true">›</span>
      </button>
    </li>
  );
}

function ItemObra({ obra, ativa, aoEscolher }: { obra: Obra; ativa: boolean; aoEscolher: () => void }) {
  const neg = obra.competencia.contribuicao < 0;
  return (
    <Box component="li" sx={{ listStyle: 'none', minWidth: 0 }}>
      <Box component="button" type="button" onClick={aoEscolher} aria-label={`${obra.obra || 'sem obra'}, margem ${percentual(obra.competencia.margemPercentual)}`}
        sx={{ display: 'flex', alignItems: 'center', gap: 1.5, width: '100%', p: 1, border: 0, borderRadius: 1.5, cursor: 'pointer', font: 'inherit', color: 'inherit', textAlign: 'left',
          bgcolor: ativa ? 'action.selected' : 'transparent', '&:hover': { bgcolor: 'action.hover' }, borderLeft: 4, borderColor: neg ? 'error.main' : 'success.main' }}>
        <Box sx={{ flex: 1, minWidth: 0 }}>
          <Typography variant="body2" fontWeight={700} noWrap>{obra.obra || '(sem obra)'}</Typography>
          <Typography variant="caption" color="text.secondary">cód. {obra.codObra} · {moeda(obra.competencia.contribuicao)}</Typography>
        </Box>
        <Typography fontWeight={800} sx={{ color: corDoSinal(obra.competencia.contribuicao), fontVariantNumeric: 'tabular-nums' }}>{percentual(obra.competencia.margemPercentual)}</Typography>
      </Box>
    </Box>
  );
}

type Selecao = { tipo: Tipo; categoria: Categoria } | null;
type EstadoNotas = { mes: string; carregando: boolean; erro?: string; dados?: NotasObra } | null;

export default function ResultadoObrasPage() {
  const { authorizationProfile } = useAuth();
  const podeEditar = editaArea(authorizationProfile, 'resultado');
  const padrao = periodoPadrao(hojeIso());
  const [inicio, setInicio] = useState(padrao.inicio);
  const [fim, setFim] = useState(padrao.fim);
  const [empresa, setEmpresa] = useState('');
  const [estado, setEstado] = useState<{ carregando: boolean; erro: string | null; dados: Resultado | null; quando: string }>({ carregando: true, erro: null, dados: null, quando: '' });
  // Obras do grupo (sem obra escolhida): alimentam o seletor mesmo quando a consulta está recortada numa obra.
  const [obrasDoGrupo, setObrasDoGrupo] = useState<Obra[]>([]);
  const [obraSel, setObraSel] = useState<string | null>(null);
  const [sel, setSel] = useState<Selecao>(null);
  const [conta, setConta] = useState<Conta | null>(null);
  const [notas, setNotas] = useState<EstadoNotas>(null);
  const pedido = useRef(0);
  const pedidoNotas = useRef(0);

  const carregar = async (codObra: string | null, de = inicio, ate = fim, codEmpresa = empresa) => {
    const erro = erroDoPeriodo(de, ate);
    if (erro) { setEstado((s) => ({ ...s, carregando: false, erro })); return; }
    const meu = ++pedido.current;
    setEstado((s) => ({ ...s, carregando: true, erro: null }));
    setSel(null); setConta(null); setNotas(null);
    try {
      const dados = await consultarResultado(de, ate, codEmpresa || null, codObra);
      if (meu !== pedido.current) return;
      setObraSel(codObra);
      if (!codObra) setObrasDoGrupo(dados.obras);
      setEstado({ carregando: false, erro: null, dados, quando: new Intl.DateTimeFormat('pt-BR', { hour: '2-digit', minute: '2-digit', second: '2-digit' }).format(new Date()) });
    } catch (e) {
      console.error('Resultado por obra', e);
      if (meu === pedido.current) setEstado((s) => ({ ...s, carregando: false, erro: mensagemDeErro(e), dados: null }));
    }
  };

  // eslint-disable-next-line react-hooks/exhaustive-deps
  useEffect(() => { void carregar(null); }, []);

  const abrirNotas = async (anoMes: string) => {
    if (!obraSel || !conta) return;
    if (notas?.mes === anoMes) { setNotas(null); return; }
    const meu = ++pedidoNotas.current;
    setNotas({ mes: anoMes, carregando: true });
    const { inicio: de, fim: ate } = periodoDoMes(anoMes);
    try {
      const dados = await consultarNotasObra(obraSel, conta.conta, de, ate);
      if (meu === pedidoNotas.current) setNotas({ mes: anoMes, carregando: false, dados });
    } catch (e) {
      console.error('Resultado por obra: notas', e);
      if (meu === pedidoNotas.current) setNotas({ mes: anoMes, carregando: false, erro: mensagemDeErro(e) });
    }
  };

  const d = estado.dados;
  const obra = d && obraSel ? d.obras.find((o) => o.codObra === obraSel) ?? null : null;
  const alvo: { competencia: Metricas; caixa: Metricas } | null = obra ?? (d ? d.resumo : null);
  const recorte = recorteDeMargens(obrasDoGrupo);
  const opcoesObra = obrasPorMargem(obrasDoGrupo);

  const blocoCategorias = (tipo: Tipo) => {
    if (!d) return null;
    const lista = categorias(d.classificacoes, tipo);
    if (!lista.length) return null;
    const total = lista.reduce((s, c) => s + c.valor, 0);
    const max = Math.max(...lista.map((c) => c.valor));
    const aberta = sel?.tipo === tipo ? sel.categoria : null;
    return (
      <>
        <Rotulo>{tipo === 'receita' ? 'Receitas' : 'Custos'} por categoria{obraSel ? '' : ', todas as obras'} — competência</Rotulo>
        <ul className={`res-drill ${tipo}`}>
          {lista.map((c) => {
            const ativo = aberta?.classificacao === c.classificacao;
            return <LinhaDrill key={c.classificacao} rotulo={c.classificacao} valor={c.valor} fatia={total ? c.valor / total : 0} max={max} ativo={ativo}
              aoClicar={() => { setSel(ativo ? null : { tipo, categoria: c }); setConta(null); setNotas(null); }} />;
          })}
        </ul>
        {aberta && detalheCategoria(tipo, aberta)}
      </>
    );
  };

  const detalheCategoria = (tipo: Tipo, c: Categoria) => {
    const eReceita = tipo === 'receita';
    const meses = conta ? conta.mensal.map((m) => ({ anoMes: m.anoMes, valor: Math.abs(m.valor) })) : c.mensal;
    const nome = conta ? `${conta.conta} · ${conta.contaDescricao}` : c.classificacao;
    const podeNotas = eReceita && podeEditar && Boolean(obraSel) && Boolean(conta);
    const h = meses.length ? resumoHistorico(meses) : null;
    const maxConta = Math.max(1, ...c.contas.map((x) => Math.abs(x.valor)));
    return (
      <Box sx={{ pl: { md: 2 }, borderLeft: { md: 2 }, borderColor: { md: 'divider' }, mb: 2 }}>
        {!podeEditar ? <Nota>O plano de contas é só para quem edita a área Resultado por obra.</Nota>
          : !c.contas.length ? <Nota>Plano de contas indisponível para esta categoria nesta consulta.</Nota>
            : (
              <>
                <Rotulo>Plano de contas dentro de {c.classificacao}</Rotulo>
                <ul className={`res-drill ${tipo}`}>
                  {c.contas.map((x) => {
                    const valor = Math.abs(x.valor);
                    const ativo = conta?.conta === x.conta && conta?.contaDescricao === x.contaDescricao;
                    return <LinhaDrill key={`${x.conta}-${x.contaDescricao}`} rotulo={x.conta} sub={x.contaDescricao} valor={valor} fatia={c.valor ? valor / c.valor : 0} max={maxConta} ativo={ativo}
                      aoClicar={() => { setConta(ativo ? null : x); setNotas(null); }} />;
                  })}
                </ul>
                {c.contasTruncadas && <Nota>Mostrando 50 de {c.quantidadeContas} contas, as de maior valor.</Nota>}
              </>
            )}
        {h && (
          <>
            <Rotulo>Histórico mensal {eReceita ? 'da receita' : 'do custo'} — {nome}{podeNotas ? ' · clique num mês para ver as notas' : ''}</Rotulo>
            <Barras meses={meses} tipo={tipo} aoClicar={podeNotas ? (m) => void abrirNotas(m) : undefined} mesAtivo={notas?.mes} />
            <Indicadores itens={[
              ['Total', moeda(h.total)],
              ['Meses com movimento', `${h.comMovimento} de ${meses.length}`],
              ['Mês do pico', mesRotulo(h.pico.anoMes)],
              ['Concentração', percentual(h.concentracao), !eReceita && h.concentracao > 0.4 ? 'error.main' : undefined],
            ]} />
            {eReceita && podeEditar && conta && !obraSel && <Nota>Para ver as notas, escolha uma obra: a consulta pede obra, conta e período.</Nota>}
          </>
        )}
        {notas && conta && obraSel && (
          <Box>
            <Stack direction="row" alignItems="center" justifyContent="space-between">
              <Rotulo>Notas de {mesRotulo(notas.mes)} · obra {obraSel} · conta {conta.conta}</Rotulo>
              <Button size="small" onClick={() => setNotas(null)}>Fechar notas</Button>
            </Stack>
            {notas.carregando && <Nota>Consultando notas…</Nota>}
            {notas.erro && <Alert severity="error">{notas.erro}</Alert>}
            {notas.dados && (notas.dados.notas.length === 0 ? <Nota>Nenhuma nota para esta obra, conta e mês.</Nota> : (
              <TableContainer>
                <Table size="small">
                  <TableHead><TableRow><TableCell sx={{ fontWeight: 700 }}>Data</TableCell><TableCell sx={{ fontWeight: 700 }}>Nota</TableCell><TableCell className="num" sx={{ fontWeight: 700 }}>Valor</TableCell></TableRow></TableHead>
                  <TableBody>{notas.dados.notas.map((n, i) => <TableRow key={`${n.numero}-${i}`}><TableCell>{dataBr(n.data)}</TableCell><TableCell>{n.numero}</TableCell><TableCell className="num">{moeda(n.valor)}</TableCell></TableRow>)}</TableBody>
                  <TableFooter><TableRow><TableCell>{notas.dados.quantidade} documentos</TableCell><TableCell /><TableCell className="num">{moeda(notas.dados.notas.reduce((s, n) => s + n.valor, 0))}</TableCell></TableRow></TableFooter>
                </Table>
              </TableContainer>
            ))}
            {notas.dados?.truncado && <Alert severity="warning" sx={{ mt: 1 }}>Mostrando só as primeiras {notas.dados.limite} notas. Reduza o período para ver o restante.</Alert>}
          </Box>
        )}
      </Box>
    );
  };

  return (
    <Container maxWidth="xl" sx={{ py: 3 }} className="resultado-obras">
      <Stack spacing={2}>
        <Typography variant="body1" color="text.secondary">
          Receita, custo direto, contribuição e margem de cada obra, por competência (notas) e por caixa (banco), lidos do ERP a cada consulta. Período de até 1 ano.
        </Typography>
        <Stack component="form" onSubmit={(e: FormEvent) => { e.preventDefault(); void carregar(null); }} direction={{ xs: 'column', sm: 'row' }} spacing={1.5} alignItems={{ sm: 'center' }} useFlexGap flexWrap="wrap">
          <TextField size="small" type="date" label="Início" value={inicio} onChange={(e) => setInicio(e.target.value)} slotProps={{ inputLabel: { shrink: true } }} />
          <TextField size="small" type="date" label="Fim" value={fim} onChange={(e) => setFim(e.target.value)} slotProps={{ inputLabel: { shrink: true } }} />
          <TextField select size="small" label="Empresa" value={empresa} onChange={(e) => setEmpresa(e.target.value)} sx={{ minWidth: 180 }} slotProps={{ select: { displayEmpty: true }, inputLabel: { shrink: true } }}>
            <MenuItem value="">Todas</MenuItem>
            {(d?.empresas ?? []).map((x) => <MenuItem key={x.codEmpresa} value={x.codEmpresa}>{x.empresa || x.codEmpresa}</MenuItem>)}
          </TextField>
          <Button type="submit" variant="contained" disabled={estado.carregando}>Aplicar</Button>
          <Button onClick={() => void carregar(obraSel)} disabled={estado.carregando}>Atualizar dados</Button>
          {estado.quando && !estado.carregando && <Typography variant="caption" color="text.secondary">Atualizado às {estado.quando}</Typography>}
        </Stack>

        {estado.erro && <Alert severity="error" action={<Button color="inherit" size="small" onClick={() => void carregar(obraSel)}>Tentar de novo</Button>}>{estado.erro}</Alert>}
        {estado.carregando && !d && <Box display="flex" justifyContent="center" py={6}><CircularProgress /></Box>}

        {d && (
          <>
            <Breadcrumbs aria-label="Onde você está">
              {obraSel || sel ? <Link component="button" type="button" onClick={() => { if (obraSel) void carregar(null); else { setSel(null); setConta(null); setNotas(null); } }}>Grupo</Link> : <Typography color="text.primary">Grupo</Typography>}
              {obra && (sel ? <Link component="button" type="button" onClick={() => { setSel(null); setConta(null); setNotas(null); }}>{obra.obra || `Obra ${obra.codObra}`}</Link> : <Typography color="text.primary">{obra.obra || `Obra ${obra.codObra}`}</Typography>)}
              {sel && (conta ? <Link component="button" type="button" onClick={() => { setConta(null); setNotas(null); }}>{sel.categoria.classificacao}</Link> : <Typography color="text.primary">{sel.categoria.classificacao}</Typography>)}
              {conta && <Typography color="text.primary">{`${conta.conta} ${conta.contaDescricao}`.trim()}</Typography>}
            </Breadcrumbs>

            {!d.obras.length ? <Alert severity="info">Nenhum dado para o período e os filtros escolhidos.</Alert> : (
              <Box sx={{ display: 'grid', gap: 2, gridTemplateColumns: { xs: '1fr', md: '340px minmax(0, 1fr)' }, alignItems: 'start', opacity: estado.carregando ? 0.5 : 1, transition: 'opacity 150ms' }} aria-busy={estado.carregando}>
                <Paper variant="outlined" sx={{ p: 2 }}>
                  <Typography variant="h6" component="h2">Obras por margem</Typography>
                  <Autocomplete size="small" sx={{ my: 1.5 }} options={opcoesObra} getOptionLabel={(o) => `${o.codObra} · ${o.obra || '(sem obra)'} — ${percentual(o.competencia.margemPercentual)}`}
                    value={opcoesObra.find((o) => o.codObra === obraSel) ?? null} onChange={(_, o) => void carregar(o ? o.codObra : null)} isOptionEqualToValue={(a, b) => a.codObra === b.codObra}
                    renderInput={(p) => <TextField {...p} label={`Escolher obra (${obrasDoGrupo.length})`} />} />
                  {obraSel && <Button size="small" onClick={() => void carregar(null)} sx={{ mb: 1 }}>Limpar obra selecionada</Button>}
                  {obraSel && obra ? (
                    <>
                      <Typography variant="overline" color="text.secondary" display="block">Obra selecionada</Typography>
                      <Box component="ul" sx={{ p: 0, m: 0 }}><ItemObra obra={obra} ativa aoEscolher={() => undefined} /></Box>
                    </>
                  ) : (
                    <>
                      <Typography variant="caption" color="text.secondary" display="block" sx={{ mb: 1 }}>
                        {obrasDoGrupo.length} obras{recorte.fora > 0 ? ` · ${recorte.fora} fora do recorte, use a lista acima` : ''}
                      </Typography>
                      {recorte.melhores.length > 0 && <Typography variant="overline" color="success.main">As melhores margens</Typography>}
                      <Box component="ul" sx={{ p: 0, m: 0, display: 'grid', gap: 0.5 }}>{recorte.melhores.map((o) => <ItemObra key={o.codObra} obra={o} ativa={false} aoEscolher={() => void carregar(o.codObra)} />)}</Box>
                      {recorte.piores.length > 0 && <Typography variant="overline" color="error.main" display="block" sx={{ mt: 1 }}>As piores margens</Typography>}
                      <Box component="ul" sx={{ p: 0, m: 0, display: 'grid', gap: 0.5 }}>{recorte.piores.map((o) => <ItemObra key={o.codObra} obra={o} ativa={false} aoEscolher={() => void carregar(o.codObra)} />)}</Box>
                    </>
                  )}
                </Paper>

                <Paper variant="outlined" sx={{ p: { xs: 2, md: 3 }, minWidth: 0 }}>
                  <Typography variant="h6" component="h2" sx={{ mb: 1.5 }}>
                    {obra ? `${obra.obra || '(sem obra)'} · cód. ${obra.codObra}` : `Todas as obras · ${d.obras.length} no período`}
                  </Typography>
                  {alvo && (
                    <Indicadores itens={[
                      ['Receita', moeda(alvo.competencia.receita)],
                      ['Custo direto', moeda(alvo.competencia.custos)],
                      ['Contribuição', moeda(alvo.competencia.contribuicao), corDoSinal(alvo.competencia.contribuicao)],
                      ['Margem', percentual(alvo.competencia.margemPercentual), corDoSinal(alvo.competencia.contribuicao)],
                      ['Contrib. caixa', moeda(alvo.caixa.contribuicao), corDoSinal(alvo.caixa.contribuicao)],
                    ]} />
                  )}
                  {!obraSel && (
                    <>
                      <Rotulo>Descasamento entre caixa e competência</Rotulo>
                      <Descasamento mensal={d.mensal} />
                    </>
                  )}
                  {blocoCategorias('receita')}
                  {blocoCategorias('custo')}
                </Paper>
              </Box>
            )}
          </>
        )}

        <Paper variant="outlined" sx={{ p: { xs: 2, md: 3 } }}>
          <Typography variant="h6" component="h2">Como ler</Typography>
          <Box component="ul" sx={{ m: 0, mt: 1, pl: 2.5, '& li': { mb: 0.5 } }}>
            <li>Competência: as notas do período, pela data de emissão. Caixa: o que entrou e saiu dos bancos no período.</li>
            <li>Entram só os lançamentos operacionais que contam no resultado, nos centros de custo das obras; a margem é a contribuição dividida pela receita.</li>
            <li>A lista mostra as 2 melhores e as 3 piores margens; as demais ficam em “Escolher obra”. Obra sem receita fica no extremo, pelo sinal da contribuição.</li>
            <li>O plano de contas e as notas são só para quem edita a área. As notas pedem obra, conta de receita e mês.</li>
            <li>Os números vêm do ERP360 a cada consulta. Nada fica gravado.</li>
          </Box>
        </Paper>
      </Stack>
    </Container>
  );
}
