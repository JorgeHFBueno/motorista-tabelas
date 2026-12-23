import { useState } from 'react';
import { Link, useLocation, useNavigate, useParams } from 'react-router-dom';
import DeleteOutlineIcon from '@mui/icons-material/DeleteOutlined';
import { useTituloPagina } from '../../../components/cabecalhoPagina';
import '../erpElevor.css';
import { mensagemDoErro, useItensCatalogo } from '../cadastros/catalogosErp';
import CampoProduto from '../CampoProduto';
import { AVISO_GRAVA, lerPosicaoEstoque, useDocumentoErp, usePesquisa, usePessoasPorCodigo, useProdutosPorCodigo } from '../leituraErp';
import CampoPessoa from '../notas/CampoPessoa';
import { codigoDaPessoa } from '../notas/notasRegras';
import { produtoDigitado, TIPOS_ESTOQUE as TIPOS_ESTOQUE_ERP } from '../produtos/produtosRegras';
import { Linha, TabelaDivergencias } from './campos';
import { data, hoje, lerNumero, num } from './estoquesExemplo';
import { atualizarContagem, excluirContagem, gravarContagem } from './estoqueGravacao';
import { AJUDA_STATUS, compararContagem, doErp, nomesDeEmpresas, SEM_POSICAO, statusDaContagem, TITULO_COMPARACAO, type ContagemErp } from './estoquesRegras';

// /erp/estoques/contagens/:codigo: a contagem (CD_Volumes do Elevor). A que veio do Elevor só se consulta, com "Outras Operações", que compara o
// contado com a posição atual. A do ERP ("nova", desde 2026-12-23) se edita enquanto está aberta: Adicionar Produto soma quando o produto já
// está na lista, Gravar não mexe no estoque, e Atualizar Estoque lança um acerto por diferença; depois disso, Reabrir desfaz os acertos.
// The Manuscript, 01_FIRESTORE/COLECOES/erp-comercial.md.

const comparar = async ({ contagem, divergentes }: { contagem: ContagemErp; divergentes: boolean }) => {
  const posicao = await lerPosicaoEstoque();
  return { divergentes, semPosicao: !posicao.length, linhas: compararContagem(contagem, posicao).filter((l) => (l.diferenca !== 0) === divergentes) };
};

function FichaReal({ contagem }: { contagem: ContagemErp }) {
  const navigate = useNavigate();
  useTituloPagina('Contagem de Produtos/Volumes');
  const { produtos } = useProdutosPorCodigo();
  const empresas = nomesDeEmpresas(useItensCatalogo('empresas').itens);
  const [outras, setOutras] = useState(false);
  const { resultado, carregando, erro, pesquisar } = usePesquisa(comparar);
  const [reabrindo, setReabrindo] = useState('');
  const reabrir = async () => {
    if (!window.confirm(`Reabrir a contagem ${contagem.codigo}? Os ${contagem.movimentos?.length ?? 0} acertos dela serão estornados hoje.`)) return;
    setReabrindo('Reabrindo…');
    try { await excluirContagem(contagem.codigo, true); } catch (e) { setReabrindo(mensagemDoErro(e)); }
  };
  const itens = contagem.itens ?? [];
  const campo = (rotulo: string, id: string, valor: string, classe: string, ajuda?: string) => (
    <Linha rotulo={rotulo} id={`contagem-${id}`}><input id={`contagem-${id}`} className={`campo ${classe}`} value={valor} title={ajuda} readOnly /></Linha>
  );
  return (
    <>
      <div className="ficha-elevor">
        {campo('Código:', 'codigo', contagem.codigo, 'curto')}
        {campo('Empresa:', 'empresa', empresas.get(contagem.empresa) ?? contagem.empresa, 'cheio')}
        {campo('Status:', 'status', statusDaContagem(contagem.status, contagem.codigo), 'medio', doErp(contagem.codigo) ? undefined : AJUDA_STATUS)}
        {campo('Data:', 'data', data(contagem.data), 'curto')}
        {campo('Tipo de Estoque:', 'tipo-estoque', TIPOS_ESTOQUE_ERP[contagem.tipoEstoque] ?? contagem.tipoEstoque, 'medio')}
        {contagem.usuarioElevor && campo('Usuário:', 'usuario', contagem.usuarioElevor, 'curto', 'O código do usuário no Elevor')}
        <table className="grade compacta">
          <thead><tr><th className="num">Cod</th><th>Produto</th><th>UN</th><th className="num">Quantidade</th><th>Data</th></tr></thead>
          <tbody>
            {itens.map((i, n) => (
              <tr key={n}>
                <td className="num">{i.produto}</td>
                <td><Link className="linha-link" to={`/erp/estoques/kardex?produto=${i.produto}&empresa=${contagem.empresa}&tipo=${contagem.tipoEstoque}`} title="Ver Kardex">{produtos.get(i.produto)?.descricao ?? i.produto}</Link></td>
                <td>{produtos.get(i.produto)?.unidade}</td>
                <td className="num">{num(i.quantidade ?? 0)}</td>
                <td>{data(i.data)}</td>
              </tr>
            ))}
            {!itens.length && <tr><td colSpan={5} className="vazio">Nenhum produto na contagem.</td></tr>}
          </tbody>
        </table>
        <div className="botoes">
          <button data-grava className="btn" type="button" onClick={() => navigate('/erp/estoques/contagens/nova')}>Novo</button>
          <button className="btn" type="button" onClick={() => navigate('/erp/estoques/contagens')}>Consultar</button>
          {doErp(contagem.codigo) && <button data-grava className="btn" type="button" disabled={reabrindo === 'Reabrindo…'} onClick={() => void reabrir()}>Reabrir</button>}
          <button className="btn" type="button" aria-expanded={outras} onClick={() => setOutras((o) => !o)}>Outras Operações</button>
        </div>
        {reabrindo && <div className="mensagem">{reabrindo}</div>}
        {contagem.movimentos && <p className="muted small">{contagem.movimentos.length} acerto(s) no Kardex por esta contagem.</p>}
        {outras && (
          <div className="botoes">
            <button className="btn" type="button" disabled={carregando} title="Compara com a posição de estoque atual" onClick={() => pesquisar({ contagem, divergentes: false })}>Listar não Divergentes</button>
            <button className="btn" type="button" disabled={carregando} title="Compara com a posição de estoque atual" onClick={() => pesquisar({ contagem, divergentes: true })}>Listar Divergentes</button>
          </div>
        )}
        {carregando && <div className="mensagem">Lendo a posição de estoque…</div>}
        {(erro || resultado?.semPosicao) && !carregando && <div className="mensagem erro">{erro || SEM_POSICAO}</div>}
      </div>
      {resultado && !carregando && !resultado.semPosicao && (
        <div className="ficha-elevor">
          <TabelaDivergencias titulo={`Produtos ${resultado.divergentes ? 'divergentes' : 'não divergentes'}, ${TITULO_COMPARACAO}`} linhas={resultado.linhas} nome={(c) => produtos.get(String(c))} />
        </div>
      )}
    </>
  );
}

type ItemForm = { produto: string; quantidade: number; data: string };

/** A contagem nova ou aberta: grava pela Function erpContagemGravar, sem mexer no estoque, e o Atualizar Estoque lança os acertos. */
function FichaEditavel({ contagem }: { contagem: ContagemErp | null }) {
  const navigate = useNavigate();
  useTituloPagina(contagem ? 'Contagem de Produtos/Volumes' : 'Nova Contagem Produtos/Volumes');
  const { produtos } = useProdutosPorCodigo();
  const { pessoas } = usePessoasPorCodigo();
  const empresas = nomesDeEmpresas(useItensCatalogo('empresas').itens);
  const [cab, setCab] = useState({ empresa: contagem?.empresa ?? '', data: contagem?.data ?? hoje(), tipoEstoque: contagem?.tipoEstoque ?? '1', terceiro: contagem?.terceiro ?? '' });
  const [itens, setItens] = useState<ItemForm[]>(() => (contagem?.itens ?? []).map((i) => ({ produto: i.produto, quantidade: i.quantidade ?? 0, data: i.data ?? contagem!.data })));
  const [digitado, setDigitado] = useState('');
  const [quantidade, setQuantidade] = useState('');
  const vindo = useLocation().state as { mensagem?: string } | null;
  const [mensagem, setMensagem] = useState(vindo?.mensagem ?? '');
  const [erro, setErro] = useState('');
  const [ocupado, setOcupado] = useState(false);
  const [mexido, setMexido] = useState(!contagem);
  const comparacao = usePesquisa(comparar);
  const mudar = (x: Partial<typeof cab>) => { setCab((c) => ({ ...c, ...x })); setMexido(true); };
  const trocar = (f: (l: ItemForm[]) => ItemForm[]) => { setItens(f); setMexido(true); };

  const adicionar = () => {
    const produto = produtoDigitado(digitado, produtos);
    const qtd = lerNumero(quantidade);
    if (!produto) { setErro('Produto não encontrado.'); return; }
    if (qtd === undefined || qtd < 0) { setErro('Informe a quantidade contada.'); return; }
    trocar((l) => (l.some((i) => i.produto === produto.codigo)
      ? l.map((i) => (i.produto === produto.codigo ? { ...i, quantidade: Math.round((i.quantidade + qtd) * 10000) / 10000 } : i)) : [...l, { produto: produto.codigo, quantidade: qtd, data: hoje() }]));
    setDigitado(''); setQuantidade(''); setErro('');
  };
  const fazer = async (acao: () => Promise<void>) => {
    setErro(''); setMensagem(''); setOcupado(true);
    try { await acao(); } catch (e) { setErro(mensagemDoErro(e)); } finally { setOcupado(false); }
  };
  const salvar = async () => {
    const r = await gravarContagem({ ...(contagem ? { codigo: contagem.codigo } : {}), empresa: cab.empresa, tipoEstoque: cab.tipoEstoque, terceiro: cab.tipoEstoque === '1' ? '' : codigoDaPessoa(cab.terceiro), data: cab.data, itens });
    setMexido(false);
    return r.codigo;
  };
  const gravar = () => fazer(async () => {
    const codigo = await salvar();
    if (contagem) setMensagem('Contagem gravada. O estoque só muda no Atualizar Estoque.');
    else navigate(`/erp/estoques/contagens/${codigo}`, { replace: true, state: { mensagem: 'Contagem gravada. O estoque só muda no Atualizar Estoque.' } });
  });
  const atualizar = () => {
    if (!contagem || !window.confirm(`Atualizar o estoque pela contagem ${contagem.codigo}? Cada diferença vira um acerto no Kardex, em ${data(cab.data)}.`)) return;
    void fazer(async () => { if (mexido) await salvar(); await atualizarContagem(contagem.codigo); });
  };
  const excluir = () => {
    if (contagem && window.confirm(`Excluir a contagem ${contagem.codigo}?`)) void fazer(async () => { await excluirContagem(contagem.codigo); navigate('/erp/estoques/contagens'); });
  };

  return (
    <>
      <div className="ficha-elevor">
        <Linha rotulo="Código:" id="contagem-codigo"><input id="contagem-codigo" className="campo curto" value={contagem?.codigo ?? ''} readOnly /></Linha>
        <Linha rotulo="Empresa:" id="contagem-empresa">
          <select id="contagem-empresa" className="campo cheio" value={cab.empresa} onChange={(e) => mudar({ empresa: e.target.value })}>
            <option value="" />{[...empresas].map(([c, n]) => <option key={c} value={c}>{n}</option>)}
          </select>
        </Linha>
        <Linha rotulo="Status:" id="contagem-status"><input id="contagem-status" className="campo medio" value={contagem ? statusDaContagem(contagem.status, contagem.codigo) : 'Aberto'} readOnly /></Linha>
        <Linha rotulo="Data:" id="contagem-data">
          <input id="contagem-data" type="date" className="campo" max={hoje()} value={cab.data} onChange={(e) => mudar({ data: e.target.value })} />
          <span className="muted">o contado vale para o fim desse dia</span>
        </Linha>
        <Linha rotulo="Tipo de Estoque:" id="contagem-tipo-estoque">
          <select id="contagem-tipo-estoque" className="campo medio" value={cab.tipoEstoque} onChange={(e) => mudar({ tipoEstoque: e.target.value })}>
            {Object.entries(TIPOS_ESTOQUE_ERP).map(([k, v]) => <option key={k} value={k}>{v}</option>)}
          </select>
        </Linha>
        {cab.tipoEstoque !== '1' && <Linha rotulo="Cliente (dono):"><CampoPessoa valor={cab.terceiro} onChange={(v) => mudar({ terceiro: v })} pessoas={pessoas} /></Linha>}
        <form onSubmit={(e) => { e.preventDefault(); adicionar(); }}>
          <Linha rotulo="Produto:" id="contagem-produto"><CampoProduto id="contagem-produto" valor={digitado} onChange={setDigitado} produtos={produtos} /></Linha>
          <Linha rotulo="Quantidade:" id="contagem-quantidade">
            <input id="contagem-quantidade" className="campo curto num" inputMode="decimal" value={quantidade} onChange={(e) => setQuantidade(e.target.value)} />
            <button data-grava className="btn" type="submit">Adicionar Produto</button>
          </Linha>
        </form>
        <table className="grade compacta">
          <thead><tr><th className="num">Cod</th><th>Produto</th><th>UN</th><th className="num">Quantidade</th><th>Data</th><th className="acoes-linha" /></tr></thead>
          <tbody>
            {itens.map((i) => (
              <tr key={i.produto}>
                <td className="num">{i.produto}</td><td>{produtos.get(i.produto)?.descricao}</td><td>{produtos.get(i.produto)?.unidade}</td><td className="num">{num(i.quantidade)}</td><td>{data(i.data)}</td>
                <td className="acoes-linha">
                  <button data-grava type="button" className="link-botao" title="Tirar da contagem" aria-label={`Tirar ${i.produto} da contagem`} onClick={() => trocar((l) => l.filter((x) => x.produto !== i.produto))}><DeleteOutlineIcon /></button>
                </td>
              </tr>
            ))}
            {!itens.length && <tr><td colSpan={6} className="vazio">Nenhum produto na contagem.</td></tr>}
          </tbody>
        </table>
        {erro && <div className="mensagem erro">{erro}</div>}
        {mensagem && <div className="mensagem">{mensagem}</div>}
        <div className="botoes">
          <button data-grava className="btn primario" type="button" disabled={ocupado || !itens.length} onClick={() => void gravar()}>{ocupado ? 'Gravando…' : 'Gravar'}</button>
          <button data-grava className="btn" type="button" disabled={ocupado || !contagem} onClick={excluir}>Excluir</button>
          <button className="btn" type="button" onClick={() => navigate('/erp/estoques/contagens')}>Consultar</button>
          <button data-grava className="btn" type="button" disabled={ocupado || !contagem || !itens.length} title={contagem ? undefined : 'Grave a contagem antes'} onClick={atualizar}>Atualizar Estoque</button>
          <button className="btn" type="button" disabled={comparacao.carregando || !itens.length || !cab.empresa} title="Compara com a posição de estoque atual"
            onClick={() => comparacao.pesquisar({ contagem: { codigo: '', empresa: cab.empresa, tipoEstoque: cab.tipoEstoque, data: cab.data, itens }, divergentes: true })}>Listar Divergentes</button>
        </div>
      </div>
      {comparacao.resultado && !comparacao.carregando && (
        <div className="ficha-elevor"><TabelaDivergencias titulo={`Produtos divergentes, ${TITULO_COMPARACAO}`} linhas={comparacao.resultado.linhas} nome={(c) => produtos.get(String(c))} /></div>
      )}
    </>
  );
}

export default function ErpContagemFichaPage() {
  const { codigo = '' } = useParams();
  const navigate = useNavigate();
  const nova = codigo === 'nova';
  const { dado, carregando, erro } = useDocumentoErp<ContagemErp>('erp-contagens', nova || !codigo ? null : codigo);
  // A do Elevor só se consulta; a do ERP se edita enquanto está aberta.
  const editavel = nova || (dado !== null && doErp(dado.codigo) && dado.status === '0');
  return (
    <div className="erp-elevor">
      <div className="erp-aviso">{AVISO_GRAVA}</div>
      {editavel ? <FichaEditavel key={codigo} contagem={dado} /> : dado ? <FichaReal key={codigo} contagem={dado} /> : (
        <div className="ficha-elevor">
          <div className={`mensagem${erro ? ' erro' : ''}`}>{erro || (carregando ? 'Carregando…' : 'Contagem não encontrada.')}</div>
          <div className="botoes"><button className="btn" type="button" onClick={() => navigate('/erp/estoques/contagens')}>Consultar</button></div>
        </div>
      )}
    </div>
  );
}
