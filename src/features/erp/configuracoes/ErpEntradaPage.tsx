import { useState, type FormEvent, type InputHTMLAttributes, type ReactNode } from 'react';
import { useTituloPagina } from '../../../components/cabecalhoPagina';
import '../erpElevor.css';
import { AVISO_CONFIGURACOES, USUARIOS_EXEMPLO } from './configuracoesExemplo';

// /erp/conf/entrada: as telas antes de entrar no ERP do Samuel (web/src/acesso/Entrada.tsx), lado a lado para comparar: o login
// (e-mail e senha; "Esqueci a senha" manda pedir um link ao administrador), o Primeiro acesso do sistema (cria o administrador
// quando o ERP ainda não tem usuário) e o Criar senha do link de primeiro acesso (a pessoa confirma o e-mail e cria a senha).
// Lá são telas cheias, fora do ERP; aqui ficam dentro, como prévia. Demonstração: nada entra nem é gravado.
// The Manuscript, 03_APLICACAO_WEB/01_ROTAS_E_NAVEGACAO.md#erp.

const convidado = USUARIOS_EXEMPLO.find((u) => !u.temSenha && u.conviteAte);

function TelaEntrada({ titulo, legenda, children }: { titulo?: string; legenda: string; children: ReactNode }) {
  return (
    <section className="entrada-previa" aria-label={legenda}>
      <div className="entrada-legenda">{legenda}</div>
      <div className="entrada-caixa">
        <img className="entrada-logo" src="/logo-ledur-branco.png" alt="Ledur" />
        <div className="entrada-sistema">ERP</div>
        {titulo && <h2 className="entrada-titulo">{titulo}</h2>}
        {children}
      </div>
    </section>
  );
}

function Campo({ rotulo, ...props }: { rotulo: string } & InputHTMLAttributes<HTMLInputElement>) {
  return <label className="entrada-campo"><span>{rotulo}</span><input className="campo" {...props} /></label>;
}

/** Envio de demonstração: confere o que a tela do ERP confere e só avisa. */
function useEnvio(conferir: () => string, aviso: string) {
  const [msg, setMsg] = useState<{ erro?: boolean; texto: string } | null>(null);
  const enviar = (e: FormEvent) => { e.preventDefault(); const erro = conferir(); setMsg(erro ? { erro: true, texto: erro } : { texto: aviso }); };
  const mensagem = msg && <div className={`mensagem${msg.erro ? ' erro' : ''}`}>{msg.texto}</div>;
  return { enviar, mensagem };
}

function Login() {
  const [ajuda, setAjuda] = useState(false);
  const { enviar, mensagem } = useEnvio(() => '', 'Demonstração: no ERP, confere e-mail e senha e entra.');
  return (
    <TelaEntrada legenda="Login">
      <form onSubmit={enviar}>
        <Campo rotulo="E-mail" type="email" autoComplete="off" required />
        <Campo rotulo="Senha" type="password" autoComplete="off" required />
        {mensagem}
        <button className="btn primario entrada-botao" type="submit">Entrar</button>
      </form>
      <button className="link-botao entrada-ajuda" type="button" onClick={() => setAjuda(!ajuda)}>Esqueci a senha</button>
      {ajuda && <p className="small entrada-texto">Peça ao administrador do ERP um link de nova senha (Configurações › Usuários).</p>}
    </TelaEntrada>
  );
}

function PrimeiroAcesso() {
  const [f, setF] = useState({ senha: '', confirmar: '' });
  const { enviar, mensagem } = useEnvio(() => (f.senha !== f.confirmar ? 'As senhas não conferem.' : ''),
    'Demonstração: no ERP, cria o administrador e entra. Esta tela só aparece enquanto o ERP não tem nenhum usuário.');
  return (
    <TelaEntrada titulo="Primeiro acesso" legenda="Primeiro acesso do sistema">
      <p className="entrada-texto">Crie o usuário <b>administrador</b> do ERP. Ele cadastra as outras pessoas e define o que cada uma acessa.
        A senha fica só com você: ninguém mais a vê, nem o sistema (ele guarda só uma forma embaralhada dela).</p>
      <form onSubmit={enviar}>
        <Campo rotulo="Nome" autoComplete="off" required />
        <Campo rotulo="E-mail" type="email" autoComplete="off" required />
        <Campo rotulo="Senha (mínimo 8 caracteres)" type="password" autoComplete="new-password" required minLength={8} value={f.senha} onChange={(e) => setF({ ...f, senha: e.target.value })} />
        <Campo rotulo="Confirmar senha" type="password" autoComplete="new-password" required minLength={8} value={f.confirmar} onChange={(e) => setF({ ...f, confirmar: e.target.value })} />
        {mensagem}
        <button className="btn primario entrada-botao" type="submit">Criar administrador e entrar</button>
      </form>
    </TelaEntrada>
  );
}

function CriarSenha() {
  const [f, setF] = useState({ email: '', senha: '', confirmar: '' });
  const { enviar, mensagem } = useEnvio(() => (f.senha !== f.confirmar ? 'As senhas não conferem.'
    : convidado && f.email.trim().toLowerCase() !== convidado.email ? 'O e-mail não confere com o do convite.' : ''),
  'Demonstração: no ERP, grava a senha, o link deixa de valer e a pessoa entra.');
  return (
    <TelaEntrada titulo="Criar senha" legenda="Link de primeiro acesso">
      <p className="entrada-texto">Olá, <b>{convidado?.nome}</b>. Confirme o seu e-mail e crie a sua senha de acesso ao ERP.</p>
      <form onSubmit={enviar}>
        <Campo rotulo="E-mail" type="email" autoComplete="off" required value={f.email} onChange={(e) => setF({ ...f, email: e.target.value })} />
        <Campo rotulo="Senha (mínimo 8 caracteres)" type="password" autoComplete="new-password" required minLength={8} value={f.senha} onChange={(e) => setF({ ...f, senha: e.target.value })} />
        <Campo rotulo="Confirmar senha" type="password" autoComplete="new-password" required minLength={8} value={f.confirmar} onChange={(e) => setF({ ...f, confirmar: e.target.value })} />
        {mensagem}
        <button className="btn primario entrada-botao" type="submit">Criar senha e entrar</button>
      </form>
      <p className="small entrada-texto entrada-nota">Link vencido ou já usado: a tela mostra o aviso e "Ir para o login".</p>
    </TelaEntrada>
  );
}

export default function ErpEntradaPage() {
  useTituloPagina('Telas de Entrada');
  return (
    <div className="erp-elevor">
      <div className="erp-aviso">{AVISO_CONFIGURACOES}</div>
      <div className="entradas-erp">
        <Login />
        <PrimeiroAcesso />
        <CriarSenha />
      </div>
    </div>
  );
}
