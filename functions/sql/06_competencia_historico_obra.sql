/* =============================================================================
   DASHBOARD FINANCEIRO LEDUR — HISTORICO DE UMA OBRA EM REGIME COMPETENCIA
   -----------------------------------------------------------------------------
   Derivada diretamente de 02_competencia_por_obra.sql. Preserva sua semantica
   contabil e acrescenta somente o filtro obrigatorio de obra na origem.

   PARAMETROS DA API (ERP360):
     #CodObra    — codigo obrigatorio da obra
     #DataInicio — data inicial (yyyy-MM-dd)
     #DataFim    — data final   (yyyy-MM-dd)
   ============================================================================= */

WITH natureza_map AS (
    /* Classificacao das naturezas — espelho de naturezas_classificacao.csv */
    SELECT *
    FROM (VALUES
        (  1, 'RECEITA_PRODUTO', 'SIM', 'OPERACIONAL', 11,  1),
        (  2, 'ESTOQUE_COMPRA', 'NAO', 'OPERACIONAL', 99,  0),
        (  3, 'REVISAR_CONTA_INATIVA', 'NAO', 'OPERACIONAL', 99,  0),
        (  4, 'DEDUCAO_RECEITA', 'SIM', 'OPERACIONAL', 21, -1),
        (  5, 'ESTOQUE_COMPRA', 'NAO', 'OPERACIONAL', 99,  0),
        (  6, 'CUSTO_INDIRETO_GGF', 'SIM', 'OPERACIONAL', 32, -1),
        (  7, 'CUSTO_INDUSTRIAL', 'SIM', 'OPERACIONAL', 31, -1),
        (  8, 'DESPESA_OPERACIONAL', 'SIM', 'OPERACIONAL', 40, -1),
        (  9, 'CUSTO_OBRA', 'SIM', 'OPERACIONAL', 30, -1),
        ( 10, 'RECEITA_SERVICO', 'SIM', 'OPERACIONAL', 10,  1),
        ( 11, 'ESTOQUE_COMPRA', 'NAO', 'OPERACIONAL', 99,  0),
        ( 12, 'IGNORAR_MOV_INTERNA', 'NAO', 'OPERACIONAL', 99,  0),
        ( 13, 'SEM_CLASSIFICACAO', 'NAO', 'OPERACIONAL', 99,  0),
        ( 14, 'IGNORAR_MOV_INTERNA', 'NAO', 'OPERACIONAL', 99,  0),
        ( 15, 'IGNORAR_MOV_INTERNA', 'NAO', 'OPERACIONAL', 99,  0),
        ( 16, 'ELIMINAR_INTERCOMPANY', 'NAO', 'INTERCOMPANY', 99,  0),
        ( 17, 'ELIMINAR_INTERCOMPANY', 'NAO', 'INTERCOMPANY', 99,  0),
        ( 18, 'RECEITA_PRODUTO', 'SIM', 'OPERACIONAL', 11,  1),
        ( 19, 'IGNORAR_DUPLA_CONTAGEM', 'NAO', 'OPERACIONAL', 99,  0),
        ( 20, 'CUSTO_OBRA', 'SIM', 'OPERACIONAL', 30, -1),
        ( 21, 'ELIMINAR_INTERCOMPANY', 'NAO', 'INTERCOMPANY', 99,  0),
        ( 22, 'CUSTO_INDIRETO_GGF', 'SIM', 'OPERACIONAL', 32, -1),
        ( 23, 'RECEITA_PRODUTO', 'SIM', 'OPERACIONAL', 11,  1),
        ( 24, 'CUSTO_OBRA', 'SIM', 'OPERACIONAL', 30, -1),
        ( 25, 'RECEITA_PRODUTO', 'SIM', 'OPERACIONAL', 11,  1),
        ( 26, 'DEDUCAO_RECEITA', 'SIM', 'OPERACIONAL', 21, -1),
        ( 27, 'RECEITA_SERVICO', 'SIM', 'OPERACIONAL', 10,  1),
        ( 28, 'RECEITA_SERVICO', 'SIM', 'OPERACIONAL', 10,  1),
        ( 29, 'ESTOQUE_COMPRA', 'NAO', 'OPERACIONAL', 99,  0),
        ( 30, 'IGNORAR_MOV_INTERNA', 'NAO', 'OPERACIONAL', 99,  0),
        ( 31, 'ELIMINAR_INTERCOMPANY', 'NAO', 'INTERCOMPANY', 99,  0),
        ( 32, 'CUSTO_OBRA', 'SIM', 'OPERACIONAL', 30, -1),
        ( 33, 'ESTOQUE_COMPRA', 'NAO', 'OPERACIONAL', 99,  0),
        ( 34, 'ESTOQUE_COMPRA', 'NAO', 'OPERACIONAL', 99,  0),
        ( 35, 'RECEITA_SERVICO', 'SIM', 'OPERACIONAL', 10,  1),
        ( 36, 'IGNORAR_MOV_INTERNA', 'NAO', 'OPERACIONAL', 99,  0),
        ( 37, 'RECEITA_SERVICO', 'SIM', 'OPERACIONAL', 10,  1),
        ( 38, 'ESTOQUE_COMPRA', 'NAO', 'OPERACIONAL', 99,  0),
        ( 39, 'IGNORAR_MOV_INTERNA', 'NAO', 'OPERACIONAL', 99,  0),
        ( 40, 'IGNORAR_MOV_INTERNA', 'NAO', 'OPERACIONAL', 99,  0),
        ( 41, 'ESTOQUE_COMPRA', 'NAO', 'OPERACIONAL', 99,  0),
        ( 42, 'IGNORAR_MOV_INTERNA', 'NAO', 'OPERACIONAL', 99,  0),
        ( 43, 'SEM_CLASSIFICACAO', 'NAO', 'OPERACIONAL', 99,  0),
        ( 44, 'SEM_CLASSIFICACAO', 'NAO', 'OPERACIONAL', 99,  0),
        ( 45, 'CUSTO_OBRA', 'SIM', 'OPERACIONAL', 30, -1),
        ( 46, 'CUSTO_INDIRETO_GGF', 'SIM', 'OPERACIONAL', 32, -1),
        ( 47, 'CUSTO_OBRA', 'SIM', 'OPERACIONAL', 30, -1),
        ( 48, 'CUSTO_INDUSTRIAL', 'SIM', 'OPERACIONAL', 31, -1),
        ( 49, 'CUSTO_INDIRETO_GGF', 'SIM', 'OPERACIONAL', 32, -1),
        ( 50, 'IMOBILIZADO', 'NAO', 'OPERACIONAL', 99,  0),
        ( 51, 'IGNORAR_MOV_INTERNA', 'NAO', 'OPERACIONAL', 99,  0),
        ( 52, 'IMOBILIZADO', 'NAO', 'OPERACIONAL', 99,  0),
        ( 53, 'RECEITA_NAO_OPER', 'NAO', 'OPERACIONAL', 60,  1),
        ( 54, 'DEDUCAO_RECEITA', 'SIM', 'OPERACIONAL', 21, -1),
        ( 55, 'CUSTO_INDIRETO_GGF', 'SIM', 'OPERACIONAL', 32, -1),
        ( 56, 'CUSTO_INDIRETO_GGF', 'SIM', 'OPERACIONAL', 32, -1),
        ( 57, 'RECEITA_SERVICO', 'SIM', 'OPERACIONAL', 10,  1),
        ( 58, 'CUSTO_INDIRETO_GGF', 'SIM', 'OPERACIONAL', 32, -1),
        ( 59, 'RECEITA_SERVICO', 'SIM', 'OPERACIONAL', 10,  1),
        ( 60, 'CUSTO_INDIRETO_GGF', 'SIM', 'OPERACIONAL', 32, -1),
        ( 61, 'DESPESA_OPERACIONAL', 'SIM', 'OPERACIONAL', 40, -1),
        ( 62, 'NAO_E_RECEITA', 'NAO', 'OPERACIONAL', 99,  0),
        ( 63, 'CUSTO_INDIRETO_GGF', 'SIM', 'OPERACIONAL', 32, -1),
        ( 64, 'CUSTO_INDIRETO_GGF', 'SIM', 'OPERACIONAL', 32, -1),
        ( 65, 'CUSTO_INDIRETO_GGF', 'SIM', 'OPERACIONAL', 32, -1),
        ( 66, 'CUSTO_INDUSTRIAL', 'SIM', 'OPERACIONAL', 31, -1),
        ( 67, 'DESPESA_OPERACIONAL', 'SIM', 'OPERACIONAL', 40, -1)
    ) v (cod_natureza, classificacao, entra_no_resultado, escopo, ordem_dre, sinal)
)
SELECT
    nm.escopo,
    nm.entra_no_resultado,
    n.CodEmpresas                                   AS cod_empresa,
    e.RazaoSocial                                   AS empresa,
    YEAR(n.DataEmissao)                             AS ano,
    MONTH(n.DataEmissao)                            AS mes,
    CONVERT(char(7), DATEFROMPARTS(YEAR(n.DataEmissao), MONTH(n.DataEmissao), 1), 126) AS ano_mes,
    nc.CodSubCentrosCusto                           AS cod_obra,
    ISNULL(sc.Descricao, '(sem obra)')              AS obra,
    n.CodNaturezaOperacao                           AS cod_natureza,
    no.Descricao                                    AS natureza,
    pc.Conta                                        AS conta,
    pc.Descricao                                    AS conta_descricao,
    nm.classificacao,
    nm.ordem_dre,
    CAST(SUM(nc.Valor)             AS decimal(18,2)) AS valor,
    CAST(SUM(nc.Valor * nm.sinal)  AS decimal(18,2)) AS valor_dre,
    COUNT(DISTINCT n.Cod)                            AS qtd_notas
FROM dbo.TAB_Notas n
INNER JOIN TAB_NotasCentrosCusto nc ON nc.CodNotas = n.Cod
INNER JOIN TAB_NaturezaOperacao  no ON no.Cod = n.CodNaturezaOperacao
INNER JOIN natureza_map          nm ON nm.cod_natureza = n.CodNaturezaOperacao
INNER JOIN TAB_Empresas           e ON e.Cod = n.CodEmpresas
LEFT  JOIN TAB_ContabilidadePlanoContas pc ON pc.Cod = no.CodPlanoContas
LEFT  JOIN TAB_SubCentrosCusto    sc ON sc.Cod = nc.CodSubCentrosCusto
WHERE n.Situacao = 'N'                    -- exclui notas canceladas
  AND nc.CodCentrosCusto = 4              -- somente OBRAS
  AND nc.CodSubCentrosCusto = #CodObra    -- obra obrigatoria filtrada na origem
  AND n.DataEmissao >= '#DataInicio'
  AND n.DataEmissao <  DATEADD(day, 1, '#DataFim')
GROUP BY nm.escopo, nm.entra_no_resultado, n.CodEmpresas, e.RazaoSocial,
         YEAR(n.DataEmissao), MONTH(n.DataEmissao),
         nc.CodSubCentrosCusto, sc.Descricao,
         n.CodNaturezaOperacao, no.Descricao,
         pc.Conta, pc.Descricao, nm.classificacao, nm.ordem_dre
ORDER BY cod_empresa, ano_mes, nm.ordem_dre, obra;
