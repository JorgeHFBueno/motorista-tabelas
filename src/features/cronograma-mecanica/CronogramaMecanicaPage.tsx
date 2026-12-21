import { useCallback, useEffect, useMemo, useState } from 'react';
import {
  Alert, Box, Button, Checkbox, Chip, Container, FormControlLabel, IconButton, InputAdornment, MenuItem, Snackbar, Stack, Tab, Tabs,
  TextField, Tooltip, Typography,
} from '@mui/material';
import AddIcon from '@mui/icons-material/Add';
import ChevronLeftRounded from '@mui/icons-material/ChevronLeftRounded';
import ChevronRightRounded from '@mui/icons-material/ChevronRightRounded';
import SearchIcon from '@mui/icons-material/Search';
import { useNavigate, useSearchParams } from 'react-router-dom';
import LoadingFallback from '../../components/LoadingFallback';
import { useAuth } from '../../contexts/AuthContext';
import { editaArea } from '../../services/credenciais';
import { listFuncionariosAtivos } from '../../services/funcionarios-selecao.service';
import { listVeiculosAtivos } from '../../services/veiculos.service';
import { usePessoaAtual } from '../portal-cliente/portalArquivos';
import type { RevisaoLida } from '../revisao/domain/documento';
import { CATEGORIAS } from '../revisao/domain/listas';
import { diaDe } from '../revisao/domain/registro';
import AnaliseRapida from './AnaliseRapida';
import TarefaDialog from './TarefaDialog';
import { colunasGrupo, colunasLista } from './colunas';
import { Calendario, Grade } from './componentes';
import { lerMes, mesDe, noMecanicoHoje, somarMes, tituloMes } from './cronogramaMecanicaDominio';
import { carregarCronograma, concluirPeloApp, criarTarefa, desligarManutencao, editarTarefa, excluirTarefa } from './tarefasDados';
import {
  PRIORIDADES, PRIORIDADE_IDS, SEM_FILTROS, STATUS_EXIBIDOS, filtrar, linhasDaLista, montarLinhas, ordenarLinhas, porStatus,
  porVeiculo, proximaOrdem, statusInfo, tarefasParaConcluir, tocaMes, type Filtros, type Linha, type Ordem, type PessoaRef, type Tarefa,
  type VeiculoRef,
} from './tarefasDominio';

type Aba = 'lista' | 'veiculo' | 'status' | 'calendario' | 'analise';
// Ordem pedida pelo responsável (2026-12-17); no mesmo dia, Lista e Em aberto viraram uma aba só; Análise Rápida em 2026-12-21.
const ABAS: [Aba, string][] = [['lista', 'Lista'], ['veiculo', 'Por veículo'], ['status', 'Por status'], ['calendario', 'Calendário'], ['analise', 'Análise Rápida']];
const lerAba = (v: string | null): Aba => (ABAS.some(([a]) => a === v) ? (v as Aba) : 'lista');

/** A janela aberta: uma tarefa (nova = null) ou nada. A manutenção sem tarefa abre a página da manutenção. */
type Aberta = { tarefa: Tarefa | null; manutencao: RevisaoLida | null } | null;

/**
 * Mecânica › Cronograma Mecânica (2026-12-17, segunda versão no mesmo dia): as tarefas da oficina (mecanica-tarefas, vindas
 * do quadro TAREFAS do Friday ou programadas aqui) com as manutenções do app (manutencoes-v2): a programada pode ser
 * começada pelo mecânico em /motorista/manutencao; a manutenção aberta sem tarefa entra como não programada. Abas Lista, Por
 * veículo, Por status e Calendário; lê as abertas e as do mês (aba e mês na URL). A Lista (Lista e Em aberto juntas, pedido
 * do responsável): por padrão só as abertas, da mais urgente e antiga, sem mês; "Feitos" mostra as feitas e liga o mês;
 * o título da coluna ordena. Área mecanica: 'editar' cria e corrige.
 */
export default function CronogramaMecanicaPage() {
  const navigate = useNavigate();
  const [searchParams, setSearchParams] = useSearchParams();
  const { authorizationProfile } = useAuth();
  const podeEditar = editaArea(authorizationProfile, 'mecanica');
  const autor = usePessoaAtual();
  const hoje = diaDe(new Date());
  const mes = lerMes(searchParams.get('mes')) ?? mesDe(hoje);
  const aba = lerAba(searchParams.get('aba'));

  const [dados, setDados] = useState<{ mes: string; tarefas: Tarefa[]; manutencoes: RevisaoLida[] } | null>(null);
  const [erro, setErro] = useState<string | null>(null);
  const [filtros, setFiltros] = useState<Filtros>(SEM_FILTROS);
  // Lista: feitos só com o mês (para não trazer muitos de uma vez); sem eles, o mês é opcional.
  const [feitos, setFeitos] = useState(false);
  const [soMes, setSoMes] = useState(false);
  const [ordem, setOrdem] = useState<Ordem>(null);
  const mesNaLista = feitos || soMes;
  const [aberta, setAberta] = useState<Aberta>(null);
  const [veiculos, setVeiculos] = useState<VeiculoRef[]>([]);
  const [mecanicos, setMecanicos] = useState<PessoaRef[]>([]);
  const [aviso, setAviso] = useState<string | null>(null);

  const carregar = useCallback(async (m: string) => {
    setErro(null);
    try {
      const r = await carregarCronograma(m);
      setDados({ mes: m, ...r });
    } catch (e) {
      console.error('Cronograma Mecânica: falha ao carregar', e);
      setErro('Não foi possível carregar o cronograma.');
    }
  }, []);
  useEffect(() => { void carregar(mes); }, [carregar, mes]);

  // Cadastros para a janela: veículos e máquinas ativos e quem tem a credencial Mecânico.
  useEffect(() => {
    listVeiculosAtivos()
      .then((lista) => setVeiculos(lista.map((v) => ({ id: v.id, categoria: v.categoria, identificador: v.identificador.trim(), nome: v.nome.trim() }))))
      .catch((e) => console.warn('Cronograma Mecânica: sem a lista de veículos', e));
    listFuncionariosAtivos()
      .then((lista) => setMecanicos(lista.filter((p) => p.areas?.mecanica != null).map((p) => ({ uid: p.uid, nome: p.nome.trim() }))
        .sort((a, b) => a.nome.localeCompare(b.nome, 'pt-BR'))))
      .catch((e) => console.warn('Cronograma Mecânica: sem a lista de mecânicos', e));
  }, []);

  const todas = useMemo(() => (dados ? montarLinhas(dados.tarefas, dados.manutencoes, hoje) : null), [dados, hoje]);
  const doMes = useMemo(() => (todas ? todas.filter((l) => tocaMes(l, mes, hoje)) : null), [todas, mes, hoje]);

  // A manutenção que o app fechou deixa a tarefa Feito no banco (quem edita grava; quem vê só enxerga Feito).
  useEffect(() => {
    if (!todas || !podeEditar || !autor) return;
    const lista = tarefasParaConcluir(todas);
    if (!lista.length) return;
    concluirPeloApp(lista, autor).catch((e) => console.warn('Cronograma Mecânica: não gravou as concluídas pelo app', e));
  }, [todas, podeEditar, autor]);

  const setParam = (chave: string, valor: string | null) => setSearchParams((prev) => {
    const p = new URLSearchParams(prev);
    if (valor) p.set(chave, valor); else p.delete(chave);
    return p;
  }, { replace: true });
  const irPara = (novo: string) => setParam('mes', novo === mesDe(hoje) ? null : novo);
  const irAba = (a: Aba) => setParam('aba', a === 'lista' ? null : a);

  const abrir = (l: Linha) => {
    if (l.tarefa) setAberta({ tarefa: l.tarefa, manutencao: l.manutencao });
    else if (l.manutencao) navigate(`/mecanica/manutencoes/${encodeURIComponent(l.manutencao.registro.id)}`);
  };
  /** Clique num grupo: a Lista, filtrada por ele. */
  // Os grupos contam o mês: a Lista abre filtrada pelo grupo, no mesmo mês (com os feitos, se o grupo é Feito).
  const abrirGrupo = (f: Partial<Filtros>) => {
    setFiltros({ ...SEM_FILTROS, ...f });
    setSoMes(true);
    if (f.status === 'feito') setFeitos(true);
    irAba('lista');
  };
  const mudarFeitos = (ligar: boolean) => {
    setFeitos(ligar);
    if (!ligar) {
      if (filtros.status === 'feito') setFiltros((atual) => ({ ...atual, status: '' }));
      if (ordem?.coluna === 'feitaEm') setOrdem(null);
    }
  };

  const depois = async (acao: () => Promise<unknown>, texto: string) => {
    await acao();
    setAviso(texto);
    await carregar(mes);
  };

  const noMecanico = useMemo(() => noMecanicoHoje(dados?.manutencoes ?? [], hoje), [dados, hoje]);
  const abertasTotal = todas?.filter((l) => l.aberta).length ?? 0;
  const set = (f: Partial<Filtros>) => setFiltros((atual) => ({ ...atual, ...f }));
  const daLista = useMemo(() => (todas ? linhasDaLista(todas, { feitos, mes: mesNaLista ? mes : null }, hoje) : []), [todas, feitos, mesNaLista, mes, hoje]);
  const veiculosDoFiltro = useMemo(() => {
    const m = new Map(daLista.filter((l) => l.veiculo).map((l) => [l.veiculo!.id, l.veiculo!]));
    return [...m.values()].sort((a, b) => a.identificador.localeCompare(b.identificador, 'pt-BR', { numeric: true }));
  }, [daLista]);
  const temFiltro = JSON.stringify(filtros) !== JSON.stringify(SEM_FILTROS);

  return (
    <Container maxWidth={false} sx={{ py: 3 }}>
      <Stack direction={{ xs: 'column', md: 'row' }} spacing={1} justifyContent="space-between" alignItems={{ md: 'center' }} sx={{ mb: 1 }}>
        <Typography variant="body2" color="text.secondary" sx={{ maxWidth: 820 }}>
          As tarefas da oficina e as manutenções do app. A tarefa programada aqui aparece para o mecânico na Manutenção, que a começa
          pelo app; a manutenção aberta direto no app entra como não programada.
        </Typography>
        {podeEditar && (
          <Button variant="contained" startIcon={<AddIcon />} onClick={() => setAberta({ tarefa: null, manutencao: null })} sx={{ flexShrink: 0 }}>
            Nova tarefa
          </Button>
        )}
      </Stack>

      <Stack direction={{ xs: 'column', md: 'row' }} spacing={1} alignItems={{ md: 'center' }} sx={{ borderBottom: 1, borderColor: 'divider', mb: 2 }}>
        <Tabs value={aba} onChange={(_, v: Aba) => irAba(v)} variant="scrollable" scrollButtons="auto" sx={{ flex: 1, minWidth: 0 }}>
          {ABAS.map(([v, rotulo]) => <Tab key={v} value={v} label={rotulo} />)}
        </Tabs>
        {/* Na Lista, o mês só aparece quando vale (Mês ou Feitos ligado). */}
        {(aba !== 'lista' || mesNaLista) && <Stack direction="row" spacing={0.5} alignItems="center" sx={{ pb: { xs: 1, md: 0 } }}>
          <IconButton size="small" aria-label="Mês anterior" onClick={() => irPara(somarMes(mes, -1))}><ChevronLeftRounded /></IconButton>
          <Typography sx={{ fontWeight: 700, minWidth: 150, textAlign: 'center', '&::first-letter': { textTransform: 'uppercase' } }}>{tituloMes(mes)}</Typography>
          <IconButton size="small" aria-label="Próximo mês" onClick={() => irPara(somarMes(mes, 1))}><ChevronRightRounded /></IconButton>
          {mes !== mesDe(hoje) && <Button size="small" onClick={() => irPara(mesDe(hoje))}>Hoje</Button>}
        </Stack>}
      </Stack>

      <Stack direction="row" spacing={1} useFlexGap flexWrap="wrap" sx={{ mb: 2 }}>
        <Chip size="small" color="warning" variant="outlined" label={`${noMecanico} no mecânico hoje`} />
        <Chip size="small" variant="outlined" label={`${abertasTotal} em aberto`} />
      </Stack>

      {erro && <Alert severity="error" sx={{ mb: 2 }} action={<Button color="inherit" size="small" onClick={() => void carregar(mes)}>Tentar de novo</Button>}>{erro}</Alert>}
      {!doMes || dados?.mes !== mes ? (erro ? null : <LoadingFallback />) : (
        <>
          {aba === 'lista' && (
            <>
              <Stack direction="row" spacing={2} alignItems="center" sx={{ mb: 1 }}>
                <FormControlLabel label="Feitos" control={<Checkbox size="small" checked={feitos} onChange={(e) => mudarFeitos(e.target.checked)} />} />
                <Tooltip title={feitos ? 'Com os feitos, o mês fica ligado' : 'Só as tarefas do mês escolhido nas setas'}>
                  <FormControlLabel label="Mês" control={<Checkbox size="small" checked={mesNaLista} disabled={feitos} onChange={(e) => setSoMes(e.target.checked)} />} />
                </Tooltip>
              </Stack>
              <Stack direction={{ xs: 'column', lg: 'row' }} spacing={1.5} sx={{ mb: 2 }} useFlexGap flexWrap="wrap">
                <TextField size="small" placeholder="Buscar tarefa, veículo ou mecânico" value={filtros.busca} onChange={(e) => set({ busca: e.target.value })}
                  sx={{ minWidth: 260, flex: 1 }} slotProps={{ input: { startAdornment: <InputAdornment position="start"><SearchIcon fontSize="small" /></InputAdornment> } }} />
                <TextField select size="small" label="Veículo" value={filtros.veiculoId} onChange={(e) => set({ veiculoId: e.target.value })} sx={{ minWidth: 170 }}>
                  <MenuItem value="">Todos</MenuItem>
                  {veiculosDoFiltro.map((v) => <MenuItem key={v.id} value={v.id}>{v.identificador}</MenuItem>)}
                </TextField>
                <TextField select size="small" label="Status" value={filtros.status} onChange={(e) => set({ status: e.target.value as Filtros['status'] })} sx={{ minWidth: 190 }}>
                  <MenuItem value="">Todos</MenuItem>
                  {STATUS_EXIBIDOS.filter((s) => feitos || s !== 'feito').map((s) => <MenuItem key={s} value={s}>{statusInfo(s).rotulo}</MenuItem>)}
                </TextField>
                <TextField select size="small" label="Prioridade" value={filtros.prioridade} onChange={(e) => set({ prioridade: e.target.value as Filtros['prioridade'] })} sx={{ minWidth: 130 }}>
                  <MenuItem value="">Todas</MenuItem>
                  {PRIORIDADE_IDS.map((p) => <MenuItem key={p} value={p}>{PRIORIDADES[p].rotulo}</MenuItem>)}
                </TextField>
                <TextField select size="small" label="Categoria" value={filtros.categoria} onChange={(e) => set({ categoria: e.target.value as Filtros['categoria'] })} sx={{ minWidth: 170 }}>
                  <MenuItem value="">Todas</MenuItem>
                  {CATEGORIAS.map((c) => <MenuItem key={c.id} value={c.id}>{c.titulo}</MenuItem>)}
                </TextField>
                <TextField select size="small" label="Origem" value={filtros.programada} onChange={(e) => set({ programada: e.target.value as Filtros['programada'] })} sx={{ minWidth: 170 }}>
                  <MenuItem value="todas">Todas</MenuItem>
                  <MenuItem value="programadas">Programadas</MenuItem>
                  <MenuItem value="nao_programadas">Não programadas</MenuItem>
                </TextField>
                {temFiltro && <Button onClick={() => setFiltros(SEM_FILTROS)}>Limpar</Button>}
              </Stack>
              <Grade colunas={colunasLista(hoje, feitos)} linhas={ordenarLinhas(filtrar(daLista, filtros), ordem, hoje)} chave={(l) => l.chave} onAbrir={abrir}
                ordem={ordem} onOrdenar={(c) => setOrdem((o) => proximaOrdem(o, c))}
                vazio={feitos ? 'Nada neste mês com estes filtros.' : mesNaLista ? 'Nenhuma tarefa aberta neste mês com estes filtros.' : 'Nenhuma tarefa aberta com estes filtros.'} />
            </>
          )}
          {aba === 'veiculo' && (
            <Grade colunas={colunasGrupo('Veículo ou máquina')} linhas={porVeiculo(doMes, mes)} chave={(g) => g.chave || 'sem'}
              onAbrir={(g) => abrirGrupo(g.chave ? { veiculoId: g.chave } : {})} vazio="Nada neste mês." />
          )}
          {aba === 'status' && (
            <Grade colunas={colunasGrupo('Status', true)} linhas={porStatus(doMes, mes)} chave={(g) => g.chave}
              onAbrir={(g) => abrirGrupo({ status: g.chave as Filtros['status'] })} vazio="Nada neste mês." />
          )}
          {aba === 'calendario' && <Box><Calendario linhas={doMes} mes={mes} hoje={hoje} onAbrir={abrir} /></Box>}
          {aba === 'analise' && <AnaliseRapida linhas={todas ?? []} mes={mes} hoje={hoje} />}
        </>
      )}

      {aberta && autor && (
        <TarefaDialog
          tarefa={aberta.tarefa}
          manutencao={aberta.manutencao}
          veiculos={veiculos}
          mecanicos={mecanicos}
          podeEditar={podeEditar}
          hoje={hoje}
          onFechar={() => setAberta(null)}
          onSalvar={(form) => depois(
            () => (aberta.tarefa ? editarTarefa(aberta.tarefa, form, autor, hoje) : criarTarefa(form, autor, hoje)),
            aberta.tarefa ? 'Tarefa salva.' : 'Tarefa criada.',
          )}
          onExcluir={() => depois(() => excluirTarefa(aberta.tarefa!.id), 'Tarefa excluída.')}
          onDesligar={() => depois(() => desligarManutencao(aberta.tarefa!.id, autor), 'A tarefa voltou a ser programada.')}
        />
      )}
      <Snackbar open={aviso != null} autoHideDuration={4000} onClose={() => setAviso(null)} message={aviso} anchorOrigin={{ vertical: 'bottom', horizontal: 'center' }} />
    </Container>
  );
}
