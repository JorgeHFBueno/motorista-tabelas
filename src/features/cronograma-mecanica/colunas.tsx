// Colunas das grades do Cronograma Mecânica (Lista, Por veículo e Por status).
import { Box, Typography } from '@mui/material';
import { exibirDia, type Dia } from '../revisao/domain/registro';
import { CelulaTarefa, PilulaStatus, Prioridade, type Coluna } from './componentes';
import { diasAberta, type Grupo, type Linha, type StatusExibido } from './tarefasDominio';

const texto = (t: string) => <Typography variant="body2" noWrap title={t}>{t || '—'}</Typography>;
const dia = (d: Dia | null) => texto(d ? exibirDia(d) : '');

/** A Lista (Lista e Em aberto juntas, 2026-12-17): "Feita em" só com os feitos. Todas ordenam pelo título. */
export const colunasLista = (hoje: Dia, feitos: boolean): Coluna<Linha>[] => [
  { titulo: 'Código', ordem: 'codigo', largura: '112px', render: (l) => <Typography variant="body2" sx={{ fontWeight: 700, whiteSpace: 'nowrap' }}>{l.codigo || '—'}</Typography> },
  { titulo: 'Tarefa', ordem: 'tarefa', largura: 'minmax(260px, 3fr)', render: (l) => <CelulaTarefa l={l} /> },
  { titulo: 'Status', ordem: 'status', largura: 'minmax(150px, 1.2fr)', render: (l) => <PilulaStatus status={l.status} /> },
  { titulo: 'Prioridade', ordem: 'prioridade', largura: 'minmax(110px, 0.8fr)', render: (l) => <Prioridade p={l.prioridade} /> },
  { titulo: 'Mecânico', ordem: 'mecanico', largura: 'minmax(130px, 1fr)', render: (l) => texto(l.mecanicos.join(', ')) },
  { titulo: 'Data', ordem: 'data', largura: '100px', render: (l) => dia(l.dia) },
  {
    titulo: 'Aberta há', ordem: 'abertaHa', largura: '115px', centro: true, render: (l) => {
      if (!l.aberta) return texto('');
      const n = diasAberta(l, hoje);
      return <Typography variant="body2" title={`Desde ${exibirDia(l.desde)}`} sx={{ fontWeight: n > 30 ? 700 : 400, color: n > 30 ? 'error.main' : 'text.primary' }}>{n === 0 ? 'hoje' : `${n} ${n === 1 ? 'dia' : 'dias'}`}</Typography>;
    },
  },
  ...(feitos ? [{ titulo: 'Feita em', ordem: 'feitaEm' as const, largura: '105px', render: (l: Linha) => dia(l.concluidaEm) }] : []),
];

const numero = (n: number, destaque = false) => <Typography variant="body2" sx={{ fontWeight: destaque && n > 0 ? 700 : 400 }}>{n}</Typography>;

export const colunasGrupo = (titulo: string, status = false): Coluna<Grupo>[] => [
  {
    titulo, largura: 'minmax(240px, 3fr)', render: (g) => (status
      ? <PilulaStatus status={g.chave as StatusExibido} />
      : (
        <Box sx={{ minWidth: 0 }}>
          <Typography sx={{ fontSize: 13, fontWeight: 700 }} noWrap>{g.rotulo}</Typography>
          {g.detalhe && <Typography sx={{ fontSize: 12, color: 'text.secondary' }} noWrap>{g.detalhe}</Typography>}
        </Box>
      )),
  },
  { titulo: 'Abertas', largura: '110px', centro: true, render: (g) => numero(g.abertas, true) },
  { titulo: 'Feitas no mês', largura: '130px', centro: true, render: (g) => numero(g.feitasNoMes) },
  { titulo: 'Total', largura: '90px', centro: true, render: (g) => numero(g.total) },
];
