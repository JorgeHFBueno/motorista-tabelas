import { useState } from 'react';
import {
  Alert, Autocomplete, Button, Checkbox, Chip, CircularProgress, Dialog, DialogActions, DialogContent, DialogTitle, FormControlLabel, MenuItem, Stack, Table,
  TableBody, TableCell, TableRow, TextField, Typography,
} from '@mui/material';
import { dataBr, reais } from './controleDominio';
import { documentoBr, quemCobra, type LinhaDda } from './ddaDominio';
import {
  STATUS, formInicial, formNotaInicial, linhasLidas, pedidoDaNota, pedidoDoForm, podeDarEntrada, podeLancar, problemaDaNota, problemaDoForm, roboGrava, roboSumido, textoDoCaminho, textoSemNota,
  type EntradaDaNota, type FormLancamento, type FormNota, type Lancador, type LancamentoErp, type RoboLancador, type SugestaoLancamento,
} from './ddaLancamento';
import { enviarPedido } from './ddaLancamentoDados';

// Lançar um boleto sem título no Elevor: pedir → o robô simula → conferir e aprovar → o robô grava. Com a NF-e no fiscal, o pedido é a
// entrada da nota (depois que a mercadoria chegou); sem nota, é um título avulso.
export default function LancarDialog({ b, sugestao, lancador, lancamento: l, robo, hoje, onClose }: {
  b: LinhaDda; sugestao: SugestaoLancamento; lancador: Lancador; lancamento: LancamentoErp | undefined; robo: RoboLancador | null; hoje: string; onClose: () => void;
}) {
  const porNota = podeDarEntrada(b, sugestao);
  const [form, setForm] = useState<FormLancamento>(() => formInicial(b, sugestao, l, lancador));
  const [formNota, setFormNota] = useState<FormNota>(() => formNotaInicial(sugestao, l, lancador));
  const [editando, setEditando] = useState(!l || l.status === 'cancelado');
  const [enviando, setEnviando] = useState(false);
  const [erro, setErro] = useState('');
  const [titulo, setTitulo] = useState('');
  const set = (f: Partial<FormLancamento>) => setForm((a) => ({ ...a, ...f }));
  const problema = porNota ? problemaDaNota(formNota, sugestao, lancador, hoje) : problemaDoForm(form, b, lancador);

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
      <DialogTitle>{porNota ? 'Dar entrada na nota' : 'Lançar no ERP'}</DialogTitle>
      <DialogContent>
        <Typography sx={{ fontWeight: 700 }}>{quemCobra(b)}</Typography>
        <Typography variant="body2" color="text.secondary">
          {documentoBr(b.fornecedor.documento)} · no ERP: {sugestao.fornecedor?.codigo} {sugestao.fornecedor?.nome}<br />
          {b.empresa} · {reais(b.valor)} · vence {dataBr(b.vencimento)}
        </Typography>
        {roboSumido(robo) && <Alert severity="info" sx={{ mt: 1.5 }}>O robô não passa por aqui há mais de 30 minutos. Ele trabalha de segunda a sexta, em horário comercial: o pedido fica na fila.</Alert>}
        {erro && <Alert severity="error" sx={{ mt: 1.5 }}>{erro}</Alert>}
        {editando && porNota && sugestao.entrada ? (
          <NotaForm nota={sugestao.entrada} form={formNota} lancador={lancador} hoje={hoje} vencimento={b.vencimento} onChange={(f) => setFormNota((a) => ({ ...a, ...f }))} />
        ) : editando ? (
          <Stack spacing={2} sx={{ mt: 2 }}>
            {sugestao.caminho === 'nota' && <Alert severity="warning">{textoDoCaminho(sugestao)}. Se a nota existir, dê entrada nela: o título avulso duplicaria a conta.</Alert>}
            {sugestao.notaServico && <Alert severity="info">Há a nota de serviço {sugestao.notaServico.numero} deste fornecedor. A equipe costuma lançar este fornecedor como título avulso: confira se ela já não está no ERP.</Alert>}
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
            <CentroCampos lancador={lancador} centro={form.centro} subcentro={form.subcentro} onChange={set} />
            <TextField size="small" label="Histórico" multiline value={form.historico} onChange={(e) => set({ historico: e.target.value })} slotProps={{ htmlInput: { maxLength: 200 } }}
              helperText={sugestao.modelo?.historico ? `Do último: ${sugestao.modelo.historico}` : undefined} />
            <FormControlLabel control={<Checkbox checked={form.semNota} onChange={(e) => set({ semNota: e.target.checked })} />} label={textoSemNota(sugestao)} />
          </Stack>
        ) : l && <Andamento l={l} robo={robo} titulo={titulo} onTitulo={setTitulo} />}
      </DialogContent>
      <DialogActions sx={{ flexWrap: 'wrap' }}>
        {editando && problema && <Typography variant="caption" color="text.secondary" sx={{ flex: 1, pl: 2 }}>{problema}</Typography>}
        {!editando && l && ['pedido', 'simulado', 'erro', 'aprovado'].includes(l.status) && <Button color="error" disabled={enviando} onClick={() => enviar({ acao: 'cancelar', boleto: b.id })}>Cancelar pedido</Button>}
        <Button onClick={onClose} disabled={enviando}>Fechar</Button>
        {!editando && l && (porNota || podeLancar(b, sugestao)) && ['pedido', 'simulado', 'erro', 'cancelado'].includes(l.status) && <Button disabled={enviando} onClick={() => { setForm(formInicial(b, sugestao, l, lancador)); setFormNota(formNotaInicial(sugestao, l, lancador)); setEditando(true); }}>Alterar</Button>}
        {editando && <Button variant="contained" disabled={enviando || Boolean(problema)} onClick={() => enviar({ acao: 'pedir', tipo: porNota ? 'nota' : 'titulo', boleto: b.id, dados: porNota ? pedidoDaNota(formNota, sugestao) : pedidoDoForm(form) })}>Pedir simulação</Button>}
        {!editando && l?.status === 'simulado' && <Button variant="contained" disabled={enviando || !roboGrava(robo, l.tipo)} onClick={() => enviar({ acao: 'aprovar', boleto: b.id, versao: l.versao })}>Aprovar e gravar no ERP</Button>}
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

function CentroCampos({ lancador, centro, subcentro, onChange }: { lancador: Lancador; centro: string; subcentro: string; onChange: (f: { centro?: string; subcentro: string }) => void }) {
  const c = lancador.centros.find((x) => x.codigo === centro);
  return (
    <>
      <TextField select size="small" label="Centro de custo" value={centro} onChange={(e) => onChange({ centro: e.target.value, subcentro: '' })}>
        {lancador.centros.map((x) => <MenuItem key={x.codigo} value={x.codigo}>{x.nome}</MenuItem>)}
      </TextField>
      {c && c.subcentros.length > 0 && (
        <Autocomplete size="small" options={c.subcentros} value={c.subcentros.find((s) => s.codigo === subcentro) ?? null} getOptionLabel={(s) => s.nome} getOptionKey={(s) => s.codigo}
          isOptionEqualToValue={(x, y) => x.codigo === y.codigo} onChange={(_, s) => onChange({ subcentro: s?.codigo ?? '' })} renderInput={(p) => <TextField {...p} label={`${c.nome}: obra, placa ou máquina`} />} />
      )}
    </>
  );
}

function NotaForm({ nota, form, lancador, hoje, vencimento, onChange }: {
  nota: EntradaDaNota; form: FormNota; lancador: Lancador; hoje: string; vencimento: string; onChange: (f: Partial<FormNota>) => void;
}) {
  const naturezas = lancador.naturezas ?? [];
  return (
    <Stack spacing={2} sx={{ mt: 2 }}>
      <div>
        <Typography variant="subtitle2">Nota {nota.numero} · {reais(nota.valor ?? 0)} · emitida em {dataBr(nota.emissao ?? '')}</Typography>
        <Table size="small"><TableBody>
          {nota.itens.map((i, n) => (
            <TableRow key={n}>
              <TableCell sx={{ pl: 0 }}>{i.descricao}<Typography variant="caption" color="text.secondary" display="block">produto {i.produto} no ERP</Typography></TableCell>
              <TableCell align="right" sx={{ whiteSpace: 'nowrap' }}>{i.quantidade.toLocaleString('pt-BR')} {i.unidade}</TableCell>
              <TableCell align="right" sx={{ pr: 0, whiteSpace: 'nowrap' }}>{reais(i.valor)}</TableCell>
            </TableRow>
          ))}
        </TableBody></Table>
        <Typography variant="body2" sx={{ mt: 1 }}>
          {nota.parcelas.length === 1 ? 'Uma parcela' : `${nota.parcelas.length} parcelas`}: {nota.parcelas.map((p) => `${dataBr(p.vencimento)}${p.vencimento === vencimento ? ' (este boleto)' : ''}, ${reais(p.valor)}`).join('; ')}
        </Typography>
      </div>
      <Autocomplete size="small" options={naturezas} value={naturezas.find((n) => n.codigo === form.natureza) ?? null} getOptionLabel={(n) => n.nome} getOptionKey={(n) => n.codigo}
        isOptionEqualToValue={(x, y) => x.codigo === y.codigo} onChange={(_, n) => onChange({ natureza: n?.codigo ?? '' })}
        renderInput={(p) => <TextField {...p} label="Natureza da operação" helperText={form.natureza && form.natureza === nota.natureza ? 'A mais usada com este fornecedor. Confira.' : undefined} />} />
      <CentroCampos lancador={lancador} centro={form.centro} subcentro={form.subcentro} onChange={onChange} />
      <TextField size="small" label="Dia em que a mercadoria chegou" type="date" value={form.dataEntrada} onChange={(e) => onChange({ dataEntrada: e.target.value })}
        slotProps={{ inputLabel: { shrink: true }, htmlInput: { max: hoje, min: nota.emissao ?? undefined } }} />
      <FormControlLabel control={<Checkbox checked={form.cargaChegou} onChange={(e) => onChange({ cargaChegou: e.target.checked })} />} label="A mercadoria chegou e foi conferida" />
    </Stack>
  );
}

function Andamento({ l, robo, titulo, onTitulo }: { l: LancamentoErp; robo: RoboLancador | null; titulo: string; onTitulo: (t: string) => void }) {
  const trabalhando = ['pedido', 'simulando', 'aprovado', 'gravando'].includes(l.status);
  return (
    <Stack spacing={1.5} sx={{ mt: 2 }}>
      <Stack direction="row" spacing={1} alignItems="center">
        <Chip color={STATUS[l.status].cor} label={`${STATUS[l.status].rotulo}${l.titulo ? ` · ${l.tipo === 'nota' ? 'nota' : 'título'} ${l.titulo}` : ''}`} />
        {trabalhando && <CircularProgress size={18} />}
      </Stack>
      <Typography variant="caption" color="text.secondary">Pedido por {l.pedidoPor || '—'}{l.aprovadoPor ? `, aprovado por ${l.aprovadoPor}` : ''}</Typography>
      {l.mensagem && <Alert severity={l.status === 'erro' || l.status === 'incerto' ? 'error' : l.status === 'gravado' ? 'warning' : 'info'}>{l.mensagem}</Alert>}
      {l.status === 'incerto' && (
        <>
          <Typography variant="body2">O robô não teve certeza se gravou e não vai tentar de novo. Procure {l.tipo === 'nota' ? 'a nota' : 'o título'} no ERP e diga o que encontrou.</Typography>
          <TextField size="small" label={l.tipo === 'nota' ? 'Código da nota, se estiver no ERP' : 'Código do título, se estiver no ERP'} value={titulo} onChange={(e) => onTitulo(e.target.value.replace(/\D/g, ''))} />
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
      {l.status === 'simulado' && (roboGrava(robo, l.tipo)
        ? <Alert severity="warning">Ao aprovar, o robô grava {l.tipo === 'nota' ? 'esta nota, com os títulos das parcelas,' : 'este título'} no ERP. Para desfazer, só excluindo lá.</Alert>
        : <Alert severity="info">O robô só simula {l.tipo === 'nota' ? 'a entrada de nota' : 'o título avulso'}: a gravação no ERP ainda não foi liberada.</Alert>)}
    </Stack>
  );
}
