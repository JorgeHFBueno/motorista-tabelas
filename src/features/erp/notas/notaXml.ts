import { httpsCallable } from 'firebase/functions';
import { functions } from '../../../firebase';

// O XML de uma nota recebida (2026-12-24): vem da Function erpNotaXml, só para o adm2, e a abertura fica na Auditoria.
// The Manuscript, 01_FIRESTORE/COLECOES/erp-comercial.md#erp-notas-destinadas.

export const lerXmlRecebida = async (chave: string) => (await httpsCallable<{ chave: string }, { xml: string }>(functions, 'erpNotaXml')({ chave })).data.xml;

export function baixarXml(chave: string, xml: string) {
  const url = URL.createObjectURL(new Blob([xml], { type: 'application/xml' }));
  const a = Object.assign(document.createElement('a'), { href: url, download: `${chave}.xml` });
  a.click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}
