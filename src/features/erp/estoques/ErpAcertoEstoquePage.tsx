import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { useTituloPagina } from '../../../components/cabecalhoPagina';
import '../erpElevor.css';
import { mensagemDoErro, useItensCatalogo } from '../cadastros/catalogosErp';
import CampoProduto from '../CampoProduto';
import { AVISO_GRAVA, useDocumentoErp, usePesquisa, usePessoasPorCodigo, useProdutosPorCodigo } from '../leituraErp';
import CampoPessoa from '../notas/CampoPessoa';
import { codigoDaPessoa } from '../notas/notasRegras';
import { produtoDigitado, TIPOS_ESTOQUE, type ProdutoErp } from '../produtos/produtosRegras';
import { Linha, Opcoes } from './campos';
import { data, hoje, lerNumero, moeda, MOTIVOS_ACERTO, num } from './estoquesExemplo';
import { estornarAcerto, gravarAcerto, ultimosAcertos } from './estoqueGravacao';
import { nomesDeEmpresas } from './estoquesRegras';

// /erp/estoques/acerto: Acerto de Estoque avulso, como o do ERP do Samuel (no Elevor o acerto sai da contagem): informa o saldo contado (o ERP
// lança a diferença) ou soma e tira uma quantidade; sempre com motivo. Grava pela Function erpEstoqueAcertar um movimento no Kardex; o custo
// unitário só vale quando o acerto aumenta o saldo. Embaixo, os últimos acertos lançados no ERP, com o estorno. Desde 2026-12-23 com dados
// reais. The Manuscript, 01_FIRESTORE/COLECOES/erp-comercial.md.

const EM_BRANCO = { empresa: '', tipoEstoque: '1', terceiro: '', produto: '', data: hoje(), modo: 'saldo' as 'saldo' | 'ajuste', quantidade: '', custo: '', motivo: '', observacao: '' };

export default function ErpAcertoEstoquePage() {
  useTituloPagina('Acerto de Estoque');
  const { produtos } = useProdutosPorCodigo();
  const { pessoas } = usePessoasPorCodigo();
  const empresas = nomesDeEmpresas(useItensCatalogo('empresas').itens);
  const [f, setF] = useState(EM_BRANCO);
  const [mensagem, setMensagem] = useState('');
  const [erro, setErro] = useState('');
  const [gravando, setGravando] = useState(false);
  const { resultado: ultimos, pesquisar, erro: erroUltimos } = usePesquisa(ultimosAcertos);
  useEffect(() => pesquisar(undefined), [pesquisar]);
  const campo = (chave: keyof typeof f) => ({ value: f[chave], onChange: (e: { target: { value: string } }) => setF((x) => ({ ...x, [chave]: e.target.value })) });

  const produto = produtoDigitado(f.produto, produtos);
  const { dado: ficha, carregando } = useDocumentoErp<ProdutoErp>('erp-produtos', produto?.codigo ?? null);
  const terceiro = f.tipoEstoque === '1' ? '' : codigoDaPessoa(f.terceiro);
  const linha = ficha?.estoques?.find((l) => l.empresa === f.empresa && l.tipo === f.tipoEstoque && (l.cliente ?? '') === terceiro);
  const saldo = linha?.saldo ?? 0;
  const quantidade = lerNumero(f.quantidade);
  const novoSaldo = quantidade === undefined ? undefined : f.modo === 'saldo' ? quantidade : saldo + quantidade;
  const retroativo = f.data < hoje();

  const fazer = async (acao: () => Promise<string>) => {
    setErro(''); setMensagem(''); setGravando(true);
    try { setMensagem(await acao()); pesquisar(undefined); } catch (e) { setErro(mensagemDoErro(e)); } finally { setGravando(false); }
  };
  const gravar = () => {
    if (!f.empresa) return setErro('Escolha a empresa.');
    if (!produto) return setErro('Escolha o produto.');
    if (quantidade === undefined) return setErro(f.modo === 'saldo' ? 'Informe o saldo contado.' : 'Informe a quantidade.');
    if (!f.motivo) return setErro('Escolha o motivo.');
    const custo = f.custo.trim() ? lerNumero(f.custo) : undefined;
    if (f.custo.trim() && custo === undefined) return setErro('Custo inválido.');
    void fazer(async () => {
      const r = await gravarAcerto({
        empresa: f.empresa, produto: produto.codigo, tipoEstoque: f.tipoEstoque, terceiro, data: f.data, modo: f.modo, quantidade, ...(custo !== undefined ? { custo } : {}), motivo: f.motivo, observacao: f.observacao,
      });
      setF((x) => ({ ...x, produto: '', quantidade: '', custo: '', observacao: '' }));
      return `Acerto ${r.codigo} gravado: ${produto.descricao} ficou com ${num(r.saldo)} ${produto.unidade}${retroativo ? ` em ${data(f.data)}` : ''}.`;
    });
  };
  const estornar = (codigo: string) => {
    const motivo = window.prompt(`Motivo do estorno do acerto ${codigo}:`);
    if (motivo?.trim()) void fazer(async () => `Acerto ${codigo} estornado pelo movimento ${(await estornarAcerto(codigo, motivo)).codigo}.`);
  };
  const estornados = new Set((ultimos ?? []).map((m) => m.estornoDe).filter(Boolean));

  return (
    <div className="erp-elevor">
      <div className="erp-aviso">{AVISO_GRAVA}</div>
      <form className="ficha-elevor" onSubmit={(e) => { e.preventDefault(); gravar(); }}>
        <Linha rotulo="Empresa:" id="acerto-empresa">
          <select id="acerto-empresa" className="campo cheio" {...campo('empresa')}>
            <option value="" />{[...empresas].map(([c, n]) => <option key={c} value={c}>{n}</option>)}
          </select>
        </Linha>
        <Linha rotulo="Estoque:">
          <Opcoes nome="tipo-estoque" valor={f.tipoEstoque} onChange={(v) => setF((x) => ({ ...x, tipoEstoque: v }))} opcoes={Object.entries(TIPOS_ESTOQUE).map(([valor, rotulo]) => ({ valor, rotulo }))} />
        </Linha>
        {f.tipoEstoque !== '1' && <Linha rotulo="Cliente (dono):"><CampoPessoa valor={f.terceiro} onChange={(v) => setF((x) => ({ ...x, terceiro: v }))} pessoas={pessoas} /></Linha>}
        <Linha rotulo="Produto:" id="acerto-produto"><CampoProduto id="acerto-produto" valor={f.produto} onChange={(v) => setF((x) => ({ ...x, produto: v }))} produtos={produtos} /></Linha>
        {produto && f.empresa && (
          <Linha rotulo="Saldo atual:">
            <span>{carregando ? 'Carregando…' : <><b className={saldo < 0 ? 'negativo' : undefined}>{num(saldo)}</b> {produto.unidade} · custo médio {moeda(linha?.custoMedio) || '—'} · <Link className="linha-link" to={`/erp/estoques/kardex?produto=${produto.codigo}&empresa=${f.empresa}&tipo=${f.tipoEstoque}`}>ver Kardex</Link></>}</span>
          </Linha>
        )}
        <Linha rotulo="Data:" id="acerto-data">
          <input id="acerto-data" type="date" className="campo" max={hoje()} {...campo('data')} />
          {retroativo && <span className="muted">o saldo contado vale para o fim desse dia</span>}
        </Linha>
        <Linha rotulo="Tipo de acerto:">
          <Opcoes nome="modo" valor={f.modo} onChange={(v) => setF((x) => ({ ...x, modo: v }))} opcoes={[{ valor: 'saldo', rotulo: 'Informar o saldo contado' }, { valor: 'ajuste', rotulo: 'Somar/tirar quantidade' }]} />
        </Linha>
        <Linha rotulo={f.modo === 'saldo' ? 'Saldo contado:' : 'Quantidade (+/−):'} id="acerto-quantidade">
          <input id="acerto-quantidade" className="campo curto num" inputMode="decimal" placeholder={f.modo === 'saldo' ? '' : 'ex.: -12,5'} {...campo('quantidade')} />
          {produto && linha !== undefined && novoSaldo !== undefined && !retroativo && (
            <span className="muted">{f.modo === 'saldo' ? `diferença: ${num(novoSaldo - saldo)}` : `novo saldo: ${num(novoSaldo)}`}</span>
          )}
        </Linha>
        <Linha rotulo="Custo unitário (entrada):" id="acerto-custo">
          <input id="acerto-custo" className="campo curto num" inputMode="decimal" placeholder="opcional" title="Só vale quando o acerto aumenta o saldo; vazio = mantém o custo médio" {...campo('custo')} />
        </Linha>
        <Linha rotulo="Motivo:" id="acerto-motivo">
          <select id="acerto-motivo" className="campo cheio" {...campo('motivo')}><option value="" />{MOTIVOS_ACERTO.map((m) => <option key={m}>{m}</option>)}</select>
        </Linha>
        <Linha rotulo="Observação:" id="acerto-observacao"><input id="acerto-observacao" className="campo cheio" maxLength={200} {...campo('observacao')} /></Linha>
        {erro && <div className="mensagem erro">{erro}</div>}
        {mensagem && <div className="mensagem">{mensagem}</div>}
        <div className="botoes">
          <button className="btn primario" type="submit" disabled={gravando || !produto}>{gravando ? 'Gravando…' : 'Gravar acerto'}</button>
          <Link className="btn" to="/erp/estoques/relatorios/acertos">Relação de Acertos</Link>
        </div>
      </form>

      <div className="secao-titulo">Últimos acertos lançados no ERP</div>
      {erroUltimos && <div className="mensagem erro">{erroUltimos}</div>}
      <table className="grade compacta">
        <thead><tr><th>Código</th><th>Data</th><th>Empresa</th><th className="num">Cod</th><th>Produto</th><th className="num">Quantidade</th><th className="num">Saldo depois</th><th>Motivo</th><th /></tr></thead>
        <tbody>
          {(ultimos ?? []).map((m) => (
            <tr key={m.codigo} className={estornados.has(m.codigo) ? 'cancelado' : undefined}>
              <td>{m.codigo}</td><td>{data(m.data)}</td><td>{empresas.get(m.empresa)}</td><td className="num">{m.produto}</td>
              <td><Link className="linha-link" to={`/erp/estoques/kardex?produto=${m.produto}&empresa=${m.empresa}&tipo=${m.tipoEstoque}`}>{produtos.get(m.produto)?.descricao}</Link></td>
              <td className={`num${m.tipo === 'S' ? ' negativo' : ''}`}>{m.tipo === 'S' ? '−' : '+'}{num(m.quantidade)}</td><td className="num">{num(m.saldoApos ?? 0)}</td><td>{m.observacao}</td>
              <td>{m.estornoDe ? `estorno de ${m.estornoDe}` : estornados.has(m.codigo) ? 'estornado' : <button type="button" className="link-botao" disabled={gravando} onClick={() => estornar(m.codigo)}>Estornar</button>}</td>
            </tr>
          ))}
          {!ultimos?.length && <tr><td colSpan={9} className="vazio">{ultimos ? 'Nenhum acerto lançado no ERP ainda.' : 'Carregando…'}</td></tr>}
        </tbody>
      </table>
    </div>
  );
}
