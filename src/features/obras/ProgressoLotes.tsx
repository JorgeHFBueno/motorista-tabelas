import { useState } from 'react';
import { Box, LinearProgress, MenuItem, Stack, TextField, Tooltip, Typography } from '@mui/material';
import type { LoteComPreFabricados } from './ListaLotes';
import { agruparPorTipo, ETAPAS_PLANNIX, pecasAteEtapa, progressoDasPecas, resumoEtapas, semProjeto, type PreFabricado } from './preFabricados';

/**
 * LOTEs → Todos no detalhe da obra (pedido do responsável, 2026-12-02): só o progresso de produção, uma barra por LOTE
 * e, abaixo, uma por tipo (Pilar, Viga…), pela média das etapas das peças (progressoDasPecas); as etapas no tooltip. O
 * resto (peças, PDFs, Sincronizar) fica na aba de cada LOTE. Desde 2026-12-02, escolhe-se a etapa da porcentagem: a
 * média das etapas (o padrão) ou uma etapa, e aí a barra mostra as peças que já chegaram a ela ("62 de 176 peças").
 */
function Barra({ nome, itens, etapa, destaque = false }: { nome: string; itens: PreFabricado[]; etapa: string; destaque?: boolean }) {
  const ateEtapa = etapa ? pecasAteEtapa(itens, etapa) : null;
  const { pecas, percentual } = ateEtapa ?? progressoDasPecas(itens);
  const etapas = resumoEtapas(itens).map((e) => `${e.quantidade} ${e.rotulo}`);
  const faltaProjeto = semProjeto(itens);
  const detalhe = [...etapas, ...(faltaProjeto ? [`${faltaProjeto} sem projeto`] : [])].join(' · ');
  return (
    <Box sx={{ display: 'grid', gridTemplateColumns: { xs: '1fr auto', sm: '200px 1fr 170px' }, columnGap: 2, rowGap: 0.5, alignItems: 'center' }}>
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
        <Box component="span" sx={{ fontWeight: 700, color: 'text.primary' }}>{percentual}%</Box> · {ateEtapa ? `${ateEtapa.chegaram} de ` : ''}{pecas} {pecas === 1 ? 'peça' : 'peças'}
      </Typography>
    </Box>
  );
}

export default function ProgressoLotes({ lotes }: { lotes: LoteComPreFabricados[] }) {
  const [etapa, setEtapa] = useState(''); // '' = média das etapas
  return (
    <Stack spacing={2}>
      <TextField
        select
        size="small"
        label="Porcentagem"
        value={etapa}
        onChange={(event) => setEtapa(event.target.value)}
        sx={{ alignSelf: 'flex-end', minWidth: 240 }}
      >
        <MenuItem value="">Média das etapas</MenuItem>
        {ETAPAS_PLANNIX.map((item) => <MenuItem key={item.nome} value={item.nome}>Chegaram a {item.rotulo}</MenuItem>)}
      </TextField>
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
              <Barra nome={lote.nome} itens={lote.itens} etapa={etapa} destaque />
              {agruparPorTipo(lote.itens).map((grupo) => <Barra key={grupo.nome} nome={grupo.nome} itens={grupo.itens} etapa={etapa} />)}
            </Stack>
          )}
        </Box>
      ))}
    </Stack>
  );
}
