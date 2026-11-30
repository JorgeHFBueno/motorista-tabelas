// Aba escondida há ESCONDIDA_MS desliga a rede do Firestore e religa ao voltar a ficar visível (2026-11-30).
// Com o cache em várias abas (src/firebase.ts), só uma aba fala com o servidor e renova essa vez a cada 4 s; ela vence em
// 5 s. Escondido há mais de 5 min, o Chrome só deixa os relógios da página rodarem uma vez por minuto: a vez vence, as
// abas escondidas revezam e cada troca reabre todas as escutas, cobrando leituras a noite toda (medido de 26 a 30/11).
// Desligada, a aba não escuta nem troca; ao voltar, reabre as escutas, e em até 30 min o Firestore cobra só o que mudou.
// Antes de desligar espera as gravações pendentes chegarem ao servidor. The Manuscript, 03_APLICACAO_WEB/00_VISAO_GERAL.md
// e _AUDITORIA/CUSTOS_GOOGLE_CLOUD.md.

export const ESCONDIDA_MS = 5 * 60 * 1000;

export type DependenciasRede = {
  documento: { readonly visibilityState: DocumentVisibilityState; addEventListener(tipo: 'visibilitychange', fn: () => void): void };
  esperar: (fn: () => void, ms: number) => number;
  cancelar: (id: number) => void;
  desligar: () => Promise<void>;
  ligar: () => Promise<void>;
  escritasPendentes: () => Promise<void>;
};

export function pausarRedeNaAbaEscondida(d: DependenciasRede): void {
  let relogio: number | null = null;
  let desligada = false;
  let mudancas = 0;

  const aoMudar = () => {
    mudancas++;
    if (relogio !== null) { d.cancelar(relogio); relogio = null; }
    if (d.documento.visibilityState === 'visible') {
      if (desligada) { desligada = false; d.ligar().catch(() => undefined); }
      return;
    }
    const estaMudanca = mudancas;
    relogio = d.esperar(() => {
      relogio = null;
      d.escritasPendentes().catch(() => undefined).then(() => {
        if (estaMudanca !== mudancas || desligada || d.documento.visibilityState === 'visible') return;
        desligada = true;
        return d.desligar();
      }).catch(() => undefined);
    }, ESCONDIDA_MS);
  };

  d.documento.addEventListener('visibilitychange', aoMudar);
  aoMudar();
}
