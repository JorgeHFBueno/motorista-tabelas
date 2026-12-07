import type { MestrePlanejado, ObraCronograma } from '../domain/models';
import { allocationWarnings, masterOtherObras, masterPeriodsForObra } from '../domain/masterPlanningDetails';
import { desmarcarNaoTrabalhado, normalizarNaoTrabalhados, podeJuntar, rotuloDias, type NaoTrabalhado } from '../domain/naoTrabalhados';
import { addDays, formatDateShort } from '../domain/temporal';
import { getMestreColor, getMestreKey } from '../domain/mestres';
import { rotuloUltimaAlteracao, type UltimaAlteracao } from '../domain/ultimaAlteracao';

const datas = (obra: ObraCronograma, item: MestrePlanejado) => `${formatDateShort(item.inicio)} → ${formatDateShort(allocationWarnings(obra, item).end)}`;
const range = (obra: ObraCronograma, item: MestrePlanejado) => `${datas(obra, item)} · ${rotuloDias(item)}`;
const trechoNT = (item: NaoTrabalhado) => item.dias === 1 ? formatDateShort(item.inicio) : `${formatDateShort(item.inicio)} → ${formatDateShort(addDays(item.inicio, item.dias - 1))}`;

/**
 * One allocated period: dates, total days, its NT stretches and, when editing is allowed, unmark them and "Juntar" with
 * the next period (only without conflict: it starts the next day and this one does not end in NT; never an apoio).
 */
function Periodo({ obra, item, next, selected, onSalvarNaoTrabalhados, onJuntar, alteracao }: { obra: ObraCronograma; item: MestrePlanejado; next?: MestrePlanejado; selected: boolean; alteracao?: UltimaAlteracao; onSalvarNaoTrabalhados?: (localId: string, naoTrabalhados: NaoTrabalhado[] | undefined) => void; onJuntar?: (primeiroId: string, segundoId: string) => void }) {
  const nt = normalizarNaoTrabalhados(item) ?? [];
  return <li className={selected ? 'is-selected' : undefined}>
    <div className="co-period-line"><strong>{datas(obra, item)}</strong><span>{item.apoio ? 'Apoio' : rotuloDias(item)}</span></div>
    {nt.length > 0 && <div className="co-nt-list" aria-label="Dias não trabalhados">{nt.map((trecho) => <span key={trecho.inicio} className="co-nt-chip" title={`Não trabalhado: ${trecho.dias} ${trecho.dias === 1 ? 'dia' : 'dias'}`}>NT {trechoNT(trecho)}{onSalvarNaoTrabalhados && <button type="button" aria-label={`Tirar NT ${trechoNT(trecho)}`} title="Tirar este NT" onClick={() => onSalvarNaoTrabalhados(item.localId, desmarcarNaoTrabalhado(item, trecho))}>×</button>}</span>)}</div>}
    {onJuntar && next && !item.apoio && !next.apoio && podeJuntar(item, next) && <button type="button" className="co-inline-action co-period-join" title="Junta este período com o seguinte, que começa no dia seguinte" onClick={() => onJuntar(item.localId, next.localId)}>Juntar com o próximo período</button>}
    {rotuloUltimaAlteracao(alteracao) && <small className="co-period-editor">{rotuloUltimaAlteracao(alteracao)}</small>}
  </li>;
}

/**
 * Body of the "Mestres" tab of the work panel (PainelObra): one mestre of the LOTE at a time (the clicked one, or the
 * first), chosen in the chips; its periods (NT, Juntar, the highlighted one that Del removes) and where else it is.
 */
export function MestreDetalhe({ obra, obras, masterKey, selectedLocalId, allKeys, onSelecionarMestre, onSalvarNaoTrabalhados, onJuntar, ultimasAlteracoes }: { ultimasAlteracoes?: ReadonlyMap<string, UltimaAlteracao>; obra: ObraCronograma; obras: ObraCronograma[]; masterKey: string | null; selectedLocalId: string | null; allKeys: string[]; onSelecionarMestre: (key: string) => void; onSalvarNaoTrabalhados?: (localId: string, naoTrabalhados: NaoTrabalhado[] | undefined) => void; onJuntar?: (primeiroId: string, segundoId: string) => void }) {
  // Apoios ("ajuda por fora") received by this LOTE are listed with the mestre too (labelled Apoio).
  const grupos = obra.mestresPlanejados.filter((item) => item.apoio && item.tempoPlanejado > 0).reduce((lista, item) => {
    const key = item.mestreKey ?? getMestreKey(item);
    const grupo = lista.find((group) => group.key === key);
    if (grupo) grupo.periods = [...grupo.periods, item].sort((a, b) => a.inicio.localeCompare(b.inicio));
    else lista.push({ key, nome: item.nome, periods: [item] });
    return lista;
  }, masterPeriodsForObra(obra));
  const current = grupos.find((group) => group.key === masterKey) ?? (masterKey ? undefined : grupos[0]);
  if (!current) return <p className="co-muted">{grupos.length ? 'Este período não está mais no LOTE.' : 'Sem mestre planejado. O mestre inicial não gera ocupação.'}</p>;
  const others = masterOtherObras(obras, obra.id, current.key);
  return <>
    <div className="co-painel-mestres" role="group" aria-label="Mestres deste LOTE">{grupos.map((group) => { const cor = getMestreColor(group.key, allKeys); const ativo = group.key === current.key; return <button key={group.key} type="button" className={`co-painel-mestre ${ativo ? 'is-ativo' : ''}`} aria-pressed={ativo} style={ativo ? { background: cor.background, borderColor: cor.background, color: cor.text } : { borderColor: cor.background }} onClick={() => onSelecionarMestre(group.key)}>{group.nome}</button>; })}</div>
    <section><h3>Períodos alocados</h3><ul className="co-period-details">{current.periods.map((item, index) => <Periodo key={item.localId} obra={obra} item={item} next={current.periods[index + 1]} selected={item.localId === selectedLocalId} onSalvarNaoTrabalhados={onSalvarNaoTrabalhados} onJuntar={onJuntar} alteracao={ultimasAlteracoes?.get(item.localId)} />)}</ul>{selectedLocalId && current.periods.some((item) => item.localId === selectedLocalId) && <p className="co-muted co-shortcut-hint"><kbd>Del</kbd> remove o período destacado · <kbd>Ctrl</kbd>+<kbd>Z</kbd> desfaz</p>}{onSalvarNaoTrabalhados && <p className="co-muted co-shortcut-hint">Dia não trabalhado: na escala <strong>Dias</strong>, arraste o <span className="co-nt-chip co-nt-chip--inline">NT</span> da barra de mestres até o dia e estique pelas pontas.</p>}</section>
    <section><h3>Também está</h3>{others.length ? <div className="co-other-works">{others.map(({ obra: other, periods }) => <article key={other.id}><strong>{other.nomeObra}</strong>{periods.map((item) => <span key={item.localId}>{range(other, item)}</span>)}</article>)}</div> : <p className="co-muted">Nenhuma outra obra planejada.</p>}</section>
  </>;
}
