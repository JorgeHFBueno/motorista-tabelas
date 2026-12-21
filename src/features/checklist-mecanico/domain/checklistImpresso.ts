// Checklist impresso (2026-12-21; The Manuscript, 03_APLICACAO_WEB/06_REGISTROS_E_CHECKLISTS.md#checklist-impresso): a folha
// A4 de um checklist concluído, montada como HTML para uma janela própria. Página 1: dados, totais, avarias, os itens em
// duas colunas por parte (OK / AV / N/A) e as assinaturas; página 2, opcional: as fotos das avarias. Pura (recebe as URLs
// já resolvidas); teste em tests/checklist-impresso.test.ts.
import type { Checklist, ChecklistItem, ChecklistStatus } from '../../../services/checklist-normalizer';
import { CATALOGOS, PARTES, type CatalogoId } from './catalogo';

export type UrlsDaImpressao = {
  /** Logo da Ledur (endereço completo: a janela da impressão não tem a origem do app). */
  logo: string;
  /** Imagem da assinatura do motorista, quando assinada. */
  assinatura: string | null;
  /** Fotos das avarias por path no Storage; null = sem a página de fotos. */
  fotos: Map<string, string> | null;
};

export type ParteImpressa = { id: string; titulo: string; itens: ChecklistItem[] };

const escapar = (texto: string) => texto.replace(/[&<>"']/g, (c) => `&#${c.charCodeAt(0)};`);
const dataHora = new Intl.DateTimeFormat('pt-BR', { day: '2-digit', month: '2-digit', year: 'numeric', hour: '2-digit', minute: '2-digit' });
const data = new Intl.DateTimeFormat('pt-BR', { day: '2-digit', month: '2-digit', year: 'numeric' });
const numero = new Intl.NumberFormat('pt-BR');

/** Os itens por parte, na ordem das partes do catálogo e, dentro delas, na ordem gravada; parte desconhecida vai ao fim. */
export function partesDoChecklist(itens: ChecklistItem[]): ParteImpressa[] {
  const grupos = new Map<string, ChecklistItem[]>();
  for (const item of itens) {
    const parte = item.parte || 'geral';
    grupos.set(parte, [...(grupos.get(parte) ?? []), item]);
  }
  const conhecidas = PARTES.filter((p) => grupos.has(p.id)).map((p) => ({ id: p.id as string, titulo: p.titulo, itens: grupos.get(p.id)! }));
  const outras = [...grupos.entries()].filter(([id]) => !PARTES.some((p) => p.id === id))
    .map(([id, lista]) => ({ id, titulo: id === 'geral' ? 'Geral' : id.replace(/_/g, ' ').replace(/^./, (c) => c.toUpperCase()), itens: lista }));
  return [...conhecidas, ...outras];
}

/** Divide as partes em duas colunas, sem quebrar uma parte e com a menor diferença de itens entre elas (no empate, mais à esquerda). */
export function duasColunas(partes: ParteImpressa[]): [ParteImpressa[], ParteImpressa[]] {
  const total = partes.reduce((s, p) => s + p.itens.length, 0);
  let melhor = 0;
  let menorDiferenca = Infinity;
  let acumulado = 0;
  for (let i = 0; i <= partes.length; i += 1) {
    const diferenca = Math.abs(total - 2 * acumulado);
    if (diferenca <= menorDiferenca) { menorDiferenca = diferenca; melhor = i; } // no empate, a esquerda fica maior
    if (i < partes.length) acumulado += partes[i].itens.length;
  }
  return [partes.slice(0, melhor), partes.slice(melhor)];
}

const MARCA: Record<ChecklistStatus, string> = { ok: '✓', avaria: '✕', nao_se_aplica: '—' };

function tabelaDaParte(p: ParteImpressa): string {
  const marca = (item: ChecklistItem, status: ChecklistStatus) =>
    `<td class="m${item.status === status ? ` on ${status}` : ''}">${item.status === status ? MARCA[status] : ''}</td>`;
  const linhas = p.itens.map((i) => `<tr${i.status === 'avaria' ? ' class="lav"' : ''}><td class="t">${escapar(i.titulo)}${i.observacao ? `<div class="obs">${escapar(i.observacao)}</div>` : ''}</td>${marca(i, 'ok')}${marca(i, 'avaria')}${marca(i, 'nao_se_aplica')}</tr>`).join('');
  return `<table class="parte"><thead><tr><th class="t">${escapar(p.titulo)} <span>${p.itens.length}</span></th><th class="m">OK</th><th class="m">AV</th><th class="m">N/A</th></tr></thead><tbody>${linhas}</tbody></table>`;
}

const CSS = `@page{size:A4;margin:10mm 10mm 12mm;@bottom-right{content:"página " counter(page) " de " counter(pages);font:8px Arial,sans-serif;color:#7a838c}}
*{box-sizing:border-box}body{margin:0;font-family:Arial,Helvetica,sans-serif;color:#111;-webkit-print-color-adjust:exact;print-color-adjust:exact}
.folha{max-width:190mm;margin:0 auto}.folha+.folha{break-before:page}
@media screen{body{background:#8a929b;padding:10px 0}.folha{background:#fff;padding:10mm;margin:0 auto 14px;max-width:210mm;box-shadow:0 4px 18px rgba(0,0,0,.35)}}
.cab{display:flex;align-items:center;gap:12px;border-bottom:3px solid #12293B;padding-bottom:6px}
.cab img{height:34px}.cab h1{flex:1;margin:0;font-size:19px;color:#12293B;letter-spacing:.02em}.cab h1 small{display:block;font-size:10px;color:#5B5D5B;font-weight:400;letter-spacing:0}
.cab .quando{text-align:right;font-size:10px;color:#5B5D5B}.cab .quando b{display:block;font-size:13px;color:#12293B}
.dados{display:grid;grid-template-columns:1fr 1fr 1fr 1fr;border:1px solid #c9d1da;border-top:0;font-size:10px}
.dados div{padding:4px 7px;border-top:1px solid #c9d1da;border-right:1px solid #c9d1da}.dados div:last-child{border-right:0}
.dados span{display:block;color:#5B5D5B;font-size:8px;text-transform:uppercase;letter-spacing:.06em}.dados b{font-size:11px}.dados .larga{grid-column:span 2}
.resumo{display:flex;gap:8px;margin:7px 0;font-size:10px;align-items:center}
.pill{border-radius:999px;padding:3px 10px;font-weight:700}.pill.ok{background:#e3f3ec;color:#1f7a54}.pill.av{background:#f8e1e1;color:#a52f2f}.pill.na{background:#eceff2;color:#4a5560}
.resumo .leg{margin-left:auto;color:#5B5D5B}.antigo{border:1px solid #c9d1da;border-radius:999px;padding:2px 8px;color:#5B5D5B}
.avbox{border:1.5px solid #C13B3B;border-radius:6px;padding:5px 8px;margin-bottom:7px}
.avbox h2{margin:0 0 3px;font-size:11px;color:#C13B3B;text-transform:uppercase;letter-spacing:.06em}
.avbox ol{margin:0;padding-left:16px;font-size:10px}.avbox li{margin:1px 0}.avbox li i{color:#5B5D5B;font-style:normal}
.grade{display:grid;grid-template-columns:1fr 1fr;gap:8px;align-items:start}
table.parte{width:100%;border-collapse:collapse;font-size:9px;margin-bottom:5px;break-inside:avoid}
.parte th{background:#12293B;color:#fff;font-size:8.5px;text-transform:uppercase;letter-spacing:.06em;padding:3px 5px;text-align:center}
.parte th.t{text-align:left}.parte th.t span{opacity:.6;font-weight:400}
.parte td{border-bottom:1px solid #e1e6eb;padding:1.4px 5px;vertical-align:top;line-height:1.25}
.parte td.m{width:24px;text-align:center;border-left:1px solid #e1e6eb;font-weight:700;color:#999}
.parte td.on.ok{color:#2E9D6F}.parte td.on.avaria{color:#fff;background:#C13B3B}.parte td.on.nao_se_aplica{color:#5B5D5B}
.parte tr.lav td.t{font-weight:700;color:#a52f2f}.obs{font-size:8.5px;color:#5B5D5B;font-weight:400;font-style:italic;white-space:pre-wrap}
.ass{display:grid;grid-template-columns:1fr 1fr;gap:18px;margin-top:6px;font-size:10px;break-inside:avoid}
.ass .linha{border-top:1px solid #333;padding-top:3px;text-align:center}.ass img{height:46px;max-width:100%;display:block;margin:0 auto -2px;object-fit:contain}
.ass .vazio{height:42px;display:flex;align-items:flex-end;justify-content:center;color:#5B5D5B;font-size:9px;padding-bottom:3px}.ass small{color:#5B5D5B}
.rod{display:flex;justify-content:space-between;font-size:8px;color:#7a838c;border-top:1px solid #e1e6eb;padding-top:3px;margin-top:8px}
h2.sec{font-size:12px;color:#12293B;margin:10px 0 6px;text-transform:uppercase;letter-spacing:.06em}
.fotos{display:grid;grid-template-columns:repeat(2,1fr);gap:10px}
.fitem{border:1px solid #c9d1da;border-radius:6px;padding:6px;font-size:10px;break-inside:avoid}.fitem b{color:#a52f2f}
.fitem .fs{display:grid;grid-template-columns:1fr 1fr;gap:5px;margin-top:5px}.fitem img{width:100%;height:42mm;object-fit:cover;border-radius:3px;display:block;background:#eef1f4}`;

/** A folha inteira (HTML completo), pronta para `document.write` na janela da impressão. */
export function htmlDoChecklist(c: Checklist, urls: UrlsDaImpressao, impressoEm: Date): string {
  const saida = c.tipo === 'saida';
  const tipo = saida ? 'SAÍDA' : 'CHEGADA';
  const catalogo = CATALOGOS[c.catalogo as CatalogoId]?.titulo ?? '';
  const sub = [catalogo, c.migradoDoLegado ? 'Checklist antigo' : ''].filter(Boolean).join(' · ');
  const quando = c.concluidoEm ? dataHora.format(c.concluidoEm) : '—';
  const horimetro = c.medidor?.tipo === 'horimetro';
  const medidor = c.medidor?.valor != null ? numero.format(c.medidor.valor) : '—';
  const partes = partesDoChecklist(c.itens);
  const tituloDaParte = new Map(partes.map((p) => [p.id, p.titulo]));
  const avarias = c.itens.filter((i) => i.status === 'avaria');
  const [esquerda, direita] = duasColunas(partes);
  const endereco = `/mecanica/checklists/${c.id}`;
  const rodape = `<div class="rod"><span>Central Ledur · ${escapar(endereco)}</span><span>Impresso em ${escapar(dataHora.format(impressoEm))}</span></div>`;

  const dados = [
    `<div class="larga"><span>Veículo</span><b>${escapar(c.placa || '—')}</b>${c.veiculoNome ? ` — ${escapar(c.veiculoNome)}` : ''}</div>`,
    `<div><span>${horimetro ? 'Horímetro' : 'KM'}</span><b>${medidor}</b></div>`,
    `<div><span>Com guincho</span><b>${c.guincho ? 'Sim' : 'Não'}</b></div>`,
    saida ? `<div class="larga"><span>Obra</span><b>${escapar(c.obra || '—')}</b></div>` : '',
    `<div${saida ? '' : ' class="larga"'}><span>Motorista</span><b>${escapar(c.motorista || '—')}</b></div>`,
    `<div${saida ? '' : ' class="larga"'}><span>Feito por</span><b>${escapar(c.mecanico || '—')}</b></div>`,
  ].join('');

  const caixaAvarias = avarias.length
    ? `<div class="avbox"><h2>Avarias (${avarias.length})</h2><ol>${avarias.map((i) => `<li><b>${escapar(i.titulo)}</b> <i>· ${escapar(tituloDaParte.get(i.parte || 'geral') ?? '')}</i>${i.observacao ? ` — ${escapar(i.observacao)}` : ''}</li>`).join('')}</ol></div>`
    : '';

  const assinadaEm = c.assinadaDepoisEm ?? c.concluidoEm;
  const motorista = escapar(c.motorista || 'Motorista');
  const assinaturaMotorista = urls.assinatura
    ? `<div><img src="${escapar(urls.assinatura)}" alt="Assinatura"><div class="linha">${motorista} — motorista<br><small>${c.assinadaDepoisEm ? 'assinada depois' : 'assinado no app'}${assinadaEm ? ` em ${escapar(dataHora.format(assinadaEm))}` : ''}</small></div></div>`
    : `<div><div class="vazio">${c.assinaturaStatus === 'ausente' ? escapar(c.assinatura) : ''}</div><div class="linha">${motorista} — motorista</div></div>`;
  const assinaturas = `<div class="ass">${assinaturaMotorista}<div><div class="vazio"></div><div class="linha">${escapar(c.mecanico || 'Mecânico')} — mecânico</div></div></div>`;

  const pagina1 = `<section class="folha">
<div class="cab"><img src="${escapar(urls.logo)}" alt="Ledur"><h1>CHECKLIST DE ${tipo}${sub ? `<small>${escapar(sub)}</small>` : ''}</h1><div class="quando">Concluído em<b>${escapar(quando)}</b></div></div>
<div class="dados">${dados}</div>
<div class="resumo"><span class="pill ok">OK ${c.totais.ok}</span><span class="pill av">Avarias ${c.totais.avaria}</span><span class="pill na">Não se aplica ${c.totais.naoSeAplica}</span><span class="leg">✓ OK · ✕ Avaria · — Não se aplica</span></div>
${caixaAvarias}
<div class="grade"><div>${esquerda.map(tabelaDaParte).join('')}</div><div>${direita.map(tabelaDaParte).join('')}</div></div>
${assinaturas}
${rodape}
</section>`;

  const comFotos = urls.fotos ? avarias.filter((i) => i.fotos.some((f) => urls.fotos!.has(f.path))) : [];
  const pagina2 = comFotos.length ? `<section class="folha">
<div class="cab"><img src="${escapar(urls.logo)}" alt="Ledur"><h1>FOTOS DAS AVARIAS<small>Checklist de ${tipo.toLowerCase()} · ${escapar(c.placa || '—')} · ${c.concluidoEm ? escapar(data.format(c.concluidoEm)) : '—'}</small></h1></div>
<h2 class="sec">${comFotos.length} ${comFotos.length === 1 ? 'avaria' : 'avarias'} com foto</h2>
<div class="fotos">${comFotos.map((i) => `<div class="fitem"><b>${escapar(i.titulo)}</b> · ${escapar(tituloDaParte.get(i.parte || 'geral') ?? '')}${i.observacao ? `<div>${escapar(i.observacao)}</div>` : ''}<div class="fs">${i.fotos.filter((f) => urls.fotos!.has(f.path)).map((f) => `<img src="${escapar(urls.fotos!.get(f.path)!)}" alt="${escapar(i.titulo)}">`).join('')}</div></div>`).join('')}</div>
${rodape}
</section>` : '';

  return `<!DOCTYPE html><html lang="pt-BR"><head><meta charset="utf-8"><title>Checklist de ${tipo.toLowerCase()} ${escapar(c.placa)} ${c.concluidoEm ? escapar(data.format(c.concluidoEm)) : ''}</title><style>${CSS}</style></head><body>${pagina1}${pagina2}</body></html>`;
}
