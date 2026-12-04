// Planilha "IPVA E TACÓGRAFOS VEÍCULOS atualizado.xlsx" da logística (recebida em 2026-12-04), aba Plan1, transcrita por
// script (datas do Excel em AAAA-MM-DD, linha da planilha em `linha`). Fonte da carga inicial de veiculos-documentos
// (carregar.ts); fica fora de src/ para não ir ao site público. As colunas VALOR e DATA PAG do IPVA estão vazias e o
// Renavam não tem campo no contrato: não entram. The Manuscript, 01_FIRESTORE/COLECOES/veiculos-documentos.md.
export type TacografoPlanilha = { linha: number; placa: string; modelo: string; vencimento: string };
export type AetPlanilha = { linha: number; placa: string; esfera: 'federal' | 'estadual'; implemento: string; vencimento: string; aguardandoAprovacao: boolean };

/** Coluna "TACÓGRAFO VENC" (não se sabe se é o vencimento ou a última aferição: entra com "A confirmar data"). */
export const TACOGRAFOS: readonly TacografoPlanilha[] = [
  { linha: 2, placa: 'IQM6971', modelo: 'Ford 2628 E', vencimento: '2024-10-06' },
  { linha: 4, placa: 'JBJ4J22', modelo: 'Mercedez Atego 3030 CE', vencimento: '2027-01-14' },
  { linha: 9, placa: 'IQV6J37', modelo: 'Iveco Daily 70c 16', vencimento: '2024-11-11' },
  { linha: 10, placa: 'IVF4508', modelo: 'Ford 816 S', vencimento: '2027-01-27' },
  { linha: 14, placa: 'IVU1D03', modelo: 'Mercedez Atron 2729', vencimento: '2025-05-16' },
  { linha: 18, placa: 'APG6A02', modelo: 'Volvo/VM 260', vencimento: '2024-08-28' },
  { linha: 20, placa: 'IUB2552', modelo: 'Ford Cargo 2629', vencimento: '2024-12-28' },
  { linha: 23, placa: 'ITZ8I14', modelo: 'Mercedez Atron 2729', vencimento: '2024-10-06' },
  { linha: 25, placa: 'INW7974', modelo: 'Ford Cargo 2422 E', vencimento: '2024-09-23' },
  { linha: 27, placa: 'IRO2B46', modelo: 'Mercedez Axor 2644S 6X4', vencimento: '2027-02-08' },
  { linha: 28, placa: 'MCT7C37', modelo: 'Mercedez 712c', vencimento: '2024-10-03' },
  { linha: 29, placa: 'NBE4918', modelo: 'Mercedez 1620', vencimento: '2022-11-24' },
  { linha: 30, placa: 'IRQ4349', modelo: 'Ford 815 E', vencimento: '2027-01-24' },
  { linha: 32, placa: 'IUT2D00', modelo: 'Mercedez Axor 2644S 6X4', vencimento: '2027-01-14' },
  { linha: 45, placa: 'IRF7153', modelo: 'Ford 815 E', vencimento: '2027-01-28' },
];

/** Bloco "Autorização Especial de Trânsito" ("Aguardando Aprovação" no lugar da data = aguardandoAprovacao). */
export const AETS: readonly AetPlanilha[] = [
  { linha: 54, placa: 'IRO2146', esfera: 'federal', implemento: 'Carreta Ext IRI2453', vencimento: '2025-04-14', aguardandoAprovacao: false },
  { linha: 55, placa: 'IRO2146', esfera: 'estadual', implemento: 'Carreta Ext IRI2453', vencimento: '2025-07-09', aguardandoAprovacao: false },
  { linha: 57, placa: 'IRO2147', esfera: 'federal', implemento: 'Prancha IVF8072', vencimento: '2026-03-13', aguardandoAprovacao: false },
  { linha: 58, placa: 'IRO2148', esfera: 'estadual', implemento: 'Prancha IVF8073', vencimento: '2026-04-16', aguardandoAprovacao: false },
  { linha: 60, placa: 'IUT2D00', esfera: 'federal', implemento: 'Carreta Ext IRI2453', vencimento: '2025-06-12', aguardandoAprovacao: false },
  { linha: 61, placa: 'IUT2D00', esfera: 'estadual', implemento: 'Carreta Ext IRI2453', vencimento: '', aguardandoAprovacao: true },
  { linha: 63, placa: 'IUT2D00', esfera: 'federal', implemento: 'Prancha IVF8072', vencimento: '2026-03-13', aguardandoAprovacao: false },
  { linha: 64, placa: 'IUT2D00', esfera: 'estadual', implemento: 'Prancha IVF8072', vencimento: '2026-04-16', aguardandoAprovacao: false },
];
