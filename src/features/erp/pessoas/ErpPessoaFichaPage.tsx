import { useMemo, useState, type ReactNode } from 'react';
import { useLocation, useNavigate, useParams } from 'react-router-dom';
import { formatarDocumento, normalizarDocumento } from '../../portal-cliente/portalDominio';
import '../erpElevor.css';
import { LinhaFicha } from '../FichaCampos';
import { montar, type Campo } from '../camposFicha';
import { lerCampos } from '../cadastros/cadastroSimples';
import { mensagemDoErro } from '../cadastros/catalogosErp';
import { data } from '../estoques/estoquesExemplo';
import { useAcessoErp } from '../useAcessoErp';
import { UFS } from './pessoasExemplo';
import { gravarPessoa, revelarContas, revelarDado, useCidades, usePessoaErp, type Cidade } from './pessoasErp';
import {
  ATIVIDADES_FISCAIS, AVISO_PESSOAS, CONTA_VAZIA, CONTAS_INICIAIS, contasDaFicha, CONTRIBUINTE_ICMS, informado, opcaoCidade, pessoaDaFicha, R, sensiveisDaFicha,
  SENSIVEIS_INICIAIS, valoresDaPessoa, type CampoSensivel, type ContaPessoa, type EstadoContas, type EstadoSensivel, type PessoaErp,
} from './pessoasRegras';

// /erp/pessoas/:codigo e /erp/pessoas/novo: Cadastro de Clientes e Fornecedores com dados reais (2026-12-08), nas abas que o ERP
// guarda: Principal (identificação, documento, papéis e dados fiscais), Endereço (cidade escolhida pela UF), Contatos (telefones e
// e-mails), Veículos e Outros (vendedor, empresa padrão e observação). Gravar vai para a Function erpPessoaGravar; a pessoa nova
// recebe o código ao gravar. Telefones, e-mails e veículos ainda não se editam aqui (a gravação os mantém). RG e nascimento (só pessoa
// física; 2026-12-10) ficam cifrados: a ficha mostra só "informado"; Mostrar pede o valor à Function erpPessoaRevelar (quem viu fica
// registrado) e Alterar libera o campo; só o que foi mexido vai na gravação. A aba Dados Bancários (física ou jurídica) faz o mesmo com
// a lista de contas da pessoa (chave PIX, banco, agência e conta). Os demais dados pessoais do Elevor ficaram fora do ERP.
// The Manuscript, 01_FIRESTORE/COLECOES/erp-pessoas.md.

const t = (rotulo: string, extra: Partial<Campo> = {}): Campo => ({ rotulo, largura: 'medio', ...extra });
const cx = (rotulo: string, extra: Partial<Campo> = {}): Campo => ({ rotulo, tipo: 'caixa', ...extra });

const CAMPOS: Record<string, Campo[]> = {
  Principal: [
    t(R.nome, { largura: 'cheio' }), t(R.fantasia, { largura: 'cheio' }), { rotulo: R.documento, especial: 'documento' },
    cx(R.cliente, { secao: 'Tipo' }), cx(R.fornecedor, { junto: true }), cx(R.transportador), cx(R.ativo, { junto: true }),
    t(R.ie, { secao: 'Dados fiscais' }), t(R.im, { junto: true }),
    { rotulo: R.contribuinte, tipo: 'opcoes', opcoes: Object.values(CONTRIBUINTE_ICMS), largura: 'medio' },
    { rotulo: R.atividade, tipo: 'opcoes', opcoes: Object.values(ATIVIDADES_FISCAIS), largura: 'medio', junto: true },
    t(R.simples, { largura: 'curto', ajuda: 'O código do Elevor (1 a 4).' }), t(R.rural, { largura: 'curto', junto: true, ajuda: 'O indicativo de aquisição de produção rural do Elevor.' }),
    { rotulo: R.cnae, tipo: 'longo', ajuda: 'Como veio do Elevor.' }, cx(R.cbsibs), cx(R.naoTransmitir, { junto: true }),
  ],
  Endereço: [
    t(R.cep, { largura: 'curto' }), t(R.endereco, { largura: 'cheio' }), t(R.numero, { largura: 'curto' }), t(R.complemento, { junto: true }),
    t(R.bairro), { rotulo: R.cidade, especial: 'cidade' }, t(R.referencia, { largura: 'cheio' }),
  ],
  Outros: [t(R.vendedor, { largura: 'curto', ajuda: 'O código do vendedor (o cadastro de vendedores ainda é demonstração).' }),
    t(R.empresa, { largura: 'curto', junto: true, ajuda: 'O código da empresa.' }), { rotulo: R.observacao, tipo: 'longo' }],
};
const ABAS = ['Principal', 'Endereço', 'Contatos', 'Veículos', 'Dados Bancários', 'Outros'];
/** As colunas da grade de contas: o campo, o título e a largura do campo (px). */
const COLUNAS_CONTA: Array<[Exclude<keyof ContaPessoa, 'ativo'>, string, number]> = [
  ['numeroBanco', 'Nº Banco', 60], ['banco', 'Banco', 130], ['agencia', 'Agência', 70], ['digitoAgencia', 'Dg', 40], ['conta', 'Conta', 110],
  ['digitoConta', 'Dg', 40], ['titular', 'Titular', 160], ['documentoTitular', 'CPF/CNPJ do titular', 140], ['chavePix', 'Chave PIX', 170], ['observacao', 'Observação', 150],
];

/** A aba Dados Bancários: "N conta(s) informada(s)" com Mostrar e Alterar; a grade só leitura depois de Mostrar; a grade editável ao alterar. */
function ContasPessoa({ codigo, quantidade, estado, mudar }: { codigo: string | null; quantidade: number; estado: EstadoContas; mudar: (e: EstadoContas) => void }) {
  const adm2 = useAcessoErp('/erp/conf').abre;
  const [carregando, setCarregando] = useState(false);
  const [erro, setErro] = useState('');
  const mostrar = async () => {
    if (!codigo) return;
    setCarregando(true);
    setErro('');
    try { mudar({ contas: await revelarContas(codigo), mexido: false, revelado: true }); } catch (e) { setErro(mensagemDoErro(e)); } finally { setCarregando(false); }
  };
  const editando = estado.mexido || !quantidade;
  const editar = (n: number, campo: keyof ContaPessoa, valor: string | boolean) =>
    mudar({ ...estado, mexido: true, contas: estado.contas.map((c, i) => (i === n ? { ...c, [campo]: valor } : c)) });
  const nota = <p className="muted small">Cifrados: só o adm2 vê, e quem abre fica registrado. Para pagar o fornecedor (PIX ou conta) e para o débito automático do cliente.</p>;
  if (!editando && !estado.revelado) {
    return <div className="fc-propria">
      <div className="botoes">
        <span>{quantidade} conta{quantidade === 1 ? '' : 's'} informada{quantidade === 1 ? '' : 's'} (cifrada{quantidade === 1 ? '' : 's'})</span>
        {adm2 && <button className="btn" type="button" disabled={carregando} onClick={() => void mostrar()}>{carregando ? 'Abrindo…' : 'Mostrar'}</button>}
        <button data-grava className="btn" type="button" onClick={() => mudar({ contas: [], mexido: true, revelado: false })}>Substituir</button>
      </div>
      {erro && <div className="mensagem erro">{erro}</div>}
      {nota}
    </div>;
  }
  return <div className="fc-propria">
    <table className="grade compacta">
      <thead><tr>{COLUNAS_CONTA.map(([campo, titulo]) => <th key={campo}>{titulo}</th>)}<th>Ativa</th>{editando && <th />}</tr></thead>
      <tbody>
        {estado.contas.map((c, n) => (
          <tr key={n}>
            {COLUNAS_CONTA.map(([campo, titulo, largura]) => <td key={campo}>{editando
              ? <input className="campo" style={{ width: largura }} aria-label={`${titulo} (conta ${n + 1})`} value={c[campo]} onChange={(e) => editar(n, campo, e.target.value)} />
              : campo === 'documentoTitular' ? formatarDocumento(c[campo]) : c[campo]}</td>)}
            <td>{editando ? <input type="checkbox" aria-label={`Ativa (conta ${n + 1})`} checked={c.ativo} onChange={(e) => editar(n, 'ativo', e.target.checked)} /> : (c.ativo ? 'Sim' : 'Não')}</td>
            {editando && <td><button data-grava className="btn" type="button" aria-label={`Tirar a conta ${n + 1}`}
              onClick={() => mudar({ ...estado, mexido: true, contas: estado.contas.filter((_, i) => i !== n) })}>×</button></td>}
          </tr>
        ))}
        {!estado.contas.length && <tr><td colSpan={COLUNAS_CONTA.length + 2} className="vazio">{editando && quantidade ? 'Sem contas: gravar apaga as que estavam informadas.' : 'Nenhuma conta.'}</td></tr>}
      </tbody>
    </table>
    <div className="botoes">
      {editando
        ? <button data-grava className="btn" type="button" disabled={estado.contas.length >= 10} onClick={() => mudar({ ...estado, mexido: true, contas: [...estado.contas, { ...CONTA_VAZIA }] })}>Incluir conta</button>
        : <button data-grava className="btn" type="button" onClick={() => mudar({ ...estado, mexido: true })}>Alterar</button>}
    </div>
    {nota}
  </div>;
}

/** Os dados pessoais cifrados, na aba Principal, só na pessoa física. */
const CAMPOS_SENSIVEIS: Campo[] = [
  { rotulo: 'RG', especial: 'rg', secao: 'Dados pessoais (cifrados; só o adm2 vê)' }, { rotulo: 'Data de Nascimento', especial: 'nascimento' },
];

/** Um dado sensível: "informado" com Mostrar e Alterar; ou o campo, quando não está informado, foi revelado ou vai ser alterado. */
function CampoCifrado({ campo, rotulo, tipo, codigo, cifrado, estado, mudar }: {
  campo: CampoSensivel; rotulo: string; tipo: 'text' | 'date'; codigo: string | null; cifrado: string | undefined;
  estado: EstadoSensivel; mudar: (e: EstadoSensivel) => void;
}) {
  const adm2 = useAcessoErp('/erp/conf').abre;
  const [carregando, setCarregando] = useState(false);
  const [erro, setErro] = useState('');
  const mostrar = async () => {
    if (!codigo) return;
    setCarregando(true);
    setErro('');
    try { mudar({ texto: await revelarDado(codigo, campo), mexido: false, revelado: true }); } catch (e) { setErro(mensagemDoErro(e)); } finally { setCarregando(false); }
  };
  if (informado(cifrado) && !estado.mexido && !estado.revelado) {
    return <>
      <input className="campo medio" aria-label={rotulo} value="•••••• informado" readOnly />
      {adm2 && <button className="btn" type="button" disabled={carregando} onClick={() => void mostrar()}>{carregando ? 'Abrindo…' : 'Mostrar'}</button>}
      <button data-grava className="btn" type="button" onClick={() => mudar({ texto: '', mexido: true, revelado: false })}>Alterar</button>
      {erro && <span className="erro-campo">{erro}</span>}
    </>;
  }
  return <input className="campo medio" type={tipo} aria-label={rotulo} value={estado.texto} maxLength={tipo === 'text' ? 20 : undefined}
    onChange={(e) => mudar({ ...estado, texto: e.target.value, mexido: true })} />;
}

function tabelas(p: PessoaErp | null): Record<string, ReactNode> {
  const nota = <p className="muted small">Ainda não se editam aqui; a gravação mantém o que veio do Elevor.</p>;
  return {
    Contatos: (
      <div className="fc-propria">
        <div className="fc-secao">Telefones</div>
        <table className="grade compacta">
          <thead><tr><th>Tipo</th><th>Telefone</th><th>Descrição</th></tr></thead>
          <tbody>
            {(p?.telefones ?? []).map((x) => <tr key={x.numero}><td>{x.tipo}</td><td>{x.numero}</td><td>{x.descricao}</td></tr>)}
            {!p?.telefones?.length && <tr><td colSpan={3} className="vazio">Nenhum telefone.</td></tr>}
          </tbody>
        </table>
        <div className="fc-secao">E-mails</div>
        <table className="grade compacta">
          <thead><tr><th>E-mail</th><th>Tipo</th><th>Descrição</th></tr></thead>
          <tbody>
            {(p?.emails ?? []).map((x) => <tr key={x.email}><td>{x.email}</td><td>{x.tipo}</td><td>{x.descricao}</td></tr>)}
            {!p?.emails?.length && <tr><td colSpan={3} className="vazio">Nenhum e-mail.</td></tr>}
          </tbody>
        </table>
        {nota}
      </div>
    ),
    Veículos: (
      <div className="fc-propria">
        <table className="grade compacta">
          <thead><tr><th>Placa</th><th>UF</th><th>Modelo</th></tr></thead>
          <tbody>
            {(p?.veiculos ?? []).map((x) => <tr key={x.placa}><td>{x.placa}</td><td>{x.uf}</td><td>{x.modelo}</td></tr>)}
            {!p?.veiculos?.length && <tr><td colSpan={3} className="vazio">Nenhum veículo.</td></tr>}
          </tbody>
        </table>
        {nota}
      </div>
    ),
  };
}

function Ficha({ pessoa: p, cidades }: { pessoa: PessoaErp | null; cidades: Map<string, Cidade> }) {
  const navigate = useNavigate();
  const vindo = useLocation().state as { mensagem?: string } | null;
  const [aba, setAba] = useState(ABAS[0]);
  const [tipo, setTipo] = useState<'F' | 'J'>(p?.tipo ?? 'J');
  const [documento, setDocumento] = useState(formatarDocumento(p?.documento ?? ''));
  const [uf, setUf] = useState(p?.uf ?? 'RS');
  const [mensagem, setMensagem] = useState(vindo?.mensagem ?? '');
  const [erro, setErro] = useState('');
  const [gravando, setGravando] = useState(false);
  const [sensiveis, setSensiveis] = useState(SENSIVEIS_INICIAIS);
  const [contas, setContas] = useState(CONTAS_INICIAIS);
  const mudarSensivel = (campo: CampoSensivel) => (e: EstadoSensivel) => setSensiveis((s) => ({ ...s, [campo]: e }));
  const valores = valoresDaPessoa(p, cidades);
  const daUf = useMemo(() => [...cidades.values()].filter((c) => c.uf === uf).sort((a, b) => a.nome.localeCompare(b.nome, 'pt-BR')), [cidades, uf]);
  const nomeDocumento = tipo === 'F' ? 'CPF' : 'CNPJ';
  const digitos = documento.replace(/\D/g, '');
  const invalido = Boolean(digitos) && (!normalizarDocumento(digitos) || digitos.length !== (tipo === 'F' ? 11 : 14));

  const especiais: Record<string, ReactNode> = {
    documento: <>
      <input className="campo" style={{ width: 359, maxWidth: '100%', flex: 'none' }} aria-label={R.documento} inputMode="numeric" value={documento}
        onChange={(e) => setDocumento(e.target.value)} onBlur={() => { if (!invalido && digitos) setDocumento(formatarDocumento(digitos)); }} />
      {invalido && <span className="erro-campo">{nomeDocumento} inválido</span>}
    </>,
    cidade: <>
      <select className="campo curto" aria-label="UF da cidade" value={uf} onChange={(e) => setUf(e.target.value)}>
        {[...UFS, 'EX'].map((u) => <option key={u}>{u}</option>)}
      </select>
      <select key={uf} className="campo cheio" aria-label={R.cidade} defaultValue={p && p.uf === uf ? valores[R.cidade] : ''}>
        <option value="" />{daUf.map((c) => <option key={c.codigo} value={opcaoCidade(c)}>{c.nome}</option>)}
      </select>
    </>,
    rg: <CampoCifrado campo="rg" rotulo="RG" tipo="text" codigo={p?.codigo ?? null} cifrado={p?.rgCifrado} estado={sensiveis.rg} mudar={mudarSensivel('rg')} />,
    nascimento: <CampoCifrado campo="nascimento" rotulo="Data de Nascimento" tipo="date" codigo={p?.codigo ?? null} cifrado={p?.nascimentoCifrado}
      estado={sensiveis.nascimento} mudar={mudarSensivel('nascimento')} />,
  };

  const gravar = async (form: HTMLFormElement) => {
    setMensagem('');
    const pessoa = pessoaDaFicha(lerCampos(form, Object.values(CAMPOS).flat()), tipo);
    if (typeof pessoa === 'string') { setErro(pessoa); return; }
    setErro('');
    setGravando(true);
    try {
      const r = await gravarPessoa(p?.codigo ?? null, pessoa, { ...sensiveisDaFicha(sensiveis, tipo), ...(contas.mexido ? { dadosBancarios: contasDaFicha(contas.contas) } : {}) });
      setSensiveis(SENSIVEIS_INICIAIS);
      setContas(CONTAS_INICIAIS);
      const texto = `${p ? 'Pessoa gravada.' : `Pessoa gravada com o código ${r.codigo}.`}${r.aviso ? ` ${r.aviso}` : ''}`;
      if (p) setMensagem(texto);
      else navigate(`/erp/pessoas/${r.codigo}`, { state: { mensagem: texto } });
    } catch (e) {
      setErro(mensagemDoErro(e));
    } finally {
      setGravando(false);
    }
  };
  const listas: Record<string, ReactNode> = {
    ...tabelas(p),
    'Dados Bancários': <ContasPessoa codigo={p?.codigo ?? null} quantidade={p?.dadosBancariosQuantidade ?? 0} estado={contas} mudar={setContas} />,
  };

  return (
    <div className="erp-elevor">
      <div className="erp-aviso">{AVISO_PESSOAS}</div>
      {p && <div className="ficha-titulo">{p.codigo} - {p.nome}{p.fantasia && p.fantasia !== p.nome ? ` - ${p.fantasia}` : ''}
        {p.dataCadastro && <span className="muted"> · cadastrado em {data(p.dataCadastro)}</span>}</div>}
      <div className="abas" role="tablist" aria-label="Abas do cadastro">
        {ABAS.map((nome) => (
          <button key={nome} type="button" role="tab" aria-selected={aba === nome} className={`aba${aba === nome ? ' ativa' : ''}`} onClick={() => setAba(nome)}>{nome}</button>
        ))}
      </div>
      <form className="ficha-cad negrito" onSubmit={(e) => { e.preventDefault(); void gravar(e.currentTarget); }}>
        {/* Todas as abas ficam montadas (só escondidas), para o que foi digitado não sumir ao trocar de aba. */}
        {ABAS.map((nome) => (
          <div key={nome} className="fc-aba" hidden={aba !== nome} role="tabpanel">
            {nome === 'Principal' && <>
              <div className="fc-linha">
                <div className="fc-rotulo">Código:</div>
                <div className="fc-controle largo">
                  <input className="campo curto" aria-label="Código" value={p?.codigo ?? ''} placeholder={p ? '' : 'dado ao gravar'} readOnly />
                  <div className="opcoes">
                    <label className="opcao"><input type="radio" name="tipo_pessoa" checked={tipo === 'F'} onChange={() => setTipo('F')} /> Física</label>
                    <label className="opcao"><input type="radio" name="tipo_pessoa" checked={tipo === 'J'} onChange={() => setTipo('J')} /> Jurídica</label>
                  </div>
                </div>
              </div>
            </>}
            {montar([...(CAMPOS[nome] ?? []), ...(nome === 'Principal' && tipo === 'F' ? CAMPOS_SENSIVEIS : [])]).map((linha, n) => (Array.isArray(linha)
              ? <LinhaFicha key={linha[0][0].rotulo + n} linha={linha} valores={valores} especiais={especiais} rotulos={{ documento: `${nomeDocumento}:` }} />
              : null))}
            {listas[nome]}
          </div>
        ))}
        {erro && <div className="mensagem erro">{erro}</div>}
        {mensagem && <div className="mensagem">{mensagem}</div>}
        <div className="botoes">
          <button data-grava className="btn primario" type="submit" disabled={gravando}>{gravando ? 'Gravando…' : 'Gravar'}</button>
          <button data-grava className="btn" type="button" onClick={() => navigate('/erp/pessoas/novo')}>Novo</button>
          <button className="btn" type="button" onClick={() => navigate('/erp/pessoas')}>Consultar</button>
        </div>
      </form>
    </div>
  );
}

export default function ErpPessoaFichaPage() {
  const { codigo = '' } = useParams();
  const navigate = useNavigate();
  const novo = codigo === 'novo';
  const { pessoa, carregando, erro } = usePessoaErp(novo ? null : codigo);
  const cid = useCidades();
  if (carregando || cid.carregando || erro || cid.erro) {
    return <div className="erp-elevor"><div className="mensagem">{erro || cid.erro || 'Carregando…'}</div></div>;
  }
  if (!novo && !pessoa) {
    return (
      <div className="erp-elevor">
        <div className="mensagem">Pessoa não encontrada.</div>
        <div className="botoes"><button className="btn" type="button" onClick={() => navigate('/erp/pessoas')}>Consultar</button></div>
      </div>
    );
  }
  // key: trocar de pessoa (ou Novo) recomeça a ficha.
  return <Ficha key={codigo} pessoa={novo ? null : pessoa} cidades={cid.cidades} />;
}
