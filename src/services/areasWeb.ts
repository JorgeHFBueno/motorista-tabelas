// Áreas da WEB (decisão do responsável de 2026-11-16; The Manuscript, funcionarios.md): funcionarios/{uid}.areas =
// { área: 'ver' | 'editar' }; área ausente = sem acesso. O adm2 vê e edita todas. O Friday e a Tools têm um nível
// só (gravado como 'editar'). Só o adm2 dá áreas. As mesmas listas estão nas Functions (functions/credenciais.ts) e nas Rules.
export const AREAS = [
  { chave: 'logistica', rotulo: 'Logística', ver: 'KPI, abastecimentos, bombas e Cronograma', editar: 'lançar e corrigir abastecimentos, entrada de diesel e montar o cronograma' },
  { chave: 'mecanica', rotulo: 'Mecânica', ver: 'é mecânico (Checklist e Manutenção no app e no /motorista); Veículos, Registros e Checklists', editar: 'também renomear, KM inicial, normalizar KM, manutenções e as tarefas do Cronograma' },
  { chave: 'engenharia', rotulo: 'Engenharia', ver: 'Cronograma, Prazos e Obras', editar: 'Status do LOTE e medições' },
  { chave: 'comercial', rotulo: 'Comercial', ver: 'Painel, Negócios e Contatos', editar: 'criar e editar negócios e contatos, mover no funil e arquivos' },
  { chave: 'gestao', rotulo: 'Gestão', ver: 'todos os Projetos estratégicos (sem a área, cada um vê os projetos em que é responsável)', editar: 'também a aba Edição: etapas, responsáveis e etiquetas de status' },
  { chave: 'faturamento', rotulo: 'Faturamento', ver: 'receita bruta por mês, tipo e empresa (em Gestão)', editar: 'também a receita por cliente e as notas, nota a nota' },
  { chave: 'resultado', rotulo: 'Resultado por obra', ver: 'receita, custo, contribuição e margem de cada obra, por categoria (em Gestão)', editar: 'também o plano de contas e as notas de receita' },
  { chave: 'dashboard', rotulo: 'Dashboard financeiro', ver: 'resultado em competência e caixa, obras, empresas, custos, tributos e reconciliação (em Gestão)', editar: 'também o plano de contas, a origem da receita (notas) e a Auditoria' },
  { chave: 'almoxarifado', rotulo: 'Almoxarifado', ver: 'Manutenções dos itens, Movimentação e Máquinas (em demonstração)', editar: 'registrar, editar e excluir manutenções; registrar entradas e saídas' },
  // Compras (2026-12-16): acesso diferente das outras áreas — 'ver' é só fazer e acompanhar os próprios pedidos.
  { chave: 'compras', rotulo: 'Compras', ver: 'só Pedidos, na aba Meus pedidos (fazer e acompanhar os próprios pedidos)', editar: 'tudo: Painel (gasto com material, com nome e CNPJ dos fornecedores), Cotações e todos os Pedidos; o WhatsApp das Cotações e o envio do retrato pela API (a chave do robô)' },
  { chave: 'escritorio', rotulo: 'Escritório', ver: 'Controle: aluguel, água, luz, telefone e alimentação dos mestres nas obras', editar: 'lançar, corrigir, marcar como pago e excluir' },
  { chave: 'automacoes', rotulo: 'Central dos robôs', ver: 'estado, rodadas, problemas e caderno de casos dos robôs', editar: 'também marcar problemas como resolvidos e enviar pela API (a chave do vigia)' },
  { chave: 'erp', rotulo: 'ERP', ver: 'telas do ERP em demonstração (sem gravação) e a aprovação de cada página', editar: 'aprovar ou não cada página do ERP; cadastrar e editar quando houver gravação' },
  { chave: 'portal', rotulo: 'Portal do cliente', ver: 'Clientes, Contratos, Atendimento e Notícias', editar: 'logins, contratos, atendimento e notícias' },
  { chave: 'cadastros', rotulo: 'Cadastros', ver: 'lista de usuários', editar: 'criar e editar pessoas, credenciais do app e Kiosk' },
  { chave: 'manuscript', rotulo: 'The Manuscript', ver: 'leitor', editar: 'leitor e chat' },
  { chave: 'friday', rotulo: 'Friday', ver: '', editar: 'quadros (um nível só)' },
  { chave: 'tools', rotulo: 'Tools', ver: '', editar: 'Ferramentas ao lado do sino, como o Canvas (um nível só)' },
] as const;

export type Area = (typeof AREAS)[number]['chave'];
export type Nivel = 'ver' | 'editar';
export type Areas = Partial<Record<Area, Nivel>>;

export const AREAS_NIVEL_UNICO: readonly Area[] = ['friday', 'tools'];
const CHAVES = AREAS.map((a) => a.chave) as readonly string[];

/** Áreas válidas de um mapa gravado (chaves e níveis desconhecidos saem; o Friday é sempre 'editar'). */
export function areasValidas(valor: unknown): Areas {
  const v = valor && typeof valor === 'object' && !Array.isArray(valor) ? (valor as Record<string, unknown>) : {};
  const areas: Areas = {};
  for (const a of CHAVES as readonly Area[]) {
    if (v[a] === 'editar' || v[a] === 'ver') areas[a] = AREAS_NIVEL_UNICO.includes(a) ? 'editar' : (v[a] as Nivel);
  }
  return areas;
}

/** Áreas em vigor de um funcionarios/{uid}: o mapa areas (documento sem ele não tem área). */
export function areasDoFuncionario(data: Record<string, unknown>): Areas {
  return areasValidas(data.areas);
}
