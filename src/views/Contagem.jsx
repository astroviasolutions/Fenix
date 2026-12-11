import { Fragment, useMemo, useState } from 'react';
import { addDias, brl, dataBR, hoje, norm, num, painelEmpresas, receitaModalidade, temModalidades, pacotesPeriodo, quinzena, quinzenaAnterior, quinzenaSeguinte, valorMotorista } from '../lib.js';
import { act, useStore } from '../store.js';
import { temServidor } from '../auth.js';
import { Chips, Icon, Money, OcultarBtn, OcultarTodos, Vazio } from '../ui.jsx';
import { numeroOuNulo } from '../controle.js';
import { Ferramentas, ImportarPlanilha } from './ControleExcel.jsx';
import Fechamento from './Fechamento.jsx';
import { consumirNav } from '../nav.js';
import Entrada from './EntradaModal.jsx';
import EstoqueTipos from './EstoqueTipos.jsx';
import { FECHA, MOTIVOS, NovaOcorrencia, SITUACAO, nomeMotivo, somaOc } from './ocorrencias.jsx';

const DIAS = ['dom', 'seg', 'ter', 'qua', 'qui', 'sex', 'sáb'];
const diaSemana = (d) => DIAS[new Date(d + 'T12:00:00').getDay()];
const lista = (ini, fim) => { const r = []; for (let d = ini; d <= fim; d = addDias(d, 1)) r.push(d); return r; };
const grande = { font: 'italic 800 26px var(--f1)' };

/* Campo numérico: Enter/setas navegam; vazio apaga. */
function Cel({ valor, onSave, r, c, rotulo }) {
  const foca = (dr, dc) => document.querySelector(`.cel[data-r="${r + dr}"][data-c="${c + dc}"]`)?.focus();
  return (
    <input className="cel" inputMode="numeric" data-r={r} data-c={c} key={valor ?? ''} defaultValue={valor ?? ''} aria-label={rotulo}
      onFocus={(e) => e.target.select()}
      onKeyDown={(e) => {
        const mv = { ArrowDown: [1, 0], Enter: [1, 0], ArrowUp: [-1, 0], ArrowRight: [0, 1], ArrowLeft: [0, -1] }[e.key];
        if (mv) { e.preventDefault(); e.currentTarget.blur(); foca(...mv); }
      }}
      onBlur={(e) => { const t = e.target.value.trim(); const n = t === '' ? null : numeroOuNulo(t); if (n !== (valor ?? null) && !(t !== '' && n === null)) onSave(n); else e.target.value = valor ?? ''; }} />
  );
}

/* Parceiro com regras de cobrança diferentes (ex.: TX Log): quanto ele mandou de cada tipo de pagamento.
   No dia: digita nº de notas, de pacotes e o valor-base; a regra de cada tipo (Ajustes) calcula o que ele paga. Na quinzena: só soma. */
function CobrancaCliente({ e, d, q, porDia }) {
  const S = useStore();
  const mods = e.modalidades || [];
  const regs = (S.cobrancas || []).filter((c) => c.empresaId === e.id && (porDia ? c.data === d : c.data >= q.ini && c.data <= q.fim));
  const linhas = mods.map((m) => {
    const rs = regs.filter((c) => c.modalidade === m.id);
    const c = { nfs: rs.reduce((t, x) => t + x.nfs, 0), qtd: rs.reduce((t, x) => t + x.qtd, 0), base: rs.reduce((t, x) => t + x.base, 0) };
    return { m, c, rec: receitaModalidade(m, c) };
  });
  const total = linhas.reduce((t, l) => t + l.rec, 0);
  const regra = (m) => [m.pct > 0 && `${Math.round(m.pct * 1000) / 10}% do valor`, m.porNf > 0 && `${brl(m.porNf)} por nota`, m.porPacote > 0 && `${brl(m.porPacote)} por pacote`].filter(Boolean).join(' + ') || 'sem valor definido (ajuste em Ajustes)';
  const num_ = (v) => { const n = numeroOuNulo(String(v).trim()); return n == null || n < 0 ? 0 : n; };
  return (
    <div style={{ margin: '10px 0', padding: '10px 12px', borderRadius: 14, border: '1px solid var(--line)' }}>
      <div className="row between" style={{ gap: 8, flexWrap: 'wrap' }}><b className="small">Cobrança por tipo · o que {e.nome} mandou</b><span className="small"><span className="muted">{porDia ? 'recebe no dia' : 'recebe na quinzena'}</span> <b className="up">{brl(total)}</b></span></div>
      <div className="stack" style={{ gap: 10, marginTop: 8 }}>
        {linhas.map(({ m, c, rec }) => (
          <div key={m.id} style={{ borderTop: '1px solid var(--line)', paddingTop: 8 }}>
            <div className="row between small" style={{ gap: 8, flexWrap: 'wrap' }}><span><b>{m.nome}</b> <span className="muted">· {regra(m)}</span></span><b>{brl(rec)}</b></div>
            {porDia ? (
              <div className="row" style={{ gap: 12, flexWrap: 'wrap', marginTop: 6 }}>
                {<label className="small row" style={{ gap: 6 }}>Notas<input className="cel" inputMode="numeric" key={`n${c.nfs}`} defaultValue={c.nfs || ''} onBlur={(ev) => act.cobrancaSet(d, e.id, m.id, { nfs: num_(ev.target.value) })} aria-label={`Notas de ${m.nome}`} /></label>}
                {<label className="small row" style={{ gap: 6 }}>Pacotes (entram no estoque)<input className="cel" inputMode="numeric" key={`q${c.qtd}`} defaultValue={c.qtd || ''} onBlur={(ev) => act.cobrancaSet(d, e.id, m.id, { qtd: num_(ev.target.value) })} aria-label={`Pacotes de ${m.nome}`} /></label>}
                {m.pct > 0 && <label className="small row" style={{ gap: 6 }}>Valor-base (frete)<span style={{ width: 120 }}><Money valor={c.base} onChange={(v) => act.cobrancaSet(d, e.id, m.id, { base: v })} /></span></label>}
              </div>
            ) : <p className="small muted" style={{ marginTop: 4 }}>{num(c.nfs)} nota(s){m.porPacote > 0 ? ` · ${num(c.qtd)} pacote(s)` : ''}{m.pct > 0 ? ` · base ${brl(c.base)}` : ''}</p>}
          </div>
        ))}
      </div>
    </div>
  );
}

/* Um motorista dentro do card de uma empresa: quanto saiu, quanto entregou, botões de baixa e o que ficou em base. */
/* O que o motorista lançou no login dele, ao lado do que a Fenix lançou (confronto). */
function RelatoMot({ relato, saiu, entregues, onUsar }) {
  if (!relato) return null;
  const dS = relato.saiu != null && saiu != null ? relato.saiu - saiu : 0, dQ = relato.qtd != null && entregues != null ? relato.qtd - entregues : 0, bate = dS === 0 && dQ === 0;   // compara só o que os dois lançaram
  return (
    <div className="small" style={{ marginTop: 6 }}>
      <span className="muted">Motorista lançou:</span> saiu <b>{num(relato.saiu || 0)}</b> · entregues <b>{num(relato.qtd || 0)}</b>{' '}
      {bate ? <b className="up">✔ bate</b> : <><b className="warn">≠ diferença (saiu {dS > 0 ? '+' : ''}{dS}, entregues {dQ > 0 ? '+' : ''}{dQ})</b> {onUsar && <button className="btn sm" onClick={onUsar}>Usar o dele</button>}</>}
    </div>
  );
}

function LinhaMot(props) { return temModalidades(props.e) ? <LinhaModal {...props} /> : <LinhaSimples {...props} />; }

/* Parceiro com cobrança por tipo: "Fulano está com 40 da TX Log, tipo NF". Saiu e entregues são lançados por tipo; os totais somam sozinhos. */
function LinhaModal({ m, e, x, r, d, relato }) {
  const mods = e.modalidades || [], modais = x?.modais || {};
  const totSaiu = mods.reduce((t, k) => t + (modais[k.id]?.saiu || 0), 0), totEnt = mods.reduce((t, k) => t + (modais[k.id]?.qtd || 0), 0);
  const falta = Math.max(0, totSaiu - totEnt);
  const sem = Math.max(0, falta - somaOc(x?.ocorrencias));
  return (
    <div style={{ padding: '12px 0', borderTop: '1px solid var(--line)' }}>
      <div className="row between" style={{ gap: 10, flexWrap: 'wrap' }}>
        <b>{m.nome}</b>
        <span className="small">{totSaiu || totEnt ? <>com ele <b className={falta ? 'warn' : 'up'}>{num(falta)}</b> de {num(totSaiu)} · entregues <b className="up">{num(totEnt)}</b></> : <span className="muted">sem carga lançada</span>}
          {(totSaiu > 0 || totEnt > 0 || x?.ocorrencias?.length) && <button className="btn sm danger" style={{ marginLeft: 8 }} onClick={() => { if (window.confirm(`Limpar o lançamento de ${m.nome} em ${e.nome} neste dia?`)) act.limparLancamentos(d, { empresaId: e.id, motoristaId: m.id }); }} aria-label="Limpar lançamento" title="Limpar este lançamento"><Icon n="x" size={14} /></button>}</span>
      </div>
      {mods.map((k, i) => {
        const v = modais[k.id] || { saiu: 0, qtd: 0 }, f = Math.max(0, (v.saiu || 0) - (v.qtd || 0)), ex = (v.qtd || 0) > (v.saiu || 0) && v.saiu > 0 ? v.qtd - v.saiu : 0;
        const salvar = (patch) => act.contarModal(d, m.id, e.id, k.id, patch);
        return (
          <div key={k.id} className="row" style={{ gap: 10, flexWrap: 'wrap', alignItems: 'center', marginTop: 8 }}>
            <span className="small" style={{ minWidth: 130 }}><b>{k.nome}</b></span>
            <label className="small row" style={{ gap: 6 }}>Saiu <Cel r={r * 8 + i} c={0} valor={v.saiu || null} rotulo={`Saiu (${k.nome}): ${m.nome}, ${e.nome}`} onSave={(n) => salvar({ saiu: n })} /></label>
            <label className="small row" style={{ gap: 6 }}>Entregues <Cel r={r * 8 + i} c={1} valor={v.qtd || null} rotulo={`Entregues (${k.nome}): ${m.nome}, ${e.nome}`} onSave={(n) => salvar({ qtd: n })} /></label>
            <button className="btn sm" onClick={() => salvar({ qtd: Math.max(0, (v.qtd || 0) - 1) })} aria-label={`Desfazer uma entrega (${k.nome})`}>−1</button>
            <button className="btn sm ac" onClick={() => salvar({ qtd: (v.qtd || 0) + 1 })}>+1</button>
            <button className="btn sm" onClick={() => salvar({ qtd: (v.qtd || 0) + 5 })}>+5</button>
            {f > 0 && <button className="btn sm" onClick={() => salvar({ qtd: v.saiu })}><Icon n="check" size={14} /> Tudo</button>}
            <span className="small">{ex ? <b className="down">ERRO: {num(ex)} a mais do que saiu</b> : f > 0 ? <b className="warn">{num(f)} com ele</b> : v.saiu ? <span className="up">✔</span> : null}</span>
          </div>
        );
      })}
      <RelatoMot relato={relato} saiu={totSaiu} entregues={totEnt} onUsar={relato?.modais ? () => { for (const [tid, v] of Object.entries(relato.modais)) act.contarModal(d, m.id, e.id, tid, { saiu: v.saiu || 0, qtd: v.qtd || 0 }); } : null} />
      {falta > 0 && (
        <details style={{ marginTop: 8 }}>
          <summary className="small" style={{ cursor: 'pointer' }}>O que ficou em base: registrar motivo{sem > 0 ? <> · <span className="warn">faltam {num(sem)}</span></> : <> · <span className="up">todos registrados</span></>}</summary>
          <div style={{ marginTop: 8 }}><NovaOcorrencia sem={sem} modalidades={mods} onAdd={(o) => act.ocorrenciaAdd(d, m.id, e.id, o)} /></div>
        </details>
      )}
    </div>
  );
}

function LinhaSimples({ m, e, x, r, d, relato }) {
  const saiu = x?.saiu ?? null, entregues = x?.manual ?? 0;
  const falta = saiu != null ? Math.max(0, saiu - entregues) : 0;
  const excesso = saiu != null && entregues > saiu ? entregues - saiu : 0;
  const p = saiu ? Math.min(100, Math.round((entregues / saiu) * 100)) : 0;
  const sem = Math.max(0, falta - somaOc(x?.ocorrencias));
  const salvar = (patch) => act.contarCarga(d, m.id, e.id, patch);
  return (
    <div style={{ padding: '12px 0', borderTop: '1px solid var(--line)' }}>
      <div className="row between" style={{ gap: 10, flexWrap: 'wrap' }}>
        <b>{m.nome}</b>
        <div className="row" style={{ gap: 14 }}>
          {(saiu != null || x?.manual != null || x?.ocorrencias?.length) && <button className="btn sm danger" onClick={() => { if (window.confirm(`Limpar o lançamento de ${m.nome} em ${e.nome} neste dia (saiu, entregues e ocorrências)?`)) act.limparLancamentos(d, { empresaId: e.id, motoristaId: m.id }); }} aria-label="Limpar lançamento" title="Limpar este lançamento"><Icon n="x" size={14} /></button>}
          <label className="small row" style={{ gap: 6 }}>Saiu <Cel r={r} c={0} valor={saiu} rotulo={`Saiu: ${m.nome}, ${e.nome}`} onSave={(n) => salvar({ saiu: n })} /></label>
          <label className="small row" style={{ gap: 6 }}>Entregues <Cel r={r} c={1} valor={x?.manual} rotulo={`Entregues: ${m.nome}, ${e.nome}`} onSave={(n) => salvar({ qtd: n })} /></label>
        </div>
      </div>
      <div className="row" style={{ gap: 6, flexWrap: 'wrap', marginTop: 8, alignItems: 'center' }}>
        <button className="btn sm" onClick={() => salvar({ qtd: Math.max(0, entregues - 1) })} aria-label="Desfazer uma entrega" title="Desfazer 1">−1</button>
        <button className="btn sm ac" onClick={() => salvar({ qtd: entregues + 1 })}>+1</button>
        <button className="btn sm" onClick={() => salvar({ qtd: entregues + 5 })}>+5</button>
        {saiu != null && falta > 0 && <button className="btn sm" onClick={() => salvar({ qtd: saiu })}><Icon n="check" size={14} /> Tudo</button>}
        <span className="small" style={{ marginLeft: 6 }}>
          {saiu == null ? <span className="muted">sem carga lançada</span> : excesso ? <b className="down" title="Entregou mais do que saiu: confira o número">ERRO: {num(excesso)} a mais do que saiu</b> : falta > 0 ? <b className="warn">{num(falta)} ainda com ele</b> : <span className="up">✔ tudo entregue</span>}
        </span>
      </div>
      <RelatoMot relato={relato} saiu={saiu} entregues={entregues} onUsar={() => salvar({ saiu: relato.saiu, qtd: relato.qtd })} />
      {saiu ? <div style={{ height: 6, borderRadius: 6, background: 'var(--line)', overflow: 'hidden', marginTop: 8 }} role="progressbar" aria-valuenow={p} aria-valuemin={0} aria-valuemax={100} aria-label={`${m.nome}, ${e.nome}: ${p}% entregue`}><div style={{ width: `${p}%`, height: '100%', background: p >= 100 ? 'var(--up, #2e9e5b)' : 'var(--ac)' }} /></div> : null}
      {falta > 0 && (
        <details style={{ marginTop: 8 }}>
          <summary className="small" style={{ cursor: 'pointer' }}>O que ficou em base: registrar motivo{sem > 0 ? <> · <span className="warn">faltam {num(sem)}</span></> : <> · <span className="up">todos registrados</span></>}</summary>
          <div style={{ marginTop: 8 }}><NovaOcorrencia sem={sem} onAdd={(o) => act.ocorrenciaAdd(d, m.id, e.id, o)} /></div>
        </details>
      )}
    </div>
  );
}

/* Tudo se lança aqui, à mão. O sistema só calcula: falta, em base, totais e valor a pagar. */
export default function Contagem({ ir }) {
  const S = useStore();
  const [inicial] = useState(() => consumirNav() || {});   // vindo do Painel: dia e motorista já escolhidos
  const [aba, setAba] = useState('dia');
  const [dia, setDiaEstado] = useState(inicial.dia || hoje());
  const [q, setQ] = useState(() => quinzena(inicial.dia || hoje()));
  const [motId, setMotId] = useState(inicial.motorista || '');
  const [fMot, setFMot] = useState(inicial.motorista || '');
  const [fCli, setFCli] = useState(inicial.cliente || '');
  const [modo, setModo] = useState('dia');          // 'dia' ou 'quinzena' (a quinzena toda em cards)
  const [entrada, setEntrada] = useState({ aberto: false, empresaId: '' });
  const [novo, setNovo] = useState({ m: '', e: '', saiu: '' });
  const [impVazio, setImpVazio] = useState(false);
  const [filtroOc, setFiltroOc] = useState({ ver: 'abertas', busca: '' });
  const mot = S.motoristas.find((m) => m.id === motId) || S.motoristas[0];
  const irDia = (d) => { if (!d) return; setDiaEstado(d); setQ(quinzena(d)); };

  /* só o que foi digitado (manual); o cálculo por romaneio/bipagem não entra aqui */
  const dados = useMemo(() => {
    const m = new Map();
    const ini = dia < q.ini ? dia : q.ini, fim = dia > q.fim ? dia : q.fim;
    for (const x of pacotesPeriodo(S, { ini, fim })) m.set(`${x.data}|${x.motoristaId}|${x.empresaId}`, x);
    return m;
  }, [S, q, dia]);
  const get = (d, m, e) => dados.get(`${d}|${m}|${e}`);

  if (!S.motoristas.length || !S.empresas.length) {
    return (
      <>
        <div className="card">
          <Vazio titulo="Comece pela planilha dele" texto="Traga a planilha de controle do mês (ex.: NOV_2026.xlsx). O sistema cadastra motoristas e parceiros e lança os números. Também aceita a TOTAL_2026 e a FENIX_2026.">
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
  const emps = S.empresas;

  /* ================= LANÇAR O DIA / QUINZENA: um card por cliente (empresa) ================= */
  const lancarDia = () => {
    const d = dia, porDia = modo === 'dia';
    const dias = porDia ? [d] : lista(q.ini, q.fim);
    const pe = painelEmpresas(S, q, d);
    const ent = (x) => x?.manual ?? 0;
    const emBase = (x) => (x?.saiu != null ? Math.max(0, x.saiu - ent(x)) : 0);
    const mots = fMot ? S.motoristas.filter((m) => m.id === fMot) : S.motoristas;
    const empsVis = fCli ? emps.filter((e) => e.id === fCli) : emps;
    const nomeM = (id) => S.motoristas.find((x) => x.id === id)?.nome || '—', nomeE = (id) => emps.find((x) => x.id === id)?.nome || '—';
    /* tudo o que foi lançado no período escolhido (dia ou quinzena), já filtrado por cliente e motorista */
    const regs = [];
    for (const dd of dias) for (const m of mots) for (const e of empsVis) { const x = get(dd, m.id, e.id); if (x && (x.saiu != null || x.manual != null)) regs.push({ dd, m, e, x }); }
    const tSaiu = regs.reduce((t, r) => t + (r.x.saiu || 0), 0), tEnt = regs.reduce((t, r) => t + ent(r.x), 0), tBase = regs.reduce((t, r) => t + emBase(r.x), 0);
    const pct = tSaiu ? Math.min(100, Math.round((tEnt / tSaiu) * 100)) : 0;
    const tMot = Object.fromEntries(MOTIVOS.map(([k]) => [k, regs.reduce((t, r) => t + (r.x.ocorrencias || []).filter((o) => o.motivo === k).reduce((a, o) => a + o.qtd, 0), 0)]));
    const tSem = regs.reduce((t, r) => t + Math.max(0, emBase(r.x) - somaOc(r.x.ocorrencias)), 0);
    const alertas = pe.filter((c) => !fCli || c.empresa.id === fCli).flatMap((c) => c.erros.filter((e) => e.tipo !== 'parceiro_difere' && (!fMot || e.tipo === 'acima_entrada' || e.motoristaId === fMot)).map((e) => ({ ...e, empresa: c.empresa.nome })));
    const todas = [];
    for (const c of S.contagens || []) { if ((fMot && c.motoristaId !== fMot) || (fCli && c.empresaId !== fCli)) continue; for (const o of c.ocorrencias || []) todas.push({ c, o }); }
    todas.sort((a, b) => a.c.data.localeCompare(b.c.data));
    const busca = norm(filtroOc.busca);
    const vis = todas.filter(({ c, o }) => (filtroOc.ver === 'todas' || o.status === 'aberto') && (!busca || norm(`${o.codigo} ${o.obs} ${nomeM(c.motoristaId)} ${nomeE(c.empresaId)} ${nomeMotivo(o.motivo)}`).includes(busca)));
    const abertas = todas.filter(({ o }) => o.status === 'aberto').length;
    let rIdx = 0;
    const resumoCli = (info, solto) => (
      <span className={solto ? 'small' : ''} style={{ display: 'inline-flex', gap: 12, flexWrap: 'wrap' }}>
        <span><span className="muted">enviou</span> <b>{num(info.entrou)}</b></span>
        <span><span className="muted">entregues</span> <b className="up">{num(info.entregues)}</b></span>
        <span><span className="muted">em base</span> <b className={info.naBase ? 'warn' : ''}>{num(info.naBase)}</b></span>
        <span><span className="muted">com motoristas</span> <b>{num(info.emRota)}</b></span>
      </span>
    );
    return (
      <>
        <div className="card">
          <div className="row between" style={{ gap: 14, flexWrap: 'wrap', alignItems: 'flex-end' }}>
            <div className="row" style={{ gap: 14, flexWrap: 'wrap', alignItems: 'center' }}>
              <Chips valor={modo} onChange={setModo} opcoes={[['dia', 'Dia'], ['quinzena', 'Quinzena inteira']]} />
              {porDia ? (
                <div className="row" style={{ gap: 6 }}>
                  <button className="btn icon" onClick={() => irDia(addDias(d, -1))} aria-label="Dia anterior"><Icon n="left" /></button>
                  <input className="inp" type="date" value={d} onChange={(e) => irDia(e.target.value)} aria-label="Dia" style={{ width: 170 }} />
                  <button className="btn icon" onClick={() => irDia(addDias(d, 1))} aria-label="Próximo dia"><Icon n="right" /></button>
                  {d !== hoje() && <button className="btn sm" onClick={() => irDia(hoje())}>Hoje</button>}
                </div>
              ) : (
                <div className="row" style={{ gap: 6 }}>
                  <button className="btn icon" onClick={() => setQ(quinzenaAnterior(q))} aria-label="Quinzena anterior"><Icon n="left" /></button>
                  <b style={{ font: 'italic 800 20px var(--f1)' }}>{dataBR(q.ini)} a {dataBR(q.fim)}</b>
                  <button className="btn icon" onClick={() => setQ(quinzenaSeguinte(q))} aria-label="Próxima quinzena"><Icon n="right" /></button>
                </div>
              )}
            </div>
            <div className="row" style={{ gap: 18, flexWrap: 'wrap' }}>
              <span><span className="small muted">Saíram{fMot ? ` com ${nomeM(fMot)}` : ''}</span><br /><b style={grande}>{num(tSaiu)}</b></span>
              <span><span className="small muted">Entregues</span><br /><b className="up" style={grande}>{num(tEnt)}</b></span>
              <span><span className="small muted">Em base</span><br /><b className={tBase ? 'warn' : 'up'} style={grande}>{num(tBase)}</b></span>
              <span><span className="small muted">Concluído</span><br /><b style={grande}>{pct}%</b></span>
            </div>
          </div>
          <div style={{ marginTop: 14 }}>
            <span className="small muted">Motorista:</span>{' '}
            <Chips valor={fMot} onChange={setFMot} opcoes={[['', 'Todos'], ...S.motoristas.map((m) => [m.id, m.nome])]} />
          </div>
          {tBase > 0 && (
            <p className="small" style={{ marginTop: 10 }}>Em base: {MOTIVOS.filter(([k]) => tMot[k]).map(([k, nome]) => <span key={k} style={{ marginRight: 14 }}><b>{num(tMot[k])}</b> {nome.toLowerCase()}</span>)}{tSem > 0 && <span className="warn"><b>{num(tSem)}</b> sem motivo informado</span>}</p>
          )}
        </div>

        <div className="card">
          <div className="row between" style={{ gap: 10, flexWrap: 'wrap', marginBottom: 12 }}>
            <b>Clientes</b> <OcultarTodos prefixo="cli:" rotulo="detalhes dos cards" />
            <button className="btn sm" onClick={() => setEntrada({ aberto: true, empresaId: fCli })}><Icon n="plus" size={14} /> Entrada (o que o cliente enviou)</button>
          </div>
          <div className="grid g3" style={{ gap: 10 }}>
            <button className={`btn${fCli === '' ? ' ac' : ''}`} style={{ height: 'auto', padding: '12px 14px', textAlign: 'left', display: 'block', borderRadius: 18 }} onClick={() => setFCli('')} aria-pressed={fCli === ''}>
              <b>Todos os clientes</b><br /><span className="small">total geral: {num(pe.reduce((t, c) => t + c.entrou, 0))} enviados · {num(pe.reduce((t, c) => t + c.entregues, 0))} entregues</span>
            </button>
            {pe.map((c) => (
              <button key={c.empresa.id} className={`btn${fCli === c.empresa.id ? ' ac' : ''}`} style={{ height: 'auto', padding: '12px 14px', textAlign: 'left', display: 'block', borderRadius: 18 }} onClick={() => setFCli(fCli === c.empresa.id ? '' : c.empresa.id)} aria-pressed={fCli === c.empresa.id}>
                <b style={{ textTransform: 'uppercase' }}>{c.empresa.nome}</b><br />
                {c.entradas.length ? resumoCli(c, true) : <span className="small">sem entrada lançada</span>}
              </button>
            ))}
          </div>
        </div>

        {alertas.length > 0 && (
          <div className="card" role="alert" style={{ borderColor: 'var(--bad, #d9463a)' }}>
            <b className="down">Números que não batem</b>
            <div className="list" style={{ marginTop: 6 }}>{alertas.map((a, i) => <div className="item" key={i}><span className="small"><b>{a.empresa}</b> · {a.texto}</span></div>)}</div>
          </div>
        )}

        <div className="grid g2">
          {empsVis.map((e) => {
            const info = pe.find((p) => p.empresa.id === e.id);
            const rows = mots.map((m) => ({ m, x: get(d, m.id, e.id) })).filter(({ x }) => fMot || (x && (x.saiu != null || x.manual != null)));
            rows.sort((a, b) => emBase(b.x) - emBase(a.x));
            const livres = S.motoristas.filter((m) => !rows.some((r) => r.m.id === m.id));
            const doCli = regs.filter((r) => r.e.id === e.id);
            const sai = doCli.reduce((t, r) => t + (r.x.saiu || 0), 0), eg = doCli.reduce((t, r) => t + ent(r.x), 0), bs = doCli.reduce((t, r) => t + emBase(r.x), 0);
            /* quinzena: resumo por motorista e dia a dia */
            const porMot = mots.map((m) => { const rs = doCli.filter((r) => r.m.id === m.id); return { m, saiu: rs.reduce((t, r) => t + (r.x.saiu || 0), 0), ent: rs.reduce((t, r) => t + ent(r.x), 0), base: rs.reduce((t, r) => t + emBase(r.x), 0) }; }).filter((x) => x.saiu || x.ent);
            const porData = dias.map((dd) => { const rs = doCli.filter((r) => r.dd === dd); return { dd, saiu: rs.reduce((t, r) => t + (r.x.saiu || 0), 0), ent: rs.reduce((t, r) => t + ent(r.x), 0), base: rs.reduce((t, r) => t + emBase(r.x), 0) }; }).filter((x) => x.saiu || x.ent);
            return (
              <div className="card" key={e.id}>
                <div className="row between" style={{ gap: 8, flexWrap: 'wrap' }}>
                  <h2 style={{ margin: 0 }}>{e.nome}</h2>
                  <div className="row" style={{ gap: 6 }}>
                    {porDia && doCli.length > 0 && <button className="btn sm danger" onClick={() => { if (window.confirm(`Limpar tudo de ${e.nome} em ${dataBR(d)}${fMot ? ` (só ${nomeM(fMot)})` : ''}? São ${doCli.length} lançamento(s). Não tem como desfazer.`)) act.limparLancamentos(d, { empresaId: e.id, motoristaId: fMot }); }} title="Apagar os lançamentos deste cliente neste dia">Limpar o dia</button>}
                    <button className="btn sm" onClick={() => setEntrada({ aberto: true, empresaId: e.id })}><Icon n="plus" size={14} /> Entrada</button>
                    <OcultarBtn id={`cli:${e.id}`} tudo rotulo="detalhes" />
                  </div>
                </div>
                <p style={{ margin: '10px 0 4px' }}>{info.entradas.length ? <span style={{ textTransform: 'uppercase', fontSize: 13 }}>{resumoCli(info)}</span> : <span className="muted small">Nenhuma entrada lançada. Use <b>Entrada</b> para informar quanto o cliente enviou.</span>}</p>
                <p className="small" style={{ margin: '4px 0 6px' }}><span className="muted">{porDia ? (fMot ? `Com ${nomeM(fMot)} neste dia:` : 'Neste dia:') : `Quinzena${fMot ? ` com ${nomeM(fMot)}` : ''}:`}</span> saiu <b>{num(sai)}</b> · entregues <b className="up">{num(eg)}</b> · {bs ? <b className="warn">{num(bs)} voltaram</b> : <span className="up">nada voltou</span>}</p>
                {temModalidades(e) && <EstoqueTipos porTipo={info.porTipo} />}
                {temModalidades(e) && <CobrancaCliente e={e} d={d} q={q} porDia={porDia} />}
                {porDia ? (
                  <>
                    {rows.length === 0 && <p className="muted small" style={{ padding: '10px 0' }}>Ninguém com pacote deste cliente neste dia.</p>}
                    {rows.map(({ m, x }) => <LinhaMot key={m.id} m={m} e={e} x={x} r={rIdx++} d={d} relato={(S.relatos || []).find((rt) => rt.data === d && rt.motoristaId === m.id && rt.empresaId === e.id)} />)}
                    {!fMot && livres.length > 0 && (
                      <details style={{ borderTop: '1px solid var(--line)', paddingTop: 10 }}>
                        <summary className="small" style={{ cursor: 'pointer' }}><Icon n="plus" size={12} /> Distribuir para outro motorista</summary>
                        <div className="row" style={{ gap: 8, flexWrap: 'wrap', marginTop: 8 }}>
                          {livres.map((m) => <button key={m.id} className="btn sm" onClick={() => act.contarCarga(d, m.id, e.id, { saiu: 0 })}>{m.nome}</button>)}
                        </div>
                      </details>
                    )}
                  </>
                ) : (
                  <>
                    {porMot.length === 0 ? <p className="muted small" style={{ padding: '10px 0' }}>Nada lançado nesta quinzena.</p> : (
                      <div className="tbl-wrap"><table className="tbl"><thead><tr><th>Motorista</th><th className="r">Saiu</th><th className="r">Entregues</th><th className="r">Voltaram</th></tr></thead><tbody>
                        {porMot.map((x) => <tr key={x.m.id}><td><b>{x.m.nome}</b></td><td className="r">{num(x.saiu)}</td><td className="r up">{num(x.ent)}</td><td className="r">{x.base ? <b className="warn">{num(x.base)}</b> : ''}</td></tr>)}
                      </tbody></table></div>
                    )}
                    {porData.length > 0 && (
                      <details style={{ marginTop: 10 }}>
                        <summary className="small" style={{ cursor: 'pointer' }}>Dia a dia</summary>
                        <div className="tbl-wrap"><table className="tbl" style={{ marginTop: 6 }}><thead><tr><th>Dia</th><th className="r">Saiu</th><th className="r">Entregues</th><th className="r">Voltaram</th></tr></thead><tbody>
                          {porData.map((x) => <tr key={x.dd} style={{ cursor: 'pointer' }} onClick={() => { irDia(x.dd); setModo('dia'); }} title="Abrir este dia"><td>{dataBR(x.dd).slice(0, 5)} <span className="muted small">{diaSemana(x.dd)}</span></td><td className="r">{num(x.saiu)}</td><td className="r up">{num(x.ent)}</td><td className="r">{x.base ? <b className="warn">{num(x.base)}</b> : ''}</td></tr>)}
                        </tbody></table></div>
                      </details>
                    )}
                  </>
                )}
              </div>
            );
          })}
        </div>

        {(() => { const nb = pe.filter((c) => !fCli || c.empresa.id === fCli).reduce((t, c) => t + c.naBase, 0); return (
          <div className="card row between" style={{ gap: 12, flexWrap: 'wrap', alignItems: 'center' }}>
            <span><b className={nb ? 'warn' : 'up'} style={{ font: 'italic 800 24px var(--f1)' }}>{num(nb)}</b> <span className="muted">pacote(s) na base{fCli ? ` de ${nomeE(fCli)}` : ''}</span></span>
            <button className="btn ac" onClick={() => ir?.('entregas')}><Icon n="box" size={18} /> Ver e tratar na aba Entregas</button>
          </div>
        ); })()}
        <Entrada aberto={entrada.aberto} fechar={() => setEntrada({ aberto: false, empresaId: '' })} empresas={emps} empresaId={entrada.empresaId} />
      </>
    );
  };

  /* ================= PLANILHA DA QUINZENA (só leitura: tudo calculado) ================= */
  const planilha = () => {
    const dias = lista(q.ini, q.fim);
    const tot = emps.map((e) => dias.reduce((t, d) => t + (get(d, mot.id, e.id)?.manual || 0), 0));
    const soma = tot.reduce((a, b) => a + b, 0);
    const v = valorMotorista(S, mot);
    const doDia = (d) => {
      let saiu = 0, base = 0, tem = false;
      for (const e of emps) { const x = get(d, mot.id, e.id); if (x?.saiu != null) { tem = true; saiu += x.saiu; base += Math.max(0, x.saiu - (x.manual || 0)); } }
      return { saiu: tem ? saiu : null, base: tem ? base : null };
    };
    return (
      <>
      <div className="card">
        <div className="row between" style={{ flexWrap: 'wrap', gap: 10 }}>
          <div className="row">
            <button className="btn icon" onClick={() => setQ(quinzenaAnterior(q))} aria-label="Quinzena anterior"><Icon n="left" /></button>
            <b style={{ font: 'italic 800 22px var(--f1)' }}>{dataBR(q.ini)} a {dataBR(q.fim)}</b>
            <button className="btn icon" onClick={() => setQ(quinzenaSeguinte(q))} aria-label="Próxima quinzena"><Icon n="right" /></button>
          </div>
        </div>
      </div>
      <Fechamento q={q} />
      <div className="card">
        <div className="row between" style={{ marginBottom: 12, flexWrap: 'wrap', gap: 10 }}>
          <b>Planilha de cada motorista</b>
          <Chips valor={mot.id} onChange={setMotId} opcoes={S.motoristas.map((m) => [m.id, m.nome])} />
        </div>
        <div className="tbl-wrap"><table className="tbl grade"><thead><tr><th>Data</th>{emps.map((e) => <th key={e.id} className="r">{e.nome}</th>)}<th className="r">Entregues</th><th className="r">Saiu</th><th className="r">Em base</th></tr></thead><tbody>
          {dias.map((d) => {
            const linha = emps.map((e) => get(d, mot.id, e.id)?.manual);
            const x = doDia(d), total = linha.reduce((t, n) => t + (n || 0), 0);
            return (
              <tr key={d} className={d === hoje() ? 'hoje' : ''} style={{ cursor: 'pointer' }} onClick={() => { irDia(d); setAba('dia'); }} title="Abrir este dia para lançar ou corrigir">
                <td><b>{dataBR(d).slice(0, 5)}</b> <span className="muted small">{diaSemana(d)}</span></td>
                {linha.map((n, i) => <td key={i} className="r">{n != null ? num(n) : ''}</td>)}
                <td className="r"><b>{total ? num(total) : ''}</b></td><td className="r">{x.saiu != null ? num(x.saiu) : ''}</td><td className="r">{x.base ? <b className="warn">{num(x.base)}</b> : ''}</td></tr>
            );
          })}
        </tbody><tfoot>
          <tr><td>Total</td>{tot.map((t, i) => <td key={i} className="r">{num(t)}</td>)}<td className="r">{num(soma)}</td><td /><td /></tr>
          <tr className="ac"><td>× {mot.tipo === 'fixo' ? 'fixo mensal' : brl(v)}</td>{tot.map((t, i) => <td key={i} className="r">{mot.tipo === 'fixo' ? '' : brl(t * v)}</td>)}<td className="r">{mot.tipo === 'fixo' ? brl(Math.round(mot.valor / 2)) : brl(soma * v)}</td><td /><td /></tr>
        </tfoot></table></div>
        <p className="small muted" style={{ marginTop: 10 }}>Resumo calculado. Clique num dia para lançar ou corrigir.</p>
      </div>
      </>
    );
  };

  return (
    <>
      <div className="stack">
        <div className="card">
          <div className="row between" style={{ flexWrap: 'wrap', gap: 12 }}>
            <Chips valor={aba} onChange={setAba} opcoes={[['dia', 'Lançar o dia'], ['planilha', 'Planilha da quinzena']]} />
            <Ferramentas q={q} dia={dia} ir={ir} />
          </div>
        </div>
        {aba === 'dia' ? lancarDia() : planilha()}
      </div>
      <ImportarPlanilha aberto={impVazio} fechar={() => setImpVazio(false)} />
    </>
  );
}
