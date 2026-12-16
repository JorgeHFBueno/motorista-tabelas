// Aba Rastreador de /mecanica/registros: uma linha por viagem (saiu da Fábrica e voltou), com a programação do
// Cronograma Logístico, a chegada na obra, o KM calibrado e onde a Saída/Chegada está em `atividades` (fase A.1: só a
// pronta é gravada; o resto aparece na aba Geral a completar). Quem edita a Mecânica atribui o motorista e busca uma placa no rastreador na hora.
import { useEffect, useMemo, useState } from 'react';
import { Accordion, AccordionDetails, AccordionSummary, Alert, Autocomplete, Box, Button, Chip, Dialog, DialogActions, DialogContent, DialogTitle, Stack, TextField, Typography } from '@mui/material';
import ExpandMoreIcon from '@mui/icons-material/ExpandMore';
import { DataGrid, type GridColDef } from '@mui/x-data-grid';
import { useAuth } from '../../contexts/AuthContext';
import { editaArea } from '../../services/credenciais';
import type { AtividadeComData, FiltrosAtividade } from '../../services/atividade-filtros';
import { listarMotoristas } from '../saida-chegada/data/atividadesFirestore';
import { atribuirMotorista, buscarNoRastreador } from './data/rastreadorFirestore';
import { filtrarViagens, registroProximo, veiculosSemSinal, type Falta, type RegistroViagem, type VeiculoRastreador, type ViagemRastreador } from './domain/viagem';
import type { DadosRastreador } from './useRastreador';

type Pessoa = { uid: string; nome: string };

const dataHora = new Intl.DateTimeFormat('pt-BR', { day: '2-digit', month: '2-digit', hour: '2-digit', minute: '2-digit' });
const km = new Intl.NumberFormat('pt-BR');
const fmtKm = (v: number | null | undefined) => (typeof v === 'number' ? km.format(v) : '—');
const duracao = (min: number) => `${Math.floor(min / 60)}h${String(min % 60).padStart(2, '0')}`;
/** KM do painel (calibrado) quando houver; senão, o hodômetro do rastreador, que não é o do painel. */
const kmTexto = (painel: number | null | undefined, rastreador: number | null) =>
  (typeof painel === 'number' ? `KM ${fmtKm(painel)}` : `hodômetro ${fmtKm(rastreador)} (sem calibração)`);

function Linhas({ principal, detalhe }: { principal: string; detalhe?: string | null }) {
  return (
    <Box sx={{ py: 0.5 }}>
      <Typography variant="body2">{principal}</Typography>
      {detalhe && <Typography variant="caption" color="text.secondary">{detalhe}</Typography>}
    </Box>
  );
}

function registroTexto(a: AtividadeComData | null, kmRastreador: number | null) {
  if (!a?.dataJS) return null;
  const dif = typeof a.km === 'number' && kmRastreador != null ? a.km - kmRastreador : null;
  return `${dataHora.format(a.dataJS)} · KM ${fmtKm(a.km)}${dif != null ? ` (dif. ${dif > 0 ? '+' : ''}${km.format(dif)})` : ''}`;
}

const NOMES_FALTA: Record<Falta, string> = { motorista: 'motorista', obra: 'obra', destino: 'local', motivo: 'motivo', km: 'KM', saida: 'a Saída' };

/** Onde a Saída/Chegada está em atividades, como a Function decidiu (o KM do App comparado ao calibrado). */
function estadoTexto(tipo: string, r: RegistroViagem, atividades: AtividadeComData[]) {
  if (r.estado === 'app') {
    const a = atividades.find((x) => x.id === r.atividadeId) ?? null;
    return `${tipo} pelo App${a ? ` ${registroTexto(a, r.km)}` : ''}`;
  }
  if (r.estado === 'rastreador') return `${tipo} gravada pelo rastreador`;
  if (r.estado === 'aguardando') return `${tipo} aguardando o App (30 min)`;
  return `${tipo} a completar: ${r.faltam.map((f) => NOMES_FALTA[f]).join(', ')}`;
}

const NOME_FONTE = { combustivel: 'abastecimento', atividade: 'Saída/Chegada informada' } as const;

function textoCalibracao(v: VeiculoRastreador) {
  const c = v.calibracao;
  if (!c) return 'ainda não calibrado';
  if (c.ajusteKm == null) return `sem KM: ${c.motivo ?? 'nenhum KM informado'}`;
  const base = c.amostras[0];
  const conferido = c.conferencia ? `; de ${dataHora.format(c.conferencia.de)} a ${dataHora.format(c.conferencia.ate)}, ${km.format(c.conferencia.kmPainel)} km no painel e ${km.format(c.conferencia.kmRastreador)} no rastreador` : '';
  return base
    ? `último KM informado: ${fmtKm(base.km)} (${NOME_FONTE[base.fonte]} de ${dataHora.format(base.data)}) + o que o rastreador andou desde então${conferido}`
    : 'sem KM informado';
}

export default function AbaRastreador({ filtros, atividades, dados }: { filtros: FiltrosAtividade; atividades: AtividadeComData[]; dados: DadosRastreador }) {
  const { currentUser, authorizationProfile } = useAuth();
  const podeEditar = editaArea(authorizationProfile, 'mecanica');
  const { viagens, veiculos } = dados;
  const [erro, setErro] = useState<string | null>(null);
  const [motoristas, setMotoristas] = useState<Pessoa[]>([]);
  const [atribuindo, setAtribuindo] = useState<ViagemRastreador | null>(null);
  const [escolhido, setEscolhido] = useState<Pessoa | null>(null);
  const [gravando, setGravando] = useState(false);
  const [placaBusca, setPlacaBusca] = useState<VeiculoRastreador | null>(null);
  const [buscando, setBuscando] = useState(false);
  const [resultadoBusca, setResultadoBusca] = useState<string | null>(null);

  useEffect(() => {
    if (!podeEditar) return;
    listarMotoristas().then(setMotoristas).catch(() => setMotoristas([]));
  }, [podeEditar]);

  const linhas = useMemo(() => filtrarViagens(viagens ?? [], filtros), [viagens, filtros]);
  const semSinal = useMemo(() => veiculosSemSinal(veiculos, new Date()), [veiculos]);

  const comRastreador = useMemo(
    () => veiculos.filter((v) => v.temRastreador).sort((a, b) => a.identificador.localeCompare(b.identificador, 'pt-BR')),
    [veiculos],
  );

  // Botão por placa: lê agora o histórico do veículo, sem esperar a rodada das 05:00 ou das 12:00.
  const buscar = async () => {
    if (!placaBusca) return;
    setBuscando(true);
    setResultadoBusca(null);
    try {
      const r = await buscarNoRastreador(placaBusca.id);
      setResultadoBusca(r.erros.length
        ? `${placaBusca.identificador}: ${r.erros.join('; ')}`
        : `${placaBusca.identificador} atualizado: ${r.viagensGravadas} viagem(ns) gravada(s), ${r.atividadesGravadas} Saída/Chegada gravada(s) em atividades, ${r.aCompletar} a completar.`);
    } catch (e) {
      setResultadoBusca(`Não foi possível buscar no rastreador: ${(e as Error).message}`);
    } finally {
      setBuscando(false);
    }
  };

  const salvar = async () => {
    if (!atribuindo || !escolhido || !currentUser) return;
    setGravando(true);
    try {
      await atribuirMotorista(atribuindo.id, escolhido, { uid: currentUser.uid, nome: authorizationProfile?.nome || currentUser.displayName || currentUser.email || currentUser.uid });
      setAtribuindo(null);
    } catch (e) {
      setErro(`Não foi possível atribuir o motorista: ${(e as Error).message}`);
    } finally {
      setGravando(false);
    }
  };

  const colunas: GridColDef<ViagemRastreador>[] = useMemo(() => [
    {
      field: 'saida', headerName: 'Saiu da Fábrica', width: 150,
      valueGetter: (_v, row) => row.saida.data.getTime(),
      renderCell: ({ row }) => <Linhas principal={dataHora.format(row.saida.data)} detalhe={kmTexto(row.registros.saida?.km, row.saida.km)} />,
    },
    {
      field: 'veiculo', headerName: 'Veículo', minWidth: 150, flex: 0.9,
      valueGetter: (_v, row) => row.placa,
      renderCell: ({ row }) => <Linhas principal={row.placa || '—'} detalhe={row.veiculoNome} />,
    },
    {
      field: 'chegada', headerName: 'Voltou à Fábrica', width: 150,
      valueGetter: (_v, row) => row.chegada?.data.getTime() ?? Number.MAX_SAFE_INTEGER,
      renderCell: ({ row }) => (row.chegada
        ? <Linhas principal={dataHora.format(row.chegada.data)} detalhe={kmTexto(row.registros.chegada?.km, row.chegada.km)} />
        : <Chip size="small" color="warning" variant="outlined" label="Em andamento" />),
    },
    {
      field: 'kmRodado', headerName: 'KM rodado', width: 105, align: 'right', headerAlign: 'right',
      renderCell: ({ row }) => <Linhas principal={fmtKm(row.kmRodado)} detalhe={row.maisLongeKm != null ? `até ${km.format(Math.round(row.maisLongeKm))} km` : null} />,
    },
    {
      field: 'obra', headerName: 'Programação e obra', minWidth: 240, flex: 1.6,
      valueGetter: (_v, row) => row.obras.join(', '),
      renderCell: ({ row }) => {
        if (!row.programacoes.length) {
          const p = row.paradaMaisLonga;
          return <Linhas principal="Sem programação" detalhe={p ? `Parou ${duracao(p.minutos)} em ${p.lat.toFixed(4)}, ${p.lng.toFixed(4)}` : null} />;
        }
        const v = row.visitaObra;
        return (
          <Linhas
            principal={row.programacoes.map((p) => [p.item, p.obra].filter(Boolean).join(' · ')).join(' | ')}
            detalhe={v ? `Na obra de ${dataHora.format(v.chegou)} a ${dataHora.format(v.saiu)} (${v.nome})` : 'Não confirmou a chegada na obra'}
          />
        );
      },
    },
    {
      field: 'motorista', headerName: 'Motorista', minWidth: 190, flex: 1.1,
      valueGetter: (_v, row) => row.motorista?.nome ?? '',
      renderCell: ({ row }) => (
        <Stack direction="row" spacing={1} alignItems="center" sx={{ py: 0.5 }}>
          <Linhas
            principal={row.motorista?.nome ?? (row.programacoes.length > 1 ? 'Mais de uma programação' : 'Sem motorista')}
            detalhe={row.motoristaOrigem === 'programacao' ? 'pelo Cronograma' : row.motoristaOrigem === 'manual' ? `atribuído${row.atribuidoPor ? ` por ${row.atribuidoPor}` : ''}` : null}
          />
          {podeEditar && (
            <Button size="small" onClick={() => { setAtribuindo(row); setEscolhido(row.motorista?.uid ? { uid: row.motorista.uid, nome: row.motorista.nome } : null); }}>
              {row.motorista ? 'Trocar' : 'Atribuir'}
            </Button>
          )}
        </Stack>
      ),
    },
    {
      field: 'registro', headerName: 'Em atividades', minWidth: 240, flex: 1.3, sortable: false,
      renderCell: ({ row }) => {
        const { saida, chegada } = row.registros;
        if (saida) {
          return (
            <Linhas
              principal={estadoTexto('Saída', saida, atividades)}
              detalhe={chegada ? estadoTexto('Chegada', chegada, atividades) : row.chegada ? null : 'Chegada quando voltar'}
            />
          );
        }
        // Viagens de antes da fase A.1 (ou fora dos últimos 15 dias): o registro do motorista mais perto, a até 4 h.
        const s = registroTexto(registroProximo(atividades, row.veiculoId, 'saida', row.saida.data), row.saida.km);
        const c = registroTexto(registroProximo(atividades, row.veiculoId, 'chegada', row.chegada?.data ?? null), row.chegada?.km ?? null);
        if (!s && !c) return <Typography variant="body2" color="text.secondary">Sem registro</Typography>;
        return <Linhas principal={s ? `Saída ${s}` : 'Saída sem registro'} detalhe={row.chegada ? (c ? `Chegada ${c}` : 'Chegada sem registro') : null} />;
      },
    },
  ], [atividades, podeEditar]);

  return (
    <Stack spacing={2}>
      <Alert severity="info">
        Uma linha por viagem lida do rastreador (Fulltrack) duas vezes por dia, às 05:00 e às 12:00, ou na hora pelo Buscar no rastreador: saiu do raio
        de 1 km da Fábrica e voltou a ele; chegada a 600 m da obra programada (Local da programação ou LOTE da obra). Sem registro do App, a Saída e a
        Chegada prontas (motorista, obra confirmada e KM pelo último KM informado) vão para a aba Geral; as outras aparecem lá a completar. Sem data inicial no filtro,
        mostra as viagens dos últimos 7 dias. Os filtros de Local e Tipo não se aplicam aqui.
      </Alert>
      {podeEditar && comRastreador.length > 0 && (
        <Stack direction={{ xs: 'column', sm: 'row' }} spacing={1} alignItems={{ xs: 'stretch', sm: 'center' }}>
          <Autocomplete
            size="small"
            sx={{ minWidth: 260 }}
            options={comRastreador}
            value={placaBusca}
            onChange={(_e, v) => { setPlacaBusca(v); setResultadoBusca(null); }}
            getOptionLabel={(v) => v.identificador}
            isOptionEqualToValue={(a, b) => a.id === b.id}
            noOptionsText="Nenhum veículo"
            renderInput={(params) => <TextField {...params} label="Placa" />}
          />
          <Button variant="outlined" onClick={buscar} disabled={!placaBusca || buscando}>
            {buscando ? 'Buscando…' : 'Buscar no rastreador'}
          </Button>
          {resultadoBusca && <Typography variant="body2" color="text.secondary">{resultadoBusca}</Typography>}
        </Stack>
      )}
      {veiculos.some((v) => v.temRastreador) && (
        <Accordion disableGutters variant="outlined">
          <AccordionSummary expandIcon={<ExpandMoreIcon />}>
            <Typography variant="body2">
              KM do painel: {veiculos.filter((v) => v.calibracao?.ajusteKm != null).length} de {veiculos.filter((v) => v.temRastreador).length} veículos com KM informado
            </Typography>
          </AccordionSummary>
          <AccordionDetails>
            <Typography variant="caption" color="text.secondary" component="p" mb={1}>
              O hodômetro do rastreador não é o do veículo: é só a soma do que o rastreador andou. O KM de cada saída e volta é o último KM informado
              (Saída/Chegada do App ou da WEB, completada, abastecimento), com o veículo na Fábrica ou a até 60 min da saída/volta, mais o que o
              rastreador andou desde ele. As 7 leituras mais recentes ficam guardadas, mesmo antigas: a base e a trava não expiram. Trava: se entre as duas leituras mais recentes (com 20 km ou mais de rastreador) o painel andou
              menos de 0,8 ou mais de 1,25 vez o rastreador (KM com a casa decimal, digitado errado), o veículo fica com o KM a completar. Recalculado a cada rodada.
            </Typography>
            <Stack spacing={1}>
              {veiculos.filter((v) => v.temRastreador).sort((a, b) => a.identificador.localeCompare(b.identificador, 'pt-BR')).map((v) => (
                <Box key={v.id}>
                  <Typography variant="body2"><strong>{v.identificador}</strong>: {textoCalibracao(v)}</Typography>
                  {v.calibracao?.amostras.map((a) => (
                    <Typography key={`${a.fonte}-${a.data.getTime()}`} variant="caption" color="text.secondary" component="div" sx={{ pl: 2 }}>
                      {dataHora.format(a.data)} · {NOME_FONTE[a.fonte]}: KM {fmtKm(a.km)}, hodômetro do rastreador {fmtKm(a.kmRastreador)}
                    </Typography>
                  ))}
                </Box>
              ))}
            </Stack>
          </AccordionDetails>
        </Accordion>
      )}
      {semSinal.length > 0 && (
        <Alert severity="warning">
          Sem rastreador ou sem sinal há mais de 3 dias (continuam com o registro manual): {semSinal.map((v) => v.identificador).join(', ')}.
        </Alert>
      )}
      {dados.erro && <Alert severity="error">{dados.erro}</Alert>}
      {erro && <Alert severity="error" onClose={() => setErro(null)}>{erro}</Alert>}
      <Box sx={{ height: 'calc(100vh - 320px)', minHeight: 500, width: '100%' }}>
        <DataGrid
          rows={linhas}
          columns={colunas}
          loading={viagens === null}
          getRowId={(row) => row.id}
          disableRowSelectionOnClick
          density="compact"
          getRowHeight={() => 'auto'}
          pageSizeOptions={[25, 50, 100]}
          initialState={{ pagination: { paginationModel: { pageSize: 100 } }, sorting: { sortModel: [{ field: 'saida', sort: 'desc' }] } }}
          localeText={{ noRowsLabel: 'Nenhuma viagem para os filtros selecionados.', noResultsOverlayLabel: 'Nenhuma viagem para os filtros selecionados.' }}
          sx={{ '& .MuiDataGrid-cell': { display: 'flex', alignItems: 'center', py: 0.75, whiteSpace: 'normal', wordBreak: 'break-word', lineHeight: 1.35 } }}
        />
      </Box>

      <Dialog open={atribuindo !== null} onClose={() => !gravando && setAtribuindo(null)} fullWidth maxWidth="xs">
        <DialogTitle>Motorista da viagem</DialogTitle>
        <DialogContent>
          {atribuindo && (
            <Typography variant="body2" color="text.secondary" mb={2}>
              {atribuindo.placa} · saída {dataHora.format(atribuindo.saida.data)}
            </Typography>
          )}
          <Autocomplete
            options={motoristas}
            value={escolhido}
            onChange={(_e, v) => setEscolhido(v)}
            getOptionLabel={(m) => m.nome}
            isOptionEqualToValue={(a, b) => a.uid === b.uid}
            noOptionsText="Nenhum motorista"
            renderInput={(params) => <TextField {...params} label="Motorista" autoFocus />}
          />
        </DialogContent>
        <DialogActions>
          <Button onClick={() => setAtribuindo(null)} disabled={gravando}>Cancelar</Button>
          <Button variant="contained" onClick={salvar} disabled={!escolhido || gravando}>Salvar</Button>
        </DialogActions>
      </Dialog>
    </Stack>
  );
}
