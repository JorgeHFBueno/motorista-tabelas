// Catálogo da Auditoria do Dashboard financeiro (Manuscript 03_APLICACAO_WEB/23_DASHBOARD_FINANCEIRO.md): o que cada query do ERP360
// faz, de que tabelas lê, que campos devolve, quais o painel usa e as regras de agregação; e de onde vem cada indicador. Copiado do
// ledur-dashboard-financeiro (functions/src/dashboard/query-audit-catalog.js) em 2026-12-03; o SQL de cada query está em functions/sql/.

export const CATALOGO = {
  "caixa": {
    "title": "Caixa por obra",
    "purpose": "Regime caixa por obra, com movimentos de banco/caixa e remessas de natureza 32 agregados por periodo.",
    "sourceFile": "functions/sql/01_caixa_por_obra.sql",
    "parameters": [
      "DataInicio",
      "DataFim"
    ],
    "tables": [
      "TAB_FinanceiroBancosCaixa",
      "TAB_FinanceiroBancosCaixaCentrosCusto",
      "TAB_ContabilidadePlanoContas",
      "TAB_Empresas",
      "TAB_SubCentrosCusto",
      "TAB_Notas",
      "TAB_NotasCentrosCusto",
      "TAB_NaturezaOperacao"
    ],
    "outputFields": [
      "origem",
      "escopo",
      "entra_no_resultado",
      "cod_empresa",
      "empresa",
      "ano",
      "mes",
      "ano_mes",
      "cod_obra",
      "obra",
      "conta",
      "conta_descricao",
      "classificacao",
      "ordem_dre",
      "valor",
      "valor_dre",
      "qtd_lancamentos"
    ],
    "dashboardUsedFields": [
      "escopo",
      "entra_no_resultado",
      "cod_empresa",
      "empresa",
      "ano_mes",
      "cod_obra",
      "obra",
      "classificacao",
      "valor_dre"
    ],
    "dashboardUses": [
      "KPIs de caixa",
      "Divergencia caixa versus competencia",
      "Contribuicao por obra",
      "Evolucao mensal",
      "Empresas",
      "Classificacoes"
    ],
    "aggregationRules": {
      "requiredFlags": {
        "entra_no_resultado": "SIM",
        "escopo": "OPERACIONAL"
      },
      "receita": "classificacao iniciada por RECEITA_ soma valor_dre em receita",
      "custos": "valor_dre negativo soma como custo; classificacao com CUSTO, DESPESA ou DEDUCAO positiva reduz custos",
      "ignoredClasses": [
        "RECEITA_NAO_OPER",
        "DESPESA_NAO_OPER"
      ]
    }
  },
  "competencia": {
    "title": "Competencia por obra",
    "purpose": "Regime competencia por obra, com notas nao canceladas classificadas por natureza e agregadas por data de emissao.",
    "sourceFile": "functions/sql/02_competencia_por_obra.sql",
    "parameters": [
      "DataInicio",
      "DataFim"
    ],
    "tables": [
      "TAB_Notas",
      "TAB_NotasCentrosCusto",
      "TAB_NaturezaOperacao",
      "TAB_Empresas",
      "TAB_ContabilidadePlanoContas",
      "TAB_SubCentrosCusto"
    ],
    "outputFields": [
      "escopo",
      "entra_no_resultado",
      "cod_empresa",
      "empresa",
      "ano",
      "mes",
      "ano_mes",
      "cod_obra",
      "obra",
      "cod_natureza",
      "natureza",
      "conta",
      "conta_descricao",
      "classificacao",
      "ordem_dre",
      "valor",
      "valor_dre",
      "qtd_notas"
    ],
    "dashboardUsedFields": [
      "escopo",
      "entra_no_resultado",
      "cod_empresa",
      "empresa",
      "ano_mes",
      "cod_obra",
      "obra",
      "classificacao",
      "valor_dre"
    ],
    "dashboardUses": [
      "KPIs de competencia",
      "Divergencia caixa versus competencia",
      "Contribuicao por obra",
      "Evolucao mensal",
      "Empresas",
      "Classificacoes"
    ],
    "aggregationRules": {
      "requiredFlags": {
        "entra_no_resultado": "SIM",
        "escopo": "OPERACIONAL"
      },
      "receita": "classificacao iniciada por RECEITA_ soma valor_dre em receita",
      "custos": "valor_dre negativo soma como custo; classificacao com CUSTO, DESPESA ou DEDUCAO positiva reduz custos",
      "ignoredClasses": [
        "ESTOQUE_COMPRA",
        "REVISAR_CONTA_INATIVA",
        "IGNORAR_MOV_INTERNA",
        "SEM_CLASSIFICACAO",
        "ELIMINAR_INTERCOMPANY",
        "IGNORAR_DUPLA_CONTAGEM",
        "IMOBILIZADO",
        "RECEITA_NAO_OPER",
        "NAO_E_RECEITA"
      ]
    }
  },
  "impostos": {
    "title": "Impostos notas servico",
    "purpose": "Receita bruta de servicos e tributos efetivamente retornados por empresa, mes, natureza, tributo e tipo.",
    "sourceFile": "functions/sql/03_impostos_notas_servico.sql",
    "parameters": [
      "DataInicio",
      "DataFim"
    ],
    "tables": [
      "TAB_Notas",
      "TAB_Empresas",
      "TAB_NaturezaOperacao"
    ],
    "outputFields": [
      "cod_empresa",
      "empresa",
      "crt",
      "regime_tributario",
      "ano",
      "mes",
      "ano_mes",
      "cod_natureza",
      "natureza",
      "tributo",
      "tipo_tributo",
      "receita_bruta_servico",
      "valor_tributo",
      "qtd_notas"
    ],
    "dashboardUsedFields": [
      "cod_empresa",
      "empresa",
      "tributo",
      "tipo_tributo",
      "receita_bruta_servico",
      "valor_tributo",
      "qtd_notas"
    ],
    "dashboardUses": [
      "Tributos sobre servicos",
      "Tributos por empresa"
    ],
    "aggregationRules": {
      "requiredFlags": {},
      "tributos": "soma somente valores retornados pela query; receita_bruta_servico e qtd_notas ja vêm zerados nas linhas repetidas para nao duplicar faturamento",
      "receita": "receita bruta de servicos vem do campo receita_bruta_servico, com natureza 32 excluida pela SQL",
      "custos": "nao calcula PIS, COFINS, IRPJ ou CSLL por aliquota presumida",
      "ignoredClasses": []
    }
  },
  "reconciliacao": {
    "title": "Reconciliacao caixa",
    "purpose": "Classifica toda a movimentacao de banco/caixa do periodo entre o que entra no dashboard e o que fica fora, com motivo agregado.",
    "sourceFile": "functions/sql/04_reconciliacao_caixa.sql",
    "parameters": [
      "DataInicio",
      "DataFim"
    ],
    "tables": [
      "TAB_FinanceiroBancosCaixa",
      "TAB_Empresas",
      "TAB_FinanceiroBancosCaixaCentrosCusto",
      "TAB_CentrosCusto",
      "TAB_ContabilidadePlanoContas"
    ],
    "outputFields": [
      "cod_empresa",
      "empresa",
      "ano",
      "mes",
      "ano_mes",
      "entra_no_dashboard",
      "motivo",
      "valor",
      "qtd_lancamentos"
    ],
    "dashboardUsedFields": [
      "entra_no_dashboard",
      "motivo",
      "valor",
      "qtd_lancamentos"
    ],
    "dashboardUses": [
      "Reconciliacao de caixa",
      "Qualidade de cadastro"
    ],
    "aggregationRules": {
      "requiredFlags": {},
      "reconciliacao": "preserva sinais de valor, soma SIM e NAO separadamente e nunca esconde motivos excluidos do dashboard",
      "receita": "nao aplicavel",
      "custos": "nao aplicavel",
      "ignoredClasses": []
    }
  },
  "historicoObra": {
    "title": "Historico de uma obra em competencia",
    "purpose": "Consulta sob demanda de uma unica obra, filtrada na origem e agregada com a semantica da query de competencia.",
    "sourceFile": "functions/sql/06_competencia_historico_obra.sql",
    "parameters": [
      "CodObra",
      "DataInicio",
      "DataFim"
    ],
    "tables": [
      "TAB_Notas",
      "TAB_NotasCentrosCusto",
      "TAB_NaturezaOperacao",
      "TAB_Empresas",
      "TAB_ContabilidadePlanoContas",
      "TAB_SubCentrosCusto"
    ],
    "outputFields": [
      "escopo",
      "entra_no_resultado",
      "cod_empresa",
      "empresa",
      "ano",
      "mes",
      "ano_mes",
      "cod_obra",
      "obra",
      "cod_natureza",
      "natureza",
      "conta",
      "conta_descricao",
      "classificacao",
      "ordem_dre",
      "valor",
      "valor_dre",
      "qtd_notas"
    ],
    "dashboardUsedFields": [
      "escopo",
      "entra_no_resultado",
      "ano_mes",
      "cod_obra",
      "obra",
      "classificacao",
      "valor_dre"
    ],
    "dashboardUses": [
      "Resumo acumulado da obra",
      "Serie mensal",
      "Classificacoes",
      "Plano de contas admin-only"
    ],
    "aggregationRules": {
      "requiredFlags": {
        "entra_no_resultado": "SIM",
        "escopo": "OPERACIONAL"
      },
      "receita": "mesma regra da query competencia: classificacao RECEITA_ soma valor_dre em receita",
      "custos": "mesma regra da query competencia para custos, despesas e deducoes",
      "ignoredClasses": []
    }
  },
  "notas": {
    "title": "Notas de receita por obra",
    "purpose": "Auditoria pontual admin-only dos documentos de receita de uma obra e conta em periodo curto.",
    "sourceFile": "functions/sql/05_notas_receita_por_obra.sql",
    "parameters": [
      "CodObra",
      "Conta",
      "DataInicio",
      "DataFim"
    ],
    "tables": [
      "TAB_Notas",
      "TAB_NotasCentrosCusto",
      "TAB_NaturezaOperacao",
      "TAB_ContabilidadePlanoContas"
    ],
    "outputFields": [
      "numero",
      "data",
      "valor"
    ],
    "dashboardUsedFields": [
      "numero",
      "data",
      "valor"
    ],
    "dashboardUses": [
      "Detalhamento admin-only da receita por obra"
    ],
    "aggregationRules": {
      "requiredFlags": {},
      "receita": "somente naturezas classificadas como receita pela query de competencia",
      "custos": "nao aplicavel",
      "ignoredClasses": []
    }
  }
} as const;

export type AliasCatalogo = keyof typeof CATALOGO;

export const ORIGENS_DOS_INDICADORES = [
  {
    "indicator": "Receita Caixa",
    "query": "caixa",
    "fields": [
      "classificacao",
      "valor_dre"
    ]
  },
  {
    "indicator": "Custos Caixa",
    "query": "caixa",
    "fields": [
      "classificacao",
      "valor_dre"
    ]
  },
  {
    "indicator": "Receita Competencia",
    "query": "competencia",
    "fields": [
      "classificacao",
      "valor_dre"
    ]
  },
  {
    "indicator": "Custos Competencia",
    "query": "competencia",
    "fields": [
      "classificacao",
      "valor_dre"
    ]
  },
  {
    "indicator": "Obras",
    "query": "caixa, competencia",
    "fields": [
      "cod_obra",
      "obra"
    ]
  },
  {
    "indicator": "Empresas",
    "query": "caixa, competencia",
    "fields": [
      "cod_empresa",
      "empresa"
    ]
  },
  {
    "indicator": "Serie mensal",
    "query": "caixa, competencia",
    "fields": [
      "ano_mes"
    ]
  },
  {
    "indicator": "Classificacoes",
    "query": "caixa, competencia",
    "fields": [
      "classificacao"
    ]
  },
  {
    "indicator": "Receita bruta servicos",
    "query": "impostos",
    "fields": [
      "receita_bruta_servico"
    ]
  },
  {
    "indicator": "Qtd notas servico",
    "query": "impostos",
    "fields": [
      "qtd_notas"
    ]
  },
  {
    "indicator": "Tributo",
    "query": "impostos",
    "fields": [
      "tributo",
      "tipo_tributo",
      "valor_tributo"
    ]
  },
  {
    "indicator": "Movimentacao",
    "query": "reconciliacao",
    "fields": [
      "valor"
    ]
  },
  {
    "indicator": "Inclusao/exclusao",
    "query": "reconciliacao",
    "fields": [
      "entra_no_dashboard"
    ]
  },
  {
    "indicator": "Motivo",
    "query": "reconciliacao",
    "fields": [
      "motivo"
    ]
  },
  {
    "indicator": "Quantidade",
    "query": "reconciliacao",
    "fields": [
      "qtd_lancamentos"
    ]
  }
] as const;
