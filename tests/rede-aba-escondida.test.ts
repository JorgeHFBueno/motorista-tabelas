import assert from 'node:assert/strict';
import { test } from 'node:test';
import { ESCONDIDA_MS, pausarRedeNaAbaEscondida } from '../src/services/redeAbaEscondida';

// Aba falsa: visibilidade trocada à mão, relógios disparados à mão e o que a rede recebeu.
function aba(inicial: DocumentVisibilityState = 'visible') {
  let visibilidade = inicial;
  let aoMudar: () => void = () => undefined;
  const relogios = new Map<number, { fn: () => void; ms: number }>();
  let proximo = 1;
  let pendentes: Promise<void> = Promise.resolve();
  const chamadas: string[] = [];
  pausarRedeNaAbaEscondida({
    documento: {
      get visibilityState() { return visibilidade; },
      addEventListener: (_tipo, fn) => { aoMudar = fn; },
    },
    esperar: (fn, ms) => { relogios.set(proximo, { fn, ms }); return proximo++; },
    cancelar: (id) => { relogios.delete(id); },
    desligar: async () => { chamadas.push('desligar'); },
    ligar: async () => { chamadas.push('ligar'); },
    escritasPendentes: () => pendentes,
  });
  return {
    chamadas,
    relogios,
    mudar(v: DocumentVisibilityState) { visibilidade = v; aoMudar(); },
    segurarEscritas() { let soltar!: () => void; pendentes = new Promise((r) => { soltar = r; }); return () => soltar(); },
    async disparar() { const r = [...relogios.entries()]; relogios.clear(); for (const [, { fn }] of r) fn(); await new Promise((r) => setTimeout(r, 0)); },
  };
}

test('hidden tab leaves the Firestore network after 5 minutes and comes back when visible', async () => {
  const a = aba();
  assert.equal(a.relogios.size, 0, 'visible tab schedules nothing');
  a.mudar('hidden');
  assert.deepEqual([...a.relogios.values()].map((r) => r.ms), [ESCONDIDA_MS]);
  assert.equal(ESCONDIDA_MS, 5 * 60 * 1000);
  await a.disparar();
  assert.deepEqual(a.chamadas, ['desligar']);
  a.mudar('visible');
  assert.deepEqual(a.chamadas, ['desligar', 'ligar']);
});

test('coming back before 5 minutes keeps the network (nothing to switch on again)', async () => {
  const a = aba();
  a.mudar('hidden');
  a.mudar('visible');
  assert.equal(a.relogios.size, 0, 'the timer was cancelled');
  await a.disparar();
  assert.deepEqual(a.chamadas, []);
});

test('tab opened already hidden also leaves after 5 minutes', async () => {
  const a = aba('hidden');
  await a.disparar();
  assert.deepEqual(a.chamadas, ['desligar']);
});

test('waits for pending writes before leaving; visible meanwhile keeps the network', async () => {
  const a = aba();
  const soltar = a.segurarEscritas();
  a.mudar('hidden');
  await a.disparar();
  assert.deepEqual(a.chamadas, [], 'still waiting for the writes');
  a.mudar('visible');
  soltar();
  await new Promise((r) => setTimeout(r, 0));
  assert.deepEqual(a.chamadas, [], 'came back before the writes finished: never left');
});

test('hidden again after coming back: leaves again after another 5 minutes', async () => {
  const a = aba();
  a.mudar('hidden');
  await a.disparar();
  a.mudar('visible');
  a.mudar('hidden');
  await a.disparar();
  assert.deepEqual(a.chamadas, ['desligar', 'ligar', 'desligar']);
});
