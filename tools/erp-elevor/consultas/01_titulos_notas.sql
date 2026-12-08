/* =============================================================================
   ERP LEDUR — TÍTULOS DAS NOTAS DO ELEVOR (convivência, decisão de 2026-12-08)
   -----------------------------------------------------------------------------
   Enquanto as notas fiscais forem emitidas no Elevor, os títulos que elas geram
   nascem lá. Esta consulta traz, para o ERP, os títulos de nota criados ou
   alterados numa janela de tempo (a Function guarda até onde já trouxe e pede
   a janela seguinte). Somente leitura. The Manuscript,
   03_APLICACAO_WEB/24_ERP_IMPLANTACAO.md, "Títulos das notas pela API".

   PARAMETROS DA API (ERP360):
     #DataInicio — início da janela (yyyy-MM-ddTHH:mm:ss), incluído
     #DataFim    — fim da janela    (yyyy-MM-ddTHH:mm:ss), excluído

   SAIDA: uma linha por título, com os dados da nota. Ficam FORA, de propósito,
   as colunas sensíveis (débito em conta, chave e QR Code do PIX, dados da API
   do banco) e as colunas sem uso no ERP (cartão/TEF, Comex, grãos, frota).
   ============================================================================= */
SELECT
  t.Cod, t.CodEmpresas, t.Tipo, t.CodClientes, t.Numero, t.Sequencia, t.TotalParcelas,
  t.CodFinanceiroTipoDocumentos, t.CodFinanceiroTitulosSituacao, t.DataEmissao, t.DataVencimento,
  t.Valor, t.ValorPago, t.DataPagamento, t.CodPlanoContas, t.CodHistoricos, t.ObservacaoHistorico,
  t.CodBancos, t.CodMeiosPagamentos, t.CodCondicoesPagamentos, t.CodNaturezaOperacao,
  t.CodNotas, t.CodPedidos, t.CodVendedores, t.ComissaoVendedor,
  t.DescontoPontualidadePercentual, t.DescontoPontualidadeValor, t.BoletoJurosMora, t.BoletoMulta,
  t.NossoNumero, t.LinhaDigitavel, t.DataCriacao, t.DataAlteracao, t.DataUltimaAlteracao,
  n.NumeroNota, n.Serie, n.Modelo, n.Situacao AS SituacaoNota, n.DataEmissao AS DataEmissaoNota
FROM TAB_FinanceiroTitulos t
JOIN TAB_Notas n ON n.Cod = t.CodNotas
WHERE t.CodNotas > 0
  AND COALESCE(t.DataUltimaAlteracao, t.DataAlteracao, t.DataCriacao) >= '#DataInicio'
  AND COALESCE(t.DataUltimaAlteracao, t.DataAlteracao, t.DataCriacao) <  '#DataFim'
ORDER BY t.Cod
