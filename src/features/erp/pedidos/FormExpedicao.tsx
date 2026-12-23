import { useMemo, useState, type ReactNode } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import DeleteOutlineIcon from '@mui/icons-material/DeleteOutline';
import LocalShippingOutlinedIcon from '@mui/icons-material/LocalShippingOutlined';
import SearchIcon from '@mui/icons-material/Search';
import { useTituloPagina } from '../../../components/cabecalhoPagina';
import '../erpElevor.css';
import { mensagemDoErro, useCatalogos } from '../cadastros/catalogosErp';
import { num } from '../estoques/estoquesExemplo';
import { AVISO_GRAVA, useIndiceErp, usePesquisa, usePessoasPorCodigo, useProdutosPorCodigo } from '../leituraErp';
import { FRETES_NFE } from '../notas/notasRegras';
import { UFS } from '../pessoas/pessoasExemplo';
import Escolha, { type Opcao } from './Escolha';
import { gravarExpedicao } from './expedicaoGravacao';
import { cargaParaGravar, formDaCarga, pedidosParaCarga, type CabecalhoCarga } from './expedicoesForm';
import { nomeDaFase, nomeEm, nomesDoCatalogo, type EntradaPedido, type ExpedicaoErp } from './pedidosErp';
import { doCampo, paraCampo } from './pedidosForm';
import { lerCarteira, PEDIDOS_POR_CARTEIRA } from './pedidosLeitura';

// O formulário da expedição (CD_Expedicao do Elevor), com dados reais: a nova e a alteração de uma aberta. O cabeçalho, os Dados Transporte,
// "Adicionar da carteira" (o que falta entregar dos pedidos de venda, por fase quando o item tem fases) e os itens da carga. A pesquisa da
// carteira lê até 30 pedidos e as cargas deles. Grava pela Function erpExpedicaoGravar; Finalizar, Reabrir, a chegada e Excluir ficam na ficha
// (ErpExpedicaoFicha.tsx). The Manuscript, 01_FIRESTORE/COLECOES/erp-comercial.md#gravação-da-expedição.

const CATALOGOS = ['empresas', 'vendedores', 'subcentros-custo', 'fases-obra', 'status-pedido'];
const FRETES: Opcao[] = Object.entries(FRETES_NFE).map(([codigo, nome]) => ({ codigo, nome }));
const porNome = (a: Opcao, b: Opcao) => a.nome.localeCompare(b.nome, 'pt-BR', { numeric: true });

const linha = (rotulo: string, campo: ReactNode) => <div className="form-linha"><div className="form-rotulo">{rotulo}</div><div className="form-controle">{campo}</div></div>;
const dupla = (r1: string, c1: ReactNode, r2: string, c2: ReactNode) => (
  <div className="form-linha dupla"><div className="form-rotulo">{r1}</div><div className="form-controle">{c1}</div><div className="form-rotulo">{r2}</div><div className="form-controle">{c2}</div></div>
);

export default function FormExpedicao({ expedicao: x, aoGravar, aoCancelar }: { expedicao: ExpedicaoErp | null; aoGravar?: () => void; aoCancelar?: () => void }) {
  const navigate = useNavigate();
  useTituloPagina(x ? `Alterar Expedição ${x.codigo}` : 'Nova Expedição');
  const cat = useCatalogos(CATALOGOS);
  const { pessoas } = usePessoasPorCodigo();
  const { produtos } = useProdutosPorCodigo();
  const indice = useIndiceErp<EntradaPedido>('pedidos');
  const [f, setF] = useState(() => formDaCarga(x));
  const [busca, setBusca] = useState({ empresa: '', pedido: '', cliente: '', obra: '' });
  const [achados, setAchados] = useState<number | null>(null);
  const [marcados, setMarcados] = useState<Record<string, string>>({});
  const { resultado, carregando, erro: erroCarteira, pesquisar } = usePesquisa(lerCarteira);
  const [erro, setErro] = useState('');
  const [gravando, setGravando] = useState(false);
  const { cab, itens } = f;
  const mudar = (k: keyof CabecalhoCarga) => (v: string) => setF((a) => ({ ...a, cab: { ...a.cab, [k]: v } }));

  const nomes = useMemo(() => Object.fromEntries(CATALOGOS.map((c) => [c, nomesDoCatalogo(cat[c])])), [cat]);
  const pedidos = useMemo(() => new Map(indice.itens.map((p) => [p.codigo, p])), [indice.itens]);
  const o = useMemo(() => {
    const lista = (n: string, serve: (i: Record<string, string>) => boolean = () => true) => (cat[n] ?? []).filter(serve).map((i) => ({ codigo: i.codigo, nome: i.descricao || i.nome || i.codigo })).sort(porNome);
    return { empresas: lista('empresas'), funcionarios: lista('vendedores', (v) => v.ativo === '1' || v.ativo === 'true') };
  }, [cat]);
  const transportadores = useMemo(() => [...pessoas.values()].filter((p) => p.transportador && p.ativo).map((p) => ({ codigo: p.codigo, nome: `${p.codigo} - ${p.nome}` })).sort(porNome), [pessoas]);
  const carteira = useMemo(() => (achados ? resultado ?? [] : []).filter((l) => !itens.some((i) => i.chave === l.chave)), [achados, resultado, itens]);
  const deOutraEmpresa = [...new Set(itens.map((i) => pedidos.get(i.pedido)).filter((p) => p && cab.empresa && p.empresa !== cab.empresa).map((p) => p!.numero || p!.codigo))];
  const total = itens.reduce((s, i) => s + (doCampo(i.quantidade) || 0), 0);
  const obraDe = (codigo: string) => nomeEm(nomes['subcentros-custo'], pedidos.get(codigo)?.subcentro);

  const procurar = () => {
    const lista = pedidosParaCarga(indice.itens, busca, cat['status-pedido'] ?? [], nomes['subcentros-custo']);
    setErro(''); setMarcados({}); setAchados(lista.length);
    if (lista.length) pesquisar({ pedidos: lista.slice(0, PEDIDOS_POR_CARTEIRA).map((p) => p.codigo), menos: x?.codigo });
  };
  const incluir = () => {
    const escolhidos = carteira.filter((l) => marcados[l.chave] !== undefined);
    setErro('');
    setF((a) => ({
      cab: { ...a.cab, empresa: a.cab.empresa || (pedidos.get(escolhidos[0].pedido)?.empresa ?? '') },
      itens: [...a.itens, ...escolhidos.map(({ chave, pedido, item, pavimento, fase, subfase, produto, pendente }) => ({ chave, pedido, item, pavimento, fase, subfase, produto, quantidade: marcados[chave] || paraCampo(pendente) }))],
    }));
    setMarcados({});
  };
  const gravar = async () => {
    const dados = cargaParaGravar(f, x?.codigo);
    if (typeof dados === 'string') { setErro(dados); return; }
    setErro(''); setGravando(true);
    try {
      const { codigo } = await gravarExpedicao(dados);
      if (x) aoGravar?.(); else navigate(`/erp/expedicoes/${codigo}`, { replace: true });
    } catch (e) { setErro(mensagemDoErro(e)); setGravando(false); }
  };

  const texto = (k: keyof CabecalhoCarga, rotulo: string, classe: string, extra: object = {}) => <input className={`campo ${classe}`} aria-label={rotulo} value={cab[k]} onChange={(e) => mudar(k)(e.target.value)} {...extra} />;
  const escolha = (k: keyof CabecalhoCarga, rotulo: string, opcoes: Opcao[]) => <Escolha rotulo={rotulo} classe="cheio" valor={cab[k]} opcoes={opcoes} onChange={mudar(k)} />;
  const area = (k: keyof CabecalhoCarga, rotulo: string) => <textarea className="campo cheio area" rows={3} aria-label={rotulo} value={cab[k]} onChange={(e) => mudar(k)(e.target.value)} />;
  const filtro = (k: keyof typeof busca, rotulo: string, classe: string) => (
    <input className={`campo ${classe}`} placeholder={rotulo} aria-label={rotulo} value={busca[k]} onChange={(e) => setBusca((b) => ({ ...b, [k]: e.target.value }))} />
  );
  const vazioCarteira = erroCarteira || (carregando ? 'Carregando…' : 'Nada a entregar com esses filtros.');

  return (
    <div className="erp-elevor">
      <div className="erp-aviso">{AVISO_GRAVA}</div>
      <div className="form ficha-elevor ficha-expedicao">
        {dupla('Número:', <input className="campo curto" aria-label="Número" value={x?.codigo ?? '(ao gravar)'} readOnly />, 'Status:', <input className="campo curto destaque" aria-label="Status" value="Aberto" readOnly />)}
        {linha('Empresa:', escolha('empresa', 'Empresa', o.empresas))}
        {linha('Data:', texto('data', 'Data', 'curto', { type: 'date' }))}
        {linha('Funcionário:', escolha('funcionario', 'Funcionário', o.funcionarios))}

        <div className="secao-titulo">Dados Transporte</div>
        {linha('Tipo de Frete:', escolha('modalidadeFrete', 'Tipo de Frete', FRETES))}
        {linha('Transportador:', escolha('transportador', 'Transportador', transportadores))}
        {dupla('Placa:', texto('placa', 'Placa', 'curto', { maxLength: 10, style: { textTransform: 'uppercase' } }), 'UF:', <Escolha rotulo="UF" classe="mini" valor={cab.ufPlaca} opcoes={UFS.map((u) => ({ codigo: u, nome: u }))} onChange={mudar('ufPlaca')} />)}
        {linha('Motorista:', texto('motorista', 'Motorista', 'cheio', { maxLength: 100 }))}
        {linha('Data Saída:', texto('dataSaida', 'Data Saída', 'curto', { type: 'date' }))}
        {linha('Observação:', area('observacao', 'Observação'))}
        {linha('Mensagem da Nota:', area('mensagemNota', 'Mensagem da Nota'))}
      </div>

      <div className="secao-titulo">Adicionar da carteira (o que falta entregar)</div>
      <form className="linha-entrada" onSubmit={(e) => { e.preventDefault(); procurar(); }}>
        <select className="campo medio" aria-label="Empresa do pedido" value={busca.empresa} onChange={(e) => setBusca((b) => ({ ...b, empresa: e.target.value }))}>
          <option value="">Todas as empresas</option>{o.empresas.map((e) => <option key={e.codigo} value={e.codigo}>{e.nome}</option>)}
        </select>
        {filtro('pedido', 'Nº do pedido', 'curto')}{filtro('cliente', 'Cliente', 'medio')}{filtro('obra', 'Obra', 'medio')}
        <button className="btn" type="submit" disabled={indice.carregando || carregando}><SearchIcon /> Pesquisar</button>
      </form>
      {achados !== null && (
        <>
          {achados > PEDIDOS_POR_CARTEIRA && <div className="mensagem">{achados} pedidos com saldo a entregar: aparecem os {PEDIDOS_POR_CARTEIRA} mais novos. Use os filtros para achar os outros.</div>}
          <div className="pedido-rolagem">
            <table className="grade compacta carteira-carga">
              <thead>
                <tr>
                  <th /><th className="num">Pedido</th><th className="num">Item</th><th>Empresa</th><th>Cliente</th><th>Obra</th><th>Fase</th><th>Produto</th>
                  <th className="num">Quantidade</th><th className="num">Entregue</th><th className="num">Em carga</th><th className="num">Falta</th><th className="num">Carregar</th>
                </tr>
              </thead>
              <tbody>
                {carteira.map((l) => {
                  const p = pedidos.get(l.pedido);
                  const marcado = marcados[l.chave] !== undefined;
                  const fase = nomeDaFase(l, nomes['fases-obra']);
                  return (
                    <tr key={l.chave}>
                      <td>
                        <input type="checkbox" aria-label={`Carregar pedido ${p?.numero || l.pedido} item ${l.item}${fase ? ` ${fase}` : ''}`} checked={marcado}
                          onChange={(e) => setMarcados((m) => { const c = { ...m }; if (e.target.checked) c[l.chave] = ''; else delete c[l.chave]; return c; })} />
                      </td>
                      <td className="num">{p?.numero || l.pedido}</td><td className="num">{l.item}</td><td>{nomeEm(nomes.empresas, p?.empresa)}</td><td>{p?.nomeCliente ?? ''}</td><td>{obraDe(l.pedido)}</td>
                      <td>{fase}</td><td>{l.produto} - {produtos.get(l.produto)?.descricao ?? ''}</td>
                      <td className="num">{num(l.quantidade)}</td><td className="num">{num(l.entregue)}</td><td className="num">{num(l.emCarga)}</td><td className="num"><b>{num(l.pendente)}</b></td>
                      <td className="num">
                        {marcado && <input className="campo mini num" inputMode="decimal" aria-label="Carregar" placeholder={paraCampo(l.pendente)} value={marcados[l.chave]} onChange={(e) => setMarcados((m) => ({ ...m, [l.chave]: e.target.value }))} />}
                      </td>
                    </tr>
                  );
                })}
                {!carteira.length && <tr><td colSpan={13} className="vazio">{vazioCarteira}</td></tr>}
              </tbody>
            </table>
          </div>
          <div className="botoes esquerda">
            <button className="btn primario" type="button" disabled={!carteira.some((l) => marcados[l.chave] !== undefined)} onClick={incluir}><LocalShippingOutlinedIcon /> Incluir na carga</button>
          </div>
        </>
      )}

      <div className="secao-titulo">Itens da carga</div>
      <div className="pedido-rolagem">
        <table className="grade compacta">
          <thead>
            <tr><th className="num">Pedido</th><th className="num">Item</th><th>Cliente</th><th>Obra</th><th>Fase</th><th className="num">Cod</th><th>Produto</th><th className="num">Quantidade</th><th /></tr>
          </thead>
          <tbody>
            {itens.map((i) => {
              const p = pedidos.get(i.pedido);
              return (
                <tr key={i.chave}>
                  <td className="num"><Link className="linha-link" to={`/erp/pedidos/${i.pedido}`} target="_blank">{p?.numero || i.pedido}</Link></td>
                  <td className="num">{i.item}</td><td>{p?.nomeCliente ?? ''}</td><td>{obraDe(i.pedido)}</td><td>{nomeDaFase(i, nomes['fases-obra'])}</td>
                  <td className="num">{i.produto}</td><td>{produtos.get(i.produto)?.descricao ?? ''}</td>
                  <td className="num">
                    <input className="campo mini num" inputMode="decimal" aria-label={`Quantidade do pedido ${p?.numero || i.pedido} item ${i.item}`} value={i.quantidade}
                      onChange={(e) => setF((a) => ({ ...a, itens: a.itens.map((z) => (z.chave === i.chave ? { ...z, quantidade: e.target.value } : z)) }))} />
                  </td>
                  <td><button className="btn btn-icone" type="button" aria-label="Tirar da carga" onClick={() => setF((a) => ({ ...a, itens: a.itens.filter((z) => z.chave !== i.chave) }))}><DeleteOutlineIcon /></button></td>
                </tr>
              );
            })}
            {!itens.length && <tr><td colSpan={9} className="vazio">Pesquise a carteira acima e inclua os itens.</td></tr>}
          </tbody>
        </table>
      </div>
      <div className="totais"><span className="total-geral">Quantidade total: <b>{num(total)}</b></span></div>

      {deOutraEmpresa.length > 0 && <div className="mensagem">Pedido de outra empresa na carga: {deOutraEmpresa.join(', ')}. A nota sai pela empresa da expedição ({nomeEm(nomes.empresas, cab.empresa)}).</div>}
      {erro && <div className="mensagem erro">{erro}</div>}
      <div className="botoes">
        <button className="btn primario" type="button" disabled={gravando} onClick={() => void gravar()}>{gravando ? 'Gravando…' : 'Gravar'}</button>
        {x && <button className="btn" type="button" disabled={gravando} title="Voltar à ficha sem gravar" onClick={aoCancelar}>Voltar</button>}
        <button className="btn" type="button" onClick={() => navigate('/erp/expedicoes')}>Consultar</button>
      </div>
    </div>
  );
}
