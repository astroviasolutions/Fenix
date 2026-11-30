import { useState } from 'react';
import { hoje } from '../lib.js';
import { numeroOuNulo } from '../controle.js';
import { act } from '../store.js';
import { Icon, Modal } from '../ui.jsx';

/* Lançar a entrada de uma empresa: "o Diálogo chegou com 1000 peças". A baixa na Contagem vai abatendo daqui. */
export default function Entrada({ aberto, fechar, empresas, empresaId }) {
  const [f, setF] = useState({ e: '', data: hoje(), qtd: '', obs: '' });
  const e = f.e || empresaId || empresas[0]?.id || '';
  const n = numeroOuNulo(f.qtd);
  const salvar = () => { if (!e || !(n > 0)) return; act.add('entradas', { data: f.data, empresaId: e, qtd: n, obs: f.obs.trim() }); setF({ e: '', data: hoje(), qtd: '', obs: '' }); fechar(); };
  return (
    <Modal aberto={aberto} fechar={fechar} titulo="Lançar entrada">
      <div className="stack">
        <label className="f">Empresa<select className="sel" value={e} onChange={(ev) => setF({ ...f, e: ev.target.value })}>{empresas.map((x) => <option key={x.id} value={x.id}>{x.nome}</option>)}</select></label>
        <label className="f">Quantos pacotes chegaram<input className="inp" inputMode="numeric" autoFocus value={f.qtd} onChange={(ev) => setF({ ...f, qtd: ev.target.value })} onKeyDown={(ev) => ev.key === 'Enter' && salvar()} placeholder="Ex.: 1000" /></label>
        <label className="f">Dia em que chegou<input className="inp" type="date" value={f.data} onChange={(ev) => setF({ ...f, data: ev.target.value })} /></label>
        <label className="f">Anotação (opcional)<input className="inp" value={f.obs} onChange={(ev) => setF({ ...f, obs: ev.target.value })} placeholder="Ex.: carga de segunda" /></label>
        <div className="row acoes"><button className="btn ac" disabled={!(n > 0)} onClick={salvar}><Icon n="check" size={18} /> Lançar entrada</button><button className="btn" onClick={fechar}>Cancelar</button></div>
      </div>
    </Modal>
  );
}

