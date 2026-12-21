import { useCallback, useEffect, useState } from 'react';
import {
  Alert, Box, Button, Card, CardContent, Chip, CircularProgress, Dialog, DialogActions, DialogContent, DialogTitle, MenuItem,
  Snackbar, Stack, TextField, ToggleButton, ToggleButtonGroup, Typography,
} from '@mui/material';
import ShoppingCartOutlinedIcon from '@mui/icons-material/ShoppingCartOutlined';
import AssignmentOutlinedIcon from '@mui/icons-material/AssignmentOutlined';
import { useAuth } from '../../../contexts/AuthContext';
import { editaArea, veArea } from '../../../services/credenciais';
import {
  LISTA_PRIORIDADES, PRIORIDADES as PRIORIDADES_PEDIDO, STATUS as STATUS_PEDIDO, UNIDADES, agoraBrasilia, codigo, hojeBrasilia, novoPedido,
  type NovoPedido, type Pedido, type Prioridade,
} from '../../compras/pedidos/pedidosCompra';
import { criarPedido, pedidosDoChecklist } from '../../compras/pedidos/pedidosDados';
import { criarTarefa, tarefasDoChecklist } from '../../cronograma-mecanica/tarefasDados';
import {
  LOCAIS, LOCAL_IDS, PRIORIDADE_IDS, PRIORIDADES as PRIORIDADES_TAREFA, STATUS as STATUS_TAREFA, erroDoForm, textoCodigo,
  type LocalId, type PrioridadeId, type Tarefa, type TarefaForm,
} from '../../cronograma-mecanica/tarefasDominio';
import {
  erroDoAgendamento, ligacaoPedido, ligacaoTarefa, origemDaAvaria, pedidoDaAvaria, permissoesDasAvarias, tarefaDaAvaria,
  type Avaria, type ChecklistDasAvarias,
} from '../domain/avarias';

const online = () => typeof navigator === 'undefined' || navigator.onLine !== false;

/**
 * As avarias de um checklist, cada uma com "Abrir pedido de compra" (quem vê a área Compras) e "Agendar manutenção" (quem edita
 * a área Mecânica), já preenchidos (The Manuscript, 06_REGISTROS_E_CHECKLISTS.md#avarias-do-checklist). Mostra o que cada
 * avaria já virou. Usado ao fim do checklist e no detalhe do histórico. Sem internet, os botões ficam em cinza.
 */
export default function EncaminharAvarias({ checklist }: { checklist: ChecklistDasAvarias }) {
  const { currentUser, authorizationProfile } = useAuth();
  const eu = currentUser ? { uid: currentUser.uid, nome: authorizationProfile?.nome || currentUser.displayName || currentUser.email || '' } : null;
  const compras = veArea(authorizationProfile, 'compras');
  const permissoes = permissoesDasAvarias({ compras, editaMecanica: editaArea(authorizationProfile, 'mecanica'), online: online() });
  const [pedidos, setPedidos] = useState<Pedido[]>([]);
  const [tarefas, setTarefas] = useState<Tarefa[]>([]);
  const [pedidoDe, setPedidoDe] = useState<Avaria | null>(null);
  const [tarefaDe, setTarefaDe] = useState<Avaria | null>(null);
  const [aviso, setAviso] = useState<string | null>(null);
  const uid = eu?.uid;

  const carregar = useCallback(async () => {
    if (!uid || !online()) return;
    const [p, t] = await Promise.all([
      compras ? pedidosDoChecklist(uid, checklist.id).catch((e) => { console.warn('Avarias: sem os pedidos', e); return []; }) : [],
      tarefasDoChecklist(checklist.id).catch((e) => { console.warn('Avarias: sem as tarefas', e); return []; }),
    ]);
    setPedidos(p);
    setTarefas(t);
  }, [uid, compras, checklist.id]);
  useEffect(() => { void carregar(); }, [carregar]);

  if (checklist.avarias.length === 0) return null;
  const pedidosDa = (a: Avaria) => pedidos.filter((p) => p.checklist?.itemId === a.itemId);
  const tarefasDa = (a: Avaria) => tarefas.filter((t) => t.checklist?.itemId === a.itemId);

  return (
    <Stack spacing={1.5}>
      {checklist.avarias.map((a) => (
        <Card key={a.itemId} variant="outlined">
          <CardContent>
            <Typography fontWeight={700}>{a.titulo}</Typography>
            {a.observacao && <Typography variant="body2" color="text.secondary" sx={{ whiteSpace: 'pre-wrap' }}>{a.observacao}</Typography>}
            {(pedidosDa(a).length > 0 || tarefasDa(a).length > 0) && (
              <Stack direction="row" spacing={1} flexWrap="wrap" useFlexGap sx={{ mt: 1 }}>
                {pedidosDa(a).map((p) => <Chip key={p.id} size="small" icon={<ShoppingCartOutlinedIcon />} label={`${codigo(p)} · ${STATUS_PEDIDO[p.status].rotulo}`} />)}
                {tarefasDa(a).map((t) => <Chip key={t.id} size="small" icon={<AssignmentOutlinedIcon />} label={`${t.codigo ? `${textoCodigo(t.codigo)} · ` : ''}Manutenção agendada${t.data ? ` ${t.data.slice(8, 10)}/${t.data.slice(5, 7)}` : ''} · ${STATUS_TAREFA[t.status].rotulo}`} />)}
              </Stack>
            )}
            <Stack direction={{ xs: 'column', sm: 'row' }} spacing={1} sx={{ mt: 1.5 }}>
              <Button variant="contained" startIcon={<ShoppingCartOutlinedIcon />} disabled={permissoes.pedido != null || !eu} onClick={() => setPedidoDe(a)}>
                Abrir pedido de compra
              </Button>
              <Button variant="outlined" startIcon={<AssignmentOutlinedIcon />} disabled={permissoes.tarefa != null || !eu} onClick={() => setTarefaDe(a)}>
                Agendar manutenção
              </Button>
            </Stack>
            {[permissoes.pedido, permissoes.tarefa].filter((m, i, l): m is string => m != null && l.indexOf(m) === i).map((m) => (
              <Typography key={m} variant="caption" color="text.secondary" sx={{ display: 'block', mt: 0.5 }}>{m}</Typography>
            ))}
          </CardContent>
        </Card>
      ))}
      {pedidoDe && eu && (
        <PedidoDialog
          checklist={checklist}
          avaria={pedidoDe}
          onFechar={() => setPedidoDe(null)}
          onEnviar={async (n) => {
            const dados = novoPedido([], n, { id: eu.uid, nome: eu.nome }, agoraBrasilia(), ligacaoPedido(checklist, pedidoDe));
            if ('erro' in dados) throw new Error(dados.erro);
            const numero = await criarPedido(dados);
            setPedidoDe(null);
            setAviso(`Pedido ${codigo({ numero })} aberto. O Compras vê as fotos da avaria.`);
            void carregar();
          }}
        />
      )}
      {tarefaDe && eu && (
        <TarefaDialog
          inicial={tarefaDaAvaria(checklist, tarefaDe, eu, pedidosDa(tarefaDe).map(codigo), hojeBrasilia())}
          avaria={tarefaDe}
          onFechar={() => setTarefaDe(null)}
          onEnviar={async (form) => {
            await criarTarefa(form, eu, hojeBrasilia(), ligacaoTarefa(checklist, tarefaDe));
            setTarefaDe(null);
            setAviso('Manutenção agendada no Cronograma Mecânica.');
            void carregar();
          }}
        />
      )}
      <Snackbar open={aviso != null} autoHideDuration={5000} onClose={() => setAviso(null)} message={aviso} anchorOrigin={{ vertical: 'top', horizontal: 'center' }} />
    </Stack>
  );
}

function useEnvio<T>(onEnviar: (valor: T) => Promise<void>) {
  const [enviando, setEnviando] = useState(false);
  const [erro, setErro] = useState<string | null>(null);
  const enviar = async (valor: T) => {
    setEnviando(true);
    setErro(null);
    try {
      await onEnviar(valor);
    } catch (e) {
      console.error('Avarias: falha ao gravar', e);
      setErro(e instanceof Error && e.message && !e.message.includes('permission') ? e.message : 'Não foi possível gravar. Confira a internet e tente de novo.');
    } finally {
      setEnviando(false);
    }
  };
  return { enviando, erro, enviar };
}

function PedidoDialog({ checklist, avaria, onFechar, onEnviar }: {
  checklist: ChecklistDasAvarias; avaria: Avaria; onFechar: () => void; onEnviar: (n: NovoPedido) => Promise<void>;
}) {
  const [n, setN] = useState<NovoPedido>(() => pedidoDaAvaria(checklist, avaria, hojeBrasilia()));
  const { enviando, erro, enviar } = useEnvio(onEnviar);
  const muda = <K extends keyof NovoPedido>(k: K, v: NovoPedido[K]) => setN((x) => ({ ...x, [k]: v }));
  return (
    <Dialog open onClose={enviando ? undefined : onFechar} fullWidth maxWidth="sm">
      <DialogTitle>Pedido de compra</DialogTitle>
      <DialogContent>
        <Stack spacing={2} sx={{ pt: 1 }}>
          <Typography variant="body2" color="text.secondary">{origemDaAvaria(checklist, avaria)}. Confira o nome da peça e envie.</Typography>
          <TextField label="Peça ou item" value={n.item} onChange={(e) => muda('item', e.target.value)} autoFocus helperText="Ex.: Pneu 275/80 R22.5" />
          <Stack direction="row" spacing={1}>
            <TextField label="Quantidade" type="number" value={n.quantidade} onChange={(e) => muda('quantidade', Number(e.target.value))} sx={{ flex: 1 }} inputProps={{ min: 0, step: 'any' }} />
            <TextField select label="Unidade" value={n.unidade} onChange={(e) => muda('unidade', e.target.value)} sx={{ width: 120 }}>
              {UNIDADES.map((u) => <MenuItem key={u} value={u}>{u}</MenuItem>)}
            </TextField>
          </Stack>
          <TextField label="Onde vai usar" value={n.destino} onChange={(e) => muda('destino', e.target.value)} />
          <Stack direction="row" spacing={1}>
            <TextField select label="Prioridade" value={n.prioridadeSugerida} onChange={(e) => muda('prioridadeSugerida', e.target.value as Prioridade)} sx={{ flex: 1 }}>
              {LISTA_PRIORIDADES.map((p) => <MenuItem key={p} value={p}>{PRIORIDADES_PEDIDO[p].rotulo}</MenuItem>)}
            </TextField>
            <TextField label="Precisa até" type="date" value={n.precisaAte} onChange={(e) => muda('precisaAte', e.target.value)} sx={{ flex: 1 }} InputLabelProps={{ shrink: true }} />
          </Stack>
          <TextField label="Detalhes" value={n.detalhes} onChange={(e) => muda('detalhes', e.target.value)} multiline minRows={3} />
          {avaria.fotos.length > 0 && <Typography variant="caption" color="text.secondary">{avaria.fotos.length === 1 ? 'A foto da avaria vai junto.' : `As ${avaria.fotos.length} fotos da avaria vão junto.`}</Typography>}
          {erro && <Alert severity="error">{erro}</Alert>}
        </Stack>
      </DialogContent>
      <DialogActions>
        <Button onClick={onFechar} disabled={enviando}>Cancelar</Button>
        <Button variant="contained" onClick={() => void enviar(n)} disabled={enviando}>{enviando ? <CircularProgress size={20} color="inherit" /> : 'Enviar pedido'}</Button>
      </DialogActions>
    </Dialog>
  );
}

function TarefaDialog({ inicial, avaria, onFechar, onEnviar }: {
  inicial: TarefaForm; avaria: Avaria; onFechar: () => void; onEnviar: (f: TarefaForm) => Promise<void>;
}) {
  const [f, setF] = useState<TarefaForm>(inicial);
  const { enviando, erro, enviar } = useEnvio(async (form: TarefaForm) => {
    const problema = erroDoForm(form) ?? erroDoAgendamento(form, hojeBrasilia());
    if (problema) throw new Error(problema);
    await onEnviar(form);
  });
  return (
    <Dialog open onClose={enviando ? undefined : onFechar} fullWidth maxWidth="sm">
      <DialogTitle>Agendar manutenção: {avaria.titulo}</DialogTitle>
      <DialogContent>
        <Stack spacing={2} sx={{ pt: 1 }}>
          <TextField label="O que fazer" value={f.nome} onChange={(e) => setF((x) => ({ ...x, nome: e.target.value }))} multiline minRows={2} autoFocus />
          <TextField label="Data" type="date" value={f.data} onChange={(e) => setF((x) => ({ ...x, data: e.target.value }))}
            InputLabelProps={{ shrink: true }} inputProps={{ min: hojeBrasilia() }} helperText="Hoje ou um dia futuro" />
          <Box>
            <Typography variant="body2" color="text.secondary" sx={{ mb: 0.5 }}>Onde</Typography>
            <ToggleButtonGroup exclusive fullWidth color="primary" value={f.local} onChange={(_, v: LocalId | null) => v && setF((x) => ({ ...x, local: v }))}>
              {LOCAL_IDS.map((l) => <ToggleButton key={l} value={l}>{LOCAIS[l]}</ToggleButton>)}
            </ToggleButtonGroup>
          </Box>
          <TextField select label="Prioridade" value={f.prioridade ?? ''} onChange={(e) => setF((x) => ({ ...x, prioridade: e.target.value as PrioridadeId }))}>
            {PRIORIDADE_IDS.map((p) => <MenuItem key={p} value={p}>{PRIORIDADES_TAREFA[p].rotulo}</MenuItem>)}
          </TextField>
          <TextField label="Observação" value={f.observacao} onChange={(e) => setF((x) => ({ ...x, observacao: e.target.value }))} multiline minRows={2} />
          <Box>
            <Typography variant="caption" color="text.secondary">
              Fica com você, {STATUS_TAREFA[f.status].rotulo}{f.veiculo ? `, em ${f.veiculo.identificador}` : ''}. Aparece no Cronograma Mecânica e em Manutenção › Programadas.
            </Typography>
          </Box>
          {erro && <Alert severity="error">{erro}</Alert>}
        </Stack>
      </DialogContent>
      <DialogActions>
        <Button onClick={onFechar} disabled={enviando}>Cancelar</Button>
        <Button variant="contained" onClick={() => void enviar(f)} disabled={enviando}>{enviando ? <CircularProgress size={20} color="inherit" /> : 'Agendar'}</Button>
      </DialogActions>
    </Dialog>
  );
}
