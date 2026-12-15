import { useEffect, useMemo, useState } from 'react';
import {
  Alert, Box, Button, Chip, Container, IconButton, InputAdornment, MenuItem, Paper, Snackbar, Stack, Tab, Table, TableBody, TableCell,
  TableContainer, TableHead, TableRow, Tabs, TextField, ToggleButton, ToggleButtonGroup, Tooltip, Typography,
} from '@mui/material';
import AddIcon from '@mui/icons-material/Add';
import CheckCircleIcon from '@mui/icons-material/CheckCircle';
import CheckCircleOutlineIcon from '@mui/icons-material/CheckCircleOutline';
import ChevronLeftIcon from '@mui/icons-material/ChevronLeft';
import ChevronRightIcon from '@mui/icons-material/ChevronRight';
import SearchIcon from '@mui/icons-material/Search';
import { useAuth } from '../../contexts/AuthContext';
import { editaArea } from '../../services/credenciais';
import { usePessoaAtual } from '../portal-cliente/portalArquivos';
import LoadingFallback from '../../components/LoadingFallback';
import CalendarioControle, { Pilula } from './CalendarioControle';
import LancamentoDialog from './LancamentoDialog';
import { carregarMestres, carregarObras, marcarPago, ouvirLancamentos, type Opcao } from './controleDados';
import {
  SEM_FILTROS, SITUACOES, TIPOS, agrupar, dataBr, filtrar, hojeIso, moverPeriodo, noPeriodo, pertoDeVencer, prazo, reais, rotuloPeriodo,
  situacao, tipoInfo, type Filtros, type Lancamento, type Periodo, type Situacao, type Tipo,
} from './controleDominio';

// Escritório › Controle (2026-12-14; The Manuscript, 03_APLICACAO_WEB/25_ESCRITORIO.md): os gastos da estadia dos mestres
// nas obras (aluguel, água, luz, telefone, alimentação). Abas: Calendário (grade do mês + o dia), Perto de vencer, Por obra,
// Por mestre, Por tipo e Lista. Área escritorio: 'ver' lê, 'editar' cria, corrige, paga e exclui.
type Aba = 'calendario' | 'vencer' | 'obra' | 'mestre' | 'tipo' | 'lista';
const ABAS: [Aba, string][] = [['calendario', 'Calendário'], ['vencer', 'Perto de vencer'], ['obra', 'Por obra'], ['mestre', 'Por mestre'], ['tipo', 'Por tipo'], ['lista', 'Lista']];

type Aberto = { lancamento: Lancamento | null; vencimento?: string };

export default function ControlePage() {
  const { authorizationProfile } = useAuth();
  const podeEditar = editaArea(authorizationProfile, 'escritorio');
  const autor = usePessoaAtual();
  const hoje = hojeIso();
  const [lista, setLista] = useState<Lancamento[] | null>(null);
  const [erro, setErro] = useState('');
  const [aba, setAba] = useState<Aba>('calendario');
  const [mes, setMes] = useState(hoje.slice(0, 7));
  const [dia, setDia] = useState(hoje);
  const [periodo, setPeriodo] = useState<Periodo>({ tipo: 'mes', mes: hoje.slice(0, 7) });
  const [filtros, setFiltros] = useState<Filtros>(SEM_FILTROS);
  const [aberto, setAberto] = useState<Aberto | null>(null);
  const [aviso, setAviso] = useState<string | null>(null);
  const [obras, setObras] = useState<Opcao[]>([]);
  const [mestres, setMestres] = useState<Opcao[]>([]);

  useEffect(() => ouvirLancamentos(setLista, (err) => {
    console.error('Erro ao carregar o Controle do escritório', err);
    setErro('Não foi possível carregar os lançamentos.');
  }), []);

  // As listas do cadastro: obras em andamento (obras-v2) e os mestres do CronoObra. Uma leitura por abertura da tela.
  useEffect(() => {
    if (!podeEditar) return;
    carregarObras().then(setObras).catch((err) => console.error('Erro ao carregar as obras', err));
    carregarMestres().then(setMestres).catch((err) => console.error('Erro ao carregar os mestres', err));
  }, [podeEditar]);

  const todos = useMemo(() => lista ?? [], [lista]);

  const alternarPago = (l: Lancamento) => {
    if (!autor) return;
    marcarPago(l.id, l.pagoEm ? '' : hoje, autor)
      .then(() => setAviso(l.pagoEm ? 'Voltou para a pagar.' : 'Marcado como pago.'))
      .catch((err) => { console.error('Erro ao marcar o pagamento', err); setAviso('Não foi possível gravar. Tente novamente.'); });
  };

  /** Clique numa linha de grupo: a Lista, filtrada por ele, no mesmo período. */
  const abrirGrupo = (por: 'obra' | 'mestre' | 'tipo', chave: string) => {
    setFiltros({
      ...SEM_FILTROS,
      ...(por === 'obra' ? { obraId: chave } : por === 'mestre' ? { mestreId: chave } : { tipo: chave as Tipo | '' }),
    });
    setAba('lista');
  };

  return (
    <Container maxWidth="xl" sx={{ py: 3 }}>
      <Stack direction={{ xs: 'column', md: 'row' }} spacing={1.5} alignItems={{ md: 'center' }}>
        <Tabs value={aba} onChange={(_, v: Aba) => setAba(v)} variant="scrollable" scrollButtons="auto" sx={{ flex: 1, minWidth: 0 }}>
          {ABAS.map(([v, rotulo]) => <Tab key={v} value={v} label={rotulo} />)}
        </Tabs>
        {podeEditar && (
          <Button variant="contained" startIcon={<AddIcon />} onClick={() => setAberto({ lancamento: null, vencimento: aba === 'calendario' ? dia : '' })}>
            Novo lançamento
          </Button>
        )}
      </Stack>

      {erro && <Alert severity="error" sx={{ mt: 2 }}>{erro}</Alert>}
      {!lista ? (!erro && <LoadingFallback />) : (
        <>
          {aba === 'calendario' && (
            <CalendarioControle lista={todos} hoje={hoje} mes={mes} dia={dia} podeEditar={podeEditar} onMes={setMes} onDia={setDia}
              onAbrir={(l) => setAberto({ lancamento: l })} onNovo={(d) => setAberto({ lancamento: null, vencimento: d })} onPago={alternarPago} />
          )}
          {aba === 'vencer' && <PertoDeVencer lista={todos} hoje={hoje} podeEditar={podeEditar} onAbrir={(l) => setAberto({ lancamento: l })} onPago={alternarPago} />}
          {(aba === 'obra' || aba === 'mestre' || aba === 'tipo') && (
            <Agrupado por={aba} lista={todos} hoje={hoje} periodo={periodo} onPeriodo={setPeriodo} onAbrir={(chave) => abrirGrupo(aba, chave)} />
          )}
          {aba === 'lista' && (
            <Lista lista={todos} hoje={hoje} periodo={periodo} onPeriodo={setPeriodo} filtros={filtros} onFiltros={setFiltros} podeEditar={podeEditar}
              onAbrir={(l) => setAberto({ lancamento: l })} onPago={alternarPago} />
          )}
        </>
      )}

      {aberto && (
        <LancamentoDialog lancamento={aberto.lancamento} vencimento={aberto.vencimento} lista={todos} obras={obras} mestres={mestres}
          podeEditar={podeEditar} onClose={() => setAberto(null)} onAviso={setAviso} />
      )}
      <Snackbar open={Boolean(aviso)} autoHideDuration={4000} onClose={() => setAviso(null)} message={aviso} />
    </Container>
  );
}

// ---------------------------------------------------------------- partes

function SeletorPeriodo({ periodo, onPeriodo, hoje }: { periodo: Periodo; onPeriodo: (p: Periodo) => void; hoje: string }) {
  return (
    <Stack direction="row" spacing={1} alignItems="center">
      <ToggleButtonGroup size="small" exclusive value={periodo.tipo} aria-label="Período"
        onChange={(_, t: Periodo['tipo'] | null) => {
          if (t === 'mes') onPeriodo({ tipo: 'mes', mes: hoje.slice(0, 7) });
          if (t === 'ano') onPeriodo({ tipo: 'ano', ano: hoje.slice(0, 4) });
          if (t === 'tudo') onPeriodo({ tipo: 'tudo' });
        }}>
        <ToggleButton value="mes">Mês</ToggleButton>
        <ToggleButton value="ano">Ano</ToggleButton>
        <ToggleButton value="tudo">Tudo</ToggleButton>
      </ToggleButtonGroup>
      {periodo.tipo !== 'tudo' && (
        <>
          <IconButton size="small" aria-label="Período anterior" onClick={() => onPeriodo(moverPeriodo(periodo, -1))}><ChevronLeftIcon /></IconButton>
          <Typography sx={{ fontWeight: 700, minWidth: 150, textAlign: 'center' }}>{rotuloPeriodo(periodo)}</Typography>
          <IconButton size="small" aria-label="Próximo período" onClick={() => onPeriodo(moverPeriodo(periodo, 1))}><ChevronRightIcon /></IconButton>
        </>
      )}
    </Stack>
  );
}

function ChipSituacao({ s }: { s: Situacao }) {
  const cor = s === 'pago' ? 'success' : s === 'vencido' ? 'error' : 'default';
  return <Chip size="small" label={SITUACOES[s]} color={cor} variant={s === 'aPagar' ? 'outlined' : 'filled'} />;
}

function BotaoPago({ l, podeEditar, onPago }: { l: Lancamento; podeEditar: boolean; onPago: (l: Lancamento) => void }) {
  const pago = Boolean(l.pagoEm);
  return (
    <Tooltip title={pago ? `Pago em ${dataBr(l.pagoEm)} — clique para voltar a "a pagar"` : 'Marcar como pago'}>
      <span>
        <IconButton size="small" disabled={!podeEditar} color={pago ? 'success' : 'default'} aria-label={pago ? 'Desmarcar pago' : 'Marcar como pago'}
          onClick={(e) => { e.stopPropagation(); onPago(l); }}>
          {pago ? <CheckCircleIcon /> : <CheckCircleOutlineIcon />}
        </IconButton>
      </span>
    </Tooltip>
  );
}

function PertoDeVencer({ lista, hoje, podeEditar, onAbrir, onPago }: {
  lista: readonly Lancamento[]; hoje: string; podeEditar: boolean; onAbrir: (l: Lancamento) => void; onPago: (l: Lancamento) => void;
}) {
  const [dias, setDias] = useState(7);
  const { vencidos, proximos } = useMemo(() => pertoDeVencer(lista, hoje, dias), [lista, hoje, dias]);
  const soma = (xs: Lancamento[]) => reais(xs.reduce((s, l) => s + (l.valor ?? 0), 0));
  const bloco = (titulo: string, itens: Lancamento[], vazio: string, cor?: string) => (
    <Paper variant="outlined" sx={{ p: 2, flex: 1, minWidth: 0 }}>
      <Stack direction="row" alignItems="baseline" spacing={1} sx={{ mb: 1 }}>
        <Typography variant="h6" sx={{ flex: 1, color: cor }}>{titulo}</Typography>
        {itens.length > 0 && <Typography variant="body2" color="text.secondary">{itens.length} · {soma(itens)}</Typography>}
      </Stack>
      {itens.length === 0 ? <Typography variant="body2" color="text.secondary">{vazio}</Typography> : (
        <Stack divider={<Box sx={{ borderTop: 1, borderColor: 'divider' }} />}>
          {itens.map((l) => (
            <Stack key={l.id} direction="row" alignItems="center" spacing={1} sx={{ py: 0.75, cursor: 'pointer' }} onClick={() => onAbrir(l)}>
              <Box sx={{ flex: 1, minWidth: 0 }}>
                <Pilula l={l} hoje={hoje} />
                <Typography variant="caption" color="text.secondary" component="div" noWrap sx={{ mt: 0.25 }}>
                  {dataBr(l.vencimento)} · {prazo(l.vencimento, hoje)}{l.obraNome ? ` · ${l.obraNome}` : ''}{l.mestreNome ? ` · ${l.mestreNome}` : ''}
                </Typography>
              </Box>
              {l.valor != null && <Typography variant="body2" sx={{ whiteSpace: 'nowrap' }}>{reais(l.valor)}</Typography>}
              <BotaoPago l={l} podeEditar={podeEditar} onPago={onPago} />
            </Stack>
          ))}
        </Stack>
      )}
    </Paper>
  );
  return (
    <Box sx={{ mt: 2 }}>
      <Stack direction="row" spacing={1} alignItems="center" sx={{ mb: 2 }}>
        <Typography variant="body2" color="text.secondary">Próximos</Typography>
        <ToggleButtonGroup size="small" exclusive value={dias} aria-label="Próximos dias" onChange={(_, d: number | null) => { if (d) setDias(d); }}>
          {[7, 15, 30].map((d) => <ToggleButton key={d} value={d}>{d} dias</ToggleButton>)}
        </ToggleButtonGroup>
      </Stack>
      <Stack direction={{ xs: 'column', md: 'row' }} spacing={2} alignItems="flex-start">
        {bloco('Vencidos', vencidos, 'Nada vencido.', 'error.main')}
        {bloco(`Vencem nos próximos ${dias} dias`, proximos, 'Nada vence nesse prazo.')}
      </Stack>
    </Box>
  );
}

function Agrupado({ por, lista, hoje, periodo, onPeriodo, onAbrir }: {
  por: 'obra' | 'mestre' | 'tipo'; lista: readonly Lancamento[]; hoje: string; periodo: Periodo; onPeriodo: (p: Periodo) => void; onAbrir: (chave: string) => void;
}) {
  const doPeriodo = useMemo(() => lista.filter((l) => noPeriodo(l, periodo)), [lista, periodo]);
  const grupos = useMemo(() => agrupar(doPeriodo, por, hoje), [doPeriodo, por, hoje]);
  const tipos = por === 'tipo' ? [] : ([...Object.keys(TIPOS), ''] as (Tipo | '')[]).filter((t) => grupos.some((g) => g.porTipo[t] != null));
  const total = grupos.reduce((s, g) => ({ q: s.q + g.quantidade, t: s.t + g.total, p: s.p + g.pago, a: s.a + g.aPagar }), { q: 0, t: 0, p: 0, a: 0 });
  const titulo = por === 'obra' ? 'Obra' : por === 'mestre' ? 'Mestre' : 'Tipo';
  const num = { textAlign: 'right', whiteSpace: 'nowrap' } as const;
  return (
    <Box sx={{ mt: 2 }}>
      <SeletorPeriodo periodo={periodo} onPeriodo={onPeriodo} hoje={hoje} />
      <TableContainer component={Paper} variant="outlined" sx={{ mt: 2 }}>
        <Table size="small">
          <TableHead>
            <TableRow>
              <TableCell sx={{ fontWeight: 700 }}>{titulo}</TableCell>
              <TableCell sx={{ fontWeight: 700, ...num }}>Lançamentos</TableCell>
              {tipos.map((t) => <TableCell key={t} sx={{ fontWeight: 700, ...num }}>{tipoInfo(t).rotulo}</TableCell>)}
              <TableCell sx={{ fontWeight: 700, ...num }}>Total</TableCell>
              <TableCell sx={{ fontWeight: 700, ...num }}>Pago</TableCell>
              <TableCell sx={{ fontWeight: 700, ...num }}>A pagar</TableCell>
            </TableRow>
          </TableHead>
          <TableBody>
            {grupos.map((g) => (
              <TableRow key={g.chave || 'sem'} hover sx={{ cursor: 'pointer' }} onClick={() => onAbrir(g.chave)}>
                <TableCell sx={{ fontWeight: 600 }}>
                  {por === 'tipo' && <Box component="span" sx={{ display: 'inline-block', width: 10, height: 10, borderRadius: '50%', bgcolor: tipoInfo(g.chave as Tipo | '').cor, mr: 1 }} />}
                  {g.rotulo}
                </TableCell>
                <TableCell sx={num}>{g.quantidade}</TableCell>
                {tipos.map((t) => <TableCell key={t} sx={num}>{g.porTipo[t] != null ? reais(g.porTipo[t]!) : '—'}</TableCell>)}
                <TableCell sx={{ ...num, fontWeight: 700 }}>{reais(g.total)}</TableCell>
                <TableCell sx={num}>{reais(g.pago)}</TableCell>
                <TableCell sx={{ ...num, color: g.vencido > 0 ? 'error.main' : undefined }}>
                  {reais(g.aPagar)}{g.vencido > 0 && <Typography variant="caption" component="div">{reais(g.vencido)} vencido</Typography>}
                </TableCell>
              </TableRow>
            ))}
            {grupos.length === 0 && (
              <TableRow><TableCell colSpan={5 + tipos.length}><Typography variant="body2" color="text.secondary">Nenhum lançamento no período.</Typography></TableCell></TableRow>
            )}
            {grupos.length > 1 && (
              <TableRow>
                <TableCell sx={{ fontWeight: 700 }}>Total</TableCell>
                <TableCell sx={{ ...num, fontWeight: 700 }}>{total.q}</TableCell>
                {tipos.map((t) => <TableCell key={t} sx={{ ...num, fontWeight: 700 }}>{reais(grupos.reduce((s, g) => s + (g.porTipo[t] ?? 0), 0))}</TableCell>)}
                <TableCell sx={{ ...num, fontWeight: 700 }}>{reais(total.t)}</TableCell>
                <TableCell sx={{ ...num, fontWeight: 700 }}>{reais(total.p)}</TableCell>
                <TableCell sx={{ ...num, fontWeight: 700 }}>{reais(total.a)}</TableCell>
              </TableRow>
            )}
          </TableBody>
        </Table>
      </TableContainer>
      <Typography variant="caption" color="text.secondary" component="div" sx={{ mt: 1 }}>
        Pelo vencimento; lançamentos sem vencimento só entram em "Tudo". Clique numa linha para ver os lançamentos.
      </Typography>
    </Box>
  );
}

function Lista({ lista, hoje, periodo, onPeriodo, filtros, onFiltros, podeEditar, onAbrir, onPago }: {
  lista: readonly Lancamento[]; hoje: string; periodo: Periodo; onPeriodo: (p: Periodo) => void; filtros: Filtros; onFiltros: (f: Filtros) => void;
  podeEditar: boolean; onAbrir: (l: Lancamento) => void; onPago: (l: Lancamento) => void;
}) {
  const visiveis = useMemo(() => filtrar(lista.filter((l) => noPeriodo(l, periodo)), filtros, hoje), [lista, periodo, filtros, hoje]);
  // As obras e mestres do filtro vêm dos próprios lançamentos (inclui as obras finalizadas).
  const obras = useMemo(() => [...new Map(lista.filter((l) => l.obraId).map((l) => [l.obraId, l.obraNome])).entries()].sort((a, b) => a[1].localeCompare(b[1], 'pt-BR')), [lista]);
  const mestres = useMemo(() => [...new Map(lista.filter((l) => l.mestreId).map((l) => [l.mestreId, l.mestreNome])).entries()].sort((a, b) => a[1].localeCompare(b[1], 'pt-BR')), [lista]);
  const total = visiveis.reduce((s, l) => s + (l.valor ?? 0), 0);
  const set = (f: Partial<Filtros>) => onFiltros({ ...filtros, ...f });
  const TODOS = '__todos';
  const SEM = '__sem';
  return (
    <Box sx={{ mt: 2 }}>
      <Stack direction="row" spacing={1.5} useFlexGap flexWrap="wrap" alignItems="center">
        <SeletorPeriodo periodo={periodo} onPeriodo={onPeriodo} hoje={hoje} />
        <TextField size="small" placeholder="Buscar descrição, obra ou mestre" value={filtros.busca} onChange={(e) => set({ busca: e.target.value })} sx={{ minWidth: 240, flex: 1 }}
          slotProps={{ input: { startAdornment: <InputAdornment position="start"><SearchIcon fontSize="small" /></InputAdornment> } }} />
      </Stack>
      <Stack direction="row" spacing={1.5} useFlexGap flexWrap="wrap" alignItems="center" sx={{ mt: 1.5 }}>
        <TextField select size="small" label="Tipo" value={filtros.tipo === '' ? SEM : filtros.tipo} sx={{ minWidth: 150 }}
          onChange={(e) => set({ tipo: e.target.value === SEM ? '' : e.target.value as Tipo | 'todos' })}>
          <MenuItem value="todos">Todos</MenuItem>
          {(Object.keys(TIPOS) as Tipo[]).map((t) => <MenuItem key={t} value={t}>{TIPOS[t].rotulo}</MenuItem>)}
          <MenuItem value={SEM}>Sem tipo</MenuItem>
        </TextField>
        <TextField select size="small" label="Obra" value={filtros.obraId === '' ? SEM : filtros.obraId ?? TODOS} sx={{ minWidth: 200 }}
          onChange={(e) => set({ obraId: e.target.value === TODOS ? null : e.target.value === SEM ? '' : e.target.value })}>
          <MenuItem value={TODOS}>Todas</MenuItem>
          {obras.map(([id, nome]) => <MenuItem key={id} value={id}>{nome}</MenuItem>)}
          <MenuItem value={SEM}>Sem obra</MenuItem>
        </TextField>
        <TextField select size="small" label="Mestre" value={filtros.mestreId === '' ? SEM : filtros.mestreId ?? TODOS} sx={{ minWidth: 170 }}
          onChange={(e) => set({ mestreId: e.target.value === TODOS ? null : e.target.value === SEM ? '' : e.target.value })}>
          <MenuItem value={TODOS}>Todos</MenuItem>
          {mestres.map(([id, nome]) => <MenuItem key={id} value={id}>{nome}</MenuItem>)}
          <MenuItem value={SEM}>Sem mestre</MenuItem>
        </TextField>
        <TextField select size="small" label="Situação" value={filtros.situacao} sx={{ minWidth: 140 }}
          onChange={(e) => set({ situacao: e.target.value as Situacao | '' })}>
          <MenuItem value="">Todas</MenuItem>
          {(Object.keys(SITUACOES) as Situacao[]).map((s) => <MenuItem key={s} value={s}>{SITUACOES[s]}</MenuItem>)}
        </TextField>
        <Typography variant="body2" color="text.secondary">
          {visiveis.length === 1 ? '1 lançamento' : `${visiveis.length} lançamentos`} · {reais(total)}
        </Typography>
      </Stack>
      <TableContainer component={Paper} variant="outlined" sx={{ mt: 2 }}>
        <Table size="small">
          <TableHead>
            <TableRow>
              {['Vencimento', 'Lançamento', 'Obra', 'Mestre', 'Valor', 'Situação', ''].map((t, i) => (
                <TableCell key={i} sx={{ fontWeight: 700, ...(t === 'Valor' ? { textAlign: 'right' } : {}) }}>{t}</TableCell>
              ))}
            </TableRow>
          </TableHead>
          <TableBody>
            {visiveis.map((l) => (
              <TableRow key={l.id} hover sx={{ cursor: 'pointer' }} onClick={() => onAbrir(l)}>
                <TableCell sx={{ whiteSpace: 'nowrap' }}>{l.vencimento ? dataBr(l.vencimento) : 'Sem data'}</TableCell>
                <TableCell sx={{ maxWidth: 320 }}><Pilula l={l} hoje={hoje} /></TableCell>
                <TableCell>{l.obraNome || '—'}</TableCell>
                <TableCell>{l.mestreNome || '—'}</TableCell>
                <TableCell sx={{ textAlign: 'right', whiteSpace: 'nowrap' }}>{l.valor != null ? reais(l.valor) : '—'}</TableCell>
                <TableCell><ChipSituacao s={situacao(l, hoje)} /></TableCell>
                <TableCell padding="checkbox"><BotaoPago l={l} podeEditar={podeEditar} onPago={onPago} /></TableCell>
              </TableRow>
            ))}
            {visiveis.length === 0 && (
              <TableRow><TableCell colSpan={7}><Typography variant="body2" color="text.secondary">
                {lista.length ? 'Nenhum lançamento encontrado.' : 'Nenhum lançamento registrado ainda.'}
              </Typography></TableCell></TableRow>
            )}
          </TableBody>
        </Table>
      </TableContainer>
    </Box>
  );
}
