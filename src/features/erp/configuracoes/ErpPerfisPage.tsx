import { useState } from 'react';
import AddCircleOutlineIcon from '@mui/icons-material/AddCircleOutline';
import DeleteOutlineIcon from '@mui/icons-material/DeleteOutline';
import SaveOutlinedIcon from '@mui/icons-material/SaveOutlined';
import { useTituloPagina } from '../../../components/cabecalhoPagina';
import '../erpElevor.css';
import { AVISO_CONFIGURACOES, PERFIS_EXEMPLO, usuariosAtivosDoPerfil, type PerfilExemplo } from './configuracoesExemplo';
import { MatrizPermissoes } from './ErpUsuariosPage';

// /erp/conf/perfis: Perfis de Acesso como a tela do ERP do Samuel (web/src/erp/config/Perfis.tsx): nome, descrição e o nível de
// cada tela (Sem acesso, Ver, Ver e gravar, Ver, gravar e excluir); embaixo, os perfis com quantas telas e quantos usuários ativos.
// O usuário pode ter vários perfis; vale o maior nível. Só administrador entra. Demonstração: Gravar e Excluir só avisam.
// The Manuscript, 03_APLICACAO_WEB/01_ROTAS_E_NAVEGACAO.md#erp.

type Form = { id: number | null; nome: string; descricao: string; permissoes: PerfilExemplo['permissoes'] };
const VAZIO: Form = { id: null, nome: '', descricao: '', permissoes: {} };

export default function ErpPerfisPage() {
  useTituloPagina('Perfis de Acesso');
  const [f, setF] = useState<Form>(VAZIO);
  const [msg, setMsg] = useState<{ erro?: boolean; texto: string } | null>(null);
  const abrir = (p: PerfilExemplo) => { setF({ id: p.id, nome: p.nome, descricao: p.descricao, permissoes: p.permissoes }); setMsg(null); };
  const gravar = () => {
    if (!f.nome.trim()) { setMsg({ erro: true, texto: 'Preencha Nome do perfil.' }); return; }
    setMsg({ texto: 'Demonstração: nada foi gravado. No ERP: "Perfil gravado. Vale na próxima ação de cada usuário, sem precisar sair."' });
  };
  const excluir = () => {
    const n = f.id ? usuariosAtivosDoPerfil(f.id) : 0;
    setMsg({ texto: `Demonstração: nada foi excluído. No ERP, o perfil "${f.nome}" sairia${n ? ` e ${n} usuário(s) perderiam as permissões dele` : ''}.` });
  };

  return (
    <div className="erp-elevor perfis-acesso">
      <div className="erp-aviso">{AVISO_CONFIGURACOES}</div>
      <form onSubmit={(e) => { e.preventDefault(); gravar(); }}>
        <div className="form-linha"><label className="form-rotulo" htmlFor="perfil-nome">Nome do perfil:</label>
          <div className="form-controle"><input id="perfil-nome" className="campo cheio" maxLength={60} value={f.nome} onChange={(e) => setF({ ...f, nome: e.target.value })} /></div></div>
        <div className="form-linha"><label className="form-rotulo" htmlFor="perfil-descricao">Descrição:</label>
          <div className="form-controle"><input id="perfil-descricao" className="campo cheio" maxLength={300} value={f.descricao} onChange={(e) => setF({ ...f, descricao: e.target.value })} /></div></div>
        <div className="secao-titulo">Permissões por tela</div>
        <MatrizPermissoes permissoes={f.permissoes} onChange={(permissoes) => setF({ ...f, permissoes })} />
        {msg && <div className={`mensagem${msg.erro ? ' erro' : ''}`}>{msg.texto}</div>}
        <div className="botoes">
          <button className="btn primario" type="submit"><SaveOutlinedIcon /> Gravar</button>
          <button className="btn" type="button" onClick={() => { setF(VAZIO); setMsg(null); }}><AddCircleOutlineIcon /> Novo</button>
          <button className="btn" type="button" disabled={!f.id} onClick={excluir}><DeleteOutlineIcon /> Excluir</button>
        </div>
      </form>

      <table className="grade">
        <thead><tr><th>Perfil</th><th>Descrição</th><th className="num">Telas</th><th className="num">Usuários ativos</th></tr></thead>
        <tbody>
          {PERFIS_EXEMPLO.map((p) => (
            <tr key={p.id} onClick={() => abrir(p)} style={{ cursor: 'pointer' }}>
              <td><button className="link-botao" type="button">{p.nome}</button></td>
              <td>{p.descricao}</td>
              <td className="num">{Object.keys(p.permissoes).length}</td>
              <td className="num">{usuariosAtivosDoPerfil(p.id)}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}
