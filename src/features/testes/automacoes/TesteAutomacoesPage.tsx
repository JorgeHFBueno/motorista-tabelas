import { useMemo, useState } from 'react';
import { Link as RouterLink } from 'react-router-dom';
import { Box, Card, CardActionArea, Chip, Container, Stack, ToggleButton, ToggleButtonGroup, Tooltip, Typography } from '@mui/material';
import { alpha } from '@mui/material/styles';
import PanToolRounded from '@mui/icons-material/PanToolRounded';
import ScienceRounded from '@mui/icons-material/ScienceRounded';
import {
  AUTOMACOES, RESULTADOS, agendaTexto, corEtapa, agoraBrasilia, contarPorResultado, dataHoraBr, duracaoTexto, ordenarAutomacoes, proximaExecucao, rodadasDe,
  taxaDeAcerto, type Automacao, type Rodada,
} from './automacoes';
import RoboEstado from './RoboEstado';
import './automacoes.css';

/**
 * /testes/automacoes (2026-12-10, esqueleto): a Central dos robôs do outro desenvolvedor, a evolução do quadro do Friday
 * "Central dos robôs" (/friday/quadros/1796929614072924). Um card grande por automação, em vermelho (erro), amarelo (rodou em
 * partes) e verde (tudo certo), nessa ordem; o card leva aos detalhes técnicos e às soluções. Dados fictícios em memória
 * (automacoes.ts). Visual Normal | Retro: por enquanto só o Normal.
 */
type Visual = 'normal' | 'retro';
const CONTAGEM = { erro: 'com erro', parcial: 'em partes', ok: 'tudo certo' } as const;

export default function TesteAutomacoesPage() {
  const [agora] = useState(agoraBrasilia);
  const [visual, setVisual] = useState<Visual>('normal');
  const lista = useMemo(() => ordenarAutomacoes(AUTOMACOES), []);
  const contagem = contarPorResultado(lista);
  const aguardando = lista.filter((a) => a.pendencia?.aguardandoVoce).length;

  return (
    <>
      <div className="aut-aviso" role="note">
        <ScienceRounded fontSize="small" />
        <strong>Teste de interface · Central dos robôs</strong>
        <span>Esqueleto para avaliação. As automações, rodadas e saídas são fictícias (exceto os dois casos do quadro do Friday), em memória: nada é salvo.</span>
      </div>

      <Container maxWidth="xl" sx={{ py: 3 }}>
        <Box sx={{ bgcolor: 'secondary.main', color: 'secondary.contrastText', borderRadius: 3, px: { xs: 2.5, md: 4 }, py: { xs: 2.5, md: 3 }, mb: 2 }}>
          <Stack direction={{ xs: 'column', md: 'row' }} spacing={2} alignItems={{ md: 'center' }} justifyContent="space-between">
            <Box>
              <Typography variant="h5" fontWeight={800}>Central dos robôs</Typography>
              <Typography sx={{ opacity: 0.85 }}>
                {lista.length} automações · conferido pelo vigia às {agora.slice(11, 16)} · {aguardando} esperando alguém
              </Typography>
            </Box>
            <Stack direction="row" spacing={1} flexWrap="wrap" useFlexGap>
              {(['erro', 'parcial', 'ok'] as const).map((r) => (
                <Chip key={r} label={`${contagem[r]} ${CONTAGEM[r]}`} color={RESULTADOS[r].cor}
                  sx={{ fontWeight: 700, border: '2px solid rgba(255,255,255,0.7)' }} />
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
  const rodadas = useMemo(() => rodadasDe(a, agora), [a, agora]);
  const ultima = rodadas[0];
  const proxima = proximaExecucao(a.agenda, agora);
  const res = RESULTADOS[a.atual.resultado];
  const etapasOk = a.etapas.filter((e) => e.resultado === 'ok').length;

  return (
    <Card variant="outlined" sx={{ borderWidth: 3, borderColor: `${res.cor}.main`, borderRadius: 3, height: '100%' }}>
      <CardActionArea component={RouterLink} to={`/testes/automacoes/${a.id}`} sx={{ height: '100%', p: { xs: 1.5, md: 1.75 }, display: 'flex', flexDirection: 'column', alignItems: 'stretch' }}>
        <Stack direction="row" spacing={1.5} alignItems="flex-start">
          <Box sx={{ flex: 1, minWidth: 0 }}>
            <Stack direction="row" spacing={1} alignItems="center" flexWrap="wrap" useFlexGap>
              <Typography variant="subtitle1" fontWeight={800} sx={{ lineHeight: 1.2 }}>{a.nome}</Typography>
              <Chip size="small" color={res.cor} label={a.atual.naoRodou ? 'Não rodou' : res.rotulo} sx={{ fontWeight: 700 }} />
            </Stack>
            <Typography variant="caption" color="text.secondary">{a.tecnologia} · {agendaTexto(a.agenda)}</Typography>
            <Typography variant="body2" fontWeight={600} sx={{ mt: 0.5, color: a.atual.resultado === 'ok' ? 'text.primary' : `${res.cor}.dark` }}>
              {a.atual.resumo}
            </Typography>
          </Box>
          <RoboEstado resultado={a.atual.resultado} dormindo={a.atual.naoRodou} tamanho={76} />
        </Stack>

        <Box sx={{ display: 'grid', gridTemplateColumns: 'repeat(3, minmax(0, 1fr))', gap: 1.5, mt: 1 }}>
          <Fato rotulo="Última rodada" valor={dataHoraBr(ultima.inicio)} extra={a.atual.naoRodou ? 'não começou' : duracaoTexto(ultima.inicio, ultima.fim)} />
          <Fato rotulo="Próxima" valor={proxima ? dataHoraBr(proxima) : '—'} />
          <Fato rotulo="Etapas" valor={`${etapasOk} de ${a.etapas.length} certas`} extra={a.grava ? 'grava no ERP' : 'só leitura'} />
        </Box>

        <Etapas a={a} />

        {a.atual.saidas.length > 0 && (
          <Stack direction="row" spacing={0.75} flexWrap="wrap" useFlexGap sx={{ mt: 1 }}>
            {a.atual.saidas.map((s) => <Chip key={s.rotulo} size="small" variant="outlined" label={<>{s.rotulo}: <b>{s.valor}</b></>} />)}
          </Stack>
        )}

        <FaixaHistorico rodadas={rodadas} />

        {a.pendencia && (
          <Box sx={(t) => ({ mt: 1, px: 1.25, py: 0.5, borderRadius: 2, display: 'flex', gap: 1, alignItems: 'center', bgcolor: alpha(t.palette[res.cor].main, 0.1) })}>
            <PanToolRounded sx={{ fontSize: 18, color: `${res.cor}.main` }} />
            <Typography variant="body2">
              <b>{a.pendencia.aguardandoVoce ? 'Aguardando você' : 'Problema aberto'}:</b> {a.pendencia.titulo}
            </Typography>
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

/** As últimas rodadas, da mais antiga (esquerda) à mais recente (direita). */
export function FaixaHistorico({ rodadas }: { rodadas: Rodada[] }) {
  const certas = Math.round(taxaDeAcerto(rodadas) * rodadas.length);
  return (
    <Stack direction="row" spacing={1} alignItems="center" sx={{ mt: 1 }}>
      <Stack direction="row" spacing={0.4}>
        {[...rodadas].reverse().map((r) => (
          <Tooltip key={r.inicio} title={`${dataHoraBr(r.inicio)} · ${r.resumo}`}>
            <Box sx={{ width: 10, height: 10, borderRadius: 0.5, bgcolor: `${RESULTADOS[r.resultado].cor}.main`, opacity: r === rodadas[0] ? 1 : 0.75 }} />
          </Tooltip>
        ))}
      </Stack>
      <Typography variant="caption" color="text.secondary">{certas} de {rodadas.length} rodadas certas</Typography>
    </Stack>
  );
}
