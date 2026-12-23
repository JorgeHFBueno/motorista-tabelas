import { Fragment, useEffect, useState, type ReactNode } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import AddIcon from '@mui/icons-material/Add';
import HelpOutlineIcon from '@mui/icons-material/HelpOutline';
import KeyboardDoubleArrowRightIcon from '@mui/icons-material/KeyboardDoubleArrowRight';
import ReceiptLongOutlinedIcon from '@mui/icons-material/ReceiptLongOutlined';
import SearchIcon from '@mui/icons-material/Search';
import '../erpElevor.css';
import { useItensCatalogo } from '../cadastros/catalogosErp';
import { caminhosDosGrupos } from '../cadastros/definicoesCadastros';
import { AVISO_REAL, avisoCheio, DIA_DOS_DADOS, usePesquisa, usePessoasPorCodigo, usePosicaoEstoque } from '../leituraErp';
import Paginacao from '../Paginacao';
import { useIndiceFormulacoes, useIndiceProdutos } from '../produtos/produtosErp';
import { comComponente, TIPOS, TIPOS_ESTOQUE } from '../produtos/produtosRegras';
import { EtiquetaTipo, Linha, Opcoes } from './campos';
import { data, largura, moeda, num } from './estoquesExemplo';
import { buscarDepoisDe } from './estoquesErp';
import {
  LIMITE_MOVIMENTOS, linhasConferencia, nomesDeEmpresas, nomeTerceiro, posicaoNaData, SEM_POSICAO, type FiltrosConferencia, type FiltroTexto, type LinhaEstoque,
} from './estoquesRegras';

// /erp/estoques: Conferência de Estoques, na disposição da RL_Estoques do Elevor como o ERP do Samuel a fez (filtros, grade "DESCRIÇÃO /
// FILTRO" com as colunas a mostrar, Agrupamento, Situação dos produtos e Ordem), com dados reais desde 2026-12-23, só consulta. Lê a posição
// de estoque (erp-indices/estoque-0..3) e o índice de produtos e filtra no navegador; "Gerar" mostra os saldos embaixo, em páginas. A
// posição numa data passada (do ERP) lê os movimentos da empresa depois dela, e por isso pede a empresa. O que o cadastro real não tem no
// índice (categoria, similaridade, pesos, unidade de compra, pedidos e produções) aparece desligado. The Manuscript,
// 01_FIRESTORE/COLECOES/erp-comercial.md.

type Filtro = 'texto' | 'saldo' | 'tipo';
type Nomes = { empresas: Map<string, string>; terceiro: (codigo: string) => string };
type Coluna = {
  chave: string; rotulo: string; cabeca?: string; num?: boolean; filtro?: Filtro; secao?: boolean; erp?: boolean;
  /** Por que a coluna está desligada. */
  semDado?: string; valor?: (l: LinhaEstoque, n: Nomes) => ReactNode;
};
const SO_NA_FICHA = 'Fica na ficha do produto e não no índice que esta tela lê.';
const SEM_NO_CADASTRO = 'O cadastro real não tem esse dado.';
const SEM_PEDIDOS = 'O índice de pedidos e o de produções não têm a quantidade por produto; a coluna virá com a gravação do módulo.';

// Colunas da "Configuração de colunas" da RL_Estoques, na ordem do Elevor; as do fim são do ERP do Samuel.
const COLUNAS: Coluna[] = [
  { chave: 'codigo', rotulo: 'Código do Produto', cabeca: 'Cod', num: true, filtro: 'texto', valor: (l) => l.produto },
  { chave: 'referencia', rotulo: 'Referência', filtro: 'texto', valor: (l) => l.p.referencia },
  { chave: 'categoria', rotulo: 'Categoria', semDado: SEM_NO_CADASTRO },
  { chave: 'grupo', rotulo: 'Grupo', valor: (l) => l.caminho },
  { chave: 'marca', rotulo: 'Marca', valor: (l) => l.p.marca },
  { chave: 'descricao', rotulo: 'Descrição do Produto', cabeca: 'Produto', filtro: 'texto',
    valor: (l) => <Link className="linha-link" to={`/erp/produtos/${l.produto}`}>{l.p.descricao}</Link> },
  { chave: 'descricao_reduzida', rotulo: 'Descrição Reduzida do Produto', cabeca: 'Descrição Reduzida', filtro: 'texto', valor: (l) => l.p.reduzida },
  { chave: 'unidade', rotulo: 'Unidade de Venda', cabeca: 'UN', valor: (l) => l.p.unidade },
  { chave: 'unidade_compra', rotulo: 'Unidade Compra', semDado: SO_NA_FICHA },
  { chave: 'quantidade_compra', rotulo: 'Quantidade Compra', semDado: SEM_NO_CADASTRO },
  { chave: 'ncm', rotulo: 'NCM', filtro: 'texto', valor: (l) => l.p.ncm },
  { chave: 'peso_bruto', rotulo: 'Peso Bruto', semDado: SO_NA_FICHA },
  { chave: 'peso_liquido', rotulo: 'Peso Líquido', semDado: SO_NA_FICHA },
  { chave: 'grupo_similaridade', rotulo: 'Grupo Similaridade', semDado: SEM_NO_CADASTRO },
  { chave: 'estoque', rotulo: 'Estoque', num: true, filtro: 'saldo', secao: true,
    valor: (l) => <span className={l.saldo < 0 ? 'negativo' : undefined}>{num(l.saldo)}</span> },
  { chave: 'custo', rotulo: 'Custo', num: true, valor: (l) => moeda(l.custo) },
  { chave: 'custo_medio', rotulo: 'Custo Médio', num: true, valor: (l) => moeda(l.custoMedio) },
  { chave: 'total_custo', rotulo: 'Total Custo', num: true, valor: (l) => moeda(l.saldo * l.custo) },
  { chave: 'total', rotulo: 'Total Custo Médio', cabeca: 'Total', num: true, valor: (l) => moeda(l.saldo * l.custoMedio) },
  { chave: 'estoque_minimo', rotulo: 'Estoque Mínimo', cabeca: 'Mínimo', num: true, valor: (l) => (l.minimo ? num(l.minimo) : '') },
  { chave: 'estoque_maximo', rotulo: 'Estoque Máximo', cabeca: 'Máximo', num: true, valor: (l) => (l.maximo ? num(l.maximo) : '') },
  { chave: 'valor_ultima_compra', rotulo: 'Valor Unitário Última Compra', semDado: 'A posição guarda só a data da última compra.' },
  { chave: 'pedidos_entregar', rotulo: 'Saldo de Pedidos a Entregar (Pedidos de Venda)', semDado: SEM_PEDIDOS },
  { chave: 'pedidos_receber', rotulo: 'Saldo de Pedidos a Receber (Pedidos de Compra)', semDado: SEM_PEDIDOS },
  { chave: 'producoes', rotulo: 'Quantidade em Produções não Finalizadas (Produto Acabado)', semDado: SEM_PEDIDOS },
  { chave: 'ultima_compra', rotulo: 'Mostrar data da última compra', cabeca: 'Últ. compra', valor: (l) => data(l.ultimaCompra) },
  { chave: 'tipo', rotulo: 'Tipo do Produto', cabeca: 'Tipo', filtro: 'tipo', erp: true, valor: (l) => <EtiquetaTipo produto={l.p} /> },
  { chave: 'empresa', rotulo: 'Empresa', erp: true, valor: (l, n) => n.empresas.get(l.empresa) ?? l.empresa },
  { chave: 'terceiro', rotulo: 'Cliente dono do estoque (Fábrica e Retirado)', cabeca: 'Cliente', erp: true, valor: (l, n) => n.terceiro(l.cliente) },
  { chave: 'ultima_entrada', rotulo: 'Data Última Entrada', cabeca: 'Últ. entrada', erp: true, valor: (l) => data(l.ultimaEntrada) },
  { chave: 'ultima_saida', rotulo: 'Data Última Saída', cabeca: 'Últ. saída', erp: true, valor: (l) => data(l.ultimaSaida) },
];
// As colunas que a Conferência do ERP mostra de início.
const COLUNAS_PADRAO = ['codigo', 'descricao', 'unidade', 'estoque', 'custo_medio', 'total', 'estoque_minimo', 'tipo', 'empresa', 'terceiro', 'ultima_entrada', 'ultima_saida'];

type Filtros = FiltrosConferencia & { dia: string; colunas: string[] };
const PADRAO: Filtros = {
  empresa: '', tipoEstoque: '1', dia: '', grupo: '', marca: '', produto: '', qualquer: '', componente: '',
  codigo: '', referencia: '', descricao: '', descricao_reduzida: '', ncm: '', saldo: '', tipoProduto: '', abaixoMinimo: false, acimaMaximo: false,
  agrupamento: 'nenhum', situacao: 'ativos', ordem: 'descricao', colunas: COLUNAS_PADRAO,
};
const SEM_ORDEM = 'O ERP não guarda local de estoque, lote, data de fabricação nem categoria; essas ordens ficam paradas.';
const VARIOS = (
  <button type="button" className="btn rel-varios" disabled title="No Elevor o » escolhe vários; no ERP este filtro é um de cada vez.">
    <KeyboardDoubleArrowRightIcon />
  </button>
);
const desligado = (id: string, rotulo: string, px: number, motivo: string) => (
  <Linha rotulo={rotulo} id={id}><input id={id} className="campo" style={largura(px)} disabled title={motivo} /></Linha>
);
/** A posição numa data só vale com a empresa escolhida e antes do dia do backup. */
const diaPassado = (f: Filtros) => (f.empresa && f.dia && f.dia < DIA_DOS_DADOS ? f.dia : '');

function FormFiltros({ empresas, caminhos, onGerar }: { empresas: Map<string, string>; caminhos: Map<string, string>; onGerar: (f: Filtros) => void }) {
  const navigate = useNavigate();
  const [form, setForm] = useState<Filtros>(PADRAO);
  const marcas = useItensCatalogo('marcas').itens;
  const muda = <K extends keyof Filtros>(chave: K) => (valor: Filtros[K]) => setForm((f) => ({ ...f, [chave]: valor }));
  const campo = (chave: Exclude<keyof Filtros, 'abaixoMinimo' | 'acimaMaximo' | 'colunas'>) => ({
    value: form[chave], onChange: (e: { target: { value: string } }) => muda(chave)(e.target.value),
  });
  const marcar = (chave: string, sim: boolean) => muda('colunas')(COLUNAS.map((c) => c.chave).filter((k) => (k === chave ? sim : form.colunas.includes(k))));

  const filtroDaColuna = (c: Coluna) => {
    if (c.filtro === 'texto') return <input className="campo" aria-label={`Filtro: ${c.rotulo}`} {...campo(c.chave as FiltroTexto)} />;
    if (c.filtro === 'saldo') return (
      <select className="campo" aria-label="Filtro: Estoque" {...campo('saldo')}>
        <option value="" /><option value="positivo">Positivo</option><option value="negativo">Negativo</option>
        <option value="zero">Zerado</option><option value="diferente">Diferente de Zero</option>
      </select>
    );
    if (c.filtro === 'tipo') return (
      <select className="campo" aria-label="Filtro: Tipo do Produto" {...campo('tipoProduto')}>
        <option value="" />{Object.entries(TIPOS).map(([k, v]) => <option key={k} value={k}>{v}</option>)}
      </select>
    );
    return null;
  };
  const caixa = (chave: 'abaixoMinimo' | 'acimaMaximo', rotulo: string) => (
    <tr><td colSpan={2}><label className="opcao"><input type="checkbox" checked={form[chave]} onChange={(e) => muda(chave)(e.target.checked)} /> {rotulo}</label></td></tr>
  );
  const ordem = (valorOrdem: string, rotulo: string, semDado = false) => (
    <label className="opcao" title={semDado ? SEM_ORDEM : undefined}>
      <input type="radio" name="ordem" checked={form.ordem === valorOrdem} disabled={semDado} onChange={() => muda('ordem')(valorOrdem)} /> {rotulo}
    </label>
  );

  return (
    <form className="relatorio-elevor" onSubmit={(e) => { e.preventDefault(); onGerar(form); }}>
      <Linha rotulo="Empresa:" id="conf-empresa">
        <select id="conf-empresa" className="campo" style={largura(448)} {...campo('empresa')}>
          <option value="">Todas</option>
          {[...empresas].map(([codigo, nome]) => <option key={codigo} value={codigo}>{nome}</option>)}
        </select>
      </Linha>
      <Linha rotulo="Tipo Estoque:" id="conf-tipo-estoque">
        <select id="conf-tipo-estoque" className="campo" style={largura(198)} {...campo('tipoEstoque')}>
          {Object.entries(TIPOS_ESTOQUE).map(([k, v]) => <option key={k} value={k}>{v}</option>)}
        </select>
      </Linha>
      <Linha rotulo="Posição em:" id="conf-dia">
        <input id="conf-dia" type="date" className="campo" max={DIA_DOS_DADOS} disabled={!form.empresa}
          title={form.empresa ? 'Vazio: a posição atual' : 'Escolha a empresa: a posição numa data lê os movimentos dela depois do dia.'} {...campo('dia')} />
        <span className="fc-ajuda rel-ajuda-campo" title={`Vazio: a posição do backup (${data(DIA_DOS_DADOS)}). Numa data anterior, os saldos vêm do Kardex da empresa; o custo médio é o atual.`}>
          <HelpOutlineIcon />
        </span>
      </Linha>
      {desligado('conf-categoria', 'Categoria:', 128, `${SEM_NO_CADASTRO} Use o Tipo do Produto.`)}
      <Linha rotulo="Grupo:" id="conf-grupo">
        <select id="conf-grupo" className="campo" style={largura(448)} {...campo('grupo')}>
          <option value="" />{[...caminhos].sort((a, b) => a[1].localeCompare(b[1], 'pt-BR')).map(([codigo, caminho]) => <option key={codigo} value={codigo}>{caminho}</option>)}
        </select>
      </Linha>
      <Linha rotulo="Marca:" id="conf-marca">
        <select id="conf-marca" className="campo" style={largura(248)} {...campo('marca')}>
          <option value="" />{marcas.map((m) => <option key={m.descricao}>{m.descricao}</option>)}
        </select>
      </Linha>
      <Linha rotulo="Produto:" id="conf-produto">
        <input id="conf-produto" className="campo" style={largura(448)} placeholder="código ou descrição" {...campo('produto')} />{VARIOS}
      </Linha>
      {desligado('conf-fornecedor', 'Fornecedor Prod.:', 448, SO_NA_FICHA)}
      <Linha rotulo="Configuração:">
        <select className="campo" aria-label="Configuração" style={largura(159)} disabled><option value="" /></select>
        <button type="button" className="btn primario rel-varios" disabled title="Gravar a configuração de colunas"><AddIcon /></button>
        <span className="fc-ajuda rel-ajuda-campo" title="O ERP ainda não grava configurações de colunas com nome; marque as colunas na lista abaixo.">
          <HelpOutlineIcon />
        </span>
      </Linha>
      <Linha rotulo="Qualquer:" id="conf-qualquer"><input id="conf-qualquer" className="campo" style={largura(204)} {...campo('qualquer')} /></Linha>
      {desligado('conf-similaridade', 'Grupo Similaridade:', 464, SEM_NO_CADASTRO)}
      <Linha rotulo="Componente:" id="conf-componente">
        <input id="conf-componente" className="campo" style={largura(448)} placeholder="código ou descrição do componente da fórmula" {...campo('componente')} />{VARIOS}
      </Linha>

      <table className="conf-colunas">
        <thead><tr><th>DESCRIÇÃO</th><th className="filtro">FILTRO</th></tr></thead>
        <tbody>
          {COLUNAS.map((c, i) => (
            <Fragment key={c.chave}>
              {c.secao && <tr className="conf-secao"><td colSpan={2}>{TIPOS_ESTOQUE[form.tipoEstoque]}</td></tr>}
              {c.chave === 'ultima_compra' && (
                <>
                  {caixa('abaixoMinimo', 'Listar Somente produtos que estão abaixo do estoque Mínimo')}
                  {caixa('acimaMaximo', 'Listar Somente produtos que estão acima do estoque Máximo')}
                </>
              )}
              {c.erp && !COLUNAS[i - 1]?.erp && <tr className="conf-secao"><td colSpan={2}>Do ERP (o Elevor não tem)</td></tr>}
              <tr>
                <td><label className="opcao" title={c.semDado}><input type="checkbox" checked={form.colunas.includes(c.chave)} disabled={Boolean(c.semDado)} onChange={(e) => marcar(c.chave, e.target.checked)} /> {c.rotulo}</label></td>
                <td className="filtro">{filtroDaColuna(c)}</td>
              </tr>
            </Fragment>
          ))}
        </tbody>
      </table>

      <Linha rotulo="Agrupamento:">
        <Opcoes nome="agrupamento" valor={form.agrupamento} onChange={muda('agrupamento')}
          opcoes={[{ valor: 'nenhum', rotulo: 'Nenhum' }, { valor: 'grupo', rotulo: 'Por Grupo de Produtos' }, { valor: 'similaridade', rotulo: 'Por Grupo de Similaridades', semDado: SEM_NO_CADASTRO }]} />
      </Linha>
      <Linha rotulo="Situação dos produtos:">
        <Opcoes nome="situacao" valor={form.situacao} onChange={muda('situacao')}
          opcoes={[{ valor: 'todos', rotulo: 'Todos' }, { valor: 'ativos', rotulo: 'Ativos' }, { valor: 'inativos', rotulo: 'Inativos' }]} />
      </Linha>
      <Linha rotulo="Ordem:">
        <div className="conf-ordem" role="radiogroup">
          {ordem('codigo', 'Código')}{ordem('marca', 'Marca')}{ordem('local', 'Local Estoque', true)}{ordem('ultima_compra', 'Data Última Compra')}
          {ordem('descricao', 'Descrição')}{ordem('referencia', 'Referência')}{ordem('validade', 'Validade Lote', true)}{ordem('fabricacao', 'Fabricação', true)}
          {ordem('descricao_reduzida', 'Descrição Reduzida')}{ordem('categoria', 'Categoria', true)}
        </div>
        <span className="fc-ajuda rel-ajuda-campo" title={SEM_ORDEM}><HelpOutlineIcon /></span>
      </Linha>
      <div className="botoes">
        <button className="btn primario" type="submit"><SearchIcon /> Gerar</button>
        <button className="btn" type="button" onClick={() => navigate('/erp/estoques/kardex')}>Kardex</button>
        <button className="btn" type="button" onClick={() => navigate('/erp/estoques/contagens')}>Contagem de Produtos</button>
        <button className="btn" type="button" onClick={() => navigate('/erp/estoques/acerto')}>Acerto de Estoque</button>
      </div>
    </form>
  );
}

export default function ErpConferenciaEstoquesPage() {
  const [aplicado, setAplicado] = useState<Filtros>(PADRAO);
  const [pagina, setPagina] = useState(0);
  const [porPagina, setPorPagina] = useState(50);
  const { posicao, carregando: lendoPosicao, erro: erroPosicao } = usePosicaoEstoque();
  const { entradas, carregando: lendoProdutos, erro: erroProdutos } = useIndiceProdutos();
  const { pessoas } = usePessoasPorCodigo();
  const { formulacoes, carregando: lendoFormulacoes } = useIndiceFormulacoes(Boolean(aplicado.componente.trim()));
  const grupos = useItensCatalogo('grupos-produtos').itens;
  const empresas = nomesDeEmpresas(useItensCatalogo('empresas').itens);
  const caminhos = caminhosDosGrupos(grupos);
  const { resultado: depois, carregando: lendoDepois, erro: erroDepois, pesquisar } = usePesquisa(buscarDepoisDe);

  const dia = diaPassado(aplicado);
  useEffect(() => { if (dia) pesquisar({ empresa: aplicado.empresa, dia }); }, [dia, aplicado.empresa, pesquisar]);
  const movimentos = dia && !lendoDepois && depois?.empresa === aplicado.empresa && depois.dia === dia ? depois : null;
  const erro = erroPosicao || erroProdutos || (dia ? erroDepois : '')
    || (movimentos?.cheio ? `${avisoCheio(true, LIMITE_MOVIMENTOS)} Para a posição numa data, escolha um dia mais perto de ${data(DIA_DOS_DADOS)}.` : '');
  const carregando = lendoPosicao || lendoProdutos || lendoFormulacoes || (Boolean(dia) && !movimentos);

  // Sem useMemo: a tela só refaz a conta ao Gerar, ao trocar de página e quando chegam dados (o formulário tem o próprio estado).
  const linhas = erro || carregando ? [] : linhasConferencia(movimentos ? posicaoNaData(posicao, movimentos.lista, aplicado.empresa, dia) : posicao,
    new Map(entradas.map((p) => [p.codigo, p])), grupos, caminhos, aplicado, aplicado.componente.trim() ? comComponente(aplicado.componente, entradas, formulacoes) : null);
  const negativos = linhas.filter((l) => l.saldo < 0).length;
  const valor = linhas.reduce((t, l) => t + Math.max(l.saldo, 0) * l.custoMedio, 0);
  const visiveis = COLUNAS.filter((c) => c.valor && aplicado.colunas.includes(c.chave));
  const nomes: Nomes = { empresas, terceiro: (c) => nomeTerceiro(c, pessoas) };
  let grupoAnterior: string | null = null;

  return (
    <div className="erp-elevor">
      <div className="erp-aviso">{AVISO_REAL}</div>
      <FormFiltros empresas={empresas} caminhos={caminhos} onGerar={(f) => { setAplicado(f); setPagina(0); }} />

      {erro && <div className="mensagem erro">{erro}</div>}
      {!erro && !carregando && !posicao.length && <div className="mensagem erro">{SEM_POSICAO}</div>}
      <div className="resumo-linha">
        <span><b>{linhas.length.toLocaleString('pt-BR')}</b> saldos</span>
        <span><b className={negativos ? 'negativo' : undefined}>{negativos.toLocaleString('pt-BR')}</b> negativos</span>
        <span>Valor do estoque positivo (custo médio): <b>R$ {moeda(valor)}</b></span>
        <span className="muted">Posição em {data(dia || DIA_DOS_DADOS)}{dia && ', com o custo médio atual'}</span>
      </div>
      <table className="grade">
        <thead>
          <tr>
            <th className="icone-linha" />
            {visiveis.map((c) => <th key={c.chave} className={c.num ? 'num' : undefined}>{c.cabeca ?? c.rotulo}</th>)}
          </tr>
        </thead>
        <tbody>
          {linhas.slice(pagina * porPagina, (pagina + 1) * porPagina).map((l) => {
            const grupo = aplicado.agrupamento === 'grupo' ? l.caminho || '(sem grupo)' : null;
            const quebra = grupo !== null && grupo !== grupoAnterior;
            grupoAnterior = grupo;
            return (
              <Fragment key={`${l.produto}|${l.empresa}|${l.cliente}`}>
                {quebra && <tr className="linha-quebra"><td colSpan={visiveis.length + 1}>{grupo}</td></tr>}
                <tr>
                  <td className="icone-linha">
                    <Link to={`/erp/estoques/kardex?produto=${l.produto}&empresa=${l.empresa}&tipo=${l.tipo}`} title="Ver Kardex"><ReceiptLongOutlinedIcon /></Link>
                  </td>
                  {visiveis.map((c) => <td key={c.chave} className={c.num ? 'num' : undefined}>{c.valor!(l, nomes)}</td>)}
                </tr>
              </Fragment>
            );
          })}
          {!linhas.length && <tr><td colSpan={visiveis.length + 1} className="vazio">{!erro && carregando ? 'Carregando…' : 'Nenhum saldo encontrado.'}</td></tr>}
        </tbody>
      </table>
      <Paginacao total={linhas.length} pagina={pagina} porPagina={porPagina} onPagina={setPagina}
        onPorPagina={(n) => { setPorPagina(n); setPagina(0); }} />
    </div>
  );
}
