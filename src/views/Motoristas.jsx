import { useEffect, useState } from 'react';
import { dataBR, hoje, notasMotorista, num, PERIODOS, periodo } from '../lib.js';
import { consumirNav } from '../nav.js';
import { marcarVisto } from '../lembretes.js';
import { act, urlAnexo, useStore } from '../store.js';
import { Chips, Icon } from '../ui.jsx';

const grande = { font: 'italic 800 26px var(--f1)', fontVariantNumeric: 'tabular-nums' };
const OPCOES_PER = [...PERIODOS, ['custom', 'Escolher datas']];

/* Abre ou baixa o anexo de uma NF (link temporário). */
export async function abrirAnexo(n, baixar = false, nomeM = '') {
  try {
    const ext = (n.arquivo || '').split('.').pop() || 'jpg';
    const u = await urlAnexo(n.arquivo, baixar ? `NF-${n.numero}${nomeM ? `-${nomeM.replace(/\s+/g, '-')}` : ''}.${ext}` : undefined);
    if (u) window.open(u, '_blank', 'noopener'); else window.alert('Na demonstração o arquivo não fica guardado.');
  } catch (e) { window.alert(e.message || 'Não foi possível abrir o anexo.'); }
}

/* Motoristas: o que cada um enviou (notas fiscais com anexo) e quanto entregou, para o dono tratar, baixar e conferir. */
export default function Motoristas({ ir }) {
  const S = useStore();
  const h = hoje();
  const [inicial] = useState(() => consumirNav() || {});
  const [mot, setMot] = useState(inicial.motorista || '');
  const [per, setPer] = useState('quinzena');
  const [custom, setCustom] = useState({ ini: periodo('quinzena').ini, fim: h });
  const [sit, setSit] = useState('todas');
  const [busca, setBusca] = useState('');
  useEffect(() => { marcarVisto(); }, []);   // abrir esta tela = ver as notas novas
  const q = per === 'custom' ? { ini: custom.ini <= custom.fim ? custom.ini : custom.fim, fim: custom.ini <= custom.fim ? custom.fim : custom.ini } : periodo(per);
  const nomeM = (id) => S.motoristas.find((m) => m.id === id)?.nome || '—', nomeE = (id) => S.empresas.find((e) => e.id === id)?.nome || '—';
  const entregues = (id) => (S.contagens || []).filter((c) => c.motoristaId === id && c.data >= q.ini && c.data <= q.fim).reduce((t, c) => t + (c.qtd || 0), 0);
  const saiu = (id) => (S.contagens || []).filter((c) => c.motoristaId === id && c.data >= q.ini && c.data <= q.fim).reduce((t, c) => t + (c.saiu || 0), 0);
  const resumos = S.motoristas.map((m) => ({ m, nf: notasMotorista(S, m.id, q.ini, q.fim), ent: entregues(m.id), saiu: saiu(m.id) }));
  const nb = busca.trim().toLowerCase();
  const lista = (S.notas || [])
    .filter((n) => n.data >= q.ini && n.data <= q.fim && (!mot || n.motoristaId === mot) && (sit === 'todas' || n.status === sit) && (!nb || `${n.numero} ${nomeM(n.motoristaId)} ${nomeE(n.empresaId)} ${n.obs || ''}`.toLowerCase().includes(nb)))
    .sort((a, b) => b.data.localeCompare(a.data) || (b.criadoEm || '').localeCompare(a.criadoEm || ''));
  const mostrados = resumos.filter((r) => !mot || r.m.id === mot);

  return (
    <div className="stack">
      <div className="card">
        <div className="row between" style={{ gap: 12, flexWrap: 'wrap' }}>
          <Chips valor={per} onChange={setPer} opcoes={OPCOES_PER} />
          <button className="btn" onClick={() => ir('relatorios', { motorista: mot })}><Icon n="print" size={18} /> Relatórios (PDF / Excel)</button>
        </div>
        {per === 'custom' && (
          <div className="row" style={{ gap: 12, flexWrap: 'wrap', marginTop: 12 }}>
            <label className="f">De<input className="inp" type="date" value={custom.ini} onChange={(e) => e.target.value && setCustom({ ...custom, ini: e.target.value })} /></label>
            <label className="f">Até<input className="inp" type="date" value={custom.fim} onChange={(e) => e.target.value && setCustom({ ...custom, fim: e.target.value })} /></label>
          </div>
        )}
        <p className="small muted" style={{ marginTop: 10 }}>Período: <b>{dataBR(q.ini)} a {dataBR(q.fim)}</b>. As notas são as que o <b>motorista envia</b> pelo login dele; você só trata, baixa o anexo e confere.</p>
        <div style={{ marginTop: 8 }}>
          <span className="small muted">Motorista:</span>{' '}
          <Chips valor={mot} onChange={setMot} opcoes={[['', 'Todos'], ...S.motoristas.map((m) => [m.id, m.nome])]} />
        </div>
      </div>

      <div className="grid g2">
        {mostrados.map(({ m, nf, ent, saiu: sa }) => {
          const dif = nf.volumesEntregues - ent;
          return (
            <div className="card" key={m.id}>
              <div className="row between" style={{ gap: 8, flexWrap: 'wrap' }}>
                <h2 style={{ margin: 0 }}>{m.nome}</h2>
                <button className="btn sm" onClick={() => setMot(mot === m.id ? '' : m.id)}>{mot === m.id ? 'Ver todos' : 'Ver só as notas dele'}</button>
              </div>
              <div className="row" style={{ gap: 24, flexWrap: 'wrap', margin: '12px 0 6px' }}>
                <span><span className="small muted">Notas enviadas</span><br /><b style={grande}>{num(nf.n)}</b></span>
                <span><span className="small muted">Pendentes</span><br /><b className={nf.pendentes ? 'warn' : 'up'} style={grande}>{num(nf.pendentes)}</b></span>
                <span><span className="small muted">Volumes das notas</span><br /><b style={grande}>{num(nf.volumes)}</b></span>
              </div>
              <div className="list">
                <div className="item"><span>Pacotes entregues (Contagem)</span><b className="up">{num(ent)}</b></div>
                <div className="item"><span>Volumes das notas já entregues</span><b>{num(nf.volumesEntregues)}</b></div>
                <div className="item"><span>Diferença (notas − Contagem)</span><b className={dif ? 'warn' : 'up'}>{dif === 0 ? '✔ bate' : `${dif > 0 ? '+' : ''}${num(dif)}`}</b></div>
                {sa > 0 && <div className="item"><span>Saíram com ele</span><b>{num(sa)}</b></div>}
              </div>
            </div>
          );
        })}
      </div>

      <div className="card">
        <div className="row between" style={{ gap: 10, flexWrap: 'wrap', marginBottom: 10 }}>
          <h2 style={{ margin: 0 }}>Notas fiscais enviadas ({lista.length})</h2>
          <div className="row" style={{ gap: 10, flexWrap: 'wrap' }}>
            <Chips valor={sit} onChange={setSit} opcoes={[['todas', 'Todas'], ['pendente', 'Pendentes'], ['entregue', 'Entregues']]} />
            <input className="inp" placeholder="Buscar NF, cliente…" value={busca} onChange={(e) => setBusca(e.target.value)} style={{ width: 200 }} aria-label="Buscar nota" />
          </div>
        </div>
        {lista.length === 0 ? <p className="muted">Nenhuma nota neste período e filtro. Os motoristas enviam pelo login deles.</p> : (
          <div className="tbl-wrap"><table className="tbl"><thead><tr><th>Dia</th><th>Motorista</th><th>Cliente</th><th>NF</th><th className="r">Volumes</th><th>Anexo</th><th>Situação</th><th /></tr></thead><tbody>
            {lista.map((n) => (
              <tr key={n.id}>
                <td>{dataBR(n.data).slice(0, 5)}</td><td><b>{nomeM(n.motoristaId)}</b></td><td>{nomeE(n.empresaId)}</td>
                <td>{n.numero}{n.obs ? <span className="muted small"> · {n.obs}</span> : null}</td><td className="r">{num(n.volumes)}</td>
                <td>{n.arquivo ? <div className="row" style={{ gap: 6 }}><button className="btn sm" onClick={() => abrirAnexo(n, false, nomeM(n.motoristaId))}>📎 Ver</button><button className="btn sm" onClick={() => abrirAnexo(n, true, nomeM(n.motoristaId))}>⬇ Baixar</button></div> : <span className="muted small">sem anexo</span>}</td>
                <td>{n.status === 'entregue' ? <span className="up">✔ Entregue</span> : <b className="warn">Pendente</b>}</td>
                <td><div className="row" style={{ gap: 6 }}>
                  <button className="btn sm" onClick={() => act.nfStatus(n.id, n.status === 'entregue' ? 'pendente' : 'entregue')}>{n.status === 'entregue' ? 'Desfazer' : 'Marcar entregue'}</button>
                  <button className="btn sm danger" onClick={() => { if (window.confirm(`Apagar a NF ${n.numero} de ${nomeM(n.motoristaId)}${n.arquivo ? ' e o anexo dela' : ''}? Não tem como desfazer.`)) act.nfDel(n.id, n.arquivo); }} aria-label="Apagar NF"><Icon n="x" size={14} /></button>
                </div></td>
              </tr>
            ))}
          </tbody></table></div>
        )}
      </div>
    </div>
  );
}
