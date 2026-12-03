import { Fragment, useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import ChevronLeftIcon from '@mui/icons-material/ChevronLeft';
import ChevronRightIcon from '@mui/icons-material/ChevronRight';
import ContentCopyOutlinedIcon from '@mui/icons-material/ContentCopyOutlined';
import DeleteOutlineIcon from '@mui/icons-material/DeleteOutline';
import GroupOutlinedIcon from '@mui/icons-material/GroupOutlined';
import KeyOutlinedIcon from '@mui/icons-material/KeyOutlined';
import LogoutOutlinedIcon from '@mui/icons-material/LogoutOutlined';
import PersonOutlineIcon from '@mui/icons-material/PersonOutline';
import AddCircleOutlineIcon from '@mui/icons-material/AddCircleOutline';
import SaveOutlinedIcon from '@mui/icons-material/SaveOutlined';
import { useTituloPagina } from '../../../components/cabecalhoPagina';
import '../erpElevor.css';
import { Opcoes } from '../estoques/campos';
import {
  AVISO_CONFIGURACOES, DIAS_CONVITE, EU, GRUPOS_RECURSOS, NIVEL, PERFIS_EXEMPLO, permissaoDoUsuario, RECURSOS, USUARIOS_EXEMPLO,
  usuariosAtivosDoPerfil, type Nivel, type PerfilExemplo, type Recurso, type UsuarioExemplo,
} from './configuracoesExemplo';

// /erp/conf/usuarios: Configuração de Usuários como a do ERP do Samuel (web/src/erp/config/Usuarios.tsx), no jeito da CF_Usuarios
// do Elevor: à esquerda, Adicionar Grupo/Usuário, pesquisa, situação e a árvore (grupos primeiro, depois usuários); à direita, a
// ficha com as abas do Elevor (só Dados Cadastrais, Grupos/Usuários e Permissões têm conteúdo, como lá). Grupo do Elevor = Perfil
// de Acesso. A senha nunca passa pelo administrador: ele gera um link de primeiro acesso. Demonstração: Gravar, Excluir, o link e
// Encerrar sessões só avisam. The Manuscript, 03_APLICACAO_WEB/01_ROTAS_E_NAVEGACAO.md#erp.

type FormU = { id: number | null; nome: string; email: string; admin: boolean; ativo: boolean; perfis: number[] };
type FormG = { id: number | null; nome: string; descricao: string; permissoes: PerfilExemplo['permissoes'] };
const VAZIO_U: FormU = { id: null, nome: '', email: '', admin: false, ativo: true, perfis: [] };
const VAZIO_G: FormG = { id: null, nome: '', descricao: '', permissoes: {} };
const SEM = 'O ERP não guarda esse dado';
const SENHA = 'O ERP não mostra nem digita senha: a pessoa cria a própria senha pelo link de primeiro acesso.';

const ABAS_COMUNS = ['Acessos Menus', 'Permissões', 'Empresas', 'Funcionários', 'Bancos', 'Setores', 'Status de Pedidos',
  'Naturezas de Operação', 'Tabelas de Preços', 'Condições de Pagamento', 'Horários de Bloqueio'];
const ABAS_USUARIO = ['Dados Cadastrais', 'Grupos', ...ABAS_COMUNS];
const ABAS_GRUPO = ['Dados Cadastrais', 'Usuários', ...ABAS_COMUNS];
const COM_CONTEUDO = new Set(['Dados Cadastrais', 'Grupos', 'Usuários', 'Permissões']);

const semAcento = (s: string) => s.normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase();
const porNome = (a: { nome: string }, b: { nome: string }) => a.nome.localeCompare(b.nome, 'pt-BR', { sensitivity: 'base' });
const dataHora = (iso?: string) => (iso ? new Date(iso).toLocaleString('pt-BR', { timeZone: 'America/Sao_Paulo', dateStyle: 'short', timeStyle: 'short' }) : '');

export default function ErpUsuariosPage() {
  useTituloPagina('Configuração de Usuários');
  const [tipo, setTipo] = useState<'usuario' | 'grupo'>('usuario');
  const [fu, setFu] = useState<FormU>(VAZIO_U);
  const [fg, setFg] = useState<FormG>(VAZIO_G);
  const [aba, setAba] = useState('Dados Cadastrais');
  const [pesquisa, setPesquisa] = useState('');
  const [situacao, setSituacao] = useState<'ativo' | 'inativo' | 'todos'>('ativo');
  const [msg, setMsg] = useState<{ erro?: boolean; texto: string } | null>(null);
  const [link, setLink] = useState('');

  const mudar = (t: 'usuario' | 'grupo') => {
    setTipo(t);
    if (!(t === 'usuario' ? ABAS_USUARIO : ABAS_GRUPO).includes(aba)) setAba('Dados Cadastrais');
  };
  const limpar = () => { setMsg(null); setLink(''); };
  const abrirUsuario = (u: UsuarioExemplo) => { setFu({ id: u.id, nome: u.nome, email: u.email, admin: u.admin, ativo: u.ativo, perfis: u.perfis }); mudar('usuario'); limpar(); };
  const abrirGrupo = (p: PerfilExemplo) => { setFg({ id: p.id, nome: p.nome, descricao: p.descricao, permissoes: p.permissoes }); mudar('grupo'); limpar(); };
  const novoUsuario = () => { setFu(VAZIO_U); mudar('usuario'); setAba('Dados Cadastrais'); limpar(); };
  const novoGrupo = () => { setFg(VAZIO_G); mudar('grupo'); setAba('Dados Cadastrais'); limpar(); };

  const termo = semAcento(pesquisa.trim());
  const gruposVis = useMemo(() => [...PERFIS_EXEMPLO].sort(porNome).filter((p) => !termo || semAcento(p.nome).includes(termo)), [termo]);
  const usuariosVis = useMemo(() => [...USUARIOS_EXEMPLO].sort(porNome)
    .filter((u) => situacao === 'todos' || (situacao === 'ativo') === u.ativo)
    .filter((u) => !termo || semAcento(`${u.nome} ${u.email}`).includes(termo)), [situacao, termo]);
  const selecionado = tipo === 'usuario' ? (fu.id ? `u${fu.id}` : '') : (fg.id ? `g${fg.id}` : '');
  const atual = USUARIOS_EXEMPLO.find((u) => u.id === fu.id);

  const gravar = () => {
    if (tipo === 'usuario') {
      if (!fu.nome.trim() || !fu.email.trim()) { setMsg({ erro: true, texto: 'Preencha Nome e E-Mail.' }); return; }
      setMsg({ texto: fu.id ? 'Demonstração: nada foi gravado. No ERP: "Usuário gravado."'
        : 'Demonstração: nada foi gravado. No ERP: "Usuário criado. Gere o link de primeiro acesso e mande para a pessoa."' });
    } else {
      if (!fg.nome.trim()) { setMsg({ erro: true, texto: 'Preencha Nome.' }); return; }
      setMsg({ texto: 'Demonstração: nada foi gravado. No ERP: "Grupo gravado. Vale na próxima ação de cada usuário, sem precisar sair."' });
    }
  };
  const excluirGrupo = () => {
    const n = fg.id ? usuariosAtivosDoPerfil(fg.id) : 0;
    setMsg({ texto: `Demonstração: nada foi excluído. No ERP, o grupo "${fg.nome}" sairia${n ? ` e ${n} usuário(s) perderiam as permissões dele` : ''}.` });
  };
  const gerarLink = () => {
    setLink(`${window.location.origin}/erp/conf/entrada?token=exemplo`);
    setMsg({ texto: `Demonstração: link de exemplo. No ERP, o link vale ${DIAS_CONVITE} dias e uma vez só (um link novo cancela o anterior); mande para a pessoa por WhatsApp ou e-mail.` });
  };
  const encerrar = () => setMsg({ texto: fu.id === EU ? 'Demonstração: no ERP, as sessões nos outros aparelhos seriam encerradas.'
    : 'Demonstração: no ERP, as sessões seriam encerradas e a pessoa precisaria entrar de novo.' });
  const copiar = () => navigator.clipboard?.writeText(link).then(() => setMsg({ texto: 'Link copiado.' })).catch(() => {});

  const conteudo = () => {
    if (!COM_CONTEUDO.has(aba)) return <div className="cfu-falta">Ainda não existe no ERP.</div>;
    if (tipo === 'usuario') {
      if (aba === 'Dados Cadastrais') return <DadosUsuario f={fu} setF={setFu} atual={atual} link={link} gerarLink={gerarLink} encerrar={encerrar} copiar={copiar} />;
      if (aba === 'Grupos') return <GruposDoUsuario f={fu} setF={setFu} />;
      return <PermissoesDoUsuario f={fu} />;
    }
    if (aba === 'Dados Cadastrais') return <DadosGrupo f={fg} setF={setFg} />;
    if (aba === 'Usuários') return <UsuariosDoGrupo id={fg.id} abrir={abrirUsuario} />;
    return <MatrizPermissoes permissoes={fg.permissoes} onChange={(permissoes) => setFg({ ...fg, permissoes })} />;
  };

  return (
    <div className="erp-elevor">
      <div className="erp-aviso">{AVISO_CONFIGURACOES}</div>
      <div className="cfu">
        <aside className="cfu-esquerda">
          <button className="btn cfu-largo" type="button" onClick={novoGrupo}>Adicionar Grupo <GroupOutlinedIcon /></button>
          <button className="btn cfu-largo" type="button" onClick={novoUsuario}>Adicionar Usuário <PersonOutlineIcon /></button>
          <input className="campo cfu-pesquisa" placeholder="Pesquisar" aria-label="Pesquisar usuários e grupos" value={pesquisa} onChange={(e) => setPesquisa(e.target.value)} />
          <Opcoes nome="cfu-situacao" valor={situacao} onChange={setSituacao}
            opcoes={[{ valor: 'ativo', rotulo: 'Ativo' }, { valor: 'inativo', rotulo: 'Inativo' }, { valor: 'todos', rotulo: 'Todos' }]} />
          <ul className="cfu-arvore">
            {gruposVis.map((p) => (
              <li key={`g${p.id}`}>
                <button type="button" className={`cfu-no grupo${selecionado === `g${p.id}` ? ' sel' : ''}`} onClick={() => abrirGrupo(p)} title={p.descricao}>
                  <GroupOutlinedIcon /> {p.nome}
                </button>
              </li>
            ))}
            {usuariosVis.map((u) => (
              <li key={`u${u.id}`}>
                <button type="button" className={`cfu-no${u.ativo ? '' : ' inativo'}${selecionado === `u${u.id}` ? ' sel' : ''}`} onClick={() => abrirUsuario(u)} title={u.email}>
                  <PersonOutlineIcon /> {u.nome}{u.id === EU ? ' (você)' : ''}
                </button>
              </li>
            ))}
            {!gruposVis.length && !usuariosVis.length && <li className="muted">Nada encontrado.</li>}
          </ul>
        </aside>

        <form className="cfu-direita" onSubmit={(e) => { e.preventDefault(); gravar(); }}>
          <AbasRolantes abas={tipo === 'usuario' ? ABAS_USUARIO : ABAS_GRUPO} ativa={aba} onChange={setAba} />
          {conteudo()}
          {msg && <div className={`mensagem${msg.erro ? ' erro' : ''}`}>{msg.texto}</div>}
          <div className="botoes">
            <button className="btn primario" type="submit"><SaveOutlinedIcon /> Gravar</button>
            <button className="btn" type="button" onClick={tipo === 'usuario' ? novoUsuario : novoGrupo}><AddCircleOutlineIcon /> Novo</button>
            {tipo === 'grupo' && <button className="btn" type="button" disabled={!fg.id} onClick={excluirGrupo}><DeleteOutlineIcon /> Excluir</button>}
          </div>
        </form>
      </div>
    </div>
  );
}

// Abas numa faixa só, com setas quando não cabem (como no Elevor).
function AbasRolantes({ abas, ativa, onChange }: { abas: string[]; ativa: string; onChange: (a: string) => void }) {
  const ref = useRef<HTMLDivElement>(null);
  const [setas, setSetas] = useState({ esq: false, dir: false });
  const medir = () => {
    const el = ref.current;
    if (el) setSetas({ esq: el.scrollLeft > 1, dir: el.scrollLeft + el.clientWidth < el.scrollWidth - 1 });
  };
  useEffect(() => {
    medir();
    const el = ref.current;
    if (!el || typeof ResizeObserver === 'undefined') return undefined;
    const ro = new ResizeObserver(medir);
    ro.observe(el);
    return () => ro.disconnect();
  }, [abas]);
  useEffect(() => { ref.current?.querySelector('.aba.ativa')?.scrollIntoView({ block: 'nearest', inline: 'nearest' }); }, [ativa]);
  const rolar = (lado: number) => { const el = ref.current; if (el) el.scrollBy({ left: lado * el.clientWidth * 0.7, behavior: 'smooth' }); };
  return (
    <div className="cfu-abas">
      {setas.esq && <button type="button" className="cfu-seta" onClick={() => rolar(-1)} title="Abas anteriores"><ChevronLeftIcon /></button>}
      <div className="abas cfu-faixa" ref={ref} onScroll={medir}>
        {abas.map((a) => <button key={a} type="button" className={`aba${a === ativa ? ' ativa' : ''}`} onClick={() => onChange(a)}>{a}</button>)}
      </div>
      {setas.dir && <button type="button" className="cfu-seta" onClick={() => rolar(1)} title="Mais abas"><ChevronRightIcon /></button>}
    </div>
  );
}

// Linha da ficha: rótulo em negrito à direita e campo; até dois pares por linha.
function L({ r1, c1, t1, r2, c2, t2 }: { r1: string; c1: ReactNode; t1?: string; r2?: string; c2?: ReactNode; t2?: string }) {
  return (
    <div className="fc-linha">
      <div className="fc-rotulo">{r1 ? `${r1}:` : ''}</div>
      <div className={`fc-controle${r2 === undefined ? ' largo' : ''}`} title={t1}>{c1}</div>
      {r2 !== undefined && <><div className="fc-rotulo par">{r2 ? `${r2}:` : ''}</div><div className="fc-controle" title={t2}>{c2}</div></>}
    </div>
  );
}
// Campo do Elevor que o ERP não tem: aparece, mas desabilitado (dado pessoal de funcionário não entra no ERP).
const Sem = ({ rotulo, curto }: { rotulo: string; curto?: boolean }) => <input className={`campo ${curto ? 'curto' : 'cheio'}`} aria-label={rotulo} disabled title={SEM} />;

function DadosUsuario({ f, setF, atual, link, gerarLink, encerrar, copiar }: {
  f: FormU; setF: (f: FormU) => void; atual: UsuarioExemplo | undefined; link: string; gerarLink: () => void; encerrar: () => void; copiar: () => void;
}) {
  const souEu = f.id === EU;
  const situacaoSenha = !f.id ? 'Grave e gere o link de primeiro acesso' : atual?.temSenha ? 'Criada pela própria pessoa' : 'Ainda não criada: gere o link';
  return (
    <div className="ficha-cad negrito cfu-dados">
      <L r1="Cod" c1={<>
        <input className="campo mini" aria-label="Cod" readOnly value={f.id ?? ''} title="Gerado ao gravar" />
        <label className="opcao" title={souEu ? 'Você não pode se desativar' : ''}>
          <input type="checkbox" checked={f.ativo} disabled={souEu} onChange={(e) => setF({ ...f, ativo: e.target.checked })} /> Ativo</label>
        <label className="opcao" title={souEu ? 'Você não pode tirar o seu próprio acesso de administrador' : 'Acesso a tudo, inclusive usuários e grupos'}>
          <input type="checkbox" checked={f.admin} disabled={souEu} onChange={(e) => setF({ ...f, admin: e.target.checked })} /> Administrador</label>
      </>} r2="" c2={<label className="opcao"><input type="checkbox" disabled title={SEM} /> Alterar a Senha no Próximo Login</label>} t2={SEM} />
      <L r1="Login" c1={<input className="campo cheio" aria-label="Login" readOnly value={f.email} title="No ERP o login é o próprio e-mail (preencha em E-Mail)" />}
        r2="Senha" c2={<input className="campo cheio" aria-label="Senha" disabled placeholder={situacaoSenha} title={SENHA} />} t2={SENHA} />
      <div className="fc-linha">
        <div className="fc-rotulo" /><div className="fc-controle" /><div className="fc-rotulo par" />
        <div className="fc-controle cfu-senha">
          <button className="btn" type="button" disabled={!f.id || souEu || !f.ativo} onClick={gerarLink}
            title={souEu ? 'Troque a sua senha em "Alterar Senha"' : 'Link para a pessoa criar (ou trocar) a senha'}>
            <KeyOutlinedIcon /> {atual?.temSenha ? 'Link de nova senha' : 'Link de primeiro acesso'}
          </button>
          <button className="btn" type="button" disabled={!f.id} onClick={encerrar} title="Desconecta a pessoa de todos os aparelhos"><LogoutOutlinedIcon /> Encerrar sessões</button>
          {atual?.conviteAte && <span className="muted small">Link válido até {dataHora(atual.conviteAte)}</span>}
        </div>
      </div>
      {link && (
        <L r1="Link de Acesso" c1={<div className="caixa-link">
          <input className="campo" aria-label="Link de Acesso" readOnly value={link} onFocus={(e) => e.target.select()} />
          <button className="btn" type="button" onClick={copiar}><ContentCopyOutlinedIcon /> Copiar</button>
        </div>} />
      )}
      <L r1="Nome" c1={<input className="campo cheio" aria-label="Nome" value={f.nome} onChange={(e) => setF({ ...f, nome: e.target.value })} />}
        r2="E-Mail" c2={<input className="campo cheio" aria-label="E-Mail" type="email" value={f.email} onChange={(e) => setF({ ...f, email: e.target.value })} />} />
      <L r1="CPF" c1={<Sem rotulo="CPF" />} t1={SEM} r2="RG" c2={<Sem rotulo="RG" />} t2={SEM} />
      <L r1="Endereço" c1={<Sem rotulo="Endereço" />} t1={SEM} r2="Numero" c2={<Sem rotulo="Numero" />} t2={SEM} />
      <L r1="Bairro" c1={<Sem rotulo="Bairro" />} t1={SEM} r2="Complemento" c2={<Sem rotulo="Complemento" />} t2={SEM} />
      <L r1="Cidade" c1={<Sem rotulo="Cidade" />} t1={SEM} r2="CEP" c2={<Sem rotulo="CEP" />} t2={SEM} />
      <L r1="Telefone" c1={<Sem rotulo="Telefone" />} t1={SEM} r2="Data Nascimento" c2={<Sem rotulo="Data Nascimento" />} t2={SEM} />
      <L r1="Empresa Padrão" c1={<select className="campo cheio" aria-label="Empresa Padrão" disabled title={SEM}><option /></select>} t1={SEM}
        r2="Data Cadastro" c2={<input className="campo cheio" aria-label="Data Cadastro" readOnly value={dataHora(atual?.criadoEm)} />} />
      <L r1="Minutos Time Out Sessão" c1={<Sem rotulo="Minutos Time Out Sessão" curto />} t1={SEM} />
      <L r1="Gerenciador de Comunicação Web" c1={<Sem rotulo="Gerenciador de Comunicação Web" />} t1={SEM} />
      <L r1="Último Acesso" c1={<input className="campo cheio" aria-label="Último Acesso" readOnly value={f.id ? (atual?.ultimoAcesso ? dataHora(atual.ultimoAcesso) : 'nunca') : ''} />}
        r2="Sessões Abertas" c2={<input className="campo cheio" aria-label="Sessões Abertas" readOnly value={f.id ? String(atual?.sessoes ?? 0) : ''} />} />
    </div>
  );
}

function GruposDoUsuario({ f, setF }: { f: FormU; setF: (f: FormU) => void }) {
  if (f.admin) return <div className="cfu-falta">Administrador não precisa de grupo: tem acesso a tudo.</div>;
  const marcar = (id: number, sim: boolean) => setF({ ...f, perfis: sim ? [...f.perfis, id] : f.perfis.filter((p) => p !== id) });
  return (
    <div className="cfu-caixas">
      {[...PERFIS_EXEMPLO].sort(porNome).map((p) => (
        <label key={p.id} className="opcao" title={p.descricao}>
          <input type="checkbox" checked={f.perfis.includes(p.id)} onChange={(e) => marcar(p.id, e.target.checked)} /> {p.nome}
        </label>
      ))}
      <p className="muted small">O usuário pode estar em vários grupos; vale o maior nível de cada tela. Grave para valer.</p>
    </div>
  );
}

// O que o usuário pode em cada tela, somando os grupos marcados (só consulta: muda-se no grupo).
function PermissoesDoUsuario({ f }: { f: FormU }) {
  if (f.admin) return <div className="cfu-falta">Administrador: acesso a todas as telas, inclusive Usuários e Grupos.</div>;
  if (!f.perfis.length) return <div className="cfu-falta">Sem grupo marcado: o usuário só entra e troca a própria senha. Marque os grupos na aba Grupos.</div>;
  return (
    <>
      <table className="grade compacta matriz-permissoes">
        <thead><tr><th>Tela</th><th>Pode</th><th>Pelo grupo</th></tr></thead>
        <tbody>
          {GRUPOS_RECURSOS.map((g) => (
            <Fragment key={g}>
              <tr className="grupo"><td colSpan={3}>{g}</td></tr>
              {RECURSOS.filter((r) => r.grupo === g).map((r) => {
                const { nivel, de } = permissaoDoUsuario(f, r.id);
                return <tr key={r.id}><td>{r.rotulo}</td><td className={nivel ? '' : 'muted'}>{NIVEL[nivel]}</td><td>{de.join(', ')}</td></tr>;
              })}
            </Fragment>
          ))}
        </tbody>
      </table>
      <p className="muted small">Para mudar, abra o grupo na árvore (aba Permissões) ou marque outros grupos na aba Grupos.</p>
    </>
  );
}

function DadosGrupo({ f, setF }: { f: FormG; setF: (f: FormG) => void }) {
  return (
    <div className="ficha-cad negrito cfu-dados">
      <L r1="Cod" c1={<input className="campo mini" aria-label="Cod" readOnly value={f.id ?? ''} title="Gerado ao gravar" />}
        r2="Usuários Ativos" c2={<input className="campo curto" aria-label="Usuários Ativos" readOnly value={f.id ? String(usuariosAtivosDoPerfil(f.id)) : ''} />} />
      <L r1="Nome" c1={<input className="campo cheio" aria-label="Nome" maxLength={60} value={f.nome} onChange={(e) => setF({ ...f, nome: e.target.value })} />} />
      <L r1="Descrição" c1={<input className="campo cheio" aria-label="Descrição" maxLength={300} value={f.descricao} onChange={(e) => setF({ ...f, descricao: e.target.value })} />} />
    </div>
  );
}

function UsuariosDoGrupo({ id, abrir }: { id: number | null; abrir: (u: UsuarioExemplo) => void }) {
  if (!id) return <div className="cfu-falta">Grave o grupo e marque-o na aba Grupos de cada usuário.</div>;
  const deles = USUARIOS_EXEMPLO.filter((u) => u.perfis.includes(id)).sort(porNome);
  if (!deles.length) return <div className="cfu-falta">Nenhum usuário neste grupo. Marque o grupo na aba Grupos do usuário.</div>;
  return (
    <table className="grade compacta cfu-membros">
      <thead><tr><th>Nome</th><th>E-mail</th><th>Situação</th></tr></thead>
      <tbody>
        {deles.map((u) => (
          <tr key={u.id} onClick={() => abrir(u)} style={{ cursor: 'pointer' }}>
            <td><button className="link-botao" type="button">{u.nome}</button></td>
            <td>{u.email}</td>
            <td>{u.ativo ? 'Ativo' : <span className="etiqueta inativo">Inativo</span>}</td>
          </tr>
        ))}
      </tbody>
    </table>
  );
}

/** A matriz de permissões do grupo (também usada na tela Perfis de Acesso). */
export function MatrizPermissoes({ permissoes, onChange }: { permissoes: PerfilExemplo['permissoes']; onChange: (p: PerfilExemplo['permissoes']) => void }) {
  const nivel = (recurso: Recurso, v: string) => {
    const novo = { ...permissoes };
    if (v) novo[recurso] = v as Nivel; else delete novo[recurso];
    onChange(novo);
  };
  return (
    <>
      <table className="grade compacta matriz-permissoes">
        <tbody>
          {GRUPOS_RECURSOS.map((g) => (
            <Fragment key={g}>
              <tr className="grupo"><td colSpan={2}>{g}</td></tr>
              {RECURSOS.filter((r) => r.grupo === g).map((r) => (
                <tr key={r.id}>
                  <td>{r.rotulo}</td>
                  <td>
                    <select className="campo" aria-label={r.rotulo} value={permissoes[r.id] ?? ''} onChange={(e) => nivel(r.id, e.target.value)}>
                      {Object.entries(NIVEL).map(([v, t]) => <option key={v} value={v}>{t}</option>)}
                    </select>
                  </td>
                </tr>
              ))}
            </Fragment>
          ))}
        </tbody>
      </table>
      <p className="muted small">No ERP do Samuel as telas ainda só consultam (os dados vêm do Elevor); "gravar" e "excluir" passam a valer conforme cada tela ganhar gravação.</p>
    </>
  );
}
