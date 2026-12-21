import { useEffect, useMemo, useState } from 'react';
import { Link as RouterLink } from 'react-router-dom';
import {
  Alert, Box, Chip, Container, InputAdornment, Link, MenuItem, Paper, Stack, Tab, Table, TableBody, TableCell, TableContainer, TableHead,
  TableRow, Tabs, TextField, ToggleButton, ToggleButtonGroup, Typography,
} from '@mui/material';
import SearchIcon from '@mui/icons-material/Search';
import { useAuth } from '../../contexts/AuthContext';
import { veArea } from '../../services/credenciais';
import LoadingFallback from '../../components/LoadingFallback';
import { dataBr, hojeIso, prazo, reais } from './controleDominio';
import { lerDda } from './ddaDados';
import {
  SEM_FILTROS_DDA, atrasado, documentoBr, linhas, pertoDeVencer, porFornecedor, quemCobra, resumoEmpresas, somar, valorDoBoleto,
  type FiltrosDda, type LinhaDda, type RetratoDda,
} from './ddaDominio';

// Escritório › DDA (2026-12-21; The Manuscript, 03_APLICACAO_WEB/25_ESCRITORIO.md#escritoriodda): os boletos que o DDA do Sicredi
// mostra contra as empresas do grupo, recebidos todo dia pelo robô do Financeiro (Skyline da Nexxera) e enviados pela escritorioApi.
// Só leitura. Só quem edita a área Escritório (a rota, o menu e a Function escritorioDda conferem). Sem código de barras.
type Aba = 'vencer' | 'lista' | 'fornecedor' | 'saiu';
const ABAS: [Aba, string][] = [['vencer', 'Perto de vencer'], ['lista', 'Em aberto'], ['fornecedor', 'Por fornecedor'], ['saiu', 'Saíram da lista']];
const num = { textAlign: 'right', whiteSpace: 'nowrap' } as const;

export default function DdaPage() {
  const { authorizationProfile } = useAuth();
  const veCentral = veArea(authorizationProfile, 'automacoes');
  const hoje = hojeIso();
  const [retrato, setRetrato] = useState<RetratoDda | null>(null);
  const [erro, setErro] = useState('');
  const [aba, setAba] = useState<Aba>('vencer');
  const [filtros, setFiltros] = useState<FiltrosDda>(SEM_FILTROS_DDA);

  useEffect(() => {
    lerDda().then(setRetrato).catch((err: { code?: string; message?: string }) => {
      console.error('Erro ao carregar o DDA', err);
      setErro(err?.code === 'functions/not-found' ? 'Ainda não há DDA: o robô do Financeiro ainda não enviou o primeiro retrato.' : 'Não foi possível carregar o DDA.');
    });
  }, []);

  const abertos = useMemo(() => (retrato ? linhas(retrato, 'boletos', filtros) : []), [retrato, filtros]);
  const saiu = useMemo(() => (retrato ? linhas(retrato, 'saiu', filtros) : []), [retrato, filtros]);
  const velho = retrato ? atrasado(retrato, hoje) : null;

  return (
    <Container maxWidth="xl" sx={{ py: 3 }}>
      {erro && <Alert severity={retrato ? 'error' : 'info'}>{erro}</Alert>}
      {!retrato ? (!erro && <LoadingFallback />) : (
        <>
          <Cabecalho retrato={retrato} hoje={hoje} veCentral={veCentral} />
          {velho && (
            <Alert severity="warning" sx={{ mt: 2 }}>
              O arquivo mais antigo é de {dataBr(velho)}: a recepção do DDA pode ter parado, e a lista pode não estar em dia.
              {veCentral && <> Ver na <Link component={RouterLink} to="/automacoes/dda_skyline">Central dos robôs</Link>.</>}
            </Alert>
          )}
          <Stack direction={{ xs: 'column', md: 'row' }} spacing={1.5} alignItems={{ md: 'center' }} sx={{ mt: 2 }}>
            <Tabs value={aba} onChange={(_, v: Aba) => setAba(v)} variant="scrollable" scrollButtons="auto" sx={{ flex: 1, minWidth: 0 }}>
              {ABAS.map(([v, rotulo]) => <Tab key={v} value={v} label={rotulo} />)}
            </Tabs>
            <TextField select size="small" label="Empresa" value={filtros.empresa} sx={{ minWidth: 150 }}
              onChange={(e) => setFiltros({ ...filtros, empresa: e.target.value })}>
              <MenuItem value="">Todas</MenuItem>
              {retrato.empresas.map((e) => <MenuItem key={e.nome} value={e.nome}>{e.nome}</MenuItem>)}
            </TextField>
            <TextField size="small" placeholder="Buscar fornecedor, CNPJ ou documento" value={filtros.busca} sx={{ minWidth: 260 }}
              onChange={(e) => setFiltros({ ...filtros, busca: e.target.value })}
              slotProps={{ input: { startAdornment: <InputAdornment position="start"><SearchIcon fontSize="small" /></InputAdornment> } }} />
          </Stack>
          {aba === 'vencer' && <PertoDeVencer lista={abertos} hoje={hoje} />}
          {aba === 'lista' && <ListaBoletos lista={abertos} hoje={hoje} vazio="Nenhum boleto em aberto com esses filtros." />}
          {aba === 'fornecedor' && <PorFornecedor lista={abertos} hoje={hoje} />}
          {aba === 'saiu' && (
            <>
              <Typography variant="body2" color="text.secondary" sx={{ mt: 2 }}>
                Estavam no arquivo anterior de cada empresa e não estão no de agora: foram pagos ou baixados.
              </Typography>
              <ListaBoletos lista={saiu} hoje={hoje} saiu vazio="Nenhum boleto saiu da lista desde o arquivo anterior." />
            </>
          )}
        </>
      )}
    </Container>
  );
}

// ---------------------------------------------------------------- partes

function Cabecalho({ retrato, hoje, veCentral }: { retrato: RetratoDda; hoje: string; veCentral: boolean }) {
  const resumo = useMemo(() => resumoEmpresas(retrato, hoje), [retrato, hoje]);
  return (
    <Box>
      <Stack direction={{ xs: 'column', md: 'row' }} spacing={2}>
        {resumo.map((e) => (
          <Paper key={e.nome} variant="outlined" sx={{ p: 2, flex: 1, minWidth: 0 }}>
            <Stack direction="row" alignItems="baseline" spacing={1}>
              <Typography variant="h6" sx={{ flex: 1 }}>{e.nome}</Typography>
              <Typography variant="caption" color="text.secondary">arquivo de {dataBr(e.dia)}</Typography>
            </Stack>
            <Typography variant="h5" sx={{ fontWeight: 700 }}>{reais(e.total)}</Typography>
            <Typography variant="body2" color="text.secondary">{e.quantidade === 1 ? '1 boleto em aberto' : `${e.quantidade} boletos em aberto`}</Typography>
            <Stack direction="row" spacing={1} useFlexGap flexWrap="wrap" sx={{ mt: 1 }}>
              {e.vencidos > 0 && <Chip size="small" color="error" label={`${e.vencidos} vencido${e.vencidos > 1 ? 's' : ''} · ${reais(e.totalVencidos)}`} />}
              <Chip size="small" variant="outlined" label={`${e.semana} em 7 dias · ${reais(e.totalSemana)}`} />
              {e.anterior && <Chip size="small" variant="outlined" color="success" label={`${e.saiu} saiu${e.saiu === 1 ? '' : 'ram'} · ${reais(e.totalSaiu)}`} />}
            </Stack>
          </Paper>
        ))}
      </Stack>
      <Typography variant="caption" color="text.secondary" component="div" sx={{ mt: 1 }}>
        DDA do Sicredi: os boletos registrados contra o CNPJ de cada empresa, de qualquer banco. Recebido pelo robô do Financeiro
        {retrato.enviadoEm ? ` em ${dataBr(retrato.enviadoEm.slice(0, 10))} às ${retrato.enviadoEm.slice(11, 16)}` : ''}. Só leitura: o pagamento segue pelo banco.
        {veCentral && <> Situação do robô na <Link component={RouterLink} to="/automacoes/dda_skyline">Central dos robôs</Link>.</>}
      </Typography>
    </Box>
  );
}

function Fornecedor({ b }: { b: LinhaDda }) {
  return (
    <Box sx={{ minWidth: 0 }}>
      <Typography variant="body2" sx={{ fontWeight: 600 }} noWrap title={quemCobra(b)}>{quemCobra(b)}</Typography>
      <Typography variant="caption" color="text.secondary" component="div" noWrap>
        {documentoBr(b.fornecedor.documento)}{b.numero ? ` · doc. ${b.numero}` : ''}
      </Typography>
    </Box>
  );
}

function PertoDeVencer({ lista, hoje }: { lista: readonly LinhaDda[]; hoje: string }) {
  const [dias, setDias] = useState(7);
  const { vencidos, proximos } = useMemo(() => pertoDeVencer(lista, hoje, dias), [lista, hoje, dias]);
  const bloco = (titulo: string, itens: LinhaDda[], vazio: string, cor?: string) => (
    <Paper variant="outlined" sx={{ p: 2, flex: 1, minWidth: 0 }}>
      <Stack direction="row" alignItems="baseline" spacing={1} sx={{ mb: 1 }}>
        <Typography variant="h6" sx={{ flex: 1, color: cor }}>{titulo}</Typography>
        {itens.length > 0 && <Typography variant="body2" color="text.secondary">{itens.length} · {reais(somar(itens))}</Typography>}
      </Stack>
      {itens.length === 0 ? <Typography variant="body2" color="text.secondary">{vazio}</Typography> : (
        <Stack divider={<Box sx={{ borderTop: 1, borderColor: 'divider' }} />}>
          {itens.map((b) => (
            <Stack key={`${b.empresa}-${b.id}`} direction="row" alignItems="center" spacing={1} sx={{ py: 0.75 }}>
              <Box sx={{ flex: 1, minWidth: 0 }}>
                <Fornecedor b={b} />
                <Typography variant="caption" color="text.secondary" component="div">{dataBr(b.vencimento)} · {prazo(b.vencimento, hoje)} · {b.empresa}</Typography>
              </Box>
              <Typography variant="body2" sx={{ whiteSpace: 'nowrap' }}>{valorDoBoleto(b.valor, reais)}</Typography>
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
      <Typography variant="caption" color="text.secondary" component="div" sx={{ mt: 1 }}>
        "Vencido" é o que ainda estava no arquivo do dia depois do vencimento: o DDA não diz se já foi pago por outro meio.
      </Typography>
    </Box>
  );
}

function ListaBoletos({ lista, hoje, vazio, saiu = false }: { lista: readonly LinhaDda[]; hoje: string; vazio: string; saiu?: boolean }) {
  return (
    <>
      <Typography variant="body2" color="text.secondary" sx={{ mt: 2 }}>
        {lista.length === 1 ? '1 boleto' : `${lista.length} boletos`} · {reais(somar(lista))}
      </Typography>
      <TableContainer component={Paper} variant="outlined" sx={{ mt: 1 }}>
        <Table size="small">
          <TableHead>
            <TableRow>
              {['Vencimento', 'Fornecedor', 'Empresa', 'Valor'].map((t) => (
                <TableCell key={t} sx={{ fontWeight: 700, ...(t === 'Valor' ? { textAlign: 'right' } : {}) }}>{t}</TableCell>
              ))}
            </TableRow>
          </TableHead>
          <TableBody>
            {lista.map((b) => (
              <TableRow key={`${b.empresa}-${b.id}`} hover>
                <TableCell sx={{ whiteSpace: 'nowrap' }}>
                  {dataBr(b.vencimento)}
                  {!saiu && <Typography variant="caption" component="div" color={b.vencimento < hoje ? 'error.main' : 'text.secondary'}>{prazo(b.vencimento, hoje)}</Typography>}
                </TableCell>
                <TableCell sx={{ maxWidth: 420 }}><Fornecedor b={b} /></TableCell>
                <TableCell>{b.empresa}</TableCell>
                <TableCell sx={num}>{valorDoBoleto(b.valor, reais)}</TableCell>
              </TableRow>
            ))}
            {lista.length === 0 && (
              <TableRow><TableCell colSpan={4}><Typography variant="body2" color="text.secondary">{vazio}</Typography></TableCell></TableRow>
            )}
          </TableBody>
        </Table>
      </TableContainer>
    </>
  );
}

function PorFornecedor({ lista, hoje }: { lista: readonly LinhaDda[]; hoje: string }) {
  const grupos = useMemo(() => porFornecedor(lista, hoje), [lista, hoje]);
  return (
    <TableContainer component={Paper} variant="outlined" sx={{ mt: 2 }}>
      <Table size="small">
        <TableHead>
          <TableRow>
            <TableCell sx={{ fontWeight: 700 }}>Fornecedor</TableCell>
            <TableCell sx={{ fontWeight: 700, ...num }}>Boletos</TableCell>
            <TableCell sx={{ fontWeight: 700, ...num }}>Próximo vencimento</TableCell>
            <TableCell sx={{ fontWeight: 700, ...num }}>Vencido</TableCell>
            <TableCell sx={{ fontWeight: 700, ...num }}>Total em aberto</TableCell>
          </TableRow>
        </TableHead>
        <TableBody>
          {grupos.map((g) => (
            <TableRow key={g.chave} hover>
              <TableCell>
                <Typography variant="body2" sx={{ fontWeight: 600 }}>{g.nome}</Typography>
                <Typography variant="caption" color="text.secondary">{documentoBr(g.documento)}</Typography>
              </TableCell>
              <TableCell sx={num}>{g.quantidade}</TableCell>
              <TableCell sx={num}>{g.proximo ? dataBr(g.proximo) : '—'}</TableCell>
              <TableCell sx={{ ...num, color: g.vencido > 0 ? 'error.main' : undefined }}>{g.vencido > 0 ? reais(g.vencido) : '—'}</TableCell>
              <TableCell sx={{ ...num, fontWeight: 700 }}>{reais(g.total)}</TableCell>
            </TableRow>
          ))}
          {grupos.length === 0 && (
            <TableRow><TableCell colSpan={5}><Typography variant="body2" color="text.secondary">Nenhum boleto em aberto com esses filtros.</Typography></TableCell></TableRow>
          )}
        </TableBody>
      </Table>
    </TableContainer>
  );
}
