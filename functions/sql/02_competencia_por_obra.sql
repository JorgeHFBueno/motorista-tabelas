/* =============================================================================
   DASHBOARD FINANCEIRO LEDUR — REGIME COMPETENCIA POR OBRA
   -----------------------------------------------------------------------------
   Receitas, custos e despesas pelas notas faturadas (data de emissao),
   rateado por obra (SubCentro de Custo dentro do Centro de Custo OBRAS).

   >>> ARQUIVO GERADO AUTOMATICAMENTE por build_query_competencia.py
   >>> a partir de naturezas_classificacao.csv. Nao edite a mao:
   >>> ajuste o CSV e rode o script novamente.

   PARAMETROS DA API (ERP360):
     #DataInicio  — data inicial (yyyy-MM-dd)
     #DataFim     — data final   (yyyy-MM-dd)

   COLUNAS DE RECORTE (segmentacao no Power BI, NAO parametro):
     escopo             OPERACIONAL | INTERCOMPANY
     entra_no_resultado SIM | NAO   (movimentacao interna, estoque, nao operacional)
     cod_empresa / empresa
     obra
     cod_natureza / natureza        -> o filtro por natureza que voce pediu
     classificacao                  -> linha do DRE
     valor_dre                      -> valor com sinal (+ receita / - custo e despesa)

   REGRAS APLICADAS (ver REGRAS_NEGOCIO.md):
     - somente Centro de Custo OBRAS (cod 4)
     - somente notas nao canceladas (Situacao = 'N')
     - natureza 19 (REMESSA ENTREGA FUTURA) marcada como IGNORAR_DUPLA_CONTAGEM
     - naturezas intercompany (16, 17, 21, 31) marcadas como escopo INTERCOMPANY
   ============================================================================= */

WITH natureza_map AS (
    /* Classificacao das naturezas — espelho de naturezas_classificacao.csv */
    SELECT *
    FROM (VALUES
        (  1, 'RECEITA_PRODUTO', 'SIM', 'OPERACIONAL', 11,  1),  -- 01.VENDA DE PRODUÇÃO PRÓPRIA SF
        (  2, 'ESTOQUE_COMPRA', 'NAO', 'OPERACIONAL', 99,  0),  -- 02.COMPRA DE MERCADORIAS
        (  3, 'REVISAR_CONTA_INATIVA', 'NAO', 'OPERACIONAL', 99,  0),  -- 03.BONIFICAÇÃO / BRINDES (ENTRADA)
        (  4, 'DEDUCAO_RECEITA', 'SIM', 'OPERACIONAL', 21, -1),  -- 04.DEVOLUÇÃO DE VENDA
        (  5, 'ESTOQUE_COMPRA', 'NAO', 'OPERACIONAL', 99,  0),  -- 05.DEVOLUCAO DE COMPRA DE FORNECEDOR
        (  6, 'CUSTO_INDIRETO_GGF', 'SIM', 'OPERACIONAL', 32, -1),  -- 06.COMPRA DE MATERIAL PARA USO E CONSUMO
        (  7, 'CUSTO_INDUSTRIAL', 'SIM', 'OPERACIONAL', 31, -1),  -- 07.AQUISIÇÃO DE FRETE
        (  8, 'DESPESA_OPERACIONAL', 'SIM', 'OPERACIONAL', 40, -1),  -- 08.BONIFICAÇÃO,DOAÇÃO E BRINDES (SAIDA)
        (  9, 'CUSTO_OBRA', 'SIM', 'OPERACIONAL', 30, -1),  -- 09.AQUISIÇÃO DE SERVIÇOS
        ( 10, 'RECEITA_SERVICO', 'SIM', 'OPERACIONAL', 10,  1),  -- 10.PRESTAÇÃO DE SERVIÇOS COM RETENÇÃO
        ( 11, 'ESTOQUE_COMPRA', 'NAO', 'OPERACIONAL', 99,  0),  -- 11.COMPRA DE MERCADORIAS GERENCIAL
        ( 12, 'IGNORAR_MOV_INTERNA', 'NAO', 'OPERACIONAL', 99,  0),  -- 12.RETIRADA FERRAMENTAS
        ( 13, 'SEM_CLASSIFICACAO', 'NAO', 'OPERACIONAL', 99,  0),  -- 13.RETORNO EPI
        ( 14, 'IGNORAR_MOV_INTERNA', 'NAO', 'OPERACIONAL', 99,  0),  -- 14.RETORNO FERRAMENTAS
        ( 15, 'IGNORAR_MOV_INTERNA', 'NAO', 'OPERACIONAL', 99,  0),  -- 15.BAIXA DE ESTOQUE POR PERDA OU USO
        ( 16, 'ELIMINAR_INTERCOMPANY', 'NAO', 'INTERCOMPANY', 99,  0),  -- 16.COMPRA DE MERCADORIAS TRANSFERENCIA AUTOMATICA
        ( 17, 'ELIMINAR_INTERCOMPANY', 'NAO', 'INTERCOMPANY', 99,  0),  -- 17.TRANSFERENCIA ENTRE EMPRESAS GERENCIAL
        ( 18, 'RECEITA_PRODUTO', 'SIM', 'OPERACIONAL', 11,  1),  -- 18.VENDA ENTREGA FUTURA
        ( 19, 'IGNORAR_DUPLA_CONTAGEM', 'NAO', 'OPERACIONAL', 99,  0),  -- 19.REMESSA ENTREGA FUTURA
        ( 20, 'CUSTO_OBRA', 'SIM', 'OPERACIONAL', 30, -1),  -- 20. SAÍDA MATERIAIS (CUSTO OBRA)
        ( 21, 'ELIMINAR_INTERCOMPANY', 'NAO', 'INTERCOMPANY', 99,  0),  -- 21.VENDA DE PRODUÇÃO PRÓPRIA ENTRE EMPRESAS
        ( 22, 'CUSTO_INDIRETO_GGF', 'SIM', 'OPERACIONAL', 32, -1),  -- 22.BAIXA DE ESTOQUE POR USO/CONSUMO - INDÚSTRIA
        ( 23, 'RECEITA_PRODUTO', 'SIM', 'OPERACIONAL', 11,  1),  -- 23.VENDA DE PRODUÇÃO PRÓPRIA
        ( 24, 'CUSTO_OBRA', 'SIM', 'OPERACIONAL', 30, -1),  -- 24.COMPRA DE MERCADORIAS
        ( 25, 'RECEITA_PRODUTO', 'SIM', 'OPERACIONAL', 11,  1),  -- 25.VENDA GERENCIAL
        ( 26, 'DEDUCAO_RECEITA', 'SIM', 'OPERACIONAL', 21, -1),  -- 26. ENTRADA DE MATERIAIS (CUSTO OBRA)
        ( 27, 'RECEITA_SERVICO', 'SIM', 'OPERACIONAL', 10,  1),  -- PRESTAÇÃO DE SERVIÇO COM DEDUCAO INSS
        ( 28, 'RECEITA_SERVICO', 'SIM', 'OPERACIONAL', 10,  1),  -- PRESTAÇÃO DE SERVIÇO SEM DEDUCOES
        ( 29, 'ESTOQUE_COMPRA', 'NAO', 'OPERACIONAL', 99,  0),  -- 29.REMESSA PARA CONSERTO - DENTRO DO ESTADO
        ( 30, 'IGNORAR_MOV_INTERNA', 'NAO', 'OPERACIONAL', 99,  0),  -- 30. RETORNO E DESCARTE DE FERRAMENTAS DANIFICADAS
        ( 31, 'ELIMINAR_INTERCOMPANY', 'NAO', 'INTERCOMPANY', 99,  0),  -- 31.COMPRA DE MERCADORIAS TRANSFERENCIA AUTOMATICA GE
        ( 32, 'CUSTO_OBRA', 'SIM', 'OPERACIONAL', 30, -1),  -- 32.REMESSA CANTEIRO DE OBRA
        ( 33, 'ESTOQUE_COMPRA', 'NAO', 'OPERACIONAL', 99,  0),  -- 33.DEVOLUCAO DE COMPRA DE FORNECEDOR - ARTEBASE
        ( 34, 'ESTOQUE_COMPRA', 'NAO', 'OPERACIONAL', 99,  0),  -- 34.REMESSA PARA CONSERTO - FORA DO ESTADO
        ( 35, 'RECEITA_SERVICO', 'SIM', 'OPERACIONAL', 10,  1),  -- 35. PRESTAÇÃO DE SERVIÇOS DE TRANSPORTE
        ( 36, 'IGNORAR_MOV_INTERNA', 'NAO', 'OPERACIONAL', 99,  0),  -- 36. ESTORNO REMESSA CANTEIRO DE OBRA
        ( 37, 'RECEITA_SERVICO', 'SIM', 'OPERACIONAL', 10,  1),  -- 37.PRESTAÇÃO DE SERVIÇOS SEM RETENÇÕES
        ( 38, 'ESTOQUE_COMPRA', 'NAO', 'OPERACIONAL', 99,  0),  -- 38.COMPRA DE MERCADORIAS GERENCIAL - SEM FINANCEIRO
        ( 39, 'IGNORAR_MOV_INTERNA', 'NAO', 'OPERACIONAL', 99,  0),  -- 39. REMANEJO ESTOQUE (SAIDA)
        ( 40, 'IGNORAR_MOV_INTERNA', 'NAO', 'OPERACIONAL', 99,  0),  -- 40. REMANEJO ESTOQUE (ENTRADA)
        ( 41, 'ESTOQUE_COMPRA', 'NAO', 'OPERACIONAL', 99,  0),  -- 41.COMPRA DE MERCADORIAS - FINANCEIRO
        ( 42, 'IGNORAR_MOV_INTERNA', 'NAO', 'OPERACIONAL', 99,  0),  -- 42.RETIRADA FERRAMENTAS P/ FÁBRICA
        ( 43, 'SEM_CLASSIFICACAO', 'NAO', 'OPERACIONAL', 99,  0),  -- 43.RETORNO FERRAMENTAS DA FÁBRICA
        ( 44, 'SEM_CLASSIFICACAO', 'NAO', 'OPERACIONAL', 99,  0),  -- 44. RETORNO E DESCARTE DE FERRAMENTAS DANIFICADAS DA
        ( 45, 'CUSTO_OBRA', 'SIM', 'OPERACIONAL', 30, -1),  -- 45.COMPRA DE MERCADORIAS - USO OBRA - FINANCEIRO
        ( 46, 'CUSTO_INDIRETO_GGF', 'SIM', 'OPERACIONAL', 32, -1),  -- 46.COMPRA DE MERCADORIAS/PEÇAS - VEÍCULOS - FINANCEI
        ( 47, 'CUSTO_OBRA', 'SIM', 'OPERACIONAL', 30, -1),  -- 47.SERVIÇOS CONTRATADOS - FINANCEIRO
        ( 48, 'CUSTO_INDUSTRIAL', 'SIM', 'OPERACIONAL', 31, -1),  -- 48.CONSERVAÇÃO DE MAQUINAS E EQUIPAMENTOS - FINANCEI
        ( 49, 'CUSTO_INDIRETO_GGF', 'SIM', 'OPERACIONAL', 32, -1),  -- 49.COMBUSTIVEIS E LUBRIFICANTES - FINANCEIRO
        ( 50, 'IMOBILIZADO', 'NAO', 'OPERACIONAL', 99,  0),  -- 50.COMPRA DE MERCADORIAS - ENTRADA IMPORTAÇÃO
        ( 51, 'IGNORAR_MOV_INTERNA', 'NAO', 'OPERACIONAL', 99,  0),  -- 51.BAIXA DE ESTOQUE DE TERCEIROS POR PERDA
        ( 52, 'IMOBILIZADO', 'NAO', 'OPERACIONAL', 99,  0),  -- 52.COMPRA DE MAQUINAS E EQUIPAMENTOS
        ( 53, 'RECEITA_NAO_OPER', 'NAO', 'OPERACIONAL', 60,  1),  -- VENDA DE ATIVO IMOBILIZADO
        ( 54, 'DEDUCAO_RECEITA', 'SIM', 'OPERACIONAL', 21, -1),  -- 54.DEVOLUÇÃO DE VENDA FUTURA
        ( 55, 'CUSTO_INDIRETO_GGF', 'SIM', 'OPERACIONAL', 32, -1),  -- 55.BAIXA DE ESTOQUE POR USO/CONSUMO - ADM
        ( 56, 'CUSTO_INDIRETO_GGF', 'SIM', 'OPERACIONAL', 32, -1),  -- 56.BAIXA DE ESTOQUE POR USO/CONSUMO - SERVIÇOS OBRAS
        ( 57, 'RECEITA_SERVICO', 'SIM', 'OPERACIONAL', 10,  1),  -- 57.ADMINISTRAÇÃO DE OBRAS
        ( 58, 'CUSTO_INDIRETO_GGF', 'SIM', 'OPERACIONAL', 32, -1),  -- 58.MANUTENÇÃO DE VEÍCULOS- FINANCEIRO
        ( 59, 'RECEITA_SERVICO', 'SIM', 'OPERACIONAL', 10,  1),  -- 59.PRESTAÇÃO DE SERVIÇOS SEM RETENÇÃO
        ( 60, 'CUSTO_INDIRETO_GGF', 'SIM', 'OPERACIONAL', 32, -1),  -- 60.PNEUS - FINANCEIRO
        ( 61, 'DESPESA_OPERACIONAL', 'SIM', 'OPERACIONAL', 40, -1),  -- 61.PUBLICIDADE E PROPAGANDA - FINANCEIRO
        ( 62, 'NAO_E_RECEITA', 'NAO', 'OPERACIONAL', 99,  0),  -- 62.REMESSA COMPLEMENTAR PARA TRANSPORTE
        ( 63, 'CUSTO_INDIRETO_GGF', 'SIM', 'OPERACIONAL', 32, -1),  -- 63.BAIXA DE ESTOQUE DE COMBUSTÍVEL
        ( 64, 'CUSTO_INDIRETO_GGF', 'SIM', 'OPERACIONAL', 32, -1),  -- 64. SAÍDA PEÇAS E COMPONENTES - VEÍCULOS
        ( 65, 'CUSTO_INDIRETO_GGF', 'SIM', 'OPERACIONAL', 32, -1),  -- 65. SAÍDA PNEUS - VEÍCULOS
        ( 66, 'CUSTO_INDUSTRIAL', 'SIM', 'OPERACIONAL', 31, -1),  -- 66. SAÍDA DE PEÇAS PARA MÁQUINAS E EQUIPAMENTOS
        ( 67, 'DESPESA_OPERACIONAL', 'SIM', 'OPERACIONAL', 40, -1)   -- 67.BAIXA DE ESTOQUE POR USO/CONSUMO - INFORMÁTICA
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
  AND n.DataEmissao >= '#DataInicio'
  AND n.DataEmissao <  DATEADD(day, 1, '#DataFim')
GROUP BY nm.escopo, nm.entra_no_resultado, n.CodEmpresas, e.RazaoSocial,
         YEAR(n.DataEmissao), MONTH(n.DataEmissao),
         nc.CodSubCentrosCusto, sc.Descricao,
         n.CodNaturezaOperacao, no.Descricao,
         pc.Conta, pc.Descricao, nm.classificacao, nm.ordem_dre
ORDER BY cod_empresa, ano_mes, nm.ordem_dre, obra;
