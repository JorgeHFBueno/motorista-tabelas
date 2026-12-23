import { useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import DeleteOutlineIcon from '@mui/icons-material/DeleteOutlined';
import { useTituloPagina } from '../../../components/cabecalhoPagina';
import '../erpElevor.css';
import { useItensCatalogo } from '../cadastros/catalogosErp';
import { AVISO_FORMULARIO, AVISO_REAL, lerPosicaoEstoque, useDocumentoErp, usePesquisa, useProdutosPorCodigo } from '../leituraErp';
import { TIPOS_ESTOQUE as TIPOS_ESTOQUE_ERP } from '../produtos/produtosRegras';
import { Linha, TabelaDivergencias, type LinhaDivergencia } from './campos';
import {
  data, divergencias, EMPRESAS, hoje, lerNumero, num, PRODUTOS_EXEMPLO, produtoExemplo, STATUS_CONTAGEM, TIPOS_ESTOQUE, type ItemContagem, type StatusContagem,
} from './estoquesExemplo';
import { AJUDA_STATUS, compararContagem, nomesDeEmpresas, SEM_POSICAO, statusDaContagem, TITULO_COMPARACAO, type ContagemErp } from './estoquesRegras';

// /erp/estoques/contagens/:codigo: a contagem do Elevor (CD_Volumes) com dados reais (erp-contagens) desde 2026-12-23, só consulta: cabeçalho
// Código, Empresa, Status, Data e Tipo de Estoque, a grade Cod, Produto, Quantidade e Data, e "Outras Operações", que compara o contado com a
// posição de estoque atual. "nova" segue a demonstração da Nova Contagem Produtos/Volumes: "Adicionar Produto" por código (ou código de
// barras) e quantidade, somando quando o produto já está na lista, com produtos e saldos de exemplo; nada é gravado.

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
  const itens = contagem.itens ?? [];
  const campo = (rotulo: string, id: string, valor: string, classe: string, ajuda?: string) => (
    <Linha rotulo={rotulo} id={`contagem-${id}`}><input id={`contagem-${id}`} className={`campo ${classe}`} value={valor} title={ajuda} readOnly /></Linha>
  );
  return (
    <>
      <div className="ficha-elevor">
        {campo('Código:', 'codigo', contagem.codigo, 'curto')}
        {campo('Empresa:', 'empresa', empresas.get(contagem.empresa) ?? contagem.empresa, 'cheio')}
        {campo('Status:', 'status', statusDaContagem(contagem.status), 'medio', AJUDA_STATUS)}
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
          <button className="btn" type="button" onClick={() => navigate('/erp/estoques/contagens/nova')}>Novo</button>
          <button className="btn" type="button" onClick={() => navigate('/erp/estoques/contagens')}>Consultar</button>
          <button className="btn" type="button" aria-expanded={outras} onClick={() => setOutras((o) => !o)}>Outras Operações</button>
        </div>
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

/** A Nova Contagem, em demonstração. */
function FichaNova() {
  const navigate = useNavigate();
  useTituloPagina('Nova Contagem Produtos/Volumes');
  const [cab, setCab] = useState({ empresa: '1', status: 'Aberto' as StatusContagem, data: hoje(), tipoEstoque: '1' });
  const [itens, setItens] = useState<ItemContagem[]>([]);
  const [codigo, setCodigo] = useState('');
  const [quantidade, setQuantidade] = useState('');
  const [outras, setOutras] = useState(false);
  const [lista, setLista] = useState<{ titulo: string; linhas: LinhaDivergencia[] } | null>(null);
  const [mensagem, setMensagem] = useState('');
  const avisar = (texto: string) => { setLista(null); setMensagem(texto); };

  const adicionar = () => {
    const produto = produtoExemplo(Number(codigo.trim()));
    const qtd = lerNumero(quantidade);
    if (!produto) { avisar('Produto não encontrado.'); return; }
    if (qtd === undefined || qtd <= 0) { avisar('Informe a quantidade.'); return; }
    setItens((l) => (l.some((i) => i.produto === produto.codigo)
      ? l.map((i) => (i.produto === produto.codigo ? { ...i, quantidade: Math.round((i.quantidade + qtd) * 10000) / 10000 } : i))
      : [...l, { produto: produto.codigo, quantidade: qtd, data: hoje() }]));
    setCodigo('');
    setQuantidade('');
    setMensagem('');
  };
  const listar = (divergentes: boolean) => {
    setMensagem('');
    const linhas = divergencias({ empresa: Number(cab.empresa), tipoEstoque: Number(cab.tipoEstoque), data: cab.data, itens })
      .filter((i) => (i.diferenca !== 0) === divergentes);
    setLista({ titulo: divergentes ? 'Produtos divergentes' : 'Produtos não divergentes', linhas });
  };

  return (
    <>
      <div className="ficha-elevor">
        <Linha rotulo="Código:" id="contagem-codigo">
          <input id="contagem-codigo" className="campo curto" value="" readOnly />
        </Linha>
        <Linha rotulo="Empresa:" id="contagem-empresa">
          <select id="contagem-empresa" className="campo cheio" value={cab.empresa} onChange={(e) => setCab((c) => ({ ...c, empresa: e.target.value }))}>
            {EMPRESAS.map((e) => <option key={e.id} value={e.id}>{e.nome}</option>)}
          </select>
        </Linha>
        <Linha rotulo="Status:" id="contagem-status">
          <select id="contagem-status" className="campo medio" value={cab.status}
            onChange={(e) => setCab((c) => ({ ...c, status: e.target.value as StatusContagem }))}>
            {STATUS_CONTAGEM.map((s) => <option key={s}>{s}</option>)}
          </select>
        </Linha>
        <Linha rotulo="Data:" id="contagem-data">
          <input id="contagem-data" type="date" className="campo" value={cab.data} onChange={(e) => setCab((c) => ({ ...c, data: e.target.value }))} />
        </Linha>
        <Linha rotulo="Tipo de Estoque:" id="contagem-tipo-estoque">
          <select id="contagem-tipo-estoque" className="campo medio" value={cab.tipoEstoque}
            onChange={(e) => setCab((c) => ({ ...c, tipoEstoque: e.target.value }))}>
            {Object.entries(TIPOS_ESTOQUE).map(([k, v]) => <option key={k} value={k}>{v}</option>)}
          </select>
        </Linha>
        <form onSubmit={(e) => { e.preventDefault(); adicionar(); }}>
          <Linha rotulo="Cód/Cód.barras:" id="contagem-produto">
            <input id="contagem-produto" className="campo curto" list="contagem-produtos" value={codigo} onChange={(e) => setCodigo(e.target.value)} />
            <datalist id="contagem-produtos">
              {PRODUTOS_EXEMPLO.map((p) => <option key={p.codigo} value={p.codigo}>{p.descricao}</option>)}
            </datalist>
            {produtoExemplo(Number(codigo.trim())) && <span className="muted">{produtoExemplo(Number(codigo.trim()))?.descricao}</span>}
          </Linha>
          <Linha rotulo="Quantidade:" id="contagem-quantidade">
            <input id="contagem-quantidade" className="campo curto num" inputMode="decimal" value={quantidade} onChange={(e) => setQuantidade(e.target.value)} />
            <button className="btn" type="submit">Adicionar Produto</button>
          </Linha>
        </form>
        <table className="grade compacta">
          <thead><tr><th className="num">Cod</th><th>Produto</th><th className="num">Quantidade</th><th>Data</th><th className="acoes-linha" /></tr></thead>
          <tbody>
            {itens.map((i) => (
              <tr key={i.produto}>
                <td className="num">{i.produto}</td>
                <td>{produtoExemplo(i.produto)?.descricao}</td>
                <td className="num">{num(i.quantidade)}</td>
                <td>{data(i.data)}</td>
                <td className="acoes-linha">
                  <button type="button" className="link-botao" title="Tirar da contagem" aria-label={`Tirar ${i.produto} da contagem`}
                    onClick={() => setItens((l) => l.filter((x) => x.produto !== i.produto))}><DeleteOutlineIcon /></button>
                </td>
              </tr>
            ))}
            {!itens.length && <tr><td colSpan={5} className="vazio">Nenhum produto na contagem.</td></tr>}
          </tbody>
        </table>
        {mensagem && <div className="mensagem">{mensagem}</div>}
        <div className="botoes">
          <button className="btn primario" type="button" onClick={() => avisar('Demonstração: nada foi gravado.')}>Gravar</button>
          <button className="btn" type="button" disabled>Excluir</button>
          <button className="btn" type="button" onClick={() => navigate('/erp/estoques/contagens')}>Consultar</button>
          <button className="btn" type="button" disabled={!itens.length}
            onClick={() => avisar('Demonstração: nada foi gravado. No ERP, cada diferença vira um acerto no Kardex e a contagem passa a "Estoque Atualizado".')}>
            Atualizar Estoque
          </button>
          <button className="btn" type="button" aria-expanded={outras} onClick={() => setOutras((o) => !o)}>Outras Operações</button>
        </div>
        {outras && (
          <div className="botoes">
            <button className="btn" type="button" onClick={() => listar(false)}>Listar não Divergentes</button>
            <button className="btn" type="button" onClick={() => listar(true)}>Listar Divergentes</button>
            <button className="btn" type="button" disabled title="A impressão chega com a gravação.">Imprimir</button>
          </div>
        )}
      </div>
      {lista && <div className="ficha-elevor"><TabelaDivergencias titulo={lista.titulo} linhas={lista.linhas} nome={(c) => produtoExemplo(Number(c))} /></div>}
    </>
  );
}

export default function ErpContagemFichaPage() {
  const { codigo = '' } = useParams();
  const navigate = useNavigate();
  const nova = codigo === 'nova';
  const { dado, carregando, erro } = useDocumentoErp<ContagemErp>('erp-contagens', nova || !codigo ? null : codigo);
  return (
    <div className="erp-elevor">
      <div className="erp-aviso">{nova ? AVISO_FORMULARIO : AVISO_REAL}</div>
      {nova ? <FichaNova /> : dado ? <FichaReal key={codigo} contagem={dado} /> : (
        <div className="ficha-elevor">
          <div className={`mensagem${erro ? ' erro' : ''}`}>{erro || (carregando ? 'Carregando…' : 'Contagem não encontrada.')}</div>
          <div className="botoes"><button className="btn" type="button" onClick={() => navigate('/erp/estoques/contagens')}>Consultar</button></div>
        </div>
      )}
    </div>
  );
}
