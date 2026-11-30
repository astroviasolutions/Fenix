import { useMemo, useState } from 'react';
import { acertoQuinzena, brl, dataBR, hoje, num, painelEmpresas, pct, quinzena, quinzenaAnterior, quinzenaSeguinte } from '../lib.js';
import { gerarPdf } from '../pdf.js';
import { numeroOuNulo } from '../controle.js';
import { act, useStore } from '../store.js';
import { Icon, Modal, Vazio } from '../ui.jsx';

const grande = { font: 'italic 800 28px var(--f1)', fontVariantNumeric: 'tabular-nums' };
const enorme = { font: 'italic 800 40px var(--f1)', lineHeight: 1, fontVariantNumeric: 'tabular-nums' };

/* Lançar a entrada de uma empresa: "o Diálogo chegou com 1000 peças". A baixa na Contagem vai abatendo daqui. */
function Entrada({ aberto, fechar, empresas, empresaId }) {
  const [f, setF] = useState({ e: '', data: hoje(), qtd: '', obs: '' });
  const e = f.e || empresaId || empresas[0]?.id || '';
  const n = numeroOuNulo(f.qtd);
  const salvar = () => { if (!e || !(n > 0)) return; act.add('entradas', { data: f.data, empresaId: e, qtd: n, obs: f.obs.trim() }); setF({ e: '', data: hoje(), qtd: '', obs: '' }); fechar(); };
  return (
    <Modal aberto={aberto} fechar={fechar} titulo="Lançar entrada">
      <div className="stack">
        <label className="f">Empresa<select className="sel" value={e} onChange={(ev) => setF({ ...f, e: ev.target.value })}>{empresas.map((x) => <option key={x.id} value={x.id}>{x.nome}</option>)}</select></label>
        <label className="f">Quantos pacotes chegaram<input className="inp" inputMode="numeric" autoFocus value={f.qtd} onChange={(ev) => setF({ ...f, qtd: ev.target.value })} onKeyDown={(ev) => ev.key === 'Enter' && salvar()} placeholder="Ex.: 1000" /></label>
        <label className="f">Dia em que chegou<input className="inp" type="date" value={f.data} onChange={(ev) => setF({ ...f, data: ev.target.value })} /></label>
        <label className="f">Anotação (opcional)<input className="inp" value={f.obs} onChange={(ev) => setF({ ...f, obs: ev.target.value })} placeholder="Ex.: carga de segunda" /></label>
        <div className="row acoes"><button className="btn ac" disabled={!(n > 0)} onClick={salvar}><Icon n="check" size={18} /> Lançar entrada</button><button className="btn" onClick={fechar}>Cancelar</button></div>
      </div>
    </Modal>
  );
}

export default function Painel({ ir }) {
  const S = useStore();
  const h = hoje();
  const [q, setQ] = useState(() => quinzena(h));
  const [entrada, setEntrada] = useState({ aberto: false, empresaId: '' });
  const cards = useMemo(() => painelEmpresas(S, q, h), [S, q, h]);
  const acertos = useMemo(() => S.motoristas.map((m) => acertoQuinzena(S, m, q)).filter((a) => a.bruto > 0 || a.reg), [S, q]);

  if (!S.empresas.length) {
    return (
      <div className="card"><Vazio titulo="Nada por aqui ainda" texto="Importe a planilha dele na Contagem (ela cadastra motoristas e empresas) e lance a entrada de cada empresa aqui.">
        <div className="row" style={{ justifyContent: 'center' }}><button className="btn ac" onClick={() => ir('contagem')}><Icon n="grid" size={18} /> Ir para a Contagem</button></div>
      </Vazio></div>
    );
  }

  const t = (f) => cards.reduce((s, c) => s + f(c), 0);
  const entrou = t((c) => c.entrou), falta = t((c) => c.falta), entregues = t((c) => c.entregues), recebe = t((c) => c.recebe), paga = t((c) => c.paga);
  const jaPago = acertos.filter((a) => a.aprovado).reduce((s, a) => s + a.liquido, 0);
  const aPagar = acertos.filter((a) => !a.aprovado).reduce((s, a) => s + a.liquido, 0);
  const erros = cards.flatMap((c) => c.erros.map((e) => ({ ...e, empresa: c.empresa.nome })));
  const comCarga = new Set(S.contagens.filter((c) => c.data === h && c.saiu != null).map((c) => c.motoristaId));
  const semTarifa = cards.some((c) => c.empresa.tarifa <= 0 && c.entreguesQ > 0);

  const pdf = () => gerarPdf({
    titulo: 'Painel por empresa', subtitulo: `${dataBR(q.ini)} a ${dataBR(q.fim)}`, arquivo: `painel-${q.ini}.pdf`,
    resumo: [['Entrou', num(entrou)], ['Entregues', num(entregues)], ['Falta entregar', num(falta)], ['Recebe das empresas', brl(recebe)], ['Paga aos motoristas', brl(paga)], ['Fica', brl(recebe - paga)]],
    colunas: ['Empresa', 'Entrou', 'Entregues', 'Falta', 'Recebe', 'Paga', 'Fica'],
    linhas: cards.map((c) => [c.empresa.nome, num(c.entrou), num(c.entregues), num(c.falta), brl(c.recebe), brl(c.paga), brl(c.fica)]),
  });

  return (
    <div className="stack">
      <div className="card">
        <div className="row between" style={{ gap: 12, flexWrap: 'wrap' }}>
          <div className="row">
            <button className="btn icon" onClick={() => setQ(quinzenaAnterior(q))} aria-label="Quinzena anterior"><Icon n="left" /></button>
            <b style={{ font: 'italic 800 22px var(--f1)' }}>{dataBR(q.ini)} a {dataBR(q.fim)}</b>
            <button className="btn icon" onClick={() => setQ(quinzenaSeguinte(q))} aria-label="Próxima quinzena"><Icon n="right" /></button>
          </div>
          <div className="row" style={{ gap: 8, flexWrap: 'wrap' }}>
            <button className="btn ac" onClick={() => ir('contagem', { dia: h })}><Icon n="grid" size={18} /> Lançar o dia</button>
            <button className="btn" onClick={() => setEntrada({ aberto: true, empresaId: '' })}><Icon n="plus" size={18} /> Entrada</button>
            <button className="btn" onClick={pdf}><Icon n="print" size={18} /> PDF</button>
          </div>
        </div>
        {S.motoristas.length > 0 && (
          <div className="row" style={{ gap: 8, flexWrap: 'wrap', marginTop: 14, alignItems: 'center' }}>
            <span className="small muted">Dar baixa:</span>
            {S.motoristas.map((m) => (
              <button key={m.id} className={`btn sm${comCarga.has(m.id) ? ' ac' : ''}`} onClick={() => ir('contagem', { dia: h, motorista: m.id })} title={comCarga.has(m.id) ? 'Tem carga hoje' : 'Sem carga lançada hoje'}>{m.nome}</button>
            ))}
          </div>
        )}
      </div>

      <div className="card">
        <div className="row" style={{ gap: 30, flexWrap: 'wrap' }}>
          <span><span className="small muted">Entrou</span><br /><b style={grande}>{num(entrou)}</b></span>
          <span><span className="small muted">Entregues</span><br /><b className="up" style={grande}>{num(entregues)}</b></span>
          <span><span className="small muted">Falta entregar</span><br /><b className={falta ? 'warn' : 'up'} style={grande}>{num(falta)}</b></span>
          <span><span className="small muted">Recebe das empresas</span><br /><b style={grande}>{brl(recebe)}</b></span>
          <span><span className="small muted">Paga aos motoristas</span><br /><b style={grande}>{brl(paga)}</b></span>
          <span><span className="small muted">Fica</span><br /><b className={recebe - paga < 0 ? 'down' : 'up'} style={grande}>{brl(recebe - paga)}</b></span>
        </div>
        <div className="row" style={{ gap: 20, flexWrap: 'wrap', marginTop: 14 }}>
          <span className="small"><span className="muted">Já pago aos motoristas</span> <b>{brl(jaPago)}</b></span>
          <span className="small"><span className="muted">A pagar</span> <b className={aPagar ? 'warn' : ''}>{brl(aPagar)}</b>{aPagar > 0 && <> · <button className="btn sm" onClick={() => ir('comissao')}>Ver comissões</button></>}</span>
          {semTarifa && <span className="small warn">Falta a tarifa de alguma empresa. <button className="btn sm" onClick={() => ir('ajustes')}>Abrir Ajustes</button></span>}
        </div>
      </div>

      {erros.length > 0 && (
        <div className="card" role="alert" style={{ borderColor: 'var(--bad, #d9463a)' }}>
          <h2 style={{ marginBottom: 8 }}>Números que não batem</h2>
          <div className="list">{erros.map((e, i) => <div className="item" key={i}><span><b className="down">{e.empresa}</b> · {e.texto}</span></div>)}</div>
          <p className="small muted" style={{ marginTop: 8 }}>Confira na Contagem se o motorista lançou certo. O que passa do que entrou, do que saiu ou do que a empresa informa aparece aqui.</p>
        </div>
      )}

      <div className="grid g2">
        {cards.map((c) => {
          const e = c.empresa, feito = c.entregues + c.encerrados;
          const p = c.entrou ? Math.min(100, Math.round((feito / c.entrou) * 100)) : 0;
          return (
            <div className="card" key={e.id}>
              <div className="row between" style={{ gap: 8, flexWrap: 'wrap' }}>
                <h2 style={{ margin: 0 }}>{e.nome}</h2>
                <button className="btn sm" onClick={() => setEntrada({ aberto: true, empresaId: e.id })}><Icon n="plus" size={14} /> Entrada</button>
              </div>
              {c.entradas.length === 0 ? (
                <p className="muted" style={{ margin: '14px 0' }}>Nenhuma entrada lançada.{c.semEntrada ? ` Já há ${num(c.entregues)} entregues lançados; lance a entrada para acompanhar o que falta.` : ' Lance quando a empresa entregar a carga.'}</p>
              ) : (
                <>
                  <div style={{ margin: '14px 0 8px' }}>
                    <span className="small muted">Falta entregar</span><br />
                    <b className={c.falta ? 'warn' : 'up'} style={enorme}>{num(c.falta)}</b> <span className="muted">de {num(c.entrou)}</span>
                  </div>
                  <div style={{ height: 10, borderRadius: 6, background: 'var(--line)', overflow: 'hidden' }} role="progressbar" aria-valuenow={p} aria-valuemin={0} aria-valuemax={100} aria-label={`${e.nome}: ${p}% concluído`}>
                    <div style={{ width: `${p}%`, height: '100%', background: p >= 100 ? 'var(--up, #2e9e5b)' : 'var(--ac)', transition: 'width 0.4s' }} />
                  </div>
                  <p className="small muted" style={{ margin: '6px 0 14px' }}>{pct(p / 100)} concluído</p>
                </>
              )}
              <div className="list">
                <div className="item"><span>Entregues</span><b className="up">{num(c.entregues)}</b></div>
                {c.encerrados > 0 && <div className="item"><span>Devolvidos / baixa por avaria</span><b>{num(c.encerrados)}</b></div>}
                {c.entrou > 0 && (
                  <div className="item"><span>Onde está o que falta</span><span className="small" style={{ textAlign: 'right' }}>
                    {c.rota.map((r) => <span key={r.motoristaId} style={{ marginLeft: 8 }}><b>{num(r.n)}</b> com {r.nome}</span>)}
                    {c.naBase > 0 && <span style={{ marginLeft: 8 }}><b>{num(c.naBase)}</b> na base</span>}
                    {!c.rota.length && !c.naBase && <span className="up">tudo entregue</span>}
                  </span></div>
                )}
                <div className="item"><span>Recebe na quinzena</span><b>{e.tarifa > 0 ? brl(c.recebe) : <span className="warn small">sem tarifa</span>}</b></div>
                <div className="item"><span>Paga aos motoristas</span><b>− {brl(c.paga)}</b></div>
                <div className="item"><span>Fica</span><b className={c.fica < 0 ? 'down' : 'up'}>{brl(c.fica)}</b></div>
              </div>
              {c.erros.length > 0 && <p className="down small" style={{ marginTop: 10 }}>⚠ {c.erros.length} número(s) não batem. Veja o alerta acima.</p>}
              {c.entradas.length > 0 && (
                <details style={{ marginTop: 10 }}>
                  <summary className="small muted" style={{ cursor: 'pointer' }}>Entradas lançadas ({c.entradas.length})</summary>
                  <div className="list" style={{ marginTop: 6 }}>
                    {c.entradas.map((x) => (
                      <div className="item" key={x.id}><span className="small">{dataBR(x.data).slice(0, 5)} · <b>{num(x.qtd)}</b>{x.obs ? ` · ${x.obs}` : ''}</span>
                        <button className="btn sm danger" onClick={() => { if (window.confirm(`Excluir a entrada de ${num(x.qtd)} pacotes de ${dataBR(x.data)}?`)) act.del('entradas', x.id); }} aria-label="Excluir entrada"><Icon n="x" size={14} /></button></div>
                    ))}
                  </div>
                </details>
              )}
            </div>
          );
        })}
      </div>
      <Entrada aberto={entrada.aberto} fechar={() => setEntrada({ aberto: false, empresaId: '' })} empresas={S.empresas} empresaId={entrada.empresaId} />
    </div>
  );
}
