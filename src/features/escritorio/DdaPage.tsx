import { useEffect, useMemo, useState } from 'react';
import { Link as RouterLink } from 'react-router-dom';
import {
  Accordion, AccordionDetails, AccordionSummary, Alert, Box, Button, Chip, Container, InputAdornment, Link, MenuItem, Paper, Snackbar, Stack, Tab, Table, TableBody, TableCell, TableContainer, TableHead,
  TableRow, Tabs, TextField, ToggleButton, ToggleButtonGroup, Typography,
} from '@mui/material';
import SearchIcon from '@mui/icons-material/Search';
import ExpandMoreIcon from '@mui/icons-material/ExpandMore';
import { useAuth } from '../../contexts/AuthContext';
import { veArea } from '../../services/credenciais';
import LoadingFallback from '../../components/LoadingFallback';
import { dataBr, hojeIso, prazo, reais } from './controleDominio';
import { usePessoaAtual } from '../portal-cliente/portalArquivos';
import { lerDda } from './ddaDados';
import DecisaoDialog from './DecisaoDialog';
import { ouvirDecisoes, ouvirRegras } from './ddaDecisoesDados';
import LancarDialog from './LancarDialog';
import { ouvirLancamentos, ouvirRobo } from './ddaLancamentoDados';
import { STATUS, podeDarEntrada, podeLancar, textoDoCaminho, type Lancador, type LancamentoErp, type RoboLancador, type SugestaoLancamento } from './ddaLancamento';
import { DECISOES, SEM_DECISOES, contarDecisoes, filtrarPorDecisao, pendenciaDo, type Decisao, type Decisoes, type FiltroDecisao, type PessoaRef } from './ddaDecisoes';
import {
  SEM_FILTROS_DDA, SITUACOES_BOLETO, SITUACOES_TITULO, atrasado, documentoBr, linhas, pendenciasErp, pertoDeVencer, porFornecedor, quemCobra,
  canceladasParadas, resumoEmpresas, somar, titulosDeCancelada, titulosErp, valorDoBoleto, type ConferenciaErp, type FiltrosDda, type LinhaDda, type LinhaTitulo, type RetratoDda, type SituacaoTitulo,
} from './ddaDominio';

// Escritório › DDA (2026-12-21; The Manuscript, 03_APLICACAO_WEB/25_ESCRITORIO.md#escritoriodda): os boletos que o DDA do Sicredi
// mostra contra as empresas do grupo, recebidos todo dia pelo robô do Financeiro (Skyline da Nexxera) e enviados pela escritorioApi.
// A aba Conferência com o ERP (2026-12-23) mostra o cruzamento que o robô faz com os títulos a pagar e o extrato do dia.
// Nela, cada pendência recebe decisão, responsável e observação, e cada fornecedor pode ter uma regra (escritorio-dda-*).
// O boleto sem título pode ser lançado pela nota (NF-e no fiscal) ou como título avulso (LancarDialog): o robô simula, uma pessoa aprova e o robô grava no ERP.
// O DDA e a conferência são só leitura e nada é pago. Só quem edita a área Escritório (a rota, o menu e a Function escritorioDda conferem). Sem código de barras.
type Aba = 'vencer' | 'erp' | 'lista' | 'fornecedor' | 'saiu';
const ABAS: [Aba, string][] = [['vencer', 'Perto de vencer'], ['erp', 'Conferência com o ERP'], ['lista', 'Em aberto'], ['fornecedor', 'Por fornecedor'], ['saiu', 'Saíram da lista']];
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
          <AvisoCanceladas conferencia={retrato.conferencia} hoje={hoje} />
          {velho && (
            <Alert severity="warning" sx={{ mt: 2 }}>
              O arquivo mais antigo é de {dataBr(velho)}: a recepção do DDA pode ter parado, e a lista pode não estar em dia.
              {veCentral && <> Ver na <Link component={RouterLink} to="/automacoes/dda_skyline">Central dos robôs</Link>.</>}
            </Alert>
          )}
          <Stack direction={{ xs: 'column', lg: 'row' }} spacing={1.5} alignItems={{ lg: 'center' }} sx={{ mt: 2 }}>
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
          {aba === 'erp' && <Conferencia conferencia={retrato.conferencia ?? null} lista={abertos} filtros={filtros} hoje={hoje} pessoas={retrato.pessoas ?? []} lancador={retrato.lancador ?? null} />}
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
              {e.anterior && <Chip size="small" variant="outlined" color="success" label={`${e.saiu} ${e.saiu === 1 ? 'saiu' : 'saíram'} da lista · ${reais(e.totalSaiu)}`} />}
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

/** Título em aberto de nota cancelada: fica no topo, em todas as abas e sem filtro, para ninguém pagar por engano. */
function AvisoCanceladas({ conferencia, hoje }: { conferencia: ConferenciaErp | null | undefined; hoje: string }) {
  const titulos = useMemo(() => titulosDeCancelada(conferencia), [conferencia]);
  if (!titulos.length) return null;
  return (
    <Alert severity="error" sx={{ mt: 2 }}>
      <Typography variant="body2" sx={{ fontWeight: 700 }}>{titulos.length === 1 ? 'Um título em aberto no ERP é de nota cancelada' : `${titulos.length} títulos em aberto no ERP são de nota cancelada`}</Typography>
      <Typography variant="body2">Não pague sem falar com o fornecedor: a nota pode ter sido refeita. O acerto do título é feito no ERP.</Typography>
      <Box component="ul" sx={{ m: 0, mt: 0.5, pl: 2.5 }}>
        {titulos.map((t) => (
          <Typography key={`${t.empresa}-${t.codigo}`} component="li" variant="body2">
            <b>{t.fornecedor}</b> · {t.empresa} · {reais(t.valor)} · {t.vencimento < hoje ? 'venceu' : 'vence'} {dataBr(t.vencimento)} · título {t.codigo}, nota {t.nota}{t.fonte === 'aviso' ? ' (aviso do fornecedor)' : ''}
          </Typography>
        ))}
      </Box>
    </Alert>
  );
}

function Fornecedor({ b, etiqueta = true }: { b: LinhaDda; etiqueta?: boolean }) {
  return (
    <Box sx={{ minWidth: 0 }}>
      <Typography variant="body2" sx={{ fontWeight: 600 }} noWrap title={quemCobra(b)}>{quemCobra(b)}</Typography>
      <Typography variant="caption" color="text.secondary" component="div" noWrap>
        {documentoBr(b.fornecedor.documento)}{b.numero ? ` · doc. ${b.numero}` : ''}
      </Typography>
      {b.erp?.notaCancelada && <Chip size="small" color="error" label={`Nota ${b.erp.notaCancelada} cancelada`} sx={{ mt: 0.25, mr: 0.5 }} />}
      {etiqueta && b.erp && b.erp.situacao !== 'certo' && (
        <Chip size="small" variant="outlined" color="warning" label={SITUACOES_BOLETO[b.erp.situacao].rotulo} sx={{ mt: 0.25 }} />
      )}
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

/** O horário ISO do robô em Brasília: "23/12/2026 às 12:05". */
const quando = (iso: string) => new Date(iso).toLocaleString('pt-BR', { timeZone: 'America/Sao_Paulo', dateStyle: 'short', timeStyle: 'short' }).replace(', ', ' às ');

/** As decisões e as regras, ao vivo; null enquanto carregam ou se não puderem ser lidas (a conferência aparece do mesmo jeito). */
function useDecisoes(hoje: string) {
  const [porBoleto, setPorBoleto] = useState<Decisoes['porBoleto'] | null>(null);
  const [regras, setRegras] = useState<Decisoes['regras'] | null>(null);
  const [erro, setErro] = useState(false);
  useEffect(() => {
    const falhou = (e: unknown) => { console.error('Erro ao carregar as decisões do DDA', e); setErro(true); };
    const parar = [ouvirDecisoes(hoje, setPorBoleto, falhou), ouvirRegras(setRegras, falhou)];
    return () => parar.forEach((p) => p());
  }, [hoje]);
  return { decisoes: useMemo(() => (porBoleto && regras && !erro ? { porBoleto, regras } : null), [porBoleto, regras, erro]), erro };
}

/** A fila do Lançar no ERP, ao vivo; null sem o lançador do robô ou se não puder ser lida (o botão não aparece). */
function useLancamentos(ligado: boolean) {
  const [lancamentos, setLancamentos] = useState<ReadonlyMap<string, LancamentoErp> | null>(null);
  const [robo, setRobo] = useState<RoboLancador | null>(null);
  useEffect(() => {
    if (!ligado) return undefined;
    const falhou = (e: unknown) => { console.error('Erro ao carregar os lançamentos do DDA', e); setLancamentos(null); };
    const parar = [ouvirLancamentos(setLancamentos, falhou), ouvirRobo(setRobo, falhou)];
    return () => parar.forEach((p) => p());
  }, [ligado]);
  return { lancamentos, robo };
}

function LancarDaLinha({ b, sugestao, lancamento, onLancar }: { b: LinhaDda; sugestao: SugestaoLancamento; lancamento: LancamentoErp | undefined; onLancar: () => void }) {
  const andando = lancamento && lancamento.status !== 'cancelado';
  return (
    <Stack direction="row" spacing={0.75} useFlexGap flexWrap="wrap" alignItems="center" sx={{ mt: 0.25 }}>
      {andando ? <Chip size="small" color={STATUS[lancamento.status].cor} label={`${STATUS[lancamento.status].rotulo}${lancamento.titulo ? ` · ${lancamento.titulo}` : ''}`} />
        : <Typography variant="caption" color={sugestao.caminho === 'nota_existe' ? 'warning.main' : 'text.secondary'} sx={{ whiteSpace: 'normal' }}>{textoDoCaminho(sugestao)}</Typography>}
      {(andando || podeLancar(b, sugestao) || podeDarEntrada(b, sugestao)) && <Button size="small" onClick={onLancar} sx={{ minWidth: 0, py: 0 }}>{andando ? 'Ver lançamento' : podeDarEntrada(b, sugestao) ? 'Dar entrada na nota' : 'Lançar no ERP'}</Button>}
    </Stack>
  );
}

const CORES_DECISAO: Record<Decisao, 'primary' | 'info' | 'secondary' | 'default'> = { lancar: 'primary', aguardar_carga: 'info', fornecedor: 'secondary', indevida: 'default' };

function DecisaoDaLinha({ b, decisoes, onDecidir }: { b: LinhaDda; decisoes: Decisoes; onDecidir: () => void }) {
  const p = pendenciaDo(b, decisoes);
  const anotacao = [p.registro?.observacao, p.regra?.observacao].filter(Boolean).join(' · ');
  return (
    <Box sx={{ mt: 0.5 }}>
      <Stack direction="row" spacing={0.75} useFlexGap flexWrap="wrap" alignItems="center">
        {p.decisao && <Chip size="small" color={CORES_DECISAO[p.decisao]} label={`${DECISOES[p.decisao]}${p.porRegra ? ' (regra)' : ''}`} />}
        {p.registro?.responsavel && <Chip size="small" variant="outlined" label={p.registro.responsavel.nome} />}
        <Button size="small" onClick={onDecidir} sx={{ minWidth: 0, py: 0 }}>{p.decisao || p.registro ? 'Mudar' : 'Decidir'}</Button>
      </Stack>
      {anotacao && <Typography variant="caption" color="text.secondary" component="div" sx={{ whiteSpace: 'normal' }}>{anotacao}</Typography>}
    </Box>
  );
}

function Conferencia({ conferencia, lista, filtros, hoje, pessoas, lancador }: {
  conferencia: ConferenciaErp | null; lista: readonly LinhaDda[]; filtros: FiltrosDda; hoje: string; pessoas: readonly PessoaRef[]; lancador: Lancador | null;
}) {
  const autor = usePessoaAtual();
  const { decisoes, erro } = useDecisoes(hoje);
  const [filtro, setFiltro] = useState<FiltroDecisao>('todas');
  const [aberto, setAberto] = useState<LinhaDda | null>(null);
  const [lancando, setLancando] = useState<LinhaDda | null>(null);
  const { lancamentos, robo } = useLancamentos(lancador !== null);
  const sugestoes = useMemo(() => new Map(lancador?.boletos.map((s) => [s.id, s])), [lancador]);
  const [aviso, setAviso] = useState<string | null>(null);
  const { certos, semConferencia } = useMemo(() => pendenciasErp(lista), [lista]);
  const contagem = useMemo(() => contarDecisoes(lista, decisoes ?? SEM_DECISOES, autor?.uid ?? ''), [lista, decisoes, autor]);
  const { grupos } = useMemo(() => pendenciasErp(filtrarPorDecisao(lista, decisoes ?? SEM_DECISOES, decisoes ? filtro : 'todas', autor?.uid ?? '')), [lista, decisoes, filtro, autor]);
  const titulos = useMemo(() => (conferencia ? titulosErp(conferencia, filtros) : []), [conferencia, filtros]);
  if (!conferencia) return <Alert severity="info" sx={{ mt: 2 }}>Ainda não há conferência com o ERP: o robô envia depois da próxima recepção do DDA.</Alert>;
  const { extrato } = conferencia;
  const empresas = conferencia.empresas.filter((e) => !filtros.empresa || e.nome === filtros.empresa);
  const antigos = empresas.reduce((s, e) => ({ q: s.q + e.vencidosAntigos.quantidade, v: s.v + e.vencidosAntigos.valor }), { q: 0, v: 0 });
  const debitos = empresas.reduce((s, e) => ({ q: s.q + e.debitosSemTitulo.quantidade, v: s.v + e.debitosSemTitulo.valor }), { q: 0, v: 0 });
  const doTipo = (s: SituacaoTitulo) => titulos.filter((t) => t.situacao === s);
  return (
    <Box sx={{ mt: 2 }}>
      <Typography variant="body2" color="text.secondary">
        Conferido em {quando(conferencia.geradoEm)}. {certos} de {lista.length} boletos com título certo no ERP (mesmo CNPJ, valor e vencimento).
        {semConferencia > 0 && ` ${semConferencia} ainda sem conferência.`}
        {canceladasParadas(conferencia, hoje) && ' A lista de notas canceladas está parada: pode faltar aviso de título de nota cancelada.'}
      </Typography>

      <Typography variant="h6" sx={{ mt: 2, mb: 1 }}>Boletos a conferir</Typography>
      {erro && <Alert severity="warning" sx={{ mb: 1 }}>Não foi possível carregar as decisões. A conferência aparece, mas não dá para decidir agora.</Alert>}
      {decisoes && contagem.todas > 0 && (
        <Stack direction="row" spacing={0.75} useFlexGap flexWrap="wrap" sx={{ mb: 1.5 }}>
          {([['todas', 'Todas'], ['sem', 'Sem decisão'], ['minhas', 'Minhas'], ...Object.entries(DECISOES)] as [FiltroDecisao, string][])
            .filter(([f]) => f === 'todas' || f === 'sem' || f === filtro || contagem[f] > 0)
            .map(([f, rotulo]) => (
              <Chip key={f} label={`${rotulo} · ${contagem[f]}`} onClick={() => setFiltro(f)} color={f === filtro ? 'primary' : 'default'} variant={f === filtro ? 'filled' : 'outlined'} />
            ))}
        </Stack>
      )}
      {grupos.length === 0 && <Typography variant="body2" color="text.secondary">Nenhum boleto com pendência nesses filtros.</Typography>}
      {grupos.map(({ situacao, itens }) => (
        <Accordion key={situacao} variant="outlined" disableGutters defaultExpanded={situacao !== 'outro_cnpj'}>
          <AccordionSummary expandIcon={<ExpandMoreIcon />}>
            <Box>
              <Typography sx={{ fontWeight: 700 }}>{SITUACOES_BOLETO[situacao].rotulo} · {itens.length} · {reais(somar(itens))}</Typography>
              <Typography variant="caption" color="text.secondary">{SITUACOES_BOLETO[situacao].dica}</Typography>
            </Box>
          </AccordionSummary>
          <AccordionDetails sx={{ p: 0, overflowX: 'auto' }}>
            <Table size="small">
              <TableHead>
                <TableRow>
                  {['Vencimento', 'Fornecedor', 'Empresa', 'Boleto', ...(situacao === 'sem_titulo' ? [] : ['Título no ERP'])].map((t) => (
                    <TableCell key={t} sx={{ fontWeight: 700, ...(t === 'Boleto' ? { textAlign: 'right' } : {}) }}>{t}</TableCell>
                  ))}
                </TableRow>
              </TableHead>
              <TableBody>
                {itens.map((b) => (
                  <TableRow key={`${b.empresa}-${b.id}`} hover>
                    <TableCell sx={{ whiteSpace: 'nowrap' }}>
                      {dataBr(b.vencimento)}
                      <Typography variant="caption" component="div" color={b.vencimento < hoje ? 'error.main' : 'text.secondary'}>{prazo(b.vencimento, hoje)}</Typography>
                    </TableCell>
                    <TableCell sx={{ maxWidth: 380 }}>
                      <Fornecedor b={b} etiqueta={false} />
                      {decisoes && autor && <DecisaoDaLinha b={b} decisoes={decisoes} onDecidir={() => setAberto(b)} />}
                      {situacao === 'sem_titulo' && lancamentos && sugestoes.has(b.id) && (
                        <LancarDaLinha b={b} sugestao={sugestoes.get(b.id)!} lancamento={lancamentos.get(b.id)} onLancar={() => setLancando(b)} />
                      )}
                    </TableCell>
                    <TableCell>{b.empresa}</TableCell>
                    <TableCell sx={num}>{valorDoBoleto(b.valor, reais)}</TableCell>
                    {situacao !== 'sem_titulo' && (
                      <TableCell>
                        {b.erp?.titulo && (
                          <>
                            {b.erp.titulo.codigo}{b.erp.titulo.numero ? ` · nº ${b.erp.titulo.numero}` : ''}
                            <Typography variant="caption" color="text.secondary" component="div">{reais(b.erp.titulo.valor)} · vence {dataBr(b.erp.titulo.vencimento)}</Typography>
                          </>
                        )}
                      </TableCell>
                    )}
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          </AccordionDetails>
        </Accordion>
      ))}

      <Typography variant="h6" sx={{ mt: 3 }}>Títulos do ERP e o extrato do banco</Typography>
      <Typography variant="body2" color="text.secondary" sx={{ mb: 1 }}>
        {extrato ? `Extrato de ${dataBr(extrato.dia)}, lido em ${quando(extrato.lidoEm)}. Vencidos dos 10 dias anteriores e o que vence em até 3 dias.`
          : 'Sem extrato recente: os títulos não foram conferidos com o banco.'}
      </Typography>
      {(['nao_pago', 'pago_sem_baixa', 'a_vencer', 'agendado', 'pago_hoje'] as const).map((s) => (
        <GrupoTitulos key={s} titulo={SITUACOES_TITULO[s]} itens={doTipo(s)} aberto={s !== 'agendado' && s !== 'pago_hoje'} />
      ))}
      {extrato && titulos.length === 0 && <Typography variant="body2" color="text.secondary">Nenhum título nesses filtros.</Typography>}
      <Typography variant="caption" color="text.secondary" component="div" sx={{ mt: 1 }}>
        {antigos.q > 0 && `Há ${antigos.q} título(s) em aberto no ERP vencidos há mais de 10 dias (${reais(antigos.v)}). `}
        {debitos.q > 0 && `${debitos.q} débito(s) do extrato sem título igual (${reais(debitos.v)}). `}
        Decidir só registra o que fazer. Lançar no ERP só grava depois de simulado e aprovado. Nada é baixado ou pago por aqui.
      </Typography>
      {aberto && decisoes && autor && (
        <DecisaoDialog key={aberto.id} b={aberto} pendencia={pendenciaDo(aberto, decisoes)} pessoas={pessoas} autor={autor} onClose={() => setAberto(null)} onAviso={setAviso} />
      )}
      {lancando && lancador && lancamentos && sugestoes.has(lancando.id) && (
        <LancarDialog key={`lancar-${lancando.id}`} b={lancando} sugestao={sugestoes.get(lancando.id)!} lancador={lancador} lancamento={lancamentos.get(lancando.id)} robo={robo} hoje={hoje} onClose={() => setLancando(null)} />
      )}
      <Snackbar open={Boolean(aviso)} autoHideDuration={4000} onClose={() => setAviso(null)} message={aviso} />
    </Box>
  );
}

function GrupoTitulos({ titulo, itens, aberto }: { titulo: string; itens: readonly LinhaTitulo[]; aberto: boolean }) {
  if (!itens.length) return null;
  return (
    <Accordion variant="outlined" disableGutters defaultExpanded={aberto}>
      <AccordionSummary expandIcon={<ExpandMoreIcon />}>
        <Typography sx={{ fontWeight: 700 }}>{titulo} · {itens.length} · {reais(somar(itens))}</Typography>
      </AccordionSummary>
      <AccordionDetails sx={{ p: 0, overflowX: 'auto' }}>
        <Table size="small">
          <TableBody>
            {itens.map((t) => (
              <TableRow key={`${t.empresa}-${t.codigo}`} hover>
                <TableCell sx={{ whiteSpace: 'nowrap' }}>{dataBr(t.vencimento)}</TableCell>
                <TableCell>
                  <Typography variant="body2" sx={{ fontWeight: 600 }}>{t.fornecedor}</Typography>
                  <Typography variant="caption" color="text.secondary">
                    título {t.codigo}{t.numero ? ` · nº ${t.numero}` : ''}{t.debitoEm ? ` · ${t.banco ?? 'banco'} em ${dataBr(t.debitoEm)}` : ''}
                  </Typography>
                </TableCell>
                <TableCell>{t.empresa}</TableCell>
                <TableCell sx={num}>{reais(t.valor)}</TableCell>
              </TableRow>
            ))}
          </TableBody>
        </Table>
      </AccordionDetails>
    </Accordion>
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
