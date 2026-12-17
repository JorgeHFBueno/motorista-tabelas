import { useEffect, useMemo, useState } from 'react';
import {
  Alert, Box, Button, Container, MenuItem, Paper, Stack, Table, TableBody, TableCell, TableContainer, TableHead, TableRow,
  TextField, ToggleButton, ToggleButtonGroup, Typography,
} from '@mui/material';
import CheckIcon from '@mui/icons-material/Check';
import PrintOutlinedIcon from '@mui/icons-material/PrintOutlined';
import { useSearchParams } from 'react-router-dom';
import AbasRegistrosMecanica from '../../components/AbasRegistrosMecanica';
import LoadingFallback from '../../components/LoadingFallback';
import { listarChecklists } from '../../services/checklists.service';
import { listVeiculosAtivos } from '../../services/veiculos.service';
import { listarTodasRevisoes } from '../revisao/data/revisaoFirestore';
import { diaDe } from '../revisao/domain/registro';
import {
  FILTROS_PADRAO, QUANTIDADE_MAXIMA, inicioDoPeriodo, lerFiltros, linhasDaLista, marcasDeChecklists, marcasDeManutencoes,
  textoDoPeriodo, tituloDaLista, type Filtros, type ItemDaFrota, type LinhaDaLista, type Marca, type TipoRegistro,
} from './listaRapidaDominio';

const COLUNA: Record<TipoRegistro, string> = { checklists: 'Checklist', manutencoes: 'Manutenção' };

const escapar = (texto: string) => texto.replace(/[&<>"']/g, (c) => `&#${c.charCodeAt(0)};`);

/** A lista numa janela só dela, sem o menu do app, e manda imprimir. */
function imprimir(titulo: string, periodo: string, coluna: string, linhas: LinhaDaLista[]) {
  const janela = window.open('', '_blank');
  if (!janela) return;
  const corpo = linhas.map((l) => `<tr><td>${escapar(l.identificador)}</td><td>${escapar(l.nome)}</td><td class="c">${l.feito ? '&#10003;' : ''}</td></tr>`).join('');
  janela.document.write(`<!DOCTYPE html><html lang="pt-BR"><head><meta charset="utf-8"><title>${escapar(titulo)}</title><style>
body{font-family:Arial,sans-serif;margin:24px;color:#000}h1{font-size:18px;margin:0 0 4px}p{margin:0 0 14px;font-size:12px}
table{border-collapse:collapse;width:100%;font-size:12px}th,td{border:1px solid #999;padding:5px 8px;text-align:left}
th{background:#eee}.c{text-align:center;width:90px;font-size:15px}tr{break-inside:avoid}
</style></head><body><h1>${escapar(titulo)}</h1><p>${escapar(periodo)} · ${linhas.filter((l) => l.feito).length} de ${linhas.length} com check · impresso em ${new Date().toLocaleString('pt-BR')}</p>
<table><thead><tr><th>Identificador</th><th>Descrição</th><th class="c">${escapar(coluna)}</th></tr></thead><tbody>${corpo}</tbody></table></body></html>`);
  janela.document.close();
  janela.focus();
  janela.print();
}

/**
 * /mecanica/lista-rapida (2026-12-17): terceira aba de Registros. Os veículos e/ou máquinas ativos, cada um com um check
 * quando teve checklist ou manutenção nos últimos N dias ou meses; dá para imprimir. Filtros na URL.
 */
export default function ListaRapidaPage() {
  const [searchParams, setSearchParams] = useSearchParams();
  const filtros = lerFiltros(searchParams);
  const [itens, setItens] = useState<ItemDaFrota[] | null>(null);
  const [marcas, setMarcas] = useState<Partial<Record<TipoRegistro, Marca[]>>>({});
  const [erro, setErro] = useState<string | null>(null);
  const [quantidadeDigitada, setQuantidadeDigitada] = useState(String(filtros.quantidade));
  const hoje = diaDe(new Date());

  useEffect(() => {
    let ativo = true;
    listVeiculosAtivos()
      .then((lista) => ativo && setItens(lista.map((i) => ({ id: i.id, categoria: i.categoria, identificador: i.identificador.trim(), nome: i.nome.trim() }))))
      .catch(() => ativo && setErro('Não foi possível carregar a frota.'));
    return () => { ativo = false; };
  }, []);

  // Só lê a coleção do registro pedido, e uma vez só.
  useEffect(() => {
    if (marcas[filtros.registro]) return;
    let ativo = true;
    const registro = filtros.registro;
    const leitura = registro === 'checklists'
      ? listarChecklists().then(marcasDeChecklists)
      : listarTodasRevisoes().then((revisoes) => marcasDeManutencoes(revisoes, diaDe(new Date())));
    leitura
      .then((lidas) => ativo && setMarcas((atual) => ({ ...atual, [registro]: lidas })))
      .catch(() => ativo && setErro(registro === 'checklists' ? 'Não foi possível carregar os checklists.' : 'Não foi possível carregar as manutenções.'));
    return () => { ativo = false; };
  }, [filtros.registro, marcas]);

  const inicio = inicioDoPeriodo(hoje, filtros.quantidade, filtros.unidade);
  const marcasDoRegistro = marcas[filtros.registro];
  const linhas = useMemo(
    () => (itens && marcasDoRegistro ? linhasDaLista(itens, filtros.frota, marcasDoRegistro, inicio, hoje) : null),
    [itens, marcasDoRegistro, filtros.frota, inicio, hoje],
  );
  const titulo = tituloDaLista(filtros);
  const periodo = textoDoPeriodo(inicio, hoje);
  const feitos = linhas?.filter((l) => l.feito).length ?? 0;

  const mudar = (novo: Partial<Filtros>) => setSearchParams((prev) => {
    const f = { ...lerFiltros(prev), ...novo };
    const p = new URLSearchParams();
    if (f.frota !== FILTROS_PADRAO.frota) p.set('frota', f.frota);
    if (f.registro !== FILTROS_PADRAO.registro) p.set('registro', f.registro);
    if (f.quantidade !== FILTROS_PADRAO.quantidade) p.set('n', String(f.quantidade));
    if (f.unidade !== FILTROS_PADRAO.unidade) p.set('unidade', f.unidade);
    return p;
  }, { replace: true });

  const digitarQuantidade = (texto: string) => {
    setQuantidadeDigitada(texto);
    const n = Number(texto);
    if (Number.isInteger(n) && n >= 1 && n <= QUANTIDADE_MAXIMA) mudar({ quantidade: n });
  };

  return (
    <Container sx={{ py: 3 }}>
      <AbasRegistrosMecanica />
      <Typography variant="body2" color="text.secondary" sx={{ mb: 2 }}>
        Os veículos e máquinas ativos da frota, com um check em quem teve checklist ou manutenção no período. Imprima para levar à oficina.
      </Typography>
      {erro && <Alert severity="error" sx={{ mb: 2 }}>{erro}</Alert>}
      <Stack direction={{ xs: 'column', md: 'row' }} spacing={2} sx={{ mb: 2 }} alignItems={{ md: 'center' }} useFlexGap flexWrap="wrap">
        <ToggleButtonGroup size="small" exclusive value={filtros.frota} onChange={(_e, v) => v && mudar({ frota: v })} aria-label="Frota">
          <ToggleButton value="veiculos">Veículos</ToggleButton>
          <ToggleButton value="maquinas">Máquinas</ToggleButton>
          <ToggleButton value="todos">Todos</ToggleButton>
        </ToggleButtonGroup>
        <ToggleButtonGroup size="small" exclusive value={filtros.registro} onChange={(_e, v) => v && mudar({ registro: v })} aria-label="Registro">
          <ToggleButton value="checklists">Checklists</ToggleButton>
          <ToggleButton value="manutencoes">Manutenções</ToggleButton>
        </ToggleButtonGroup>
        <Stack direction="row" spacing={1} alignItems="center">
          <Typography variant="body2" color="text.secondary">Últimos</Typography>
          <TextField
            size="small"
            type="number"
            value={quantidadeDigitada}
            onChange={(e) => digitarQuantidade(e.target.value)}
            onBlur={() => setQuantidadeDigitada(String(filtros.quantidade))}
            slotProps={{ htmlInput: { min: 1, max: QUANTIDADE_MAXIMA, 'aria-label': 'Quantidade' } }}
            sx={{ width: 90 }}
          />
          <TextField select size="small" value={filtros.unidade} onChange={(e) => mudar({ unidade: e.target.value as Filtros['unidade'] })} slotProps={{ htmlInput: { 'aria-label': 'Unidade' } }} sx={{ minWidth: 110 }}>
            <MenuItem value="dias">dias</MenuItem>
            <MenuItem value="meses">meses</MenuItem>
          </TextField>
        </Stack>
        <Box sx={{ flex: 1 }} />
        <Button variant="outlined" startIcon={<PrintOutlinedIcon />} disabled={!linhas} onClick={() => linhas && imprimir(titulo, periodo, COLUNA[filtros.registro], linhas)}>
          Imprimir
        </Button>
      </Stack>
      <Typography variant="h6" sx={{ fontWeight: 700 }}>{titulo}</Typography>
      <Typography variant="body2" color="text.secondary" sx={{ mb: 2 }}>
        {periodo}{linhas ? ` · ${feitos} de ${linhas.length} com check` : ''}
      </Typography>
      {!linhas ? (erro ? null : <LoadingFallback />) : (
        <TableContainer component={Paper} variant="outlined">
          <Table size="small">
            <TableHead>
              <TableRow>
                <TableCell>Identificador</TableCell>
                <TableCell>Descrição</TableCell>
                <TableCell align="center" sx={{ width: 120 }}>{COLUNA[filtros.registro]}</TableCell>
              </TableRow>
            </TableHead>
            <TableBody>
              {linhas.length === 0 && (
                <TableRow><TableCell colSpan={3} align="center" sx={{ color: 'text.secondary' }}>Nenhum item ativo na frota.</TableCell></TableRow>
              )}
              {linhas.map((l) => (
                <TableRow key={l.id} hover>
                  <TableCell sx={{ fontWeight: 600 }}>{l.identificador}</TableCell>
                  <TableCell>{l.nome}</TableCell>
                  <TableCell align="center">{l.feito && <CheckIcon color="success" fontSize="small" aria-label="Sim" />}</TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
        </TableContainer>
      )}
    </Container>
  );
}
