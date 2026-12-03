/* =============================================================================
   DASHBOARD FINANCEIRO LEDUR — RECONCILIACAO DO REGIME CAIXA
   -----------------------------------------------------------------------------
   Mostra TODA a movimentacao de banco/caixa do periodo, classificada pelo
   motivo de entrar ou nao no dashboard por obra. Serve para:

     1. fechar o total do dashboard com o extrato bancario real;
     2. medir a qualidade do cadastro (quanto esta sem obra, sem centro de
        custo ou em conta fora do plano de resultado).

   Assim nada desaparece silenciosamente — inclusive os 444 lancamentos
   (R$ 1,84M na base completa) que nao tem rateio de centro de custo nenhum.

   Bancos/caixas 14, 16 e 20 sao desconsiderados por decisao de negocio
   (motivo "0. Banco/caixa desconsiderado"), mas continuam aparecendo aqui
   para fechar o total — nunca somem do relatorio.

   PARAMETROS DA API (ERP360):
     #DataInicio  — data inicial (yyyy-MM-dd)
     #DataFim     — data final   (yyyy-MM-dd)

   Coluna [entra_no_dashboard]: SIM = aparece na query 01; NAO = motivo abaixo.
   ============================================================================= */

SELECT
    bc.CodEmpresas                                      AS cod_empresa,
    e.RazaoSocial                                       AS empresa,
    YEAR(bc.Data)                                       AS ano,
    MONTH(bc.Data)                                      AS mes,
    CONVERT(char(7), DATEFROMPARTS(YEAR(bc.Data), MONTH(bc.Data), 1), 126) AS ano_mes,
    CASE
        WHEN ISNULL(bc.CodBancos, 0) IN (14, 16, 20)     THEN 'NAO'
        WHEN cc.Cod IS NULL                              THEN 'NAO'
        WHEN ISNULL(bc.TransferenciaEntreBancos, 0) = 1  THEN 'NAO'
        WHEN pc.Conta IS NULL                            THEN 'NAO'
        WHEN pc.Conta NOT LIKE '3.%'                     THEN 'NAO'
        WHEN cc.CodCentrosCusto <> 4                     THEN 'NAO'
        ELSE 'SIM'
    END                                                 AS entra_no_dashboard,
    CASE
        WHEN ISNULL(bc.CodBancos, 0) IN (14, 16, 20)
            THEN '0. Banco/caixa desconsiderado (cod 14, 16 ou 20)'
        WHEN cc.Cod IS NULL
            THEN '1. Sem rateio de centro de custo (cadastro incompleto)'
        WHEN ISNULL(bc.TransferenciaEntreBancos, 0) = 1
            THEN '2. Transferencia entre bancos (entra e sai — dupla contagem)'
        WHEN pc.Conta IS NULL
            THEN '3. Sem plano de contas vinculado'
        WHEN pc.Conta LIKE '1.%'
            THEN '4. Conta de ativo (estoque, imobilizado, aplicacao) — nao e resultado'
        WHEN pc.Conta LIKE '2.%'
            THEN '5. Conta de passivo (emprestimo, fornecedor) — nao e resultado'
        WHEN pc.Conta LIKE '6.%'
            THEN '6. Conta do grupo INATIVAS ainda em uso — revisar cadastro'
        WHEN cc.CodCentrosCusto <> 4
            THEN '7. Centro de custo diferente de OBRAS: ' + ISNULL(c.Descricao, '?')
        WHEN cc.CodSubCentrosCusto IS NULL OR cc.CodSubCentrosCusto = 0
            THEN '8. OBRAS mas sem obra (subcentro) informado'
        ELSE '9. OK — entra no dashboard por obra'
    END                                                 AS motivo,
    CAST(SUM(ISNULL(cc.Valor, bc.Valor)) AS decimal(18,2)) AS valor,
    COUNT(*)                                            AS qtd_lancamentos
FROM TAB_FinanceiroBancosCaixa bc
INNER JOIN TAB_Empresas e ON e.Cod = bc.CodEmpresas
LEFT  JOIN TAB_FinanceiroBancosCaixaCentrosCusto cc ON cc.CodFinanceiroBancosCaixa = bc.Cod
LEFT  JOIN TAB_CentrosCusto c ON c.cod = cc.CodCentrosCusto
LEFT  JOIN TAB_ContabilidadePlanoContas pc ON pc.Cod = bc.CodPlanoContas
WHERE bc.Data >= '#DataInicio'
  AND bc.Data <  DATEADD(day, 1, '#DataFim')
GROUP BY bc.CodEmpresas, e.RazaoSocial,
         YEAR(bc.Data), MONTH(bc.Data),
         CASE
             WHEN ISNULL(bc.CodBancos, 0) IN (14, 16, 20)     THEN 'NAO'
             WHEN cc.Cod IS NULL                              THEN 'NAO'
             WHEN ISNULL(bc.TransferenciaEntreBancos, 0) = 1  THEN 'NAO'
             WHEN pc.Conta IS NULL                            THEN 'NAO'
             WHEN pc.Conta NOT LIKE '3.%'                     THEN 'NAO'
             WHEN cc.CodCentrosCusto <> 4                     THEN 'NAO'
             ELSE 'SIM'
         END,
         CASE
             WHEN ISNULL(bc.CodBancos, 0) IN (14, 16, 20)
                 THEN '0. Banco/caixa desconsiderado (cod 14, 16 ou 20)'
             WHEN cc.Cod IS NULL
                 THEN '1. Sem rateio de centro de custo (cadastro incompleto)'
             WHEN ISNULL(bc.TransferenciaEntreBancos, 0) = 1
                 THEN '2. Transferencia entre bancos (entra e sai — dupla contagem)'
             WHEN pc.Conta IS NULL
                 THEN '3. Sem plano de contas vinculado'
             WHEN pc.Conta LIKE '1.%'
                 THEN '4. Conta de ativo (estoque, imobilizado, aplicacao) — nao e resultado'
             WHEN pc.Conta LIKE '2.%'
                 THEN '5. Conta de passivo (emprestimo, fornecedor) — nao e resultado'
             WHEN pc.Conta LIKE '6.%'
                 THEN '6. Conta do grupo INATIVAS ainda em uso — revisar cadastro'
             WHEN cc.CodCentrosCusto <> 4
                 THEN '7. Centro de custo diferente de OBRAS: ' + ISNULL(c.Descricao, '?')
             WHEN cc.CodSubCentrosCusto IS NULL OR cc.CodSubCentrosCusto = 0
                 THEN '8. OBRAS mas sem obra (subcentro) informado'
             ELSE '9. OK — entra no dashboard por obra'
         END
ORDER BY cod_empresa, ano_mes, motivo;
