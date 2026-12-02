import { Box, LinearProgress, Stack, Tooltip, Typography } from '@mui/material';
import type { LoteComPreFabricados } from './ListaLotes';
import { agruparPorTipo, progressoDasPecas, resumoEtapas, semProjeto, type PreFabricado } from './preFabricados';

/**
 * LOTEs → Todos no detalhe da obra (pedido do responsável, 2026-12-02): só o progresso de produção, uma barra por LOTE
 * e, abaixo, uma por tipo (Pilar, Viga…), pela média das etapas das peças (progressoDasPecas); as etapas no tooltip. O
 * resto (peças, PDFs, Sincronizar) fica na aba de cada LOTE.
 */
function Barra({ nome, itens, destaque = false }: { nome: string; itens: PreFabricado[]; destaque?: boolean }) {
  const { pecas, percentual } = progressoDasPecas(itens);
  const etapas = resumoEtapas(itens).map((e) => `${e.quantidade} ${e.rotulo}`);
  const faltaProjeto = semProjeto(itens);
  const detalhe = [...etapas, ...(faltaProjeto ? [`${faltaProjeto} sem projeto`] : [])].join(' · ');
  return (
    <Box sx={{ display: 'grid', gridTemplateColumns: { xs: '1fr auto', sm: '200px 1fr 130px' }, columnGap: 2, rowGap: 0.5, alignItems: 'center' }}>
      <Typography variant="body2" sx={{ fontWeight: destaque ? 700 : 500, overflowWrap: 'anywhere' }}>{nome}</Typography>
      <Tooltip title={detalhe || 'Sem peças'}>
        <LinearProgress
          variant="determinate"
          value={percentual}
          color={percentual >= 100 ? 'success' : 'primary'}
          aria-label={`Progresso de ${nome}: ${percentual}%`}
          sx={{ height: destaque ? 12 : 8, borderRadius: 6, gridColumn: { xs: '1 / -1', sm: 'auto' }, gridRow: { xs: 2, sm: 'auto' } }}
        />
      </Tooltip>
      <Typography variant="body2" color="text.secondary" sx={{ textAlign: 'right', whiteSpace: 'nowrap' }}>
        <Box component="span" sx={{ fontWeight: 700, color: 'text.primary' }}>{percentual}%</Box> · {pecas} {pecas === 1 ? 'peça' : 'peças'}
      </Typography>
    </Box>
  );
}

export default function ProgressoLotes({ lotes }: { lotes: LoteComPreFabricados[] }) {
  return (
    <Stack spacing={2}>
      {lotes.map((lote) => (
        <Box key={lote.chave} sx={{ border: 1, borderColor: 'divider', borderRadius: 2, p: 2 }}>
          {lote.itens === null ? (
            <>
              <Typography variant="body2" sx={{ fontWeight: 700 }}>{lote.nome}</Typography>
              <Typography variant="body2" color="text.secondary">{lote.aviso ?? 'Sem pré-fabricados.'}</Typography>
            </>
          ) : !lote.itens.length ? (
            <>
              <Typography variant="body2" sx={{ fontWeight: 700 }}>{lote.nome}</Typography>
              <Typography variant="body2" color="text.secondary">Sem pré-fabricados no Plannix.</Typography>
            </>
          ) : (
            <Stack spacing={1.25}>
              <Barra nome={lote.nome} itens={lote.itens} destaque />
              {agruparPorTipo(lote.itens).map((grupo) => <Barra key={grupo.nome} nome={grupo.nome} itens={grupo.itens} />)}
            </Stack>
          )}
        </Box>
      ))}
    </Stack>
  );
}
