/* =============================================================================
   DASHBOARD FINANCEIRO LEDUR — REGIME CAIXA POR OBRA
   -----------------------------------------------------------------------------
   Receitas, custos e despesas pelo que efetivamente transitou em banco/caixa,
   rateado por obra (SubCentro de Custo dentro do Centro de Custo OBRAS).

   Inclui, como origem separada, as NFs de natureza 32 (REMESSA CANTEIRO DE OBRA)
   — material que vira custo da obra sem passar pelo banco. Use a coluna [origem]
   no Power BI para incluir ou excluir esses valores.

   PARÂMETROS DA API (ERP360):
     #DataInicio  — data inicial (yyyy-MM-dd)
     #DataFim     — data final   (yyyy-MM-dd)

   COLUNAS DE RECORTE (segmentação no Power BI, NÃO parâmetro):
     origem          CAIXA | NF_REMESSA_OBRA
     escopo          OPERACIONAL | INTERCOMPANY
     cod_empresa / empresa
     obra
     classificacao   linha do DRE
     valor_dre       valor já com sinal (+ receita / - custo e despesa)

   REGRAS APLICADAS (ver REGRAS_NEGOCIO.md):
     - somente Centro de Custo OBRAS (cod 4)
     - somente contas de resultado (plano de contas grupo 3)
     - exclui transferências entre bancos (TransferenciaEntreBancos = 1)
     - exclui os bancos/caixas 14, 16 e 20 (decisão de negócio)
     - Tipo 0 = entrada/recebimento · Tipo 1 = saída/pagamento
     - natureza 32 entra sempre como CUSTO_OBRA (saída de caixa), nunca como
       receita — o toggle de [origem] no Power BI só decide se ela soma
       separada do banco, não se ela vira faturamento
   ============================================================================= */

SELECT
    origem,
    escopo,
    /* resultado NAO operacional fica fora do dashboard — decisao validada
       junto com as naturezas 53 e 62 (ver REGRAS_NEGOCIO.md)              */
    CASE WHEN classificacao IN ('RECEITA_NAO_OPER', 'DESPESA_NAO_OPER')
         THEN 'NAO' ELSE 'SIM' END              AS entra_no_resultado,
    cod_empresa,
    empresa,
    ano,
    mes,
    CONVERT(char(7), competencia, 126)          AS ano_mes,
    cod_obra,
    obra,
    conta,
    conta_descricao,
    classificacao,
    ordem_dre,
    CAST(SUM(valor)     AS decimal(18,2))       AS valor,
    CAST(SUM(valor_dre) AS decimal(18,2))       AS valor_dre,
    COUNT(*)                                    AS qtd_lancamentos
FROM (
    /* ----- 1) Movimentação de banco/caixa ------------------------------- */
    SELECT
        'CAIXA'                                             AS origem,
        'OPERACIONAL'                                       AS escopo,
        bc.CodEmpresas                                      AS cod_empresa,
        e.RazaoSocial                                       AS empresa,
        YEAR(bc.Data)                                       AS ano,
        MONTH(bc.Data)                                      AS mes,
        DATEFROMPARTS(YEAR(bc.Data), MONTH(bc.Data), 1)     AS competencia,
        cc.CodSubCentrosCusto                               AS cod_obra,
        ISNULL(sc.Descricao, '(sem obra)')                  AS obra,
        pc.Conta                                            AS conta,
        pc.Descricao                                        AS conta_descricao,
        CASE
            WHEN pc.Conta LIKE '3.1.1.02%' THEN 'RECEITA_SERVICO'
            WHEN pc.Conta LIKE '3.1.1.01%' THEN 'RECEITA_PRODUTO'
            WHEN pc.Conta LIKE '3.1.1.03%' THEN 'RECEITA_OUTRAS'
            WHEN pc.Conta LIKE '3.1.2%'    THEN 'DEDUCAO_IMPOSTOS'
            WHEN pc.Conta LIKE '3.1.3%'    THEN 'DEDUCAO_DEVOLUCOES'
            WHEN pc.Conta LIKE '3.2.1%'    THEN 'CUSTO_INDUSTRIAL'
            WHEN pc.Conta LIKE '3.2.2%'    THEN 'CUSTO_OBRA'
            WHEN pc.Conta LIKE '3.2.3%'    THEN 'CUSTO_INDIRETO_GGF'
            WHEN pc.Conta LIKE '3.3%'      THEN 'DESPESA_OPERACIONAL'
            WHEN pc.Conta LIKE '3.4%'      THEN 'RESULTADO_FINANCEIRO'
            WHEN pc.Conta LIKE '3.5%'      THEN 'DESPESA_NAO_OPER'
            WHEN pc.Conta LIKE '3.6%'      THEN 'RECEITA_NAO_OPER'
            WHEN pc.Conta LIKE '3.7%'      THEN 'IMPOSTO_RENDA'
            ELSE 'NAO_CLASSIFICADO'
        END                                                 AS classificacao,
        CASE
            WHEN pc.Conta LIKE '3.1.1%' THEN 10
            WHEN pc.Conta LIKE '3.1.2%' THEN 20
            WHEN pc.Conta LIKE '3.1.3%' THEN 21
            WHEN pc.Conta LIKE '3.2.2%' THEN 30
            WHEN pc.Conta LIKE '3.2.1%' THEN 31
            WHEN pc.Conta LIKE '3.2.3%' THEN 32
            WHEN pc.Conta LIKE '3.3%'   THEN 40
            WHEN pc.Conta LIKE '3.4%'   THEN 50
            WHEN pc.Conta LIKE '3.5%'   THEN 60
            WHEN pc.Conta LIKE '3.6%'   THEN 61
            WHEN pc.Conta LIKE '3.7%'   THEN 70
            ELSE 99
        END                                                 AS ordem_dre,
        cc.Valor                                            AS valor,
        /* regime caixa: o sinal segue a direção do dinheiro, para que
           estornos se anulem naturalmente                                  */
        CASE WHEN bc.Tipo = 0 THEN cc.Valor ELSE -cc.Valor END AS valor_dre
    FROM TAB_FinanceiroBancosCaixa bc
    INNER JOIN TAB_FinanceiroBancosCaixaCentrosCusto cc
            ON cc.CodFinanceiroBancosCaixa = bc.Cod
    INNER JOIN TAB_ContabilidadePlanoContas pc
            ON pc.Cod = bc.CodPlanoContas
    INNER JOIN TAB_Empresas e
            ON e.Cod = bc.CodEmpresas
    LEFT  JOIN TAB_SubCentrosCusto sc
            ON sc.Cod = cc.CodSubCentrosCusto
    WHERE cc.CodCentrosCusto = 4                      -- somente OBRAS
      AND ISNULL(bc.TransferenciaEntreBancos, 0) <> 1 -- exclui transferência entre bancos
      AND ISNULL(bc.CodBancos, 0) NOT IN (14, 16, 20) -- bancos/caixas desconsiderados
      AND pc.Conta LIKE '3.%'                         -- somente contas de resultado
      AND bc.Data >= '#DataInicio'
      AND bc.Data <  DATEADD(day, 1, '#DataFim')

    UNION ALL

    /* ----- 2) NFs de natureza 32 — REMESSA CANTEIRO DE OBRA -------------- */
    SELECT
        'NF_REMESSA_OBRA'                                   AS origem,
        'OPERACIONAL'                                       AS escopo,
        n.CodEmpresas                                       AS cod_empresa,
        e.RazaoSocial                                       AS empresa,
        YEAR(n.DataEmissao)                                 AS ano,
        MONTH(n.DataEmissao)                                AS mes,
        DATEFROMPARTS(YEAR(n.DataEmissao), MONTH(n.DataEmissao), 1) AS competencia,
        nc.CodSubCentrosCusto                               AS cod_obra,
        ISNULL(sc.Descricao, '(sem obra)')                  AS obra,
        pc.Conta                                            AS conta,
        pc.Descricao                                        AS conta_descricao,
        'CUSTO_OBRA'                                        AS classificacao,
        30                                                  AS ordem_dre,
        nc.Valor                                            AS valor,
        -nc.Valor                                           AS valor_dre
    FROM dbo.TAB_Notas n
    INNER JOIN TAB_NotasCentrosCusto nc ON nc.CodNotas = n.Cod
    INNER JOIN TAB_NaturezaOperacao no  ON no.Cod = n.CodNaturezaOperacao
    INNER JOIN TAB_ContabilidadePlanoContas pc ON pc.Cod = no.CodPlanoContas
    INNER JOIN TAB_Empresas e ON e.Cod = n.CodEmpresas
    LEFT  JOIN TAB_SubCentrosCusto sc ON sc.Cod = nc.CodSubCentrosCusto
    WHERE n.Situacao = 'N'                            -- exclui notas canceladas
      AND n.CodNaturezaOperacao = 32                  -- REMESSA CANTEIRO DE OBRA
      AND nc.CodCentrosCusto = 4                      -- somente OBRAS
      AND n.DataEmissao >= '#DataInicio'
      AND n.DataEmissao <  DATEADD(day, 1, '#DataFim')
) d
GROUP BY origem, escopo, cod_empresa, empresa, ano, mes, competencia,
         cod_obra, obra, conta, conta_descricao, classificacao, ordem_dre,
         CASE WHEN classificacao IN ('RECEITA_NAO_OPER', 'DESPESA_NAO_OPER')
              THEN 'NAO' ELSE 'SIM' END
ORDER BY cod_empresa, competencia, ordem_dre, obra;
