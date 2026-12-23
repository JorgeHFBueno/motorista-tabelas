import { useMemo, useState, type ReactNode } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { useTituloPagina } from '../../../components/cabecalhoPagina';
import '../erpElevor.css';
import { mensagemDoErro, useCatalogos } from '../cadastros/catalogosErp';
import { data, num } from '../estoques/estoquesExemplo';
import { AVISO_GRAVA, useDocumentoErp, useIndiceErp, usePessoasPorCodigo, useProdutosPorCodigo } from '../leituraErp';
import { FRETES_NFE, linkDaNota } from '../notas/notasRegras';
import { excluirExpedicao, finalizarExpedicao, gravarChegada, reabrirExpedicao } from './expedicaoGravacao';
import FormExpedicao from './FormExpedicao';
import { nomeDaFase, nomeEm, nomesDoCatalogo, STATUS_EXPEDICAO, totalDaCarga, type EntradaPedido, type ExpedicaoErp } from './pedidosErp';

// /erp/expedicoes/:numero: a carga (CD_Expedicao do Elevor) com dados reais (erp-expedicoes; 2026-12-23): o cabeçalho, os Dados
// Transporte e os itens, com o pedido, a fase da obra e a nota. Alterar, Finalizar (o entregue entra nos pedidos), Reabrir, a saída e a
// chegada e Excluir gravam pelas Functions; o estoque só mexe na nota. Lê a carga, os índices de pedidos, pessoas e produtos (7) e 4 catálogos. O
// peso estimado saiu: o peso do produto não está no índice. The Manuscript, 01_FIRESTORE/COLECOES/erp-comercial.md.

const CATALOGOS = ['empresas', 'vendedores', 'subcentros-custo', 'fases-obra'];

const linha = (rotulo: string, campo: ReactNode) => <div className="form-linha"><div className="form-rotulo">{rotulo}</div><div className="form-controle">{campo}</div></div>;
const dupla = (r1: string, c1: ReactNode, r2: string, c2: ReactNode) => (
  <div className="form-linha dupla"><div className="form-rotulo">{r1}</div><div className="form-controle">{c1}</div><div className="form-rotulo">{r2}</div><div className="form-controle">{c2}</div></div>
);
const lido = (rotulo: string, valor: string | undefined, classe = 'cheio') => <input className={`campo ${classe}`} aria-label={rotulo} value={valor ?? ''} readOnly />;

function Ficha({ x, mensagem, setMensagem, aoAlterar }: { x: ExpedicaoErp; mensagem: string; setMensagem: (t: string) => void; aoAlterar: () => void }) {
  const navigate = useNavigate();
  useTituloPagina(`Expedição ${x.codigo}`);
  const { itens: indicePedidos } = useIndiceErp<EntradaPedido>('pedidos');
  const { pessoas } = usePessoasPorCodigo();
  const { produtos } = useProdutosPorCodigo();
  const cat = useCatalogos(CATALOGOS);
  const nomes = useMemo(() => Object.fromEntries(CATALOGOS.map((c) => [c, nomesDoCatalogo(cat[c])])), [cat]);
  const pedidos = useMemo(() => new Map(indicePedidos.map((p) => [p.codigo, p])), [indicePedidos]);
  const itens = x.itens ?? [];
  const finalizada = x.status === 'finalizada';
  const [viagem, setViagem] = useState({ dataSaida: x.dataSaida ?? '', dataChegada: x.dataChegada ?? '', horaChegada: x.horaChegada ?? '' });
  const [problema, setProblema] = useState('');
  const [ocupado, setOcupado] = useState(false);
  const fazer = async (acao: () => Promise<string>) => {
    setProblema(''); setMensagem(''); setOcupado(true);
    try { setMensagem(await acao()); } catch (e) { setProblema(mensagemDoErro(e)); } finally { setOcupado(false); }
  };
  const finalizar = () => {
    if (window.confirm(`Finalizar a expedição ${x.codigo}? O entregue entra nos pedidos.`)) void fazer(async () => { await finalizarExpedicao(x.codigo); return 'Expedição finalizada: o entregue entrou nos pedidos.'; });
  };
  const reabrir = () => {
    if (window.confirm(`Reabrir a expedição ${x.codigo}? O entregue sai dos pedidos, e a chegada é apagada.`)) void fazer(async () => {
      await reabrirExpedicao(x.codigo); setViagem((v) => ({ ...v, dataChegada: '', horaChegada: '' })); return 'Expedição reaberta: o entregue saiu dos pedidos.';
    });
  };
  const excluir = () => {
    if (window.confirm(`Excluir a expedição ${x.codigo}? Isso não pode ser desfeito.`)) void fazer(async () => { await excluirExpedicao(x.codigo); navigate('/erp/expedicoes'); return ''; });
  };
  const mudarViagem = (k: keyof typeof viagem) => (e: { target: { value: string } }) => setViagem((v) => ({ ...v, [k]: e.target.value }));
  const mudou = (Object.keys(viagem) as Array<keyof typeof viagem>).some((k) => viagem[k] !== (x[k] ?? ''));

  return (
    <div className="erp-elevor">
      <div className="erp-aviso">{AVISO_GRAVA}</div>
      <div className="form ficha-elevor ficha-expedicao">
        {dupla('Número:', lido('Número', x.codigo, 'curto'), 'Status:', lido('Status', STATUS_EXPEDICAO[x.status], 'curto destaque'))}
        {linha('Empresa:', lido('Empresa', nomeEm(nomes.empresas, x.empresa)))}
        {dupla('Data:', lido('Data', data(x.data), 'curto'), 'Data Fechamento:', lido('Data Fechamento', data(x.dataFechamento), 'curto'))}
        {x.funcionario && linha('Funcionário:', lido('Funcionário', nomeEm(nomes.vendedores, x.funcionario)))}
        {x.identificacao && linha('Identificação:', lido('Identificação', x.identificacao))}

        <div className="secao-titulo">Dados Transporte</div>
        {linha('Tipo de Frete:', lido('Tipo de Frete', FRETES_NFE[x.modalidadeFrete ?? ''] ?? x.modalidadeFrete))}
        {linha('Transportador:', lido('Transportador', x.transportador ? pessoas.get(x.transportador)?.nome ?? x.transportador : ''))}
        {dupla('Placa:', lido('Placa', x.placa, 'curto'), 'UF:', lido('UF', x.ufPlaca, 'mini'))}
        {x.motorista && linha('Motorista:', lido('Motorista', x.motorista))}
        {finalizada ? (
          <>
            {linha('Data Saída:', <input type="date" className="campo curto" aria-label="Data Saída" value={viagem.dataSaida} onChange={mudarViagem('dataSaida')} />)}
            {linha('Data Chegada:', (
              <>
                <input type="date" className="campo curto" aria-label="Data Chegada" value={viagem.dataChegada} onChange={mudarViagem('dataChegada')} />
                <input type="time" className="campo curto" aria-label="Hora Chegada" value={viagem.horaChegada} onChange={mudarViagem('horaChegada')} />
                <button data-grava type="button" className="btn" disabled={ocupado || !mudou} title="Com a saída e sem a chegada, a carga aparece em Notas em Trânsito"
                  onClick={() => void fazer(async () => { await gravarChegada(x.codigo, viagem); return 'Saída e chegada gravadas.'; })}>Gravar saída e chegada</button>
              </>
            ))}
          </>
        ) : linha('Data Saída:', lido('Data Saída', data(x.dataSaida), 'curto'))}
        {linha('Observação:', <textarea className="campo cheio area" rows={3} aria-label="Observação" value={x.observacao ?? ''} readOnly />)}
        {x.mensagemNota && linha('Mensagem da Nota:', <textarea className="campo cheio area" rows={3} aria-label="Mensagem da Nota" value={x.mensagemNota} readOnly />)}
      </div>

      <div className="secao-titulo">Itens da carga</div>
      <div className="pedido-rolagem">
        <table className="grade compacta">
          <thead>
            <tr>
              <th className="num">Pedido</th><th className="num">Item</th><th>Cliente</th><th title="O subcentro de custo do pedido">Obra</th><th>Fase</th><th className="num">Cod</th><th>Produto</th>
              <th className="num" title="O código da nota">Nota (cód.)</th><th className="num">Quantidade</th>
            </tr>
          </thead>
          <tbody>
            {itens.map((i, k) => {
              const p = pedidos.get(i.pedido);
              return (
                <tr key={k}>
                  <td className="num"><Link className="linha-link" to={`/erp/pedidos/${i.pedido}`}>{p?.numero || i.pedido}</Link></td>
                  <td className="num">{i.item}</td><td>{p?.nomeCliente ?? ''}</td><td>{nomeEm(nomes['subcentros-custo'], p?.subcentro)}</td><td>{nomeDaFase(i, nomes['fases-obra'])}</td>
                  <td className="num">{i.produto}</td>
                  <td><Link className="linha-link" to={`/erp/produtos/${i.produto}`}>{produtos.get(i.produto)?.descricao ?? i.produto}</Link></td>
                  <td className="num">{i.nota && <Link className="linha-link" to={linkDaNota(i.nota)}>{i.nota}</Link>}</td>
                  <td className="num">{num(i.quantidade)}</td>
                </tr>
              );
            })}
            {!itens.length && <tr><td colSpan={9} className="vazio">Carga sem itens.</td></tr>}
          </tbody>
        </table>
      </div>
      <div className="totais"><span className="total-geral">Quantidade total: <b>{num(totalDaCarga(x))}</b></span></div>

      {mensagem && <div className="mensagem">{mensagem}</div>}
      {problema && <div className="mensagem erro">{problema}</div>}
      <div className="botoes">
        {!finalizada && <button data-grava className="btn primario" type="button" disabled={ocupado} onClick={aoAlterar}>Alterar</button>}
        <button data-grava className="btn" type="button" onClick={() => navigate('/erp/expedicoes/nova')}>Novo</button>
        {finalizada ? <button data-grava className="btn" type="button" disabled={ocupado} onClick={reabrir}>Reabrir</button> : <button data-grava className="btn" type="button" disabled={ocupado} onClick={finalizar}>Finalizar</button>}
        {!finalizada && <button data-grava className="btn" type="button" disabled={ocupado} onClick={excluir}>Excluir</button>}
        {itens.some((i) => !i.nota) && <button data-grava className="btn" type="button" title="Uma nota com os itens da carga que ainda não têm" onClick={() => navigate(`/erp/notas/emissao?expedicao=${x.codigo}`)}>Emitir nota</button>}
        <button className="btn" type="button" onClick={() => navigate('/erp/expedicoes')}>Consultar</button>
      </div>
    </div>
  );
}

export default function ErpExpedicaoFicha({ codigo }: { codigo: string }) {
  const navigate = useNavigate();
  const { dado, carregando, erro } = useDocumentoErp<ExpedicaoErp>('erp-expedicoes', codigo);
  const [editando, setEditando] = useState(false);
  const [mensagem, setMensagem] = useState('');
  if (dado && editando) return <FormExpedicao expedicao={dado} aoGravar={() => { setEditando(false); setMensagem('Expedição gravada.'); }} aoCancelar={() => setEditando(false)} />;
  if (dado) return <Ficha x={dado} mensagem={mensagem} setMensagem={setMensagem} aoAlterar={() => { setMensagem(''); setEditando(true); }} />;
  return (
    <div className="erp-elevor">
      <div className={`mensagem${erro ? ' erro' : ''}`}>{erro || (carregando ? 'Carregando…' : 'Expedição não encontrada.')}</div>
      {!carregando && <div className="botoes"><button className="btn" type="button" onClick={() => navigate('/erp/expedicoes')}>Consultar</button></div>}
    </div>
  );
}
