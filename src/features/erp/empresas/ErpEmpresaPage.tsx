import { useMemo, useState, type ReactNode } from 'react';
import { useLocation, useNavigate, useParams } from 'react-router-dom';
import { useTituloPagina } from '../../../components/cabecalhoPagina';
import '../erpElevor.css';
import { montar, type Campo } from '../camposFicha';
import { lerCampos } from '../cadastros/cadastroSimples';
import BotaoExcluir from '../cadastros/BotaoExcluir';
import { gravarItemCatalogo, mensagemDoErro, useItensCatalogo } from '../cadastros/catalogosErp';
import { LinhaFicha } from '../FichaCampos';
import { UFS } from '../pessoas/pessoasExemplo';
import { useCidades, type Cidade } from '../pessoas/pessoasErp';
import {
  AMBIENTES_NFE, AMBIENTES_NFSE, AVISO_EMPRESAS_REAL, CATALOGO_EMPRESAS, conferirEmpresaReal, empresaDaFicha, FUSOS_HORARIOS, opcaoCidade, R,
  REGIMES_ESPECIAIS, REGIMES_TRIBUTARIOS, SIM_NAO, TIPOS_EMISSAO, TIPOS_EMPRESA, valoresDaEmpresa, type ItemEmpresa,
} from './empresasReal';

// /erp/empresas/:id: Cadastro de Empresas (CD_Empresas do Elevor), como a ficha do cadastro "empresas" do ERP do Samuel (rótulos em
// negrito), com os dados reais do catálogo erp-catalogos/empresas (2026-12-08; empresasReal.ts): Código (o do Elevor; a empresa nova
// recebe o seguinte ao gravar), Tipo e Ativo no alto e as abas Principal, Responsável, NFe | NFSe, Fiscal, Parâmetros, Naturezas (os
// códigos das naturezas de operação bloqueadas) e Integrações. Saíram da demonstração: Setores e a lista de CPFs/CNPJs autorizados
// para o XML (o Elevor não tem as tabelas) e a caixa "Incluir Despesas Acessórias na Base de Cálculo de ICMS" (sem coluna no Elevor).
// A Inscrição Estadual ST são os dois pares UF/IE do Elevor. Bancos, plano, tabelas de preço e consumidor final vão pelo código (esses
// cadastros ainda não estão todos no ERP). Credenciais e certificado digital ficam fora do ERP. Gravar vai para a Function
// erpCatalogoGravar; Excluir vale para o que nada usa (BotaoExcluir). The Manuscript, 03_APLICACAO_WEB/01_ROTAS_E_NAVEGACAO.md#erp.

const t = (rotulo: string, largura: Campo['largura'] = 'medio', extra: Partial<Campo> = {}): Campo => ({ rotulo, largura, ...extra });
const op = (rotulo: string, opcoes: Record<string, string> | string[], largura: Campo['largura'] = 'medio', extra: Partial<Campo> = {}): Campo => (
  { rotulo, tipo: 'opcoes', opcoes: Array.isArray(opcoes) ? opcoes : Object.values(opcoes), largura, ...extra });
const radio = (rotulo: string, opcoes: Record<string, string>, extra: Partial<Campo> = {}): Campo => ({ rotulo, tipo: 'radio', opcoes: Object.values(opcoes), ...extra });
const cx = (rotulo: string, extra: Partial<Campo> = {}): Campo => ({ rotulo, tipo: 'caixa', ...extra });
const pc = (rotulo: string, extra: Partial<Campo> = {}): Campo => ({ rotulo, tipo: 'percentual', largura: 'curto', ...extra });
const cod = (rotulo: string, ajuda: string, extra: Partial<Campo> = {}): Campo => ({ rotulo, largura: 'curto', ajuda, ...extra });
const BANCO = 'O código da conta em Bancos/Caixa.';
const EMPRESA = 'O código da empresa.';

const CABECALHO: Campo[] = [
  { rotulo: R.codigo, largura: 'curto', desabilitado: true }, radio(R.tipo, TIPOS_EMPRESA, { junto: true }), cx(R.ativo),
];
const ABAS: Array<[string, Campo[]]> = [
  ['Principal', [
    t(R.descricao, 'cheio', { ajuda: 'nome curto que aparece nas telas' }), t(R.abreviatura, 'medio', { junto: true }),
    t(R.razaoSocial, 'cheio'), t(R.cnpj, 'medio', { junto: true }),
    t(R.inscricaoEstadual, 'cheio'), t(R.inscricaoMunicipal, 'medio', { junto: true }),
    { rotulo: R.cidade, especial: 'cidade' },
    t(R.bairro, 'cheio'), t(R.cep, 'medio', { junto: true }),
    t(R.endereco, 'cheio'), t(R.numero, 'curto', { junto: true }),
    t(R.telefone, 'cheio'), t(R.email, 'medio', { junto: true }),
    t(R.site),
  ]],
  ['Responsável', [
    op(R.responsavelLegal, SIM_NAO, 'curto', { secao: 'Responsável Societário' }),
    t(R.responsavel), t(R.cpfResponsavel, 'medio', { junto: true }),
    t(R.contador, 'cheio', { secao: 'Responsável Fiscal/Contábil' }),
    t(R.cpfContador), t(R.cnpjContador, 'medio', { junto: true }),
    t(R.crc), op(R.ufCrc, UFS, 'curto', { junto: true }),
    t(R.sequencialCrc), { rotulo: R.validadeCrc, tipo: 'data', junto: true },
    t(R.telefoneContador), t(R.emailContador, 'medio', { junto: true }),
    { rotulo: R.cidadeContador, especial: 'cidadeContador' }, t(R.bairroContador),
  ]],
  ['NFe | NFSe', [
    radio(R.ambienteNFe, AMBIENTES_NFE, { secao: 'NF-e' }),
    t(R.serieNota, 'curto'), op(R.tipoEmissao, TIPOS_EMISSAO, 'medio', { junto: true }),
    { rotulo: R.bloquearNFeAcimaValor, tipo: 'moeda' },
    cx(R.envioAssincronoNFe),
    radio(R.ambienteNFSe, AMBIENTES_NFSE, { secao: 'NFS-e' }),
    t(R.serieNFSe, 'curto'),
    cx(R.bloquearNFeConjugada), cx(R.nfseAmbienteNacional, { junto: true }),
  ]],
  ['Fiscal', [
    op(R.regimeTributario, REGIMES_TRIBUTARIOS), t(R.cnae, 'medio', { junto: true, ajuda: 'Só os números (ex.: 4212000).' }),
    op(R.ufST, UFS, 'curto', { secao: 'Substituição Tributária' }), t(R.inscricaoST, 'medio', { junto: true }),
    op(R.ufST2, UFS, 'curto'), t(R.inscricaoST2, 'medio', { junto: true }),
    pc(R.aliquotaISSQN, { secao: 'Alíquotas Diversas' }), pc(R.aliquotaIRRF, { junto: true }),
    pc(R.aliquotaINSS), pc(R.aliquotaPIS, { junto: true }),
    pc(R.aliquotaCOFINS), pc(R.aliquotaCSLL, { junto: true }),
    pc(R.aliquotaPISRetencao), pc(R.aliquotaCOFINSRetencao, { junto: true }),
    pc(R.aliquotaSimples),
    t(R.listaServico, 'medio', { secao: 'Dados para NFE de Serviço' }), t(R.codigoTributacaoMunicipio, 'medio', { junto: true }),
    t(R.nbs), t(R.codigoTributacaoNacional, 'medio', { junto: true }),
    t(R.naturezaDentro), t(R.naturezaFora, 'medio', { junto: true }),
    t(R.naturezaDentroDescricao), t(R.naturezaForaDescricao, 'medio', { junto: true }),
    op(R.regimeEspecial, REGIMES_ESPECIAIS),
    { rotulo: R.valorIRDispensado, tipo: 'moeda' }, { rotulo: R.valorPisCofinsCsllDispensado, tipo: 'moeda', junto: true },
    radio(R.contribuinteIPI, SIM_NAO, { secao: 'Outros Dados' }),
    radio(R.optanteROTST, SIM_NAO), t(R.mirc, 'medio', { junto: true }),
    cx(R.diminuirICMSProprio), cx(R.diminuirICMSProprioTransferencia, { junto: true }),
    cx(R.creditoIPIFornecedor), cx(R.naoSomarICMSST, { junto: true }),
    cx(R.naoSomarDiminuirICMSST), cx(R.naoSomarIPI, { junto: true }),
    cx(R.naoIncluirFreteBaseICMS), cx(R.enviarHashResponsavel, { junto: true }),
    t(R.cstCBSIBS, 'medio', { secao: 'Reforma Tributária' }), t(R.classificacaoCBSIBS, 'medio', { junto: true }),
    cx(R.regimeEspecifico), cx(R.regimeFavorecido, { junto: true }),
    cx(R.naoEnviarReformaTributaria),
  ]],
  ['Parâmetros', [
    cod(R.matriz, EMPRESA, { secao: 'Configurações Gerais da Empresa' }), op(R.fusoHorario, FUSOS_HORARIOS, 'medio', { junto: true }),
    t(R.horasVariacao, 'curto'), cod(R.empresaTransferencia, EMPRESA, { junto: true }),
    cod(R.bancoReferencia, BANCO), t(R.nire, 'medio', { junto: true }),
    cod(R.planoContabilidade, 'O código do plano da contabilidade no Elevor.', { secao: 'Configurações Contábeis e Financeiras' }),
    cod(R.bancoChequesEmitidos, BANCO), cod(R.bancoChequesEmitidosCompensacao, BANCO, { junto: true }),
    cod(R.bancoChequesRecebidos, BANCO), cod(R.bancoChequesRecebidosCompensacao, BANCO, { junto: true }),
    cx(R.integracaoContabilAssociados),
    cod(R.precoMinimo, 'O código da tabela de preço no Elevor (as tabelas de preço ainda não estão no ERP).', { secao: 'Configurações Comerciais' }),
    cod(R.tabelaPrecoPadrao, 'O código da tabela de preço no Elevor (as tabelas de preço ainda não estão no ERP).', { junto: true }),
    cod(R.consumidorFinal, 'O código do cliente em Clientes e Fornecedores.'),
    cod(R.tipoComissao, 'O código do Elevor.', { junto: true }),
    t(R.sequenciaRecibo, 'curto'), t(R.especieTransportador, 'medio', { junto: true }),
    t(R.mensagemNF, 'cheio'),
    cx(R.bloquearFormasPagamentoDiferente), cx(R.calcularReducaoImpostos, { junto: true }),
    cx(R.bloquearEstoqueNegativo, { secao: 'Configurações de Estoque' }), cx(R.bloquearDisponivelPedido, { junto: true }),
    cx(R.bloquearDisponivel), cx(R.bloquearNegativoPreVenda, { junto: true }),
    cx(R.bloquearNegativoPedido), cx(R.bloquearDisponivelPreVenda, { junto: true }),
    cx(R.bloquearNegativoOS), cx(R.bloquearDisponivelOS, { junto: true }),
    t(R.descricaoCarta, 'cheio', { secao: 'Dados para Impressão de Carta de Cobrança' }),
    t(R.telefoneCarta), t(R.emailCarta, 'medio', { junto: true }),
    { rotulo: R.mensagemOrdemEntrega, tipo: 'longo', secao: 'Ordem de Entrega' },
  ]],
  ['Naturezas', [
    t(R.naturezasBloqueadas, 'cheio', {
      secao: 'Naturezas de operação BLOQUEADAS para esta empresa',
      ajuda: 'Os códigos das naturezas de operação, separados por vírgula.',
    }),
  ]],
  ['Integrações', [
    t(R.codigoBmaPonto, 'curto', { secao: 'Outros sistemas (do ERP)', ajuda: 'ver acervo, Empresas' }), t(R.codigoFolha, 'curto', { junto: true }),
  ]],
];
const TODOS = [...CABECALHO, ...ABAS.flatMap(([, campos]) => campos)];

/** A cidade escolhida pela UF (como na ficha de Pessoas): o combo guarda "código - nome". */
function CidadePorUf({ rotulo, valor, cidades }: { rotulo: string; valor: string; cidades: Map<string, Cidade> }) {
  const inicial = cidades.get(valor.split(' - ')[0]);
  const [uf, setUf] = useState(inicial?.uf ?? 'RS');
  const daUf = useMemo(() => [...cidades.values()].filter((c) => c.uf === uf).sort((a, b) => a.nome.localeCompare(b.nome, 'pt-BR')), [cidades, uf]);
  return (
    <>
      <select className="campo curto" aria-label={`UF (${rotulo})`} value={uf} onChange={(e) => setUf(e.target.value)}>
        {[...UFS, 'EX'].map((u) => <option key={u}>{u}</option>)}
      </select>
      <select key={uf} className="campo cheio" aria-label={rotulo} defaultValue={inicial?.uf === uf ? opcaoCidade(inicial) : ''}>
        <option value="" />{daUf.map((c) => <option key={c.codigo} value={opcaoCidade(c)}>{c.nome}</option>)}
      </select>
    </>
  );
}

function Ficha({ empresa: e, empresas, cidades }: { empresa: ItemEmpresa | null; empresas: ItemEmpresa[]; cidades: Map<string, Cidade> }) {
  const navigate = useNavigate();
  const vindo = useLocation().state as { mensagem?: string } | null;
  const [aba, setAba] = useState(ABAS[0][0]);
  const [mensagem, setMensagem] = useState(vindo?.mensagem ?? '');
  const [erro, setErro] = useState('');
  const [gravando, setGravando] = useState(false);
  const valores = valoresDaEmpresa(e, cidades);
  const especiais: Record<string, ReactNode> = {
    cidade: <CidadePorUf rotulo={R.cidade} valor={valores[R.cidade]} cidades={cidades} />,
    cidadeContador: <CidadePorUf rotulo={R.cidadeContador} valor={valores[R.cidadeContador]} cidades={cidades} />,
  };
  const gravar = async (form: HTMLFormElement) => {
    const item = empresaDaFicha(lerCampos(form, TODOS));
    const problema = conferirEmpresaReal(item, empresas);
    setErro(problema);
    setMensagem('');
    if (problema) return;
    setGravando(true);
    try {
      const gravado = await gravarItemCatalogo(CATALOGO_EMPRESAS, !e, item);
      if (e) setMensagem('Empresa gravada.');
      else navigate(`/erp/empresas/${encodeURIComponent(gravado.codigo)}`, { state: { mensagem: `Empresa gravada com o código ${gravado.codigo}.` } });
    } catch (x) {
      setErro(mensagemDoErro(x));
    } finally {
      setGravando(false);
    }
  };
  const linhas = (campos: Campo[]) => montar(campos).map((linha, n) => (Array.isArray(linha)
    ? <LinhaFicha key={linha[0][0].rotulo + n} linha={linha} valores={valores} especiais={especiais} /> : null));

  return (
    <>
      {e && <div className="ficha-titulo">{e.codigo} - {e.descricao}</div>}
      <form className="ficha-cad negrito" onSubmit={(ev) => { ev.preventDefault(); void gravar(ev.currentTarget); }}>
        {linhas(CABECALHO)}
        <div className="abas empresa-abas" role="tablist" aria-label="Abas do cadastro">
          {ABAS.map(([nome]) => (
            <button key={nome} type="button" role="tab" aria-selected={aba === nome} className={`aba${aba === nome ? ' ativa' : ''}`} onClick={() => setAba(nome)}>{nome}</button>
          ))}
        </div>
        {/* Todas as abas ficam montadas (só escondidas), para o que foi digitado não sumir ao trocar de aba. */}
        {ABAS.map(([nome, campos]) => <div key={nome} className="fc-aba" hidden={aba !== nome} role="tabpanel">{linhas(campos)}</div>)}
        {erro && <div className="mensagem erro">{erro}</div>}
        {mensagem && <div className="mensagem">{mensagem}</div>}
        <div className="botoes">
          <button data-grava className="btn primario" type="submit" disabled={gravando}>{gravando ? 'Gravando…' : 'Gravar'}</button>
          <button data-grava className="btn" type="button" onClick={() => navigate('/erp/empresas/novo')}>Novo</button>
          <BotaoExcluir catalogo={CATALOGO_EMPRESAS} chave={e?.codigo} nome={`a empresa ${e?.codigo}`} consulta="/erp/empresas" ocupado={gravando} onErro={(x) => { setMensagem(''); setErro(x); }} />
          <button className="btn" type="button" onClick={() => navigate('/erp/empresas')}>Consultar</button>
        </div>
      </form>
    </>
  );
}

export default function ErpEmpresaPage() {
  const { id = 'novo' } = useParams();
  const navigate = useNavigate();
  const recemCriada = Boolean((useLocation().state as { mensagem?: string } | null)?.mensagem);
  const empresas = useItensCatalogo(CATALOGO_EMPRESAS);
  const cid = useCidades();
  useTituloPagina('Cadastro de Empresas');
  const novo = id === 'novo';
  const empresa = novo ? null : empresas.itens.find((i) => i.codigo === id) ?? null;
  const erro = empresas.erro || cid.erro;
  // A empresa recém-criada pode chegar à lista um instante depois da Function responder.
  if (empresas.carregando || cid.carregando || erro || (!novo && !empresa && recemCriada)) {
    return <div className="erp-elevor"><div className="erp-aviso">{AVISO_EMPRESAS_REAL}</div><div className="mensagem">{erro || 'Carregando…'}</div></div>;
  }
  if (!novo && !empresa) {
    return (
      <div className="erp-elevor">
        <div className="mensagem">Empresa não encontrada.</div>
        <div className="botoes"><button className="btn" type="button" onClick={() => navigate('/erp/empresas')}>Consultar</button></div>
      </div>
    );
  }
  return (
    <div className="erp-elevor">
      <div className="erp-aviso">{AVISO_EMPRESAS_REAL}</div>
      {/* key: trocar de empresa (ou Novo) recomeça a ficha. */}
      <Ficha key={id} empresa={empresa} empresas={empresas.itens} cidades={cid.cidades} />
    </div>
  );
}
