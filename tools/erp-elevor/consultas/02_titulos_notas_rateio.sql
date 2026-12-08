/* =============================================================================
   ERP LEDUR — RATEIO DOS TÍTULOS DAS NOTAS DO ELEVOR (convivência, 2026-12-08)
   -----------------------------------------------------------------------------
   O rateio por centro de custo (TAB_FinanceiroTitulosCentrosCusto) dos mesmos
   títulos da 01_titulos_notas.sql, na mesma janela. Somente leitura.

   PARAMETROS DA API (ERP360):
     #DataInicio — início da janela (yyyy-MM-ddTHH:mm:ss), incluído
     #DataFim    — fim da janela    (yyyy-MM-ddTHH:mm:ss), excluído

   SAIDA: uma linha por rateio (o título, o centro, o subcentro, a conta e o valor).
   ============================================================================= */
SELECT c.Cod, c.CodFinanceiroTitulos, c.CodCentrosCusto, c.CodSubCentrosCusto, c.CodPlanoContas, c.Valor
FROM TAB_FinanceiroTitulosCentrosCusto c
JOIN TAB_FinanceiroTitulos t ON t.Cod = c.CodFinanceiroTitulos
WHERE t.CodNotas > 0
  AND COALESCE(t.DataUltimaAlteracao, t.DataAlteracao, t.DataCriacao) >= '#DataInicio'
  AND COALESCE(t.DataUltimaAlteracao, t.DataAlteracao, t.DataCriacao) <  '#DataFim'
ORDER BY c.CodFinanceiroTitulos, c.Cod
