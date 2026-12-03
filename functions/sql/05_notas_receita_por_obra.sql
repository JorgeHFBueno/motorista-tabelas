/* =============================================================================
   DASHBOARD FINANCEIRO LEDUR — NOTAS DE RECEITA POR OBRA (ADMIN-ONLY)
   -----------------------------------------------------------------------------
   Consulta pontual dos documentos que compõem a receita de competência de uma
   obra e conta. Replica exclusivamente as naturezas classificadas como receita
   na query 02 e retorna somente número, data e valor rateado para a obra.

   PARÂMETROS DA API (ERP360):
     #CodObra    — código numérico do SubCentro de Custo
     #Conta      — conta contábil allowlisted pela validação do backend
     #DataInicio — data inicial (yyyy-MM-dd)
     #DataFim    — data final (yyyy-MM-dd), máximo de 31 dias inclusivos

   O TOP 201 permite ao backend detectar com segurança quando o teto público de
   200 documentos foi excedido. Não ampliar nem remover esse limite.
   ============================================================================= */

SELECT TOP 201
    CAST(n.NumeroNota AS varchar(80))                AS numero,
    CONVERT(char(10), n.DataEmissao, 23)            AS data,
    CAST(SUM(nc.Valor) AS decimal(18,2))             AS valor
FROM dbo.TAB_Notas n
INNER JOIN TAB_NotasCentrosCusto nc ON nc.CodNotas = n.Cod
INNER JOIN TAB_NaturezaOperacao no ON no.Cod = n.CodNaturezaOperacao
INNER JOIN TAB_ContabilidadePlanoContas pc ON pc.Cod = no.CodPlanoContas
WHERE n.Situacao = 'N'
  AND nc.CodCentrosCusto = 4
  AND n.CodNaturezaOperacao IN (1, 10, 18, 23, 25, 27, 28, 35, 37, 57, 59)
  AND nc.CodSubCentrosCusto = #CodObra
  AND pc.Conta = '#Conta'
  AND n.DataEmissao >= '#DataInicio'
  AND n.DataEmissao < DATEADD(day, 1, '#DataFim')
GROUP BY n.Cod, n.NumeroNota, n.DataEmissao
ORDER BY n.DataEmissao, n.Cod;
