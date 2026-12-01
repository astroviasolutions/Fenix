import { useEffect, useState } from 'react';
import { Icon, Modal } from '../ui.jsx';

/* Nenhuma exclusão acontece sem passar por aqui: mostra TUDO que está ligado ao item e só apaga depois do "sim" marcado. */
export default function ConfirmarExclusao({ aberto, fechar, titulo, nome, itens, onConfirm }) {
  const [ok, setOk] = useState(false);
  useEffect(() => { if (aberto) setOk(false); }, [aberto]);
  const apaga = (itens || []).filter((i) => !i[2]), fica = (itens || []).filter((i) => i[2]), total = apaga.length;
  return (
    <Modal aberto={aberto} fechar={fechar} titulo={titulo}>
      <div className="stack">
        <p>Você vai apagar <b>{nome}</b>.</p>
        {total > 0 ? (
          <div className="card" role="alert" style={{ padding: 14, borderColor: 'var(--bad, #d9463a)' }}>
            <p><b className="down">Tudo isto está ligado a {nome} e será apagado junto:</b></p>
            <ul style={{ margin: '8px 0 0 18px' }}>{apaga.map(([r, n]) => <li key={r} className="small"><b>{n}</b> · {r}</li>)}</ul>
          </div>
        ) : <p className="muted small">Não há dados para apagar junto com este item.</p>}
        {fica.length > 0 && <p className="small muted">Não serão apagados, só perdem o vínculo: {fica.map(([r, n]) => `${n} ${r.toLowerCase()}`).join('; ')}.</p>}
        <label className="row" style={{ gap: 10, alignItems: 'flex-start' }}>
          <input type="checkbox" checked={ok} onChange={(e) => setOk(e.target.checked)} style={{ width: 20, height: 20, accentColor: 'var(--bad, #d9463a)', marginTop: 2 }} />
          <span><b>Sim, quero apagar {nome} e todos os dados ligados.</b> Não tem como desfazer.</span>
        </label>
        <div className="row acoes"><button className="btn danger" disabled={!ok} onClick={() => { onConfirm(); fechar(); }}><Icon n="x" size={16} /> Apagar tudo</button><button className="btn" onClick={fechar}>Cancelar</button></div>
      </div>
    </Modal>
  );
}
