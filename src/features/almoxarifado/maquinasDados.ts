import { connectFunctionsEmulator, httpsCallable } from 'firebase/functions';
import { functions } from '../../firebase';
import type { GastoErp, MaquinaErp, PessoaErp } from './maquinasDominio';

// As máquinas, as pessoas e os gastos de /almoxarifado/maquinas vêm do ERP pela Function almoxarifadoMaquinasErp (Queries 113,
// 114 e 54; cache de 10 minutos na Function). The Manuscript, 03_APLICACAO_WEB/19_ALMOXARIFADO.md#almoxarifadomaquinas.
if (import.meta.env.VITE_USE_FIREBASE_EMULATORS === 'true') {
  try { connectFunctionsEmulator(functions, '127.0.0.1', 5001); } catch { /* já conectado */ }
}

type Pedido = { acao: 'lista' } | { acao: 'gastos'; subcentro: string };
const chamar = <T>(pedido: Pedido) => httpsCallable<Pedido, T>(functions, 'almoxarifadoMaquinasErp')(pedido).then((r) => r.data);

/** Uma chamada por carregamento da tela; se falhar, tenta de novo na próxima vez. */
let lista: Promise<{ maquinas: MaquinaErp[]; pessoas: PessoaErp[] }> | null = null;
export function maquinasDoErp() {
  lista ??= chamar<{ maquinas?: MaquinaErp[]; pessoas?: PessoaErp[] }>({ acao: 'lista' })
    .then((r) => ({ maquinas: r.maquinas ?? [], pessoas: r.pessoas ?? [] }))
    .catch((err) => { lista = null; throw err; });
  return lista;
}

const gastos = new Map<string, Promise<GastoErp[]>>();
export function gastosDaMaquina(subcentro: string) {
  let atual = gastos.get(subcentro);
  if (!atual) {
    atual = chamar<{ gastos?: GastoErp[] }>({ acao: 'gastos', subcentro }).then((r) => r.gastos ?? []);
    gastos.set(subcentro, atual);
    atual.catch(() => gastos.delete(subcentro));
  }
  return atual;
}
