import { useMemo, useState } from 'react';
import { Box, Paper, Stack, Tooltip, Typography } from '@mui/material';
import { exibirDia, type Dia } from '../revisao/domain/registro';
import { diaDaSemana, diasDoMes, type Mes } from './cronogramaMecanicaDominio';
import {
  PRIORIDADES, porDia, statusInfo, tituloCategoria, tituloCurto, type ColunaOrdem, type Linha, type Ordem, type PrioridadeId,
  type StatusExibido,
} from './tarefasDominio';

/** Texto escuro nas cores claras, branco nas outras. */
function corDoTexto(fundo: string): string {
  const n = parseInt(fundo.slice(1), 16);
  const r = (n >> 16) & 255, g = (n >> 8) & 255, b = n & 255;
  return 0.299 * r + 0.587 * g + 0.114 * b > 170 ? '#1A1A1A' : '#FFFFFF';
}

export function PilulaStatus({ status }: { status: StatusExibido }) {
  const { rotulo, cor } = statusInfo(status);
  return (
    <Box component="span" sx={{ display: 'inline-block', maxWidth: '100%', px: 1, py: 0.25, borderRadius: 999, bgcolor: cor, color: corDoTexto(cor), fontSize: 11.5, fontWeight: 700, whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>
      {rotulo}
    </Box>
  );
}

export function Prioridade({ p }: { p: PrioridadeId | null }) {
  if (!p) return <Typography component="span" variant="body2" color="text.disabled">—</Typography>;
  return (
    <Stack direction="row" spacing={0.75} alignItems="center" component="span">
      <Box component="span" sx={{ width: 10, height: 10, borderRadius: '50%', bgcolor: PRIORIDADES[p].cor, flexShrink: 0 }} />
      <Typography component="span" variant="body2" sx={{ fontWeight: p === 'critica' ? 700 : 400 }}>{PRIORIDADES[p].rotulo}</Typography>
    </Stack>
  );
}

// ---------------------------------------------------------------- grade no padrão do Cronograma de Obras

const CAB = { bgcolor: '#1e293b', color: '#e2e8f0', fontSize: 11, fontWeight: 800, letterSpacing: '.07em', textTransform: 'uppercase', minHeight: 40 } as const;
const CELULA = { display: 'flex', alignItems: 'center', minWidth: 0, px: '10px', py: '6px' } as const;

/** `ordem`: a coluna ordena ao clicar no título (só na Lista). */
export type Coluna<T> = { titulo: string; largura: string; render: (l: T) => React.ReactNode; centro?: boolean; ordem?: ColunaOrdem };

/** Cabeçalho escuro em caixa alta e linhas com a primeira coluna em negrito e o detalhe embaixo. */
export function Grade<T>({ colunas, linhas, chave, onAbrir, vazio, ordem = null, onOrdenar }: {
  colunas: Coluna<T>[]; linhas: T[]; chave: (l: T) => string; onAbrir?: (l: T) => void; vazio: string;
  ordem?: Ordem; onOrdenar?: (c: ColunaOrdem) => void;
}) {
  const grade = { display: 'grid', gridTemplateColumns: colunas.map((c) => c.largura).join(' ') } as const;
  return (
    <Box sx={{ border: 1, borderColor: 'divider', borderRadius: '10px', overflow: 'auto', bgcolor: 'background.paper' }}>
      <Box sx={{ minWidth: 'fit-content' }}>
        <Box sx={{ ...grade, ...CAB, position: 'sticky', top: 0, zIndex: 1 }}>
          {colunas.map((c) => {
            // Como no Cronograma de Obras: ▲ crescente, ▼ decrescente; sem seta, a ordem padrão.
            const ativa = c.ordem && ordem?.coluna === c.ordem ? ordem.direcao : null;
            const ordena = c.ordem && onOrdenar;
            return (
              <Box key={c.titulo} role={ordena ? 'button' : undefined} tabIndex={ordena ? 0 : undefined}
                title={ordena ? `Ordenar por ${c.titulo}` : undefined}
                onClick={ordena ? () => onOrdenar(c.ordem!) : undefined}
                onKeyDown={ordena ? (e) => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); onOrdenar(c.ordem!); } } : undefined}
                sx={{
                  ...CELULA, gap: 0.5, justifyContent: c.centro ? 'center' : 'flex-start', userSelect: 'none',
                  cursor: ordena ? 'pointer' : 'default', color: ativa ? '#fff' : undefined,
                  '&:hover': ordena ? { bgcolor: 'rgba(255,255,255,.07)', color: '#fff' } : undefined,
                }}>
                {c.titulo}
                {ativa && <Box component="b" aria-hidden sx={{ color: '#A9C3D8', fontSize: 9 }}>{ativa === 'asc' ? '▲' : '▼'}</Box>}
              </Box>
            );
          })}
        </Box>
        {linhas.length === 0 && <Typography sx={{ p: 3, color: 'text.secondary' }}>{vazio}</Typography>}
        {linhas.map((l) => (
          <Box key={chave(l)} onClick={onAbrir ? () => onAbrir(l) : undefined}
            sx={{ ...grade, minHeight: 48, borderTop: 1, borderColor: 'divider', cursor: onAbrir ? 'pointer' : 'default', '&:hover': { bgcolor: 'action.hover' } }}>
            {colunas.map((c) => <Box key={c.titulo} sx={{ ...CELULA, justifyContent: c.centro ? 'center' : 'flex-start' }}>{c.render(l)}</Box>)}
          </Box>
        ))}
      </Box>
    </Box>
  );
}

/** A tarefa em negrito e, embaixo, o veículo (e "não programada" quando veio direto do app). */
export function CelulaTarefa({ l }: { l: Linha }) {
  return (
    <Box sx={{ minWidth: 0 }}>
      <Typography sx={{ fontSize: 13, fontWeight: 700, lineHeight: 1.35 }} noWrap title={l.nome}>{l.nome}</Typography>
      <Typography sx={{ fontSize: 12, color: 'text.secondary', lineHeight: 1.35 }} noWrap>
        {l.veiculo ? `${l.veiculo.identificador} · ${l.veiculo.nome}` : 'Sem veículo'}
        {l.categoria ? ` · ${tituloCategoria(l.categoria)}` : ''}
        {l.tarefa?.local === 'terceirizado' ? ' · Terceirizado' : ''}
        {!l.programada ? ' · não programada' : ''}
      </Typography>
    </Box>
  );
}

// ---------------------------------------------------------------- calendário

const SEMANA = ['seg', 'ter', 'qua', 'qui', 'sex', 'sáb', 'dom'];
const NA_CELULA = 4;

function Pilula({ l, onClick }: { l: Linha; onClick: () => void }) {
  const { cor } = statusInfo(l.status);
  return (
    <Tooltip title={`${l.codigo ? `${l.codigo} · ` : ''}${tituloCurto(l)} · ${statusInfo(l.status).rotulo}`}>
      <Box component="button" type="button" onClick={(e) => { e.stopPropagation(); onClick(); }}
        sx={{
          display: 'block', width: '100%', textAlign: 'left', border: 0, font: 'inherit', fontSize: 11.5, fontWeight: 600, lineHeight: 1.35,
          px: 0.6, py: 0.1, borderRadius: 0.75, bgcolor: cor, color: corDoTexto(cor), cursor: 'pointer',
          whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis',
          opacity: l.status === 'feito' ? 0.5 : 1, textDecoration: l.status === 'feito' ? 'line-through' : 'none',
          outline: l.prioridade === 'critica' && l.aberta ? '2px solid' : 'none', outlineColor: 'error.main', outlineOffset: -2,
        }}>
        {tituloCurto(l)}
      </Box>
    </Tooltip>
  );
}

/** O mês em grade (seg a dom), as linhas com dia em pílulas pela cor do status, e ao lado a lista do dia escolhido. */
export function Calendario({ linhas, mes, hoje, onAbrir }: { linhas: Linha[]; mes: Mes; hoje: Dia; onAbrir: (l: Linha) => void }) {
  const dias = useMemo(() => diasDoMes(mes), [mes]);
  const mapa = useMemo(() => porDia(linhas, mes), [linhas, mes]);
  const [escolhido, setEscolhido] = useState<Dia>(() => (hoje.startsWith(mes) ? hoje : dias[0]));
  const dia = escolhido.startsWith(mes) ? escolhido : dias[0];
  const vazios = (diaDaSemana(dias[0]) + 6) % 7;
  const doDia = mapa.get(dia) ?? [];
  const semData = linhas.filter((l) => !l.dia).length;
  return (
    <Stack direction={{ xs: 'column', md: 'row' }} spacing={2} alignItems="flex-start">
      <Box sx={{ flex: 1, minWidth: 0, width: '100%' }}>
        <Box sx={{ display: 'grid', gridTemplateColumns: 'repeat(7, minmax(0, 1fr))', border: 1, borderColor: 'divider', borderRadius: '10px', overflow: 'hidden', bgcolor: 'background.paper' }}>
          {SEMANA.map((s) => <Box key={s} sx={{ ...CAB, minHeight: 30, display: 'flex', alignItems: 'center', justifyContent: 'center' }}>{s}</Box>)}
          {Array.from({ length: vazios }, (_, i) => <Box key={`v${i}`} sx={{ borderTop: 1, borderColor: 'divider', bgcolor: 'action.hover' }} />)}
          {dias.map((d) => {
            const lista = mapa.get(d) ?? [];
            const ativo = d === dia;
            return (
              <Box key={d} onClick={() => setEscolhido(d)}
                sx={{
                  minHeight: 96, p: 0.5, borderTop: 1, borderLeft: (vazios + dias.indexOf(d)) % 7 ? 1 : 0, borderColor: 'divider', cursor: 'pointer',
                  bgcolor: ativo ? 'action.selected' : d === hoje ? 'action.hover' : 'transparent', overflow: 'hidden',
                }}>
                <Typography variant="caption" sx={{ fontWeight: d === hoje ? 800 : 500, color: d === hoje ? 'primary.main' : 'text.secondary' }}>{Number(d.slice(8))}</Typography>
                <Stack spacing={0.3}>
                  {lista.slice(0, NA_CELULA).map((l) => <Pilula key={l.chave} l={l} onClick={() => onAbrir(l)} />)}
                  {lista.length > NA_CELULA && <Typography variant="caption" color="text.secondary">+{lista.length - NA_CELULA}</Typography>}
                </Stack>
              </Box>
            );
          })}
        </Box>
        {semData > 0 && (
          <Typography variant="caption" color="text.secondary" sx={{ display: 'block', mt: 1 }}>
            {semData === 1 ? '1 tarefa sem data não aparece' : `${semData} tarefas sem data não aparecem`} no calendário (estão na Lista).
          </Typography>
        )}
      </Box>
      <Paper variant="outlined" sx={{ width: { xs: '100%', md: 320 }, flexShrink: 0, p: 1.5, borderRadius: '10px' }}>
        <Typography sx={{ fontWeight: 700, mb: 1 }}>{exibirDia(dia)}</Typography>
        {doDia.length === 0 && <Typography variant="body2" color="text.secondary">Nada neste dia.</Typography>}
        <Stack spacing={1}>
          {doDia.map((l) => (
            <Box key={l.chave} onClick={() => onAbrir(l)} sx={{ cursor: 'pointer', p: 1, borderRadius: 1, border: 1, borderColor: 'divider', '&:hover': { bgcolor: 'action.hover' } }}>
              <CelulaTarefa l={l} />
              <Stack direction="row" spacing={1} alignItems="center" sx={{ mt: 0.5 }}>
                <PilulaStatus status={l.status} />
                <Prioridade p={l.prioridade} />
              </Stack>
            </Box>
          ))}
        </Stack>
      </Paper>
    </Stack>
  );
}
