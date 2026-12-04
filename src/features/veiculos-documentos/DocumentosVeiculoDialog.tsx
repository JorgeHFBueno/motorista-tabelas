import { useEffect, useState } from 'react';
import {
  Alert,
  Box,
  Button,
  Checkbox,
  Chip,
  CircularProgress,
  Dialog,
  DialogActions,
  DialogContent,
  DialogTitle,
  FormControlLabel,
  List,
  ListItemButton,
  ListItemText,
  MenuItem,
  Stack,
  TextField,
  Typography,
} from '@mui/material';
import AddIcon from '@mui/icons-material/Add';
import { usePessoaAtual } from '../portal-cliente/portalArquivos';
import { criarDocumento, editarDocumento, excluirDocumento, ouvirDocumentos } from './documentosDados';
import {
  ESFERAS, LIMITES, TIPOS, dataBr, documentoParaForm, formVazio, moedaBr, situacaoDocumento, tituloDocumento, validarDocumento,
  type DocumentoForm, type DocumentoVeiculo, type TipoDocumento,
} from './documentosDominio';

// Janela "Documentos" do detalhe do veículo (2026-12-04; The Manuscript, 03_APLICACAO_WEB/04_FROTA_E_MANUTENCOES.md):
// a lista dos documentos do veículo com a situação de cada um e, para quem edita (mecanica ou logistica), registrar,
// corrigir e excluir. Lê veiculos-documentos só enquanto está aberta.
export default function DocumentosVeiculoDialog({ veiculoId, identificador, podeEditar, onClose }: {
  veiculoId: string; identificador: string; podeEditar: boolean; onClose: () => void;
}) {
  const [lista, setLista] = useState<DocumentoVeiculo[] | null>(null);
  const [erro, setErro] = useState<string | null>(null);
  // null = a lista; { documento: null } = novo; { documento } = abrir um.
  const [aberto, setAberto] = useState<{ documento: DocumentoVeiculo | null; tipo: TipoDocumento } | null>(null);

  useEffect(() => ouvirDocumentos(veiculoId, setLista, (err) => {
    console.error('Erro ao carregar os documentos do veículo', err);
    setErro('Não foi possível carregar os documentos.');
  }), [veiculoId]);

  if (aberto) {
    return (
      <FormDocumento veiculoId={veiculoId} identificador={identificador} documento={aberto.documento} tipo={aberto.tipo}
        podeEditar={podeEditar} onVoltar={() => setAberto(null)} />
    );
  }

  return (
    <Dialog open onClose={onClose} fullWidth maxWidth="sm">
      <DialogTitle>Documentos · {identificador}</DialogTitle>
      <DialogContent dividers sx={{ px: { xs: 1, sm: 2 } }}>
        {erro && <Alert severity="error">{erro}</Alert>}
        {!lista ? (
          !erro && <Box display="flex" justifyContent="center" py={4}><CircularProgress size={28} /></Box>
        ) : (
          TIPOS.map((tipo) => {
            const doTipo = lista.filter((d) => d.tipo === tipo.chave);
            return (
              <Box key={tipo.chave} sx={{ mb: 2 }}>
                <Stack direction="row" alignItems="center" justifyContent="space-between" sx={{ px: 1 }}>
                  <Typography variant="subtitle2" color="text.secondary">{tipo.rotulo}</Typography>
                  {podeEditar && (
                    <Button size="small" startIcon={<AddIcon />} onClick={() => setAberto({ documento: null, tipo: tipo.chave })}>Adicionar</Button>
                  )}
                </Stack>
                {doTipo.length ? (
                  <List dense disablePadding>
                    {doTipo.map((d) => <LinhaDocumento key={d.id} documento={d} onClick={() => setAberto({ documento: d, tipo: d.tipo })} />)}
                  </List>
                ) : (
                  <Typography variant="body2" color="text.disabled" sx={{ px: 1, py: 0.5 }}>Nenhum registrado.</Typography>
                )}
              </Box>
            );
          })
        )}
      </DialogContent>
      <DialogActions>
        <Button onClick={onClose}>Fechar</Button>
      </DialogActions>
    </Dialog>
  );
}

function LinhaDocumento({ documento: d, onClick }: { documento: DocumentoVeiculo; onClick: () => void }) {
  const situacao = situacaoDocumento(d);
  const detalhes = [
    d.vencimento ? `Vence em ${dataBr(d.vencimento)}` : null,
    d.tipo === 'ipva' && d.valorCentavos !== null ? moedaBr(d.valorCentavos) : null,
    d.tipo === 'ipva' && d.dataPagamento ? `Pago em ${dataBr(d.dataPagamento)}` : null,
  ].filter(Boolean).join(' · ');
  return (
    <ListItemButton onClick={onClick} sx={{ borderRadius: 1 }}>
      <ListItemText
        primary={tituloDocumento(d)}
        secondary={[detalhes, d.observacao].filter(Boolean).join(' — ') || undefined}
        slotProps={{ primary: { fontWeight: 600 }, secondary: { sx: { overflowWrap: 'anywhere' } } }}
      />
      <Stack direction="row" spacing={0.5} sx={{ ml: 1, flexShrink: 0 }} flexWrap="wrap" useFlexGap justifyContent="flex-end">
        {d.dataAConfirmar && <Chip size="small" color="warning" variant="outlined" label="A confirmar data" />}
        <Chip size="small" color={situacao.cor} label={situacao.rotulo} />
      </Stack>
    </ListItemButton>
  );
}

function FormDocumento({ veiculoId, identificador, documento, tipo, podeEditar, onVoltar }: {
  veiculoId: string; identificador: string; documento: DocumentoVeiculo | null; tipo: TipoDocumento; podeEditar: boolean; onVoltar: () => void;
}) {
  const autor = usePessoaAtual();
  const [form, setForm] = useState<DocumentoForm>(() => (documento ? documentoParaForm(documento) : formVazio(tipo)));
  const [ocupado, setOcupado] = useState(false);
  const [confirmarExclusao, setConfirmarExclusao] = useState(false);
  const [erro, setErro] = useState<string | null>(null);
  const set = <K extends keyof DocumentoForm>(campo: K, valor: DocumentoForm[K]) => setForm((f) => ({ ...f, [campo]: valor }));
  const rotuloTipo = TIPOS.find((t) => t.chave === form.tipo)?.rotulo ?? '';
  const data = { inputLabel: { shrink: true } } as const;

  async function executar(acao: () => Promise<unknown>) {
    setOcupado(true);
    setErro(null);
    try {
      await acao();
      onVoltar();
    } catch (err) {
      console.error('Erro ao gravar o documento do veículo', err);
      setErro('Não foi possível gravar. Tente novamente.');
      setOcupado(false);
    }
  }

  function salvar() {
    const problema = validarDocumento(form);
    if (problema) { setErro(problema); return; }
    if (!autor) return;
    void executar(() => (documento ? editarDocumento(documento.id, form, autor) : criarDocumento(veiculoId, form, autor)));
  }

  return (
    <Dialog open onClose={ocupado ? undefined : onVoltar} fullWidth maxWidth="sm">
      <DialogTitle>{documento ? tituloDocumento(documento) : `Novo · ${rotuloTipo}`} · {identificador}</DialogTitle>
      <DialogContent dividers>
        <Stack spacing={2}>
          {form.tipo === 'ipva' && (
            <Stack direction={{ xs: 'column', sm: 'row' }} spacing={2}>
              <TextField label="Ano" value={form.ano} onChange={(e) => set('ano', e.target.value.replace(/\D/g, '').slice(0, 4))} required
                disabled={!podeEditar} sx={{ maxWidth: { sm: 120 } }} slotProps={{ htmlInput: { inputMode: 'numeric' } }} />
              <TextField label="Valor (R$)" value={form.valor} onChange={(e) => set('valor', e.target.value)} disabled={!podeEditar}
                placeholder="1.234,56" slotProps={{ htmlInput: { inputMode: 'decimal' } }} />
              <TextField label="Pago em" type="date" value={form.dataPagamento} onChange={(e) => set('dataPagamento', e.target.value)}
                disabled={!podeEditar} slotProps={data} />
            </Stack>
          )}
          {form.tipo === 'aet' && (
            <Stack direction={{ xs: 'column', sm: 'row' }} spacing={2}>
              <TextField select label="Esfera" value={form.esfera} onChange={(e) => set('esfera', e.target.value as DocumentoForm['esfera'])}
                required disabled={!podeEditar} sx={{ minWidth: 160 }}>
                {ESFERAS.map((e) => <MenuItem key={e.chave} value={e.chave}>{e.rotulo}</MenuItem>)}
              </TextField>
              <TextField label="Implemento" value={form.implemento} onChange={(e) => set('implemento', e.target.value)} disabled={!podeEditar}
                fullWidth helperText="Placa ou descrição (ex.: Carreta extensiva IRI2453)" slotProps={{ htmlInput: { maxLength: LIMITES.implemento } }} />
            </Stack>
          )}
          <Stack direction={{ xs: 'column', sm: 'row' }} spacing={2} alignItems={{ sm: 'center' }}>
            <TextField label="Vencimento" type="date" value={form.vencimento} onChange={(e) => set('vencimento', e.target.value)}
              required={form.tipo === 'tacografo' || (form.tipo === 'aet' && !form.aguardandoAprovacao)} disabled={!podeEditar}
              sx={{ maxWidth: { sm: 200 } }} slotProps={data} />
            <FormControlLabel disabled={!podeEditar} label="A confirmar data"
              control={<Checkbox checked={form.dataAConfirmar} onChange={(e) => set('dataAConfirmar', e.target.checked)} />} />
            {form.tipo === 'aet' && (
              <FormControlLabel disabled={!podeEditar} label="Aguardando aprovação"
                control={<Checkbox checked={form.aguardandoAprovacao} onChange={(e) => set('aguardandoAprovacao', e.target.checked)} />} />
            )}
          </Stack>
          {form.tipo === 'tacografo' && form.dataAConfirmar && (
            <Typography variant="caption" color="text.secondary">
              Desmarque "A confirmar data" quando souber que a data é a do vencimento (e não a da última aferição).
            </Typography>
          )}
          <TextField label="Observação" value={form.observacao} onChange={(e) => set('observacao', e.target.value)} disabled={!podeEditar}
            multiline minRows={2} slotProps={{ htmlInput: { maxLength: LIMITES.observacao } }} />
          {documento && (
            <Typography variant="caption" color="text.secondary">
              Registrado por {documento.criadoPor?.nome ?? '—'}
              {documento.atualizadoPor && documento.atualizadoPor.uid !== documento.criadoPor?.uid ? ` · alterado por ${documento.atualizadoPor.nome}` : ''}
            </Typography>
          )}
          {confirmarExclusao && documento && (
            <Alert severity="warning" action={
              <Button color="error" size="small" disabled={ocupado} onClick={() => void executar(() => excluirDocumento(documento.id))}>Excluir</Button>
            }>Excluir este documento? Não dá para desfazer.</Alert>
          )}
          {erro && <Alert severity="error">{erro}</Alert>}
        </Stack>
      </DialogContent>
      <DialogActions sx={{ justifyContent: 'space-between' }}>
        <Box>
          {documento && podeEditar && !confirmarExclusao && (
            <Button color="error" disabled={ocupado} onClick={() => setConfirmarExclusao(true)}>Excluir</Button>
          )}
        </Box>
        <Box>
          <Button onClick={onVoltar} disabled={ocupado}>Voltar</Button>
          {podeEditar && <Button variant="contained" onClick={salvar} disabled={ocupado || !autor} sx={{ ml: 1 }}>{documento ? 'Salvar' : 'Registrar'}</Button>}
        </Box>
      </DialogActions>
    </Dialog>
  );
}
