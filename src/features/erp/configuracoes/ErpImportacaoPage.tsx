import { useState, type ReactNode } from 'react';
import { useTituloPagina } from '../../../components/cabecalhoPagina';
import '../erpElevor.css';
import { num } from '../estoques/estoquesExemplo';
import { AVISO_CONFIGURACOES, simulacaoImportacao } from './configuracoesExemplo';

// /erp/conf/importacao: Importação do Elevor como a do ERP do Samuel (web/src/erp/Importacoes.tsx, no formato da tela "Importação
// de Arquivos" do Elevor): lá ela lê os arquivos extraídos do backup restaurado do Elevor (dados/elevor/, npm run extrair-elevor),
// Simular conta sem gravar e Importar e Gravar grava (do Elevor só se lê; rodar de novo não duplica). Aqui não há backup: os dados
// reais virão pela API do Elevor no fim do projeto. Demonstração: Simular mostra o que a primeira importação traria se a base fosse
// a dos cadastros de exemplo; Importar e Gravar só avisa. The Manuscript, 03_APLICACAO_WEB/01_ROTAS_E_NAVEGACAO.md#erp.

export default function ErpImportacaoPage() {
  useTituloPagina('Importação do Elevor');
  const [tipo, setTipo] = useState('cadastros');
  const [resultado, setResultado] = useState<ReturnType<typeof simulacaoImportacao> | null>(null);
  const [mensagem, setMensagem] = useState('');
  const linha = (rotulo: string, controle: ReactNode, id?: string) => (
    <div className="form-linha"><label className="form-rotulo" htmlFor={id}>{rotulo}</label><div className="form-controle">{controle}</div></div>
  );

  return (
    <div className="erp-elevor importacao-elevor">
      <div className="erp-aviso">{AVISO_CONFIGURACOES}</div>
      {linha('Importar:', (
        <select id="imp-tipo" className="campo medio" value={tipo} onChange={(e) => setTipo(e.target.value)}>
          <option value="cadastros">Cadastros da base (backup do Elevor)</option>
        </select>
      ), 'imp-tipo')}
      {linha('Origem:', <span>No ERP do Samuel, os arquivos de <code>dados/elevor/</code>, gerados por <code>npm run extrair-elevor</code> a partir do backup restaurado. Do Elevor só se lê; rodar de novo não duplica.</span>)}
      <div className="botoes">
        <button type="button" className="btn" onClick={() => { setResultado(simulacaoImportacao()); setMensagem(''); }}>Simular</button>
        <button type="button" className="btn primario" onClick={() => { setResultado(null); setMensagem('Demonstração: nada foi gravado. No ERP, pede a confirmação ("Gravar a importação no banco do ERP? O Elevor não é alterado."), leva cerca de 1 minuto e as outras telas esperam até terminar.'); }}>Importar e Gravar</button>
      </div>
      {mensagem && <div className="mensagem">{mensagem}</div>}
      {resultado && (
        <div className="mensagem importacao-resultado">
          <b>Simulação — nada foi gravado.</b>
          <span className="muted small"> Sem backup do Elevor: os números são os dos cadastros de exemplo, como numa primeira importação.</span>
          <table className="grade compacta">
            <thead><tr><th>Tabela</th><th className="num">Lidos</th><th className="num">Inseridos</th><th className="num">Atualizados</th><th className="num">Ignorados</th></tr></thead>
            <tbody>
              {resultado.map((t) => (
                <tr key={t.tabela}><td>{t.tabela}</td><td className="num">{num(t.lidos)}</td><td className="num">{num(t.inseridos)}</td><td className="num">{num(t.atualizados)}</td><td className="num">{t.ignorados ? num(t.ignorados) : ''}</td></tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      <div className="secao-titulo">Histórico</div>
      <table className="grade compacta">
        <thead><tr><th className="num">#</th><th>Quando</th><th>Origem</th><th>Backup de</th><th>Situação</th><th className="num">Inseridos</th><th className="num">Atualizados</th></tr></thead>
        <tbody><tr><td colSpan={7} className="vazio">Nenhuma importação ainda.</td></tr></tbody>
      </table>
    </div>
  );
}
