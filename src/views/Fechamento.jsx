import { useMemo } from 'react';
import { agregarPacotes, dataBR, num, resumoModalidades, temModalidades } from '../lib.js';
import TiposCobranca from './TiposCobranca.jsx';
import { act, useStore } from '../store.js';

/* Fechamento da quinzena no formato da planilha dele (REF 1 À 15): um parceiro por coluna.
   pago     = o que os motoristas lançaram (soma da Contagem)
   recebido = o número que o parceiro informa (ele digita, ou vem da planilha TOTAL)
   dif      = recebido − pago
   ajuste   = acerto manual; o que sobra depois dele é o que falta conferir. */
export default function Fechamento({ q, titulo = true }) {
  const S = useStore();
  const u = useMemo(() => agregarPacotes(S, { ini: q.ini, fim: q.fim }), [S, q]);
  const cols = S.empresas.filter((e) => u.porEmpresa[e.id] || S.conferencias.some((c) => c.ini === q.ini && c.empresaId === e.id && (c.informado != null || c.ajuste)));
  const comTipos = S.empresas.filter(temModalidades).map((e) => ({ e, r: resumoModalidades(S, e.id, q.ini, q.fim) })).filter((x) => x.r.linhas.length);
  if (!cols.length && !comTipos.length) return null;
  const conf = (e) => S.conferencias.find((x) => x.ini === q.ini && x.empresaId === e.id);
  const pago = (e) => u.porEmpresa[e.id] || 0;
  const rec = (e) => conf(e)?.informado ?? null;
  const aj = (e) => conf(e)?.ajuste || 0;
  const dif = (e) => (rec(e) == null ? null : rec(e) - pago(e));
  const soma = (f) => cols.reduce((t, e) => t + (f(e) || 0), 0);
  const temRec = cols.some((e) => rec(e) != null);
  const sinal = (n) => (n > 0 ? '+' : '') + num(n);
  const campo = (valor, onSave, rotulo) => (
    <input className="cel" inputMode="numeric" key={String(valor)} defaultValue={valor || ''} aria-label={rotulo}
      onKeyDown={(ev) => ev.key === 'Enter' && ev.currentTarget.blur()}
      onBlur={(ev) => { const t = ev.target.value.trim(); const n = t === '' ? null : parseInt(t, 10); if (Number.isNaN(n)) { ev.target.value = valor || ''; return; } if (n !== (valor ?? null)) onSave(n); }} />
  );
  const fundo = { pago: 'rgba(250, 204, 21, 0.16)', rec: 'rgba(52, 190, 110, 0.16)', dif: 'rgba(59, 130, 246, 0.16)' };
  return (
    <div className="card">
      {titulo && <h2>Fechamento · REF {dataBR(q.ini).slice(0, 2)} À {dataBR(q.fim).slice(0, 2)}</h2>}
      <p className="sub">{dataBR(q.ini)} a {dataBR(q.fim)}. <b>Pago</b> soma o que os motoristas lançaram. Digite o <b>recebido</b> de cada parceiro (o número que ele informa): a <b>dif</b> aparece sozinha.</p>
      <div className="tbl-wrap"><table className="tbl grade"><thead><tr><th /> {cols.map((e) => <th key={e.id} className="r">{e.nome}</th>)}<th className="r">Soma</th></tr></thead><tbody>
        <tr style={{ background: fundo.pago }}><td><b>pago</b></td>{cols.map((e) => <td key={e.id} className="r">{num(pago(e))}</td>)}<td className="r"><b>{num(soma(pago))}</b></td></tr>
        <tr style={{ background: fundo.rec }}><td><b>recebido</b></td>{cols.map((e) => <td key={e.id} className="r">{campo(rec(e), (n) => act.conferir(q.ini, e.id, { informado: n }), `Recebido de ${e.nome}`)}</td>)}<td className="r"><b>{temRec ? num(soma(rec)) : ''}</b></td></tr>
        <tr style={{ background: fundo.dif }}><td><b>dif</b></td>{cols.map((e) => { const d = dif(e); return <td key={e.id} className={`r ${d ? 'down' : ''}`}><b>{d == null ? '' : d === 0 ? '0' : sinal(d)}</b></td>; })}<td className="r"><b>{temRec ? sinal(soma((e) => dif(e))) : ''}</b></td></tr>
        <tr><td><b>ajuste</b></td>{cols.map((e) => <td key={e.id} className="r">{campo(aj(e) || null, (n) => act.conferir(q.ini, e.id, { ajuste: n ?? 0 }), `Ajuste de ${e.nome}`)}</td>)}<td className="r"><b>{num(soma(aj)) || ''}</b></td></tr>
        {cols.some((e) => aj(e)) && <tr><td className="muted small">falta</td>{cols.map((e) => { const d = dif(e); const f = d == null ? null : d - aj(e); return <td key={e.id} className="r small">{f == null ? '' : f === 0 ? <span className="up">ok</span> : sinal(f)}</td>; })}<td /></tr>}
      </tbody></table></div>
      {comTipos.map(({ e, r }) => <TiposCobranca key={e.id} linhas={r.linhas} titulo={`${e.nome} · por forma de pagamento`} />)}
    </div>
  );
}
