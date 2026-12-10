// Link curto da nota do CronoLog: o Hosting da WEB repassa /n/** para cá (firebase.json), e a Function redireciona ao
// PDF. Público como o link do Storage que ele substitui (quem tem o link abre): o id da programação (20 caracteres
// aleatórios) e a chave do envio fazem o papel do token. Uma leitura no Firestore por clique.
// Contrato: The Manuscript, 03_APLICACAO_WEB/15_LOGISTICA.md e 02_APIS_FUNCTIONS/01_FUNCTIONS_VIGENTES.md.
import { onRequest } from 'firebase-functions/v2/https';
import * as logger from 'firebase-functions/logger';
import { getStorage } from 'firebase-admin/storage';
import { db } from './firebaseAdmin.js';
import { rotaDoLink, urlDaNota } from './logisticaNotaLinkDominio.js';

const NAO_ACHADA = `<!doctype html><html lang="pt-BR"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<title>Nota não encontrada</title></head><body style="font-family:system-ui,sans-serif;max-width:32rem;margin:3rem auto;padding:0 1rem;color:#323338">
<h1 style="font-size:1.3rem">Nota não encontrada</h1>
<p>O PDF deste link foi tirado da programação ou o link está incompleto. Peça o link de novo à logística.</p></body></html>`;

export const logisticaNotaLink = onRequest({ region: 'southamerica-east1', timeoutSeconds: 10, memory: '256MiB', maxInstances: 2, invoker: 'public' }, async (req, res) => {
  res.set('Cache-Control', 'private, no-store');
  res.set('X-Robots-Tag', 'noindex');
  if (req.method !== 'GET' && req.method !== 'HEAD') {
    res.status(405).set('Allow', 'GET, HEAD').send('Método não permitido.');
    return;
  }
  try {
    const rota = rotaDoLink(req.path);
    const programacao = rota ? await db.collection('logistica-programacoes').doc(rota.id).get() : null;
    const url = rota && programacao?.exists ? urlDaNota(rota.id, programacao.data()!, rota.chave, getStorage().bucket().name) : null;
    if (!url) {
      res.status(404).type('html').send(NAO_ACHADA);
      return;
    }
    res.redirect(302, url);
  } catch (e) {
    logger.error('logisticaNotaLink', e);
    res.status(500).send('Não foi possível abrir a nota agora. Tente de novo.');
  }
});
