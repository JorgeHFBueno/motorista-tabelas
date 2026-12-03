import { useState, type ReactNode } from 'react';
import SaveOutlinedIcon from '@mui/icons-material/SaveOutlined';
import { useTituloPagina } from '../../../components/cabecalhoPagina';
import '../erpElevor.css';
import { AVISO_CONFIGURACOES, EU, USUARIOS_EXEMPLO } from './configuracoesExemplo';

// /erp/conf/minha-senha: Alterar Senha como a do ERP do Samuel (web/src/erp/config/MinhaSenha.tsx, aberta pelo nome do usuário no
// topo e no rodapé do menu): senha atual, nova e confirmação (mínimo de 8 caracteres); depois de trocar, as sessões nos outros
// aparelhos são encerradas. Esqueceu a atual: o administrador gera um link de nova senha. Demonstração: o usuário é o de exemplo
// e nada é gravado. The Manuscript, 03_APLICACAO_WEB/01_ROTAS_E_NAVEGACAO.md#erp.

const usuario = USUARIOS_EXEMPLO.find((u) => u.id === EU)!;

export default function ErpMinhaSenhaPage() {
  useTituloPagina('Alterar Senha');
  const [f, setF] = useState({ atual: '', nova: '', confirmar: '' });
  const [msg, setMsg] = useState<{ erro?: boolean; texto: string } | null>(null);
  const campo = (k: keyof typeof f) => ({ value: f[k], onChange: (e: { target: { value: string } }) => setF({ ...f, [k]: e.target.value }) });
  const gravar = () => {
    if (f.nova !== f.confirmar) { setMsg({ erro: true, texto: 'A nova senha e a confirmação não conferem.' }); return; }
    setF({ atual: '', nova: '', confirmar: '' });
    setMsg({ texto: 'Demonstração: nada foi gravado. No ERP: "Senha alterada. As sessões nos outros aparelhos foram encerradas."' });
  };
  const linha = (rotulo: string, id: string, controle: ReactNode) => (
    <div className="form-linha"><label className="form-rotulo" htmlFor={id}>{rotulo}</label><div className="form-controle">{controle}</div></div>
  );

  return (
    <div className="erp-elevor">
      <div className="erp-aviso">{AVISO_CONFIGURACOES}</div>
      <form className="minha-senha" onSubmit={(e) => { e.preventDefault(); gravar(); }}>
        {linha('Usuário:', 'ms-usuario', <span id="ms-usuario">{usuario.nome} · {usuario.email}{usuario.admin ? ' · administrador' : ''}</span>)}
        <input type="email" autoComplete="username" value={usuario.email} readOnly hidden />
        {linha('Senha atual:', 'ms-atual', <input id="ms-atual" className="campo medio" type="password" autoComplete="current-password" required {...campo('atual')} />)}
        {linha('Nova senha:', 'ms-nova', <input id="ms-nova" className="campo medio" type="password" autoComplete="new-password" required minLength={8} {...campo('nova')} />)}
        {linha('Confirmar nova senha:', 'ms-confirmar', <input id="ms-confirmar" className="campo medio" type="password" autoComplete="new-password" required minLength={8} {...campo('confirmar')} />)}
        {msg && <div className={`mensagem${msg.erro ? ' erro' : ''}`}>{msg.texto}</div>}
        <div className="botoes"><button className="btn primario" type="submit"><SaveOutlinedIcon /> Gravar</button></div>
        <p className="muted small" style={{ textAlign: 'center' }}>Mínimo de 8 caracteres. Esqueceu a senha atual? Peça ao administrador um link de nova senha.</p>
      </form>
    </div>
  );
}
