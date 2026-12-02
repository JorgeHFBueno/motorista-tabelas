import { useMemo, useState, type CSSProperties } from 'react';
import { feriadoEm, fimDeSemana } from '../cronograma-logistica/domain/feriados';
import { statusExibido, textoEscuro, type EtiquetaStatus } from '../cronograma-logistica/domain/status';
import { addDays } from '../cronograma-obras/domain/temporal';
import { ROTULO_SITUACAO, chavePessoa, ehData, intervaloCalendario, nomesDe, situacaoEtapa, textoData, type Etapa, type Objetivo, type Pessoa, type Projeto } from './projetosDominio';

/**
 * /gestao/projetos2, aba Calendário: o calendário do CronoLog (CalendarioSemanas) para as etapas. Uma linha por projeto,
 * responsável ou objetivo; as etapas como barras na cor do Status, em faixas quando se sobrepõem. Como o plano vai até
 * 2028, o alcance escolhe 12 semanas (com os dias), 6 meses ou o plano todo, e a largura do dia diminui junto.
 */
/** Projeto com as etapas do filtro; `indices` são as posições delas no projeto inteiro (para o número 5.3). */
type ProjetoCal = Projeto & { indices?: readonly number[] };
type LinhasPor = 'projeto' | 'responsavel' | 'objetivo';
type Alcance = '12s' | '6m' | 'tudo';
const MODOS: ReadonlyArray<[LinhasPor, string]> = [['projeto', 'Projeto'], ['responsavel', 'Responsável'], ['objetivo', 'Objetivo']];
const ALCANCES: ReadonlyArray<[Alcance, string]> = [['12s', '12 semanas'], ['6m', '6 meses'], ['tudo', 'Plano todo']];
const LARGURA_DIA: Record<Alcance, number> = { '12s': 36, '6m': 12, tudo: 4 };
const DIAS_SEMANA = ['D', 'S', 'T', 'Q', 'Q', 'S', 'S'];
const MESES = ['JAN', 'FEV', 'MAR', 'ABR', 'MAI', 'JUN', 'JUL', 'AGO', 'SET', 'OUT', 'NOV', 'DEZ'];

const diaNum = (d: string) => Date.UTC(Number(d.slice(0, 4)), Number(d.slice(5, 7)) - 1, Number(d.slice(8, 10))) / 864e5;
const diaDaSemana = (d: string) => new Date(`${d}T00:00:00Z`).getUTCDay();
const segundaDe = (d: string) => addDays(d, -((diaDaSemana(d) + 6) % 7));
const semanaIso = (d: string) => {
  const t = new Date(`${d}T00:00:00Z`);
  t.setUTCDate(t.getUTCDate() + 4 - (t.getUTCDay() || 7));
  return Math.ceil(((t.getTime() - Date.UTC(t.getUTCFullYear(), 0, 1)) / 864e5 + 1) / 7);
};

/** Dias do alcance: 12 semanas e 6 meses a partir da segunda da semana passada; o plano todo, do mês da 1ª data ao da última. */
function diasDoAlcance(alcance: Alcance, hoje: string, projetos: readonly ProjetoCal[]): string[] {
  const { inicio, fim } = alcance === 'tudo'
    ? intervaloCalendario(projetos, hoje)
    : { inicio: segundaDe(addDays(hoje, -7)), fim: addDays(segundaDe(addDays(hoje, -7)), alcance === '12s' ? 83 : 181) };
  return Array.from({ length: diaNum(fim) - diaNum(inicio) + 1 }, (_, i) => addDays(inicio, i));
}

type Barra = { projeto: ProjetoCal; etapa: Etapa; numero: string; de: number; ate: number; faixa: number; cortadaAntes: boolean; cortadaDepois: boolean };

/** Barras das etapas no alcance (só com o prazo: 1 dia no prazo; prazo antes do início ou sem data: fora), em faixas. */
function barrasDaLinha(itens: ReadonlyArray<{ projeto: ProjetoCal; etapa: Etapa; numero: string }>, dias: readonly string[]) {
  const primeiro = diaNum(dias[0]);
  const fimDaFaixa: number[] = [];
  const barras: Barra[] = itens.flatMap(({ projeto, etapa, numero }) => {
    if (!ehData(etapa.prazo) || (ehData(etapa.inicio) && etapa.prazo < etapa.inicio)) return [];
    const ini = diaNum(ehData(etapa.inicio) ? etapa.inicio : etapa.prazo) - primeiro;
    const fim = diaNum(etapa.prazo) - primeiro;
    if (fim < 0 || ini > dias.length - 1) return [];
    return [{ projeto, etapa, numero, de: Math.max(0, ini), ate: Math.min(dias.length - 1, fim), faixa: 0, cortadaAntes: ini < 0, cortadaDepois: fim > dias.length - 1 }];
  }).sort((a, b) => a.de - b.de || a.ate - b.ate).map((barra) => {
    let faixa = fimDaFaixa.findIndex((fim) => fim < barra.de);
    if (faixa < 0) faixa = fimDaFaixa.length;
    fimDaFaixa[faixa] = barra.ate;
    return { ...barra, faixa };
  });
  return { barras, faixas: Math.max(1, fimDaFaixa.length) };
}

export function CalendarioProjetos2({ projetos, objetivos, hoje, etiquetas, pessoas, onAbrirProjeto }: {
  projetos: readonly ProjetoCal[];
  objetivos: readonly Objetivo[];
  hoje: string;
  etiquetas: readonly EtiquetaStatus[];
  /** Responsáveis em ordem (os de mais etapas primeiro). */
  pessoas: readonly Pessoa[];
  onAbrirProjeto: (id: number) => void;
}) {
  const [por, setPor] = useState<LinhasPor>('projeto');
  const [alcance, setAlcance] = useState<Alcance>('6m');
  const dias = useMemo(() => diasDoAlcance(alcance, hoje, projetos), [alcance, hoje, projetos]);
  const dia = LARGURA_DIA[alcance];
  const comDias = alcance === '12s';
  const iHoje = dias.indexOf(hoje);
  const primeiraSegunda = dias.findIndex((d) => diaDaSemana(d) === 1);

  const linhas = useMemo(() => {
    const itens = projetos.flatMap((projeto) => projeto.etapas.map((etapa, i) => ({ projeto, etapa, numero: `${projeto.id}.${(projeto.indices?.[i] ?? i) + 1}` })));
    if (por === 'projeto') return projetos.map((p) => ({ chave: `p${p.id}`, nome: `${p.id}. ${p.nome}`, itens: itens.filter((i) => i.projeto.id === p.id) }));
    if (por === 'objetivo') return objetivos.flatMap((o) => { const lista = itens.filter((i) => i.projeto.objetivo === o.numero); return lista.length ? [{ chave: `o${o.numero}`, nome: `${o.numero}. ${o.titulo}`, itens: lista }] : []; });
    return pessoas.flatMap((p) => { const lista = itens.filter((i) => i.etapa.responsaveis.some((r) => chavePessoa(r) === chavePessoa(p))); return lista.length ? [{ chave: `r${chavePessoa(p)}`, nome: p.nome, itens: lista }] : []; });
  }, [projetos, por, objetivos, pessoas]);
  const semData = projetos.reduce((t, p) => t + p.etapas.filter((e) => !ehData(e.prazo) || (ehData(e.inicio) && e.prazo! < e.inicio)).length, 0);

  // Meses (linha de cima) e semanas ou dias (linha de baixo), com o ano quando o alcance cruza o ano.
  const meses = useMemo(() => {
    const grupos: Array<{ chave: string; de: number; total: number }> = [];
    dias.forEach((d, i) => { const ultimo = grupos.at(-1); if (ultimo?.chave === d.slice(0, 7)) ultimo.total += 1; else grupos.push({ chave: d.slice(0, 7), de: i, total: 1 }); });
    return grupos;
  }, [dias]);
  const segundas = useMemo(() => dias.flatMap((d, i) => (diaDaSemana(d) === 1 ? [{ d, i }] : [])), [dias]);
  // Fundo das linhas sem as células de cada dia (6 meses e plano todo): a linha de cada segunda.
  const fundo: CSSProperties | undefined = comDias ? undefined : {
    backgroundImage: `repeating-linear-gradient(to right, var(--lg-borda-suave) 0 1px, transparent 1px ${7 * dia}px)`,
    backgroundPosition: `${primeiraSegunda * dia}px 0`,
  };
  const grade = { '--lg-dias': dias.length, '--lg-dia': `${dia}px` } as CSSProperties;

  return (
    <div className="lg-calendario gp2-cal">
      <div className="lg-cal-barra">
        <span className="lg-cal-alcance">{textoData(dias[0])} a {textoData(dias.at(-1)!)}</span>
        <span className="lg-espaco" />
        <div className="lg-cal-controles">
          <span className="lg-cal-rotulo">Alcance</span>
          <div className="lg-alternador" role="group" aria-label="Alcance">
            {ALCANCES.map(([valor, rotulo]) => <button type="button" key={valor} className={alcance === valor ? 'is-active' : ''} aria-pressed={alcance === valor} onClick={() => setAlcance(valor)}>{rotulo}</button>)}
          </div>
        </div>
        <div className="lg-cal-controles">
          <span className="lg-cal-rotulo">Linhas por</span>
          <div className="lg-alternador" role="group" aria-label="Linhas por">
            {MODOS.map(([valor, rotulo]) => <button type="button" key={valor} className={por === valor ? 'is-active' : ''} aria-pressed={por === valor} onClick={() => setPor(valor)}>{rotulo}</button>)}
          </div>
        </div>
      </div>
      <div className="lg-cal-rolagem">
        <div className="lg-cal-grade gp2-cal-grade" style={grade}>
          <div className="lg-cal-cab">
            <div className="lg-cal-nome lg-cal-canto">{MODOS.find(([valor]) => valor === por)![1]}</div>
            <div className="gp2-cal-meses">
              {meses.map((m) => (
                <div key={m.chave} style={{ left: m.de * dia, width: m.total * dia }} title={`${MESES[Number(m.chave.slice(5)) - 1]}/${m.chave.slice(2, 4)}`}>
                  {m.total * dia >= 44 ? `${MESES[Number(m.chave.slice(5)) - 1]}/${m.chave.slice(2, 4)}` : ''}
                </div>
              ))}
            </div>
            {comDias ? (
              <div className="lg-cal-dias">
                {dias.map((d) => {
                  const feriado = feriadoEm(d);
                  return <div key={d} className={`${d === hoje ? 'is-hoje ' : ''}${feriado ? 'is-feriado' : fimDeSemana(d) ? 'is-fim-semana' : ''}`} title={feriado ? `Feriado: ${feriado}` : undefined}><small>{DIAS_SEMANA[diaDaSemana(d)]}</small>{d.slice(8, 10)}</div>;
                })}
              </div>
            ) : (
              <div className="gp2-cal-semanas">
                {segundas.map(({ d, i }) => (
                  <div key={d} className={iHoje >= i && iHoje < i + 7 ? 'is-atual' : ''} style={{ left: i * dia, width: 7 * dia }} title={`Semana ${semanaIso(d)} (de ${textoData(d)})`}>
                    {7 * dia >= 60 ? `S${semanaIso(d)}` : semanaIso(d)}
                  </div>
                ))}
              </div>
            )}
          </div>
          {linhas.length === 0 && <div className="lg-vazio">Nenhuma etapa para os filtros escolhidos.</div>}
          {linhas.map((linha) => {
            const { barras, faixas } = barrasDaLinha(linha.itens, dias);
            return (
              <div className="lg-cal-linha" key={linha.chave} style={{ '--lg-faixas': faixas } as CSSProperties}>
                <div className="lg-cal-nome" title={linha.nome}>{linha.nome}</div>
                <div className="lg-cal-trilho" style={fundo}>
                  {comDias && dias.map((d, i) => (
                    <i key={d} className={`lg-cal-celula ${d === hoje ? 'is-hoje' : ''} ${feriadoEm(d) ? 'is-feriado' : fimDeSemana(d) ? 'is-fim-semana' : ''} ${i === primeiraSegunda || (i - primeiraSegunda) % 7 === 0 ? 'is-segunda' : ''}`} />
                  ))}
                  {!comDias && iHoje >= 0 && <span className="gp2-cal-hoje" style={{ left: iHoje * dia, width: Math.max(2, dia) }} />}
                  {barras.map((barra) => {
                    const { etapa, projeto } = barra;
                    const cor = statusExibido(etapa.status, etiquetas).cor;
                    const situacao = ROTULO_SITUACAO[situacaoEtapa(etapa, hoje)];
                    const rotulo = por === 'projeto' ? etapa.etapa : `${barra.numero} ${etapa.etapa}`;
                    const dica = [`${projeto.id}. ${projeto.nome}`, `${barra.numero} ${etapa.etapa}`, `${textoData(etapa.inicio)} → ${textoData(etapa.prazo)}`, `${nomesDe(etapa.responsaveis) || 'Sem responsável'} · ${statusExibido(etapa.status, etiquetas).nome} (${situacao})`, etapa.comoFazer ? `Como fazer: ${etapa.comoFazer}` : '', 'Clique para abrir o projeto no Quadro'].filter(Boolean).join('\n');
                    return (
                      <button
                        type="button"
                        key={`${projeto.docId}-${etapa.id}`}
                        className={`lg-cal-barra-item ${textoEscuro(cor) ? 'is-texto-escuro' : ''} ${barra.cortadaAntes ? 'is-cortada-antes' : ''} ${barra.cortadaDepois ? 'is-cortada-depois' : ''} ${situacaoEtapa(etapa, hoje) === 'atrasada' ? 'is-conflito' : ''}`}
                        style={{ '--lg-cor': cor, left: `calc(${barra.de} * var(--lg-dia))`, width: `max(6px, calc(${barra.ate - barra.de + 1} * var(--lg-dia) - 4px))`, top: `calc(${barra.faixa} * var(--lg-faixa) + 4px)` } as CSSProperties}
                        title={dica}
                        onClick={() => onAbrirProjeto(projeto.id)}
                      >
                        <span>{rotulo}</span>
                      </button>
                    );
                  })}
                </div>
              </div>
            );
          })}
        </div>
      </div>
      <div className="lg-cal-legenda" aria-label="Legenda de status">
        <span className="lg-cal-rotulo">Status</span>
        {etiquetas.map((e) => <span key={e.id} className="lg-cal-legenda-item"><i style={{ background: e.cor }} />{e.nome}</span>)}
        <span className="lg-cal-legenda-item"><i className="gp2-cal-legenda-vencido" />Prazo vencido (contorno vermelho)</span>
        {semData > 0 && <span className="lg-cal-rotulo">· {semData} {semData === 1 ? 'etapa sem data (ou com o prazo antes do início) fica' : 'etapas sem data (ou com o prazo antes do início) ficam'} fora do calendário</span>}
      </div>
    </div>
  );
}
