import { Fragment, useState } from 'react';
import { Link } from 'react-router-dom';
import KeyboardDoubleArrowRightIcon from '@mui/icons-material/KeyboardDoubleArrowRight';
import SearchIcon from '@mui/icons-material/Search';
import { useTituloPagina } from '../../../components/cabecalhoPagina';
import '../erpElevor.css';
import { Linha, Opcoes } from '../estoques/campos';
import { data, EMPRESAS, moeda, num, produtoExemplo } from '../estoques/estoquesExemplo';
import { CLIENTES_PEDIDO, TRANSPORTADORES, VENDEDORES } from '../pedidos/pedidosExemplo';
import {
  AVISO_NOTAS_SAIDA, conferirConfirmacao, controleEntregas, FILTRO_ENTREGAS, itensDaEntrega, linkNota, type FiltroEntregas, type LinhaEntrega,
} from './notasSaidaExemplo';

// /erp/notas/entregas: Controle de Entregas (CL_NotasEntregas do Elevor), como o do ERP do Samuel (web/src/erp/fiscal/Entregas.tsx): filtros na
// ordem do Elevor (o Número junta vários com >>, por Nota ou Pedido), Tipo Não Entregues ou Entregues; a seta abre os itens (do pedido; nota
// sem pedido, os da nota) e as expedições; Confirmar Entrega pede a data/hora e o recebedor. Entregue = entrega confirmada ou pedido todo
// entregue (pelas expedições). Demonstração: a confirmação confere e só avisa. The Manuscript, 03_APLICACAO_WEB/01_ROTAS_E_NAVEGACAO.md#erp.

const NAO_EXISTE = 'Ainda não existe no ERP';
const SO_NOTA = 'A confirmação é por nota (pesquise por Nota); o entregue do pedido vem da expedição';
const agoraLocal = () => { const d = new Date(); d.setMinutes(d.getMinutes() - d.getTimezoneOffset()); return d.toISOString().slice(0, 16); };
const dataHora = (v: string) => (v ? `${data(v.slice(0, 10))} ${v.slice(11, 16)}` : '');

export default function ErpEntregasPage() {
  useTituloPagina('Controle de Entregas');
  const [f, setF] = useState<FiltroEntregas>(FILTRO_ENTREGAS);
  const [aplicado, setAplicado] = useState<FiltroEntregas>(FILTRO_ENTREGAS);
  const [digitado, setDigitado] = useState('');
  const [abertos, setAbertos] = useState<Set<string>>(new Set());
  const [confirmar, setConfirmar] = useState<LinhaEntrega | null>(null);
  const [conf, setConf] = useState({ recebedor: '', dataHora: '' });
  const [erroConf, setErroConf] = useState('');
  const [aviso, setAviso] = useState('');
  const lista = controleEntregas(aplicado);
  const escolher = (k: keyof FiltroEntregas) => (v: string) => setF((x) => ({ ...x, [k]: v }));
  const adicionar = () => { const n = digitado.replace(/\D/g, ''); if (n && !f.numeros.includes(n)) setF((x) => ({ ...x, numeros: [...x.numeros, n] })); setDigitado(''); };
  const pesquisar = () => {
    // número digitado e não adicionado com >> também vale
    const n = digitado.replace(/\D/g, '');
    const novo = n && !f.numeros.includes(n) ? { ...f, numeros: [...f.numeros, n] } : f;
    setDigitado(''); setF(novo); setAplicado(novo); setAbertos(new Set()); setAviso('');
  };
  const abrir = (k: string) => setAbertos((a) => { const c = new Set(a); if (c.has(k)) c.delete(k); else c.add(k); return c; });
  const gravarConfirmacao = () => {
    if (!confirmar?.nota) return;
    const problema = conferirConfirmacao(confirmar.nota, conf.dataHora, agoraLocal());
    if (problema) { setErroConf(problema); return; }
    setConfirmar(null);
    setAviso(`Demonstração: nada foi gravado. No ERP, a entrega da nota ${confirmar.numero} ficaria confirmada em ${dataHora(conf.dataHora || agoraLocal())}${conf.recebedor.trim() ? `, recebida por ${conf.recebedor.trim()}` : ''}.`);
  };
  const botaoConfirmar = (l: LinhaEntrega, classe: string) => (l.nota
    ? <button type="button" className={classe} onClick={() => { setConf({ recebedor: '', dataHora: agoraLocal() }); setErroConf(''); setConfirmar(l); }}>Confirmar Entrega</button>
    : <button type="button" className={classe} disabled title={SO_NOTA}>Confirmar Entrega</button>);
  const situacao = (l: LinhaEntrega, classe = 'link-botao') => (l.entrega
    ? (
      <span title={`Confirmada por ${l.entrega.por}${l.entrega.recebedor ? `; recebido por ${l.entrega.recebedor}` : ''}`}>
        Entregue {dataHora(l.entrega.em)}{l.entrega.recebedor ? ` · ${l.entrega.recebedor}` : ''}{' '}
        <button type="button" className="link-botao" onClick={() => { if (window.confirm(`Desfazer a confirmação de entrega da nota ${l.numero}?`)) setAviso('Demonstração: nada foi desfeito.'); }}>Desfazer</button>
      </span>
    )
    : l.entregueDoc ? <span className="muted" title="Todos os itens do pedido entregues (expedição)">Entregue (pedido)</span> : botaoConfirmar(l, classe));
  const ehNota = aplicado.documento === 'nota';

  return (
    <div className="erp-elevor">
      <div className="erp-aviso">{AVISO_NOTAS_SAIDA}</div>
      <form className="form ficha-elevor entregas-filtros" onSubmit={(e) => { e.preventDefault(); pesquisar(); }}>
        <Linha rotulo="Empresa:">
          <select className="campo medio" aria-label="Empresa" value={f.empresa} onChange={(e) => escolher('empresa')(e.target.value)}>
            <option value="" />{EMPRESAS.map((x) => <option key={x.id} value={x.id}>{x.nome}</option>)}
          </select>
        </Linha>
        <Linha rotulo="Cliente:">
          <input className="campo emissao-cod" inputMode="numeric" aria-label="Código do cliente" title="Código do cliente" value={f.pessoa} onChange={(e) => escolher('pessoa')(e.target.value.replace(/\D/g, ''))} />
          <select className="campo cheio" aria-label="Cliente" value={f.pessoa} onChange={(e) => escolher('pessoa')(e.target.value)}>
            <option value="" />{CLIENTES_PEDIDO.map((p) => <option key={p.codigo} value={p.codigo}>{p.codigo} - {p.nome}</option>)}
          </select>
        </Linha>
        <Linha rotulo="Vendedor:">
          <select className="campo medio" aria-label="Vendedor" value={f.vendedor} onChange={(e) => escolher('vendedor')(e.target.value)}>
            <option value="" />{VENDEDORES.map((v) => <option key={v.nome} value={v.nome}>{v.nome}{v.ativo ? '' : ' (inativo)'}</option>)}
          </select>
        </Linha>
        <Linha rotulo="Número:">
          <input className="campo curto" inputMode="numeric" aria-label="Número" value={digitado} onChange={(e) => setDigitado(e.target.value)} />
          <button type="button" className="btn btn-icone" aria-label="Adicionar Número do Documento" title="Adicionar Número do Documento" onClick={adicionar}><KeyboardDoubleArrowRightIcon /></button>
          <div className="opcoes" role="radiogroup" aria-label="Documento">
            <label className="opcao"><input type="radio" name="documento" checked={f.documento === 'nota'} onChange={() => escolher('documento')('nota')} /> Nota</label>
            <label className="opcao"><input type="radio" name="documento" checked={f.documento === 'pedido'} onChange={() => escolher('documento')('pedido')} /> Pedido</label>
            <label className="opcao" title={NAO_EXISTE}><input type="radio" name="documento" disabled /> Pré-Venda</label>
          </div>
          {f.numeros.map((n) => (
            <span key={n} className="etiqueta">{n} <button type="button" className="link-botao" aria-label={`Tirar ${n}`} onClick={() => setF((x) => ({ ...x, numeros: x.numeros.filter((y) => y !== n) }))}>×</button></span>
          ))}
        </Linha>
        <Linha rotulo="Transportador:">
          <select className="campo cheio" aria-label="Transportador" value={f.transportador} onChange={(e) => escolher('transportador')(e.target.value)}>
            <option value="" />{TRANSPORTADORES.map((t) => <option key={t.codigo} value={t.codigo}>{t.codigo} - {t.nome} - {t.cidade} / {t.uf}</option>)}
          </select>
        </Linha>
        <Linha rotulo="Período:">
          <input type="date" className="campo" aria-label="Período: de" value={f.de} onChange={(e) => escolher('de')(e.target.value)} /> a
          <input type="date" className="campo" aria-label="Período: até" value={f.ate} onChange={(e) => escolher('ate')(e.target.value)} />
        </Linha>
        <Linha rotulo="Tipo:">
          <Opcoes nome="tipo" valor={f.tipo} onChange={escolher('tipo')} opcoes={[{ valor: 'nao_entregues', rotulo: 'Não Entregues' }, { valor: 'entregues', rotulo: 'Entregues' }]} />
        </Linha>
        <div className="botoes">
          <button className="btn primario" type="submit"><SearchIcon /> Pesquisar</button>
          <button className="btn" type="button" onClick={() => window.print()}>Imprimir</button>
        </div>
      </form>

      {aviso && <div className="mensagem">{aviso}</div>}
      <div className="pedido-rolagem">
        <table className="grade compacta entregas-elevor">
          <thead>
            <tr>
              <th className="seta" /><th>Número</th><th>Data</th><th className="num">Cod.</th><th>Cliente</th><th>Vendedor</th><th>{ehNota ? 'Pedido' : 'Notas'}</th>
              <th className="num">Valor</th><th className="num">Qtd. Pedida</th><th className="num">Qtd. Entregue</th><th className="num">Saldo</th>
              <th>Expedições</th><th>Transportador</th><th>Saída</th><th>Chegada</th><th>Entrega</th>
            </tr>
          </thead>
          <tbody>
            {lista.map((l) => {
              const det = abertos.has(l.chave) ? itensDaEntrega(l) : null;
              return (
                <Fragment key={l.chave}>
                  <tr>
                    <td className="seta"><button type="button" className="link-botao" aria-label={l.pedido ? 'Itens Pedido' : 'Itens Nota'} title={l.pedido ? 'Itens Pedido' : 'Itens Nota'} onClick={() => abrir(l.chave)}>{det ? '▼' : '▶'}</button></td>
                    <td>{l.nota ? <Link className="linha-link" to={linkNota(l.nota)}>{l.numero}{l.serie ? `/${l.serie}` : ''}</Link> : <Link className="linha-link" to={`/erp/pedidos/${l.pedido}`}>{l.numero}</Link>}</td>
                    <td>{data(l.data)}</td><td className="num">{l.pessoaCodigo ?? ''}</td><td>{l.pessoa}</td><td>{l.vendedor}</td>
                    <td>{l.nota ? (l.pedido ? <Link className="linha-link" to={`/erp/pedidos/${l.pedido}`}>{l.pedido}</Link> : <span className="muted">sem pedido</span>) : l.notas}</td>
                    <td className="num">{moeda(l.valor)}</td><td className="num">{num(l.quantidade)}</td><td className="num">{num(l.entregue)}</td><td className="num">{num(l.saldo)}</td>
                    <td>{l.expedicoes}</td><td>{l.transportador}</td><td>{data(l.saida)}</td><td>{data(l.chegada)}</td>
                    <td className="entregas-situacao">{situacao(l)}</td>
                  </tr>
                  {det && (
                    <tr className="linha-detalhe">
                      <td />
                      <td colSpan={15}>
                        <div className="secao-titulo">{l.pedido ? 'Itens Pedido' : 'Itens Nota'}</div>
                        <table className="grade compacta">
                          <thead><tr><th className="num">Item</th><th>Produto</th><th>UN</th><th className="num">Quantidade</th><th className="num">Entregue</th><th className="num">Saldo</th></tr></thead>
                          <tbody>
                            {det.itens.map((i) => (
                              <tr key={i.item}>
                                <td className="num">{i.item}</td><td>{i.produto} - {produtoExemplo(i.produto)?.descricao}</td><td>{produtoExemplo(i.produto)?.unidade}</td>
                                <td className="num">{num(i.quantidade)}</td><td className="num">{num(i.entregue)}</td><td className="num">{num(i.saldo)}</td>
                              </tr>
                            ))}
                          </tbody>
                        </table>
                        {det.expedicoes.length > 0 && (
                          <p className="small">Expedições: {det.expedicoes.map((x, k) => (
                            <Fragment key={x.numero}>{k > 0 && ' · '}<Link className="linha-link" to={`/erp/expedicoes/${x.numero}`}>{x.numero}</Link>
                              {' '}({x.status === 'aberta' ? 'aberta' : `saída ${data(x.dataSaida) || '—'}${x.dataChegada ? `, chegada ${data(x.dataChegada)}` : ''}`}{x.placa ? ` · ${x.placa}` : ''})</Fragment>
                          ))}</p>
                        )}
                        <div className="linha-entrada">
                          <label>Quantidade: <input className="campo mini" disabled title={NAO_EXISTE} /></label>
                          <label>Código de Barras: <input className="campo curto" disabled title={NAO_EXISTE} /></label>
                          {situacao(l, 'btn')}
                        </div>
                      </td>
                    </tr>
                  )}
                </Fragment>
              );
            })}
            {!lista.length && <tr><td colSpan={16} className="vazio">{ehNota ? 'Nenhuma nota de saída.' : 'Nenhum pedido.'}</td></tr>}
          </tbody>
        </table>
      </div>

      {confirmar && (
        <div className="modal-fundo" onClick={() => setConfirmar(null)}>
          <div className="modal" role="dialog" aria-label="Confirmar Entrega" onClick={(e) => e.stopPropagation()}>
            <h3>Confirmar Entrega — Nota {confirmar.numero}{confirmar.serie ? `/${confirmar.serie}` : ''}</h3>
            <p className="small">{confirmar.pessoa}{confirmar.pedido ? ` · Pedido ${confirmar.pedido}` : ''}</p>
            <div className="form-linha"><div className="form-rotulo">Entregue em:</div>
              <div className="form-controle"><input className="campo" type="datetime-local" aria-label="Entregue em" value={conf.dataHora} max={agoraLocal()} onChange={(e) => setConf((x) => ({ ...x, dataHora: e.target.value }))} /></div>
            </div>
            <div className="form-linha"><div className="form-rotulo">Recebedor:</div>
              <div className="form-controle"><input className="campo cheio" maxLength={120} autoFocus aria-label="Recebedor" placeholder="quem recebeu (opcional)" value={conf.recebedor} onChange={(e) => setConf((x) => ({ ...x, recebedor: e.target.value }))} /></div>
            </div>
            <p className="muted small">Grava a data/hora, o seu usuário e o recebedor na nota. O entregue do pedido não muda (vem da expedição).</p>
            {erroConf && <div className="mensagem erro">{erroConf}</div>}
            <div className="botoes">
              <button type="button" className="btn primario" onClick={gravarConfirmacao}>Confirmar Entrega</button>
              <button type="button" className="btn" onClick={() => setConfirmar(null)}>Fechar</button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
