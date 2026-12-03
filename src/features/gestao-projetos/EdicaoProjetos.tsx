import AddRounded from '@mui/icons-material/AddRounded';
import ChevronRightRounded from '@mui/icons-material/ChevronRightRounded';
import DeleteOutlineRounded from '@mui/icons-material/DeleteOutlineRounded';
import ExpandMoreRounded from '@mui/icons-material/ExpandMoreRounded';
import { useMemo, useState, type CSSProperties } from 'react';
import { CampoEscolhaVarios, CampoPeriodo, CampoStatus, CampoTexto, type AlteracaoPeriodo, type Opcao } from '../cronograma-logistica/components/campos';
import { statusExibido, type EtiquetaStatus } from '../cronograma-logistica/domain/status';
import { criarEtapa, excluirEtapa, mudarEtapa, salvarEtiquetas, type CamposEtapa } from './projetosDados';
import {
  CORES_SITUACAO, ROTULO_SITUACAO, STATUS_CONCLUIDO, chavePessoa, ehData, nomesDe, responsaveis, situacaoEtapa, situacaoProjeto,
  type Etapa, type Objetivo, type Pessoa, type Projeto,
} from './projetosDominio';
import '../cronograma-logistica/logistica.css';
import './edicao-projetos.css';

/**
 * /gestao/projetos, aba Edição (pedido do responsável, 2026-12-03: a mescla das duas telas; o quadro veio do
 * /gestao/projetos2, que foi apagado): o quadro do Cronograma Logístico (CronoLog), com um grupo por projeto, a faixa
 * colorida e as etapas numa tabela de campos editáveis (os mesmos do CronoLog: texto, pessoas, período com o motivo ao
 * mudar o prazo e status com etiquetas). Os Objetivos agrupam os projetos; os filtros e o sumário são os da página.
 * Grava gestao-projetos (projetosDados.ts). A página só mostra a aba a quem edita a área gestao.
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

export function EdicaoProjetos({ projetos, todos, objetivos, etiquetas, pessoas, autor, hoje, onErro }: {
  /** Os projetos nos filtros da página. */
  projetos: readonly Projeto[];
  /** Os projetos inteiros (a gravação e o resumo do projeto usam todas as etapas, mesmo fora do filtro). */
  todos: readonly Projeto[];
  objetivos: readonly Objetivo[];
  etiquetas: EtiquetaStatus[];
  /** As pessoas ativas de funcionarios, para escolher os responsáveis. */
  pessoas: readonly { uid: string; nome: string }[];
  /** Quem grava; null enquanto carrega (os campos ficam como texto). */
  autor: Pessoa | null;
  hoje: string;
  onErro: (texto: string) => void;
}) {
  const [fechados, setFechados] = useState<ReadonlySet<number>>(() => new Set());
  const nomes = useMemo(() => responsaveis(todos), [todos]);
  // Quem escolher: as pessoas ativas e, para não sumirem da lista, as que já estão nas etapas (inclusive as só com o nome).
  const opcoesPessoas = useMemo<Opcao[]>(() => {
    const mapa = new Map<string, Opcao>(pessoas.map((p) => [p.uid, { id: p.uid, nome: p.nome }]));
    nomes.forEach((p) => { if (!mapa.has(chavePessoa(p))) mapa.set(chavePessoa(p), { id: chavePessoa(p), nome: p.uid ? p.nome : `${p.nome} (sem cadastro)` }); });
    return [...mapa.values()].sort((a, b) => a.nome.localeCompare(b.nome, 'pt-BR'));
  }, [pessoas, nomes]);

  const gravar = (acao: string, promessa: Promise<unknown>) => { promessa.catch((e) => onErro(`Não foi possível ${acao}: ${mensagem(e)}`)); };
  const acoes = autor ? {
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
    <div className="lg-pagina gp2-pagina">
      <div className="lg-barra">
        <span className="lg-espaco" />
        <button type="button" className="lg-btn" onClick={() => setFechados(new Set())}>Abrir todos</button>
        <button type="button" className="lg-btn" onClick={() => setFechados(new Set(todos.map((p) => p.id)))}>Recolher todos</button>
      </div>
      {objetivos.map((objetivo) => {
        const lista = projetos.filter((p) => p.objetivo === objetivo.numero);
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
                <section key={projeto.docId} className="lg-grupo" style={{ '--lg-cor-grupo': CORES_SITUACAO[situacao].forte } as CSSProperties}>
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
      {todos.length > 0 && !projetos.length && <p className="lg-vazio">Nenhuma etapa para os filtros escolhidos.</p>}
    </div>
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
