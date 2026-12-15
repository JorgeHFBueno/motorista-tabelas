import { Alert, Autocomplete, Button, InputAdornment, Stack, TextField, Typography } from '@mui/material';
import {
  LIMITES, PROXIMAS, STATUS_EXTERNA, avancarEtapa, hojeIso, percentualDoNovo, terminada, valorDoCampo, voltarEtapa,
  type ExternaForm, type StatusExterna,
} from './manutencoesDominio';
import StatusExternaChip from './StatusExternaChip';

const ACAO: Record<StatusExterna, string> = { aguardando: '', enviado: 'Enviar', reparado: 'Devolvido', lixo: 'Descartar' };

/** A etapa da manutenção externa: em que pé está e os botões da próxima. Só muda o formulário; quem grava é o botão da janela. */
export function EtapaExterna({ externa, gravada, podeEditar, onChange }: {
  externa: ExternaForm; gravada: StatusExterna | null; podeEditar: boolean; onChange: (e: ExternaForm) => void;
}) {
  const mudou = externa.status !== (gravada ?? 'aguardando');
  return (
    <Stack spacing={1}>
      <Stack direction="row" spacing={1} alignItems="center" useFlexGap flexWrap="wrap">
        <StatusExternaChip status={externa.status} />
        {podeEditar && PROXIMAS[externa.status].map((s) => (
          <Button key={s} size="small" variant="outlined" color={s === 'lixo' ? 'error' : 'primary'} onClick={() => onChange(avancarEtapa(externa, s))}>{ACAO[s]}</Button>
        ))}
        {podeEditar && externa.status !== 'aguardando' && <Button size="small" onClick={() => onChange(voltarEtapa(externa))}>Voltar etapa</Button>}
      </Stack>
      {mudou && <Alert severity="info">Preencha a etapa e salve: o item passa para “{STATUS_EXTERNA[externa.status]}”.</Alert>}
    </Stack>
  );
}

const CampoData = ({ label, value, disabled, required, onChange }: {
  label: string; value: string; disabled: boolean; required?: boolean; onChange: (v: string) => void;
}) => (
  <TextField label={label} type="date" value={value} onChange={(e) => onChange(e.target.value)} disabled={disabled} required={required} fullWidth
    slotProps={{ inputLabel: { shrink: true }, htmlInput: { max: hojeIso() } }} />
);

const CampoValor = ({ label, value, disabled, helperText, onChange }: {
  label: string; value: string; disabled: boolean; helperText?: string; onChange: (v: string) => void;
}) => (
  <TextField label={label} value={value} onChange={(e) => onChange(e.target.value)} disabled={disabled} helperText={helperText} fullWidth
    slotProps={{ input: { startAdornment: <InputAdornment position="start">R$</InputAdornment> }, htmlInput: { inputMode: 'decimal', maxLength: 20 } }} />
);

/** A compra do item: o preço de um novo serve para comparar com o orçamento. */
export function CamposCompra({ externa, podeEditar, onChange }: { externa: ExternaForm; podeEditar: boolean; onChange: (e: ExternaForm) => void }) {
  return (
    <Stack direction={{ xs: 'column', sm: 'row' }} spacing={2}>
      <CampoData label="Data da compra" value={externa.compradoEm} disabled={!podeEditar} onChange={(compradoEm) => onChange({ ...externa, compradoEm })} />
      <CampoValor label="Preço de um novo" value={externa.precoNovo} disabled={!podeEditar} onChange={(precoNovo) => onChange({ ...externa, precoNovo })} />
    </Stack>
  );
}

/** Os campos das etapas já alcançadas, a última primeiro; nada enquanto aguarda o envio. */
export function CamposEtapas({ externa, descricao, oficinas, podeEditar, onChange, onDescricao }: {
  externa: ExternaForm; descricao: string; oficinas: string[]; podeEditar: boolean;
  onChange: (e: ExternaForm) => void; onDescricao: (t: string) => void;
}) {
  const set = <K extends keyof ExternaForm>(campo: K, valor: ExternaForm[K]) => onChange({ ...externa, [campo]: valor });
  const percentual = percentualDoNovo(valorDoCampo(externa.orcamento), valorDoCampo(externa.precoNovo));
  const lixo = externa.status === 'lixo';
  return (
    <>
      {terminada(externa) && (
        <>
          <Typography variant="subtitle2">{lixo ? 'Descarte' : 'Devolução'}</Typography>
          <CampoData label={lixo ? 'Descartado em' : 'Devolvido em'} value={externa.concluidoEm} disabled={!podeEditar} required onChange={(v) => set('concluidoEm', v)} />
          <TextField label={lixo ? 'Motivo do descarte' : 'Peças trocadas / o que foi feito'} value={descricao} onChange={(e) => onDescricao(e.target.value)}
            required disabled={!podeEditar} multiline minRows={3} slotProps={{ htmlInput: { maxLength: LIMITES.descricao } }} />
        </>
      )}
      {(externa.status === 'enviado' || externa.enviadoEm) && (
        <>
          <Typography variant="subtitle2">Oficina</Typography>
          <Stack direction={{ xs: 'column', sm: 'row' }} spacing={2}>
            <Autocomplete freeSolo options={oficinas} disabled={!podeEditar} fullWidth
              inputValue={externa.oficina} onInputChange={(_, v) => { if (v !== externa.oficina) set('oficina', v.slice(0, LIMITES.oficina)); }}
              renderInput={(params) => <TextField {...params} label="Oficina" required autoComplete="off" />} />
            <CampoData label="Enviado em" value={externa.enviadoEm} disabled={!podeEditar} required onChange={(v) => set('enviadoEm', v)} />
          </Stack>
          <CampoValor label="Orçamento" value={externa.orcamento} disabled={!podeEditar} onChange={(v) => set('orcamento', v)}
            helperText={percentual != null && Number.isFinite(percentual) ? `${percentual}% do preço de um novo` : 'Quando a oficina passar o valor.'} />
        </>
      )}
    </>
  );
}
