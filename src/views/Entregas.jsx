import { useMemo, useState } from 'react';
import { dataBR, STATUS } from '../lib.js';
import { act, useStore } from '../store.js';
import { Chips, Icon, Modal, OcultarBtn, Vazio } from '../ui.jsx';
import BaixaLote from './BaixaLote.jsx';

const tom = (s) => (s === 'entregue' ? 'ok' : s === 'pendente' ? '' : 'bad');

export default function Entregas() {
  const S = useStore();
  const [st, setSt] = useState('todas');
  const [rom, setRom] = useState('');
  const [mot, setMot] = useState('');
  const [lim, setLim] = useState(60);
  const [sel, setSel] = useState(null);
  const [marc, setMarc] = useState(() => new Set());

  const base = useMemo(() => S.paradas.filter((p) => (!rom || p.romaneioId === rom) && (!mot || (mot === '_' ? !p.motoristaId : p.motoristaId === mot))), [S.paradas, rom, mot]);
  const cont = useMemo(() => { const c = { todas: base.length }; for (const k of Object.keys(STATUS)) c[k] = 0; for (const p of base) c[p.status]++; return c; }, [base]);
  const lista = useMemo(() => (st === 'todas' ? base : base.filter((p) => p.status === st)), [base, st]);
  const romsOrd = useMemo(() => [...S.romaneios].sort((a, b) => b.data.localeCompare(a.data)), [S.romaneios]);
  const nomeM = (id) => S.motoristas.find((m) => m.id === id)?.nome || 'Sem motorista';
  const parada = sel && S.paradas.find((p) => p.id === sel);
  const romDe = (p) => S.romaneios.find((r) => r.id === p.romaneioId);

  if (!S.paradas.length) return <div className="card"><Vazio titulo="Sem entregas" texto="As paradas aparecem aqui depois que você importar um romaneio." /></div>;

  return (
    <div className="stack">
      <BaixaLote />
      <div className="card">
        <div className="stack">
          <Chips valor={st} onChange={(v) => { setSt(v); setLim(60); }} opcoes={[['todas', 'Todas', cont.todas], ...Object.entries(STATUS).map(([k, r]) => [k, r, cont[k]])]} />
          <div className="form">
            <label className="f">Romaneio<select className="sel" value={rom} onChange={(e) => setRom(e.target.value)}><option value="">Todos os romaneios</option>{romsOrd.map((r) => <option key={r.id} value={r.id}>{dataBR(r.data)} · {S.empresas.find((e) => e.id === r.empresaId)?.nome}{r.finalizado ? ' · finalizado' : ''}</option>)}</select></label>
            <label className="f">Motorista<select className="sel" value={mot} onChange={(e) => setMot(e.target.value)}><option value="">Todos os motoristas</option><option value="_">Sem motorista</option>{S.motoristas.map((m) => <option key={m.id} value={m.id}>{m.nome}</option>)}</select></label>
          </div>
        </div>
      </div>

      <div className="card">
        <div className="row between" style={{ gap: 8 }}><h2>Paradas ({lista.length})</h2><OcultarBtn id="par:lista" rotulo="lista" /></div>
        <p className="sub">{lista.reduce((t, p) => t + p.pacotes.length, 0)} pacotes · toque numa parada para ver os detalhes · marque várias para dar baixa de uma vez</p>
        <div className="row" style={{ gap: 10, flexWrap: 'wrap', marginBottom: 8 }}>
          <button className="btn sm" onClick={() => setMarc(new Set(lista.map((p) => p.id)))}>Marcar as {lista.length} do filtro</button>
          {marc.size > 0 && <button className="btn sm" onClick={() => setMarc(new Set())}>Limpar ({marc.size})</button>}
        </div>
        {marc.size > 0 && (
          <div className="card dest" style={{ padding: 14, marginBottom: 10 }}>
            <p className="k-l">{marc.size} parada(s) marcada(s) · {S.paradas.filter((p) => marc.has(p.id)).reduce((t, p) => t + p.pacotes.length, 0)} pacotes — marcar como:</p>
            <div className="chips" style={{ marginTop: 6 }}>{Object.entries(STATUS).map(([k, r]) => <button key={k} className="chip" onClick={() => { act.baixarLote([...marc].map((id) => ({ id, status: k }))); setMarc(new Set()); }}>{r}</button>)}</div>
            <div className="row" style={{ marginTop: 10 }}><button className="btn sm danger" onClick={() => { if (window.confirm(`Excluir ${marc.size} parada(s) marcada(s)? Não tem como desfazer.`)) { act.excluirParadas([...marc]); setMarc(new Set()); } }}><Icon n="x" size={14} /> Excluir as {marc.size} marcadas</button></div>
          </div>
        )}
        {!lista.length ? <p className="muted">Nenhuma parada com esse filtro.</p> : (
          <div className="list">
            {lista.slice(0, lim).map((p) => (
              <div key={p.id} className="row" style={{ gap: 10, alignItems: 'center' }}>
              <input type="checkbox" style={{ width: 20, height: 20, accentColor: 'var(--ac)' }} checked={marc.has(p.id)} onChange={() => setMarc((m) => { const n = new Set(m); n.has(p.id) ? n.delete(p.id) : n.add(p.id); return n; })} aria-label={`Marcar ${p.endereco}`} />
              <button className="item" style={{ flex: 1, background: 'none', border: 0, textAlign: 'left', cursor: 'pointer' }} onClick={() => setSel(p.id)}>
                <span><b>{p.endereco}</b><br /><span className="muted small">{[p.bairro, p.cidade].filter(Boolean).join(' · ')} · {p.cliente || 'Cliente'} · {p.pacotes.length} pacote(s)</span></span>
                <span className="row"><span className="muted small">{nomeM(p.motoristaId)}</span><span className={`tag ${tom(p.status)}`}>{STATUS[p.status]}</span></span>
              </button>
              </div>
            ))}
          </div>
        )}
        {lista.length > lim && <div className="row" style={{ justifyContent: 'center', marginTop: 12 }}><button className="btn" onClick={() => setLim(lim + 100)}>Mostrar mais</button></div>}
      </div>

      <Modal aberto={!!parada} fechar={() => setSel(null)} titulo="Detalhe da parada">
        {parada && (
          <div className="stack">
            <div><b>{parada.endereco}</b><p className="muted small">{[parada.bairro, parada.cidade].filter(Boolean).join(' · ')}</p><p className="muted small">{parada.cliente} · romaneio de {dataBR(romDe(parada)?.data)}</p></div>
            <div><p className="k-l">Pacotes ({parada.pacotes.length})</p><p className="small">{parada.pacotes.join(' · ')}</p></div>
            <label className="f">Motorista<select className="sel" value={parada.motoristaId || ''} onChange={(e) => act.upd('paradas', parada.id, { motoristaId: e.target.value || null })}><option value="">Sem motorista</option>{S.motoristas.map((m) => <option key={m.id} value={m.id}>{m.nome}</option>)}</select></label>
            <div><p className="k-l">Situação</p><Chips valor={parada.status} onChange={(v) => (v === 'pendente' ? act.desfazer(parada.id) : act.baixar(parada.id, v, parada.gps))} opcoes={Object.entries(STATUS)} /></div>
            {parada.baixaEm && <p className="small muted">Baixa em {dataBR(parada.baixaEm)} {parada.baixaEm.slice(11, 16)}{parada.gps && <> · <a href={`https://www.google.com/maps?q=${parada.gps.lat},${parada.gps.lng}`} target="_blank" rel="noreferrer">ver posição</a></>}</p>}
            <div className="row"><button className="btn" onClick={() => setSel(null)}>Fechar</button><button className="btn danger" onClick={() => { if (window.confirm('Excluir esta parada? Não tem como desfazer.')) { act.excluirParadas([parada.id]); setSel(null); } }}>Excluir parada</button></div>
          </div>
        )}
      </Modal>
    </div>
  );
}
