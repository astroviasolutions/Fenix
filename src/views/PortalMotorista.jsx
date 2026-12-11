import { Fragment, useMemo, useState } from 'react';
import { acertoQuinzena, addDias, brl, dataBR, hoje, num, PERIODOS, periodo, quinzena, quinzenaAnterior, quinzenaSeguinte, valorPacote } from '../lib.js';
import { gerarPdf } from '../pdf.js';
import { numeroOuNulo } from '../controle.js';
import { act, urlAnexo, useStore } from '../store.js';
import { Chips, Icon } from '../ui.jsx';

const grande = { font: 'italic 800 28px var(--f1)', fontVariantNumeric: 'tabular-nums' };

/* Dados do motorista logado. Na nuvem vêm do extrato seguro (sem nada financeiro); na demonstração, do que está no navegador. */
function useDados(S, motoristaId) {
  return useMemo(() => {
    if (S.portal) {
      return {
        linhas: S.portal.linhas.map((l) => ({ data: l.data, empresaId: l.empresa_id, saiu: l.saiu, qtd: l.qtd, modais: l.modais })),
        relatos: (S.portal.relatos || []).map((l) => ({ data: l.data, empresaId: l.empresa_id, saiu: l.saiu, qtd: l.qtd, modais: l.modais })),
        parceiros: S.portal.parceiros.map((p) => ({ id: p.id, nome: p.nome, tipos: p.tipos || [] })),
        notas: S.portal.notas.map((n) => ({ id: n.id, data: n.data, empresaId: n.empresa_id, numero: n.numero, volumes: n.volumes, status: n.status, obs: n.obs, arquivo: n.arquivo })),
      };
    }
    return {
      linhas: S.contagens.filter((c) => c.motoristaId === motoristaId).map((c) => ({ data: c.data, empresaId: c.empresaId, saiu: c.saiu, qtd: c.qtd, modais: c.modais })),
      relatos: (S.relatos || []).filter((r) => r.motoristaId === motoristaId).map((r) => ({ data: r.data, empresaId: r.empresaId, saiu: r.saiu, qtd: r.qtd, modais: r.modais })),
      parceiros: S.empresas.map((e) => ({ id: e.id, nome: e.nome, tipos: (e.modalidades || []).map((m) => ({ id: m.id, nome: m.nome })) })),
      notas: (S.notas || []).filter((n) => n.motoristaId === motoristaId),
    };
  }, [S, motoristaId]);
}

export default function PortalMotorista({ motoristaId }) {
  const S = useStore();
  const h = hoje();
  const [aba, setAba] = useState('hoje');
  const [dia, setDia] = useState(h);
  const [per, setPer] = useState('quinzena');
  const D = useDados(S, motoristaId);
  const nome = S.motoristas.find((m) => m.id === motoristaId)?.nome || 'Motorista';
  const nomeP = (id) => D.parceiros.find((p) => p.id === id)?.nome || '—';
  const tipoNome = (empId, tid) => D.parceiros.find((p) => p.id === empId)?.tipos.find((t) => t.id === tid)?.nome || 'Tipo';
  const faltou = (l) => Math.max(0, (l.saiu || 0) - (l.qtd || 0));

  /* ---------- meu acerto (só se o dono liberou; mostra apenas o acerto DESTE motorista) ---------- */
  const [qz, setQz] = useState(() => quinzena(h));
  const meu = S.motoristas.find((m) => m.id === motoristaId);
  const permitido = S.portal ? !!S.portal.acerto : !!meu?.mostrarAcerto;
  const ac = useMemo(() => {
    if (!permitido) return null;
    const a = S.portal?.acerto;
    const m = a ? { id: motoristaId, nome, tipo: a.motorista.tipo, valor: a.motorista.valor || 0, porParceiro: a.motorista.por_parceiro || {}, ativo: true } : { ...meu, porParceiro: meu?.porParceiro || {} };
    const acertos = a ? a.acertos.map((x) => ({ id: `a${x.ini}`, motoristaId, ini: x.ini, fim: x.fim, descontos: x.descontos || [], aprovadoEm: x.aprovado_em, lancId: null })) : S.acertos.filter((x) => x.motoristaId === motoristaId);
    /* estado mínimo só com o que é do motorista: sem tarifa de parceiro, receita ou dados da empresa */
    const Sm = { empresas: D.parceiros.map((p) => ({ id: p.id, nome: p.nome })), motoristas: [m], romaneios: [], paradas: [], conferencias: [], entradas: [], cobrancas: [], lancamentos: [], custos_veiculo: [], veiculos: [], notas: [], acertos,
      contagens: D.linhas.map((l) => ({ data: l.data, motoristaId, empresaId: l.empresaId, qtd: l.qtd, saiu: l.saiu })), ajustes: { valorPadrao: a ? a.valor_padrao || 0 : S.ajustes.valorPadrao || 0 } };
    return { Sm, m };
  }, [permitido, S, D, motoristaId, nome, meu]);
  const acQ = ac ? acertoQuinzena(ac.Sm, ac.m, qz) : null;
  /* por parceiro (TX Log, JMS...): quanto carregou, quanto entregou, quanto faltou e o valor feito; por tipo quando o parceiro tem tipos */
  const porParc = ac ? D.parceiros.map((p) => {
    const ls = D.linhas.filter((l) => l.empresaId === p.id && l.data >= qz.ini && l.data <= qz.fim);
    const saiu = ls.reduce((t, l) => t + (l.saiu ?? l.qtd ?? 0), 0), n = ls.reduce((t, l) => t + (l.qtd || 0), 0), v = valorPacote(ac.Sm, ac.m, p.id);   // sem "saiu" lançado, o que entregou conta como o que carregou
    const tipos = p.tipos.map((t) => ({ nome: t.nome, saiu: ls.reduce((a, l) => a + (l.modais?.[t.id]?.saiu || 0), 0), n: ls.reduce((a, l) => a + (l.modais?.[t.id]?.qtd || 0), 0) })).filter((t) => t.saiu || t.n);
    return { p, saiu, n, falta: Math.max(0, saiu - n), v, sub: n * v, tipos };
  }).filter((x) => x.saiu > 0 || x.n > 0) : [];
  const aSaiu = porParc.reduce((t, x) => t + x.saiu, 0), aEnt = porParc.reduce((t, x) => t + x.n, 0), aFalta = porParc.reduce((t, x) => t + x.falta, 0);
  const fixo = ac?.m.tipo === 'fixo';
  const pdfAcerto = () => gerarPdf({
    titulo: `Meu acerto · ${nome}`, subtitulo: `${dataBR(qz.ini)} a ${dataBR(qz.fim)} · ${acQ.aprovado ? 'aprovado' : 'em aberto'}`, arquivo: `acerto-${nome.replace(/\s+/g, '-').toLowerCase()}-${qz.ini}.pdf`,
    resumo: [['Carregou', num(aSaiu)], ['Entregou', num(aEnt)], ['Faltaram', num(aFalta)], ['Bruto', brl(acQ.bruto)], ['Descontos', brl(acQ.totalDesc)], ['A receber (líquido)', brl(acQ.liquido)]],
    colunas: ['Parceiro', 'Carregou', 'Entregou', 'Faltaram', 'Valor por pacote', 'Valor'],
    linhas: [...porParc.flatMap((x) => [[x.p.nome, num(x.saiu), num(x.n), num(x.falta), fixo ? '' : brl(x.v), fixo ? '' : brl(x.sub)], ...x.tipos.map((t) => [`   > ${t.nome}`, num(t.saiu), num(t.n), num(Math.max(0, t.saiu - t.n)), '', ''])]),
      ['TOTAL', num(aSaiu), num(aEnt), num(aFalta), '', brl(acQ.bruto)], ...acQ.descontos.map((d) => [`Desconto · ${d.desc}`, '', '', '', '', `- ${brl(d.valor)}`]), ['A RECEBER', '', '', '', '', brl(acQ.liquido)]],
  });
  const acertoTab = () => (
    <div className="stack">
      <div className="card">
        <div className="row" style={{ gap: 8, alignItems: 'center', flexWrap: 'wrap' }}>
          <button className="btn icon" onClick={() => setQz(quinzenaAnterior(qz))} aria-label="Quinzena anterior"><Icon n="left" /></button>
          <b style={{ font: 'italic 800 22px var(--f1)' }}>{dataBR(qz.ini)} a {dataBR(qz.fim)}</b>
          <button className="btn icon" onClick={() => setQz(quinzenaSeguinte(qz))} aria-label="Próxima quinzena"><Icon n="right" /></button>
          <span className={`tag ${acQ.aprovado ? 'ok' : 'warn'}`}>{acQ.aprovado ? 'Aprovado' : 'Em aberto'}</span>
        </div>
        <div className="row" style={{ gap: 30, flexWrap: 'wrap', marginTop: 14 }}>
          <span><span className="small muted">Carregou</span><br /><b style={grande}>{num(aSaiu)}</b></span>
          <span><span className="small muted">Entregou</span><br /><b className="up" style={grande}>{num(acQ.pacotes)}</b></span>
          <span><span className="small muted">Bruto</span><br /><b style={grande}>{brl(acQ.bruto)}</b></span>
          <span><span className="small muted">Descontos</span><br /><b className={acQ.totalDesc ? 'warn' : ''} style={grande}>{brl(acQ.totalDesc)}</b></span>
          <span><span className="small muted">A receber</span><br /><b className="up" style={grande}>{brl(acQ.liquido)}</b></span>
        </div>
        <div style={{ marginTop: 12 }}><button className="btn ac" onClick={pdfAcerto}><Icon n="print" size={18} /> Baixar meu acerto (PDF)</button></div>
      </div>
      <div className="card">
        <h2>Por parceiro: o que você carregou e o que fez</h2>
        {fixo && <p className="small muted" style={{ marginBottom: 8 }}>Seu pagamento é um valor fixo mensal; nesta quinzena entra a metade ({brl(acQ.bruto)}). Abaixo, o que você carregou e entregou.</p>}
        {porParc.length === 0 ? <p className="muted">Nada carregado nesta quinzena.</p> : (
          <div className="tbl-wrap"><table className="tbl"><thead><tr><th>Parceiro</th><th className="r">Carregou</th><th className="r">Entregou</th><th className="r">Faltaram</th>{!fixo && <><th className="r">Valor por pacote</th><th className="r">Valor</th></>}</tr></thead><tbody>
            {porParc.map((x) => (
              <Fragment key={x.p.id}>
                <tr><td><b>{x.p.nome}</b></td><td className="r">{num(x.saiu)}</td><td className="r up">{num(x.n)}</td><td className="r">{x.falta ? <b className="warn">{num(x.falta)}</b> : <span className="up">✔</span>}</td>{!fixo && <><td className="r">{brl(x.v)}</td><td className="r"><b>{brl(x.sub)}</b></td></>}</tr>
                {x.tipos.map((t) => <tr key={t.nome}><td className="small muted" style={{ paddingLeft: 22 }}>↳ {t.nome}</td><td className="r small">{num(t.saiu)}</td><td className="r small">{num(t.n)}</td><td className="r small">{t.saiu > t.n ? num(t.saiu - t.n) : ''}</td>{!fixo && <><td /><td /></>}</tr>)}
              </Fragment>
            ))}
          </tbody><tfoot><tr><td><b>Total</b></td><td className="r"><b>{num(aSaiu)}</b></td><td className="r"><b>{num(aEnt)}</b></td><td className="r"><b>{num(aFalta)}</b></td>{!fixo && <><td /><td className="r"><b>{brl(acQ.bruto)}</b></td></>}</tr></tfoot></table></div>
        )}
        {acQ.descontos.length > 0 && <div className="list" style={{ marginTop: 10 }}>{acQ.descontos.map((d) => <div className="item" key={d.id}><span>Desconto · {d.desc}</span><b>− {brl(d.valor)}</b></div>)}</div>}
        <div className="row between" style={{ marginTop: 12, paddingTop: 10, borderTop: '1px solid var(--line)' }}><b>A receber</b><b className="up" style={grande}>{brl(acQ.liquido)}</b></div>
      </div>
    </div>
  );

  /* ---------- confronto: eu lanço os meus números, o sistema mostra os da Fenix ao lado ---------- */
  const [diaC, setDiaC] = useState(h);
  const relatoDe = (empId) => D.relatos.find((r) => r.data === diaC && r.empresaId === empId);
  const fenixDe = (empId) => D.linhas.find((l) => l.data === diaC && l.empresaId === empId);
  const salvarRelato = (p, patch, tid) => {
    const meu = relatoDe(p.id) || {};
    let saiu = meu.saiu ?? null, qtd = meu.qtd ?? null, modais = meu.modais ? { ...meu.modais } : null;
    if (tid) {
      modais = { ...(modais || {}) }; const cur = { saiu: 0, qtd: 0, ...(modais[tid] || {}), ...patch };
      if (!cur.saiu && !cur.qtd) delete modais[tid]; else modais[tid] = cur;
      saiu = Object.values(modais).reduce((t, v) => t + (v.saiu || 0), 0) || null; qtd = Object.values(modais).reduce((t, v) => t + (v.qtd || 0), 0) || null;
    } else { if ('saiu' in patch) saiu = patch.saiu; if ('qtd' in patch) qtd = patch.qtd; }
    act.relatoSet({ data: diaC, empresaId: p.id, saiu, qtd, modais, motoristaId });
  };
  const campo = (valor, onSave, rotulo) => (
    <input className="cel" inputMode="numeric" key={String(valor ?? '')} defaultValue={valor ?? ''} aria-label={rotulo} onFocus={(e) => e.target.select()}
      onKeyDown={(e) => e.key === 'Enter' && e.currentTarget.blur()}
      onBlur={(e) => { const t = e.target.value.trim(); const n = t === '' ? null : numeroOuNulo(t); if (n !== null && n < 0) { e.target.value = valor ?? ''; return; } if (n !== (valor ?? null) && !(t !== '' && n === null)) onSave(n); else e.target.value = valor ?? ''; }} />
  );
  const veredito = (meuS, meuQ, fS, fQ, temMeu, temFenix) => {
    if (!temMeu && !temFenix) return null;
    if (!temMeu) return <span className="muted small">você ainda não lançou</span>;
    if (!temFenix) return <span className="muted small">a Fenix ainda não lançou</span>;
    const dS = meuS != null && fS != null ? meuS - fS : 0, dQ = meuQ != null && fQ != null ? meuQ - fQ : 0;   // só compara o que os dois lançaram
    return dS === 0 && dQ === 0 ? <b className="up small">✔ bate</b> : <b className="warn small">diferença: {[dS !== 0 && `saiu ${dS > 0 ? '+' : ''}${dS}`, dQ !== 0 && `entregues ${dQ > 0 ? '+' : ''}${dQ}`].filter(Boolean).join(' · ')}</b>;
  };
  const confrontoTab = () => {
    const linhasP = D.parceiros.map((p) => ({ p, meu: relatoDe(p.id), fx: fenixDe(p.id) }));
    const bate = linhasP.filter(({ meu, fx }) => meu && fx && (meu.saiu || 0) === (fx.saiu || 0) && (meu.qtd || 0) === (fx.qtd || 0)).length;
    const difere = linhasP.filter(({ meu, fx }) => meu && fx && ((meu.saiu || 0) !== (fx.saiu || 0) || (meu.qtd || 0) !== (fx.qtd || 0))).length;
    return (
      <div className="stack">
        <div className="card">
          <div className="row" style={{ gap: 12, flexWrap: 'wrap', alignItems: 'center' }}>
            <button className="btn icon" onClick={() => setDiaC(addDias(diaC, -1))} aria-label="Dia anterior"><Icon n="left" /></button>
            <input className="inp" type="date" value={diaC} onChange={(e) => e.target.value && setDiaC(e.target.value)} style={{ width: 170 }} aria-label="Dia" />
            <button className="btn icon" onClick={() => setDiaC(addDias(diaC, 1))} aria-label="Próximo dia"><Icon n="right" /></button>
            {diaC !== h && <button className="btn sm" onClick={() => setDiaC(h)}>Hoje</button>}
          </div>
          <p className="small" style={{ marginTop: 10 }}>Lance na coluna <b>Meu lançamento</b> o que você carregou e entregou em cada parceiro. Ao lado aparece o que a <b>Fenix lançou</b>, e a diferença. {bate > 0 && <b className="up">{bate} bate(m). </b>}{difere > 0 && <b className="warn">{difere} com diferença.</b>}</p>
        </div>
        <div className="card">
          <div className="tbl-wrap"><table className="tbl grade"><thead><tr><th>Parceiro</th><th className="r">Meu: saiu</th><th className="r">Meu: entregues</th><th className="r">Fenix: saiu</th><th className="r">Fenix: entregues</th><th>Confronto</th></tr></thead><tbody>
            {linhasP.map(({ p, meu, fx }) => (
              <Fragment key={p.id}>
                <tr>
                  <td><b>{p.nome}</b></td>
                  <td className="r">{p.tipos.length ? <span className="muted">{num(meu?.saiu || 0)}</span> : campo(meu?.saiu, (n) => salvarRelato(p, { saiu: n }), `Meu saiu: ${p.nome}`)}</td>
                  <td className="r">{p.tipos.length ? <span className="muted">{num(meu?.qtd || 0)}</span> : campo(meu?.qtd, (n) => salvarRelato(p, { qtd: n }), `Meus entregues: ${p.nome}`)}</td>
                  <td className="r">{fx?.saiu != null ? num(fx.saiu) : <span className="muted">—</span>}</td><td className="r">{fx?.qtd != null ? num(fx.qtd) : <span className="muted">—</span>}</td>
                  <td>{veredito(meu?.saiu, meu?.qtd, fx?.saiu, fx?.qtd, !!meu, !!fx)}</td>
                </tr>
                {p.tipos.map((t) => { const m = meu?.modais?.[t.id], f = fx?.modais?.[t.id]; return (
                  <tr key={t.id}><td className="small" style={{ paddingLeft: 22 }}>↳ {t.nome}</td>
                    <td className="r">{campo(m?.saiu || null, (n) => salvarRelato(p, { saiu: n || 0 }, t.id), `Meu saiu (${t.nome}): ${p.nome}`)}</td>
                    <td className="r">{campo(m?.qtd || null, (n) => salvarRelato(p, { qtd: n || 0 }, t.id), `Meus entregues (${t.nome}): ${p.nome}`)}</td>
                    <td className="r small">{f ? num(f.saiu || 0) : ''}</td><td className="r small">{f ? num(f.qtd || 0) : ''}</td>
                    <td>{(m || f) ? veredito(m?.saiu, m?.qtd, f?.saiu, f?.qtd, !!m, !!f) : null}</td></tr>
                ); })}
              </Fragment>
            ))}
          </tbody></table></div>
          <p className="small muted" style={{ marginTop: 10 }}>Você pode ajustar seus números dos últimos 45 dias. Os da Fenix você só vê.</p>
        </div>
      </div>
    );
  };

  /* ---------- entregas do dia, por parceiro ---------- */
  const doDia = D.linhas.filter((l) => l.data === dia);
  const tSaiu = doDia.reduce((t, l) => t + (l.saiu || 0), 0), tEnt = doDia.reduce((t, l) => t + (l.qtd || 0), 0), tFalta = doDia.reduce((t, l) => t + faltou(l), 0);

  const hojeTab = () => (
    <div className="stack">
      <div className="card">
        <div className="row" style={{ gap: 12, flexWrap: 'wrap', alignItems: 'center' }}>
          <button className="btn icon" onClick={() => setDia(addDias(dia, -1))} aria-label="Dia anterior"><Icon n="left" /></button>
          <input className="inp" type="date" value={dia} onChange={(e) => e.target.value && setDia(e.target.value)} style={{ width: 170 }} aria-label="Dia" />
          <button className="btn icon" onClick={() => setDia(addDias(dia, 1))} aria-label="Próximo dia"><Icon n="right" /></button>
          {dia !== h && <button className="btn sm" onClick={() => setDia(h)}>Hoje</button>}
        </div>
        <div className="row" style={{ gap: 30, flexWrap: 'wrap', marginTop: 14 }}>
          <span><span className="small muted">Saiu com você</span><br /><b style={grande}>{num(tSaiu)}</b></span>
          <span><span className="small muted">Entregues</span><br /><b className="up" style={grande}>{num(tEnt)}</b></span>
          <span><span className="small muted">Faltam entregar</span><br /><b className={tFalta ? 'warn' : 'up'} style={grande}>{num(tFalta)}</b></span>
        </div>
      </div>
      {doDia.length === 0 ? <div className="card"><p className="muted">Nenhuma carga lançada para você neste dia.</p></div> : (
        <div className="grid g2">
          {doDia.map((l) => {
            const falta = faltou(l), p = l.saiu ? Math.min(100, Math.round(((l.qtd || 0) / l.saiu) * 100)) : 0;
            return (
              <div className="card" key={l.empresaId}>
                <h2 style={{ marginBottom: 8 }}>{nomeP(l.empresaId)}</h2>
                <div className="row" style={{ gap: 22, flexWrap: 'wrap' }}>
                  <span><span className="small muted">Saiu</span><br /><b style={grande}>{num(l.saiu || 0)}</b></span>
                  <span><span className="small muted">Entregues</span><br /><b className="up" style={grande}>{num(l.qtd || 0)}</b></span>
                  <span><span className="small muted">Faltam</span><br /><b className={falta ? 'warn' : 'up'} style={grande}>{num(falta)}</b></span>
                </div>
                <div style={{ height: 8, borderRadius: 6, background: 'var(--line)', overflow: 'hidden', margin: '12px 0 4px' }} role="progressbar" aria-valuenow={p} aria-valuemin={0} aria-valuemax={100} aria-label={`${nomeP(l.empresaId)}: ${p}% entregue`}><div style={{ width: `${p}%`, height: '100%', background: p >= 100 ? '#2fbf71' : 'var(--ac)' }} /></div>
                <p className="small muted">{p}% entregue</p>
                {l.modais && Object.keys(l.modais).length > 0 && (
                  <div className="list" style={{ marginTop: 6 }}>
                    {Object.entries(l.modais).map(([tid, v]) => <div className="item" key={tid}><span className="small"><b>{tipoNome(l.empresaId, tid)}</b></span><span className="small">saiu {num(v.saiu || 0)} · entregues <b className="up">{num(v.qtd || 0)}</b> · faltam <b className={(v.saiu || 0) > (v.qtd || 0) ? 'warn' : ''}>{num(Math.max(0, (v.saiu || 0) - (v.qtd || 0)))}</b></span></div>)}
                  </div>
                )}
              </div>
            );
          })}
        </div>
      )}
    </div>
  );

  /* ---------- extrato das cargas (período) ---------- */
  const q = periodo(per);
  const doPer = D.linhas.filter((l) => l.data >= q.ini && l.data <= q.fim).sort((a, b) => a.data.localeCompare(b.data));
  const porParceiro = new Map();
  for (const l of doPer) { const x = porParceiro.get(l.empresaId) || { saiu: 0, qtd: 0 }; x.saiu += l.saiu || 0; x.qtd += l.qtd || 0; porParceiro.set(l.empresaId, x); }
  const pSaiu = doPer.reduce((t, l) => t + (l.saiu || 0), 0), pEnt = doPer.reduce((t, l) => t + (l.qtd || 0), 0);
  const pdfExtrato = () => gerarPdf({
    titulo: `Extrato das cargas · ${nome}`, subtitulo: `${dataBR(q.ini)} a ${dataBR(q.fim)}`, arquivo: `extrato-${nome.replace(/\s+/g, '-').toLowerCase()}-${q.ini}.pdf`,
    resumo: [['Saíram com você', num(pSaiu)], ['Entregues', num(pEnt)], ['Faltaram', num(Math.max(0, pSaiu - pEnt))]],
    colunas: ['Data', 'Parceiro', 'Tipo', 'Saiu', 'Entregues', 'Faltam'],
    linhas: doPer.flatMap((l) => (l.modais && Object.keys(l.modais).length
      ? Object.entries(l.modais).map(([tid, v]) => [dataBR(l.data), nomeP(l.empresaId), tipoNome(l.empresaId, tid), num(v.saiu || 0), num(v.qtd || 0), num(Math.max(0, (v.saiu || 0) - (v.qtd || 0)))])
      : [[dataBR(l.data), nomeP(l.empresaId), '', num(l.saiu || 0), num(l.qtd || 0), num(faltou(l))]])),
  });
  const extratoTab = () => (
    <div className="stack">
      <div className="card">
        <div className="row between" style={{ gap: 12, flexWrap: 'wrap' }}>
          <Chips valor={per} onChange={setPer} opcoes={PERIODOS} />
          <button className="btn ac" onClick={pdfExtrato} disabled={!doPer.length}><Icon n="print" size={18} /> Baixar extrato das cargas (PDF)</button>
        </div>
        <p className="small muted" style={{ marginTop: 10 }}>{dataBR(q.ini)} a {dataBR(q.fim)}</p>
        <div className="row" style={{ gap: 30, flexWrap: 'wrap', marginTop: 8 }}>
          <span><span className="small muted">Saíram com você</span><br /><b style={grande}>{num(pSaiu)}</b></span>
          <span><span className="small muted">Entregues</span><br /><b className="up" style={grande}>{num(pEnt)}</b></span>
          <span><span className="small muted">Faltaram</span><br /><b className={pSaiu > pEnt ? 'warn' : 'up'} style={grande}>{num(Math.max(0, pSaiu - pEnt))}</b></span>
        </div>
      </div>
      <div className="card">
        <h2>Por parceiro</h2>
        {porParceiro.size === 0 ? <p className="muted">Nada neste período.</p> : (
          <div className="tbl-wrap"><table className="tbl"><thead><tr><th>Parceiro</th><th className="r">Saiu</th><th className="r">Entregues</th><th className="r">Faltam</th></tr></thead><tbody>
            {[...porParceiro].map(([id, x]) => <tr key={id}><td><b>{nomeP(id)}</b></td><td className="r">{num(x.saiu)}</td><td className="r up">{num(x.qtd)}</td><td className="r">{x.saiu > x.qtd ? <b className="warn">{num(x.saiu - x.qtd)}</b> : <span className="up">✔</span>}</td></tr>)}
          </tbody></table></div>
        )}
      </div>
      <div className="card">
        <h2>Dia a dia</h2>
        {doPer.length === 0 ? <p className="muted">Nada neste período.</p> : (
          <div className="tbl-wrap"><table className="tbl"><thead><tr><th>Dia</th><th>Parceiro</th><th className="r">Saiu</th><th className="r">Entregues</th><th className="r">Faltam</th></tr></thead><tbody>
            {doPer.map((l, i) => <tr key={`${l.data}${l.empresaId}${i}`}><td>{dataBR(l.data).slice(0, 5)}</td><td>{nomeP(l.empresaId)}</td><td className="r">{num(l.saiu || 0)}</td><td className="r up">{num(l.qtd || 0)}</td><td className="r">{faltou(l) ? <b className="warn">{num(faltou(l))}</b> : ''}</td></tr>)}
          </tbody></table></div>
        )}
      </div>
    </div>
  );

  /* ---------- notas fiscais ---------- */
  const [nf, setNf] = useState({ empresaId: '', numero: '', volumes: '1', obs: '' });
  const [arquivo, setArquivo] = useState(null);
  const [enviando, setEnviando] = useState(false);
  const [filtroNf, setFiltroNf] = useState('pendente');
  const notas = D.notas.filter((n) => filtroNf === 'todas' || n.status === filtroNf).sort((a, b) => b.data.localeCompare(a.data));
  const pendentes = D.notas.filter((n) => n.status === 'pendente').length;
  const enviar = async () => {
    const numero = nf.numero.trim(); if (!numero || enviando) return;
    setEnviando(true);
    try {
      await act.nfAdd({ empresaId: nf.empresaId || D.parceiros[0]?.id || null, numero, volumes: Math.max(0, numeroOuNulo(nf.volumes) ?? 1), obs: nf.obs.trim(), motoristaId, arquivo });
      setNf({ ...nf, numero: '', volumes: '1', obs: '' }); setArquivo(null);
    } catch { /* o aviso de erro já aparece no topo; os dados ficam no formulário para tentar de novo */ }
    setEnviando(false);
  };
  const abrirAnexo = async (n) => {
    try { const u = await urlAnexo(n.arquivo); if (u) window.open(u, '_blank', 'noopener'); else window.alert('Na demonstração o arquivo não fica guardado.'); }
    catch (e) { window.alert(e.message || 'Não foi possível abrir o anexo.'); }
  };
  const notasTab = () => (
    <div className="stack">
      <div className="card">
        <h2 style={{ marginBottom: 10 }}>Enviar nota fiscal (NF)</h2>
        <div className="row" style={{ gap: 12, flexWrap: 'wrap', alignItems: 'flex-end' }}>
          <label className="f">Parceiro<select className="sel" value={nf.empresaId || D.parceiros[0]?.id || ''} onChange={(e) => setNf({ ...nf, empresaId: e.target.value })}>{D.parceiros.map((p) => <option key={p.id} value={p.id}>{p.nome}</option>)}</select></label>
          <label className="f">Número da NF<input className="inp" inputMode="numeric" value={nf.numero} onChange={(e) => setNf({ ...nf, numero: e.target.value })} onKeyDown={(e) => e.key === 'Enter' && enviar()} style={{ width: 160 }} /></label>
          <label className="f">Volumes<input className="inp" inputMode="numeric" value={nf.volumes} onChange={(e) => setNf({ ...nf, volumes: e.target.value })} style={{ width: 90 }} /></label>
          <label className="f" style={{ flex: '1 1 180px' }}>Observação (opcional)<input className="inp" value={nf.obs} onChange={(e) => setNf({ ...nf, obs: e.target.value })} /></label>
          <label className="f" style={{ flex: '1 1 220px' }}>Anexar a NF (foto ou PDF)
            <input className="inp" type="file" accept="image/*,application/pdf" onChange={(e) => setArquivo(e.target.files?.[0] || null)} key={arquivo ? 'com' : 'sem'} />
          </label>
          <button className="btn ac" onClick={enviar} disabled={!nf.numero.trim() || enviando}><Icon n="upload" size={18} /> {enviando ? 'Enviando…' : 'Enviar NF'}</button>
        </div>
        {arquivo && <p className="small muted" style={{ marginTop: 8 }}>Anexo: <b>{arquivo.name}</b> ({Math.max(1, Math.round(arquivo.size / 1024))} KB) · <button className="btn sm" onClick={() => setArquivo(null)}>Remover anexo</button></p>}
      </div>
      <div className="card">
        <div className="row between" style={{ gap: 10, flexWrap: 'wrap', marginBottom: 10 }}>
          <h2 style={{ margin: 0 }}>Minhas notas</h2>
          <Chips valor={filtroNf} onChange={setFiltroNf} opcoes={[['pendente', 'Pendentes', pendentes], ['entregue', 'Entregues'], ['todas', 'Todas']]} />
        </div>
        {notas.length === 0 ? <p className="muted">Nenhuma nota {filtroNf === 'pendente' ? 'pendente' : 'neste filtro'}.</p> : (
          <div className="list">
            {notas.map((n) => (
              <div className="item" key={n.id}>
                <span><b>NF {n.numero}</b> <span className="muted small">· {nomeP(n.empresaId)} · {n.volumes} volume(s) · {dataBR(n.data).slice(0, 5)}{n.obs ? ` · ${n.obs}` : ''}</span>{n.arquivo && <> <button className="btn sm" onClick={() => abrirAnexo(n)}>📎 Ver anexo</button></>}</span>
                <span className="row" style={{ gap: 6 }}>
                  {n.status === 'pendente'
                    ? <><button className="btn sm ac" onClick={() => act.nfStatus(n.id, 'entregue')}><Icon n="check" size={14} /> Entregue</button><button className="btn sm danger" onClick={() => { if (window.confirm(`Apagar a NF ${n.numero}?`)) act.nfDel(n.id, n.arquivo); }} aria-label="Apagar NF"><Icon n="x" size={14} /></button></>
                    : <><span className="up small">✔ Entregue</span><button className="btn sm" onClick={() => act.nfStatus(n.id, 'pendente')}>Desfazer</button></>}
                </span>
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  );

  return (
    <div className="stack">
      <div className="card">
        <h2 style={{ marginBottom: 4 }}>Olá, {nome}</h2>
        <p className="small muted" style={{ marginBottom: 10 }}>Aqui você vê só o que é seu: cargas, entregas, o que falta, suas notas fiscais{permitido ? ' e o seu acerto' : ''}.</p>
        <Chips valor={aba} onChange={setAba} opcoes={[['hoje', 'Entregas'], ['confronto', 'Meu lançamento × Fenix'], ['extrato', 'Extrato das cargas'], ['notas', 'Notas fiscais', pendentes || undefined], ...(permitido ? [['acerto', 'Meu acerto']] : [])]} />
      </div>
      {aba === 'hoje' ? hojeTab() : aba === 'confronto' ? confrontoTab() : aba === 'extrato' ? extratoTab() : aba === 'acerto' && acQ ? acertoTab() : notasTab()}
    </div>
  );
}
