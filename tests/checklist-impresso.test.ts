import assert from 'node:assert/strict';
import test from 'node:test';
import { duasColunas, htmlDoChecklist, partesDoChecklist } from '../src/features/checklist-mecanico/domain/checklistImpresso';
import { normalizarChecklist } from '../src/services/checklist-normalizer';

const item = (parte: string, titulo: string, status = 'ok', extra: Record<string, unknown> = {}) => ({ itemId: `${parte}_${titulo}`, parte, titulo, status, ...extra });

const checklist = (raw: Record<string, unknown> = {}) => normalizarChecklist({
  tipo: 'saida',
  catalogo: 'veiculos',
  item_frota_id: 'v-1',
  item_frota_snapshot: { identificador: 'IVK1A23', nome: 'Caminhão <Munck>' },
  medidor: { tipo: 'km', valor: 184320 },
  guincho: true,
  motoristaOperador: { nome: 'João da Silva' },
  id_obra_snap: { siglaObra: 'ARP', nomeObra: 'Alto Rio Pequeno' },
  criadoPor: { nome: 'Carlos Mecânico' },
  concluidoEm: new Date(2026, 11, 17, 7, 42),
  assinatura: { status: 'assinada', path: 'checklists-v2/x/assinatura.png' },
  totais: { ok: 3, avaria: 1, naoSeAplica: 1 },
  itens: [
    item('traseira', 'Luzes de freio', 'avaria', { observacao: 'Lâmpada queimada', fotos: [{ path: 'f/1.jpg' }, { path: 'f/2.jpg' }] }),
    item('frente', 'Farol esquerdo'),
    item('frente', 'Farol direito'),
    item('lateral_esquerda', 'Pneu bitruck', 'nao_se_aplica'),
    item('guincho', 'Óleo do guincho'),
  ],
  ...raw,
}, 'abc123');

const URLS = { logo: 'https://app/logo-ledur.jpg', assinatura: 'https://st/assinatura.png', fotos: null };

test('partes: na ordem do catálogo, itens na ordem gravada, desconhecida ao fim', () => {
  const c = checklist({ itens: [item('traseira', 'A'), item('frente', 'B'), item('outra_parte', 'C'), item('frente', 'D')] });
  assert.deepEqual(partesDoChecklist(c.itens).map((p) => [p.titulo, p.itens.map((i) => i.titulo)]), [
    ['Frente', ['B', 'D']], ['Traseira', ['A']], ['Outra parte', ['C']],
  ]);
});

test('duas colunas: sem quebrar parte, com a menor diferença', () => {
  const p = (id: string, n: number) => ({ id, titulo: id, itens: Array.from({ length: n }, () => checklist().itens[1]) });
  const [a, b] = duasColunas([p('frente', 9), p('le', 13), p('ld', 13), p('tras', 12), p('mec', 23), p('guincho', 4)]);
  assert.deepEqual([a.map((x) => x.id), b.map((x) => x.id)], [['frente', 'le', 'ld'], ['tras', 'mec', 'guincho']]);
  assert.deepEqual(duasColunas([]), [[], []]);
  assert.deepEqual(duasColunas([p('so', 5)]).map((col) => col.length), [1, 0]);
});

test('folha da saída: dados, totais, avarias, marcas e assinatura; textos escapados', () => {
  const html = htmlDoChecklist(checklist(), URLS, new Date(2026, 11, 21, 9, 15));
  assert.match(html, /CHECKLIST DE SAÍDA<small>Veículos<\/small>/);
  assert.match(html, /Concluído em<b>17\/12\/2026, 07:42<\/b>|Concluído em<b>17\/12\/2026 07:42<\/b>/);
  assert.match(html, /Caminhão &#60;Munck&#62;/);
  assert.doesNotMatch(html, /<Munck>/);
  assert.match(html, /<span>KM<\/span><b>184\.320<\/b>/);
  assert.match(html, /<span>Obra<\/span><b>ARP — Alto Rio Pequeno<\/b>/);
  assert.match(html, /OK 3<\/span><span class="pill av">Avarias 1<\/span><span class="pill na">Não se aplica 1/);
  assert.match(html, /<h2>Avarias \(1\)<\/h2><ol><li><b>Luzes de freio<\/b> <i>· Traseira<\/i> — Lâmpada queimada<\/li>/);
  assert.match(html, /<td class="m on avaria">✕<\/td>/);
  assert.match(html, /<td class="m on nao_se_aplica">—<\/td>/);
  assert.match(html, /<img src="https:\/\/st\/assinatura.png" alt="Assinatura"><div class="linha">João da Silva — motorista/);
  assert.match(html, /Carlos Mecânico — mecânico/);
  assert.match(html, /Central Ledur · \/mecanica\/checklists\/abc123/);
  assert.doesNotMatch(html, /FOTOS DAS AVARIAS/);
});

test('chegada não tem obra; ausente mostra o motivo; sem avaria não tem a caixa', () => {
  const html = htmlDoChecklist(checklist({
    tipo: 'chegada', medidor: { tipo: 'horimetro', valor: 1284 }, assinatura: { status: 'ausente', motivo: 'Motorista saiu antes' },
    itens: [item('frente', 'Farol esquerdo')], totais: { ok: 1, avaria: 0, naoSeAplica: 0 },
  }), { ...URLS, assinatura: null }, new Date());
  assert.match(html, /CHECKLIST DE CHEGADA/);
  assert.doesNotMatch(html, /<span>Obra<\/span>/);
  assert.match(html, /<span>Horímetro<\/span><b>1\.284<\/b>/);
  assert.match(html, /Ausente — Motorista saiu antes/);
  assert.doesNotMatch(html, /class="avbox"/);
});

test('página de fotos: só com fotos pedidas, só as avarias que têm foto', () => {
  const fotos = new Map([['f/1.jpg', 'https://st/1.jpg'], ['f/2.jpg', 'https://st/2.jpg']]);
  const html = htmlDoChecklist(checklist(), { ...URLS, fotos }, new Date());
  assert.match(html, /FOTOS DAS AVARIAS<small>Checklist de saída · IVK1A23 · 17\/12\/2026<\/small>/);
  assert.match(html, /1 avaria com foto/);
  assert.equal((html.match(/<img src="https:\/\/st\/[12]\.jpg"/g) ?? []).length, 2);
  assert.doesNotMatch(htmlDoChecklist(checklist(), { ...URLS, fotos: new Map() }, new Date()), /FOTOS DAS AVARIAS/);
});
