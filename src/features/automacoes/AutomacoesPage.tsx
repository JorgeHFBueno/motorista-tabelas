import { useMemo } from 'react';
import { Link as RouterLink } from 'react-router-dom';
import { Alert, Box, Card, CardActionArea, Chip, CircularProgress, Container, Link, Stack, Tooltip, Typography } from '@mui/material';
import { alpha } from '@mui/material/styles';
import PanToolRounded from '@mui/icons-material/PanToolRounded';
import {
  RESULTADOS, agendaTexto, contarPorResultado, corEtapa, dataHoraBr, duracaoTexto, erroAlemDoResumo, execucoesTexto, falhouAntes, ordenarAutomacoes,
  porHorario, proximaExecucao, resultadoDe, rodadasDe, rotuloDe, type Automacao, type Rodada,
} from './automacoes';
import { ACERVO } from './acervo';
import { vigiaSemSinal } from './adaptar';
import { useAgora, useCentral } from './dados';
import RoboLed from './RoboLed';
import { rostoDe } from './rostosLed';
import SeletorVisual from './SeletorVisual';
import './automacoes.css';

/**
 * /automacoes (área automacoes; esqueleto em /testes em 2026-12-10, real desde 2026-12-11): a Central dos robôs do Samuel.
 * O vigia dele lê os robôs na máquina do robô e envia cada volta pela automacoesApi; aqui, um card por robô, em vermelho
 * (erro), amarelo (aguardando) e verde (tudo certo), nessa ordem, e cinza (sem leitura, não roda hoje, desligado) por último.
 * O card leva aos detalhes técnicos e às soluções. Visual Normal | Retro (a prisão em pixel art, só a credencial Retr0).
 * Fase 1: a WEB é o painel e o histórico; o chat do Samuel explica os casos novos (e, na fase 1.5, escreve o diagnóstico aqui).
 */
export default function AutomacoesPage() {
  const agora = useAgora();
  const { automacoes, ultimaVolta, gerenteForaDesde, carregando, erro } = useCentral();
  const lista = useMemo(() => ordenarAutomacoes(automacoes), [automacoes]);
  const contagem = contarPorResultado(lista.filter((a) => a.ativo !== false));
  const esperando = lista.filter((a) => a.pendencia).length;
  const semSinal = !carregando && vigiaSemSinal(ultimaVolta, agora);

  return (
    <Container maxWidth="xl" sx={{ py: 3 }}>
      <Box sx={{ bgcolor: 'secondary.main', color: 'secondary.contrastText', borderRadius: 3, px: { xs: 2.5, md: 4 }, py: { xs: 2.5, md: 3 }, mb: 2 }}>
        <Stack direction={{ xs: 'column', md: 'row' }} spacing={2} alignItems={{ md: 'center' }} justifyContent="space-between">
          <Box>
            <Typography variant="h5" fontWeight={800}>Central dos robôs</Typography>
            <Typography sx={{ opacity: 0.85 }}>
              {lista.length} automações · {ultimaVolta ? `última volta do vigia em ${dataHoraBr(ultimaVolta)}` : 'o vigia ainda não enviou nenhuma volta'} · {esperando} esperando alguém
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

      <Stack direction="row" justifyContent="space-between" alignItems="center" spacing={2} sx={{ mb: 2.5 }}>
        <SeletorVisual atual="normal" />
        <Link href={ACERVO} target="_blank" rel="noreferrer" variant="body2" fontWeight={700}>Abrir o acervo</Link>
      </Stack>

      {erro && <Alert severity="error" sx={{ mb: 2 }}>Não foi possível ler a Central: {erro}</Alert>}
      {semSinal && (
        <Alert severity="warning" sx={{ mb: 2 }}>
          Vigia sem sinal: {ultimaVolta ? `a última volta foi em ${dataHoraBr(ultimaVolta)}` : 'nenhuma volta recebida'}. No horário dele (seg–sex, 07:30 às 18:00) ele volta a cada 5 minutos;
          a máquina do robô pode estar desligada ou sem ninguém logado.
        </Alert>
      )}
      {!carregando && gerenteForaDesde && (
        <Alert severity="warning" sx={{ mb: 2 }}>
          Gerente fora do ar desde {dataHoraBr(gerenteForaDesde)}. Os robôs e o vigia continuam; o que para é a explicação dos problemas novos, até o Samuel
          abrir o chat "Central dos robôs" na máquina do robô.
        </Alert>
      )}
      {carregando ? (
        <Stack alignItems="center" sx={{ py: 6 }}><CircularProgress /></Stack>
      ) : lista.length === 0 ? (
        <Alert severity="info">
          Ainda não chegou nada do vigia. Ele envia o cadastro dos robôs (PUT /cadastro) e, no fim de cada volta, o estado de cada um
          (POST /voltas), com a chave da seção Central dos robôs em Gerencial → APIs.
        </Alert>
      ) : (
        <Box sx={{ display: 'grid', gridTemplateColumns: { xs: '1fr', lg: '1fr 1fr' }, gap: 2 }}>
          {lista.map((a) => <CardAutomacao key={a.id} a={a} agora={agora} />)}
        </Box>
      )}
    </Container>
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
      <CardActionArea component={RouterLink} to={`/automacoes/${a.id}`} sx={{ height: '100%', p: { xs: 1.5, md: 1.75 }, display: 'flex', flexDirection: 'column', alignItems: 'stretch', justifyContent: 'flex-start' }}>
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
            {erroAlemDoResumo(a.atual) && <Typography variant="caption" noWrap title={a.atual?.erro} sx={{ display: 'block', fontFamily: 'monospace', color: 'error.dark' }}>{a.atual?.erro}</Typography>}
          </Box>
          <RoboLed modelo="painel" rosto={rostoDe(a)} resultado={r} largura={96} />
        </Stack>

        <Box sx={{ display: 'grid', gridTemplateColumns: 'repeat(3, minmax(0, 1fr))', gap: 1.5, mt: 1 }}>
          {a.atual?.trecho ? (
            <Fato rotulo="Última execução" valor={dataHoraBr(a.atual.trecho.ultima)} extra={`${execucoesTexto(a.atual.trecho.execucoes)} desde ${dataHoraBr(a.atual.trecho.desde)}`} />
          ) : (
            <Fato rotulo="Última rodada" valor={a.atual ? dataHoraBr(a.atual.inicio) : '—'}
              extra={a.atual ? (a.atual.naoRodou ? 'não começou' : duracaoTexto(a.atual.inicio, a.atual.fim)) : undefined} />
          )}
          <Fato rotulo="Próxima" valor={proxima ? dataHoraBr(proxima) : '—'} />
          <Fato rotulo="Etapas" valor={a.etapas.length ? `${etapasOk} de ${a.etapas.length} certas` : '—'}
            extra={a.grava === undefined ? undefined : a.grava ? 'grava no ERP' : 'não grava no ERP'} />
        </Box>

        <Etapas a={a} />

        {a.atual && a.atual.saidas.length > 0 && (
          <Stack direction="row" spacing={0.75} flexWrap="wrap" useFlexGap sx={{ mt: 1 }}>
            {a.atual.saidas.map((s) => <Chip key={s.rotulo} size="small" variant="outlined" label={<>{s.rotulo}: <b>{s.valor}</b></>} />)}
          </Stack>
        )}

        <FaixaHistorico rodadas={rodadas} />

        {a.pendencia && (
          <Box sx={(t) => ({ mt: 1, px: 1.25, py: 0.5, borderRadius: 2, display: 'flex', gap: 1, alignItems: 'center', bgcolor: alpha(t.palette[res.paleta ?? 'warning'].main, 0.1) })}>
            <PanToolRounded sx={{ fontSize: 18, color: res.paleta ? res.cor : 'warning.main' }} />
            <Typography variant="body2"><b>Aguardando você:</b> {a.pendencia.titulo}{(a.problemasAbertos ?? 0) > 1 ? ` (+${(a.problemasAbertos ?? 0) - 1})` : ''}</Typography>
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

/**
 * As rodadas conhecidas, da mais antiga (esquerda) à mais recente (direita). As tentativas do mesmo horário são um quadrado
 * só, na cor da última; a borda vermelha diz que uma anterior falhou.
 */
export function FaixaHistorico({ rodadas }: { rodadas: Rodada[] }) {
  if (rodadas.length < 2) return null;
  const horarios = porHorario(rodadas);
  const certas = horarios.filter((h) => h.ultima.resultado === 'ok' && !h.ultima.rodando).length;
  return (
    <Stack direction="row" spacing={1} alignItems="center" sx={{ mt: 1 }}>
      <Stack direction="row" spacing={0.4}>
        {[...horarios].reverse().map((h) => (
          <Tooltip key={h.ultima.id ?? h.ultima.inicio}
            title={`${dataHoraBr(h.ultima.inicio)} · ${h.ultima.resumo}${h.anteriores.length ? ` · ${h.anteriores.length + 1} tentativas${falhouAntes(h) ? ', com falha antes' : ''}` : ''}`}>
            <Box sx={{
              width: 10, height: 10, borderRadius: 0.5, bgcolor: h.ultima.rodando ? 'info.main' : RESULTADOS[h.ultima.resultado].cor,
              ...(falhouAntes(h) && h.ultima.resultado !== 'erro' && { boxShadow: (t) => `inset 0 0 0 2px ${t.palette.error.main}` }),
            }} />
          </Tooltip>
        ))}
      </Stack>
      <Typography variant="caption" color="text.secondary">
        {horarios.length === 1 ? '1 rodada conhecida' : `${horarios.length} rodadas conhecidas`}, {certas} {certas === 1 ? 'certa' : 'certas'}
      </Typography>
    </Stack>
  );
}
