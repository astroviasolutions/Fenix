import { Fragment, useMemo, useState } from 'react';
import { addDias, brl, dataBR, hoje, num, pacotesPeriodo, quinzena, quinzenaAnterior, quinzenaSeguinte, valorMotorista } from '../lib.js';
import { act, useStore } from '../store.js';
import { temServidor } from '../auth.js';
import { Chips, Icon, Vazio } from '../ui.jsx';
import { matrizDoTexto, numeroOuNulo } from '../controle.js';
import { Ferramentas, ImportarPlanilha } from './ControleExcel.jsx';

const MOTIVOS = [['avaria', 'Avaria'], ['devolucao', 'Devolução'], ['endereco', 'Endereço incorreto'], ['ausente', 'Cliente ausente'], ['outro', 'Outro']];
const DIAS = ['dom', 'seg', 'ter', 'qua', 'qui', 'sex', 'sáb'];
const diaSemana = (d) => DIAS[new Date(d + 'T12:00:00').getDay()];
const lista = (ini, fim) => { const r = []; for (let d = ini; d <= fim; d = addDias(d, 1)) r.push(d); return r; };

/* Célula numérica estilo Excel: setas e Enter navegam, colar um bloco copiado do Excel preenche várias células.
   Vazio apaga o lançamento (volta a valer o cálculo automático). */
function Cel({ valor, bipado, diverge, onSave, onPaste, r, c }) {
  const foca = (dr, dc) => document.querySelector(`.cel[data-r="${r + dr}"][data-c="${c + dc}"]`)?.focus();
  return (
    <input className={`cel${diverge ? ' diverge' : ''}`} inputMode="numeric" data-r={r} data-c={c} key={`${valor}-${bipado}`} defaultValue={valor ?? ''} placeholder={bipado ? String(bipado) : ''}
      title={diverge ? `Digitado ${valor}; cálculo automático: ${bipado}` : bipado ? `${bipado} pelo cálculo automático` : ''}
      onFocus={(e) => e.target.select()}
      onKeyDown={(e) => {
        const mv = { ArrowDown: [1, 0], Enter: [1, 0], ArrowUp: [-1, 0], ArrowRight: [0, 1], ArrowLeft: [0, -1] }[e.key];
        if (mv) { e.preventDefault(); e.currentTarget.blur(); foca(...mv); }
      }}
      onPaste={(e) => { const t = e.clipboardData.getData('text'); if (/[\t\n]/.test(t.trim())) { e.preventDefault(); onPaste(r, c, matrizDoTexto(t)); } }}
      onBlur={(e) => { const t = e.target.value.trim(); const n = t === '' ? null : numeroOuNulo(t); if (n !== (valor ?? null) && !(t !== '' && n === null)) onSave(n); else e.target.value = valor ?? ''; }} />
  );
}

/* Substitui a planilha de controle: pacotes por dia, motorista e parceiro. */
export default function Contagem() {
  const S = useStore();
  const [q, setQ] = useState(() => quinzena(hoje()));
  const [modo, setModo] = useState('baixa');
  const [novo, setNovo] = useState({ m: '', e: '', saiu: '' });
  const [motId, setMotId] = useState('');
  const [dia, setDia] = useState(hoje());
  const [impVazio, setImpVazio] = useState(false);
  const mot = S.motoristas.find((m) => m.id === motId) || S.motoristas[0];

  const dados = useMemo(() => {
    const m = new Map();
    for (const x of pacotesPeriodo(S, { ini: q.ini, fim: q.fim })) m.set(`${x.data}|${x.motoristaId}|${x.empresaId}`, x);
    return m;
  }, [S, q]);
  const get = (d, m, e) => dados.get(`${d}|${m}|${e}`);

  if (!S.motoristas.length || !S.empresas.length) {
    return (
      <>
      <div className="card">
        <Vazio titulo="Comece pela planilha dele" texto="Traga a planilha de controle do mês (ex.: NOV_2026.xlsx). O sistema cadastra motoristas e parceiros, lança os números e confere se bate. Também aceita a TOTAL_2026 e a FENIX_2026.">
          <div className="row" style={{ justifyContent: 'center', flexWrap: 'wrap' }}>
            <button className="btn ac" onClick={() => setImpVazio(true)}><Icon n="upload" size={18} /> Importar planilha do cliente</button>
            {!temServidor && <button className="btn" onClick={() => act.carregarDemo()}>Ver com dados fictícios</button>}
          </div>
        </Vazio>
      </div>
      <ImportarPlanilha aberto={impVazio} fechar={() => setImpVazio(false)} />
      </>
    );
  }

  const dias = lista(q.ini, q.fim);
  const emps = S.empresas;
  /* colar um bloco do Excel a partir da célula clicada: linhas = dias (ou motoristas), colunas = parceiros */
  const colarMot = (r0, c0, mx) => act.contarLote(mx.flatMap((linha, i) => linha.flatMap((cel, j) => { const n = numeroOuNulo(cel); const d = dias[r0 + i], e = emps[c0 + j]; return n == null || !d || !e ? [] : [{ data: d, motoristaId: mot.id, empresaId: e.id, qtd: n }]; })));
  const colarDia = (d, r0, c0, mx) => act.contarLote(mx.flatMap((linha, i) => linha.flatMap((cel, j) => { const n = numeroOuNulo(cel); const m = S.motoristas[r0 + i], e = emps[c0 + j]; return n == null || !m || !e ? [] : [{ data: d, motoristaId: m.id, empresaId: e.id, qtd: n }]; })));

  /* ---- baixa do dia: quanto saiu com cada motorista, quanto já foi entregue e quanto falta ---- */
  const baixaDia = () => {
    const d = dia < q.ini || dia > q.fim ? q.ini : dia;
    const linhas = [];
    for (const m of S.motoristas) for (const e of emps) { const x = get(d, m.id, e.id); if (x && (x.saiu != null || x.qtd > 0)) linhas.push({ m, e, x }); }
    const tSaiu = linhas.reduce((t, l) => t + (l.x.saiu || 0), 0);
    const tEnt = linhas.reduce((t, l) => t + (l.x.qtd || 0), 0);
    const tFalta = linhas.reduce((t, l) => t + (l.x.saiu != null ? Math.max(0, l.x.saiu - (l.x.qtd || 0)) : 0), 0);
    const pct = tSaiu ? Math.min(100, Math.round((tEnt / tSaiu) * 100)) : 0;
    const somaMot = (mt) => Object.values(mt || {}).reduce((t, v) => t + (v || 0), 0);
    const tMot = Object.fromEntries(MOTIVOS.map(([k]) => [k, linhas.reduce((t, l) => t + (l.x.motivos?.[k] || 0), 0)]));
    const tSemMotivo = linhas.reduce((t, l) => t + (l.x.saiu != null ? Math.max(0, l.x.saiu - (l.x.qtd || 0) - somaMot(l.x.motivos)) : 0), 0);
    const salvar = (m, e, patch) => act.contarCarga(d, m.id, e.id, patch);
    const mNovo = S.motoristas.find((m) => m.id === novo.m) || S.motoristas[0], eNovo = emps.find((e) => e.id === novo.e) || emps[0];
    const adicionar = () => { const n = numeroOuNulo(novo.saiu); if (n == null || n < 0 || !mNovo || !eNovo) return; salvar(mNovo, eNovo, { saiu: n }); setNovo({ ...novo, saiu: '' }); };
    return (
      <div className="card">
        <div className="row" style={{ marginBottom: 12, flexWrap: 'wrap', gap: 12 }}>
          <label className="f">Dia<input className="inp" type="date" min={q.ini} max={q.fim} value={d} onChange={(e) => setDia(e.target.value)} /></label>
          <div className="row" style={{ gap: 18, flexWrap: 'wrap' }}>
            <span><span className="small muted">Saíram</span><br /><b style={{ font: 'italic 800 26px var(--f1)' }}>{num(tSaiu)}</b></span>
            <span><span className="small muted">Entregues</span><br /><b className="up" style={{ font: 'italic 800 26px var(--f1)' }}>{num(tEnt)}</b></span>
            <span><span className="small muted">Em base (não entregues)</span><br /><b className={tFalta ? 'warn' : 'up'} style={{ font: 'italic 800 26px var(--f1)' }}>{num(tFalta)}</b></span>
            <span><span className="small muted">Concluído</span><br /><b style={{ font: 'italic 800 26px var(--f1)' }}>{pct}%</b></span>
          </div>
        </div>
        {tFalta > 0 && (
          <p className="small" style={{ marginBottom: 10 }}>Em base: {MOTIVOS.filter(([k]) => tMot[k]).map(([k, nome]) => <span key={k} style={{ marginRight: 14 }}><b>{num(tMot[k])}</b> {nome.toLowerCase()}</span>)}{tSemMotivo > 0 && <span className="warn"><b>{num(tSemMotivo)}</b> sem motivo informado</span>}</p>
        )}
        {linhas.length === 0 ? <p className="muted">Nenhuma carga lançada neste dia. Use o formulário abaixo: escolha o motorista, o parceiro e quantos pacotes saíram.</p> : (
          <div className="tbl-wrap"><table className="tbl grade"><thead><tr><th>Motorista</th><th>Parceiro</th><th className="r">Saiu</th><th className="r">Entregues</th><th>Dar baixa</th><th className="r">Falta</th><th style={{ minWidth: 90 }}>Andamento</th></tr></thead><tbody>
            {linhas.map(({ m, e, x }, ri) => {
              const ent = x.qtd || 0, saiu = x.saiu, falta = saiu != null ? saiu - ent : null;
              const p = saiu ? Math.min(100, Math.round((ent / saiu) * 100)) : 0;
              const mv = x.motivos || {}, semMotivo = saiu != null ? Math.max(0, saiu - ent - somaMot(mv)) : 0;
              return (
                <Fragment key={`${m.id}|${e.id}`}>
                <tr><td><b>{m.nome}</b></td><td>{e.nome}</td>
                  <td className="r"><Cel r={ri} c={0} onPaste={() => {}} valor={saiu} onSave={(n) => salvar(m, e, { saiu: n })} /></td>
                  <td className="r"><Cel r={ri} c={1} onPaste={() => {}} valor={x.manual} bipado={x.bipado} diverge={x.diverge} onSave={(n) => salvar(m, e, { qtd: n })} /></td>
                  <td><div className="row" style={{ gap: 6, flexWrap: 'wrap' }}>
                    <button className="btn sm" onClick={() => salvar(m, e, { qtd: Math.max(0, ent - 1) })} aria-label="Desfazer uma entrega" title="Desfazer 1">−1</button>
                    <button className="btn sm ac" onClick={() => salvar(m, e, { qtd: ent + 1 })}>+1</button>
                    <button className="btn sm" onClick={() => salvar(m, e, { qtd: ent + 5 })}>+5</button>
                    {saiu != null && falta > 0 && <button className="btn sm" onClick={() => salvar(m, e, { qtd: saiu })}><Icon n="check" size={14} /> Tudo</button>}
                  </div></td>
                  <td className="r">{falta == null ? <span className="muted small">sem carga</span> : falta > 0 ? <b className="warn">{num(falta)}</b> : falta === 0 ? <span className="up">✔ 0</span> : <span className="warn small">{num(-falta)} a mais</span>}</td>
                  <td>{saiu ? <div style={{ height: 8, borderRadius: 6, background: 'var(--line)', overflow: 'hidden' }} role="progressbar" aria-valuenow={p} aria-valuemin={0} aria-valuemax={100} aria-label={`${m.nome}, ${e.nome}: ${p}% entregue`}><div style={{ width: `${p}%`, height: '100%', background: p >= 100 ? 'var(--up, #2e9e5b)' : 'var(--ac)' }} /></div> : null}</td></tr>
                {falta > 0 && (
                  <tr><td colSpan={7} style={{ paddingTop: 0 }}>
                    <div className="row" style={{ gap: 12, flexWrap: 'wrap', alignItems: 'center' }}>
                      <span className="small"><b>{num(falta)}</b> em base · motivo:</span>
                      {MOTIVOS.map(([k, nome]) => (
                        <label key={k} className="small row" style={{ gap: 6 }}>{nome}
                          <input className="inp" inputMode="numeric" defaultValue={mv[k] || ''} key={`${k}-${mv[k] || ''}`} style={{ width: 64, padding: '4px 8px' }} aria-label={`${nome}: quantidade de pacotes (${m.nome}, ${e.nome})`}
                            onFocus={(ev) => ev.target.select()}
                            onBlur={(ev) => { const n = numeroOuNulo(ev.target.value.trim()); const v = ev.target.value.trim() === '' ? 0 : n; if (v == null || v < 0) { ev.target.value = mv[k] || ''; return; } if (v !== (mv[k] || 0)) salvar(m, e, { motivos: { ...mv, [k]: v } }); }} />
                        </label>
                      ))}
                      {semMotivo > 0 ? <span className="warn small">faltam classificar {num(semMotivo)}</span> : <span className="up small">✔ todos classificados</span>}
                    </div>
                  </td></tr>
                )}
                </Fragment>
              );
            })}
          </tbody><tfoot><tr><td colSpan={2}>Total do dia</td><td className="r">{num(tSaiu)}</td><td className="r">{num(tEnt)}</td><td /><td className="r">{num(tFalta)}</td><td /></tr></tfoot></table></div>
        )}
        <div className="card" style={{ marginTop: 14, padding: 14 }}>
          <b>Lançar carga que saiu</b>
          <div className="row" style={{ marginTop: 8, flexWrap: 'wrap', gap: 10, alignItems: 'flex-end' }}>
            <label className="f">Motorista<select className="sel" value={mNovo?.id || ''} onChange={(e) => setNovo({ ...novo, m: e.target.value })}>{S.motoristas.map((m) => <option key={m.id} value={m.id}>{m.nome}</option>)}</select></label>
            <label className="f">Parceiro<select className="sel" value={eNovo?.id || ''} onChange={(e) => setNovo({ ...novo, e: e.target.value })}>{emps.map((e) => <option key={e.id} value={e.id}>{e.nome}</option>)}</select></label>
            <label className="f">Pacotes que saíram<input className="inp" inputMode="numeric" value={novo.saiu} onChange={(e) => setNovo({ ...novo, saiu: e.target.value })} onKeyDown={(e) => e.key === 'Enter' && adicionar()} style={{ width: 120 }} /></label>
            <button className="btn ac" onClick={adicionar} disabled={numeroOuNulo(novo.saiu) == null}><Icon n="plus" size={18} /> Lançar</button>
          </div>
          <p className="small muted" style={{ marginTop: 8 }}>Depois é só dar baixa com <b>+1</b>, <b>+5</b> ou <b>Tudo</b>, ou digitar o total de entregues. O número de <b>entregues</b> é o que vale para a comissão e o resultado.</p>
        </div>
      </div>
    );
  };

  /* ---- por motorista: uma "aba" da planilha ---- */
  const porMotorista = () => {
    const tot = emps.map((e) => dias.reduce((t, d) => t + (get(d, mot.id, e.id)?.qtd || 0), 0));
    const soma = tot.reduce((a, b) => a + b, 0);
    const v = valorMotorista(S, mot);
    return (
      <div className="card">
        <div className="row between" style={{ marginBottom: 12, flexWrap: 'wrap', gap: 10 }}>
          <Chips valor={mot.id} onChange={setMotId} opcoes={S.motoristas.map((m) => [m.id, m.nome])} />
        </div>
        <div className="tbl-wrap"><table className="tbl grade"><thead><tr><th>Data</th>{emps.map((e) => <th key={e.id} className="r">{e.nome}</th>)}<th className="r">Dia</th></tr></thead><tbody>
          {dias.map((d, ri) => {
            const linha = emps.map((e) => get(d, mot.id, e.id));
            return (<tr key={d} className={d === hoje() ? 'hoje' : ''}><td><b>{dataBR(d).slice(0, 5)}</b> <span className="muted small">{diaSemana(d)}</span></td>
              {emps.map((e, i) => <td key={e.id} className="r"><Cel r={ri} c={i} onPaste={colarMot} valor={linha[i]?.manual} bipado={linha[i]?.bipado} diverge={linha[i]?.diverge} onSave={(n) => act.contar(d, mot.id, e.id, n)} /></td>)}
              <td className="r"><b>{num(linha.reduce((t, x) => t + (x?.qtd || 0), 0)) || ''}</b></td></tr>);
          })}
        </tbody><tfoot>
          <tr><td>Total</td>{tot.map((t, i) => <td key={i} className="r">{num(t)}</td>)}<td className="r">{num(soma)}</td></tr>
          <tr className="ac"><td>× {mot.tipo === 'fixo' ? 'fixo mensal' : brl(v)}</td>{tot.map((t, i) => <td key={i} className="r">{mot.tipo === 'fixo' ? '' : brl(t * v)}</td>)}<td className="r">{mot.tipo === 'fixo' ? brl(Math.round(mot.valor / 2)) : brl(soma * v)}</td></tr>
        </tfoot></table></div>
        <p className="small muted" style={{ marginTop: 10 }}>Número em cinza = calculado automaticamente (rotas e entregas). Digitar só para corrigir. Célula laranja = o que você digitou difere do cálculo automático.</p>
      </div>
    );
  };

  /* ---- por dia: todos os motoristas de uma vez (lançamento do começo do dia) ---- */
  const porDia = () => {
    const d = dia < q.ini || dia > q.fim ? q.ini : dia;
    const totE = emps.map((e) => S.motoristas.reduce((t, m) => t + (get(d, m.id, e.id)?.qtd || 0), 0));
    return (
      <div className="card">
        <div className="row" style={{ marginBottom: 12, flexWrap: 'wrap' }}>
          <label className="f">Dia<input className="inp" type="date" min={q.ini} max={q.fim} value={d} onChange={(e) => setDia(e.target.value)} /></label>
        </div>
        <div className="tbl-wrap"><table className="tbl grade"><thead><tr><th>Motorista</th>{emps.map((e) => <th key={e.id} className="r">{e.nome}</th>)}<th className="r">Total</th></tr></thead><tbody>
          {S.motoristas.map((m, ri) => {
            const linha = emps.map((e) => get(d, m.id, e.id));
            return (<tr key={m.id}><td><b>{m.nome}</b></td>
              {emps.map((e, i) => <td key={e.id} className="r"><Cel r={ri} c={i} onPaste={(r0, c0, mx) => colarDia(d, r0, c0, mx)} valor={linha[i]?.manual} bipado={linha[i]?.bipado} diverge={linha[i]?.diverge} onSave={(n) => act.contar(d, m.id, e.id, n)} /></td>)}
              <td className="r"><b>{num(linha.reduce((t, x) => t + (x?.qtd || 0), 0)) || ''}</b></td></tr>);
          })}
        </tbody><tfoot><tr><td>Total do dia</td>{totE.map((t, i) => <td key={i} className="r">{num(t)}</td>)}<td className="r">{num(totE.reduce((a, b) => a + b, 0))}</td></tr></tfoot></table></div>
      </div>
    );
  };

  return (
    <>
    <div className="stack">
      <div className="card">
        <div className="row between" style={{ flexWrap: 'wrap', gap: 12 }}>
          <div className="row">
            <button className="btn icon" onClick={() => setQ(quinzenaAnterior(q))} aria-label="Quinzena anterior"><Icon n="left" /></button>
            <b style={{ font: 'italic 800 24px var(--f1)' }}>{dataBR(q.ini)} a {dataBR(q.fim)}</b>
            <button className="btn icon" onClick={() => setQ(quinzenaSeguinte(q))} aria-label="Próxima quinzena"><Icon n="right" /></button>
          </div>
          <Chips valor={modo} onChange={setModo} opcoes={[['baixa', 'Baixa do dia'], ['motorista', 'Por motorista'], ['dia', 'Por dia']]} />
        </div>
        <Ferramentas q={q} motId={mot?.id} />
        <div className="row" style={{ marginTop: 12, flexWrap: 'wrap', gap: 10 }}>
          <span className="small muted">O número em cinza vem <b>sozinho</b> das rotas distribuídas e das entregas. Digite só para corrigir ou para parceiro sem romaneio (ex.: cartão).</span>
          <span className="small muted">Contar por:</span>
          <Chips valor={S.ajustes.contarPor || 'entregue'} onChange={(v) => act.ajustes({ contarPor: v })} opcoes={[['entregue', 'Entregues'], ['carga', 'Carga distribuída']]} />
        </div>
      </div>
      {modo === 'baixa' ? baixaDia() : modo === 'motorista' ? porMotorista() : porDia()}
    </div>
    <ImportarPlanilha aberto={impVazio} fechar={() => setImpVazio(false)} />
    </>
  );
}
