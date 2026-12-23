import { Fragment, useEffect, useMemo, useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import SearchIcon from '@mui/icons-material/Search';
import '../erpElevor.css';
import { useItensCatalogo } from '../cadastros/catalogosErp';
import { caminhosDosGrupos } from '../cadastros/definicoesCadastros';
import { AVISO_GRAVA, avisoCheio, usePesquisa, usePessoasPorCodigo } from '../leituraErp';
import Paginacao from '../Paginacao';
import { useIndiceProdutos } from '../produtos/produtosErp';
import { TIPOS_ESTOQUE, type EntradaProduto } from '../produtos/produtosRegras';
import { EscolhaProduto, Linha, Opcoes } from './campos';
import { data, largura, moeda, num } from './estoquesExemplo';
import { buscarKardex } from './estoquesErp';
import {
  blocosDoKardex, filtroDeProdutos, FILTROS_KARDEX, LIMITE_MOVIMENTOS, linkDaOrigem, movimentoDe, MOVIMENTOS_ERP, nomesDeEmpresas, nomeTerceiro, origemDoMovimento,
  problemaDoKardex, resolverProduto, rotuloDaChave, type FiltrosKardex,
} from './estoquesRegras';

// /erp/estoques/kardex: Kardex na disposição da RL_Kardex do Elevor (Empresa, Grupo, Produto, Marca, Período, Tipo Estoque e Tipo), com
// dados reais (erp-kardex) desde 2026-12-23, só consulta. "Gerar" lê os movimentos do período (do produto; ou, sem produto, até 3 meses da
// empresa ou de todas; no máximo 5.000) e mostra um bloco por chave de saldo: produto, empresa, tipo de estoque e, nos tipos Fábrica e
// Retirado, o cliente dono. O saldo corre dentro do bloco, a partir do saldo anterior ao período. Os últimos 12 meses do backup vêm
// preenchidos. Aberto por outras telas com ?produto=&empresa=&tipo= (o tipo de estoque), que o Gerar mantém no endereço.
// The Manuscript, 01_FIRESTORE/COLECOES/erp-comercial.md.

const ler = async (f: FiltrosKardex) => ({ f, ...(await buscarKardex(f)) });
type Item = Record<string, string>;

function Filtros({ inicial, produtos, empresas, grupos, caminhos, ocupado, onGerar }: {
  inicial: FiltrosKardex; produtos: EntradaProduto[]; empresas: Item[]; grupos: Item[]; caminhos: Map<string, string>; ocupado: boolean; onGerar: (f: FiltrosKardex) => string;
}) {
  const [form, setForm] = useState<FiltrosKardex>(inicial);
  const [problema, setProblema] = useState('');
  const marcas = useItensCatalogo('marcas').itens;
  const muda = <K extends keyof FiltrosKardex>(chave: K, valor: FiltrosKardex[K]) => setForm((f) => ({ ...f, [chave]: valor }));
  const campo = (chave: Exclude<keyof FiltrosKardex, 'tipo'>) => ({ value: form[chave], onChange: (e: { target: { value: string } }) => muda(chave, e.target.value) });
  const doGrupo = useMemo(() => {
    const passa = filtroDeProdutos(new Map(produtos.map((p) => [p.codigo, p])), grupos, { grupo: form.grupo, marca: form.marca });
    return produtos.filter((p) => passa(p.codigo));
  }, [produtos, grupos, form.grupo, form.marca]);
  const escolhido = useMemo(() => (form.produto.trim() ? resolverProduto(produtos, form.produto) : null), [produtos, form.produto]);

  return (
    <form className="relatorio-elevor" onSubmit={(e) => { e.preventDefault(); setProblema(onGerar(form)); }}>
      <Linha rotulo="Empresa:" id="kardex-empresa">
        <select id="kardex-empresa" className="campo" style={largura(300)} {...campo('empresa')}>
          <option value="">Todas</option>
          {[...nomesDeEmpresas(empresas)].map(([codigo, nome]) => <option key={codigo} value={codigo}>{nome}</option>)}
        </select>
      </Linha>
      <Linha rotulo="Grupo:" id="kardex-grupo">
        <select id="kardex-grupo" className="campo" style={largura(448)} value={form.grupo} onChange={(e) => setForm((f) => ({ ...f, grupo: e.target.value, produto: '' }))}>
          <option value="" />{[...caminhos].sort((a, b) => a[1].localeCompare(b[1], 'pt-BR')).map(([codigo, caminho]) => <option key={codigo} value={codigo}>{caminho}</option>)}
        </select>
      </Linha>
      <Linha rotulo="Produto:" id="kardex-produto">
        <EscolhaProduto id="kardex-produto" valor={form.produto} produtos={doGrupo} onChange={(v) => muda('produto', v)} />
        {escolhido && typeof escolhido !== 'string' && !form.produto.includes(' - ') && <span className="muted">{escolhido.descricao}</span>}
      </Linha>
      <Linha rotulo="Marca:" id="kardex-marca">
        <select id="kardex-marca" className="campo" style={largura(208)} value={form.marca} onChange={(e) => setForm((f) => ({ ...f, marca: e.target.value, produto: '' }))}>
          <option value="" />{marcas.map((m) => <option key={m.descricao}>{m.descricao}</option>)}
        </select>
      </Linha>
      <Linha rotulo="Período:" id="kardex-de">
        <input id="kardex-de" type="date" className="campo" {...campo('de')} /> a <input type="date" className="campo" aria-label="Período: até" {...campo('ate')} />
      </Linha>
      <Linha rotulo="Tipo Estoque:" id="kardex-tipo-estoque">
        <select id="kardex-tipo-estoque" className="campo curto" {...campo('tipoEstoque')}>
          <option value="">Todos</option>{Object.entries(TIPOS_ESTOQUE).map(([k, v]) => <option key={k} value={k}>{v}</option>)}
        </select>
      </Linha>
      <Linha rotulo="Tipo:">
        <Opcoes nome="tipo" valor={form.tipo} onChange={(v) => muda('tipo', v)}
          opcoes={[{ valor: '', rotulo: 'Todas' }, { valor: 'entrada', rotulo: 'Entradas' }, { valor: 'saida', rotulo: 'Saídas' }, { valor: 'acerto', rotulo: 'Acertos' }]} />
      </Linha>
      {problema && <div className="mensagem erro">{problema}</div>}
      <div className="botoes">
        <button className="btn primario" type="submit" disabled={ocupado}><SearchIcon /> Gerar</button>
      </div>
    </form>
  );
}

export default function ErpKardexPage() {
  const [params, setParams] = useSearchParams();
  const [inicial] = useState<FiltrosKardex>(() => {
    const tipo = params.get('tipo');
    return { ...FILTROS_KARDEX, produto: params.get('produto') ?? '', empresa: params.get('empresa') ?? '', tipoEstoque: tipo !== null && (tipo === '' || TIPOS_ESTOQUE[tipo]) ? tipo : FILTROS_KARDEX.tipoEstoque };
  });
  const indice = useIndiceProdutos();
  const { pessoas } = usePessoasPorCodigo();
  const empresas = useItensCatalogo('empresas').itens;
  const grupos = useItensCatalogo('grupos-produtos').itens;
  const { resultado, carregando, erro, pesquisar } = usePesquisa(ler);
  const [pagina, setPagina] = useState(0);
  const [porPagina, setPorPagina] = useState(50);
  // Vindo de outra tela (com o código do produto), já mostra o extrato; senão espera o "Gerar".
  useEffect(() => { if (/^\d+$/.test(inicial.produto)) pesquisar(inicial); }, [inicial, pesquisar]);

  const gerar = (f: FiltrosKardex): string => {
    let produto = '';
    if (f.produto.trim()) {
      if (indice.carregando) return 'Os produtos ainda estão carregando; tente de novo em instantes.';
      const p = resolverProduto(indice.entradas, f.produto);
      if (typeof p === 'string') return p;
      produto = p.codigo;
    }
    const filtro = { ...f, produto };
    const problema = problemaDoKardex(filtro);
    if (problema) return problema;
    setParams(Object.fromEntries(Object.entries({ produto, empresa: f.empresa, tipo: f.tipoEstoque }).filter(([k, v]) => v || k === 'tipo')), { replace: true });
    setPagina(0);
    pesquisar(filtro);
    return '';
  };

  const produtos = new Map(indice.entradas.map((p) => [p.codigo, p]));
  const nomes = { produtos, empresas: nomesDeEmpresas(empresas), pessoas };
  const blocos = resultado ? blocosDoKardex(resultado.lista, resultado.f, filtroDeProdutos(produtos, grupos, resultado.f.produto ? {} : resultado.f), (p) => produtos.get(p)?.descricao ?? '') : [];
  const linhas = blocos.flatMap((b) => b.movimentos.map((m, n) => ({ b, m, primeiro: n === 0 })));
  let blocoAnterior = '';

  return (
    <div className="erp-elevor">
      <div className="erp-aviso">{AVISO_GRAVA}</div>
      <Filtros inicial={inicial} produtos={indice.entradas} empresas={empresas} grupos={grupos} caminhos={caminhosDosGrupos(grupos)} ocupado={carregando} onGerar={gerar} />

      {(erro || indice.erro) && <div className="mensagem erro">{erro || indice.erro}</div>}
      {carregando && <div className="mensagem">Lendo os movimentos…</div>}
      {!resultado && !carregando && !erro && <div className="mensagem">Escolha os filtros e clique em Gerar.</div>}
      {resultado && !carregando && (
        <>
          {resultado.cheio && <div className="mensagem">{avisoCheio(true, LIMITE_MOVIMENTOS)} Aqui estão os mais antigos do período.</div>}
          <div className="resumo-linha">
            <span><b>{linhas.length.toLocaleString('pt-BR')}</b> movimentos</span>
            <span><b>{blocos.length.toLocaleString('pt-BR')}</b> {blocos.length === 1 ? 'saldo' : 'saldos'} com movimento no período</span>
            {blocos.length > 1 && <span className="muted">Cada bloco tem o próprio saldo (produto, empresa, tipo de estoque e cliente).</span>}
          </div>
          <table className="grade compacta">
            <thead>
              <tr>
                <th>Data</th><th>Movimento</th><th className="num">Entrada</th><th className="num">Saída</th><th className="num">Saldo após</th>
                <th className="num">Custo Médio</th><th>Origem</th><th>Pessoa</th><th>Observação</th>
              </tr>
            </thead>
            <tbody>
              {linhas.slice(pagina * porPagina, (pagina + 1) * porPagina).map(({ b, m, primeiro }) => {
                const novo = b.chave !== blocoAnterior;
                blocoAnterior = b.chave;
                const link = linkDaOrigem(m);
                const quantidade = num(m.quantidade ?? 0);
                return (
                  <Fragment key={m.codigo}>
                    {novo && <tr className="linha-quebra"><td colSpan={9}>{rotuloDaChave(b, nomes)}{!primeiro && ' (continuação)'}</td></tr>}
                    {primeiro && resultado.f.de && (
                      <tr><td colSpan={4} className="muted">Saldo anterior a {data(resultado.f.de)}</td><td className={`num${b.anterior < 0 ? ' negativo' : ''}`}>{num(b.anterior)}</td><td colSpan={4} /></tr>
                    )}
                    <tr>
                      <td>{data(m.data)}</td>
                      <td>{MOVIMENTOS_ERP[movimentoDe(m)]}</td>
                      <td className="num">{m.tipo === 'E' ? quantidade : ''}</td>
                      <td className="num">{m.tipo === 'S' ? quantidade : ''}</td>
                      <td className={`num${(m.saldoApos ?? 0) < 0 ? ' negativo' : ''}`}>{num(m.saldoApos ?? 0)}</td>
                      <td className="num">{moeda(m.custoMedioApos ?? 0)}</td>
                      <td>{link ? <Link className="linha-link" to={link}>{origemDoMovimento(m)}</Link> : origemDoMovimento(m)}</td>
                      <td>{nomeTerceiro(m.pessoa, pessoas)}</td>
                      <td>{m.observacao}</td>
                    </tr>
                  </Fragment>
                );
              })}
              {!linhas.length && <tr><td colSpan={9} className="vazio">Nenhum movimento no filtro.</td></tr>}
            </tbody>
          </table>
          <Paginacao total={linhas.length} pagina={pagina} porPagina={porPagina} onPagina={setPagina}
            onPorPagina={(n) => { setPorPagina(n); setPagina(0); }} />
        </>
      )}
    </div>
  );
}
