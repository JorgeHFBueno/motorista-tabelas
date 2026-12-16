import { useMemo, useState } from 'react';
import { Box, Button, IconButton, ListItemText, Menu, MenuItem, Paper, Stack, ToggleButton, ToggleButtonGroup, Tooltip, Typography } from '@mui/material';
import AddIcon from '@mui/icons-material/Add';
import CheckCircleIcon from '@mui/icons-material/CheckCircle';
import CheckCircleOutlineIcon from '@mui/icons-material/CheckCircleOutline';
import ChevronLeftIcon from '@mui/icons-material/ChevronLeft';
import ChevronRightIcon from '@mui/icons-material/ChevronRight';
import {
  PAGO_NO, dataBr, diasDoMes, doDiaFiltrado, porDia, reais, rotuloPeriodo, situacao, somarMesesAoMes, tipoInfo, titulo,
  type FiltroPago, type Lancamento, type PagoNo,
} from './controleDominio';

// O calendário do Controle (layout pedido pelo responsável em 2026-12-14): a grade do mês com os lançamentos em pílulas
// pela cor do tipo, no dia do vencimento, e ao lado a lista do dia escolhido, com o botão de pago. Pago fica riscado.
const SEMANA = ['seg', 'ter', 'qua', 'qui', 'sex', 'sáb', 'dom'];
const NA_CELULA = 4;

/** Texto escuro nas cores claras (luz), branco nas outras. */
function corDoTexto(fundo: string): string {
  const n = parseInt(fundo.slice(1), 16);
  const r = (n >> 16) & 255, g = (n >> 8) & 255, b = n & 255;
  return 0.299 * r + 0.587 * g + 0.114 * b > 160 ? '#1A1A1A' : '#FFFFFF';
}

export function Pilula({ l, hoje, onClick, compacta = false }: { l: Lancamento; hoje: string; onClick?: () => void; compacta?: boolean }) {
  const cor = tipoInfo(l.tipo).cor;
  const s = situacao(l, hoje);
  return (
    <Box component={onClick ? 'button' : 'span'} type={onClick ? 'button' : undefined} onClick={onClick} title={titulo(l)}
      sx={{
        display: compacta ? 'block' : 'inline-block', maxWidth: '100%', textAlign: 'left', border: 0, font: 'inherit',
        fontSize: compacta ? 11.5 : 14, fontWeight: 600, lineHeight: 1.35, px: compacta ? 0.6 : 1, py: compacta ? 0.1 : 0.25,
        borderRadius: compacta ? 0.75 : 2, bgcolor: cor, color: corDoTexto(cor), cursor: onClick ? 'pointer' : 'default',
        whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis',
        opacity: s === 'pago' ? 0.45 : 1, textDecoration: s === 'pago' ? 'line-through' : 'none',
        outline: s === 'vencido' ? '2px solid' : 'none', outlineColor: 'error.main', outlineOffset: -2,
      }}>
      {titulo(l)}
    </Box>
  );
}

/** pagoNo '' = volta a "a pagar". */
export type AoPagar = (l: Lancamento, pagoNo: PagoNo | '') => void;

/** O botão de pago: a pagar → pergunta se foi no Caixa ou no Banco (pago hoje); pago → volta a "a pagar". */
export function BotaoPago({ l, podeEditar, onPago }: { l: Lancamento; podeEditar: boolean; onPago: AoPagar }) {
  const [ancora, setAncora] = useState<HTMLElement | null>(null);
  const pago = Boolean(l.pagoEm);
  const onde = l.pagoNo ? ` no ${PAGO_NO[l.pagoNo]}` : '';
  return (
    <>
      <Tooltip title={pago ? `Pago em ${dataBr(l.pagoEm)}${onde} — clique para voltar a "a pagar"` : 'Marcar como pago'}>
        <span>
          <IconButton size="small" disabled={!podeEditar} color={pago ? 'success' : 'default'} aria-label={pago ? 'Desmarcar pago' : 'Marcar como pago'}
            onClick={(e) => { e.stopPropagation(); if (pago) onPago(l, ''); else setAncora(e.currentTarget); }}>
            {pago ? <CheckCircleIcon /> : <CheckCircleOutlineIcon />}
          </IconButton>
        </span>
      </Tooltip>
      <Menu anchorEl={ancora} open={Boolean(ancora)} onClose={() => setAncora(null)} onClick={(e) => e.stopPropagation()}>
        {(Object.keys(PAGO_NO) as PagoNo[]).map((p) => (
          <MenuItem key={p} onClick={() => { setAncora(null); onPago(l, p); }}>
            <ListItemText primary={`Pago no ${PAGO_NO[p]}`} secondary="hoje" />
          </MenuItem>
        ))}
      </Menu>
    </>
  );
}

type Props = {
  lista: readonly Lancamento[];
  hoje: string;
  mes: string;
  dia: string;
  podeEditar: boolean;
  onMes: (mes: string) => void;
  onDia: (dia: string) => void;
  onAbrir: (l: Lancamento) => void;
  onNovo: (dia: string) => void;
  onPago: AoPagar;
};

export default function CalendarioControle({ lista, hoje, mes, dia, podeEditar, onMes, onDia, onAbrir, onNovo, onPago }: Props) {
  const dias = useMemo(() => diasDoMes(mes), [mes]);
  const mapa = useMemo(() => porDia(lista), [lista]);
  const doMes = useMemo(() => lista.filter((l) => l.vencimento.startsWith(`${mes}-`)), [lista, mes]);
  const total = doMes.reduce((s, l) => s + (l.valor ?? 0), 0);
  const pago = doMes.reduce((s, l) => s + (l.pagoEm ? l.valor ?? 0 : 0), 0);
  const [filtroDia, setFiltroDia] = useState<FiltroPago>('todos');
  const todosDoDia = mapa.get(dia) ?? [];
  const { itens: doDia, total: totalDia } = doDiaFiltrado(todosDoDia, filtroDia);
  const nomeDia = new Date(`${dia}T12:00:00`).toLocaleDateString('pt-BR', { day: 'numeric', month: 'short' }).replace('.', '');

  return (
    <Stack direction={{ xs: 'column', lg: 'row' }} spacing={2} alignItems="stretch" sx={{ mt: 2 }}>
      <Paper variant="outlined" sx={{ flex: 1, minWidth: 0, p: { xs: 1, sm: 2 } }}>
        <Stack direction="row" alignItems="center" spacing={1} sx={{ mb: 1.5 }}>
          <Typography variant="h5" sx={{ flex: 1 }}>{rotuloPeriodo({ tipo: 'mes', mes })}</Typography>
          <Button size="small" onClick={() => { onMes(hoje.slice(0, 7)); onDia(hoje); }}>Hoje</Button>
          <IconButton aria-label="Mês anterior" onClick={() => onMes(somarMesesAoMes(mes, -1))}><ChevronLeftIcon /></IconButton>
          <IconButton aria-label="Próximo mês" onClick={() => onMes(somarMesesAoMes(mes, 1))}><ChevronRightIcon /></IconButton>
        </Stack>
        <Typography variant="body2" color="text.secondary" sx={{ mb: 1 }}>
          {doMes.length ? `${doMes.length} ${doMes.length === 1 ? 'lançamento' : 'lançamentos'} · ${reais(total)} · pago ${reais(pago)} · a pagar ${reais(total - pago)}` : 'Nenhum vencimento neste mês.'}
        </Typography>
        <Box sx={{ display: 'grid', gridTemplateColumns: 'repeat(7, minmax(0, 1fr))' }}>
          {SEMANA.map((d) => (
            <Typography key={d} variant="caption" color="text.secondary" sx={{ textAlign: 'center', pb: 0.5, fontWeight: 700 }}>{d}</Typography>
          ))}
          {dias.map((d) => {
            const itens = mapa.get(d) ?? [];
            const fora = !d.startsWith(`${mes}-`);
            const escolhido = d === dia;
            return (
              <Box key={d} onClick={() => onDia(d)} role="button" aria-label={`Dia ${Number(d.slice(8))}`} aria-pressed={escolhido}
                sx={{
                  minHeight: { xs: 64, sm: 104 }, p: 0.5, borderTop: 1, borderColor: 'divider', cursor: 'pointer', minWidth: 0,
                  display: 'flex', flexDirection: 'column', gap: 0.35,
                  bgcolor: escolhido ? 'action.selected' : 'transparent', '&:hover': { bgcolor: escolhido ? 'action.selected' : 'action.hover' },
                  opacity: fora ? 0.45 : 1,
                }}>
                <Box sx={{ alignSelf: 'center', mb: 0.25, position: 'relative' }}>
                  <Typography component="span" variant="body2"
                    sx={{
                      display: 'inline-flex', alignItems: 'center', justifyContent: 'center', width: 26, height: 26, borderRadius: '50%', fontWeight: 700,
                      ...(d === hoje ? { bgcolor: 'error.main', color: 'error.contrastText' } : {}),
                    }}>{Number(d.slice(8))}</Typography>
                  {escolhido && <Box sx={{ position: 'absolute', left: -10, right: -10, top: -6, height: 2, bgcolor: 'text.primary' }} />}
                </Box>
                <Box sx={{ display: { xs: 'none', sm: 'flex' }, flexDirection: 'column', gap: 0.35 }}>
                  {itens.slice(0, NA_CELULA).map((l) => (
                    <Pilula key={l.id} l={l} hoje={hoje} compacta onClick={() => { onDia(d); onAbrir(l); }} />
                  ))}
                  {itens.length > NA_CELULA && <Typography variant="caption" color="text.secondary">+{itens.length - NA_CELULA}</Typography>}
                </Box>
                {itens.length > 0 && (
                  <Box sx={{ display: { xs: 'flex', sm: 'none' }, gap: 0.25, justifyContent: 'center', flexWrap: 'wrap' }}>
                    {itens.slice(0, 6).map((l) => <Box key={l.id} sx={{ width: 6, height: 6, borderRadius: '50%', bgcolor: tipoInfo(l.tipo).cor }} />)}
                  </Box>
                )}
              </Box>
            );
          })}
        </Box>
      </Paper>

      <Paper variant="outlined" sx={{ width: { lg: 400 }, flexShrink: 0, p: 2, alignSelf: { lg: 'flex-start' } }}>
        <Stack direction="row" alignItems="center" spacing={1} sx={{ mb: 1 }}>
          <Typography variant="h5" sx={{ flex: 1 }}>
            {nomeDia}{' '}
            {dia === hoje && <Box component="span" sx={{ color: 'text.secondary' }}>Hoje</Box>}
          </Typography>
          {podeEditar && (
            <Tooltip title="Novo lançamento neste dia">
              <IconButton aria-label="Novo lançamento neste dia" onClick={() => onNovo(dia)} sx={{ bgcolor: 'action.hover' }}><AddIcon /></IconButton>
            </Tooltip>
          )}
        </Stack>
        <Stack direction="row" alignItems="center" spacing={1} sx={{ mb: 1 }}>
          <ToggleButtonGroup size="small" exclusive value={filtroDia} aria-label="Gastos do dia"
            onChange={(_, f: FiltroPago | null) => { if (f) setFiltroDia(f); }}>
            <ToggleButton value="todos">Todos</ToggleButton>
            {(Object.keys(PAGO_NO) as PagoNo[]).map((p) => <ToggleButton key={p} value={p}>{PAGO_NO[p]}</ToggleButton>)}
          </ToggleButtonGroup>
          <Box sx={{ flex: 1, textAlign: 'right' }}>
            <Typography variant="caption" color="text.secondary" component="div">
              {filtroDia === 'todos' ? 'Total do dia' : `Pago no ${PAGO_NO[filtroDia]}`}
            </Typography>
            <Typography variant="h6" component="div" sx={{ lineHeight: 1.2 }}>{reais(totalDia)}</Typography>
          </Box>
        </Stack>
        {doDia.length === 0 ? (
          <Typography variant="body2" color="text.secondary" sx={{ py: 2 }}>
            {todosDoDia.length === 0 ? 'Nada vence neste dia.' : `Nada pago no ${PAGO_NO[filtroDia as PagoNo]} neste dia.`}
          </Typography>
        ) : (
          <Stack divider={<Box sx={{ borderTop: 1, borderColor: 'divider' }} />}>
            {doDia.map((l) => {
              const pago = Boolean(l.pagoEm);
              const detalhe = [l.obraNome, l.mestreNome, l.pagoNo && `Pago no ${PAGO_NO[l.pagoNo]}`].filter(Boolean).join(' · ');
              return (
                <Stack key={l.id} direction="row" alignItems="center" spacing={1} sx={{ py: 0.75 }}>
                  <Box sx={{ flex: 1, minWidth: 0, cursor: 'pointer' }} onClick={() => onAbrir(l)}>
                    <Pilula l={l} hoje={hoje} />
                    {detalhe && (
                      <Typography variant="caption" color="text.secondary" component="div" noWrap
                        sx={{ textDecoration: pago ? 'line-through' : 'none', mt: 0.25 }}>{detalhe}</Typography>
                    )}
                  </Box>
                  {l.valor != null && (
                    <Typography variant="body2" sx={{ whiteSpace: 'nowrap', color: pago ? 'text.secondary' : 'text.primary', textDecoration: pago ? 'line-through' : 'none' }}>
                      {reais(l.valor)}
                    </Typography>
                  )}
                  <BotaoPago l={l} podeEditar={podeEditar} onPago={onPago} />
                </Stack>
              );
            })}
          </Stack>
        )}
      </Paper>
    </Stack>
  );
}
