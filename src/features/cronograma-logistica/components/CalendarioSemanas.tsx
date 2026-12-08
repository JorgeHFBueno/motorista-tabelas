import ChevronLeftRounded from '@mui/icons-material/ChevronLeftRounded';
import ChevronRightRounded from '@mui/icons-material/ChevronRightRounded';
import DateRangeRounded from '@mui/icons-material/DateRangeRounded';
import WarningAmberRounded from '@mui/icons-material/WarningAmberRounded';
import Popover from '@mui/material/Popover';
import { useLayoutEffect, useMemo, useRef, useState, type CSSProperties } from 'react';
import { barrasDaLinha, dicaDaBarra, linhasDoCalendario, primeiraSemana, type LinhasPor } from '../domain/calendario';
import { textoConflito } from '../domain/conflitos';
import { feriadoEm, fimDeSemana } from '../domain/feriados';
import type { CivilDate, Programacao } from '../domain/models';
import { ddmm, deslocarSemana, diasDoCalendario, inicioDaSemanaId, rotuloSemana, segundaDaSemana, semanaDoId, semanaIdDe, semanasEntre, somarDias } from '../domain/semanas';
import { COR_SEM_STATUS, statusExibido, textoEscuro } from '../domain/status';
import type { AcoesLogistica, CadastrosLogistica, ConflitosLogistica } from './contexto';

const DIAS_SEMANA = ['D', 'S', 'T', 'Q', 'Q', 'S', 'S'];
const MODOS: readonly (readonly [LinhasPor, string])[] = [['cod', 'Cod'], ['motorista', 'Motorista'], ['veiculo', 'Veículo']];

/** Feriado com cor forte; sábado e domingo com cor leve (domain/feriados.ts). */
const classeDoDia = (dia: CivilDate) => (feriadoEm(dia) ? 'is-feriado' : fimDeSemana(dia) ? 'is-fim-semana' : '');

export function CalendarioSemanas({ programacoes, hoje, cadastros, conflitos, acoes }: {
  programacoes: readonly Programacao[];
  hoje: CivilDate;
  cadastros: CadastrosLogistica;
  conflitos: ConflitosLogistica;
  acoes: AcoesLogistica;
}) {
  const [por, setPor] = useState<LinhasPor>('motorista');
  /** Clique direito na barra: a dica aberta e maior, ainda no calendário. */
  const [zoom, setZoom] = useState<{ ancora: HTMLElement; dica: string[]; avisos: string[] } | null>(null);
  /**
   * Alcance: desde o primeiro registro (o padrão, pedido da logística em 2026-12-08), começando na semana escolhida em
   * "De", ou as 4 semanas de antes. As opções ficam recolhidas no botão "Alcance".
   */
  const [historico, setHistorico] = useState(true);
  const [alcanceAberto, setAlcanceAberto] = useState(false);
  const [deEscolhida, setDeEscolhida] = useState<string | null>(null);
  const semanaAtual = semanaIdDe(hoje);
  const primeira = useMemo(() => primeiraSemana(programacoes), [programacoes]);
  const opcoesDe = useMemo(() => {
    const anterior = deslocarSemana(semanaAtual, -1);
    return semanasEntre(primeira && primeira < anterior ? primeira : anterior, semanaAtual);
  }, [primeira, semanaAtual]);
  const de = deEscolhida && opcoesDe.includes(deEscolhida) ? deEscolhida : opcoesDe[0];
  const dias = useMemo(() => diasDoCalendario(hoje, historico ? inicioDaSemanaId(de) : undefined), [hoje, historico, de]);
  const linhas = useMemo(() => linhasDoCalendario(programacoes, dias, por, cadastros), [programacoes, dias, por, cadastros]);
  const semanas = dias.filter((_, indice) => indice % 7 === 0).map((dia) => semanaDoId(semanaIdDe(dia)));
  const grade = { '--lg-dias': dias.length, '--lg-semanas': semanas.length } as CSSProperties;
  const rolagem = useRef<HTMLDivElement>(null);
  /**
   * Abre na data atual, como as 4 semanas (2026-12-08): a rolagem começa na segunda da semana anterior, com o histórico
   * à esquerda. Com uma semana escolhida em "De", começa nela.
   */
  const inicioVisivel = deEscolhida ? dias[0] : segundaDaSemana(somarDias(hoje, -7));
  useLayoutEffect(() => {
    const caixa = rolagem.current;
    const dia = caixa?.querySelector<HTMLElement>(`[data-dia="${inicioVisivel}"]`);
    const nomes = caixa?.querySelector<HTMLElement>('.lg-cal-canto');
    if (!caixa || !dia) return;
    caixa.scrollLeft += dia.getBoundingClientRect().left - caixa.getBoundingClientRect().left - caixa.clientLeft - (nomes?.offsetWidth ?? 0);
  }, [inicioVisivel, dias]);

  return (
    <div className="lg-calendario">
      <div className="lg-cal-barra">
        <span className="lg-cal-alcance">{ddmm(dias[0])} a {ddmm(dias.at(-1)!)}</span>
        <span className="lg-espaco" />
        <div className={`lg-cal-controles lg-cal-opcoes ${alcanceAberto ? '' : 'is-fechado'}`}>
          <button type="button" className="lg-cal-opcoes-botao" aria-expanded={alcanceAberto} title={alcanceAberto ? 'Recolher o alcance' : 'Mudar o alcance'} onClick={() => setAlcanceAberto(!alcanceAberto)}>
            <DateRangeRounded fontSize="inherit" />
            Alcance
            {alcanceAberto ? <ChevronLeftRounded fontSize="inherit" /> : <ChevronRightRounded fontSize="inherit" />}
          </button>
          {alcanceAberto && (
            <>
              <div className="lg-alternador" role="group" aria-label="Alcance">
                <button type="button" className={historico ? '' : 'is-active'} aria-pressed={!historico} onClick={() => setHistorico(false)}>4 semanas</button>
                <button type="button" className={historico ? 'is-active' : ''} aria-pressed={historico} onClick={() => setHistorico(true)}>Desde o primeiro registro</button>
              </div>
              {historico && (
                <label className="lg-cal-rotulo lg-cal-de">
                  De
                  <select value={de} onChange={(event) => setDeEscolhida(event.target.value)}>
                    {opcoesDe.map((id) => <option key={id} value={id}>{`${rotuloSemana(id)}/${semanaDoId(id).fim.slice(2, 4)}`}</option>)}
                  </select>
                </label>
              )}
            </>
          )}
        </div>
        <div className="lg-cal-controles">
          <span className="lg-cal-rotulo">Linhas por</span>
          <div className="lg-alternador" role="group" aria-label="Linhas por">
            {MODOS.map(([valor, rotulo]) => (
              <button type="button" key={valor} className={por === valor ? 'is-active' : ''} aria-pressed={por === valor} onClick={() => setPor(valor)}>{rotulo}</button>
            ))}
          </div>
        </div>
      </div>
      <div className="lg-cal-rolagem" ref={rolagem}>
        <div className="lg-cal-grade" style={grade}>
          <div className="lg-cal-cab">
            <div className="lg-cal-nome lg-cal-canto">{MODOS.find(([valor]) => valor === por)![1]}</div>
            <div className="lg-cal-semanas">
              {semanas.map((semana) => (
                <div key={semana.id} className={semana.id === semanaAtual ? 'is-atual' : ''}>
                  Semana {semana.numero}{semana.id === semanaAtual ? ' (atual)' : ''}
                </div>
              ))}
            </div>
            <div className="lg-cal-dias">
              {dias.map((dia) => {
                const diaSemana = new Date(`${dia}T00:00:00Z`).getUTCDay();
                const feriado = feriadoEm(dia);
                return (
                  <div key={dia} data-dia={dia} className={`${dia === hoje ? 'is-hoje ' : ''}${classeDoDia(dia)}`} title={feriado ? `Feriado: ${feriado}` : undefined}>
                    <small>{DIAS_SEMANA[diaSemana]}</small>{dia.slice(8, 10)}
                  </div>
                );
              })}
            </div>
          </div>
          {linhas.length === 0 && <div className="lg-vazio">Nenhuma programação com data {historico ? 'neste período' : 'nestas 4 semanas'}.</div>}
          {linhas.map((linha) => {
            const { barras, faixas } = barrasDaLinha(linha.programacoes, dias);
            return (
              <div className="lg-cal-linha" key={linha.chave} style={{ '--lg-faixas': faixas } as CSSProperties}>
                <div className="lg-cal-nome" title={linha.nome}>{linha.nome}</div>
                <div className="lg-cal-trilho">
                  {dias.map((dia, indice) => (
                    <i key={dia} className={`lg-cal-celula ${dia === hoje ? 'is-hoje' : ''} ${classeDoDia(dia)} ${indice % 7 === 0 ? 'is-segunda' : ''}`} />
                  ))}
                  {barras.map((barra) => {
                    const { programacao } = barra;
                    const lista = conflitos.get(programacao.id) ?? [];
                    const obra = programacao.obra ? cadastros.nomeObra(programacao.obra.id, programacao.obra.nome) : null;
                    const cor = statusExibido(programacao.status, cadastros.etiquetas).cor;
                    const dica = dicaDaBarra(programacao, por, linha.chave, cadastros);
                    const avisos = lista.map((conflito) => `⚠ ${textoConflito(conflito)}`);
                    const titulo = [...dica, ...avisos].join('\n');
                    return (
                      <button
                        type="button"
                        key={programacao.id}
                        className={`lg-cal-barra-item ${textoEscuro(cor) ? 'is-texto-escuro' : ''} ${lista.length ? 'is-conflito' : ''} ${barra.cortadaAntes ? 'is-cortada-antes' : ''} ${barra.cortadaDepois ? 'is-cortada-depois' : ''}`}
                        style={{
                          '--lg-cor': cor,
                          left: `calc(${barra.de} * var(--lg-dia))`,
                          width: `calc(${barra.ate - barra.de + 1} * var(--lg-dia) - 4px)`,
                          top: `calc(${barra.faixa} * var(--lg-faixa) + 4px)`,
                        } as CSSProperties}
                        title={titulo}
                        onClick={() => acoes.abrir(programacao.id)}
                        onContextMenu={(event) => { event.preventDefault(); setZoom({ ancora: event.currentTarget, dica, avisos }); }}
                      >
                        {lista.length > 0 && <WarningAmberRounded fontSize="inherit" />}
                        <span>{obra ?? 'Sem obra'}</span>
                      </button>
                    );
                  })}
                </div>
              </div>
            );
          })}
        </div>
      </div>
      <Legenda cadastros={cadastros} />
      <Popover
        open={zoom !== null}
        anchorEl={zoom?.ancora}
        onClose={() => setZoom(null)}
        anchorOrigin={{ vertical: 'bottom', horizontal: 'left' }}
        slotProps={{ paper: { className: 'lg-cal-zoom' } }}
      >
        {zoom && (
          <>
            {zoom.dica.map((linha, indice) => <p key={linha} className={indice === 0 ? 'lg-cal-zoom-titulo' : ''}>{linha}</p>)}
            {zoom.avisos.map((linha) => <p key={linha} className="lg-cal-zoom-conflito">{linha}</p>)}
          </>
        )}
      </Popover>
    </div>
  );
}

/** Cor de cada status (as etiquetas da lista editável) e a cinza de sem status. */
function Legenda({ cadastros }: { cadastros: CadastrosLogistica }) {
  return (
    <div className="lg-cal-legenda" aria-label="Legenda de status">
      <span className="lg-cal-rotulo">Status</span>
      {[...cadastros.etiquetas.map((etiqueta) => ({ chave: etiqueta.id, nome: etiqueta.nome, cor: etiqueta.cor })), { chave: '__sem__', nome: 'Sem status', cor: COR_SEM_STATUS }].map((item) => (
        <span key={item.chave} className="lg-cal-legenda-item"><i style={{ background: item.cor }} />{item.nome}</span>
      ))}
    </div>
  );
}
