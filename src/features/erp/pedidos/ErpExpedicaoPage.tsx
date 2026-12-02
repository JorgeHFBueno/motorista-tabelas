import { useState, type ReactNode } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import DeleteOutlineIcon from '@mui/icons-material/DeleteOutline';
import LocalShippingOutlinedIcon from '@mui/icons-material/LocalShippingOutlined';
import SearchIcon from '@mui/icons-material/Search';
import { useTituloPagina } from '../../../components/cabecalhoPagina';
import '../erpElevor.css';
import { data, hoje, num } from '../estoques/estoquesExemplo';
import { expedicaoExemplo, type ExpedicaoExemplo } from './expedicoesDados';
import {
  AVISO_EXPEDICOES, conferirChegada, conferirExpedicao, linhasDaExpedicao, pendentesParaCarga, proximoNumeroExpedicao, TIPOS_FRETE, type LinhaCarteira,
} from './expedicoesExemplo';
import { EMPRESAS_PEDIDO, lerValor, TRANSPORTADORES } from './pedidosExemplo';

// /erp/expedicoes/:numero (e /erp/expedicoes/nova): Lançamento de Expedição (CD_Expedicao do Elevor), como o do ERP do Samuel
// (web/src/erp/expedicao/Expedicao.tsx): Número, Status, Empresa, Data e Data Fechamento; Dados Transporte (Tipo de Frete,
// Transportador, Placa e UF, Data Saída, Data Chegada) e Observação; "Adicionar da carteira" (o que falta entregar dos pedidos de
// venda, por fase quando o item tem fases) e os itens da carga com o peso estimado. Gravar e Finalizar conferem como o ERP e só
// avisam; Gravar chegada, Reabrir e Excluir também só avisam. The Manuscript, 03_APLICACAO_WEB/01_ROTAS_E_NAVEGACAO.md#erp.

type ItemCarga = LinhaCarteira & { carga: string };
const n = (s: string) => { const v = lerValor(s); return Number.isFinite(v) ? v : 0; };
const tela = (v: number) => String(v).replace('.', ',');

function Ficha({ expedicao: x }: { expedicao: ExpedicaoExemplo | null }) {
  const navigate = useNavigate();
  const nova = !x;
  useTituloPagina(nova ? 'Nova Expedição' : `Expedição ${x.numero}`);
  const [cab, setCab] = useState({
    empresa: String(x?.empresa ?? EMPRESAS_PEDIDO[0].id), data: x?.data ?? hoje(), tipoFrete: x?.tipoFrete ?? '', transportador: x?.transportador ? String(x.transportador) : '',
    placa: x?.placa ?? '', ufPlaca: x?.ufPlaca ?? '', observacao: x?.observacao ?? '',
  });
  const [itens, setItens] = useState<ItemCarga[]>(() => (x ? linhasDaExpedicao(x).map((l) => ({ ...l, carga: tela(l.carga) })) : []));
  const [busca, setBusca] = useState({ pedido: '', cliente: '', obra: '' });
  const [pendentes, setPendentes] = useState<LinhaCarteira[] | null>(null);
  const [marcados, setMarcados] = useState<Record<string, string>>({});
  const [chegada, setChegada] = useState(x?.dataChegada ?? '');
  const [erro, setErro] = useState('');
  const [aviso, setAviso] = useState('');
  const editavel = nova || x.status === 'aberta';
  const ro = !editavel;
  const set = (k: keyof typeof cab) => (e: { target: { value: string } }) => setCab((c) => ({ ...c, [k]: e.target.value }));
  const avisar = (t: string) => { setErro(''); setAviso(t); };
  const falhar = (t: string) => { setAviso(''); setErro(t); };
  const conferir = () => conferirExpedicao(cab.empresa, itens.map((i) => ({ pedido: i.pedido, item: i.item, fase: i.fase, quantidade: i.carga })), x?.numero);

  const pesquisar = () => {
    // com itens, só a empresa da carga; sem itens, todas (a carga fica com a empresa do primeiro item incluído)
    const l = pendentesParaCarga({ ...busca, empresa: itens.length ? Number(cab.empresa) : undefined }, x?.numero);
    setPendentes(l.filter((p) => !itens.some((i) => i.chave === p.chave)));
    setMarcados({});
  };
  const incluir = () => {
    const escolhidos = (pendentes ?? []).filter((p) => marcados[p.chave] !== undefined);
    const empresa = itens.length ? Number(cab.empresa) : escolhidos[0]?.empresa;
    if (escolhidos.some((p) => p.empresa !== empresa)) { falhar('Uma carga é de uma empresa só: escolha itens de pedidos da mesma empresa.'); return; }
    setErro('');
    if (!itens.length && empresa) setCab((c) => ({ ...c, empresa: String(empresa) }));
    setItens((l) => [...l, ...escolhidos.map((p) => ({ ...p, carga: marcados[p.chave] || tela(p.pendente) }))]);
    setPendentes(null);
  };
  const gravar = () => {
    const problema = conferir();
    if (problema) { falhar(problema); return; }
    avisar(nova ? `Demonstração: nada foi gravado. No ERP, a expedição seria gravada com o número ${proximoNumeroExpedicao()}.`
      : `Demonstração: nada foi gravado. No ERP, a expedição ${x.numero} seria gravada.`);
  };
  const finalizar = () => {
    const problema = conferir();
    if (problema) { falhar(problema); return; }
    const saida = window.prompt('Data de saída da carga (AAAA-MM-DD):', hoje());
    if (!saida) return;
    avisar(`Demonstração: nada foi finalizado. No ERP, a expedição sairia em ${data(saida)}: o entregue entraria nos pedidos e o estoque teria a saída.`);
  };
  const gravarChegada = () => {
    const problema = conferirChegada(x?.dataSaida ?? '', chegada);
    if (problema) { falhar(problema); return; }
    avisar(chegada ? 'Demonstração: nada foi gravado. No ERP, a data de chegada tiraria a carga de "Notas em Trânsito".' : 'Demonstração: nada foi gravado. No ERP, a data de chegada seria apagada.');
  };
  const reabrir = () => {
    if (window.confirm('Reabrir a expedição? O entregue dos pedidos e a saída do estoque serão desfeitos.')) avisar('Demonstração: nada foi reaberto.');
  };
  const excluir = () => { if (x && window.confirm(`Excluir a expedição ${x.numero}?`)) avisar('Demonstração: nada foi excluído.'); };

  const linha = (rotulo: string, campo: ReactNode) => <div className="form-linha"><div className="form-rotulo">{rotulo}</div><div className="form-controle">{campo}</div></div>;
  const dupla = (r1: string, c1: ReactNode, r2: string, c2: ReactNode) => (
    <div className="form-linha dupla"><div className="form-rotulo">{r1}</div><div className="form-controle">{c1}</div><div className="form-rotulo">{r2}</div><div className="form-controle">{c2}</div></div>
  );
  const total = itens.reduce((s, i) => s + n(i.carga), 0);
  const peso = itens.reduce((s, i) => s + n(i.carga) * i.peso, 0);

  return (
    <div className="erp-elevor">
      <div className="erp-aviso">{AVISO_EXPEDICOES}</div>
      <div className="form ficha-elevor ficha-expedicao">
        {dupla('Número:', <input className="campo curto" aria-label="Número" value={nova ? '(ao gravar)' : x.numero} readOnly />,
          'Status:', <input className="campo curto destaque" aria-label="Status" value={nova || x.status === 'aberta' ? 'Aberto' : 'Finalizado'} readOnly />)}
        {linha('Empresa:', (
          <select className="campo cheio" aria-label="Empresa" value={cab.empresa} onChange={set('empresa')} disabled={ro || itens.length > 0}>
            {EMPRESAS_PEDIDO.map((e) => <option key={e.id} value={e.id}>{e.nome}</option>)}
          </select>
        ))}
        {dupla('Data:', <input type="date" className="campo curto" aria-label="Data" value={cab.data} onChange={set('data')} disabled={ro} />,
          'Data Fechamento:', <span>{nova ? '' : data(x.dataFechamento)}</span>)}

        <div className="secao-titulo">Dados Transporte</div>
        {linha('Tipo de Frete:', (
          <select className="campo cheio" aria-label="Tipo de Frete" value={cab.tipoFrete} onChange={set('tipoFrete')} disabled={ro}>
            <option value="" />{TIPOS_FRETE.map(([k, r]) => <option key={k} value={k}>{r}</option>)}
          </select>
        ))}
        {linha('Transportador:', (
          <select className="campo cheio" aria-label="Transportador" value={cab.transportador} onChange={set('transportador')} disabled={ro}>
            <option value="" />{TRANSPORTADORES.map((t) => <option key={t.codigo} value={t.codigo}>{t.nome}</option>)}
          </select>
        ))}
        {dupla('Placa:', <input className="campo curto" aria-label="Placa" value={cab.placa} onChange={set('placa')} disabled={ro} maxLength={10} style={{ textTransform: 'uppercase' }} />,
          'UF:', <input className="campo mini" aria-label="UF" value={cab.ufPlaca} onChange={set('ufPlaca')} disabled={ro} maxLength={2} style={{ textTransform: 'uppercase' }} />)}
        {!nova && linha('Data Saída:', <input className="campo curto" aria-label="Data Saída" value={data(x.dataSaida)} readOnly />)}
        {!nova && linha('Data Chegada:', x.status === 'finalizada' ? (
          <>
            <input type="date" className="campo curto" aria-label="Data Chegada" value={chegada} onChange={(e) => setChegada(e.target.value)} />
            <button type="button" className="btn" disabled={chegada === x.dataChegada} onClick={gravarChegada}>Gravar chegada</button>
          </>
        ) : <input className="campo curto" aria-label="Data Chegada" value="" readOnly title="A chegada é gravada depois de finalizar a expedição." />)}
        {linha('Observação:', <textarea className="campo cheio area" rows={3} aria-label="Observação" value={cab.observacao} onChange={set('observacao')} disabled={ro} />)}
      </div>

      {editavel && (
        <>
          <div className="secao-titulo">Adicionar da carteira (o que falta entregar)</div>
          <div className="linha-entrada">
            <input className="campo curto" placeholder="Nº do pedido" aria-label="Nº do pedido" value={busca.pedido} onChange={(e) => setBusca((b) => ({ ...b, pedido: e.target.value }))} />
            <input className="campo medio" placeholder="Cliente" aria-label="Cliente" value={busca.cliente} onChange={(e) => setBusca((b) => ({ ...b, cliente: e.target.value }))} />
            <input className="campo medio" placeholder="Obra" aria-label="Obra" value={busca.obra} onChange={(e) => setBusca((b) => ({ ...b, obra: e.target.value }))} />
            <button className="btn" type="button" onClick={pesquisar}><SearchIcon /> Pesquisar</button>
          </div>
          {pendentes && (
            <>
              <div className="pedido-rolagem">
                <table className="grade compacta carteira-carga">
                  <thead>
                    <tr>
                      <th /><th className="num">Pedido</th><th className="num">Item</th><th>Empresa</th><th>Cliente</th><th>Obra</th><th>Fase</th><th>Produto</th>
                      <th className="num">Pedido</th><th className="num">Entregue</th><th className="num">Em carga</th><th className="num">Falta</th><th className="num">Carregar</th>
                    </tr>
                  </thead>
                  <tbody>
                    {pendentes.map((p) => {
                      const marcado = marcados[p.chave] !== undefined;
                      return (
                        <tr key={p.chave}>
                          <td>
                            <input type="checkbox" aria-label={`Carregar pedido ${p.pedido} item ${p.item}${p.faseNome ? ` ${p.faseNome}` : ''}`} checked={marcado}
                              onChange={(e) => setMarcados((m) => { const c = { ...m }; if (e.target.checked) c[p.chave] = ''; else delete c[p.chave]; return c; })} />
                          </td>
                          <td className="num">{p.pedido}</td><td className="num">{p.item}</td><td>{EMPRESAS_PEDIDO.find((e) => e.id === p.empresa)?.nome ?? ''}</td>
                          <td>{p.cliente}</td><td>{p.obra}</td><td>{p.faseNome}</td><td>{p.produto} - {p.descricao}</td>
                          <td className="num">{num(p.quantidade)}</td><td className="num">{num(p.entregue)}</td><td className="num">{num(p.emCarga)}</td>
                          <td className="num"><b>{num(p.pendente)}</b></td>
                          <td className="num">
                            {marcado && <input className="campo mini num" aria-label="Carregar" placeholder={tela(p.pendente)} value={marcados[p.chave]} onChange={(e) => setMarcados((m) => ({ ...m, [p.chave]: e.target.value }))} />}
                          </td>
                        </tr>
                      );
                    })}
                    {!pendentes.length && <tr><td colSpan={13} className="vazio">Nada a entregar com esses filtros.</td></tr>}
                  </tbody>
                </table>
              </div>
              <div className="botoes esquerda">
                <button className="btn primario" type="button" disabled={!Object.keys(marcados).length} onClick={incluir}><LocalShippingOutlinedIcon /> Incluir na carga</button>
              </div>
            </>
          )}
        </>
      )}

      <div className="secao-titulo">Itens da carga</div>
      <div className="pedido-rolagem">
        <table className="grade compacta">
          <thead>
            <tr>
              <th className="num">Pedido</th><th className="num">Item</th><th>Cliente</th><th>Obra</th><th>Fase</th><th className="num">Cod</th><th>Produto</th>
              <th className="num">Quantidade</th>{editavel && <th />}
            </tr>
          </thead>
          <tbody>
            {itens.map((i) => (
              <tr key={i.chave}>
                <td className="num"><Link className="linha-link" to={`/erp/pedidos/${i.pedido}`}>{i.pedido}</Link></td>
                <td className="num">{i.item}</td><td>{i.cliente}</td><td>{i.obra}</td><td>{i.faseNome}</td>
                <td className="num">{i.produto}</td>
                <td><Link className="linha-link" to={`/erp/produtos/${i.produto}`}>{i.descricao}</Link></td>
                <td className="num">
                  {editavel ? <input className="campo mini num" aria-label={`Quantidade do pedido ${i.pedido} item ${i.item}`} value={i.carga}
                    onChange={(e) => setItens((l) => l.map((z) => (z.chave === i.chave ? { ...z, carga: e.target.value } : z)))} /> : num(n(i.carga))}
                </td>
                {editavel && (
                  <td><button className="btn btn-icone" type="button" aria-label="Tirar da carga" onClick={() => setItens((l) => l.filter((z) => z.chave !== i.chave))}><DeleteOutlineIcon /></button></td>
                )}
              </tr>
            ))}
            {!itens.length && <tr><td colSpan={9} className="vazio">{editavel ? 'Pesquise a carteira acima e inclua os itens.' : 'Carga sem itens.'}</td></tr>}
          </tbody>
        </table>
      </div>
      <div className="totais"><span>Peso estimado: <b>{peso ? `${num(Math.round(peso))} kg` : '—'}</b></span><span className="total-geral">Quantidade total: <b>{num(total)}</b></span></div>

      {erro && <div className="mensagem erro">{erro}</div>}
      {aviso && <div className="mensagem">{aviso}</div>}
      <div className="botoes">
        <button className="btn primario" type="button" disabled={!editavel} onClick={gravar}>Gravar</button>
        <button className="btn" type="button" onClick={() => navigate('/erp/expedicoes/nova')}>Novo</button>
        {!nova && x.status === 'aberta' && <button className="btn" type="button" disabled={!itens.length} onClick={finalizar}>Finalizar</button>}
        {!nova && x.status === 'finalizada' && <button className="btn" type="button" onClick={reabrir}>Reabrir</button>}
        {!nova && <button className="btn" type="button" disabled={!editavel} onClick={excluir}>Excluir</button>}
        <button className="btn" type="button" onClick={() => navigate('/erp/expedicoes')}>Consultar</button>
      </div>
    </div>
  );
}

export default function ErpExpedicaoPage() {
  const { numero = 'nova' } = useParams();
  const navigate = useNavigate();
  const x = numero === 'nova' ? null : expedicaoExemplo(numero);
  if (numero !== 'nova' && !x) {
    return (
      <div className="erp-elevor">
        <div className="mensagem">Expedição não encontrada.</div>
        <div className="botoes"><button className="btn" type="button" onClick={() => navigate('/erp/expedicoes')}>Consultar</button></div>
      </div>
    );
  }
  // key: trocar de expedição (ou Novo) recomeça a ficha.
  return <Ficha key={numero} expedicao={x} />;
}
