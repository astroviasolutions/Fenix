import { useMemo, useState } from 'react';
import { addDias, brl, dataBR, hoje, num, painelEmpresas, PERIODOS, pct, periodo, quinzena } from '../lib.js';
import { useStore } from '../store.js';
import { Chips, Vazio } from '../ui.jsx';
import { MOTIVOS } from './ocorrencias.jsx';

/* cores: laranja da marca = o principal; verde = entregue (bom); âmbar = atenção; cinza = encerrado. Sempre com legenda e número. */
const COR = { saiu: 'color-mix(in srgb, var(--ac) 28%, transparent)', ent: 'var(--ac)', ok: '#2fbf71', rua: 'var(--ac)', base: '#f5a524', enc: '#8d8d8d', paga: '#8d8d8d' };
const OPCOES_PER = [...PERIODOS, ['custom', 'Escolher datas']];
const grande = { font: 'italic 800 28px var(--f1)', fontVariantNumeric: 'tabular-nums' };
const lista = (ini, fim) => { const r = []; for (let d = ini; d <= fim && r.length < 400; d = addDias(d, 1)) r.push(d); return r; };

const Legenda = ({ itens }) => (
  <div className="row" style={{ gap: 14, flexWrap: 'wrap', marginBottom: 8 }}>
    {itens.map(([cor, nome]) => <span key={nome} className="small row" style={{ gap: 6 }}><i style={{ width: 10, height: 10, borderRadius: 3, background: cor, display: 'inline-block' }} />{nome}</span>)}
  </div>
);

/* colunas por dia: barra clara = saiu, barra forte = entregues */
function Colunas({ dados }) {
  const max = Math.max(...dados.map((d) => Math.max(d.a, d.b)), 1);
  const passo = Math.ceil(dados.length / 12);
  return (
    <div style={{ position: 'relative', paddingLeft: 40 }}>
      {[1, 0.5, 0].map((f) => <div key={f} style={{ position: 'absolute', left: 0, right: 0, bottom: 22 + f * 170, borderTop: f ? '1px dashed var(--line)' : '1px solid var(--line)' }}><span className="small muted" style={{ position: 'absolute', left: 0, top: -9, background: 'transparent' }}>{num(Math.round(max * f))}</span></div>)}
      <div className="row" style={{ gap: 3, alignItems: 'flex-end', height: 192, paddingBottom: 22, position: 'relative' }} role="img" aria-label="Pacotes que saíram e entregues por dia">
        {dados.map((d, i) => (
          <div key={d.k} title={`${d.t}: saiu ${d.a} · entregues ${d.b}`} style={{ flex: 1, minWidth: 4, height: '100%', position: 'relative', display: 'flex', alignItems: 'flex-end' }}>
            <div style={{ position: 'absolute', left: 0, right: 0, bottom: 0, height: `${(d.a / max) * 100}%`, background: COR.saiu, borderRadius: '4px 4px 0 0' }} />
            <div style={{ position: 'absolute', left: '18%', right: '18%', bottom: 0, height: `${(d.b / max) * 100}%`, background: COR.ent, borderRadius: '4px 4px 0 0' }} />
            {i % passo === 0 && <span className="small muted" style={{ position: 'absolute', bottom: -20, left: 0, whiteSpace: 'nowrap' }}>{d.t}</span>}
          </div>
        ))}
      </div>
    </div>
  );
}

/* barras horizontais com número ao lado; `itens`: [{ nome, v, v2?, sub? }] */
function BarrasH({ itens, cor = COR.ent, cor2 = COR.saiu, vazio = 'Sem dados no período.' }) {
  const max = Math.max(...itens.map((i) => Math.max(i.v, i.v2 || 0)), 1);
  if (!itens.length) return <p className="muted">{vazio}</p>;
  return (
    <div className="stack" style={{ gap: 12 }}>
      {itens.map((i) => (
        <div key={i.nome} title={`${i.nome}: ${i.v}${i.v2 != null ? ` de ${i.v2}` : ''}`}>
          <div className="row between small"><b>{i.nome}</b><span><b>{num(i.v)}</b>{i.v2 != null && <span className="muted"> de {num(i.v2)}</span>}{i.sub && <span className="muted"> · {i.sub}</span>}</span></div>
          <div style={{ position: 'relative', height: 10, borderRadius: 6, background: 'var(--line)', marginTop: 4, overflow: 'hidden' }}>
            {i.v2 != null && <div style={{ position: 'absolute', inset: 0, width: `${(i.v2 / max) * 100}%`, background: cor2, borderRadius: 6 }} />}
            <div style={{ position: 'absolute', inset: 0, width: `${(i.v / max) * 100}%`, background: cor, borderRadius: 6 }} />
          </div>
        </div>
      ))}
    </div>
  );
}

export default function Dashboard() {
  const S = useStore();
  const h = hoje();
  const [per, setPer] = useState(() => { try { return localStorage.getItem('fenix_painel_per') || 'quinzena'; } catch { return 'quinzena'; } });
  const [custom, setCustom] = useState({ ini: quinzena(h).ini, fim: h });
  const mudar = (v) => { setPer(v); try { localStorage.setItem('fenix_painel_per', v); } catch { /* sem storage */ } };
  const q = useMemo(() => (per === 'custom' ? { ini: custom.ini <= custom.fim ? custom.ini : custom.fim, fim: custom.ini <= custom.fim ? custom.fim : custom.ini } : periodo(per)), [per, custom]);
  const cards = useMemo(() => painelEmpresas(S, q, h), [S, q, h]);

  const D = useMemo(() => {
    const regs = (S.contagens || []).filter((c) => c.data >= q.ini && c.data <= q.fim);
    const porDia = new Map(lista(q.ini, q.fim).map((d) => [d, { k: d, t: dataBR(d).slice(0, 5), a: 0, b: 0 }]));
    const porMot = new Map();
    const motivos = {};
    for (const c of regs) {
      const dd = porDia.get(c.data); if (dd) { dd.a += c.saiu || 0; dd.b += c.qtd || 0; }
      const m = porMot.get(c.motoristaId) || { saiu: 0, ent: 0 }; m.saiu += c.saiu || 0; m.ent += c.qtd || 0; porMot.set(c.motoristaId, m);
      for (const o of c.ocorrencias || []) motivos[o.motivo] = (motivos[o.motivo] || 0) + o.qtd;
    }
    const dias = [...porDia.values()]; const dias2 = dias.length > 45 ? dias.slice(-45) : dias;
    return { dias: dias2, cortado: dias.length > 45, porMot, motivos };
  }, [S.contagens, q]);

  if (!S.empresas.length) return <div className="card"><Vazio titulo="Sem dados ainda" texto="Lance a contagem e as entradas para o dashboard ganhar vida." /></div>;

  const t = (f) => cards.reduce((s, c) => s + f(c), 0);
  const saiu = D.dias.reduce((s, d) => s + d.a, 0), ent = t((c) => c.entreguesQ), recebe = t((c) => c.recebe), paga = t((c) => c.paga);
  const taxa = saiu ? Math.min(ent / saiu, 1) : null;
  const nomeM = (id) => S.motoristas.find((m) => m.id === id)?.nome || '—';
  const ranking = [...D.porMot.entries()].filter(([, v]) => v.ent || v.saiu).sort((a, b) => b[1].ent - a[1].ent).map(([id, v]) => ({ nome: nomeM(id), v: v.ent, v2: v.saiu || undefined, sub: v.saiu ? pct(Math.min(v.ent / v.saiu, 1)) : undefined }));
  const estoque = { ent: t((c) => c.entregues), enc: t((c) => c.encerrados), rua: t((c) => c.emRota), aguardando: t((c) => c.aguardando), voltaram: t((c) => c.voltaram) };
  const seg = [[COR.ok, 'Entregues', estoque.ent], [COR.enc, 'Devolvidos / avaria', estoque.enc], [COR.rua, 'Com motoristas hoje', estoque.rua], [COR.base, 'Aguardando distribuir', estoque.aguardando], ['#e0642e', 'Voltaram da rua', estoque.voltaram]].filter((x) => x[2] > 0);
  const totalSeg = seg.reduce((s, x) => s + x[2], 0);
  const motItens = MOTIVOS.filter(([k]) => D.motivos[k]).map(([k, nome]) => ({ nome, v: D.motivos[k] })).sort((a, b) => b.v - a.v);
  const dinheiro = cards.filter((c) => c.recebe || c.paga);

  return (
    <div className="stack">
      <div className="card">
        <Chips valor={per} onChange={mudar} opcoes={OPCOES_PER} />
        {per === 'custom' && (
          <div className="row" style={{ gap: 12, flexWrap: 'wrap', marginTop: 12, alignItems: 'flex-end' }}>
            <label className="f">De<input className="inp" type="date" value={custom.ini} onChange={(e) => e.target.value && setCustom({ ...custom, ini: e.target.value })} /></label>
            <label className="f">Até<input className="inp" type="date" value={custom.fim} onChange={(e) => e.target.value && setCustom({ ...custom, fim: e.target.value })} /></label>
          </div>
        )}
        <p className="small muted" style={{ marginTop: 10 }}>Período: <b>{dataBR(q.ini)} a {dataBR(q.fim)}</b></p>
      </div>

      <div className="card">
        <div className="row" style={{ gap: 30, flexWrap: 'wrap' }}>
          <span><span className="small muted">Saíram</span><br /><b style={grande}>{num(saiu)}</b></span>
          <span><span className="small muted">Entregues</span><br /><b className="up" style={grande}>{num(ent)}</b></span>
          <span><span className="small muted">Taxa de entrega</span><br /><b style={grande}>{taxa == null ? '—' : pct(taxa)}</b></span>
          <span><span className="small muted">Na base</span><br /><b className={t((c) => c.naBase) ? 'warn' : 'up'} style={grande}>{num(t((c) => c.naBase))}</b></span>
          <span><span className="small muted">Recebe</span><br /><b style={grande}>{brl(recebe)}</b></span>
          <span><span className="small muted">Paga aos motoristas</span><br /><b style={grande}>{brl(paga)}</b></span>
          <span><span className="small muted">Fica</span><br /><b className={recebe - paga < 0 ? 'down' : 'up'} style={grande}>{brl(recebe - paga)}</b></span>
        </div>
      </div>

      <div className="card">
        <h2>Pacotes por dia</h2>
        <p className="sub">{D.cortado ? 'Últimos 45 dias do período. ' : ''}Passe o mouse numa coluna para ver os números.</p>
        <Legenda itens={[[COR.saiu, 'Saíram'], [COR.ent, 'Entregues']]} />
        {saiu || ent ? <Colunas dados={D.dias} /> : <p className="muted">Nada lançado neste período.</p>}
      </div>

      <div className="grid g2">
        <div className="card">
          <h2>Onde estão todos os pacotes</h2>
          <p className="sub">Tudo que os clientes enviaram, por situação.</p>
          {totalSeg ? (
            <>
              <div className="row" style={{ gap: 2, height: 22 }} role="img" aria-label="Distribuição dos pacotes por situação">
                {seg.map(([cor, nome, v]) => <div key={nome} title={`${nome}: ${num(v)}`} style={{ width: `${(v / totalSeg) * 100}%`, height: 22, background: cor, borderRadius: 6, minWidth: 4 }} />)}
              </div>
              <div className="stack" style={{ gap: 6, marginTop: 12 }}>
                {seg.map(([cor, nome, v]) => <div key={nome} className="row between small"><span className="row" style={{ gap: 6 }}><i style={{ width: 10, height: 10, borderRadius: 3, background: cor, display: 'inline-block' }} />{nome}</span><b>{num(v)} <span className="muted">· {pct(v / totalSeg)}</span></b></div>)}
              </div>
            </>
          ) : <p className="muted">Lance a entrada dos clientes no Painel para ver a distribuição.</p>}
        </div>
        <div className="card">
          <h2>Por que ficou na base</h2>
          <p className="sub">Motivos registrados no período.</p>
          <BarrasH itens={motItens} cor={COR.base} vazio="Nenhum motivo registrado no período." />
        </div>
      </div>

      <div className="grid g2">
        <div className="card">
          <h2>Por cliente</h2>
          <p className="sub">Entregues sobre o que o cliente enviou (total).</p>
          <Legenda itens={[[COR.ent, 'Entregues'], [COR.saiu, 'Enviou']]} />
          <BarrasH itens={cards.filter((c) => c.entrou || c.entregues).map((c) => ({ nome: c.empresa.nome, v: c.entregues, v2: c.entrou || undefined, sub: c.entrou ? pct(Math.min(c.entregues / c.entrou, 1)) : undefined }))} />
        </div>
        <div className="card">
          <h2>Ranking de motoristas</h2>
          <p className="sub">Entregues no período, sobre o que saiu com cada um.</p>
          <Legenda itens={[[COR.ent, 'Entregues'], [COR.saiu, 'Saiu']]} />
          <BarrasH itens={ranking} />
        </div>
      </div>

      <div className="card">
        <h2>Dinheiro por cliente</h2>
        <p className="sub">O que cada cliente paga e o que vai para os motoristas, no período.</p>
        <Legenda itens={[[COR.ent, 'Recebe do cliente'], [COR.paga, 'Paga aos motoristas']]} />
        {dinheiro.length === 0 ? <p className="muted">Sem valores no período. Confira a tarifa dos clientes em Ajustes.</p> : (
          <div className="stack" style={{ gap: 14 }}>
            {dinheiro.map((c) => { const m = Math.max(...dinheiro.map((x) => Math.max(x.recebe, x.paga)), 1); return (
              <div key={c.empresa.id} title={`${c.empresa.nome}: recebe ${brl(c.recebe)} · paga ${brl(c.paga)}`}>
                <div className="row between small"><b>{c.empresa.nome}</b><span>fica <b className={c.fica < 0 ? 'down' : 'up'}>{brl(c.fica)}</b></span></div>
                {[[c.recebe, COR.ent, 'recebe'], [c.paga, COR.paga, 'paga']].map(([v, cor, n]) => (
                  <div key={n} className="row" style={{ gap: 8, marginTop: 4, alignItems: 'center' }}>
                    <div style={{ flex: 1, height: 8, borderRadius: 6, background: 'var(--line)', overflow: 'hidden' }}><div style={{ width: `${(v / m) * 100}%`, height: '100%', background: cor, borderRadius: 6 }} /></div>
                    <span className="small" style={{ width: 110, textAlign: 'right' }}>{brl(v)}</span>
                  </div>
                ))}
              </div>
            ); })}
          </div>
        )}
      </div>
    </div>
  );
}
