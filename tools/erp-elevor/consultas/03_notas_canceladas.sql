/* =============================================================================
   ERP LEDUR — NOTAS CANCELADAS NO ELEVOR (convivência, 2026-12-08)
   -----------------------------------------------------------------------------
   As notas canceladas na janela, para o ERP cancelar os títulos que vieram
   delas (se o Elevor apaga o título ao cancelar a nota, ele não volta na
   01_titulos_notas.sql). Somente leitura. Nota normal: Situacao = 'N'.

   PARAMETROS DA API (ERP360):
     #DataInicio — início da janela (yyyy-MM-ddTHH:mm:ss), incluído
     #DataFim    — fim da janela    (yyyy-MM-ddTHH:mm:ss), excluído

   SAIDA: uma linha por nota cancelada.
   ============================================================================= */
SELECT n.Cod, n.CodEmpresas, n.NumeroNota, n.Serie, n.Modelo, n.Situacao, n.DataCancelamento, n.MotivoCancelamento
FROM TAB_Notas n
WHERE n.Situacao <> 'N'
  AND n.DataCancelamento >= '#DataInicio'
  AND n.DataCancelamento <  '#DataFim'
ORDER BY n.Cod
