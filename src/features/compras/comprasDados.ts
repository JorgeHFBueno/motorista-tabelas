import { httpsCallable } from 'firebase/functions';
import { functions } from '../../firebase';

// Gestão › Compras: o retrato inteiro pela Function comprasRetrato (functions/compras.ts), uma leitura ao abrir a tela. Nada é gravado.
const retrato = httpsCallable<void, unknown>(functions, 'comprasRetrato', { timeout: 60_000 });

export const lerRetratoCompras = async () => (await retrato()).data;
