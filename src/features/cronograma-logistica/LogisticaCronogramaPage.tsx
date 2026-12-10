import AddRounded from '@mui/icons-material/AddRounded';
import CalendarMonthRounded from '@mui/icons-material/CalendarMonthRounded';
import TableRowsRounded from '@mui/icons-material/TableRowsRounded';
import Alert from '@mui/material/Alert';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import { useAuth } from '../../contexts/AuthContext';
import { editaArea } from '../../services/credenciais';
import { listFuncionariosAtivos } from '../../services/funcionarios-selecao.service';
import { listObrasAtivas } from '../../services/obras.service';
import { listItensFrota } from '../../services/veiculos.service';
import { itemFrotaLabel, obraLabel, temPerfil, type ItemFrotaV2, type ObraV2, type PessoaV2 } from '../../utils/cadastrosV2';
import { BotaoAtribuir } from './components/Atribuir';
import { CalendarioSemanas } from './components/CalendarioSemanas';
import { BarraColunas } from './components/Colunas';
import { EscolherLote } from './components/EscolherLote';
import type { AbaPainel, AcoesLogistica, CadastrosLogistica } from './components/contexto';
import { PainelProgramacao } from './components/PainelProgramacao';
import { BotaoRegras } from './components/Regras';
import { QuadroSemanas } from './components/QuadroSemanas';
import { usePrefsColunas } from './components/usePrefsColunas';
import {
  abrirSemana, atualizarProgramacao, converterCodigo, criarProgramacao, darCodigo, duplicarProgramacao, enviarNota, ignorarConflito, localDoMaps, pessoasDoFriday, type PessoasFriday, excluirProgramacao, observarEtiquetas, observarObservacoes,
  type PapeisAvisos, observarProgramacoes, observarSemanas, salvarEtiquetas, observarAtribuidosNota, removerNota, salvarAtribuidosNota,
} from './data/logisticaFirestore';
import { statusPorAutomacao } from './domain/automacoes';
import { semCodigoEmOrdem } from './domain/codigo';
import { ETIQUETAS_PADRAO, statusAoSalvarEtiquetas, statusEncerrado, type EtiquetaStatus } from './domain/status';
import { chaveConflito, conflitosAtivos, conflitosPorProgramacao } from './domain/conflitos';
import { linkDoMapa } from './domain/local';
import { comMotoristaLigado, opcoesDeMotorista } from './domain/motoristas';
import { posicaoEntre } from './domain/ordem';
import { detalheDoVeiculo, itensUsados, LISTA_ITENS, partesDaCopia } from './domain/preencher';
import type { Observacao, Programacao, RefPessoa, Semana } from './domain/models';
import { hojeCivil, organizarSemanas, proximaSemanaParaAbrir, rotuloSemana, semanaIdDe, vindasDeAntes } from './domain/semanas';
import './logistica.css';

/**
 * Cronograma Logístico (The Manuscript, 03_APLICACAO_WEB/15_LOGISTICA.md): quem sai, para qual obra, com qual
 * veículo e por qual motivo, semana a semana. Visual e uso do Friday; colunas fixas ligadas aos cadastros oficiais.
 */
type Aba = 'quadro' | 'calendario';

// Visão aberta (2026-12-10): no endereço (?visao=), para cada janela voltar na sua ao recarregar ou reabrir o navegador,
// e neste navegador (localStorage), para a página aberta pelo menu vir na última usada.
const CHAVE_ABA = 'lg-cronograma-aba';
const abaValida = (valor: string | null): Aba | null => (valor === 'quadro' || valor === 'calendario' ? valor : null);
function abaGuardada(): Aba | null {
  try {
    return abaValida(window.localStorage.getItem(CHAVE_ABA));
  } catch {
    return null;
  }
}

const mensagem = (error: unknown) => (error instanceof Error ? error.message : String(error));

export default function LogisticaCronogramaPage() {
  const { currentUser, authorizationProfile } = useAuth();
  const uid = currentUser?.uid ?? '';
  // Área Logística em "ver": a página só mostra (as Rules recusam a gravação do mesmo jeito).
  const podeEditar = editaArea(authorizationProfile, 'logistica');
  // Aviso do ADMINISTRATIVO (?programacao=<id>): abre no Quadro, com a linha centralizada e destacada até o próximo clique.
  // Aviso de marcação numa observação (&aba=observacoes): abre também o painel da linha nas Observações.
  const [parametros, setParametros] = useSearchParams();
  const [aba, setAba] = useState<Aba>(() => abaValida(parametros.get('visao')) ?? abaGuardada() ?? 'quadro');
  useEffect(() => {
    try {
      window.localStorage.setItem(CHAVE_ABA, aba);
    } catch {
      // Sem localStorage, vale só o endereço.
    }
    if (parametros.get('visao') === aba) return;
    const comVisao = new URLSearchParams(parametros);
    comVisao.set('visao', aba);
    setParametros(comVisao, { replace: true });
  }, [aba, parametros, setParametros]);
  const pedida = parametros.get('programacao');
  const [destaque, setDestaque] = useState<string | null>(null);
  const [semanas, setSemanas] = useState<Semana[] | null>(null);
  const [programacoes, setProgramacoes] = useState<Programacao[] | null>(null);
  // A lista já veio do servidor (a primeira pode vir só do cache do navegador).
  const [programacoesDoServidor, setProgramacoesDoServidor] = useState(false);
  const [observacoes, setObservacoes] = useState<Observacao[]>([]);
  const [etiquetas, setEtiquetas] = useState<EtiquetaStatus[]>([...ETIQUETAS_PADRAO]);
  const [atribuidosNota, setAtribuidosNota] = useState<PapeisAvisos>({ administrativo: [], engenharia: [] });
  const [cadastrosBrutos, setCadastrosBrutos] = useState<{ pessoas: PessoaV2[]; veiculos: ItemFrotaV2[]; obras: ObraV2[] } | null>(null);
  const [pessoasFriday, setPessoasFriday] = useState<PessoasFriday | null>(null);
  const [erro, setErro] = useState<string | null>(null);
  const [abertaId, setAbertaId] = useState<string | null>(null);
  const [abaPainel, setAbaPainel] = useState<AbaPainel>('programacao');
  const [abrindo, setAbrindo] = useState(false);
  // Obra escolhida com LOTE de coordenada: o diálogo pergunta qual LOTE preenche o Local.
  const [perguntaLote, setPerguntaLote] = useState<{ programacaoId: string; obraId: string } | null>(null);
  const [prefsColunas, mudarPrefsColunas] = usePrefsColunas(uid);
  const tentouAbrirAtual = useRef<string | null>(null);
  const codigosPedidos = useRef(new Set<string>());
  // Criações da mesma aba, uma de cada vez: cada uma sobe o contador da semana.
  const filaCriacao = useRef<Promise<unknown>>(Promise.resolve());
  const hoje = hojeCivil();
  const atualId = semanaIdDe(hoje);

  useEffect(() => {
    const falha = (error: Error) => setErro(`Não foi possível ler o cronograma: ${error.message}`);
    const pararSemanas = observarSemanas(setSemanas, falha);
    const pararProgramacoes = observarProgramacoes((lista, doServidor) => {
      setProgramacoes(lista);
      if (doServidor) setProgramacoesDoServidor(true);
    }, falha);
    const pararObservacoes = observarObservacoes(setObservacoes, (error) => setErro(`Não foi possível ler as observações: ${error.message}`));
    const pararEtiquetas = observarEtiquetas(setEtiquetas, (error) => setErro(`Não foi possível ler as etiquetas de status: ${error.message}`));
    const pararAtribuidos = observarAtribuidosNota(setAtribuidosNota, (error) => setErro(`Não foi possível ler quem recebe os avisos: ${error.message}`));
    return () => { pararSemanas(); pararProgramacoes(); pararObservacoes(); pararEtiquetas(); pararAtribuidos(); };
  }, []);

  useEffect(() => {
    let vivo = true;
    Promise.all([listFuncionariosAtivos(), listItensFrota(), listObrasAtivas()])
      .then(([pessoas, veiculos, obras]) => { if (vivo) setCadastrosBrutos({ pessoas, veiculos, obras }); })
      .catch((error) => { if (vivo) setErro(`Não foi possível carregar motoristas, veículos e obras: ${mensagem(error)}`); });
    // Motorista e auxiliar vêm de dois quadros do Friday, pela Function (a logística não lê o Friday).
    pessoasDoFriday()
      .then((pessoas) => { if (vivo) setPessoasFriday(pessoas); })
      .catch((error) => { if (vivo) setErro(`Não foi possível carregar os funcionários e o banco de currículos do Friday: ${mensagem(error)}`); });
    return () => { vivo = false; };
  }, []);

  // Abertura automática: a semana atual nasce vazia quando alguém que edita abre a página e ela ainda não existe.
  useEffect(() => {
    if (!podeEditar || !semanas || !uid || semanas.some((semana) => semana.id === atualId) || tentouAbrirAtual.current === atualId) return;
    tentouAbrirAtual.current = atualId;
    abrirSemana(atualId, 'automatica', uid).catch((error) => setErro(`Não foi possível abrir a semana atual: ${mensagem(error)}`));
  }, [podeEditar, semanas, uid, atualId]);

  // Linhas de antes do código recebem um, na ordem da tela, uma de cada vez (o contador da semana é o mesmo); as do
  // código antigo (texto) passam ao número, com a mesma ordem. Nenhuma das duas assina a linha. Só quem edita grava.
  useEffect(() => {
    if (!podeEditar || !programacoes || !uid) return;
    const pendentes = semCodigoEmOrdem(programacoes).filter((programacao) => !codigosPedidos.current.has(programacao.id));
    const antigos = programacoes.filter((programacao) => programacao.codAntigo !== null && !codigosPedidos.current.has(programacao.id));
    if (!pendentes.length && !antigos.length) return;
    for (const programacao of [...pendentes, ...antigos]) codigosPedidos.current.add(programacao.id);
    (async () => {
      for (const programacao of antigos) await converterCodigo(programacao);
      for (const programacao of pendentes) await darCodigo(programacao.id);
    })().catch((error) => setErro(`Não foi possível gerar o código das linhas: ${mensagem(error)}`));
  }, [podeEditar, programacoes, uid]);

  // Veio de um aviso: a linha pedida (se ainda existe) fica destacada no Quadro; o parâmetro sai do endereço. O aviso
  // aponta o documento da linha (o id não muda com a expedição, o status ou o código). Sem a linha no cache do navegador
  // (criada com a página fechada), espera o servidor antes de dizer que ela não existe mais.
  useEffect(() => {
    if (!pedida || !programacoes) return;
    const existe = programacoes.some((programacao) => programacao.id === pedida);
    if (!existe && !programacoesDoServidor) return;
    const resto = new URLSearchParams(parametros);
    const abaPedida = resto.get('aba');
    resto.delete('programacao');
    resto.delete('aba');
    setParametros(resto, { replace: true });
    if (!existe) { setErro('A programação do aviso não existe mais.'); return; }
    setAba('quadro');
    setDestaque(pedida);
    if (abaPedida === 'observacoes') { setAbertaId(pedida); setAbaPainel('observacoes'); }
  }, [pedida, programacoes, programacoesDoServidor, parametros, setParametros]);

  // Centraliza a linha destacada (de novo depois, quando cadastros e avisos chegam e a página cresce); o destaque sai
  // no próximo clique ou tecla. Sem espaço abaixo da linha, ela fica o mais perto do meio que der.
  useEffect(() => {
    if (!destaque) return;
    const centralizar = () => {
      document.querySelector(`tr[data-programacao="${CSS.escape(destaque)}"]`)?.scrollIntoView({ block: 'center', inline: 'nearest', behavior: 'smooth' });
    };
    const rolar = window.setTimeout(centralizar, 150);
    const deNovo = window.setTimeout(centralizar, 1200);
    const tirar = () => setDestaque(null);
    const ligar = window.setTimeout(() => {
      document.addEventListener('pointerdown', tirar, { once: true });
      document.addEventListener('keydown', tirar, { once: true });
    }, 600);
    return () => {
      window.clearTimeout(rolar);
      window.clearTimeout(deNovo);
      window.clearTimeout(ligar);
      document.removeEventListener('pointerdown', tirar);
      document.removeEventListener('keydown', tirar);
    };
  }, [destaque]);

  const cadastros = useMemo<CadastrosLogistica>(() => {
    const pessoas = cadastrosBrutos?.pessoas ?? [];
    const veiculos = cadastrosBrutos?.veiculos ?? [];
    const obras = cadastrosBrutos?.obras ?? [];
    // Motorista: o quadro FUNCIONARIOS do Friday, pelo UID quando ligado, e os motoristas de funcionarios fora do
    // quadro (domain/motoristas.ts); auxiliar: Banco de Currículos.
    const quadro = pessoasFriday?.motoristas ?? [];
    const motoristas = opcoesDeMotorista(quadro, pessoas.filter((pessoa) => temPerfil(pessoa, 'motorista')));
    const auxiliares = pessoasFriday?.auxiliares ?? [];
    // funcionarios (linhas de antes e autores das observações); o quadro pelo item e, quando ligado, pelo UID.
    const nomePessoa = new Map<string, string>([
      ...pessoas.map((pessoa) => [pessoa.uid, pessoa.nome] as const),
      ...quadro.map((pessoa) => [pessoa.id, pessoa.nome] as const),
      ...motoristas.map((pessoa) => [pessoa.id, pessoa.nome] as const),
      ...auxiliares.map((pessoa) => [pessoa.id, pessoa.nome] as const),
    ]);
    const nomeVeiculo = new Map(veiculos.map((veiculo) => [veiculo.id, itemFrotaLabel(veiculo)]));
    const nomeObra = new Map(obras.map((obra) => [obra.id, obraLabel(obra)]));
    return {
      motoristas,
      auxiliares: auxiliares.map((pessoa) => ({ id: pessoa.id, nome: pessoa.nome, ...(pessoa.funcao ? { detalhe: pessoa.funcao } : {}) })),
      // Embaixo do nome, na lista: empresa, carga líquida e munck (veiculos-v2), como a função do auxiliar.
      veiculos: veiculos.filter((veiculo) => veiculo.ativo).map((veiculo) => {
        const detalhe = detalheDoVeiculo(veiculo.raw);
        return { id: veiculo.id, nome: itemFrotaLabel(veiculo), ...(detalhe ? { detalhe } : {}) };
      }),
      obras: obras.map((obra) => ({ id: obra.id, nome: obraLabel(obra) })),
      etiquetas,
      nomePessoa: (id, retrato) => nomePessoa.get(id) ?? retrato,
      nomeVeiculo: (id, retrato) => nomeVeiculo.get(id) ?? retrato,
      nomeObra: (id, retrato) => nomeObra.get(id) ?? retrato,
    };
  }, [cadastrosBrutos, pessoasFriday, etiquetas]);

  const lotesPorObra = useMemo(() => new Map((cadastrosBrutos?.obras ?? []).map((obra) => [obra.id, obra.lotes])), [cadastrosBrutos]);
  // Motorista gravado pelo item que já tem ligação vale pelo UID (domain/motoristas.ts).
  const uidDoItem = useMemo(() => new Map((pessoasFriday?.motoristas ?? []).flatMap((pessoa) => (pessoa.uid ? [[pessoa.id, pessoa.uid] as const] : []))), [pessoasFriday]);
  const lista = useMemo(() => (programacoes ?? []).map((programacao) => comMotoristaLigado(programacao, uidDoItem)), [programacoes, uidDoItem]);
  // Coluna Item: os textos já escritos viram sugestões (o mais usado primeiro), para escrever igual.
  const itens = useMemo(() => itensUsados(lista), [lista]);
  // Quem pode estar em cada papel do Atribuir: ADMINISTRATIVO, quem tem a área Logística; ENGENHARIA, a Engenharia (adm2 nos dois).
  const pessoasDosPapeis = useMemo(() => {
    const pessoas = cadastrosBrutos?.pessoas ?? [];
    const com = (area: 'logistica' | 'engenharia') => pessoas
      .filter((pessoa) => temPerfil(pessoa, 'adm2') || Boolean(pessoa.areas?.[area]))
      .map(({ uid: id, nome }) => ({ uid: id, nome }));
    return { administrativo: com('logistica'), engenharia: com('engenharia') };
  }, [cadastrosBrutos]);
  const todosConflitos = useMemo(
    () => conflitosPorProgramacao(lista, (tipo, id, retrato) => (tipo === 'pessoa' ? cadastros.nomePessoa(id, retrato) : cadastros.nomeVeiculo(id, retrato))),
    [lista, cadastros],
  );
  const conflitos = useMemo(() => conflitosAtivos(todosConflitos), [todosConflitos]);
  const porSemana = useMemo(() => {
    const mapa = new Map<string, Programacao[]>();
    for (const programacao of lista) mapa.set(programacao.semanaId, [...(mapa.get(programacao.semanaId) ?? []), programacao]);
    for (const itens of mapa.values()) itens.sort((a, b) => a.posicao - b.posicao || a.id.localeCompare(b.id));
    return mapa;
  }, [lista]);
  // As não encerradas de semanas anteriores que ainda correm aparecem também na semana atual.
  const vindas = useMemo(() => vindasDeAntes(lista, atualId, (programacao) => statusEncerrado(programacao.status, etiquetas)), [lista, atualId, etiquetas]);

  // Observações por programação, da mais nova para a mais antiga (a que ainda não tem horário do servidor vem antes).
  const observacoesPor = useMemo(() => {
    const mapa = new Map<string, Observacao[]>();
    for (const observacao of observacoes) mapa.set(observacao.programacaoId, [...(mapa.get(observacao.programacaoId) ?? []), observacao]);
    for (const itens of mapa.values()) itens.sort((a, b) => (b.criadoEm ?? Infinity) - (a.criadoEm ?? Infinity));
    return mapa;
  }, [observacoes]);
  const nObservacoes = useMemo(() => new Map([...observacoesPor].map(([id, itens]) => [id, itens.length])), [observacoesPor]);

  const idsAbertos = useMemo(() => (semanas ?? []).map((semana) => semana.id), [semanas]);
  const grupos = organizarSemanas(idsAbertos, hoje);
  const proxima = proximaSemanaParaAbrir(idsAbertos, hoje);

  const falhar = useCallback((acao: string) => (error: unknown) => setErro(`Não foi possível ${acao}: ${mensagem(error)}`), []);
  // Quem grava assina com o UID e o nome do momento (colunas "Criado por" e "Modificado por").
  const nomeEu = cadastros.nomePessoa(uid, currentUser?.displayName || currentUser?.email || '');
  const eu = useMemo<RefPessoa>(() => ({ uid, nome: nomeEu }), [uid, nomeEu]);
  // Em "ver", as ações que gravam não fazem nada (a tela também as esconde).
  const acoes = useMemo<AcoesLogistica>(() => (!podeEditar ? {
    podeEditar: false,
    criar: () => undefined,
    duplicar: () => undefined,
    atualizar: () => undefined,
    enviarNotas: () => Promise.resolve(),
    removerNota: () => undefined,
    lerLocal: () => Promise.resolve(false),
    escolherObra: () => undefined,
    excluir: () => undefined,
    abrir: (id, aba = 'programacao') => { setAbertaId(id); setAbaPainel(aba); },
    salvarEtiquetas: () => undefined,
    ignorarConflito: () => undefined,
  } : {
    podeEditar: true,
    // A posição é o momento da criação: linhas criadas em sequência, antes do retorno do Firestore, não empatam.
    criar: (semanaId, item) => {
      const posicao = Date.now();
      filaCriacao.current = filaCriacao.current.then(() => criarProgramacao(semanaId, item, posicao, eu)).catch(falhar('criar a programação'));
    },
    // A cópia entra logo abaixo da original, na semana dela, com código novo e sem status; nasce em conflito com a
    // original (mesmas pessoas e veículos no mesmo período) e fica destacada, para achar.
    duplicar: (programacao) => {
      const daSemana = (programacoes ?? []).filter((item) => item.semanaId === programacao.semanaId).sort((a, b) => a.posicao - b.posicao);
      const seguinte = daSemana.find((item) => item.posicao > programacao.posicao);
      const posicao = posicaoEntre(programacao.posicao, seguinte?.posicao ?? null);
      filaCriacao.current = filaCriacao.current
        .then(() => duplicarProgramacao(programacao, partesDaCopia(programacao), posicao, eu))
        .then((id) => { setAba('quadro'); setDestaque(id); })
        .catch(falhar('duplicar a programação'));
    },
    // As automações (domain/automacoes.ts) mudam o Status na mesma gravação.
    atualizar: (id, alteracao) => {
      const antes = (programacoes ?? []).find((item) => item.id === id);
      const status = antes ? statusPorAutomacao(antes, alteracao, etiquetas) : null;
      atualizarProgramacao(id, status !== null ? { ...alteracao, status } : alteracao, eu).catch(falhar('salvar a alteração'));
    },
    // Um PDF de cada vez; a automação (Status → Em viagem) só no primeiro PDF da linha.
    enviarNotas: async (programacao, arquivos) => {
      let primeiro = programacao.notas.length === 0;
      for (const arquivo of arquivos) {
        const novo = { caminho: '', url: '', nome: arquivo.name, tamanho: arquivo.size };
        const status = primeiro ? statusPorAutomacao(programacao, { notas: [novo] }, etiquetas) : null;
        try {
          await enviarNota(programacao, arquivo, status !== null ? { status } : {}, eu);
          primeiro = false;
        } catch (error) {
          falhar('enviar a nota')(error);
        }
      }
    },
    removerNota: (programacao, nota) => {
      if (!window.confirm(`Tirar o PDF "${nota.nome}" desta programação?`)) return;
      removerNota(programacao, nota, eu).catch(falhar('tirar o PDF'));
    },
    lerLocal: (programacao, texto) => localDoMaps(texto)
      .then((local) => { atualizarProgramacao(programacao.id, { local }, eu).catch(falhar('salvar o local')); return true; })
      .catch((error: unknown) => { falhar('ler o link do Maps')(error); return false; }),
    escolherObra: (programacao, obra) => {
      atualizarProgramacao(programacao.id, { obra }, eu).catch(falhar('salvar a alteração'));
      if (obra && obra.id !== programacao.obra?.id && (lotesPorObra.get(obra.id) ?? []).some((lote) => lote.coordenada)) {
        setPerguntaLote({ programacaoId: programacao.id, obraId: obra.id });
      }
    },
    excluir: (programacao) => {
      if (!window.confirm(`Excluir a programação "${programacao.item}"?`)) return;
      setAbertaId((aberta) => (aberta === programacao.id ? null : aberta));
      excluirProgramacao(programacao).catch(falhar('excluir a programação'));
    },
    abrir: (id, aba = 'programacao') => { setAbertaId(id); setAbaPainel(aba); },
    salvarEtiquetas: (novas) => {
      salvarEtiquetas(novas, statusAoSalvarEtiquetas(programacoes ?? [], etiquetas, novas), eu).catch(falhar('salvar as etiquetas'));
    },
    ignorarConflito: (programacao, conflito, ignorar) => {
      // Voltar a avisar tira a chave dos dois lados (qualquer um dos dois pode ter ignorado).
      const outra = (programacoes ?? []).find((item) => item.id === conflito.outraId);
      const chaveOutra = chaveConflito(conflito.chave.split('|')[0], programacao.id);
      const ladoOutro = !ignorar && outra?.conflitosIgnorados.includes(chaveOutra) ? { id: outra.id, chave: chaveOutra } : undefined;
      const ladoEste = ignorar || programacao.conflitosIgnorados.includes(conflito.chave);
      const promessa = ladoEste
        ? ignorarConflito(programacao, conflito.chave, ignorar, eu, ladoOutro)
        : ladoOutro ? ignorarConflito(outra!, chaveOutra, false, eu) : Promise.resolve();
      promessa.catch(falhar(ignorar ? 'ignorar o conflito' : 'voltar a avisar o conflito'));
    },
  }), [podeEditar, eu, falhar, programacoes, etiquetas, lotesPorObra]);

  const iniciarNovaSemana = () => {
    if (!proxima) return;
    setAbrindo(true);
    abrirSemana(proxima, 'manual', uid).catch(falhar('iniciar a nova semana')).finally(() => setAbrindo(false));
  };

  const carregando = semanas === null || programacoes === null;
  const aberta = abertaId ? lista.find((programacao) => programacao.id === abertaId) ?? null : null;

  return (
    <main className="lg-pagina">
      <header className="lg-cab">
        <nav className="lg-abas" aria-label="Visões">
          <button type="button" className={aba === 'quadro' ? 'on' : ''} onClick={() => setAba('quadro')}><TableRowsRounded fontSize="small" /> Quadro</button>
          <button type="button" className={aba === 'calendario' ? 'on' : ''} onClick={() => setAba('calendario')}><CalendarMonthRounded fontSize="small" /> Calendário</button>
        </nav>
      </header>

      {erro && <Alert severity="error" onClose={() => setErro(null)} className="lg-erro">{erro}</Alert>}
      <datalist id={LISTA_ITENS}>{itens.map((item) => <option key={item} value={item} />)}</datalist>

      {carregando ? (
        <p className="lg-vazio">Carregando o cronograma…</p>
      ) : aba === 'quadro' ? (
        <>
          <div className="lg-barra">
            {podeEditar && <button
              type="button"
              className="lg-btn lg-btn-primario"
              onClick={iniciarNovaSemana}
              disabled={!proxima || abrindo || !uid}
              title={proxima ? `Abre a ${rotuloSemana(proxima)}` : 'Já dá para programar até duas semanas à frente da atual'}
            >
              <AddRounded fontSize="small" /> Iniciar nova semana
            </button>}
            {(!cadastrosBrutos || !pessoasFriday) && <span className="lg-muted">Carregando motoristas, veículos e obras…</span>}
            <span className="lg-espaco" />
            <BotaoRegras etiquetas={etiquetas} papeis={atribuidosNota} nome={(id) => cadastros.nomePessoa(id, 'Sem nome')} />
            {podeEditar && <BotaoAtribuir
              papeis={atribuidosNota}
              pessoas={pessoasDosPapeis}
              nome={(id) => cadastros.nomePessoa(id, 'Sem nome')}
              onSalvar={(papeis) => { salvarAtribuidosNota(papeis, eu).catch(falhar('salvar quem recebe os avisos')); }}
            />}
            <BarraColunas prefs={prefsColunas} mudar={mudarPrefsColunas} />
          </div>
          <QuadroSemanas
            futuras={grupos.futuras}
            atual={grupos.atual}
            anteriores={grupos.anteriores}
            porSemana={porSemana}
            vindas={vindas}
            cadastros={cadastros}
            conflitos={conflitos}
            todosConflitos={todosConflitos}
            acoes={acoes}
            nObservacoes={nObservacoes}
            destaque={destaque}
            prefs={prefsColunas}
            mudarPrefs={mudarPrefsColunas}
          />
        </>
      ) : (
        <CalendarioSemanas programacoes={lista} hoje={hoje} cadastros={cadastros} conflitos={conflitos} acoes={acoes} />
      )}

      <PainelProgramacao
        programacao={aberta}
        aba={abaPainel}
        onAba={setAbaPainel}
        observacoes={aberta ? observacoesPor.get(aberta.id) ?? [] : []}
        eu={eu}
        cadastros={cadastros}
        marcaveis={pessoasDosPapeis.administrativo}
        todosConflitos={todosConflitos}
        acoes={acoes}
        onFechar={() => setAbertaId(null)}
      />
      {perguntaLote && (() => {
        const programacao = (programacoes ?? []).find((item) => item.id === perguntaLote.programacaoId);
        return programacao ? (
          <EscolherLote
            obra={cadastros.nomeObra(perguntaLote.obraId, '')}
            lotes={lotesPorObra.get(perguntaLote.obraId) ?? []}
            onEscolher={(lote) => (lote.coordenada ? acoes.lerLocal(programacao, linkDoMapa(lote.coordenada)) : Promise.resolve(false))}
            onFechar={() => setPerguntaLote(null)}
          />
        ) : null;
      })()}
    </main>
  );
}
