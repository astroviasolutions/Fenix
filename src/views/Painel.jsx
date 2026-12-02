import { useState } from 'react';
import { Chips, Icon } from '../ui.jsx';
import Dashboard from './Dashboard.jsx';
import Lembretes from './Lembretes.jsx';
import PainelClientes from './PainelClientes.jsx';

/* Painel principal: a visão geral em gráficos (evolução, rankings de motoristas e clientes, faturamento)
   e, ao lado, o mostruário por cliente (entrou, falta entregar, onde está). */
export default function Painel({ ir }) {
  const [aba, setAba] = useState(() => { try { return localStorage.getItem('fenix_painel_aba') || 'visao'; } catch { return 'visao'; } });
  const mudar = (v) => { setAba(v); try { localStorage.setItem('fenix_painel_aba', v); } catch { /* sem storage */ } };
  return (
    <div className="stack">
      <div className="card row between" style={{ gap: 12, flexWrap: 'wrap' }}><Chips valor={aba} onChange={mudar} opcoes={[['visao', 'Visão geral'], ['clientes', 'Clientes · entrou, falta entregar e onde está']]} /><button className="btn" onClick={() => ir('relatorios')}><Icon n="print" size={18} /> Relatórios (PDF / Excel)</button></div>
      <Lembretes ir={ir} />
      {aba === 'visao' ? <Dashboard /> : <PainelClientes ir={ir} />}
    </div>
  );
}
