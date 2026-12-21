import { Box, Paper, Stack, Typography } from '@mui/material';
import type { Dia } from '../revisao/domain/registro';
import { tituloMes, type Mes } from './cronogramaMecanicaDominio';
import { analiseDoMes, type Contagem, type Linha } from './tarefasDominio';

const pct = (n: number, total: number) => (total ? Math.round((n / total) * 100) : 0);

function Numero({ titulo, valor, detalhe }: { titulo: string; valor: number; detalhe?: string }) {
  return (
    <Paper variant="outlined" sx={{ p: 2, borderRadius: '10px', flex: 1, minWidth: 160 }}>
      <Typography variant="caption" color="text.secondary" sx={{ fontWeight: 700, letterSpacing: '.06em', textTransform: 'uppercase' }}>{titulo}</Typography>
      <Typography sx={{ fontSize: 34, fontWeight: 800, lineHeight: 1.1 }}>{valor}</Typography>
      {detalhe && <Typography variant="body2" color="text.secondary">{detalhe}</Typography>}
    </Paper>
  );
}

/** Uma barra inteira dividida pelas partes (cada cor uma parte) e, embaixo, cada parte com a quantidade e a porcentagem. */
function Divisao<K extends string>({ titulo, partes, total, nota }: { titulo: string; partes: Contagem<K>[]; total: number; nota: string }) {
  return (
    <Paper variant="outlined" sx={{ p: 2, borderRadius: '10px', flex: 1, minWidth: 300 }}>
      <Typography sx={{ fontWeight: 700, mb: 1.5 }}>{titulo}</Typography>
      <Box role="img" aria-label={partes.map((p) => `${p.rotulo}: ${p.total}`).join(', ')}
        sx={{ display: 'flex', height: 28, borderRadius: 1, overflow: 'hidden', bgcolor: 'action.hover' }}>
        {partes.filter((p) => p.total > 0).map((p) => (
          <Box key={p.chave} title={`${p.rotulo}: ${p.total} (${pct(p.total, total)}%)`} sx={{ width: `${(p.total / total) * 100}%`, bgcolor: p.cor }} />
        ))}
      </Box>
      <Stack spacing={1} sx={{ mt: 1.5 }}>
        {partes.map((p) => (
          <Stack key={p.chave} direction="row" spacing={1} alignItems="center">
            <Box sx={{ width: 12, height: 12, borderRadius: '3px', bgcolor: p.cor, flexShrink: 0 }} />
            <Typography variant="body2" sx={{ flex: 1 }}>{p.rotulo}</Typography>
            <Typography variant="body2" sx={{ fontWeight: 700, minWidth: 32, textAlign: 'right' }}>{p.total}</Typography>
            <Typography variant="body2" color="text.secondary" sx={{ minWidth: 44, textAlign: 'right' }}>{pct(p.total, total)}%</Typography>
          </Stack>
        ))}
      </Stack>
      <Typography variant="caption" color="text.secondary" sx={{ display: 'block', mt: 1.5 }}>{nota}</Typography>
    </Paper>
  );
}

/**
 * Análise Rápida (2026-12-21, pedido do responsável): as manutenções do mês das setas (as mesmas da Lista com Feitos),
 * quantas da Fábrica e quantas Terceirizadas, e Preventivas x Corretivas.
 */
export default function AnaliseRapida({ linhas, mes, hoje }: { linhas: Linha[]; mes: Mes; hoje: Dia }) {
  const a = analiseDoMes(linhas, mes, hoje);
  return (
    <Stack spacing={2}>
      <Stack direction="row" spacing={2} useFlexGap flexWrap="wrap">
        <Numero titulo={`Manutenções em ${tituloMes(mes)}`} valor={a.total} detalhe="Tarefas e manutenções do app que passaram pelo mês" />
        <Numero titulo="Abertas" valor={a.abertas} />
        <Numero titulo="Feitas" valor={a.feitas} />
      </Stack>
      {a.total === 0 ? (
        <Typography color="text.secondary">Nenhuma manutenção neste mês.</Typography>
      ) : (
        <Stack direction={{ xs: 'column', md: 'row' }} spacing={2}>
          <Divisao titulo="Fábrica x Terceirizado" partes={a.local} total={a.total}
            nota="Escolhido na tarefa. A manutenção aberta direto no app, e as tarefas sem a escolha, contam como Não informado." />
          <Divisao titulo="Preventivas x Corretivas" partes={a.tipo} total={a.total}
            nota="O tipo é o da manutenção do app. Tarefa que ainda não foi começada pelo mecânico conta como Sem tipo." />
        </Stack>
      )}
    </Stack>
  );
}
