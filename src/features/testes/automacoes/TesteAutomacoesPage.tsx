import { useMemo, useState } from 'react';
import { Link as RouterLink } from 'react-router-dom';
import { Box, Card, CardActionArea, Chip, Container, Stack, ToggleButton, ToggleButtonGroup, Tooltip, Typography } from '@mui/material';
import { alpha } from '@mui/material/styles';
import PanToolRounded from '@mui/icons-material/PanToolRounded';
import ScienceRounded from '@mui/icons-material/ScienceRounded';
import {
  AUTOMACOES, PRIMEIRA_VOLTA, RESULTADOS, agendaTexto, agoraBrasilia, contarPorResultado, corEtapa, dataHoraBr, duracaoTexto, ordenarAutomacoes,
  proximaExecucao, resultadoDe, rodadasDe, rotuloDe, type Automacao, type Rodada,
} from './automacoes';
import RoboEstado from './RoboEstado';
import './automacoes.css';

/**
 * /testes/automacoes (2026-12-10, esqueleto; só adm2): a Central dos robôs do outro desenvolvedor, para ser o sistema que
 * hoje é o vigia + o chat do Claude + o e-mail (o quadro do Friday saiu). Um card por automação, em vermelho (erro), amarelo
 * (aguardando) e verde (tudo certo), nessa ordem, e cinza (sem leitura) por último; o card leva aos detalhes técnicos e às
 * soluções. Só as automações conhecidas (automacoes.ts), no retrato da primeira volta do vigia. Visual Normal | Retro: o
 * Retro fica para o fim.
 */
type Visual = 'normal' | 'retro';

export default function TesteAutomacoesPage() {
  const [agora] = useState(agoraBrasilia);
  const [visual, setVisual] = useState<Visual>('normal');
  const lista = useMemo(() => ordenarAutomacoes(AUTOMACOES), []);
  const contagem = contarPorResultado(lista);
  const esperando = lista.filter((a) => a.pendencia).length;

  return (
    <>
      <div className="aut-aviso" role="note">
        <ScienceRounded fontSize="small" />
        <strong>Teste de interface · Central dos robôs</strong>
        <span>Esqueleto com as automações que já conhecemos, no retrato da primeira volta do vigia ({dataHoraBr(PRIMEIRA_VOLTA)}). Em memória: nada é salvo.</span>
      </div>

      <Container maxWidth="xl" sx={{ py: 3 }}>
        <Box sx={{ bgcolor: 'secondary.main', color: 'secondary.contrastText', borderRadius: 3, px: { xs: 2.5, md: 4 }, py: { xs: 2.5, md: 3 }, mb: 2 }}>
          <Stack direction={{ xs: 'column', md: 'row' }} spacing={2} alignItems={{ md: 'center' }} justifyContent="space-between">
            <Box>
              <Typography variant="h5" fontWeight={800}>Central dos robôs</Typography>
              <Typography sx={{ opacity: 0.85 }}>
                {lista.length} automações · primeira volta do vigia em {dataHoraBr(PRIMEIRA_VOLTA)} · {esperando} esperando alguém
              </Typography>
            </Box>
            <Stack direction="row" spacing={1} flexWrap="wrap" useFlexGap>
              {(['erro', 'aguardando', 'ok', 'sem_dados'] as const).filter((r) => contagem[r] > 0).map((r) => (
                <Chip key={r} label={`${contagem[r]} ${RESULTADOS[r].contagem}`} color={RESULTADOS[r].chip}
                  sx={{ fontWeight: 700, border: '2px solid rgba(255,255,255,0.7)', ...(r === 'sem_dados' && { bgcolor: 'grey.300' }) }} />
              ))}
            </Stack>
          </Stack>
        </Box>

        <ToggleButtonGroup size="small" exclusive value={visual} onChange={(_, v: Visual | null) => v && setVisual(v)} sx={{ mb: 2.5 }}>
          <ToggleButton value="normal" sx={{ px: 2.5, fontWeight: 700 }}>Normal</ToggleButton>
          <Tooltip title="Em breve">
            <span><ToggleButton value="retro" disabled sx={{ px: 2.5, fontWeight: 700 }}>Retro</ToggleButton></span>
          </Tooltip>
        </ToggleButtonGroup>

        <Box sx={{ display: 'grid', gridTemplateColumns: { xs: '1fr', lg: '1fr 1fr' }, gap: 2 }}>
          {lista.map((a) => <CardAutomacao key={a.id} a={a} agora={agora} />)}
        </Box>
      </Container>
    </>
  );
}

function CardAutomacao({ a, agora }: { a: Automacao; agora: string }) {
  const rodadas = rodadasDe(a);
  const proxima = proximaExecucao(a.agenda, agora);
  const r = resultadoDe(a);
  const res = RESULTADOS[r];
  const etapasOk = a.etapas.filter((e) => e.resultado === 'ok').length;

  return (
    <Card variant="outlined" sx={{ borderWidth: 3, borderColor: res.cor, borderRadius: 3, height: '100%' }}>
      <CardActionArea component={RouterLink} to={`/testes/automacoes/${a.id}`} sx={{ height: '100%', p: { xs: 1.5, md: 1.75 }, display: 'flex', flexDirection: 'column', alignItems: 'stretch', justifyContent: 'flex-start' }}>
        <Stack direction="row" spacing={1.5} alignItems="flex-start">
          <Box sx={{ flex: 1, minWidth: 0 }}>
            <Stack direction="row" spacing={1} alignItems="center" flexWrap="wrap" useFlexGap>
              <Typography variant="subtitle1" fontWeight={800} sx={{ lineHeight: 1.2 }}>{a.nome}</Typography>
              <Chip size="small" color={res.chip} label={rotuloDe(a)} sx={{ fontWeight: 700 }} />
            </Stack>
            <Typography variant="caption" color="text.secondary">{[a.tecnologia, agendaTexto(a.agenda)].filter(Boolean).join(' · ')}</Typography>
            <Typography variant="body2" fontWeight={600} sx={{ mt: 0.5, color: res.escura }}>
              {a.atual?.resumo ?? a.descricao}
            </Typography>
          </Box>
          <RoboEstado resultado={r} dormindo={a.atual?.naoRodou} tamanho={76} />
        </Stack>

        <Box sx={{ display: 'grid', gridTemplateColumns: 'repeat(3, minmax(0, 1fr))', gap: 1.5, mt: 1 }}>
          <Fato rotulo="Última rodada" valor={a.atual ? dataHoraBr(a.atual.inicio) : '—'}
            extra={a.atual ? (a.atual.naoRodou ? 'não começou' : duracaoTexto(a.atual.inicio, a.atual.fim)) : undefined} />
          <Fato rotulo="Próxima" valor={proxima ? dataHoraBr(proxima) : '—'} />
          <Fato rotulo="Etapas" valor={a.etapas.length ? `${etapasOk} de ${a.etapas.length} certas` : '—'}
            extra={a.grava === undefined ? undefined : a.grava ? 'grava no ERP' : 'só leitura'} />
        </Box>

        <Etapas a={a} />

        {a.atual && a.atual.saidas.length > 0 && (
          <Stack direction="row" spacing={0.75} flexWrap="wrap" useFlexGap sx={{ mt: 1 }}>
            {a.atual.saidas.map((s) => <Chip key={s.rotulo} size="small" variant="outlined" label={<>{s.rotulo}: <b>{s.valor}</b></>} />)}
          </Stack>
        )}

        <FaixaHistorico rodadas={rodadas} />

        {a.pendencia && res.paleta && (
          <Box sx={(t) => ({ mt: 1, px: 1.25, py: 0.5, borderRadius: 2, display: 'flex', gap: 1, alignItems: 'center', bgcolor: alpha(t.palette[res.paleta!].main, 0.1) })}>
            <PanToolRounded sx={{ fontSize: 18, color: res.cor }} />
            <Typography variant="body2"><b>Aguardando você:</b> {a.pendencia.titulo}</Typography>
          </Box>
        )}
      </CardActionArea>
    </Card>
  );
}

function Fato({ rotulo, valor, extra }: { rotulo: string; valor: string; extra?: string }) {
  return (
    <Box sx={{ minWidth: 0 }}>
      <Typography variant="caption" color="text.secondary" sx={{ display: 'block', textTransform: 'uppercase', letterSpacing: 0.4, fontWeight: 700, fontSize: 11, lineHeight: 1.4 }}>{rotulo}</Typography>
      <Typography variant="body2" fontWeight={700} noWrap>
        {valor}{extra && <Typography component="span" variant="caption" color="text.secondary"> · {extra}</Typography>}
      </Typography>
    </Box>
  );
}

/** As etapas da última rodada, em sequência, cada uma na cor do resultado (cinza: não rodou). */
function Etapas({ a }: { a: Automacao }) {
  if (!a.etapas.length) return null;
  return (
    <Stack direction="row" spacing={0.5} sx={{ mt: 1 }}>
      {a.etapas.map((e) => (
        <Tooltip key={e.nome} title={`${e.nome}: ${e.resumo}`}>
          <Box sx={{ flex: 1, minWidth: 0 }}>
            <Box sx={{ height: 5, borderRadius: 3, bgcolor: corEtapa(e.resultado) }} />
            <Typography variant="caption" color="text.secondary" noWrap sx={{ display: 'block', mt: 0.25 }}>{e.nome}</Typography>
          </Box>
        </Tooltip>
      ))}
    </Stack>
  );
}

/** As rodadas conhecidas, da mais antiga (esquerda) à mais recente (direita). */
export function FaixaHistorico({ rodadas }: { rodadas: Rodada[] }) {
  if (!rodadas.length) return null;
  const certas = rodadas.filter((r) => r.resultado === 'ok').length;
  return (
    <Stack direction="row" spacing={1} alignItems="center" sx={{ mt: 1 }}>
      <Stack direction="row" spacing={0.4}>
        {[...rodadas].reverse().map((r) => (
          <Tooltip key={r.inicio} title={`${dataHoraBr(r.inicio)} · ${r.resumo}`}>
            <Box sx={{ width: 10, height: 10, borderRadius: 0.5, bgcolor: RESULTADOS[r.resultado].cor }} />
          </Tooltip>
        ))}
      </Stack>
      <Typography variant="caption" color="text.secondary">
        {rodadas.length === 1 ? '1 rodada conhecida' : `${rodadas.length} rodadas conhecidas`}, {certas} {certas === 1 ? 'certa' : 'certas'}
      </Typography>
    </Stack>
  );
}
