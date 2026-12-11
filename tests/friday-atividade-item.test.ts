import { test } from 'node:test';
import assert from 'node:assert/strict';
import { atividadesDoItem } from '../src/features/friday-gestao-interna/util.ts';

// Atividade do quadro filtrada por item: o item 1 foi renomeado de "Obra Ibirubá" para "IBIRUBÁ 191/2026".
const lista = [
  { id: 6, item_id: 1, item_nome: 'IBIRUBÁ 191/2026' },
  { id: 5, item_id: 2, item_nome: 'PONTE PRETA 87/2026' },
  { id: 4, item_id: 1, item_nome: 'Obra Ibirubá' },
  { id: 3, item_id: null, item_nome: null },
  { id: 2, item_id: 3, item_nome: 'Ibirubá 185/2026' },
];

test('sem busca, mostra tudo', () => {
  assert.deepEqual(atividadesDoItem(lista, '  ').map(a => a.id), [6, 5, 4, 3, 2]);
});

test('ignora maiúsculas e acentos e traz as atividades com o nome antigo do mesmo item', () => {
  assert.deepEqual(atividadesDoItem(lista, 'ibiruba 191').map(a => a.id), [6, 4]);
});

test('todas as palavras precisam estar no nome; várias obras podem casar', () => {
  assert.deepEqual(atividadesDoItem(lista, 'IBIRUBÁ').map(a => a.id), [6, 4, 2]);
  assert.deepEqual(atividadesDoItem(lista, 'ponte 191').map(a => a.id), []);
});
