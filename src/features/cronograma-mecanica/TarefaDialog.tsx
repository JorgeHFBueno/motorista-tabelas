import { useState } from 'react';
import {
  Alert, AppBar, Autocomplete, Box, Button, Chip, CircularProgress, Dialog, IconButton, Link as MuiLink, Stack, TextField,
  Toolbar, Typography, useMediaQuery, useTheme,
} from '@mui/material';
import CloseRoundedIcon from '@mui/icons-material/CloseRounded';
import { Link } from 'react-router-dom';
import type { RevisaoLida } from '../revisao/domain/documento';
import { CATEGORIAS } from '../revisao/domain/listas';
import { exibirDia, type Dia } from '../revisao/domain/registro';
import {
  LIMITES, LOCAIS, LOCAL_IDS, PRIORIDADES, PRIORIDADE_IDS, STATUS, STATUS_IDS, erroDoForm, formDaTarefa, formVazio, textoCodigo,
  veiculoTravado,
  type PessoaRef, type Tarefa, type TarefaForm, type VeiculoRef,
} from './tarefasDominio';

const dataHora = new Intl.DateTimeFormat('pt-BR', { day: '2-digit', month: '2-digit', year: 'numeric', hour: '2-digit', minute: '2-digit' });

/** Uma escolha em botões, como no Item da manutenção (clicar de novo no escolhido limpa, quando `limpa`). */
function Escolha<T extends string>({ titulo, opcoes, valor, onEscolher, desabilitado, limpa = true, cor }: {
  titulo: string; opcoes: readonly { id: T; rotulo: string }[]; valor: T | null; onEscolher: (v: T | null) => void;
  desabilitado: boolean; limpa?: boolean; cor?: (id: T) => string;
}) {
  return (
    <Box>
      <Typography variant="subtitle2" sx={{ mb: 1 }}>{titulo}</Typography>
      <Stack direction="row" useFlexGap sx={{ flexWrap: 'wrap', gap: 1 }}>
        {opcoes.map((o) => {
          const ativo = valor === o.id;
          return (
            <Chip key={o.id} label={o.rotulo} disabled={desabilitado && !ativo} variant={ativo ? 'filled' : 'outlined'}
              color={ativo && !cor ? 'primary' : 'default'}
              sx={ativo && cor ? { bgcolor: cor(o.id), color: '#fff', '&:hover': { bgcolor: cor(o.id) } } : undefined}
              onClick={desabilitado ? undefined : () => onEscolher(ativo && limpa ? null : o.id)} />
          );
        })}
      </Stack>
    </Box>
  );
}

const minutos = (s: { inicio: string; fim: string | null }) => (s.fim ? Math.max(0, (Date.parse(s.fim) - Date.parse(s.inicio)) / 60_000) : 0);
const horas = (min: number) => `${Math.floor(min / 60)}h${String(Math.round(min % 60)).padStart(2, '0')}`;

/**
 * Criar, corrigir ou ver uma tarefa. Quem só vê a área abre em leitura. A ligação com a manutenção vem do app; aqui só se
 * pode desfazê-la, quando o rascunho foi descartado num aparelho que não avisou.
 */
export default function TarefaDialog({ tarefa, manutencao, veiculos, mecanicos, podeEditar, hoje, onSalvar, onExcluir, onDesligar, onFechar }: {
  tarefa: Tarefa | null;
  manutencao: RevisaoLida | null;
  veiculos: VeiculoRef[];
  mecanicos: PessoaRef[];
  podeEditar: boolean;
  hoje: Dia;
  onSalvar: (form: TarefaForm) => Promise<void>;
  onExcluir: () => Promise<void>;
  onDesligar: () => Promise<void>;
  onFechar: () => void;
}) {
  const theme = useTheme();
  const telaCheia = useMediaQuery(theme.breakpoints.down('sm'));
  const [form, setForm] = useState<TarefaForm>(() => (tarefa ? formDaTarefa(tarefa) : formVazio()));
  const [salvando, setSalvando] = useState(false);
  const [erro, setErro] = useState<string | null>(null);
  const [confirmar, setConfirmar] = useState<'excluir' | 'desligar' | null>(null);
  // Travas (pedido do responsável, 2026-12-21): a feita (também a que o app já fechou) não muda nada; a começada não troca
  // o veículo. As Rules conferem as duas.
  const feita = tarefa?.status === 'feito' || manutencao?.registro.dataRetorno != null;
  const ler = !podeEditar || feita;
  const semTrocarVeiculo = !feita && veiculoTravado(tarefa);
  const set = (parte: Partial<TarefaForm>) => setForm((f) => ({ ...f, ...parte }));
  // Quem já está na tarefa (importada do Friday, por exemplo) continua na lista, mesmo sem a credencial.
  const pessoas = [...mecanicos, ...form.mecanicos.filter((m) => !mecanicos.some((x) => x.uid === m.uid))];

  const agir = async (acao: () => Promise<void>) => {
    setSalvando(true);
    setErro(null);
    try {
      await acao();
      onFechar();
    } catch (e) {
      console.error('Cronograma Mecânica: falha ao gravar a tarefa', e);
      setErro('Não foi possível gravar. Confira a conexão e tente de novo.');
      setSalvando(false);
    }
  };
  const salvar = () => {
    const problema = erroDoForm(form);
    if (problema) { setErro(problema); return; }
    void agir(() => onSalvar(form));
  };

  const sessoes = tarefa?.friday?.sessoes ?? [];
  const tempo = sessoes.reduce((t, s) => t + minutos(s), 0);

  return (
    <Dialog open onClose={salvando ? undefined : onFechar} fullScreen={telaCheia} fullWidth maxWidth="sm">
      <AppBar position="sticky" color="primary" elevation={0}>
        <Toolbar>
          <IconButton edge="start" color="inherit" aria-label="Fechar" onClick={onFechar} disabled={salvando}><CloseRoundedIcon /></IconButton>
          <Typography variant="h6" sx={{ flex: 1, ml: 1 }}>{tarefa ? `Tarefa${tarefa.codigo ? ` ${textoCodigo(tarefa.codigo)}` : ''}` : 'Nova tarefa'}</Typography>
        </Toolbar>
      </AppBar>
      <Stack spacing={2.5} sx={{ p: 2 }}>
        {feita && podeEditar && <Alert severity="info">Tarefa feita: nenhum campo pode mais ser alterado.</Alert>}
        <Autocomplete
          options={veiculos}
          value={form.veiculo}
          disabled={ler || semTrocarVeiculo}
          groupBy={(v) => (v.categoria === 'EXTRA' ? 'Máquinas' : 'Veículos')}
          onChange={(_, v) => set({ veiculo: v })}
          getOptionLabel={(v) => `${v.identificador} — ${v.nome}`}
          isOptionEqualToValue={(a, b) => a.id === b.id}
          noOptionsText="Nenhum veículo ou máquina encontrado"
          renderInput={(params) => (
            <TextField {...params} label="Veículo ou máquina"
              helperText={semTrocarVeiculo ? 'Começada pelo mecânico: o veículo não pode mais ser trocado.' : undefined} />
          )}
        />
        <TextField label="O que fazer" value={form.nome} disabled={ler} onChange={(e) => set({ nome: e.target.value })}
          placeholder="Ex.: baixar câmbio e revisar" multiline slotProps={{ htmlInput: { maxLength: LIMITES.nome } }} />
        <Escolha titulo="Categoria" opcoes={CATEGORIAS.map((c) => ({ id: c.id, rotulo: c.titulo }))} valor={form.categoria}
          desabilitado={ler} onEscolher={(categoria) => set({ categoria })} />
        <Escolha titulo="Prioridade" opcoes={PRIORIDADE_IDS.map((id) => ({ id, rotulo: PRIORIDADES[id].rotulo }))} valor={form.prioridade}
          desabilitado={ler} onEscolher={(prioridade) => set({ prioridade })} cor={(id) => PRIORIDADES[id].cor} />
        <Escolha titulo="Status" opcoes={STATUS_IDS.map((id) => ({ id, rotulo: STATUS[id].rotulo }))} valor={form.status} limpa={false}
          desabilitado={ler} onEscolher={(status) => status && set({ status })} cor={(id) => STATUS[id].cor} />
        {!feita && podeEditar && form.status === 'feito' && (
          <Typography variant="body2" color="warning.main" sx={{ mt: -1.5 }}>Depois de salva como Feito, a tarefa não pode mais ser alterada.</Typography>
        )}
        <Escolha titulo="Onde" opcoes={LOCAL_IDS.map((id) => ({ id, rotulo: LOCAIS[id] }))} valor={form.local} limpa={false}
          desabilitado={ler} onEscolher={(local) => local && set({ local })} />
        <Box>
          <Typography variant="subtitle2" sx={{ mb: 1 }}>Mecânico</Typography>
          {pessoas.length === 0 && <Typography variant="body2" color="text.secondary">Ninguém com a credencial Mecânico.</Typography>}
          <Stack direction="row" useFlexGap sx={{ flexWrap: 'wrap', gap: 1 }}>
            {pessoas.map((p) => {
              const ativo = form.mecanicos.some((m) => m.uid === p.uid);
              return (
                <Chip key={p.uid} label={p.nome} variant={ativo ? 'filled' : 'outlined'} color={ativo ? 'primary' : 'default'} disabled={ler && !ativo}
                  onClick={ler ? undefined : () => set({ mecanicos: ativo ? form.mecanicos.filter((m) => m.uid !== p.uid) : [...form.mecanicos, p] })} />
              );
            })}
          </Stack>
        </Box>
        <TextField type="date" label="Data (opcional)" value={form.data} disabled={ler} onChange={(e) => set({ data: e.target.value })}
          slotProps={{ inputLabel: { shrink: true } }} sx={{ maxWidth: 220 }} />
        <TextField label="Observação (opcional)" value={form.observacao} disabled={ler} onChange={(e) => set({ observacao: e.target.value })}
          multiline minRows={2} slotProps={{ htmlInput: { maxLength: LIMITES.observacao } }} />

        {tarefa?.manutencaoId && (
          <Alert severity={manutencao ? 'info' : 'warning'}
            action={podeEditar && !feita && !manutencao ? <Button color="inherit" size="small" onClick={() => setConfirmar('desligar')}>Desfazer</Button> : undefined}>
            {manutencao ? (
              <>
                Manutenção {manutencao.registro.dataRetorno ? `fechada (voltou em ${exibirDia(manutencao.registro.dataRetorno)})` : 'aberta'}
                {manutencao.criadoPorNome ? `, por ${manutencao.criadoPorNome}` : ''}.{' '}
                <MuiLink component={Link} to={`/mecanica/manutencoes/${encodeURIComponent(manutencao.registro.id)}`}>Abrir a manutenção</MuiLink>
              </>
            ) : (
              <>Começada no app{tarefa.comecadaPor ? ` por ${tarefa.comecadaPor.nome}` : ''}{tarefa.comecadaEm ? ` em ${dataHora.format(tarefa.comecadaEm)}` : ''}, ainda não enviada pelo aparelho.</>
            )}
          </Alert>
        )}
        {tarefa?.friday && (
          <Typography variant="body2" color="text.secondary">
            Veio do quadro TAREFAS do Friday{tarefa.friday.pessoas.length ? `; pessoas: ${tarefa.friday.pessoas.join(', ')}` : ''}
            {sessoes.length ? `; tempo registrado: ${horas(tempo)} em ${sessoes.length} ${sessoes.length === 1 ? 'sessão' : 'sessões'}` : ''}.
          </Typography>
        )}
        {tarefa?.checklist && (
          <Typography variant="body2" color="text.secondary">
            Aberta pela avaria do checklist ({tarefa.checklist.item}).{' '}
            <Link to={`/mecanica/checklists/${encodeURIComponent(tarefa.checklist.id)}`}>Ver o checklist</Link>
          </Typography>
        )}
        {tarefa?.criadoPor && (
          <Typography variant="caption" color="text.secondary">
            Criada por {tarefa.criadoPor.nome}{tarefa.criadoEm ? ` em ${dataHora.format(tarefa.criadoEm)}` : ''}
            {tarefa.atualizadoPor ? `; última alteração por ${tarefa.atualizadoPor.nome}` : ''}.
          </Typography>
        )}

        {erro && <Alert severity="error">{erro}</Alert>}
        {confirmar && (
          <Alert severity="warning" action={(
            <Stack direction="row" spacing={1}>
              <Button color="inherit" size="small" onClick={() => setConfirmar(null)}>Não</Button>
              <Button color="inherit" size="small" disabled={salvando} onClick={() => void agir(confirmar === 'excluir' ? onExcluir : onDesligar)}>Sim</Button>
            </Stack>
          )}>
            {confirmar === 'excluir' ? 'Excluir esta tarefa?' : 'A tarefa volta a ser programada e pode ser começada de novo pelo app. Continuar?'}
          </Alert>
        )}
        {podeEditar && !feita ? (
          <Stack direction="row" spacing={1} justifyContent="space-between">
            {tarefa && !tarefa.manutencaoId
              ? <Button color="error" disabled={salvando} onClick={() => setConfirmar('excluir')}>Excluir</Button>
              : <span />}
            <Button variant="contained" size="large" disabled={salvando} onClick={salvar} sx={{ minHeight: 48, fontWeight: 700, minWidth: 140 }}>
              {salvando ? <CircularProgress size={22} color="inherit" /> : 'Salvar'}
            </Button>
          </Stack>
        ) : (
          <Button variant="outlined" onClick={onFechar}>Fechar</Button>
        )}
        {!tarefa && podeEditar && (
          <Typography variant="caption" color="text.secondary">
            Com veículo, a tarefa aparece em Programadas na Manutenção do mecânico (/motorista/manutencao), que pode começá-la.
            {form.status === 'feito' ? ` Feita hoje (${exibirDia(hoje)}).` : ''}
          </Typography>
        )}
      </Stack>
    </Dialog>
  );
}
