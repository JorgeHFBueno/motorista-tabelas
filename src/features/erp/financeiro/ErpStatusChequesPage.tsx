import { useTituloPagina } from '../../../components/cabecalhoPagina';
import '../erpElevor.css';
import { STATUS_CHEQUES } from './chequesRegras';
import { AVISO_TITULOS_REAL } from './titulosRegras';

// /erp/cheques/status: Status de Cheques (CL_ChequesStatus do Elevor) com dados reais (Módulo 2 — Financeiro, parte 5, 2026-12-11).
// O Elevor tem só 3 status, sem conta nem plano configurados (Aberto, o padrão; Compensado, que movimenta e liquida; Devolvido, que
// desfaz): no ERP eles são fixos, e a tela só mostra o que cada um faz. A conta da compensação é escolhida no próprio cheque.
// The Manuscript, 01_FIRESTORE/COLECOES/erp-financeiro.md.

export default function ErpStatusChequesPage() {
  useTituloPagina('Status de Cheques');
  return (
    <div className="erp-elevor">
      <div className="erp-aviso">{AVISO_TITULOS_REAL}</div>
      <div className="consulta-cad">
        <p className="muted small">Os status são os 3 do Elevor, fixos no ERP. A conta em que o cheque é compensado é escolhida no próprio cheque.</p>
        <table className="grade status-cheques">
          <thead><tr><th>Descrição</th><th>Movimentação Financeira</th><th>Liquidação Cheque</th><th>Padrão na inclusão</th></tr></thead>
          <tbody>
            {STATUS_CHEQUES.map((s) => (
              <tr key={s.id}><td>{s.descricao}</td><td>{s.movimentacao}</td><td>{s.liquidacao}</td><td>{s.padrao ? 'Sim' : ''}</td></tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
}
