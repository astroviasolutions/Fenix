import { useMemo, useState } from 'react';
import { brl, dataBR, hoje, num, painelEmpresas, pct, quinzena, receitaModalidade, resumoModalidades, temModalidades, valorPacote } from '../lib.js';
import { useStore } from '../store.js';
import { Vazio } from '../ui.jsx';
import TiposCobranca from './TiposCobranca.jsx';

const MESES = ['Jan', 'Fev', 'Mar', 'Abr', 'Mai', 'Jun', 'Jul', 'Ago', 'Set', 'Out', 'Nov', 'Dez'];
const SEM = ['Dom', 'Seg', 'Ter', 'Qua', 'Qui', 'Sex', 'Sáb'];
/* laranja da marca primeiro (principal); depois cores bem separadas, sempre na mesma ordem */
const SERIE = ['#ff7a1a', '#f5c542', '#2fbf71', '#4f9dff', '#e56fb0', '#9a9a9a'];
const CINZA = '#8d8d8d';
const grande = { font: 'italic 800 26px var(--f1)', fontVariantNumeric: 'tabular-nums' };
const num0 = (n) => Math.round(n || 0);

/* ---------- peças ---------- */
function Filtro({ titulo, itens, sel, alternar, limpar }) {
  return (
    <div style={{ flex: '1 1 220px', minWidth: 0 }}>
      <div className="row between small" style={{ marginBottom: 6 }}><b className="muted">{titulo}</b>{sel.size > 0 && <button className="btn sm" onClick={limpar}>Limpar</button>}</div>
      <div className="chips">
        {itens.map(([id, nome]) => <button key={id} type="button" className={`chip${sel.has(id) ? ' on' : ''}`} aria-pressed={sel.has(id)} onClick={() => alternar(id)}>{nome}</button>)}
      </div>
    </div>
  );
}
const Pills = ({ opcoes, valor, onChange }) => (
  <div className="chips" role="group">{opcoes.map(([v, r]) => <button key={v} type="button" className={`chip${valor === v ? ' on' : ''}`} aria-pressed={valor === v} onClick={() => onChange(v)}>{r}</button>)}</div>
);
const Titulo = ({ children, direita }) => (
  <div className="row between" style={{ gap: 8, flexWrap: 'wrap', marginBottom: 10 }}>
    <span style={{ background: 'var(--ac)', color: 'var(--on-ac, #1a0a00)', font: '700 14px var(--f2)', padding: '6px 14px', borderRadius: 8 }}>{children}</span>{direita}
  </div>
);
function Kpi({ rotulo, valor, delta, cls = '' }) {
  return (
    <div className="card" style={{ padding: 0, overflow: 'hidden' }}>
      <div style={{ background: 'var(--ac)', color: 'var(--on-ac, #1a0a00)', font: '700 13px var(--f2)', padding: '8px 12px', textAlign: 'center' }}>{rotulo}</div>
      <div style={{ padding: '14px 12px', textAlign: 'center' }}>
        <b className={cls} style={grande}>{valor}</b>
        {delta != null && Number.isFinite(delta) && <div className={`small ${delta >= 0 ? 'up' : 'down'}`}>{delta >= 0 ? '▲' : '▼'} {Math.abs(Math.round(delta * 100))}% vs. período anterior</div>}
      </div>
    </div>
  );
}
function BarrasH({ itens, fmt, vazio = 'Sem dados.' }) {
  if (!itens.length) return <p className="muted">{vazio}</p>;
  const max = Math.max(...itens.map((i) => Math.abs(i.v)), 1);
  return (
    <div className="stack" style={{ gap: 9 }}>
      {itens.map((i, k) => (
        <div key={i.nome} title={`${i.nome}: ${fmt(i.v)}`} style={{ display: 'grid', gridTemplateColumns: 'minmax(70px, 28%) 1fr auto', gap: 10, alignItems: 'center' }}>
          <span className="small" style={{ overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{k === 0 && '🥇 '}<b>{i.nome}</b></span>
          <div style={{ height: 12, borderRadius: 6, background: 'var(--line)', overflow: 'hidden' }}><div style={{ width: `${(Math.abs(i.v) / max) * 100}%`, height: '100%', borderRadius: 6, background: 'linear-gradient(90deg, #b8480a, var(--ac))' }} /></div>
          <b className="small" style={{ minWidth: 70, textAlign: 'right' }}>{fmt(i.v)}</b>
        </div>
      ))}
    </div>
  );
}
function Colunas({ itens, fmt, destaque }) {
  const max = Math.max(...itens.map((i) => i.v), 1);
  return (
    <div className="row" style={{ gap: 6, alignItems: 'flex-end', height: 190, paddingTop: 18 }} role="img" aria-label="Colunas">
      {itens.map((i, k) => (
        <div key={i.nome} title={`${i.nome}: ${fmt(i.v)}`} style={{ flex: 1, minWidth: 0, height: '100%', display: 'flex', flexDirection: 'column', justifyContent: 'flex-end', alignItems: 'center' }}>
          <span className="small" style={{ marginBottom: 4, whiteSpace: 'nowrap' }}>{i.v ? fmt(i.v) : ''}</span>
          <div style={{ width: '70%', height: `${(i.v / max) * 78}%`, minHeight: i.v ? 3 : 0, borderRadius: '6px 6px 0 0', background: k === destaque ? 'var(--ac)' : 'linear-gradient(180deg, var(--ac), #b8480a)' }} />
          <span className="small muted" style={{ marginTop: 6 }}>{i.nome}</span>
        </div>
      ))}
    </div>
  );
}
function Rosca({ itens, fmt }) {
  const total = itens.reduce((s, i) => s + i.v, 0);
  if (!total) return <p className="muted">Sem dados.</p>;
  const R = 52, C = 2 * Math.PI * R; let acc = 0;
  return (
    <div className="row" style={{ gap: 18, alignItems: 'center', flexWrap: 'wrap' }}>
      <svg viewBox="0 0 140 140" width="150" height="150" role="img" aria-label="Participação">
        <g transform="rotate(-90 70 70)">
          {itens.map((i, k) => { const f = i.v / total; const seg = <circle key={i.nome} cx="70" cy="70" r={R} fill="none" stroke={SERIE[k % SERIE.length]} strokeWidth="22" strokeDasharray={`${Math.max(f * C - 2, 0)} ${C}`} strokeDashoffset={-acc * C}><title>{`${i.nome}: ${fmt(i.v)} (${pct(f)})`}</title></circle>; acc += f; return seg; })}
        </g>
        <text x="70" y="75" textAnchor="middle" fill="currentColor" style={{ font: '800 15px var(--f1)' }}>{fmt(total)}</text>
      </svg>
      <div className="stack" style={{ gap: 6, flex: 1, minWidth: 140 }}>
        {itens.map((i, k) => <div key={i.nome} className="row between small"><span className="row" style={{ gap: 6 }}><i style={{ width: 10, height: 10, borderRadius: 3, background: SERIE[k % SERIE.length], display: 'inline-block' }} />{i.nome}</span><b>{pct(i.v / total)}</b></div>)}
      </div>
    </div>
  );
}
/* linhas por mês; cada série: { nome, cor, vs: [12 números] }; rótulo só no maior ponto e no último (nunca em todos) */
function Linhas({ series, fmt }) {
  const W = 720, H = 230, px = 46, py = 22;
  const max = Math.max(...series.flatMap((s) => s.vs.filter((v) => v != null)), 1);
  const x = (i) => px + (i * (W - px - 16)) / 11, y = (v) => H - py - (v / max) * (H - py * 2);
  return (
    <svg viewBox={`0 0 ${W} ${H}`} width="100%" role="img" aria-label="Evolução mensal" style={{ display: 'block' }}>
      {[0, 0.5, 1].map((f) => <g key={f}><line x1={px} x2={W - 8} y1={y(max * f)} y2={y(max * f)} stroke="var(--line)" strokeDasharray={f ? '3 4' : '0'} /><text x={px - 6} y={y(max * f) + 4} textAnchor="end" fill="currentColor" opacity="0.6" style={{ font: '11px var(--f2)' }}>{fmt(max * f)}</text></g>)}
      {MESES.map((m, i) => <text key={m} x={x(i)} y={H - 6} textAnchor="middle" fill="currentColor" opacity="0.7" style={{ font: '11px var(--f2)' }}>{m.toLowerCase()}</text>)}
      {series.map((s) => {
        const trechos = []; let atual = [];
        s.vs.forEach((v, i) => { if (v == null) { if (atual.length) trechos.push(atual); atual = []; } else atual.push(`${x(i)},${y(v)}`); });
        if (atual.length) trechos.push(atual);
        const validos = s.vs.map((v, i) => (v == null ? -1 : i)).filter((i) => i >= 0);
        const imax = validos.reduce((a, i) => (a < 0 || s.vs[i] > s.vs[a] ? i : a), -1), ult = validos.pop();
        return (
          <g key={s.nome}>
            {trechos.map((t, k) => t.length > 1 && <polyline key={k} points={t.join(' ')} fill="none" stroke={s.cor} strokeWidth="2" strokeLinejoin="round" strokeLinecap="round" opacity={s.fraca ? 0.6 : 1} />)}
            {s.vs.map((v, i) => v != null && <circle key={i} cx={x(i)} cy={y(v)} r="3.5" fill={s.cor} stroke="var(--bg, #000)" strokeWidth="2"><title>{`${s.nome} · ${MESES[i]}: ${fmt(v)}`}</title></circle>)}
            {imax >= 0 && s.vs[imax] > 0 && <text x={x(imax)} y={y(s.vs[imax]) - 9} textAnchor="middle" fill="currentColor" style={{ font: '700 11px var(--f2)' }}>{fmt(s.vs[imax])}</text>}
            {ult != null && ult !== imax && s.vs[ult] != null && <text x={x(ult)} y={y(s.vs[ult]) - 9} textAnchor="middle" fill="currentColor" opacity="0.85" style={{ font: '11px var(--f2)' }}>{fmt(s.vs[ult])}</text>}
          </g>
        );
      })}
    </svg>
  );
}

export default function Dashboard() {
  const S = useStore();
  const h = hoje();
  const base = useMemo(() => [...(S.contagens || []).filter((c) => c.qtd != null || c.saiu != null).map((c) => {
    const e = S.empresas.find((x) => x.id === c.empresaId), m = S.motoristas.find((x) => x.id === c.motoristaId);
    const ent = c.qtd || 0;
    return { c, d: c.data, ano: +c.data.slice(0, 4), mes: +c.data.slice(5, 7) - 1, dow: new Date(c.data + 'T12:00:00').getDay(), mId: c.motoristaId, eId: c.empresaId, ent, saiu: c.saiu || 0, fat: temModalidades(e) ? 0 : ent * (e?.tarifa || 0), pag: m && m.tipo !== 'fixo' ? ent * valorPacote(S, m, c.empresaId) : 0 };
  }),
  /* parceiro com cobrança por tipo (ex.: TX Log): o faturamento vem dos lançamentos de cobrança */
  ...(S.cobrancas || []).map((c) => {
    const e = S.empresas.find((x) => x.id === c.empresaId), mod = e?.modalidades?.find((x) => x.id === c.modalidade);
    return { c: null, d: c.data, ano: +c.data.slice(0, 4), mes: +c.data.slice(5, 7) - 1, dow: new Date(c.data + 'T12:00:00').getDay(), mId: null, eId: c.empresaId, ent: 0, saiu: 0, fat: mod ? receitaModalidade(mod, c) : 0, pag: 0 };
  })], [S]);
  const anos = useMemo(() => [...new Set([...base.map((r) => r.ano), +h.slice(0, 4)])].sort(), [base, h]);
  /* abre no mês atual; se ele ainda não tem lançamento, abre no último mês que tem */
  const inicio = (() => { const ult = base.map((r) => r.d).sort().pop(); const mesH = h.slice(0, 7); return !ult || base.some((r) => r.d.slice(0, 7) === mesH) ? h : ult; })();
  const [ano, setAno] = useState(+inicio.slice(0, 4));
  const [mes, setMes] = useState(+inicio.slice(5, 7) - 1);        // -1 = ano todo
  const [selE, setSelE] = useState(new Set());
  const [selM, setSelM] = useState(new Set());
  const [mMot, setMMot] = useState('ent');
  const [mCli, setMCli] = useState('fat');
  const [evoM, setEvoM] = useState('ent');
  const [evoPor, setEvoPor] = useState('total');
  const alt = (set, fn) => (id) => fn((s) => { const n = new Set(s); n.has(id) ? n.delete(id) : n.add(id); return n; });

  const filtrado = useMemo(() => base.filter((r) => (!selE.size || selE.has(r.eId)) && (!selM.size || selM.has(r.mId))), [base, selE, selM]);
  const doAno = filtrado.filter((r) => r.ano === ano);
  const doPer = doAno.filter((r) => mes < 0 || r.mes === mes);
  /* período anterior para comparar: mês anterior (ou ano anterior) */
  const ant = useMemo(() => {
    if (mes < 0) return filtrado.filter((r) => r.ano === ano - 1);
    const m2 = mes === 0 ? 11 : mes - 1, a2 = mes === 0 ? ano - 1 : ano;
    return filtrado.filter((r) => r.ano === a2 && r.mes === m2);
  }, [filtrado, ano, mes]);
  const soma = (rs, k) => rs.reduce((t, r) => t + r[k], 0);
  const ent = soma(doPer, 'ent'), saiu = soma(doPer, 'saiu'), fat = soma(doPer, 'fat'), pag = soma(doPer, 'pag');
  const dif = (a, b) => (b ? (a - b) / b : null);

  const q = useMemo(() => (mes < 0 ? { ini: `${ano}-01-01`, fim: `${ano}-12-31` } : { ini: `${ano}-${String(mes + 1).padStart(2, '0')}-01`, fim: `${ano}-${String(mes + 1).padStart(2, '0')}-31` }), [ano, mes]);
  const naBase = painelEmpresas(S, q, h).filter((c) => !selE.size || selE.has(c.empresa.id)).reduce((t, c) => t + c.naBase, 0);

  if (!S.empresas.length) return <div className="card"><Vazio titulo="Sem dados ainda" texto="Importe a planilha dele na Contagem e lance as entradas para o painel ganhar vida." /></div>;

  const agrupa = (rs, chave, nomeDe, k) => { const m = new Map(); for (const r of rs) m.set(r[chave], (m.get(r[chave]) || 0) + r[k]); return [...m.entries()].map(([id, v]) => ({ id, nome: nomeDe(id), v })); };
  const nomeM = (id) => S.motoristas.find((x) => x.id === id)?.nome || '—', nomeE = (id) => S.empresas.find((x) => x.id === id)?.nome || '—';
  const taxaPor = (chave) => { const a = new Map(); for (const r of doPer) { const x = a.get(r[chave]) || { e: 0, s: 0 }; x.e += r.ent; x.s += r.saiu; a.set(r[chave], x); } return a; };

  /* rankings */
  const rankMot = (() => {
    if (mMot === 'taxa') return [...taxaPor('mId')].filter(([, x]) => x.s > 0).map(([id, x]) => ({ nome: nomeM(id), v: Math.min(x.e / x.s, 1) })).sort((a, b) => b.v - a.v);
    return agrupa(doPer, 'mId', nomeM, mMot === 'fat' ? 'fat' : 'ent').sort((a, b) => b.v - a.v);
  })();
  const rankCli = (() => {
    if (mCli === 'margem') { const f = new Map(agrupa(doPer, 'eId', nomeE, 'fat').map((x) => [x.id, x.v])), p = new Map(agrupa(doPer, 'eId', nomeE, 'pag').map((x) => [x.id, x.v])); return [...f].map(([id, v]) => ({ nome: nomeE(id), v: v - (p.get(id) || 0) })).sort((a, b) => b.v - a.v); }
    return agrupa(doPer, 'eId', nomeE, mCli === 'fat' ? 'fat' : 'ent').sort((a, b) => b.v - a.v);
  })();
  const fmtMot = mMot === 'fat' ? brl : mMot === 'taxa' ? (v) => pct(v) : num;
  const fmtCli = mCli === 'ent' ? num : brl;

  /* evolução mensal */
  const porMes = (rs, k) => Array.from({ length: 12 }, (_, i) => { const m = rs.filter((r) => r.mes === i); return m.length ? m.reduce((t, r) => t + r[k], 0) : null; });   // mês sem lançamento = vazio (não zero)
  const kEvo = evoM === 'fat' ? 'fat' : 'ent', fmtEvo = evoM === 'fat' ? (v) => brl(num0(v)) : (v) => num(num0(v));
  const series = (() => {
    if (evoPor === 'total') {
      const s = [{ nome: String(ano), cor: SERIE[0], vs: porMes(doAno, kEvo) }];
      const a2 = filtrado.filter((r) => r.ano === ano - 1); if (a2.length) s.push({ nome: String(ano - 1), cor: SERIE[5], vs: porMes(a2, kEvo), fraca: true });
      return s;
    }
    const ch = evoPor === 'cliente' ? 'eId' : 'mId', nome = evoPor === 'cliente' ? nomeE : nomeM;
    const tot = agrupa(doAno, ch, nome, kEvo).sort((a, b) => b.v - a.v).slice(0, 5);
    return tot.map((t, i) => ({ nome: t.nome, cor: SERIE[i], vs: porMes(doAno.filter((r) => r[ch] === t.id), kEvo) }));
  })();
  const mesesCol = porMes(doAno, 'ent').map((v, i) => ({ nome: MESES[i], v: v || 0 }));

  /* dia da semana (média por dia com lançamento) */
  const dow = SEM.map((nome, i) => { const rs = doPer.filter((r) => r.dow === i); const dias = new Set(rs.map((r) => r.d)).size; return { nome, v: dias ? Math.round(rs.reduce((t, r) => t + r.ent, 0) / dias) : 0 }; });
  const melhorDow = [...dow].sort((a, b) => b.v - a.v)[0];
  const diasOp = new Set(doPer.map((r) => r.d)).size;

  /* destaques */
  const topMotEnt = agrupa(doPer, 'mId', nomeM, 'ent').sort((a, b) => b.v - a.v)[0], topMotFat = agrupa(doPer, 'mId', nomeM, 'fat').sort((a, b) => b.v - a.v)[0];
  const topCliEnt = agrupa(doPer, 'eId', nomeE, 'ent').sort((a, b) => b.v - a.v)[0], topCliFat = agrupa(doPer, 'eId', nomeE, 'fat').sort((a, b) => b.v - a.v)[0];

  /* ritmo do mês (só se o mês escolhido é o atual) */
  const mesAtual = mes === +h.slice(5, 7) - 1 && ano === +h.slice(0, 4);
  const diaDoMes = +h.slice(8), diasNoMes = new Date(ano, mes + 1, 0).getDate();
  const projecao = mesAtual && diaDoMes > 0 ? Math.round((ent / diaDoMes) * diasNoMes) : null;
  const meta = S.ajustes.meta || 0;

  const rosca = (() => { const l = agrupa(doPer, 'eId', nomeE, 'ent').sort((a, b) => b.v - a.v); const top = l.slice(0, 5); const resto = l.slice(5).reduce((t, x) => t + x.v, 0); return resto ? [...top, { nome: 'Outros', v: resto }] : top; })();
  const margem = fat ? (fat - pag) / fat : null;
  const comTipos = S.empresas.filter((e) => temModalidades(e) && (!selE.size || selE.has(e.id))).map((e) => ({ e, r: resumoModalidades(S, e.id, q.ini, q.fim) })).filter((x) => x.r.linhas.length);

  return (
    <div className="stack">
      <div className="card">
        <div className="row" style={{ gap: 18, flexWrap: 'wrap', alignItems: 'flex-start' }}>
          <div style={{ flex: '1 1 200px' }}>
            <b className="small muted">Ano</b>
            <Pills opcoes={anos.map((a) => [a, String(a)])} valor={ano} onChange={setAno} />
          </div>
          <div style={{ flex: '3 1 420px' }}>
            <b className="small muted">Período</b>
            <Pills opcoes={[[-1, 'Ano todo'], ...MESES.map((m, i) => [i, m])]} valor={mes} onChange={setMes} />
          </div>
        </div>
        <div className="row" style={{ gap: 18, flexWrap: 'wrap', alignItems: 'flex-start', marginTop: 14 }}>
          <Filtro titulo="Clientes (parceiros)" itens={S.empresas.map((e) => [e.id, e.nome])} sel={selE} alternar={alt(selE, setSelE)} limpar={() => setSelE(new Set())} />
          <Filtro titulo="Motoristas" itens={S.motoristas.map((m) => [m.id, m.nome])} sel={selM} alternar={alt(selM, setSelM)} limpar={() => setSelM(new Set())} />
        </div>
        <p className="small muted" style={{ marginTop: 10 }}>{mes < 0 ? `Ano de ${ano}` : `${MESES[mes]}/${ano}`}{selE.size ? ` · ${selE.size} cliente(s)` : ''}{selM.size ? ` · ${selM.size} motorista(s)` : ''}. Clique para marcar mais de um; "Limpar" volta para todos.</p>
      </div>

      <div className="grid g4">
        <Kpi rotulo="Faturamento no período" valor={brl(fat)} delta={dif(fat, soma(ant, 'fat'))} />
        <Kpi rotulo="Pacotes entregues" valor={num(ent)} delta={dif(ent, soma(ant, 'ent'))} cls="up" />
        <Kpi rotulo="Ticket médio por pacote" valor={ent ? brl(Math.round(fat / ent)) : '—'} />
        <Kpi rotulo="Taxa de entrega" valor={saiu ? pct(Math.min(ent / saiu, 1)) : '—'} />
        <Kpi rotulo="Pago aos motoristas" valor={brl(pag)} />
        <Kpi rotulo="Fica para a empresa" valor={brl(fat - pag)} cls={fat - pag < 0 ? 'down' : 'up'} />
        <Kpi rotulo="Margem" valor={margem == null ? '—' : pct(margem)} />
        <Kpi rotulo="Pacotes na base hoje" valor={num(naBase)} cls={naBase ? 'warn' : 'up'} />
      </div>

      <div className="grid g2">
        <div className="card">
          <Titulo direita={<Pills opcoes={[['ent', 'Entregas'], ['fat', 'Faturamento'], ['taxa', 'Taxa']]} valor={mMot} onChange={setMMot} />}>Quem mais {mMot === 'fat' ? 'faturou' : mMot === 'taxa' ? 'entregou do que levou' : 'entregou'} · motoristas</Titulo>
          <BarrasH itens={rankMot} fmt={fmtMot} vazio="Sem lançamentos no período." />
        </div>
        <div className="card">
          <Titulo direita={<Pills opcoes={[['ent', 'Entregas'], ['fat', 'Faturamento'], ['margem', 'Margem']]} valor={mCli} onChange={setMCli} />}>{mCli === 'ent' ? 'Entregas' : mCli === 'fat' ? 'Faturamento' : 'Margem'} por cliente</Titulo>
          <BarrasH itens={rankCli} fmt={fmtCli} vazio="Sem lançamentos no período." />
        </div>
      </div>

      <div className="card">
        <Titulo direita={<div className="row" style={{ gap: 10, flexWrap: 'wrap' }}><Pills opcoes={[['ent', 'Entregas'], ['fat', 'Faturamento']]} valor={evoM} onChange={setEvoM} /><Pills opcoes={[['total', 'Total'], ['cliente', 'Por cliente'], ['motorista', 'Por motorista']]} valor={evoPor} onChange={setEvoPor} /></div>}>Evolução mensal · {ano}</Titulo>
        {series.length && series.some((s) => s.vs.some((v) => v != null)) ? (
          <>
            <div className="row" style={{ gap: 14, flexWrap: 'wrap', marginBottom: 6 }}>{series.map((s) => <span key={s.nome} className="small row" style={{ gap: 6 }}><i style={{ width: 18, height: 3, borderRadius: 3, background: s.cor, display: 'inline-block' }} />{s.nome}</span>)}</div>
            <Linhas series={series} fmt={fmtEvo} />
          </>
        ) : <p className="muted">Sem lançamentos em {ano}.</p>}
      </div>

      <div className="grid g2">
        <div className="card">
          <Titulo>Crescimento mês a mês · entregas</Titulo>
          <Colunas itens={mesesCol} fmt={(v) => (v >= 1000 ? `${(v / 1000).toFixed(1).replace('.', ',')} mil` : num(v))} destaque={mes} />
        </div>
        <div className="card">
          <Titulo>Participação dos clientes · entregas</Titulo>
          <Rosca itens={rosca} fmt={num} />
        </div>
      </div>

      {comTipos.length > 0 && (
        <div className="card">
          <Titulo>Formas de pagamento dos clientes · quantidade e valor</Titulo>
          <div className="grid g2">
            {comTipos.map(({ e, r }) => <div key={e.id}><h3 style={{ marginBottom: 4 }}>{e.nome}</h3><TiposCobranca linhas={r.linhas} titulo={null} /></div>)}
          </div>
        </div>
      )}

      <div className="grid g2">
        <div className="card">
          <Titulo>Média de entregas por dia da semana</Titulo>
          <Colunas itens={dow} fmt={num} destaque={SEM.indexOf(melhorDow?.nome)} />
          {melhorDow?.v > 0 && <p className="small muted" style={{ marginTop: 8 }}>Melhor dia: <b>{melhorDow.nome}</b> ({num(melhorDow.v)} por dia). Dias com lançamento no período: {diasOp}.</p>}
        </div>
        <div className="card">
          <Titulo>Destaques do período</Titulo>
          <div className="list">
            <div className="item"><span>Motorista que mais entregou</span><b>{topMotEnt ? `${topMotEnt.nome} · ${num(topMotEnt.v)}` : '—'}</b></div>
            <div className="item"><span>Motorista que mais faturou</span><b>{topMotFat?.v ? `${topMotFat.nome} · ${brl(topMotFat.v)}` : '—'}</b></div>
            <div className="item"><span>Cliente com mais entregas</span><b>{topCliEnt ? `${topCliEnt.nome} · ${num(topCliEnt.v)}` : '—'}</b></div>
            <div className="item"><span>Cliente que mais fatura</span><b>{topCliFat?.v ? `${topCliFat.nome} · ${brl(topCliFat.v)}` : '—'}</b></div>
            <div className="item"><span>Média por dia de operação</span><b>{diasOp ? num(Math.round(ent / diasOp)) : '—'}</b></div>
            {projecao != null && <div className="item"><span>Projeção do mês no ritmo atual</span><b>{num(projecao)}{meta > 0 ? ` · ${pct(projecao / meta)} da meta` : ''}</b></div>}
            {mesAtual && meta > 0 && <div className="item"><span>Meta do mês</span><b>{num(ent)} de {num(meta)}</b></div>}
          </div>
          {mesAtual && <p className="small muted" style={{ marginTop: 8 }}>Hoje é dia {diaDoMes} de {diasNoMes} ({dataBR(quinzena(h).ini).slice(0, 5)} é o início desta quinzena).</p>}
        </div>
      </div>
    </div>
  );
}
