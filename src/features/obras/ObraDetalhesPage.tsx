import { useEffect, useState, type ReactNode } from 'react';
import {
  Alert,
  Box,
  Button,
  Chip,
  CircularProgress,
  Collapse,
  Container,
  Paper,
  Snackbar,
  Stack,
  Tab,
  Table,
  TableBody,
  TableCell,
  TableContainer,
  TableHead,
  TableRow,
  Tabs,
  Typography,
} from '@mui/material';
import KeyboardArrowDownIcon from '@mui/icons-material/KeyboardArrowDown';
import KeyboardArrowUpIcon from '@mui/icons-material/KeyboardArrowUp';
import { useParams } from 'react-router-dom';
import {
  carregarAlocacoesDaObra,
  carregarApoiosPrestados,
  carregarNomesDeObras,
  carregarAtividadesDaObra,
  carregarCombustivelDaObra,
  carregarNomesMestres,
  carregarObra,
  anexarPdfPreFabricado,
  aprovarSincronizacao,
  cancelarSincronizacao,
  destravarSincronizacao,
  ouvirSincronizacoes,
  pedirSincronizacao,
  carregarPdfsPreFabricados,
  carregarPreFabricados,
  enderecoDoPdf,
  excluirPdfPreFabricado,
  substituirPdfPreFabricado,
  gravarCampoObra,
  locaisDosLotes,
} from './obrasData';
import CampoEditavel from './CampoEditavelObra';
import ListaLotes, { type AcoesPdf, type AcoesSincronizar, type LoteComPreFabricados } from './ListaLotes';
import ProgressoLotes from './ProgressoLotes';
import { STATUS_DA_SINCRONIZACAO, type SincronizacaoPlannix } from './sincronizacaoPlannix';
import { comPdfsGravados, ehPdfDeGrupo, maisRecente, parteDoPdf, pdfsDosGrupos, type PdfGravado, type PreFabricadosDoLote } from './preFabricados';
import { useAuth } from '../../contexts/AuthContext';
import { editaArea, temCredencial } from '../../services/credenciais';
import {
  contratoTexto,
  dataCivilTexto,
  dataTexto,
  localPendente,
  obraFinalizada,
  linhasDeApoio,
  periodosDosMestres,
  resumirCombustivel,
  veiculosNaObra,
  ROTULOS_CAMPOS,
  type CampoEditavelObra,
  type ObraDetalhe,
  type MestresDaObra,
  type ResumoCombustivel,
  type VeiculoNaObra,
} from './obrasDomain';
import { createObraRelatorioPdf, nomeArquivoRelatorioObra, type Parte } from './obraRelatorioPdf';

// Detalhe da obra (obras-v2): todos os dados do contrato, só leitura, menos o local e o sinônimo (`siglaObra`),
// que engenharia e adm2 gravam. Layout (pedido do responsável, 2026-11-25): nome com o local e o sinônimo ao lado; abaixo
// do nome, "Detalhes" (abre os dados do contrato, que começam ocultos) e o status; depois as abas LOTEs | Mestres |
// Logística | Em breve, cada uma com os seus subitens. Nenhuma aba começa aberta: a área abaixo fica vazia até escolher.

type AbaObra = 'lotes' | 'mestres' | 'logistica';
/** Subitens de Mestres e Logística; os de LOTEs são "Todos" e cada LOTE. "Em breve" aparece desabilitado. */
const SUBITENS: Record<Exclude<AbaObra, 'lotes'>, { valor: string; rotulo: string }[]> = {
  mestres: [{ valor: 'lista', rotulo: 'Lista' }, { valor: 'calendarios', rotulo: 'Calendários' }, { valor: 'atividades', rotulo: 'Atividades' }],
  logistica: [{ valor: 'todos', rotulo: 'Todos' }, { valor: 'deslocamentos', rotulo: 'Deslocamentos' }, { valor: 'combustivel', rotulo: 'Combustível' }],
};
/** "LOTE 1 - LINHA RESTINGA SECA - …" vira "LOTE 1" no subitem; o nome inteiro fica no tooltip. */
const nomeCurtoDoLote = (nome: string) => nome.split(' - ')[0].trim() || nome;

type Estado<T> = { status: 'carregando' } | Parte<T>;
const CARREGANDO = { status: 'carregando' } as const;
const dinheiro = new Intl.NumberFormat('pt-BR', { style: 'currency', currency: 'BRL' });
const litrosTexto = (value: number) => `${value.toLocaleString('pt-BR', { minimumFractionDigits: 1, maximumFractionDigits: 1 })} L`;

function parte<T>(promise: Promise<T>, set: (estado: Estado<T>) => void, ativo: () => boolean, rotulo: string) {
  promise
    .then((data) => { if (ativo()) set({ status: 'ok', data }); })
    .catch((err) => {
      console.error(`Erro ao carregar ${rotulo} da obra`, err);
      if (ativo()) set({ status: 'erro' });
    });
}

function Campo({ rotulo, valor }: { rotulo: string; valor: ReactNode }) {
  return (
    <Box minWidth={0}>
      <Typography variant="body2" color="text.secondary">{rotulo}</Typography>
      <Typography sx={{ fontSize: 16, fontWeight: 600, overflowWrap: 'anywhere' }}>{valor || '—'}</Typography>
    </Box>
  );
}

/** Conteúdo de um subitem: carregando, erro ou os dados; com `titulo`, o nome em cima (em "Todos", com mais de uma parte). */
function Secao<T>({ titulo, estado, erro, children }: { titulo?: string; estado: Estado<T>; erro: string; children: (data: T) => ReactNode }) {
  return (
    <Box sx={{ '& + &': { mt: 3 } }}>
      {titulo && <Typography variant="h6" sx={{ mb: 1.5 }}>{titulo}</Typography>}
      {estado.status === 'carregando' ? (
        <Box display="flex" justifyContent="center" py={2}><CircularProgress size={24} /></Box>
      ) : estado.status === 'erro' ? (
        <Alert severity="error">{erro}</Alert>
      ) : children(estado.data)}
    </Box>
  );
}

function Tabela({ cabecalho, linhas, direita = [], maxHeight }: { cabecalho: string[]; linhas: ReactNode[][]; direita?: number[]; maxHeight?: number }) {
  return (
    <TableContainer sx={{ maxHeight }}>
      <Table size="small" stickyHeader={Boolean(maxHeight)}>
        <TableHead>
          <TableRow>{cabecalho.map((titulo, index) => <TableCell key={titulo} align={direita.includes(index) ? 'right' : 'left'} sx={{ fontWeight: 700 }}>{titulo}</TableCell>)}</TableRow>
        </TableHead>
        <TableBody>
          {linhas.map((linha, row) => (
            <TableRow key={row}>{linha.map((celula, index) => <TableCell key={index} align={direita.includes(index) ? 'right' : 'left'}>{celula}</TableCell>)}</TableRow>
          ))}
        </TableBody>
      </Table>
    </TableContainer>
  );
}

const Vazio = ({ children }: { children: ReactNode }) => <Typography color="text.secondary">{children}</Typography>;

export default function ObraDetalhesPage() {
  const { id = '' } = useParams();
  // Área Engenharia em "ver": local e sinônimo só aparecem (as Rules recusam a gravação do mesmo jeito).
  const { authorizationProfile, currentUser } = useAuth();
  const podeEditar = editaArea(authorizationProfile, 'engenharia');
  const [obra, setObra] = useState<ObraDetalhe | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [mestres, setMestres] = useState<Estado<MestresDaObra>>(CARREGANDO);
  const [veiculos, setVeiculos] = useState<Estado<VeiculoNaObra[]>>(CARREGANDO);
  const [combustivel, setCombustivel] = useState<Estado<ResumoCombustivel>>(CARREGANDO);
  const [preFabricados, setPreFabricados] = useState<Estado<Record<string, PreFabricadosDoLote>>>(CARREGANDO);
  // PDFs anexados aos pré-fabricados (obras-pre-fabricados-pdfs); recarregados depois de anexar, substituir ou excluir.
  const [pdfs, setPdfs] = useState<PdfGravado[]>([]);
  // Sincronizar com o Plannix: a fila do robô, ao vivo, pela chave do LOTE.
  const [sincronizacoes, setSincronizacoes] = useState<Record<string, SincronizacaoPlannix>>({});
  const [salvandoCampo, setSalvandoCampo] = useState(false);
  const [gerando, setGerando] = useState(false);
  const [detalhes, setDetalhes] = useState(false);
  const [aba, setAba] = useState<AbaObra | false>(false);
  const [subitem, setSubitem] = useState('todos');
  const [snackbar, setSnackbar] = useState<{ open: boolean; severity: 'success' | 'error'; message: string }>({ open: false, severity: 'success', message: '' });

  useEffect(() => {
    let active = true;
    const ativo = () => active;
    carregarObra(id)
      .then((encontrada) => {
        if (!active) return;
        if (!encontrada) { setError('Obra não encontrada.'); return; }
        setObra(encontrada);
        parte(
          Promise.all([carregarAlocacoesDaObra(encontrada.id), carregarNomesMestres(), carregarApoiosPrestados(encontrada.id)])
            .then(async ([alocacoes, nomes, prestados]) => ({
              periodos: periodosDosMestres(alocacoes, nomes, encontrada.nomesLotes),
              apoios: linhasDeApoio(alocacoes, prestados, nomes, await carregarNomesDeObras(prestados.flatMap((item) => (item.contratoId ? [item.contratoId] : [])))),
            })),
          setMestres, ativo, 'mestres',
        );
        parte(carregarAtividadesDaObra(encontrada.id).then(veiculosNaObra), setVeiculos, ativo, 'veículos');
        parte(carregarCombustivelDaObra(encontrada.id).then(resumirCombustivel), setCombustivel, ativo, 'combustível');
        parte(carregarPreFabricados(encontrada), setPreFabricados, ativo, 'pré-fabricados');
        carregarPdfsPreFabricados(encontrada.id)
          .then((lista) => { if (ativo()) setPdfs(lista); })
          .catch((err) => console.error('Erro ao carregar os PDFs dos pré-fabricados', err));
      })
      .catch((err) => {
        console.error('Erro ao carregar a obra', err);
        if (active) setError('Não foi possível carregar a obra. Tente novamente.');
      })
      .finally(() => { if (active) setLoading(false); });
    return () => { active = false; };
  }, [id]);

  useEffect(() => {
    if (!obra?.id) return undefined;
    return ouvirSincronizacoes(obra.id, setSincronizacoes, (err) => console.error('Erro ao ler as sincronizações com o Plannix', err));
  }, [obra?.id]);

  async function salvarCampo(campo: CampoEditavelObra, valor: string): Promise<boolean> {
    if (!obra) return false;
    const rotulo = ROTULOS_CAMPOS[campo];
    setSalvandoCampo(true);
    try {
      const gravado = await gravarCampoObra(obra.id, campo, valor);
      setObra({ ...obra, [campo]: gravado });
      setSnackbar({ open: true, severity: 'success', message: `${rotulo} salvo.` });
      return true;
    } catch (err) {
      console.error(`Erro ao salvar ${campo} da obra`, err);
      setSnackbar({ open: true, severity: 'error', message: `Não foi possível salvar o ${rotulo.toLowerCase()}. Tente novamente.` });
      return false;
    } finally {
      setSalvandoCampo(false);
    }
  }

  /** Anexar, substituir, revisar e excluir PDFs (área Engenharia em "editar"); abrir vale para quem vê. */
  async function comPdf(acao: () => Promise<void>, sucesso: string) {
    if (!obra) return;
    setSnackbar({ open: true, severity: 'success', message: 'Enviando…' });
    try {
      await acao();
      setPdfs(await carregarPdfsPreFabricados(obra.id));
      setSnackbar({ open: true, severity: 'success', message: sucesso });
    } catch (err) {
      console.error('Erro no PDF do pré-fabricado', err);
      setSnackbar({ open: true, severity: 'error', message: err instanceof Error && err.message.startsWith('“') ? err.message : 'Não foi possível gravar o PDF. Tente novamente.' });
    }
  }
  const autor = { uid: currentUser?.uid ?? '', nome: (authorizationProfile?.nome || currentUser?.displayName || currentUser?.email || '').slice(0, 200) };
  const gravados = (id: string) => pdfs.find((pdf) => pdf.id === id);
  const acoesPdf: AcoesPdf = {
    abrir: (pdf) => {
      const gravado = gravados(pdf.id);
      if (!gravado) return;
      enderecoDoPdf(gravado.caminho)
        .then((url) => window.open(url, '_blank', 'noopener'))
        .catch(() => setSnackbar({ open: true, severity: 'error', message: 'Não foi possível abrir o PDF.' }));
    },
    ...(podeEditar && obra ? {
      anexar: ({ lote, item, parte }, modo, arquivo) => {
        const dados = preFabricados.status === 'ok' ? preFabricados.data[lote] : undefined;
        const doLote = dados && 'itens' in dados ? dados : undefined;
        // `item`: o id do item ou, no grupo com PDF único (Vigotes e Guarda Roda), a chave do grupo.
        const chave = ehPdfDeGrupo(item) ? item : doLote?.itens.find((i) => i.id === item)?.chave;
        if (!doLote || !chave) return;
        // Substituir troca o PDF mais novo do mesmo número (PDF 1, PDF 2…) e mantém os outros.
        const atual = maisRecente(pdfs.filter((pdf) => pdf.lote === lote && pdf.item === chave && parteDoPdf(pdf) === parte));
        const gravadoAtual = atual ? gravados(atual.id) : undefined;
        if (modo === 'substituir' && gravadoAtual) {
          void comPdf(() => substituirPdfPreFabricado(obra.id, gravadoAtual, arquivo, autor), `PDF substituído por ${arquivo.name}.`);
          return;
        }
        void comPdf(() => anexarPdfPreFabricado({ obraId: obra.id, lote, plannix: doLote.plannix, item: chave, ...(parte >= 2 ? { parte } : {}) }, arquivo, autor),
          modo === 'revisao' ? `${arquivo.name} anexado como nova revisão.` : `${arquivo.name} anexado.`);
      },
      excluir: (pdf) => {
        const gravado = gravados(pdf.id);
        if (gravado) void comPdf(() => excluirPdfPreFabricado(gravado), `${pdf.nome} excluído.`);
      },
    } : {}),
  };

  /** Pedir, aprovar e cancelar a sincronização (área Engenharia em "editar"; as Rules conferem de novo). */
  async function naFila(acao: () => Promise<void>, sucesso: string) {
    try {
      await acao();
      setSnackbar({ open: true, severity: 'success', message: sucesso });
    } catch (err) {
      console.error('Erro na sincronização com o Plannix', err);
      setSnackbar({ open: true, severity: 'error', message: 'Não foi possível gravar a sincronização. Recarregue a página e tente de novo.' });
    }
  }
  const sincronizar: AcoesSincronizar = {
    podeEditar,
    pedir: (lote) => {
      const dados = preFabricados.status === 'ok' ? preFabricados.data[lote] : undefined;
      if (!obra || !dados || !('itens' in dados)) return;
      void naFila(() => pedirSincronizacao({ obraId: obra.id, lote, pedido: dados.pedido, plannix: dados.plannix }, autor), 'Sincronização pedida: o robô simula e mostra a prévia aqui.');
    },
    aprovar: (s) => void naFila(() => aprovarSincronizacao(s.id, autor), 'Prévia aprovada: o robô grava no Plannix.'),
    cancelar: (s) => void naFila(() => cancelarSincronizacao(s.id, autor), 'Sincronização cancelada.'),
    // Só o adm2 (as Rules conferem os 30 minutos pela hora do servidor).
    ...(temCredencial(authorizationProfile, 'adm2') ? {
      destravar: (s: SincronizacaoPlannix) => void naFila(() => destravarSincronizacao(
        s.id,
        `Marcada como erro por ${autor.nome}: o robô ficou mais de 30 minutos sem notícia em "${STATUS_DA_SINCRONIZACAO[s.status].rotulo}". Confira no Plannix o que já foi gravado.`,
        autor,
      ), 'Sincronização marcada como erro: o LOTE pode ser sincronizado de novo.'),
    } : {}),
  };

  const partes = [mestres, veiculos, combustivel];
  const carregandoPartes = partes.some((item) => item.status === 'carregando');

  function gerarRelatorio() {
    if (!obra || carregandoPartes) return;
    setGerando(true);
    try {
      const geradoEm = new Date();
      const file = createObraRelatorioPdf({
        obra, geradoEm,
        mestres: mestres as Parte<MestresDaObra>,
        veiculos: veiculos as Parte<VeiculoNaObra[]>,
        combustivel: combustivel as Parte<ResumoCombustivel>,
      });
      const link = document.createElement('a');
      link.href = URL.createObjectURL(file);
      link.download = nomeArquivoRelatorioObra(obra, geradoEm);
      link.click();
      URL.revokeObjectURL(link.href);
    } catch (err) {
      console.error('Erro ao gerar o relatório da obra', err);
      setSnackbar({ open: true, severity: 'error', message: 'Não foi possível gerar o relatório.' });
    } finally {
      setGerando(false);
    }
  }

  if (loading) {
    return <Container sx={{ py: 4 }}><Box display="flex" justifyContent="center" py={6}><CircularProgress /></Box></Container>;
  }

  if (error || !obra) {
    return (
      <Container sx={{ py: 4 }}>
        <Alert severity="error">{error ?? 'Obra não encontrada.'}</Alert>
      </Container>
    );
  }

  const semLocal = localPendente(obra.local);
  const escolherAba = (valor: AbaObra) => { setAba(valor); setSubitem(valor === 'mestres' ? 'lista' : 'todos'); };
  const subitens: { valor: string; rotulo: string; titulo?: string }[] = aba === 'lotes'
    ? [{ valor: 'todos', rotulo: 'Todos' }, ...obra.lotes.map((lote) => ({ valor: lote.chave, rotulo: nomeCurtoDoLote(lote.nome), titulo: lote.nome }))]
    : aba ? SUBITENS[aba] : [];

  // Pré-fabricados de cada LOTE, do Plannix pelo Nº Pedido do LOTE no Friday (carregarPreFabricados).
  const lotesComPreFabricados: LoteComPreFabricados[] = obra.lotes.filter((lote) => subitem === 'todos' || lote.chave === subitem).map((lote) => {
    if (preFabricados.status === 'carregando') return { ...lote, itens: null, aviso: 'Carregando os pré-fabricados do Plannix…' };
    if (preFabricados.status === 'erro') return { ...lote, itens: null, aviso: 'Não foi possível ler o Plannix. Recarregue a página para tentar de novo.' };
    const doLote = preFabricados.data[lote.chave];
    return doLote && 'itens' in doLote
      ? { ...lote, itens: comPdfsGravados(lote.chave, doLote.itens, pdfs), pdfsDosGrupos: pdfsDosGrupos(lote.chave, pdfs), origem: doLote.origem, sincronizacao: sincronizacoes[lote.chave] }
      : { ...lote, itens: null, aviso: doLote?.aviso };
  });
  // Em "Todos", só o progresso de cada LOTE e tipo (2026-12-02); a lista completa fica na aba de cada LOTE.
  const lotes = !obra.lotes.length ? <Vazio>Sem LOTEs cadastrados.</Vazio>
    : subitem === 'todos' ? <ProgressoLotes lotes={lotesComPreFabricados} />
    : <ListaLotes lotes={lotesComPreFabricados} acoesPdf={acoesPdf} sincronizar={sincronizar} />;

  const secaoMestres = (
    <Secao estado={mestres} erro="Não foi possível carregar as alocações do CronoObra.">
      {({ periodos, apoios }) => periodos.length || apoios.length ? (
        <>
          {periodos.length > 0 && (
            <Tabela
              cabecalho={['Mestre', 'LOTE', 'Início', 'Fim', 'Dias']}
              direita={[4]}
              linhas={periodos.map((item) => [item.mestre, item.lote, dataCivilTexto(item.inicio), dataCivilTexto(item.fim), item.diasTexto])}
            />
          )}
          {apoios.length > 0 && (
            <Box component="ul" sx={{ m: 0, mt: periodos.length ? 1.5 : 0, pl: 2.5, color: 'text.secondary', fontSize: 14 }} aria-label="Apoios">
              {apoios.map((linha) => <li key={linha}>{linha}</li>)}
            </Box>
          )}
        </>
      ) : <Vazio>Nenhum mestre alocado no CronoObra.</Vazio>}
    </Secao>
  );

  const secaoDeslocamentos = (titulo?: string) => (
    <Secao titulo={titulo} estado={veiculos} erro="Não foi possível carregar as atividades.">
      {(itens) => itens.length ? (
        <Tabela
          cabecalho={['Veículo', 'Atividades', 'Primeira', 'Última', 'Motoristas']}
          direita={[1]}
          linhas={itens.map((item) => [[item.placa, item.nome].filter(Boolean).join(' — '), item.atividades, dataTexto(item.primeira), dataTexto(item.ultima), item.motoristas.join(', ')])}
        />
      ) : <Vazio>Nenhuma atividade registrada para esta obra.</Vazio>}
    </Secao>
  );

  const secaoCombustivel = (titulo?: string) => (
    <Secao titulo={titulo} estado={combustivel} erro="Não foi possível carregar o combustível.">
      {(resumo) => resumo.abastecimentos ? (
        <>
          <Box sx={{ display: 'grid', gap: 2, gridTemplateColumns: { xs: '1fr 1fr', md: 'repeat(3, minmax(0, 1fr))' }, mb: 2 }}>
            <Campo rotulo="Abastecimentos" valor={String(resumo.abastecimentos)} />
            <Campo rotulo="Litros" valor={litrosTexto(resumo.litros)} />
            <Campo rotulo="Valor" valor={dinheiro.format(resumo.valor)} />
          </Box>
          <Tabela
            cabecalho={['Veículo', 'Abastecimentos', 'Litros', 'Valor']}
            direita={[1, 2, 3]}
            linhas={resumo.porVeiculo.map((item) => [item.veiculo, item.abastecimentos, litrosTexto(item.litros), dinheiro.format(item.valor)])}
          />
          <Typography variant="body2" color="text.secondary" sx={{ mt: 2.5, mb: 1 }}>Abastecimentos</Typography>
          <Tabela
            maxHeight={360}
            cabecalho={['Data', 'Veículo', 'Litros', 'Valor', 'Para quem']}
            direita={[2, 3]}
            linhas={resumo.itens.map((item) => [dataTexto(item.data), item.veiculo, litrosTexto(item.litros), dinheiro.format(item.valor), item.paraQuem || '—'])}
          />
        </>
      ) : <Vazio>Nenhum abastecimento registrado para esta obra.</Vazio>}
    </Secao>
  );

  let conteudo: ReactNode = null;
  if (aba === 'lotes') conteudo = lotes;
  else if (aba === 'mestres') conteudo = subitem === 'lista' ? secaoMestres : <Vazio>Em breve.</Vazio>;
  else if (aba === 'logistica') {
    conteudo = subitem === 'deslocamentos' ? secaoDeslocamentos()
      : subitem === 'combustivel' ? secaoCombustivel()
        : <>{secaoDeslocamentos('Deslocamentos')}{secaoCombustivel('Combustível')}</>;
  }

  return (
    <Container sx={{ py: 4 }}>
      <Stack direction={{ xs: 'column', md: 'row' }} spacing={2} justifyContent="flex-end" alignItems="center">
        <Stack direction="row" spacing={2}>
          <Button variant="contained" onClick={gerarRelatorio} disabled={carregandoPartes || gerando}>
            {carregandoPartes ? 'Carregando dados...' : 'Gerar Relatório'}
          </Button>
        </Stack>
      </Stack>

      <Paper variant="outlined" sx={{ mt: 3, p: { xs: 2, sm: 3 } }}>
        <Stack direction={{ xs: 'column', md: 'row' }} spacing={{ xs: 1.5, md: 4 }} alignItems={{ md: 'center' }}>
          <Typography sx={{ fontSize: { xs: 24, sm: 30 }, fontWeight: 700 }}>{obra.nomeObra}</Typography>
          <Stack direction={{ xs: 'column', sm: 'row' }} spacing={{ xs: 1.5, sm: 4 }} sx={{ flex: 1, minWidth: 0 }}>
            <CampoEditavel
              campo="local"
              valor={obra.local}
              vazio={semLocal ? { texto: 'Local a corrigir', botao: 'Cadastrar local' } : null}
              salvando={salvandoCampo}
              somenteLeitura={!podeEditar}
              onSalvar={(valor) => salvarCampo('local', valor)}
              sugestoesDoLote={obra.lotes.some((lote) => lote.coordenada) ? () => locaisDosLotes(obra.lotes) : undefined}
            />
            <CampoEditavel
              campo="siglaObra"
              valor={obra.siglaObra}
              vazio={obra.siglaObra ? null : { texto: 'Sem sinônimo', botao: 'Cadastrar sinônimo' }}
              salvando={salvandoCampo}
              somenteLeitura={!podeEditar}
              onSalvar={(valor) => salvarCampo('siglaObra', valor)}
            />
          </Stack>
        </Stack>

        <Stack direction="row" spacing={1} alignItems="center" flexWrap="wrap" useFlexGap sx={{ mt: 1 }}>
          <Button
            size="small"
            variant="outlined"
            onClick={() => setDetalhes((aberto) => !aberto)}
            startIcon={detalhes ? <KeyboardArrowUpIcon /> : <KeyboardArrowDownIcon />}
            aria-expanded={detalhes}
          >
            Detalhes
          </Button>
          {obra.situacao && <Chip label={obra.situacao} size="small" variant="outlined" />}
          {obraFinalizada(obra) && <Chip label="Finalizada" size="small" />}
        </Stack>

        <Collapse in={detalhes}>
          <Box sx={{ mt: 2.5, display: 'grid', gap: 2, gridTemplateColumns: { xs: '1fr 1fr', md: 'repeat(4, minmax(0, 1fr))' } }}>
            <Campo rotulo="Contrato" valor={contratoTexto(obra)} />
            <Campo rotulo="Empresa" valor={obra.empresa} />
            <Campo rotulo="Tipo de obra" valor={obra.tipoObra} />
            <Campo rotulo="Status no sistema" valor={obra.status} />
            <Campo rotulo="Início do contrato" valor={dataCivilTexto(obra.dataInicial)} />
            <Campo rotulo="Fim do contrato" valor={dataCivilTexto(obra.dataFinal)} />
            <Campo rotulo="Ordem de início" valor={obra.ordemInicio} />
            <Campo rotulo="Confirmação de recurso" valor={obra.confirmacaoRecurso} />
            <Campo rotulo="Subcentro ERP" valor={obra.subcentroErp} />
            <Campo rotulo="Código" valor={obra.codObra ? String(obra.codObra) : ''} />
            <Campo rotulo="Ano" valor={obra.ano ? String(obra.ano) : ''} />
          </Box>
        </Collapse>

        <Box sx={{ mt: 3, border: 1, borderColor: 'divider', borderRadius: 2, overflow: 'hidden' }}>
          <Tabs value={aba} onChange={(_event, valor: AbaObra) => escolherAba(valor)} variant="scrollable" scrollButtons="auto" aria-label="Partes da obra">
            <Tab value="lotes" label="LOTEs" />
            <Tab value="mestres" label="Mestres" />
            <Tab value="logistica" label="Logística" />
            <Tab label="Em breve" disabled />
          </Tabs>
          {aba && (
            <Tabs
              value={subitem}
              onChange={(_event, valor: string) => setSubitem(valor)}
              variant="scrollable"
              scrollButtons="auto"
              aria-label="Subitens"
              sx={{ minHeight: 36, pl: { xs: 1, sm: 3 }, borderTop: 1, borderColor: 'divider', bgcolor: 'action.hover', '& .MuiTab-root': { minHeight: 36, py: 0.5, fontSize: 13 } }}
            >
              {subitens.map((item) => (
                <Tab key={item.valor} value={item.valor} label={item.rotulo} title={item.titulo} />
              ))}
              {aba !== 'lotes' && <Tab label="Em breve" disabled />}
            </Tabs>
          )}
        </Box>

        {conteudo && <Box sx={{ mt: 2.5 }}>{conteudo}</Box>}

        <Typography variant="caption" color="text.secondary" sx={{ display: 'block', mt: 2 }}>
          O cadastro da obra é feito no Friday (quadro GESTÃO DE OBRAS); aqui se editam só o local, o sinônimo e os PDFs dos pré-fabricados.
        </Typography>
      </Paper>

      <Snackbar
        open={snackbar.open}
        autoHideDuration={4000}
        onClose={() => setSnackbar((prev) => ({ ...prev, open: false }))}
        anchorOrigin={{ vertical: 'bottom', horizontal: 'center' }}
      >
        <Alert onClose={() => setSnackbar((prev) => ({ ...prev, open: false }))} severity={snackbar.severity} variant="filled">
          {snackbar.message}
        </Alert>
      </Snackbar>
    </Container>
  );
}
