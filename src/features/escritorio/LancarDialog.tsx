import { useState } from 'react';
import {
  Alert, Autocomplete, Button, Checkbox, Chip, CircularProgress, Dialog, DialogActions, DialogContent, DialogTitle, FormControlLabel, MenuItem, Stack, Table,
  TableBody, TableCell, TableRow, TextField, Typography,
} from '@mui/material';
import { dataBr, reais } from './controleDominio';
import { documentoBr, quemCobra, type LinhaDda } from './ddaDominio';
import {
  STATUS, formInicial, linhasLidas, pedidoDoForm, problemaDoForm, roboSumido, textoDoCaminho, type FormLancamento, type Lancador, type LancamentoErp,
  type RoboLancador, type SugestaoLancamento,
} from './ddaLancamento';
import { enviarPedido } from './ddaLancamentoDados';

// Lançar um boleto sem título como título avulso no Elevor: pedir → o robô simula → conferir e aprovar → o robô grava.
export default function LancarDialog({ b, sugestao, lancador, lancamento: l, robo, onClose }: {
  b: LinhaDda; sugestao: SugestaoLancamento; lancador: Lancador; lancamento: LancamentoErp | undefined; robo: RoboLancador | null; onClose: () => void;
}) {
  const [form, setForm] = useState<FormLancamento>(() => formInicial(b, sugestao, l, lancador));
  const [editando, setEditando] = useState(!l || l.status === 'cancelado');
  const [enviando, setEnviando] = useState(false);
  const [erro, setErro] = useState('');
  const [titulo, setTitulo] = useState('');
  const set = (f: Partial<FormLancamento>) => setForm((a) => ({ ...a, ...f }));
  const problema = problemaDoForm(form, b, lancador);
  const centro = lancador.centros.find((c) => c.codigo === form.centro);

  const enviar = async (p: Parameters<typeof enviarPedido>[0]) => {
    setEnviando(true); setErro('');
    try { await enviarPedido(p); setEditando(false); } catch (e) {
      console.error('Erro no lançamento do DDA', e);
      const { code, message } = e as { code?: string; message?: string };
      setErro(code === 'functions/failed-precondition' && message ? message : 'Não foi possível enviar. Tente de novo.');
    } finally { setEnviando(false); }
  };

  return (
    <Dialog open onClose={enviando ? undefined : onClose} fullWidth maxWidth="sm">
      <DialogTitle>Lançar no ERP</DialogTitle>
      <DialogContent>
        <Typography sx={{ fontWeight: 700 }}>{quemCobra(b)}</Typography>
        <Typography variant="body2" color="text.secondary">
          {documentoBr(b.fornecedor.documento)} · no ERP: {sugestao.fornecedor?.codigo} {sugestao.fornecedor?.nome}<br />
          {b.empresa} · {reais(b.valor)} · vence {dataBr(b.vencimento)}
        </Typography>
        {roboSumido(robo) && <Alert severity="info" sx={{ mt: 1.5 }}>O robô não passa por aqui há mais de 30 minutos. Ele trabalha de segunda a sexta, em horário comercial: o pedido fica na fila.</Alert>}
        {erro && <Alert severity="error" sx={{ mt: 1.5 }}>{erro}</Alert>}
        {editando ? (
          <Stack spacing={2} sx={{ mt: 2 }}>
            {sugestao.caminho === 'nota' && <Alert severity="warning">{textoDoCaminho(sugestao)}. Se a nota existir, dê entrada nela: o título avulso duplicaria a conta.</Alert>}
            <Stack direction="row" spacing={1.5}>
              <TextField size="small" label="Número do documento" value={form.numero} onChange={(e) => set({ numero: e.target.value })} sx={{ flex: 2 }} slotProps={{ htmlInput: { maxLength: 20 } }} />
              <TextField size="small" label="Parcela" value={form.sequencia} onChange={(e) => set({ sequencia: e.target.value.replace(/\D/g, '') })} sx={{ flex: 1 }} slotProps={{ htmlInput: { maxLength: 3, inputMode: 'numeric' } }} />
            </Stack>
            <Stack direction="row" spacing={1.5}>
              <TextField size="small" label="Emissão" type="date" value={form.emissao} onChange={(e) => set({ emissao: e.target.value })} sx={{ flex: 1 }} slotProps={{ inputLabel: { shrink: true } }} />
              <TextField select size="small" label="Tipo" value={form.tipoDocumento} onChange={(e) => set({ tipoDocumento: e.target.value as 'DEP' | 'COM' })} sx={{ flex: 1 }}>
                <MenuItem value="DEP">Despesas gerais</MenuItem>
                <MenuItem value="COM">Compra de mercadorias</MenuItem>
              </TextField>
            </Stack>
            <Autocomplete size="small" options={lancador.planos} value={lancador.planos.find((p) => p.conta === form.plano) ?? null} getOptionLabel={(p) => `${p.nome} [${p.conta}]`}
              isOptionEqualToValue={(x, y) => x.conta === y.conta} getOptionKey={(p) => p.conta} onChange={(_, p) => set({ plano: p?.conta ?? '' })}
              renderInput={(p) => <TextField {...p} label="Plano de contas" helperText={sugestao.modelo?.conta && form.plano === sugestao.modelo.conta ? `O mesmo do título ${sugestao.modelo.titulo}. Confira.` : undefined} />} />
            <TextField select size="small" label="Centro de custo" value={form.centro} onChange={(e) => set({ centro: e.target.value, subcentro: '' })}>
              {lancador.centros.map((c) => <MenuItem key={c.codigo} value={c.codigo}>{c.nome}</MenuItem>)}
            </TextField>
            {centro && centro.subcentros.length > 0 && (
              <Autocomplete size="small" options={centro.subcentros} value={centro.subcentros.find((s) => s.codigo === form.subcentro) ?? null} getOptionLabel={(s) => s.nome} getOptionKey={(s) => s.codigo}
                isOptionEqualToValue={(x, y) => x.codigo === y.codigo} onChange={(_, s) => set({ subcentro: s?.codigo ?? '' })} renderInput={(p) => <TextField {...p} label={`${centro.nome}: obra, placa ou máquina`} />} />
            )}
            <TextField size="small" label="Histórico" multiline value={form.historico} onChange={(e) => set({ historico: e.target.value })} slotProps={{ htmlInput: { maxLength: 200 } }}
              helperText={sugestao.modelo?.historico ? `Do último: ${sugestao.modelo.historico}` : undefined} />
            <FormControlLabel control={<Checkbox checked={form.semNota} onChange={(e) => set({ semNota: e.target.checked })} />} label="Conferi: não há nota fiscal para este boleto" />
          </Stack>
        ) : l && <Andamento l={l} robo={robo} titulo={titulo} onTitulo={setTitulo} />}
      </DialogContent>
      <DialogActions sx={{ flexWrap: 'wrap' }}>
        {editando && problema && <Typography variant="caption" color="text.secondary" sx={{ flex: 1, pl: 2 }}>{problema}</Typography>}
        {!editando && l && ['pedido', 'simulado', 'erro', 'aprovado'].includes(l.status) && <Button color="error" disabled={enviando} onClick={() => enviar({ acao: 'cancelar', boleto: b.id })}>Cancelar pedido</Button>}
        <Button onClick={onClose} disabled={enviando}>Fechar</Button>
        {!editando && l && ['pedido', 'simulado', 'erro', 'cancelado'].includes(l.status) && <Button disabled={enviando} onClick={() => { setForm(formInicial(b, sugestao, l, lancador)); setEditando(true); }}>Alterar</Button>}
        {editando && <Button variant="contained" disabled={enviando || Boolean(problema)} onClick={() => enviar({ acao: 'pedir', boleto: b.id, dados: pedidoDoForm(form) })}>Pedir simulação</Button>}
        {!editando && l?.status === 'simulado' && <Button variant="contained" disabled={enviando || !robo?.grava} onClick={() => enviar({ acao: 'aprovar', boleto: b.id, versao: l.versao })}>Aprovar e gravar no ERP</Button>}
        {!editando && l?.status === 'incerto' && (
          <>
            <Button disabled={enviando || titulo !== ''} onClick={() => enviar({ acao: 'resolver', boleto: b.id, titulo: null })}>Não está no ERP</Button>
            <Button variant="contained" disabled={enviando || !/^\d+$/.test(titulo)} onClick={() => enviar({ acao: 'resolver', boleto: b.id, titulo })}>Está no ERP</Button>
          </>
        )}
      </DialogActions>
    </Dialog>
  );
}

function Andamento({ l, robo, titulo, onTitulo }: { l: LancamentoErp; robo: RoboLancador | null; titulo: string; onTitulo: (t: string) => void }) {
  const trabalhando = ['pedido', 'simulando', 'aprovado', 'gravando'].includes(l.status);
  return (
    <Stack spacing={1.5} sx={{ mt: 2 }}>
      <Stack direction="row" spacing={1} alignItems="center">
        <Chip color={STATUS[l.status].cor} label={`${STATUS[l.status].rotulo}${l.titulo ? ` · título ${l.titulo}` : ''}`} />
        {trabalhando && <CircularProgress size={18} />}
      </Stack>
      <Typography variant="caption" color="text.secondary">Pedido por {l.pedidoPor || '—'}{l.aprovadoPor ? `, aprovado por ${l.aprovadoPor}` : ''}</Typography>
      {l.mensagem && <Alert severity={l.status === 'erro' || l.status === 'incerto' ? 'error' : 'info'}>{l.mensagem}</Alert>}
      {l.status === 'incerto' && (
        <>
          <Typography variant="body2">O robô não teve certeza se gravou e não vai tentar de novo. Procure o título no ERP e diga o que encontrou.</Typography>
          <TextField size="small" label="Código do título, se estiver no ERP" value={titulo} onChange={(e) => onTitulo(e.target.value.replace(/\D/g, ''))} />
        </>
      )}
      {l.simulacao && l.status !== 'gravado' && (
        <>
          <Typography variant="body2">O robô preencheu a tela do ERP e leu de volta, sem gravar:</Typography>
          {l.simulacao.avisos.map((a) => <Alert key={a} severity="warning">{a}</Alert>)}
          <Table size="small"><TableBody>
            {linhasLidas(l.simulacao.lido).map(([r, v]) => <TableRow key={r}><TableCell sx={{ fontWeight: 700, width: 170 }}>{r}</TableCell><TableCell>{v}</TableCell></TableRow>)}
          </TableBody></Table>
        </>
      )}
      {l.status === 'simulado' && (robo?.grava
        ? <Alert severity="warning">Ao aprovar, o robô grava este título no ERP. Para desfazer, só excluindo lá.</Alert>
        : <Alert severity="info">O robô está só simulando: a gravação no ERP ainda não foi liberada.</Alert>)}
    </Stack>
  );
}
