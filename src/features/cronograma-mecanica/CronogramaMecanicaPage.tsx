import { useEffect, useMemo, useState } from 'react';
import { Alert, Box, Button, Chip, Container, IconButton, MenuItem, Paper, Stack, TextField, Tooltip, Typography } from '@mui/material';
import ChevronLeftRounded from '@mui/icons-material/ChevronLeftRounded';
import ChevronRightRounded from '@mui/icons-material/ChevronRightRounded';
import { Link, useSearchParams } from 'react-router-dom';
import LoadingFallback from '../../components/LoadingFallback';
import { listarTodasRevisoes } from '../revisao/data/revisaoFirestore';
import type { RevisaoLida } from '../revisao/domain/documento';
import { TIPOS, idDe, tituloDe } from '../revisao/domain/listas';
import { diaDe, exibirDia } from '../revisao/domain/registro';
import {
  diaDaSemana, diasDoMes, lerMes, linhasDoMes, mesDe, noMecanicoHoje, somarMes, tituloMes, type Barra,
} from './cronogramaMecanicaDominio';

const LARGURA_VEICULO = 190;
const ALTURA_FAIXA = 26;
const INICIAIS = ['D', 'S', 'T', 'Q', 'Q', 'S', 'S'];
const urlRevisao = (id: string) => `/mecanica/manutencoes/${encodeURIComponent(id)}`;

// Preventiva em verde, corretiva em laranja (cores do tema); sem tipo, o azul secundário.
const corDa = (b: Barra) => (b.tipo === 'preventiva' ? 'success.main' : b.tipo === 'corretiva' ? 'warning.main' : 'secondary.main');

function textoBarra(b: Barra) {
  const tipo = tituloDe(TIPOS, b.tipo) ?? 'Sem tipo';
  const quando = b.aberta ? `Foi em ${exibirDia(b.inicio)} · ainda no mecânico` : `${exibirDia(b.inicio)} a ${exibirDia(b.fim)}`;
  return [tipo, quando, b.motivo].filter(Boolean).join(' · ');
}

/**
 * Mecânica › Cronograma Mecânica (2026-12-17): as idas ao mecânico (revisões, manutencoes-v2) mês a mês, uma linha por
 * veículo, da data em que foi até a data em que voltou. Só consulta; a barra abre a revisão. Filtros na URL: mes e tipo.
 */
export default function CronogramaMecanicaPage() {
  const [searchParams, setSearchParams] = useSearchParams();
  const [revisoes, setRevisoes] = useState<RevisaoLida[] | null>(null);
  const [erro, setErro] = useState<string | null>(null);
  const hoje = diaDe(new Date());
  const mes = lerMes(searchParams.get('mes')) ?? mesDe(hoje);
  const tipo = idDe(TIPOS, searchParams.get('tipo')) ?? 'todos';

  useEffect(() => {
    let active = true;
    listarTodasRevisoes()
      .then((data) => active && setRevisoes(data))
      .catch(() => active && setErro('Não foi possível carregar as revisões.'));
    return () => { active = false; };
  }, []);

  const dias = useMemo(() => diasDoMes(mes), [mes]);
  const linhas = useMemo(() => linhasDoMes(revisoes ?? [], mes, hoje, tipo), [revisoes, mes, hoje, tipo]);
  const hojeNoMecanico = useMemo(() => noMecanicoHoje(revisoes ?? [], hoje), [revisoes, hoje]);
  const setFiltro = (chave: string, valor: string | null) => setSearchParams((prev) => {
    const p = new URLSearchParams(prev);
    if (valor) p.set(chave, valor); else p.delete(chave);
    return p;
  }, { replace: true });
  const irPara = (novo: string) => setFiltro('mes', novo === mesDe(hoje) ? null : novo);

  const colunas = `${LARGURA_VEICULO}px repeat(${dias.length}, minmax(26px, 1fr))`;
  const fundoDia = (dia: string) => {
    if (dia === hoje) return 'action.selected';
    const semana = diaDaSemana(dia);
    return semana === 0 || semana === 6 ? 'action.hover' : undefined;
  };

  return (
    <Container maxWidth={false} sx={{ py: 3 }}>
      <Typography variant="body2" color="text.secondary" sx={{ mb: 2 }}>
        Cada barra é uma ida do veículo ou da máquina ao mecânico, da data em que foi até a data em que voltou; sem a volta, vai até hoje.
        Clique na barra para abrir a manutenção.
      </Typography>
      {erro && <Alert severity="error" sx={{ mb: 2 }}>{erro}</Alert>}

      <Stack direction={{ xs: 'column', md: 'row' }} spacing={2} alignItems={{ md: 'center' }} sx={{ mb: 2 }}>
        <Stack direction="row" alignItems="center" spacing={0.5}>
          <IconButton aria-label="Mês anterior" onClick={() => irPara(somarMes(mes, -1))}><ChevronLeftRounded /></IconButton>
          <Typography variant="h6" sx={{ minWidth: 210, textAlign: 'center', '&::first-letter': { textTransform: 'uppercase' } }}>{tituloMes(mes)}</Typography>
          <IconButton aria-label="Próximo mês" onClick={() => irPara(somarMes(mes, 1))}><ChevronRightRounded /></IconButton>
          <Button size="small" disabled={mes === mesDe(hoje)} onClick={() => irPara(mesDe(hoje))}>Hoje</Button>
        </Stack>
        <TextField select size="small" label="Tipo" value={tipo} onChange={(e) => setFiltro('tipo', e.target.value === 'todos' ? null : e.target.value)} sx={{ minWidth: 200 }}>
          <MenuItem value="todos">Preventiva e corretiva</MenuItem>
          {TIPOS.map((t) => <MenuItem key={t.id} value={t.id}>{t.titulo}</MenuItem>)}
        </TextField>
        <Box sx={{ flex: 1 }} />
        <Stack direction="row" spacing={1} flexWrap="wrap" useFlexGap>
          {revisoes && <Chip color={hojeNoMecanico ? 'warning' : 'default'} variant="outlined" label={`${hojeNoMecanico} no mecânico hoje`} />}
          <Chip size="small" label="Preventiva" sx={{ bgcolor: 'success.main', color: 'success.contrastText' }} />
          <Chip size="small" label="Corretiva" sx={{ bgcolor: 'warning.main', color: 'warning.contrastText' }} />
          <Chip size="small" variant="outlined" label="Ainda no mecânico" sx={{ borderStyle: 'dashed', borderWidth: 2 }} />
        </Stack>
      </Stack>

      {!revisoes && !erro ? <LoadingFallback /> : (
        <Paper variant="outlined" sx={{ overflowX: 'auto' }}>
          <Box sx={{ display: 'grid', gridTemplateColumns: colunas, minWidth: LARGURA_VEICULO + dias.length * 26 }}>
            {/* Cabeçalho: os dias do mês, com a inicial do dia da semana; o fim de semana e hoje com fundo. */}
            <Box sx={{ px: 1.5, py: 0.75, borderBottom: 1, borderColor: 'divider', position: 'sticky', left: 0, bgcolor: 'background.paper', zIndex: 2 }}>
              <Typography variant="caption" color="text.secondary">Veículo</Typography>
            </Box>
            {dias.map((dia) => (
              <Box key={dia} sx={{ textAlign: 'center', py: 0.5, borderBottom: 1, borderLeft: 1, borderColor: 'divider', bgcolor: fundoDia(dia) }}>
                <Typography variant="caption" component="div" color="text.secondary" sx={{ lineHeight: 1.2 }}>{INICIAIS[diaDaSemana(dia)]}</Typography>
                <Typography variant="caption" component="div" sx={{ lineHeight: 1.2, fontWeight: dia === hoje ? 700 : 400 }}>{Number(dia.slice(8))}</Typography>
              </Box>
            ))}

            {linhas.length === 0 && (
              <Box sx={{ gridColumn: '1 / -1', p: 3, textAlign: 'center' }}>
                <Typography color="text.secondary">Nenhum veículo foi ao mecânico em {tituloMes(mes)}.</Typography>
              </Box>
            )}

            {linhas.map((linha) => (
              <Box key={linha.veiculoId || linha.identificador} sx={{ display: 'contents' }}>
                <Box sx={{ px: 1.5, py: 0.5, borderBottom: 1, borderColor: 'divider', position: 'sticky', left: 0, bgcolor: 'background.paper', zIndex: 1, minWidth: 0 }}>
                  <Typography variant="body2" sx={{ fontWeight: 600 }} noWrap>{linha.identificador}</Typography>
                  <Typography variant="caption" color="text.secondary" component="div" noWrap title={linha.nome}>
                    {linha.nome ? `${linha.nome} · ` : ''}{linha.diasNoMecanico} {linha.diasNoMecanico === 1 ? 'dia' : 'dias'}
                  </Typography>
                </Box>
                <Box sx={{ gridColumn: `2 / span ${dias.length}`, position: 'relative', borderBottom: 1, borderColor: 'divider', minHeight: Math.max(1, linha.faixas) * ALTURA_FAIXA + 14 }}>
                  {/* Fundo das colunas (fim de semana e hoje), atrás das barras. */}
                  <Box sx={{ position: 'absolute', inset: 0, display: 'grid', gridTemplateColumns: `repeat(${dias.length}, 1fr)` }}>
                    {dias.map((dia) => <Box key={dia} sx={{ borderLeft: 1, borderColor: 'divider', bgcolor: fundoDia(dia) }} />)}
                  </Box>
                  {linha.barras.map((b) => (
                    <Tooltip key={b.id} title={textoBarra(b)}>
                      <Box
                        component={Link}
                        to={urlRevisao(b.id)}
                        sx={{
                          position: 'absolute',
                          top: 7 + b.faixa * ALTURA_FAIXA,
                          height: ALTURA_FAIXA - 6,
                          left: `calc(${(b.colunaInicio / dias.length) * 100}% + 2px)`,
                          width: `calc(${((b.colunaFim - b.colunaInicio + 1) / dias.length) * 100}% - 4px)`,
                          bgcolor: corDa(b),
                          color: b.tipo === 'corretiva' ? 'warning.contrastText' : 'common.white',
                          border: b.aberta ? '2px dashed' : 'none',
                          borderColor: 'text.primary',
                          borderTopLeftRadius: b.vemDeAntes ? 0 : 6,
                          borderBottomLeftRadius: b.vemDeAntes ? 0 : 6,
                          borderTopRightRadius: b.segueDepois ? 0 : 6,
                          borderBottomRightRadius: b.segueDepois ? 0 : 6,
                          px: 0.75,
                          display: 'flex',
                          alignItems: 'center',
                          overflow: 'hidden',
                          textDecoration: 'none',
                          fontSize: 12,
                          whiteSpace: 'nowrap',
                          '&:hover': { filter: 'brightness(0.92)' },
                        }}
                      >
                        {b.motivo || (tituloDe(TIPOS, b.tipo) ?? '')}
                      </Box>
                    </Tooltip>
                  ))}
                </Box>
              </Box>
            ))}
          </Box>
        </Paper>
      )}
    </Container>
  );
}
