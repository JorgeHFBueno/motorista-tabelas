import { useEffect, useMemo, useState, type MouseEvent, type ReactNode } from 'react';
import { Link as RouterLink } from 'react-router-dom';
import {
  Alert, Autocomplete, Box, Button, ButtonBase, Chip, Collapse, Container, Dialog, DialogActions, DialogContent, DialogTitle, Divider, Drawer,
  IconButton, InputAdornment, Link, ListItemText, Menu, MenuItem, Paper, Snackbar, Stack, Step, StepLabel, Stepper, Tab, Table, TableBody,
  TableCell, TableContainer, TableHead, TableRow, Tabs, TextField, ToggleButton, ToggleButtonGroup, Tooltip, Typography,
} from '@mui/material';
import AddRounded from '@mui/icons-material/AddRounded';
import BlockRounded from '@mui/icons-material/BlockRounded';
import CheckRounded from '@mui/icons-material/CheckRounded';
import CloseRounded from '@mui/icons-material/CloseRounded';
import ChatOutlined from '@mui/icons-material/ChatOutlined';
import EditNoteRounded from '@mui/icons-material/EditNoteRounded';
import ExpandMoreRounded from '@mui/icons-material/ExpandMoreRounded';
import RequestQuoteRounded from '@mui/icons-material/RequestQuoteRounded';
import ScheduleRounded from '@mui/icons-material/ScheduleRounded';
import SearchRounded from '@mui/icons-material/SearchRounded';
import LoadingFallback from '../../../components/LoadingFallback';
import { useAuth } from '../../../contexts/AuthContext';
import { editaArea, veArea } from '../../../services/credenciais';
import { COTACOES, SITUACOES as SITUACOES_COTACAO } from '../cotacoes/dadosCotacoes';
import {
  FLUXO, LIMITE_EM_ANDAMENTO, LISTA_PRIORIDADES, ORDEM_GRUPOS, PRIORIDADES, STATUS, UNIDADES, agoraBrasilia, agruparPorStatus, aplicarMudanca,
  codigo, dataBr, dataHoraBr, diasEntre, emAndamento, emAndamentoDe, filtrarPedidos, hojeBrasilia, linkCotacao, mostraCotacao, novoPedido,
  pendencias, alterarMeuPedido, formDoPedido, podeAlterar, podeCancelar, situacaoPrazo, sugestoesDestino, type Dados, type Mudanca, type NovoPedido, type Pedido, type Prioridade,
  type SituacaoPrazo, type Status,
} from './pedidosCompra';
import { cancelarPedido, criarPedido, ouvirMeusPedidos, ouvirTodosPedidos, salvarPedido } from './pedidosDados';
import FotosDaAvaria from './FotosDaAvaria';

/**
 * Compras › Pedidos de compra (/compras/pedidos; The Manuscript, 21_COMPRAS.md e compras-pedidos.md): a evolução do quadro de
 * Compras do Friday, cujos itens foram importados em 2026-12-16 (os campos que o quadro não tinha ficam "a completar").
 * "Meus pedidos" é de quem vê a área Compras (pede o item, sugere a prioridade e diz até quando precisa; no máximo 3 em
 * andamento); "Compras", de quem edita a área (vê todos, completa, define prioridade e prazo, aprova, nega e muda o status).
 */
const QUADRO_COMPRAS_FRIDAY = '/friday/quadros/1793804120703975';

type Aba = 'meus' | 'compras';
type CorChip = 'default' | 'secondary' | 'warning' | 'success' | 'error' | 'info';
const corFundo = (cor: CorChip) => (cor === 'default' ? 'grey.500' : `${cor}.main`);
const corTexto = (cor: CorChip) => (cor === 'default' ? 'common.white' : `${cor}.contrastText`);
/** A cotação do pedido em Cotações (abre em outra aba). */
const cotacaoDe = (p: Pedido) => (p.cotacao && mostraCotacao(p) ? COTACOES.find((c) => c.id === p.cotacao) ?? null : null);
/** "10 un · " antes do item; nada quando a quantidade não foi informada. */
const qtd = (p: Pedido) => (p.quantidade === null ? '' : `${p.quantidade.toLocaleString('pt-BR')} ${p.unidade} · `.replace('  ', ' '));

export default function PedidosCompraPage() {
  const { authorizationProfile } = useAuth();
  // 'editar' na área Compras vê a parte do Compras; 'ver' só Meus pedidos (2026-12-16).
  const veCompras = editaArea(authorizationProfile, 'compras');
  const veFriday = veArea(authorizationProfile, 'friday');
  const uid = authorizationProfile?.id ?? '';
  const nome = authorizationProfile?.nome?.trim() || 'Sem nome';
  const hoje = hojeBrasilia();
  const [pedidos, setPedidos] = useState<Pedido[] | null>(null);
  const [erro, setErro] = useState('');
  // Quem edita (e o adm2) abre direto em todos os pedidos; quem só vê fica em Meus pedidos (2026-12-16).
  const [aba, setAba] = useState<Aba>(() => (veCompras ? 'compras' : 'meus'));
  const [aviso, setAviso] = useState('');

  useEffect(() => {
    if (!uid) return undefined;
    const falhou = (e: unknown) => { console.error('Erro ao carregar os pedidos de compra', e); setErro('Não foi possível carregar os pedidos.'); };
    return veCompras ? ouvirTodosPedidos(setPedidos, falhou) : ouvirMeusPedidos(uid, setPedidos, falhou);
  }, [uid, veCompras]);

  if (erro) return <Container maxWidth="xl" sx={{ py: 4 }}><Alert severity="error">{erro}</Alert></Container>;
  if (!pedidos) return <LoadingFallback />;

  const meus = pedidos.filter((p) => p.solicitante?.id === uid);

  const criar = async (n: NovoPedido): Promise<string | null> => {
    const r = novoPedido(meus, n, { id: uid, nome }, agoraBrasilia(), null, veCompras);
    if ('erro' in r) return r.erro;
    try {
      const numero = await criarPedido(r);
      setAviso(`${codigo({ numero })} enviado ao Compras.`);
      return null;
    } catch (e) {
      console.error('Erro ao criar o pedido de compra', e);
      return 'Não foi possível enviar o pedido. Tente de novo.';
    }
  };
  const alterar = async (p: Pedido, n: NovoPedido): Promise<string | null> => {
    const r = alterarMeuPedido(p, n, nome, agoraBrasilia());
    if ('erro' in r) return r.erro;
    if (r === p) return null;
    try {
      await salvarPedido(r);
      setAviso(`${codigo(p)} alterado.`);
      return null;
    } catch (e) {
      console.error('Erro ao alterar o pedido de compra', e);
      return 'Não foi possível salvar. Se o Compras já aprovou o pedido, ele não pode mais ser alterado.';
    }
  };
  const cancelar = async (p: Pedido) => {
    try {
      await cancelarPedido(p.id);
      setAviso(`${codigo(p)} cancelado${veCompras ? '' : '; a vaga voltou'}.`);
    } catch (e) {
      console.error('Erro ao cancelar o pedido de compra', e);
      setAviso('Não foi possível cancelar. Se o Compras já começou a análise, o pedido não pode mais ser cancelado.');
    }
  };
  const mudar = async (id: string, m: Mudanca): Promise<boolean> => {
    const atual = pedidos.find((p) => p.id === id);
    if (!atual) return false;
    const r = aplicarMudanca(atual, m, nome, agoraBrasilia());
    if ('erro' in r) { setAviso(r.erro); return false; }
    if (r === atual) return true;
    try {
      await salvarPedido(r);
      if (r.status !== atual.status) setAviso(`${codigo(r)}: ${STATUS[r.status].rotulo}.`);
      return true;
    } catch (e) {
      console.error('Erro ao salvar o pedido de compra', e);
      setAviso('Não foi possível salvar. Tente de novo.');
      return false;
    }
  };

  return (
    <>
      <Container maxWidth="xl" sx={{ py: 4 }}>
        <Stack spacing={0.5} sx={{ mb: 2 }}>
          <Typography variant="h5">Pedidos de compra</Typography>
          <Typography color="text.secondary">
            Quem precisa de um material ou item de trabalho pede aqui; o Compras revisa a prioridade e o prazo, aprova ou nega e acompanha até a entrega.
            {veFriday && veCompras && <> Os pedidos até 16/12/2026 vieram do <Link component={RouterLink} to={QUADRO_COMPRAS_FRIDAY}>quadro de Compras do Friday</Link>.</>}
          </Typography>
        </Stack>

        {veCompras ? (
          <Tabs value={aba} onChange={(_, v: Aba) => setAba(v)} variant="scrollable" sx={{ mb: 2, borderBottom: 1, borderColor: 'divider' }}>
            <Tab value="meus" label="Meus pedidos" />
            <Tab value="compras" label={`Compras · todos os pedidos (${pedidos.filter(emAndamento).length})`} />
          </Tabs>
        ) : null}

        {(aba === 'meus' || !veCompras) && <MeusPedidos meus={meus} semLimite={veCompras} uid={uid} hoje={hoje} destinos={sugestoesDestino(pedidos)} criar={criar} alterar={alterar} cancelar={cancelar} />}
        {aba === 'compras' && veCompras && <ParteCompras pedidos={pedidos} hoje={hoje} mudar={mudar} />}
      </Container>

      <Snackbar open={Boolean(aviso)} autoHideDuration={6000} onClose={() => setAviso('')} message={aviso} />
    </>
  );
}

// ---------------------------------------------------------------- peças comuns

function ChipStatus({ status, size = 'small' }: { status: Status; size?: 'small' | 'medium' }) {
  const s = STATUS[status];
  return <Chip size={size} label={s.rotulo} color={s.cor} variant={status === 'aberto' ? 'outlined' : 'filled'} />;
}

function ChipPrioridade({ prioridade, variant = 'filled', onClick }: { prioridade: Prioridade; variant?: 'filled' | 'outlined'; onClick?: (e: MouseEvent<HTMLElement>) => void }) {
  const p = PRIORIDADES[prioridade];
  return <Chip size="small" label={p.rotulo} color={p.cor} variant={variant} onClick={onClick} />;
}

/** "A completar": o que o pedido não tem (os vindos do Friday); a lista vai na dica. */
function ChipPendencias({ pedido }: { pedido: Pedido }) {
  const faltam = pendencias(pedido);
  if (!faltam.length) return null;
  return (
    <Tooltip title={`Falta: ${faltam.join(', ')}`}>
      <Chip size="small" icon={<EditNoteRounded />} label="A completar" color="warning" variant="outlined" sx={{ height: 20, '& .MuiChip-label': { px: 0.75, fontSize: 11 } }} />
    </Tooltip>
  );
}

const TEXTO_PRAZO: Record<Exclude<SituacaoPrazo, null>, { texto: string; cor: string }> = {
  atrasado: { texto: 'Atrasado', cor: 'error.main' },
  depois: { texto: 'Previsto depois do que precisa', cor: 'warning.dark' },
  apertado: { texto: 'Prazo apertado', cor: 'warning.dark' },
};

function AlertaPrazo({ situacao }: { situacao: SituacaoPrazo }) {
  if (!situacao) return null;
  const t = TEXTO_PRAZO[situacao];
  return (
    <Stack direction="row" spacing={0.5} alignItems="center" sx={{ color: t.cor }}>
      <ScheduleRounded sx={{ fontSize: 15 }} />
      <Typography variant="caption" fontWeight={700}>{t.texto}</Typography>
    </Stack>
  );
}

function Historico({ pedido }: { pedido: Pedido }) {
  return (
    <Stack spacing={0.75}>
      {[...pedido.historico].reverse().map((e, i) => (
        <Box key={i} sx={{ borderLeft: 2, borderColor: i === 0 ? 'secondary.main' : 'divider', pl: 1.25 }}>
          <Typography variant="body2" sx={{ whiteSpace: 'pre-wrap' }}>{e.texto}</Typography>
          <Typography variant="caption" color="text.secondary">{e.quem} · {dataHoraBr(e.em)}</Typography>
        </Box>
      ))}
    </Stack>
  );
}

// ---------------------------------------------------------------- Meus pedidos

function MeusPedidos({ meus, semLimite, uid, hoje, destinos, criar, alterar, cancelar }: {
  meus: Pedido[]; semLimite: boolean; uid: string; hoje: string; destinos: string[]; criar: (n: NovoPedido) => Promise<string | null>;
  alterar: (p: Pedido, n: NovoPedido) => Promise<string | null>; cancelar: (p: Pedido) => void;
}) {
  const [novo, setNovo] = useState(false);
  const [alterando, setAlterando] = useState<Pedido | null>(null);
  const ordenados = [...meus].sort((a, b) => b.criadoEm.localeCompare(a.criadoEm));
  const andamento = ordenados.filter(emAndamento);
  const concluidos = ordenados.filter((p) => !emAndamento(p));
  const usados = emAndamentoDe(meus, uid);
  // Quem edita a área Compras não tem limite (pedido do responsável, 2026-12-18).
  const cheio = !semLimite && usados >= LIMITE_EM_ANDAMENTO;

  return (
    <Stack spacing={2}>
      <Paper variant="outlined" sx={{ p: 2 }}>
        <Stack direction={{ xs: 'column', sm: 'row' }} spacing={2} alignItems={{ sm: 'center' }} justifyContent="space-between">
          <Box>
            <Stack direction="row" spacing={1} alignItems="center">
              <Typography fontWeight={800} sx={{ fontSize: 22 }}>{semLimite ? andamento.length : `${usados} de ${LIMITE_EM_ANDAMENTO}`}</Typography>
              {!semLimite && <Stack direction="row" spacing={0.5} aria-hidden>
                {Array.from({ length: LIMITE_EM_ANDAMENTO }, (_, i) => (
                  <Box key={i} sx={{ width: 14, height: 14, borderRadius: '50%', bgcolor: i < usados ? 'secondary.main' : 'transparent', border: 2, borderColor: 'secondary.main' }} />
                ))}
              </Stack>}
            </Stack>
            <Typography variant="body2" color="text.secondary">
              {semLimite
                ? `${andamento.length === 1 ? 'pedido' : 'pedidos'} em andamento. Quem edita a área Compras não tem limite.`
                : `pedidos em andamento. Cada pessoa pode ter até ${LIMITE_EM_ANDAMENTO} ao mesmo tempo; entregue ou negado libera a vaga.`}
            </Typography>
          </Box>
          <Tooltip title={cheio ? 'Você já tem 3 pedidos em andamento. Espere um terminar ou cancele um que ainda está Aberto.' : ''}>
            <span>
              <Button variant="contained" startIcon={<AddRounded />} disabled={cheio} onClick={() => setNovo(true)}>Novo pedido</Button>
            </span>
          </Tooltip>
        </Stack>
      </Paper>

      {andamento.length === 0 && (
        <Paper variant="outlined" sx={{ p: 4, textAlign: 'center' }}>
          <Typography color="text.secondary">Nenhum pedido em andamento.</Typography>
        </Paper>
      )}
      {andamento.map((p) => <CartaoPedido key={p.id} pedido={p} hoje={hoje} podeCancelar={podeCancelar(p, uid)} cancelar={() => cancelar(p)}
        alterar={podeAlterar(p, uid) ? () => setAlterando(p) : undefined} />)}

      {concluidos.length > 0 && (
        <Box>
          <Typography variant="overline" color="text.secondary">Concluídos</Typography>
          <Paper variant="outlined">
            {concluidos.map((p, i) => <LinhaConcluido key={p.id} pedido={p} ultimo={i === concluidos.length - 1} />)}
          </Paper>
        </Box>
      )}

      {novo && <NovoPedidoDialog hoje={hoje} destinos={destinos} fechar={() => setNovo(false)} criar={criar} />}
      {alterando && (
        <NovoPedidoDialog hoje={hoje} destinos={destinos} fechar={() => setAlterando(null)} criar={(n) => alterar(alterando, n)}
          inicial={formDoPedido(alterando)} titulo={`Alterar ${codigo(alterando)}`} botao="Salvar alterações" />
      )}
    </Stack>
  );
}

function CartaoPedido({ pedido: p, hoje, podeCancelar, cancelar, alterar }: { pedido: Pedido; hoje: string; podeCancelar: boolean; cancelar: () => void; alterar?: () => void }) {
  const [historico, setHistorico] = useState(false);
  const ultimo = p.historico[p.historico.length - 1];
  const situacao = situacaoPrazo(p, hoje);
  return (
    <Paper variant="outlined" sx={{ p: 2 }}>
      <Stack direction="row" justifyContent="space-between" alignItems="flex-start" spacing={1}>
        <Box sx={{ minWidth: 0 }}>
          <Typography variant="caption" color="text.secondary" fontWeight={700}>{codigo(p)} · aberto em {dataBr(p.criadoEm)}</Typography>
          <Typography fontWeight={700} sx={{ fontSize: 17 }}>{qtd(p)}{p.item}</Typography>
          <Typography variant="body2" color="text.secondary">{[p.destino, p.detalhes].filter(Boolean).join(' · ')}</Typography>
        </Box>
        <ChipStatus status={p.status} size="medium" />
      </Stack>

      <Stepper activeStep={FLUXO.indexOf(p.status)} alternativeLabel sx={{ my: 2, '& .MuiStepLabel-label': { fontSize: 12, mt: '4px !important' } }}>
        {FLUXO.map((s) => <Step key={s} completed={FLUXO.indexOf(s) < FLUXO.indexOf(p.status) || p.status === 'entregue'}><StepLabel>{STATUS[s].rotulo}</StepLabel></Step>)}
      </Stepper>
      <Typography variant="body2" color="text.secondary" sx={{ mb: 1.5, textAlign: 'center' }}>{STATUS[p.status].descricao}</Typography>

      <Stack direction={{ xs: 'column', sm: 'row' }} spacing={1.5}>
        <Paper variant="outlined" sx={{ p: 1.5, flex: 1 }}>
          <Typography variant="caption" color="text.secondary" fontWeight={700}>PRIORIDADE</Typography>
          <Stack direction="row" spacing={1} alignItems="center" sx={{ mt: 0.5 }} flexWrap="wrap" useFlexGap>
            <Typography variant="body2">Sua sugestão</Typography>
            <ChipPrioridade prioridade={p.prioridadeSugerida} variant="outlined" />
          </Stack>
          <Stack direction="row" spacing={1} alignItems="center" sx={{ mt: 0.75 }} flexWrap="wrap" useFlexGap>
            <Typography variant="body2">Definida pelo Compras</Typography>
            {p.prioridade ? <ChipPrioridade prioridade={p.prioridade} /> : <Typography variant="body2" color="text.secondary">ainda não revisada</Typography>}
          </Stack>
        </Paper>
        <Paper variant="outlined" sx={{ p: 1.5, flex: 1 }}>
          <Typography variant="caption" color="text.secondary" fontWeight={700}>PRAZO</Typography>
          <Typography variant="body2" sx={{ mt: 0.5 }}>
            Você precisa até {p.precisaAte ? <strong>{dataBr(p.precisaAte)}</strong> : <Box component="span" color="text.secondary">não informado</Box>}
          </Typography>
          <Typography variant="body2" sx={{ mt: 0.75 }}>
            Previsão do Compras: {p.prazoPrevisto ? <strong>{dataBr(p.prazoPrevisto)}</strong> : <Box component="span" color="text.secondary">ainda sem previsão</Box>}
          </Typography>
          <AlertaPrazo situacao={situacao} />
        </Paper>
      </Stack>

      <Stack direction="row" justifyContent="space-between" alignItems="center" spacing={1} sx={{ mt: 1.5 }} flexWrap="wrap" useFlexGap>
        {ultimo && <Typography variant="body2" color="text.secondary">Último movimento: {ultimo.texto} · {ultimo.quem}, {dataHoraBr(ultimo.em)}</Typography>}
        <Stack direction="row" spacing={1}>
          <Button size="small" onClick={() => setHistorico((h) => !h)} endIcon={<ExpandMoreRounded sx={{ transform: historico ? 'rotate(180deg)' : 'none' }} />}>Histórico</Button>
          {alterar && <Button size="small" onClick={alterar}>Alterar</Button>}
          {podeCancelar && <Button size="small" color="error" onClick={cancelar}>Cancelar pedido</Button>}
        </Stack>
      </Stack>
      <Collapse in={historico}><Box sx={{ pt: 1.5 }}><Historico pedido={p} /></Box></Collapse>
    </Paper>
  );
}

function LinhaConcluido({ pedido: p, ultimo }: { pedido: Pedido; ultimo: boolean }) {
  const fim = p.historico[p.historico.length - 1];
  return (
    <Box sx={{ px: 2, py: 1.25, borderBottom: ultimo ? 0 : 1, borderColor: 'divider' }}>
      <Stack direction="row" justifyContent="space-between" alignItems="center" spacing={1}>
        <Box sx={{ minWidth: 0 }}>
          <Typography fontWeight={600}>{qtd(p)}{p.item}</Typography>
          <Typography variant="caption" color="text.secondary">
            {[codigo(p), p.destino, fim && `${STATUS[p.status].rotulo.toLowerCase()} em ${dataBr(fim.em)}`].filter(Boolean).join(' · ')}
          </Typography>
        </Box>
        <ChipStatus status={p.status} />
      </Stack>
      {p.status === 'negado' && p.motivo && <Alert severity="error" variant="outlined" sx={{ mt: 1, py: 0 }}>Motivo: {p.motivo}</Alert>}
    </Box>
  );
}

/** O pedido novo e, com `inicial`, a alteração de quem pediu (até o Compras aprovar). */
function NovoPedidoDialog({ hoje, destinos, fechar, criar, inicial, titulo = 'Novo pedido de compra', botao = 'Enviar ao Compras' }: {
  hoje: string; destinos: string[]; fechar: () => void; criar: (n: NovoPedido) => Promise<string | null>; inicial?: NovoPedido; titulo?: string; botao?: string;
}) {
  const [f, setF] = useState<NovoPedido>(inicial ?? { item: '', quantidade: 1, unidade: 'un', detalhes: '', destino: '', prioridadeSugerida: 'normal', precisaAte: '' });
  const [erro, setErro] = useState('');
  const [enviando, setEnviando] = useState(false);
  const set = <K extends keyof NovoPedido>(k: K, v: NovoPedido[K]) => setF((x) => ({ ...x, [k]: v }));
  const enviar = async () => {
    setEnviando(true);
    const e = await criar(f);
    setEnviando(false);
    if (e) setErro(e); else fechar();
  };
  const dias = /^\d{4}-\d{2}-\d{2}$/.test(f.precisaAte) ? diasEntre(hoje, f.precisaAte) : null;
  return (
    <Dialog open onClose={fechar} fullWidth maxWidth="sm">
      <DialogTitle>{titulo}</DialogTitle>
      <DialogContent>
        <Stack spacing={2} sx={{ pt: 1 }}>
          <TextField label="O que você precisa?" value={f.item} onChange={(e) => set('item', e.target.value)} autoFocus required placeholder="Ex.: Luva de raspa, disco de corte 7&quot;, filtro de óleo" />
          <Stack direction="row" spacing={1.5}>
            <TextField label="Quantidade" type="number" value={f.quantidade} onChange={(e) => set('quantidade', Number(e.target.value))} sx={{ flex: 1 }} slotProps={{ htmlInput: { min: 1 } }} />
            <TextField select label="Unidade" value={f.unidade} onChange={(e) => set('unidade', e.target.value)} sx={{ width: 130 }}>
              {UNIDADES.map((u) => <MenuItem key={u} value={u}>{u}</MenuItem>)}
            </TextField>
          </Stack>
          <Autocomplete freeSolo options={destinos} inputValue={f.destino} onInputChange={(_, v) => set('destino', v)}
            renderInput={(params) => <TextField {...params} label="Onde vai ser usado?" required helperText="Obra, setor ou veículo" />} />
          <TextField label="Detalhes (opcional)" value={f.detalhes} onChange={(e) => set('detalhes', e.target.value)} multiline minRows={2}
            helperText="Marca, medida, modelo, link de referência: o que ajuda o Compras a achar o item certo" />

          <Box>
            <Typography variant="body2" fontWeight={700}>Prioridade que você sugere</Typography>
            <Typography variant="caption" color="text.secondary">É uma sugestão: o Compras revisa e define a prioridade final.</Typography>
            <ToggleButtonGroup exclusive fullWidth size="small" value={f.prioridadeSugerida} onChange={(_, v: Prioridade | null) => v && set('prioridadeSugerida', v)} sx={{ mt: 0.75 }}>
              {LISTA_PRIORIDADES.map((p) => <ToggleButton key={p} value={p}>{PRIORIDADES[p].rotulo}</ToggleButton>)}
            </ToggleButtonGroup>
            <Typography variant="caption" color="text.secondary">{PRIORIDADES[f.prioridadeSugerida].dica}</Typography>
          </Box>

          <TextField label="Preciso do item até" type="date" value={f.precisaAte} onChange={(e) => set('precisaAte', e.target.value)} required
            slotProps={{ inputLabel: { shrink: true }, htmlInput: { min: hoje } }}
            helperText={dias === null ? 'A data em que o item precisa estar com você' : dias < 0 ? 'Data no passado' : dias === 0 ? 'Hoje' : `Daqui a ${dias} ${dias === 1 ? 'dia' : 'dias'}`} />
          {erro && <Alert severity="warning">{erro}</Alert>}
        </Stack>
      </DialogContent>
      <DialogActions>
        <Button onClick={fechar}>Cancelar</Button>
        <Button variant="contained" onClick={enviar} disabled={enviando}>{botao}</Button>
      </DialogActions>
    </Dialog>
  );
}

// ---------------------------------------------------------------- Compras

type Filtro = 'andamento' | 'todos';
type Mudar = (id: string, m: Mudanca) => Promise<boolean>;

function ParteCompras({ pedidos, hoje, mudar }: { pedidos: Pedido[]; hoje: string; mudar: Mudar }) {
  const [busca, setBusca] = useState('');
  const [filtro, setFiltro] = useState<Filtro>('andamento');
  const [soACompletar, setSoACompletar] = useState(false);
  const [aberto, setAberto] = useState<string | null>(null);
  const [negando, setNegando] = useState<string | null>(null);

  const visiveis = filtrarPedidos(pedidos, busca).filter((p) => !soACompletar || pendencias(p).length > 0);
  const grupos = agruparPorStatus(visiveis).filter((g) => filtro === 'todos' || (g.status !== 'entregue' && g.status !== 'negado'));
  const emRisco = pedidos.filter((p) => { const s = situacaoPrazo(p, hoje); return s === 'atrasado' || s === 'depois'; }).length;
  const conta = (s: Status) => pedidos.filter((p) => p.status === s).length;
  const aCompletar = pedidos.filter((p) => emAndamento(p) && pendencias(p).length > 0).length;
  const pedidoAberto = pedidos.find((p) => p.id === aberto) ?? null;
  const pedidoNegando = pedidos.find((p) => p.id === negando) ?? null;
  const destinos = useMemo(() => sugestoesDestino(pedidos), [pedidos]);

  const acoes = { hoje, mudar, abrir: setAberto, negar: setNegando };

  return (
    <Stack spacing={2}>
      <Stack direction={{ xs: 'column', sm: 'row' }} spacing={1.5}>
        <Indicador valor={conta('aberto')} rotulo="novos, esperando análise" />
        <Indicador valor={conta('em_analise')} rotulo="em análise" />
        <Indicador valor={conta('aprovado')} rotulo="aprovados, a comprar" />
        <Indicador valor={conta('pedido')} rotulo="comprados, a caminho" />
        <Indicador valor={emRisco} rotulo="atrasados ou previstos depois do que precisam" destaque={emRisco > 0} />
        <Indicador valor={aCompletar} rotulo="em andamento com dados a completar" destaque={aCompletar > 0} />
      </Stack>

      <Stack direction={{ xs: 'column', md: 'row' }} spacing={1.5} alignItems={{ md: 'center' }}>
        <TextField size="small" placeholder="Buscar item, pedido, pessoa, fornecedor ou onde vai usar" value={busca} onChange={(e) => setBusca(e.target.value)} sx={{ flex: 1 }}
          slotProps={{ input: { startAdornment: <InputAdornment position="start"><SearchRounded fontSize="small" /></InputAdornment> } }} />
        <ToggleButton size="small" value="completar" selected={soACompletar} onChange={() => setSoACompletar((v) => !v)}>Só a completar</ToggleButton>
        <ToggleButtonGroup exclusive size="small" value={filtro} onChange={(_, v: Filtro | null) => v && setFiltro(v)}>
          <ToggleButton value="andamento">Em andamento</ToggleButton>
          <ToggleButton value="todos">Com os concluídos</ToggleButton>
        </ToggleButtonGroup>
      </Stack>

      {grupos.map((g) => <GrupoStatus key={g.status} status={g.status} pedidos={g.pedidos} {...acoes} />)}

      <Typography variant="caption" color="text.secondary">
        Em cada grupo em andamento, a ordem é a prioridade que vale (a do Compras ou, sem ela, a sugerida), depois a data que vale (a previsão do Compras ou, sem ela, a de que a pessoa precisa). Entregues e negados: os mais recentes primeiro.
      </Typography>

      <Drawer anchor="right" open={Boolean(pedidoAberto)} onClose={() => setAberto(null)} slotProps={{ paper: { sx: { width: { xs: '100%', sm: 480 } } } }}>
        {pedidoAberto && <DetalheCompras key={pedidoAberto.id} pedido={pedidoAberto} destinos={destinos} fechar={() => setAberto(null)} {...acoes} />}
      </Drawer>
      {pedidoNegando && <NegarDialog pedido={pedidoNegando} fechar={() => setNegando(null)} negar={(motivo) => mudar(pedidoNegando.id, { tipo: 'negar', motivo })} />}
    </Stack>
  );
}

function Indicador({ valor, rotulo, destaque }: { valor: number; rotulo: string; destaque?: boolean }) {
  return (
    <Paper variant="outlined" sx={{ p: 2, flex: 1, borderColor: destaque ? 'warning.main' : undefined }}>
      <Typography sx={{ fontSize: 26, fontWeight: 800, lineHeight: 1.1, color: destaque ? 'warning.dark' : undefined }}>{valor}</Typography>
      <Typography variant="body2" color="text.secondary">{rotulo}</Typography>
    </Paper>
  );
}

type Acoes = { hoje: string; mudar: Mudar; abrir: (id: string) => void; negar: (id: string) => void };

function GrupoStatus({ status, pedidos, hoje, mudar, abrir, negar }: { status: Status; pedidos: Pedido[] } & Acoes) {
  const [fechado, setFechado] = useState(status === 'entregue' || status === 'negado');
  const s = STATUS[status];
  return (
    <Paper variant="outlined" sx={{ overflow: 'hidden', borderLeft: 5, borderLeftColor: corFundo(s.cor) }}>
      <ButtonBase onClick={() => setFechado((f) => !f)} sx={{ width: '100%', justifyContent: 'flex-start', px: 1.5, py: 1, gap: 1 }}>
        <ExpandMoreRounded sx={{ transform: fechado ? 'rotate(-90deg)' : 'none', transition: 'transform .15s', color: corFundo(s.cor) }} />
        <Typography fontWeight={800} sx={{ color: corFundo(s.cor) }}>{s.rotulo}</Typography>
        <Typography variant="body2" color="text.secondary">{pedidos.length} {pedidos.length === 1 ? 'pedido' : 'pedidos'} · {s.descricao}</Typography>
      </ButtonBase>
      <Collapse in={!fechado} unmountOnExit>
        {pedidos.length === 0 ? (
          <Typography variant="body2" color="text.secondary" sx={{ px: 2, pb: 1.5 }}>Nada aqui.</Typography>
        ) : (
          <TableContainer>
            <Table size="small" sx={{ minWidth: 1100, tableLayout: 'fixed', '& td, & th': { borderColor: 'divider' } }}>
              <TableHead>
                <TableRow>
                  <TableCell>Pedido</TableCell>
                  <TableCell sx={{ width: 160 }}>Solicitante</TableCell>
                  <TableCell sx={{ width: 180 }}>Onde</TableCell>
                  <TableCell sx={{ width: 140 }}>Prioridade</TableCell>
                  <TableCell sx={{ width: 110, whiteSpace: 'nowrap' }}>Precisa até</TableCell>
                  <TableCell sx={{ width: 170 }}>Prazo previsto</TableCell>
                  <TableCell sx={{ width: 130 }}>Status</TableCell>
                  <TableCell sx={{ width: 84 }} />
                </TableRow>
              </TableHead>
              <TableBody>
                {pedidos.map((p) => <LinhaCompras key={p.id} pedido={p} hoje={hoje} mudar={mudar} abrir={abrir} negar={negar} />)}
              </TableBody>
            </Table>
          </TableContainer>
        )}
      </Collapse>
    </Paper>
  );
}

const SemInfo = ({ texto = 'não informado' }: { texto?: string }) => <Typography variant="body2" color="text.disabled">{texto}</Typography>;

function LinhaCompras({ pedido: p, hoje, mudar, abrir, negar }: { pedido: Pedido } & Acoes) {
  const situacao = situacaoPrazo(p, hoje);
  const decide = p.status === 'aberto' || p.status === 'em_analise';
  const cotacao = cotacaoDe(p);
  const movimentos = p.historico.length - 1;
  return (
    <TableRow hover>
      <TableCell>
        <Link component="button" underline="hover" color="inherit" onClick={() => abrir(p.id)} sx={{ textAlign: 'left', fontWeight: 700 }}>
          {qtd(p)}{p.item}
        </Link>
        <Typography variant="caption" color="text.secondary" display="block">
          {[codigo(p), `aberto em ${dataHoraBr(p.criadoEm)}`, p.fornecedor, movimentos > 0 && `${movimentos} ${movimentos === 1 ? 'movimento' : 'movimentos'}`].filter(Boolean).join(' · ')}
        </Typography>
        <ChipPendencias pedido={p} />
      </TableCell>
      <TableCell>{p.solicitante ? <Typography variant="body2">{p.solicitante.nome}</Typography> : <SemInfo />}</TableCell>
      <TableCell>{p.destino ? <Typography variant="body2">{p.destino}</Typography> : <SemInfo />}</TableCell>
      <TableCell><CampoPrioridade pedido={p} mudar={mudar} /></TableCell>
      <TableCell>
        {p.precisaAte ? (
          <>
            <Typography variant="body2">{dataBr(p.precisaAte)}</Typography>
            {emAndamento(p) && <Typography variant="caption" color="text.secondary">{falta(hoje, p.precisaAte)}</Typography>}
          </>
        ) : <SemInfo />}
      </TableCell>
      <TableCell>
        <CampoPrazo pedido={p} mudar={mudar} />
        <AlertaPrazo situacao={situacao} />
      </TableCell>
      <TableCell sx={{ p: 0.5 }}><CampoStatus pedido={p} mudar={mudar} negar={negar} /></TableCell>
      <TableCell align="right" sx={{ whiteSpace: 'nowrap' }}>
        {cotacao && (
          <Tooltip title={`Cotação ${cotacao.id}: ${SITUACOES_COTACAO[cotacao.situacao].rotulo}`}>
            <IconButton size="small" color="secondary" component="a" href={linkCotacao(cotacao.id)} target="_blank" rel="noopener" aria-label={`Abrir a cotação ${cotacao.id}`}>
              <RequestQuoteRounded fontSize="small" />
            </IconButton>
          </Tooltip>
        )}
        {decide && (
          <>
            <Tooltip title="Aprovar"><IconButton size="small" color="success" onClick={() => mudar(p.id, { tipo: 'aprovar' })}><CheckRounded fontSize="small" /></IconButton></Tooltip>
            <Tooltip title="Negar"><IconButton size="small" color="error" onClick={() => negar(p.id)}><BlockRounded fontSize="small" /></IconButton></Tooltip>
          </>
        )}
      </TableCell>
    </TableRow>
  );
}

function falta(hoje: string, data: string) {
  const d = diasEntre(hoje, data);
  if (d === 0) return 'hoje';
  if (d === 1) return 'amanhã';
  if (d > 0) return `em ${d} dias`;
  return d === -1 ? 'ontem' : `há ${-d} dias`;
}

/** Prioridade: a sugerida (contorno) e a definida (cheia); clicar abre a lista para definir. */
function CampoPrioridade({ pedido: p, mudar }: { pedido: Pedido; mudar: Mudar }) {
  const [ancora, setAncora] = useState<HTMLElement | null>(null);
  return (
    <>
      <Stack spacing={0.5} alignItems="flex-start">
        {p.prioridade
          ? <ChipPrioridade prioridade={p.prioridade} onClick={(e) => setAncora(e.currentTarget)} />
          : <Chip size="small" label="Definir" variant="outlined" onClick={(e) => setAncora(e.currentTarget)} sx={{ borderStyle: 'dashed' }} />}
        <Typography variant="caption" color="text.secondary">
          sugerida: <Box component="span" fontWeight={700}>{PRIORIDADES[p.prioridadeSugerida].rotulo.toLowerCase()}</Box>
        </Typography>
      </Stack>
      <Menu anchorEl={ancora} open={Boolean(ancora)} onClose={() => setAncora(null)}>
        {LISTA_PRIORIDADES.map((x) => (
          <MenuItem key={x} selected={x === p.prioridade} onClick={() => { void mudar(p.id, { tipo: 'prioridade', prioridade: x }); setAncora(null); }}>
            <ListItemText primary={<>{PRIORIDADES[x].rotulo}{x === p.prioridadeSugerida && ' · sugerida'}</>} secondary={PRIORIDADES[x].dica} />
          </MenuItem>
        ))}
      </Menu>
    </>
  );
}

function CampoPrazo({ pedido: p, mudar }: { pedido: Pedido; mudar: Mudar }) {
  return (
    <TextField type="date" size="small" variant="standard" value={p.prazoPrevisto ?? ''} onChange={(e) => void mudar(p.id, { tipo: 'prazo', prazo: e.target.value || null })}
      sx={{ width: 140 }} slotProps={{ htmlInput: { 'aria-label': `Prazo previsto de ${codigo(p)}` } }} />
  );
}

/** Status como célula colorida do Friday: clicar abre a lista; Negado pede o motivo. */
function CampoStatus({ pedido: p, mudar, negar }: { pedido: Pedido; mudar: Mudar; negar: (id: string) => void }) {
  const [ancora, setAncora] = useState<HTMLElement | null>(null);
  const s = STATUS[p.status];
  const escolher = (status: Status) => {
    setAncora(null);
    if (status === 'negado') negar(p.id);
    else if (status === 'aprovado') void mudar(p.id, { tipo: 'aprovar' });
    else void mudar(p.id, { tipo: 'status', status });
  };
  return (
    <>
      <ButtonBase onClick={(e) => setAncora(e.currentTarget)} aria-label={`Status de ${codigo(p)}: ${s.rotulo}`}
        sx={{ width: '100%', minHeight: 36, borderRadius: 1, bgcolor: corFundo(s.cor), color: corTexto(s.cor), fontWeight: 700, fontSize: 13 }}>
        {s.rotulo}
      </ButtonBase>
      <Menu anchorEl={ancora} open={Boolean(ancora)} onClose={() => setAncora(null)}>
        {ORDEM_GRUPOS.map((x) => (
          <MenuItem key={x} selected={x === p.status} onClick={() => escolher(x)}>
            <Box sx={{ width: 12, height: 12, borderRadius: '3px', bgcolor: corFundo(STATUS[x].cor), mr: 1.25 }} />
            {STATUS[x].rotulo}
          </MenuItem>
        ))}
      </Menu>
    </>
  );
}

function DetalheCompras({ pedido: p, destinos, fechar, hoje, mudar, negar }: { pedido: Pedido; destinos: string[]; fechar: () => void } & Acoes) {
  const decide = p.status === 'aberto' || p.status === 'em_analise';
  const faltam = pendencias(p);
  return (
    <Stack sx={{ height: '100%' }}>
      <Stack direction="row" alignItems="center" spacing={1} sx={{ px: 2, py: 1.5 }}>
        <Typography variant="caption" color="text.secondary" fontWeight={700} sx={{ flex: 1 }}>{codigo(p)}</Typography>
        <IconButton onClick={fechar} aria-label="Fechar"><CloseRounded /></IconButton>
      </Stack>
      <Divider />
      <Stack spacing={2} sx={{ p: 2, overflowY: 'auto' }}>
        <Box>
          <Typography variant="h6" lineHeight={1.25}>{qtd(p)}{p.item}</Typography>
          {p.detalhes && <Typography color="text.secondary" sx={{ mt: 0.5 }}>{p.detalhes}</Typography>}
        </Box>
        {faltam.length > 0 && <Alert severity="warning" variant="outlined">A completar: {faltam.join(', ')}. Preencha em Dados do pedido, abaixo.</Alert>}
        <Campo rotulo="Solicitante">{p.solicitante?.nome ?? 'não informado'}</Campo>
        <Campo rotulo="Onde vai ser usado">{p.destino || 'não informado'}</Campo>
        {p.fornecedor && <Campo rotulo="Fornecedor">{p.fornecedor}</Campo>}
        <Campo rotulo="Aberto em">{dataHoraBr(p.criadoEm)}</Campo>
        {p.checklist && (
          <Box>
            <Campo rotulo="Avaria do checklist">{p.checklist.item}</Campo>
            <FotosDaAvaria fotos={p.checklist.fotos} titulo={p.checklist.item} />
          </Box>
        )}
        {p.origem && (
          <Campo rotulo="Veio do Friday">
            Quadro de Compras, grupo {p.origem.fridayGrupo}{p.origem.fridayStatus && `, status ${p.origem.fridayStatus}`}{p.origem.arquivado && ' (arquivado)'}
          </Campo>
        )}

        <Divider />
        <Stack direction="row" spacing={2}>
          <Box sx={{ flex: 1 }}>
            <Typography variant="caption" color="text.secondary" fontWeight={700}>PRIORIDADE</Typography>
            <Box sx={{ mt: 0.5 }}><CampoPrioridade pedido={p} mudar={mudar} /></Box>
          </Box>
          <Box sx={{ flex: 1 }}>
            <Typography variant="caption" color="text.secondary" fontWeight={700}>PRAZO</Typography>
            <Typography variant="body2" sx={{ mt: 0.5 }}>
              Precisa até {p.precisaAte ? <><strong>{dataBr(p.precisaAte)}</strong> ({falta(hoje, p.precisaAte)})</> : 'não informado'}
            </Typography>
            <Stack direction="row" alignItems="center" spacing={1}><Typography variant="body2">Previsto</Typography><CampoPrazo pedido={p} mudar={mudar} /></Stack>
            <AlertaPrazo situacao={situacaoPrazo(p, hoje)} />
          </Box>
        </Stack>
        <Box>
          <Typography variant="caption" color="text.secondary" fontWeight={700}>STATUS</Typography>
          <Box sx={{ mt: 0.5, maxWidth: 200 }}><CampoStatus pedido={p} mudar={mudar} negar={negar} /></Box>
          {p.status === 'negado' && p.motivo && <Alert severity="error" variant="outlined" sx={{ mt: 1 }}>Motivo: {p.motivo}</Alert>}
        </Box>
        {decide && (
          <Stack direction="row" spacing={1}>
            <Button variant="contained" color="success" startIcon={<CheckRounded />} onClick={() => mudar(p.id, { tipo: 'aprovar' })}>Aprovar</Button>
            <Button variant="outlined" color="error" startIcon={<BlockRounded />} onClick={() => negar(p.id)}>Negar</Button>
          </Stack>
        )}
        {decide && !(p.prioridade && p.prazoPrevisto) && (
          <Typography variant="caption" color="text.secondary">Aprovar sem prioridade ou prazo definidos assume a sugestão do solicitante.</Typography>
        )}
        {mostraCotacao(p) && <SecaoCotacao pedido={p} />}

        <Divider />
        <DadosDoPedido pedido={p} destinos={destinos} salvar={(dados) => mudar(p.id, { tipo: 'dados', dados })} />

        <Divider />
        <Typography variant="caption" color="text.secondary" fontWeight={700}>HISTÓRICO</Typography>
        <Historico pedido={p} />
      </Stack>
    </Stack>
  );
}

/** Completar ou corrigir o pedido (os do Friday chegaram sem quantidade, sem onde vai usar e sem data). */
function DadosDoPedido({ pedido: p, destinos, salvar }: { pedido: Pedido; destinos: string[]; salvar: (d: Dados) => Promise<boolean> }) {
  const inicial = () => ({
    item: p.item, quantidade: p.quantidade === null ? '' : String(p.quantidade), unidade: p.unidade, destino: p.destino, fornecedor: p.fornecedor,
    detalhes: p.detalhes, precisaAte: p.precisaAte ?? '', solicitanteNome: p.solicitante?.nome ?? '',
  });
  const [f, setF] = useState(inicial);
  const [salvando, setSalvando] = useState(false);
  const set = (k: keyof ReturnType<typeof inicial>, v: string) => setF((x) => ({ ...x, [k]: v }));
  const enviar = async () => {
    setSalvando(true);
    const ok = await salvar({
      item: f.item, quantidade: f.quantidade.trim() === '' ? null : Number(f.quantidade.replace(',', '.')), unidade: f.unidade, destino: f.destino,
      fornecedor: f.fornecedor, detalhes: f.detalhes, precisaAte: f.precisaAte || null, ...(p.solicitante?.id ? {} : { solicitanteNome: f.solicitanteNome }),
    });
    setSalvando(false);
    if (!ok) setF(inicial());
  };
  return (
    <Stack spacing={1.5}>
      <Typography variant="caption" color="text.secondary" fontWeight={700}>DADOS DO PEDIDO</Typography>
      <TextField size="small" label="Item" value={f.item} onChange={(e) => set('item', e.target.value)} />
      <Stack direction="row" spacing={1}>
        <TextField size="small" label="Quantidade" value={f.quantidade} onChange={(e) => set('quantidade', e.target.value)} sx={{ flex: 1 }} slotProps={{ htmlInput: { inputMode: 'decimal' } }} />
        <Autocomplete freeSolo size="small" options={[...UNIDADES]} inputValue={f.unidade} onInputChange={(_, v) => set('unidade', v)} sx={{ width: 120 }}
          renderInput={(params) => <TextField {...params} label="Unidade" />} />
      </Stack>
      <Autocomplete freeSolo size="small" options={destinos} inputValue={f.destino} onInputChange={(_, v) => set('destino', v)}
        renderInput={(params) => <TextField {...params} label="Onde vai ser usado" />} />
      <TextField size="small" label="Precisa até" type="date" value={f.precisaAte} onChange={(e) => set('precisaAte', e.target.value)} slotProps={{ inputLabel: { shrink: true } }} />
      {p.solicitante?.id
        ? null
        : <TextField size="small" label="Quem pediu" value={f.solicitanteNome} onChange={(e) => set('solicitanteNome', e.target.value)} helperText="Só o nome: o pedido não aparece em Meus pedidos da pessoa." />}
      <TextField size="small" label="Fornecedor" value={f.fornecedor} onChange={(e) => set('fornecedor', e.target.value)} />
      <TextField size="small" label="Detalhes" value={f.detalhes} onChange={(e) => set('detalhes', e.target.value)} multiline minRows={2} />
      <Box><Button variant="outlined" onClick={enviar} disabled={salvando}>Salvar dados</Button></Box>
    </Stack>
  );
}

/** No detalhe do pedido aprovado: a cotação do item, se houver, com atalhos para ela e para as conversas com os fornecedores. */
function SecaoCotacao({ pedido }: { pedido: Pedido }) {
  const c = cotacaoDe(pedido);
  return (
    <Box>
      <Typography variant="caption" color="text.secondary" fontWeight={700}>COTAÇÃO</Typography>
      {c ? (
        <Paper variant="outlined" sx={{ p: 1.5, mt: 0.5 }}>
          <Stack direction="row" justifyContent="space-between" alignItems="center" spacing={1}>
            <Typography variant="body2" fontWeight={700}>{c.id}</Typography>
            <Chip size="small" label={SITUACOES_COTACAO[c.situacao].rotulo} color={SITUACOES_COTACAO[c.situacao].cor} variant={c.situacao === 'decidida' ? 'filled' : 'outlined'} />
          </Stack>
          <Typography variant="body2" color="text.secondary">
            {c.ofertas.length} {c.ofertas.length === 1 ? 'proposta' : 'propostas'}{c.vencedora && ` · escolhida: ${c.vencedora}`}
          </Typography>
          <Stack direction="row" spacing={1} sx={{ mt: 1 }} flexWrap="wrap" useFlexGap>
            <Button size="small" variant="outlined" startIcon={<RequestQuoteRounded />} href={linkCotacao(c.id)} target="_blank" rel="noopener">Abrir cotação</Button>
            <Button size="small" startIcon={<ChatOutlined />} href={linkCotacao(c.id, true)} target="_blank" rel="noopener">Conversas</Button>
          </Stack>
        </Paper>
      ) : (
        <Typography variant="body2" color="text.secondary" sx={{ mt: 0.5 }}>Ainda não há cotação deste item.</Typography>
      )}
    </Box>
  );
}

function Campo({ rotulo, children }: { rotulo: string; children: ReactNode }) {
  return (
    <Box>
      <Typography variant="caption" color="text.secondary" fontWeight={700}>{rotulo.toUpperCase()}</Typography>
      <Typography variant="body2">{children}</Typography>
    </Box>
  );
}

function NegarDialog({ pedido, fechar, negar }: { pedido: Pedido; fechar: () => void; negar: (motivo: string) => Promise<boolean> }) {
  const [motivo, setMotivo] = useState('');
  const quem = pedido.solicitante?.nome.split(' ')[0];
  return (
    <Dialog open onClose={fechar} fullWidth maxWidth="xs">
      <DialogTitle>Negar {codigo(pedido)}</DialogTitle>
      <DialogContent>
        <Typography variant="body2" sx={{ mb: 1.5 }}>{qtd(pedido)}{pedido.item}{pedido.solicitante && `, de ${pedido.solicitante.nome}`}.</Typography>
        <TextField label="Motivo" value={motivo} onChange={(e) => setMotivo(e.target.value)} multiline minRows={3} fullWidth autoFocus required
          helperText={quem ? `${quem} vê o motivo em Meus pedidos.` : 'Fica no histórico do pedido.'} />
      </DialogContent>
      <DialogActions>
        <Button onClick={fechar}>Voltar</Button>
        <Button variant="contained" color="error" disabled={!motivo.trim()} onClick={async () => { if (await negar(motivo)) fechar(); }}>Negar</Button>
      </DialogActions>
    </Dialog>
  );
}

