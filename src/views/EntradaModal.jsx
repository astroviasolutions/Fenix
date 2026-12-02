import { useState } from 'react';
import { brl, hoje, num, receitaModalidade } from '../lib.js';
import { numeroOuNulo } from '../controle.js';
import { act } from '../store.js';
import { Icon, Modal, Money } from '../ui.jsx';

const zerado = () => ({ nfs: '', qtd: '', base: 0 });

/* Lançar a entrada de uma empresa: "o Diálogo chegou com 1000 peças". A baixa na Contagem vai abatendo daqui.
   Parceiro com regras diferentes (ex.: TX Log): a entrada é por tipo (notas, pacotes e valor-base de cada um). */
export default function Entrada({ aberto, fechar, empresas, empresaId }) {
  const [f, setF] = useState({ e: '', data: hoje(), qtd: '', obs: '' });
  const [tipos, setTipos] = useState({});
  const e = f.e || empresaId || empresas[0]?.id || '';
  const emp = empresas.find((x) => x.id === e);
  const mods = emp?.modalidades || [];
  const n = numeroOuNulo(f.qtd);
  const v = (id) => ({ ...zerado(), ...(tipos[id] || {}) });
  const num_ = (x) => { const k = numeroOuNulo(String(x).trim()); return k == null || k < 0 ? 0 : k; };
  const linhas = mods.map((m) => { const t = v(m.id); const c = { nfs: num_(t.nfs), qtd: num_(t.qtd), base: t.base || 0 }; return { m, c, rec: receitaModalidade(m, c) }; });
  const totalPac = linhas.reduce((t, l) => t + l.c.qtd, 0), totalRec = linhas.reduce((t, l) => t + l.rec, 0);
  const pode = mods.length ? linhas.some((l) => l.c.qtd > 0 || l.c.nfs > 0 || l.c.base > 0) : n > 0;
  const limpar = () => { setF({ e: '', data: hoje(), qtd: '', obs: '' }); setTipos({}); };
  const salvar = () => {
    if (!e || !pode) return;
    if (mods.length) for (const l of linhas) { if (l.c.qtd || l.c.nfs || l.c.base) act.cobrancaSomar(f.data, e, l.m.id, l.c); }
    else act.add('entradas', { data: f.data, empresaId: e, qtd: n, obs: f.obs.trim() });
    limpar(); fechar();
  };
  return (
    <Modal aberto={aberto} fechar={fechar} titulo="Lançar entrada" largo={mods.length > 0}>
      <div className="stack">
        <label className="f">Empresa<select className="sel" value={e} onChange={(ev) => { setF({ ...f, e: ev.target.value }); setTipos({}); }}>{empresas.map((x) => <option key={x.id} value={x.id}>{x.nome}</option>)}</select></label>
        {mods.length === 0 ? (
          <label className="f">Quantos pacotes chegaram<input className="inp" inputMode="numeric" autoFocus value={f.qtd} onChange={(ev) => setF({ ...f, qtd: ev.target.value })} onKeyDown={(ev) => ev.key === 'Enter' && salvar()} placeholder="Ex.: 1000" /></label>
        ) : (
          <div className="stack" style={{ gap: 10 }}>
            <p className="small muted">{emp.nome} cobra de formas diferentes. Informe o que ele mandou de <b>cada tipo</b>: os pacotes entram no estoque do cliente (para distribuir) e o valor de cada tipo é calculado pela regra dele.</p>
            {linhas.map(({ m, rec }) => { const t = v(m.id); return (
              <div key={m.id} style={{ borderTop: '1px solid var(--line)', paddingTop: 10 }}>
                <div className="row between small" style={{ gap: 8, flexWrap: 'wrap' }}><b>{m.nome}</b><span className="muted">recebe <b className="up">{brl(rec)}</b></span></div>
                <div className="row" style={{ gap: 12, flexWrap: 'wrap', marginTop: 6 }}>
                  <label className="small row" style={{ gap: 6 }}>Notas<input className="cel" inputMode="numeric" value={t.nfs} onChange={(ev) => setTipos({ ...tipos, [m.id]: { ...t, nfs: ev.target.value } })} aria-label={`Notas de ${m.nome}`} /></label>
                  <label className="small row" style={{ gap: 6 }}>Pacotes<input className="cel" inputMode="numeric" value={t.qtd} onChange={(ev) => setTipos({ ...tipos, [m.id]: { ...t, qtd: ev.target.value } })} aria-label={`Pacotes de ${m.nome}`} /></label>
                  {m.pct > 0 && <label className="small row" style={{ gap: 6 }}>Valor-base (frete)<span style={{ width: 120 }}><Money valor={t.base} onChange={(x) => setTipos({ ...tipos, [m.id]: { ...t, base: x } })} /></span></label>}
                </div>
              </div>
            ); })}
            <div className="row between" style={{ borderTop: '1px solid var(--line)', paddingTop: 8 }}><span className="small"><b>{num(totalPac)}</b> pacote(s) entram no estoque</span><span className="small">recebe <b className="up">{brl(totalRec)}</b></span></div>
          </div>
        )}
        <label className="f">Dia em que chegou<input className="inp" type="date" value={f.data} onChange={(ev) => setF({ ...f, data: ev.target.value })} /></label>
        {mods.length === 0 && <label className="f">Anotação (opcional)<input className="inp" value={f.obs} onChange={(ev) => setF({ ...f, obs: ev.target.value })} placeholder="Ex.: carga de segunda" /></label>}
        <div className="row acoes"><button className="btn ac" disabled={!pode} onClick={salvar}><Icon n="check" size={18} /> Lançar entrada</button><button className="btn" onClick={fechar}>Cancelar</button></div>
      </div>
    </Modal>
  );
}
