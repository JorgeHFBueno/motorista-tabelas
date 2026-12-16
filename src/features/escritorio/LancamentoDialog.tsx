import { useState } from 'react';
import {
  Alert, Autocomplete, Box, Button, Checkbox, Chip, Dialog, DialogActions, DialogContent, DialogTitle, FormControlLabel, InputAdornment,
  Stack, TextField, ToggleButton, ToggleButtonGroup, Typography,
} from '@mui/material';
import { usePessoaAtual } from '../portal-cliente/portalArquivos';
import { criarLancamentos, editarLancamento, excluirLancamentos, type Opcao } from './controleDados';
import {
  LIMITES, PAGO_NO, TIPOS, dataBr, esteEOsSeguintes, formVazio, hojeIso, lancamentoParaForm, tipoInfo, validarLancamento, vencimentosDaSerie,
  type Lancamento, type LancamentoForm, type PagoNo, type Repetir, type Tipo,
} from './controleDominio';

type Props = {
  lancamento: Lancamento | null;
  /** Vencimento sugerido ao criar (o dia escolhido no calendário). */
  vencimento?: string;
  lista: readonly Lancamento[];
  obras: Opcao[];
  mestres: Opcao[];
  podeEditar: boolean;
  onClose: () => void;
  onAviso: (m: string) => void;
};

/** Opção gravada que já não está na lista (obra finalizada, mestre removido) continua aparecendo pelo nome. */
function comGravada(opcoes: Opcao[], id: string, nome: string): Opcao[] {
  return id && !opcoes.some((o) => o.id === id) ? [{ id, nome: nome || id }, ...opcoes] : opcoes;
}

export default function LancamentoDialog({ lancamento, vencimento = '', lista, obras, mestres, podeEditar, onClose, onAviso }: Props) {
  const autor = usePessoaAtual();
  const [form, setForm] = useState<LancamentoForm>(() => (lancamento ? lancamentoParaForm(lancamento) : formVazio(vencimento)));
  const [ocupado, setOcupado] = useState(false);
  const [erro, setErro] = useState('');
  const [excluir, setExcluir] = useState(false);
  const set = <K extends keyof LancamentoForm>(campo: K, valor: LancamentoForm[K]) => setForm((f) => ({ ...f, [campo]: valor }));

  const opcoesObra = comGravada(obras, form.obraId, form.obraNome);
  const opcoesMestre = comGravada(mestres, form.mestreId, form.mestreNome);
  const obra = opcoesObra.find((o) => o.id === form.obraId) ?? null;
  const mestre = opcoesMestre.find((o) => o.id === form.mestreId) ?? null;
  const serie = lancamento ? esteEOsSeguintes(lista, lancamento) : [];
  const vencimentos = !lancamento && form.vezes > 0 && form.vencimento ? vencimentosDaSerie(form.vencimento, form.repetir, form.vezes) : [];

  async function executar(acao: () => Promise<unknown>, mensagem: string) {
    setOcupado(true);
    setErro('');
    try {
      await acao();
      onAviso(mensagem);
      onClose();
    } catch (err) {
      console.error('Erro ao gravar o lançamento do Controle', err);
      setErro('Não foi possível gravar. Tente novamente.');
      setOcupado(false);
    }
  }

  function salvar() {
    const problema = validarLancamento(form);
    if (problema) { setErro(problema); return; }
    if (!autor) return;
    if (lancamento) { void executar(() => editarLancamento(lancamento.id, form, autor), 'Lançamento salvo.'); return; }
    const n = form.vezes + 1;
    void executar(() => criarLancamentos(form, autor), n === 1 ? 'Lançamento registrado.' : `${n} lançamentos registrados.`);
  }

  return (
    <Dialog open onClose={ocupado ? undefined : onClose} fullWidth maxWidth="sm">
      <DialogTitle>
        {lancamento ? tipoInfo(lancamento.tipo).rotulo : 'Novo lançamento'}
        {lancamento?.serieId && (
          <Typography variant="body2" color="text.secondary">
            Repetição {lancamento.serieOrdem + 1} de {lista.filter((l) => l.serieId === lancamento.serieId).length}
          </Typography>
        )}
      </DialogTitle>
      <DialogContent dividers>
        <Stack spacing={2}>
          <Box>
            <Typography variant="caption" color="text.secondary" component="div" sx={{ mb: 0.5 }}>Tipo</Typography>
            <Stack direction="row" spacing={0.75} useFlexGap flexWrap="wrap">
              {(Object.keys(TIPOS) as Tipo[]).map((t) => {
                const on = form.tipo === t;
                return (
                  <Chip key={t} label={TIPOS[t].rotulo} disabled={!podeEditar} onClick={() => set('tipo', on ? '' : t)}
                    variant={on ? 'filled' : 'outlined'}
                    sx={on ? { bgcolor: TIPOS[t].cor, color: t === 'luz' ? '#1A1A1A' : '#FFFFFF', '&:hover': { bgcolor: TIPOS[t].cor } } : { borderColor: TIPOS[t].cor }} />
                );
              })}
            </Stack>
          </Box>
          <Autocomplete options={opcoesObra} value={obra} disabled={!podeEditar} getOptionLabel={(o) => o.nome} isOptionEqualToValue={(a, b) => a.id === b.id}
            onChange={(_, o) => setForm((f) => ({ ...f, obraId: o?.id ?? '', obraNome: o?.nome ?? '' }))}
            renderInput={(params) => <TextField {...params} label="Obra" />} />
          <Autocomplete options={opcoesMestre} value={mestre} disabled={!podeEditar} getOptionLabel={(o) => o.nome} isOptionEqualToValue={(a, b) => a.id === b.id}
            onChange={(_, o) => setForm((f) => ({ ...f, mestreId: o?.id ?? '', mestreNome: o?.nome ?? '' }))}
            renderInput={(params) => <TextField {...params} label="Mestre" />} />
          <TextField label="Descrição" value={form.descricao} onChange={(e) => set('descricao', e.target.value)} disabled={!podeEditar}
            placeholder="Ex.: casa da Rua X, conta da Corsan, marmitas da semana" multiline minRows={1} slotProps={{ htmlInput: { maxLength: LIMITES.descricao } }} />
          <Stack direction={{ xs: 'column', sm: 'row' }} spacing={2}>
            <TextField label="Valor" value={form.valor} onChange={(e) => set('valor', e.target.value)} disabled={!podeEditar} inputMode="decimal"
              slotProps={{ input: { startAdornment: <InputAdornment position="start">R$</InputAdornment> } }} sx={{ flex: 1 }} />
            <TextField label={vencimentos.length ? 'Vencimento do primeiro' : 'Vencimento'} type="date" value={form.vencimento}
              onChange={(e) => set('vencimento', e.target.value)} disabled={!podeEditar} sx={{ flex: 1 }} slotProps={{ inputLabel: { shrink: true } }} />
          </Stack>
          <Stack direction="row" spacing={2} alignItems="center" useFlexGap flexWrap="wrap">
            <FormControlLabel disabled={!podeEditar} label={vencimentos.length ? 'O primeiro já foi pago' : 'Pago'}
              control={<Checkbox checked={Boolean(form.pagoEm)}
                onChange={(e) => setForm((f) => ({ ...f, pagoEm: e.target.checked ? hojeIso() : '', pagoNo: e.target.checked ? f.pagoNo : '' }))} />} />
            {form.pagoEm && (
              <>
                <TextField label="Pago em" type="date" size="small" value={form.pagoEm} disabled={!podeEditar}
                  onChange={(e) => set('pagoEm', e.target.value || hojeIso())} slotProps={{ inputLabel: { shrink: true } }} />
                <ToggleButtonGroup size="small" exclusive value={form.pagoNo || null} disabled={!podeEditar} aria-label="Tipo do pagamento"
                  onChange={(_, p: PagoNo | null) => set('pagoNo', p ?? '')}>
                  {(Object.keys(PAGO_NO) as PagoNo[]).map((p) => <ToggleButton key={p} value={p}>{PAGO_NO[p]}</ToggleButton>)}
                </ToggleButtonGroup>
              </>
            )}
          </Stack>

          {!lancamento && podeEditar && (
            <Box sx={{ p: 1.5, borderRadius: 2, bgcolor: 'action.hover' }}>
              <Stack direction={{ xs: 'column', sm: 'row' }} spacing={1.5} alignItems={{ sm: 'center' }}>
                <Typography variant="body2" sx={{ fontWeight: 700 }}>Repetir por</Typography>
                <ToggleButtonGroup size="small" exclusive value={form.repetir} aria-label="Repetir por"
                  onChange={(_, r: Repetir | null) => { if (r) set('repetir', r); }}>
                  <ToggleButton value="mes">Mês</ToggleButton>
                  <ToggleButton value="semana">Semana</ToggleButton>
                </ToggleButtonGroup>
                <TextField label="Vezes" type="number" size="small" value={form.vezes} sx={{ width: 110 }}
                  onChange={(e) => set('vezes', Math.max(0, Math.min(LIMITES.vezes, Math.trunc(Number(e.target.value) || 0))))}
                  slotProps={{ htmlInput: { min: 0, max: LIMITES.vezes } }} />
              </Stack>
              <Typography variant="caption" color="text.secondary" component="div" sx={{ mt: 1 }}>
                {form.vezes === 0 ? '0 = um lançamento só.'
                  : !form.vencimento ? 'Informe o vencimento do primeiro para repetir.'
                    : `Cria ${vencimentos.length} lançamentos: ${vencimentos.slice(0, 4).map(dataBr).join(', ')}${vencimentos.length > 4 ? ` … ${dataBr(vencimentos[vencimentos.length - 1])}` : ''}. Cada um pode ser ajustado e pago separado.`}
              </Typography>
            </Box>
          )}

          {lancamento && (
            <Typography variant="caption" color="text.secondary">
              Registrado por {lancamento.criadoPor?.nome ?? '—'}
              {lancamento.atualizadoPor && lancamento.atualizadoPor.uid !== lancamento.criadoPor?.uid ? ` · alterado por ${lancamento.atualizadoPor.nome}` : ''}
            </Typography>
          )}
          {excluir && lancamento && (
            <Alert severity="warning" action={
              <Stack spacing={0.5} alignItems="flex-end">
                <Button color="error" size="small" disabled={ocupado}
                  onClick={() => void executar(() => excluirLancamentos([lancamento.id]), 'Lançamento excluído.')}>Só este</Button>
                {serie.length > 1 && (
                  <Button color="error" size="small" disabled={ocupado}
                    onClick={() => void executar(() => excluirLancamentos(serie.map((l) => l.id)), `${serie.length} lançamentos excluídos.`)}>
                    Este e os seguintes ({serie.length})
                  </Button>
                )}
              </Stack>
            }>Excluir? Não dá para desfazer.</Alert>
          )}
          {erro && <Alert severity="error">{erro}</Alert>}
        </Stack>
      </DialogContent>
      <DialogActions sx={{ justifyContent: 'space-between' }}>
        <Box>
          {lancamento && podeEditar && !excluir && <Button color="error" disabled={ocupado} onClick={() => setExcluir(true)}>Excluir</Button>}
        </Box>
        <Box>
          <Button onClick={onClose} disabled={ocupado}>{podeEditar ? 'Cancelar' : 'Fechar'}</Button>
          {podeEditar && (
            <Button variant="contained" onClick={salvar} disabled={ocupado || !autor} sx={{ ml: 1 }}>
              {lancamento ? 'Salvar' : vencimentos.length > 1 ? `Registrar ${vencimentos.length}` : 'Registrar'}
            </Button>
          )}
        </Box>
      </DialogActions>
    </Dialog>
  );
}
