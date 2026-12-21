import { httpsCallable } from 'firebase/functions';
import { functions } from '../../firebase';
import type { RetratoDda } from './ddaDominio';

// Escritório › DDA: o retrato inteiro pela Function escritorioDda (functions/escritorio.ts), uma leitura ao abrir a tela. Nada é gravado.
const dda = httpsCallable<void, RetratoDda>(functions, 'escritorioDda', { timeout: 60_000 });

export const lerDda = async () => (await dda()).data;
