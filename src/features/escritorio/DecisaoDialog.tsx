import { useState } from 'react';
import {
  Alert, Button, Checkbox, Dialog, DialogActions, DialogContent, DialogTitle, Divider, FormControlLabel, MenuItem, Stack, TextField, Typography,
} from '@mui/material';
import { dataBr, reais } from './controleDominio';
import { SITUACOES_BOLETO, documentoBr, quemCobra, valorDoBoleto, type LinhaDda } from './ddaDominio';
import {
  DECISOES, MAXIMO_OBSERVACAO, aceitaRegra, formDaDecisao, formDaRegra, type Decisao, type FormDecisao, type FormRegra, type Pendencia, type PessoaRef,
} from './ddaDecisoes';
import { gravarDecisao, gravarRegra } from './ddaDecisoesDados';

// A decisão sobre um boleto com pendência no ERP e a regra do fornecedor dele. Nada é lançado nem pago por aqui.
export default function DecisaoDialog({ b, pendencia, pessoas, autor, onClose, onAviso }: {
  b: LinhaDda; pendencia: Pendencia; pessoas: readonly PessoaRef[]; autor: PessoaRef; onClose: () => void; onAviso: (t: string) => void;
}) {
  const [form, setForm] = useState<FormDecisao>(() => formDaDecisao(pendencia));
  const [regra, setRegra] = useState<FormRegra>(() => formDaRegra(pendencia));
  const [gravando, setGravando] = useState(false);
  const [erro, setErro] = useState('');
  const mudou = (a: unknown, c: unknown) => JSON.stringify(a) !== JSON.stringify(c);
  const mudouDecisao = mudou(form, formDaDecisao(pendencia));
  const mudouRegra = mudou(regra, formDaRegra(pendencia));
  // Quem é responsável e saiu do Escritório continua na lista, para não sumir da tela.
  const opcoes = [...new Map([...pessoas, autor, ...(form.responsavel ? [form.responsavel] : [])].map((p) => [p.uid, p])).values()]
    .sort((x, y) => x.nome.localeCompare(y.nome, 'pt-BR'));

  const salvar = async () => {
    setGravando(true); setErro('');
    try {
      if (mudouDecisao) await gravarDecisao(b, form, pendencia.registro !== null, autor);
      if (mudouRegra) await gravarRegra(b, regra, pendencia.regra !== null, autor);
      onAviso('Decisão gravada.');
      onClose();
    } catch (e) {
      console.error('Erro ao gravar a decisão do DDA', e);
      setErro('Não foi possível gravar. Feche, confira se outra pessoa já decidiu e tente de novo.');
      setGravando(false);
    }
  };

  return (
    <Dialog open onClose={gravando ? undefined : onClose} fullWidth maxWidth="sm">
      <DialogTitle>O que fazer com este boleto</DialogTitle>
      <DialogContent>
        <Typography sx={{ fontWeight: 700 }}>{quemCobra(b)}</Typography>
        <Typography variant="body2" color="text.secondary">
          {documentoBr(b.fornecedor.documento)}{b.numero ? ` · doc. ${b.numero}` : ''} · {b.empresa}<br />
          {valorDoBoleto(b.valor, reais)} · vence {dataBr(b.vencimento)}
          {b.erp && b.erp.situacao !== 'certo' ? ` · ${SITUACOES_BOLETO[b.erp.situacao].rotulo}` : ''}
        </Typography>
        {pendencia.porRegra && <Alert severity="info" sx={{ mt: 1.5 }}>Pela regra deste fornecedor, já conta como cobrança indevida.</Alert>}
        <Stack spacing={2} sx={{ mt: 2 }}>
          <TextField select size="small" label="Decisão" value={form.decisao} onChange={(e) => setForm({ ...form, decisao: e.target.value as Decisao | '' })}
            helperText={form.decisao === 'lancar' ? 'Registra que falta lançar. Para pedir ao robô, use "Lançar no ERP" na linha do boleto.' : ' '}>
            <MenuItem value="">Sem decisão</MenuItem>
            {(Object.keys(DECISOES) as Decisao[]).map((d) => <MenuItem key={d} value={d}>{DECISOES[d]}</MenuItem>)}
          </TextField>
          <TextField select size="small" label="Responsável" value={form.responsavel?.uid ?? ''}
            onChange={(e) => setForm({ ...form, responsavel: opcoes.find((p) => p.uid === e.target.value) ?? null })}>
            <MenuItem value="">Ninguém</MenuItem>
            {opcoes.map((p) => <MenuItem key={p.uid} value={p.uid}>{p.nome}{p.uid === autor.uid ? ' (você)' : ''}</MenuItem>)}
          </TextField>
          <TextField size="small" label="Observação" multiline minRows={2} value={form.observacao} onChange={(e) => setForm({ ...form, observacao: e.target.value })}
            slotProps={{ htmlInput: { maxLength: MAXIMO_OBSERVACAO } }} />
          {pendencia.registro && (
            <Typography variant="caption" color="text.secondary">
              Última mudança: {pendencia.registro.por || '—'}{pendencia.registro.em ? `, ${pendencia.registro.em.toLocaleString('pt-BR', { dateStyle: 'short', timeStyle: 'short' })}` : ''}
            </Typography>
          )}
          {aceitaRegra(b) && (
            <>
              <Divider />
              <div>
                <Typography sx={{ fontWeight: 700 }}>Regra deste fornecedor</Typography>
                <Typography variant="caption" color="text.secondary">Vale para todos os boletos deste CNPJ, nas três empresas, inclusive os próximos.</Typography>
              </div>
              <FormControlLabel control={<Checkbox checked={regra.indevida} onChange={(e) => setRegra({ ...regra, indevida: e.target.checked })} />}
                label="Sempre tratar como cobrança indevida (boleto de oferta)" />
              <TextField size="small" label="Anotação sobre o fornecedor" placeholder="Ex.: o boleto vem líquido, nota menos 5%" multiline value={regra.observacao}
                onChange={(e) => setRegra({ ...regra, observacao: e.target.value })} slotProps={{ htmlInput: { maxLength: MAXIMO_OBSERVACAO } }} />
            </>
          )}
          {erro && <Alert severity="error">{erro}</Alert>}
        </Stack>
      </DialogContent>
      <DialogActions>
        <Button onClick={onClose} disabled={gravando}>Cancelar</Button>
        <Button variant="contained" onClick={salvar} disabled={gravando || (!mudouDecisao && !mudouRegra)}>Gravar</Button>
      </DialogActions>
    </Dialog>
  );
}
