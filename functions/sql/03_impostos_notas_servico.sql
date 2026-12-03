/* =============================================================================
   DASHBOARD FINANCEIRO LEDUR — RECEITA E IMPOSTOS DAS NOTAS DE SERVICO
   -----------------------------------------------------------------------------
   Receita bruta das notas de servico e os tributos incidentes, separando
   RETIDO (retido pelo tomador) de PROPRIO (recolhido pela empresa).

   O resultado vem "despivotado": uma linha por tributo, para que o Power BI
   possa somar por tipo sem precisar de medidas separadas por coluna.

   PARAMETROS DA API (ERP360):
     #DataInicio  — data inicial (yyyy-MM-dd)
     #DataFim     — data final   (yyyy-MM-dd)

   ESCOPO / LIMITACOES IMPORTANTES:
     - Notas de servico existem somente nas empresas 2 (LEDUR) e 3 (ARTEBASE),
       ambas CRT = 3 (regime normal / Lucro Presumido). A empresa 1 (MARCIA,
       Simples Nacional) nao emite nota de servico.
     - Esta query e por EMPRESA x MES x NATUREZA, sem quebra por obra: os
       tributos sao apurados por documento/periodo, nao por centro de custo.
       Ratear imposto por obra exigiria proporcionalizar pelo rateio da nota
       (e 1.272 notas tem rateio que nao fecha) — decisao pendente.
     - PIS / COFINS / IRPJ / CSLL do Lucro Presumido NAO existem por nota:
       sao apurados sobre o faturamento do periodo. Os campos correspondentes
       estao praticamente vazios na base (R$ 62 de PIS, R$ 289 de COFINS).
       Idem o DAS da empresa 1. Calcular por aliquota e ajuste pendente.
     - ATENCAO: existem notas na ARTEBASE em que ValorRetISSQN > ValorISSQN,
       o que produz ISS PROPRIO negativo. Os valores sao devolvidos como estao,
       sem mascaramento, para que a inconsistencia fique visivel.
     - Notas de natureza 32 (REMESSA CANTEIRO DE OBRA) sao excluidas: essa
       natureza e custo de obra, nunca faturamento, mesmo se algum dia
       aparecer com ValorTotalServico preenchido.
   ============================================================================= */

SELECT
    d.cod_empresa,
    d.empresa,
    d.crt,
    d.regime_tributario,
    d.ano,
    d.mes,
    d.ano_mes,
    d.cod_natureza,
    d.natureza,
    d.tributo,
    d.tipo_tributo,
    CAST(SUM(d.receita_bruta) AS decimal(18,2)) AS receita_bruta_servico,
    CAST(SUM(d.valor_tributo) AS decimal(18,2)) AS valor_tributo,
    SUM(d.qtd_notas)                            AS qtd_notas
FROM (
    SELECT
        b.cod_empresa, b.empresa, b.crt, b.regime_tributario,
        b.ano, b.mes, b.ano_mes, b.cod_natureza, b.natureza,
        t.tributo, t.tipo_tributo,
        /* a receita bruta e repetida em cada linha de tributo; para nao
           multiplicar o faturamento, so o primeiro tributo a carrega       */
        CASE WHEN t.ordem = 1 THEN b.receita_bruta ELSE 0 END AS receita_bruta,
        t.valor_tributo,
        CASE WHEN t.ordem = 1 THEN b.qtd_notas ELSE 0 END     AS qtd_notas
    FROM (
        SELECT
            n.CodEmpresas                                   AS cod_empresa,
            e.RazaoSocial                                   AS empresa,
            e.CRT                                           AS crt,
            CASE e.CRT WHEN 1 THEN 'Simples Nacional'
                       WHEN 2 THEN 'Simples Nacional - excesso sublimite'
                       WHEN 3 THEN 'Regime normal (Lucro Presumido)'
                       ELSE 'Nao informado' END             AS regime_tributario,
            YEAR(n.DataEmissao)                             AS ano,
            MONTH(n.DataEmissao)                            AS mes,
            CONVERT(char(7), DATEFROMPARTS(YEAR(n.DataEmissao), MONTH(n.DataEmissao), 1), 126) AS ano_mes,
            n.CodNaturezaOperacao                           AS cod_natureza,
            no.Descricao                                    AS natureza,
            SUM(n.ValorTotalServico)                        AS receita_bruta,
            SUM(ISNULL(n.ValorRetISSQN, 0))                 AS iss_retido,
            SUM(ISNULL(n.ValorISSQN, 0) - ISNULL(n.ValorRetISSQN, 0)) AS iss_proprio,
            SUM(ISNULL(n.ValorINSS, 0))                     AS inss_retido,
            SUM(ISNULL(n.ValorIRF, 0))                      AS irrf_retido,
            SUM(ISNULL(n.ValorCSLL, 0))                     AS csll_retido,
            SUM(ISNULL(n.ValorPisRetencao, 0))              AS pis_retido,
            SUM(ISNULL(n.ValorCofinsRetencao, 0))           AS cofins_retido,
            COUNT(*)                                        AS qtd_notas
        FROM dbo.TAB_Notas n
        INNER JOIN TAB_Empresas e ON e.Cod = n.CodEmpresas
        LEFT  JOIN TAB_NaturezaOperacao no ON no.Cod = n.CodNaturezaOperacao
        WHERE n.Situacao = 'N'                  -- exclui notas canceladas
          AND n.ValorTotalServico > 0           -- somente notas de servico
          AND n.CodNaturezaOperacao <> 32       -- natureza 32 nunca conta como faturamento
          AND n.DataEmissao >= '#DataInicio'
          AND n.DataEmissao <  DATEADD(day, 1, '#DataFim')
        GROUP BY n.CodEmpresas, e.RazaoSocial, e.CRT,
                 YEAR(n.DataEmissao), MONTH(n.DataEmissao),
                 n.CodNaturezaOperacao, no.Descricao
    ) b
    CROSS APPLY (VALUES
        (1, 'ISS',    'RETIDO',  b.iss_retido),
        (2, 'ISS',    'PROPRIO', b.iss_proprio),
        (3, 'INSS',   'RETIDO',  b.inss_retido),
        (4, 'IRRF',   'RETIDO',  b.irrf_retido),
        (5, 'CSLL',   'RETIDO',  b.csll_retido),
        (6, 'PIS',    'RETIDO',  b.pis_retido),
        (7, 'COFINS', 'RETIDO',  b.cofins_retido)
    ) t (ordem, tributo, tipo_tributo, valor_tributo)
) d
GROUP BY d.cod_empresa, d.empresa, d.crt, d.regime_tributario,
         d.ano, d.mes, d.ano_mes, d.cod_natureza, d.natureza,
         d.tributo, d.tipo_tributo
ORDER BY d.cod_empresa, d.ano_mes, d.tributo, d.tipo_tributo;
