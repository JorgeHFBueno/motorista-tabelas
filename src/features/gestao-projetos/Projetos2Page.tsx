import AddRounded from '@mui/icons-material/AddRounded';
import CalendarMonthRounded from '@mui/icons-material/CalendarMonthRounded';
import ChevronRightRounded from '@mui/icons-material/ChevronRightRounded';
import DeleteOutlineRounded from '@mui/icons-material/DeleteOutlineRounded';
import ExpandMoreRounded from '@mui/icons-material/ExpandMoreRounded';
import TableRowsRounded from '@mui/icons-material/TableRowsRounded';
import Alert from '@mui/material/Alert';
import { useEffect, useMemo, useState, type CSSProperties } from 'react';
import { CampoEscolhaVarios, CampoPeriodo, CampoStatus, CampoTexto, type AlteracaoPeriodo, type Opcao } from '../cronograma-logistica/components/campos';
import { statusExibido, type EtiquetaStatus } from '../cronograma-logistica/domain/status';
import { todayCivil } from '../cronograma-obras/domain/temporal';
import { criarEtapa, excluirEtapa, mudarEtapa, salvarEtiquetas, type CamposEtapa } from './projetosDados';
import {
  CORES_SITUACAO, FILTROS_VAZIOS, ROTULO_SITUACAO, STATUS_CONCLUIDO, chavePessoa, ehData, filtrarProjetos, nomesDe, objetivosDe, responsaveis,
  situacaoEtapa, situacaoProjeto, type Etapa, type Filtros, type Pessoa, type Projeto,
} from './projetosDominio';
import { SumarioObjetivos } from './SumarioObjetivos';
import { useProjetos } from './useProjetos';
import '../cronograma-logistica/logistica.css';
import { CalendarioProjetos2 } from './CalendarioProjetos2';
import './projetos2.css';

/**
 * /gestao/projetos2 (pedido do responsável, 2026-12-02; nasceu no /testes/mkii): a segunda versão de /gestao/projetos, no
 * jeito do Cronograma Logístico (CronoLog): um grupo por projeto, com a faixa colorida, e as etapas numa tabela de campos
 * editáveis (os mesmos do CronoLog: texto, pessoas, período com o motivo ao mudar o prazo e status com etiquetas). Os
 * Objetivos agrupam os projetos. Lê e grava gestao-projetos (projetosDados.ts); quem só vê a área vê os campos como texto.
 * Abas Quadro e Calendário (CalendarioProjetos2.tsx).
 */
const COLUNAS = [
  { chave: 'etapa', rotulo: 'Etapa', largura: 300 },
  { chave: 'como', rotulo: 'Como fazer', largura: 360 },
  { chave: 'responsaveis', rotulo: 'Responsável', largura: 220 },
  { chave: 'periodo', rotulo: 'Período', largura: 230 },
  { chave: 'status', rotulo: 'Status', largura: 140 },
  { chave: 'situacao', rotulo: 'Situação', largura: 130 },
  { chave: 'adiamento', rotulo: 'Adiamento', largura: 240 },
] as const;
const LARGURA_ACAO = 44;
const MAX_RESPONSAVEIS = 10;
const plural = (n: number, um: string, varios: string) => `${n} ${n === 1 ? um : varios}`;
const mensagem = (erro: unknown) => (erro instanceof Error ? erro.message : String(erro));
/** Opção escolhida → responsável: a chave "nome:…" é quem não tem cadastro (uid null, só o nome). */
const pessoaDaOpcao = (o: Opcao): Pessoa => (o.id.startsWith('nome:') ? { uid: null, nome: o.id.slice(5) } : { uid: o.id, nome: o.nome });

export default function Projetos2Page() {
  const { projetos, etiquetas, pessoas, autor, podeEditar, erro, setErro } = useProjetos();
  const [filtros, setFiltros] = useState<Filtros>(FILTROS_VAZIOS);
  const [fechados, setFechados] = useState<ReadonlySet<number>>(() => new Set());
  const hoje = todayCivil();
  const todos = useMemo(() => projetos ?? [], [projetos]);
  const objetivos = useMemo(() => objetivosDe(todos), [todos]);
  const nomes = useMemo(() => responsaveis(todos), [todos]);
  const filtrados = useMemo(() => filtrarProjetos(todos, filtros, hoje), [todos, filtros, hoje]);
  // Sumário: só os Objetivos que têm etapa nos filtros.
  const objetivosNaTela = useMemo(() => objetivos.filter((o) => filtrados.some((p) => p.objetivo === o.numero)), [objetivos, filtrados]);
  // Quem escolher: as pessoas ativas e, para não sumirem da lista, as que já estão nas etapas (inclusive as só com o nome).
  const opcoesPessoas = useMemo<Opcao[]>(() => {
    const mapa = new Map<string, Opcao>(pessoas.map((p) => [p.uid, { id: p.uid, nome: p.nome }]));
    nomes.forEach((p) => { if (!mapa.has(chavePessoa(p))) mapa.set(chavePessoa(p), { id: chavePessoa(p), nome: p.uid ? p.nome : `${p.nome} (sem cadastro)` }); });
    return [...mapa.values()].sort((a, b) => a.nome.localeCompare(b.nome, 'pt-BR'));
  }, [pessoas, nomes]);
  const [aba, setAba] = useState<'quadro' | 'calendario'>('quadro');
  // Clique numa barra do Calendário: abre o projeto no Quadro e rola até ele.
  const [rolarPara, setRolarPara] = useState<number | null>(null);
  useEffect(() => {
    if (rolarPara === null || aba !== 'quadro') return;
    document.getElementById(`gp2-projeto-${rolarPara}`)?.scrollIntoView({ behavior: 'smooth', block: 'start' });
    setRolarPara(null);
  }, [rolarPara, aba]);
  const abrirProjeto = (id: number) => {
    setFechados((atual) => { const novo = new Set(atual); novo.delete(id); return novo; });
    setAba('quadro');
    setRolarPara(id);
  };

  const gravar = (acao: string, promessa: Promise<unknown>) => { promessa.catch((e) => setErro(`Não foi possível ${acao}: ${mensagem(e)}`)); };
  const acoes = autor && podeEditar ? {
    mudar: (projeto: Projeto, etapaId: string, campos: Partial<CamposEtapa>) => gravar('salvar a etapa', mudarEtapa(projeto, etapaId, campos, autor)),
    criar: (projeto: Projeto, nome: string) => gravar('criar a etapa', criarEtapa(projeto, nome, autor)),
    excluir: (projeto: Projeto, etapa: Etapa) => {
      if (!window.confirm(`Excluir a etapa "${etapa.etapa}"?`)) return;
      gravar('excluir a etapa', excluirEtapa(projeto, etapa.id, autor));
    },
    etiquetas: (lista: EtiquetaStatus[]) => gravar('salvar as etiquetas', salvarEtiquetas(lista, autor)),
  } : null;
  const alternar = (id: number) => setFechados((atual) => { const novo = new Set(atual); if (novo.has(id)) novo.delete(id); else novo.add(id); return novo; });

  return (
    <main className="lg-pagina gp2-pagina">
      <header className="lg-cab">
        <nav className="lg-abas" aria-label="Visões">
          <button type="button" className={aba === 'quadro' ? 'on' : ''} onClick={() => setAba('quadro')}><TableRowsRounded fontSize="small" /> Quadro</button>
          <button type="button" className={aba === 'calendario' ? 'on' : ''} onClick={() => setAba('calendario')}><CalendarMonthRounded fontSize="small" /> Calendário</button>
        </nav>
      </header>
      {erro && <Alert severity="error" onClose={() => setErro(null)} className="lg-erro">{erro}</Alert>}
      <div className="lg-barra">
        <input className="gp2-busca" value={filtros.busca} onChange={(e) => setFiltros({ ...filtros, busca: e.target.value })} placeholder="Buscar projeto, etapa ou responsável" aria-label="Buscar" />
        <select className="gp2-filtro" value={filtros.objetivo ?? ''} onChange={(e) => setFiltros({ ...filtros, objetivo: e.target.value ? Number(e.target.value) : null })} aria-label="Objetivo">
          <option value="">Todos os objetivos</option>
          {objetivos.map((o) => <option key={o.numero} value={o.numero}>{o.numero}. {o.titulo}</option>)}
        </select>
        <select className="gp2-filtro" value={filtros.responsavel} onChange={(e) => setFiltros({ ...filtros, responsavel: e.target.value })} aria-label="Responsável">
          <option value="">Todos os responsáveis</option>
          {nomes.map((p) => <option key={chavePessoa(p)} value={chavePessoa(p)}>{p.nome}</option>)}
        </select>
        <span className="lg-espaco" />
        {aba === 'quadro' && <>
          <button type="button" className="lg-btn" onClick={() => setFechados(new Set())}>Abrir todos</button>
          <button type="button" className="lg-btn" onClick={() => setFechados(new Set(todos.map((p) => p.id)))}>Recolher todos</button>
        </>}
      </div>
      {projetos === null && !erro && <p className="lg-vazio">Carregando os projetos…</p>}
      {projetos !== null && !projetos.length && <p className="lg-vazio">Nenhum projeto cadastrado.</p>}
      {aba === 'calendario' && projetos !== null && <CalendarioProjetos2 projetos={filtrados} objetivos={objetivos} hoje={hoje} etiquetas={etiquetas} pessoas={nomes} onAbrirProjeto={abrirProjeto} />}
      {aba === 'quadro' && <SumarioObjetivos objetivos={objetivosNaTela} prefixo="gp2-objetivo-" />}
      {aba === 'quadro' && objetivos.map((objetivo) => {
        const lista = filtrados.filter((p) => p.objetivo === objetivo.numero);
        if (!lista.length) return null;
        return (
          <section key={objetivo.numero} className="gp2-objetivo" id={`gp2-objetivo-${objetivo.numero}`}>
            <h2 className="gp2-objetivo-titulo"><span>Objetivo {objetivo.numero}</span>{objetivo.titulo}</h2>
            {lista.map((projeto) => {
              const completo = todos.find((p) => p.docId === projeto.docId) ?? projeto;
              const filtrado = projeto.etapas.length !== completo.etapas.length;
              const aberto = !fechados.has(projeto.id);
              const situacao = situacaoProjeto(completo, hoje);
              const concluidas = completo.etapas.filter((e) => e.status === STATUS_CONCLUIDO).length;
              return (
                <section key={projeto.docId} id={`gp2-projeto-${projeto.id}`} className="lg-grupo" style={{ '--lg-cor-grupo': CORES_SITUACAO[situacao].forte } as CSSProperties}>
                  <div className="lg-grupo-topo">
                    <button type="button" className="lg-grupo-cab" onClick={() => alternar(projeto.id)} aria-expanded={aberto}>
                      {aberto ? <ExpandMoreRounded /> : <ChevronRightRounded />}
                      <span className="lg-grupo-nome">{projeto.id}. {projeto.nome}</span>
                      <span className="lg-grupo-total">
                        {plural(completo.etapas.length, 'etapa', 'etapas')} · {plural(concluidas, 'concluída', 'concluídas')} · {ROTULO_SITUACAO[situacao]}
                        {filtrado && ` · ${projeto.etapas.length} no filtro`}
                      </span>
                    </button>
                  </div>
                  {aberto && (
                    <div className="lg-tabela-rolagem">
                      <table className="lg-tabela">
                        <colgroup>
                          {COLUNAS.map((c) => <col key={c.chave} style={{ width: c.largura }} />)}
                          {acoes && <col style={{ width: LARGURA_ACAO }} />}
                        </colgroup>
                        <thead><tr>{COLUNAS.map((c) => <th key={c.chave}>{c.rotulo}</th>)}{acoes && <th aria-label="Ações" />}</tr></thead>
                        <tbody>
                          {projeto.etapas.map((etapa) => (
                            <LinhaEtapa key={etapa.id} etapa={etapa} hoje={hoje} etiquetas={etiquetas} pessoas={opcoesPessoas}
                              acoes={acoes && {
                                mudar: (campos) => acoes.mudar(completo, etapa.id, campos),
                                excluir: () => acoes.excluir(completo, etapa),
                                etiquetas: acoes.etiquetas,
                              }} />
                          ))}
                          {acoes && <NovaEtapa colunas={COLUNAS.length} onCriar={(nome) => acoes.criar(completo, nome)} />}
                        </tbody>
                      </table>
                    </div>
                  )}
                </section>
              );
            })}
          </section>
        );
      })}
      {aba === 'quadro' && projetos !== null && projetos.length > 0 && !filtrados.length && <p className="lg-vazio">Nenhuma etapa para os filtros escolhidos.</p>}
    </main>
  );
}

function LinhaEtapa({ etapa, hoje, etiquetas, pessoas, acoes }: {
  etapa: Etapa;
  hoje: string;
  etiquetas: EtiquetaStatus[];
  pessoas: readonly Opcao[];
  /** null: só leitura (área gestao em 'ver'). */
  acoes: { mudar: (campos: Partial<CamposEtapa>) => void; excluir: () => void; etiquetas: (lista: EtiquetaStatus[]) => void } | null;
}) {
  const situacao = situacaoEtapa(etapa, hoje);
  const cor = CORES_SITUACAO[situacao];
  // "A validar" do Excel: o campo de data fica vazio e o aviso aparece ao lado, até alguém escolher a data.
  const aValidar = etapa.inicio === 'A validar' || etapa.prazo === 'A validar';
  const mudarPeriodo = ({ inicio, fim, adiamento }: AlteracaoPeriodo) => acoes?.mudar({
    inicio: inicio ?? (etapa.inicio === 'A validar' ? 'A validar' : null),
    prazo: fim ?? (etapa.prazo === 'A validar' ? 'A validar' : null),
    ...(adiamento ? { adiamento } : {}),
  });
  const status = statusExibido(etapa.status, etiquetas);
  const periodo = `${ehData(etapa.inicio) ? etapa.inicio.split('-').reverse().join('/') : '—'} → ${ehData(etapa.prazo) ? etapa.prazo.split('-').reverse().join('/') : '—'}`;
  return (
    <tr>
      <td className="lg-col-etapa">{acoes ? <CampoTexto valor={etapa.etapa} obrigatorio maximo={200} onSalvar={(nome) => acoes.mudar({ nome })} /> : <span className="gp2-texto">{etapa.etapa}</span>}</td>
      <td>{acoes ? <CampoTexto valor={etapa.comoFazer} maximo={1000} placeholder="Como fazer" onSalvar={(comoFazer) => acoes.mudar({ comoFazer })} /> : <span className="gp2-texto">{etapa.comoFazer}</span>}</td>
      <td>
        {acoes
          ? <CampoEscolhaVarios rotulo="Responsável" maximo={MAX_RESPONSAVEIS} opcoes={pessoas} valores={etapa.responsaveis.map((r) => ({ id: chavePessoa(r), nome: r.nome }))}
              onSalvar={(lista) => acoes.mudar({ responsaveis: lista.map(pessoaDaOpcao) })} />
          : <span className="gp2-texto">{nomesDe(etapa.responsaveis)}</span>}
      </td>
      <td>
        <span className="gp2-periodo">
          {acoes
            ? <CampoPeriodo inicio={ehData(etapa.inicio) ? etapa.inicio : null} fim={ehData(etapa.prazo) ? etapa.prazo : null} onSalvar={mudarPeriodo} />
            : <span className="gp2-texto">{periodo}</span>}
          {aValidar && <span className="gp2-a-validar" title={`Início ${etapa.inicio ?? '—'}, prazo ${etapa.prazo ?? '—'}`}>A validar</span>}
        </span>
      </td>
      <td className="lg-col-status">
        {acoes
          ? <CampoStatus valor={etapa.status} etiquetas={etiquetas} onSalvar={(novo) => acoes.mudar({ status: novo })} onSalvarEtiquetas={acoes.etiquetas} />
          : <span className="gp2-situacao" style={{ '--gp2-cor': status.cor } as CSSProperties}>{status.nome || '—'}</span>}
      </td>
      <td><span className="gp2-situacao" style={{ '--gp2-cor': cor.forte } as CSSProperties}>{ROTULO_SITUACAO[situacao]}</span></td>
      <td>{etapa.adiamento ? <span className="lg-adiamento" title={etapa.adiamento}>{etapa.adiamento}</span> : null}</td>
      {acoes && (
        <td className="lg-col-acao">
          <button type="button" className="lg-btn-icone" onClick={acoes.excluir} title="Excluir etapa" aria-label={`Excluir ${etapa.etapa}`}><DeleteOutlineRounded fontSize="small" /></button>
        </td>
      )}
    </tr>
  );
}

function NovaEtapa({ colunas, onCriar }: { colunas: number; onCriar: (nome: string) => void }) {
  const [texto, setTexto] = useState('');
  const criar = () => { const nome = texto.trim(); if (!nome) return; onCriar(nome); setTexto(''); };
  return (
    <tr className="lg-nova">
      <td colSpan={colunas + 1}>
        <span className="gp2-nova"><AddRounded fontSize="inherit" />
          <input className="lg-input lg-input-nova" value={texto} maxLength={200} placeholder="Adicionar etapa"
            onChange={(e) => setTexto(e.target.value)} onKeyDown={(e) => { if (e.key === 'Enter') criar(); if (e.key === 'Escape') setTexto(''); }} onBlur={criar} />
        </span>
      </td>
    </tr>
  );
}
