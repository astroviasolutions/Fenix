import { useEffect, useMemo, useState } from 'react';
import { addDias, dataBR, hoje, norm, num, painelEmpresas, quinzena } from '../lib.js';
import { consumirNav } from '../nav.js';
import { marcarVisto } from '../lembretes.js';
import { act, urlAnexo, useStore } from '../store.js';
import { Chips, Icon, OcultarBtn, OcultarTodos } from '../ui.jsx';
import EstoqueTipos from './EstoqueTipos.jsx';
import { FECHA, NovaOcorrencia, SITUACAO, nomeMotivo } from './ocorrencias.jsx';

const grande = { font: 'italic 800 28px var(--f1)', fontVariantNumeric: 'tabular-nums' };
const enorme = { font: 'italic 800 40px var(--f1)', lineHeight: 1, fontVariantNumeric: 'tabular-nums' };
const diasDesde = (d, h) => Math.max(0, Math.round((new Date(h + 'T12:00:00') - new Date(d + 'T12:00:00')) / 864e5));

/* Entregas: onde estão os pacotes e o que fazer com eles.
   Na base = o que ainda não saiu + o que voltou da rua. Aqui se identifica (código, motivo, anotação) e se trata (reentregar, devolver, baixa por avaria). */
export default function Pacotes({ ir }) {
  const S = useStore();
  const h = hoje();
  const [inicial] = useState(() => consumirNav() || {});
  const [tab, setTab] = useState(inicial.aba || 'base');
  const [sitNf, setSitNf] = useState('todas');
  const [cli, setCli] = useState('');
  const [busca, setBusca] = useState('');
  const [dia, setDia] = useState(h);
  useEffect(() => { if (tab === 'notas') marcarVisto(); }, [tab]);   // abrir as notas = ver as notas
  const pe = useMemo(() => painelEmpresas(S, quinzena(h), h), [S, h]);
  const vis = pe.filter((c) => !cli || c.empresa.id === cli);
  const nomeM = (id) => S.motoristas.find((m) => m.id === id)?.nome || '—';
  const nomeE = (id) => S.empresas.find((e) => e.id === id)?.nome || '—';
  const tot = (f) => vis.reduce((t, c) => t + f(c), 0);
  const nb = norm(busca);
  const casa = ({ c, o }) => !nb || norm(`${o.codigo} ${o.obs} ${nomeM(c.motoristaId)} ${nomeE(c.empresaId)} ${nomeMotivo(o.motivo)}`).includes(nb);
  const tratados = [];
  for (const c of S.contagens || []) for (const o of c.ocorrencias || []) if (o.status !== 'aberto' && (!cli || c.empresaId === cli) && casa({ c, o })) tratados.push({ c, o });
  tratados.sort((a, b) => (b.o.tratadoEm || '').localeCompare(a.o.tratadoEm || ''));

  const Acoes = ({ c, o }) => {
    const hojeD = h > c.data ? h : addDias(c.data, 1);
    return (
      <div className="row" style={{ gap: 6, flexWrap: 'wrap' }}>
        <button className="btn sm ac" onClick={() => act.ocorrenciaTratar(c.data, c.motoristaId, c.empresaId, o.id, 'reentrega', hojeD)}>Reentregar em {dataBR(hojeD).slice(0, 5)}</button>
        <button className="btn sm" onClick={() => act.ocorrenciaTratar(c.data, c.motoristaId, c.empresaId, o.id, 'encerrado')}>{FECHA(o.motivo)}</button>
        <button className="btn sm danger" onClick={() => act.ocorrenciaDel(c.data, c.motoristaId, c.empresaId, o.id)} aria-label="Excluir registro" title="Excluir registro (digitado errado)"><Icon n="x" size={14} /></button>
      </div>
    );
  };

  /* ---- NA BASE ---- */
  const naBase = () => (
    <>
      <div className="card">
        <div className="row" style={{ gap: 30, flexWrap: 'wrap' }}>
          <span><span className="small muted">Na base agora</span><br /><b className={tot((c) => c.naBase) ? 'warn' : 'up'} style={grande}>{num(tot((c) => c.naBase))}</b></span>
          <span><span className="small muted">Aguardando distribuir</span><br /><b style={grande}>{num(tot((c) => c.aguardando))}</b></span>
          <span><span className="small muted">Voltaram da rua</span><br /><b style={grande}>{num(tot((c) => c.voltaram))}</b></span>
          <span><span className="small muted">Com motoristas hoje</span><br /><b style={grande}>{num(tot((c) => c.emRota))}</b></span>
          <span><span className="small muted">Sem motivo registrado</span><br /><b className={tot((c) => c.semMotivoBase) ? 'down' : 'up'} style={grande}>{num(tot((c) => c.semMotivoBase))}</b></span>
        </div>
        <p className="small muted" style={{ marginTop: 10 }}><b>Na base</b> = o que o cliente enviou e ainda não saiu (aguardando distribuir) + o que voltou da rua e não teve destino. Para cada pacote que voltou, registre o <b>motivo</b> e, se quiser, o <b>código</b>; aí dá para saber exatamente quais estão na base.</p>
      </div>
      <div className="grid g2">
        {vis.map((c) => {
          const abertas = c.abertas.filter(casa);
          return (
            <div className="card" key={c.empresa.id}>
              <div className="row between" style={{ gap: 8, flexWrap: 'wrap' }}>
                <h2 style={{ margin: 0 }}>{c.empresa.nome}</h2>
                <span className="row" style={{ gap: 6 }}><button className="btn sm" onClick={() => ir('contagem', { dia: h, cliente: c.empresa.id })}>Distribuir / lançar o dia</button><OcultarBtn id={`base:${c.empresa.id}`} tudo rotulo="detalhes" /></span>
              </div>
              <div style={{ margin: '12px 0 4px' }}>
                <span className="small muted">Na base</span><br />
                <b className={c.naBase ? 'warn' : 'up'} style={enorme}>{num(c.naBase)}</b>
                {c.entrou > 0 && <span className="muted"> de {num(c.entrou)} enviados</span>}
              </div>
              <p className="small" style={{ marginBottom: 10 }}>
                <span><b>{num(c.aguardando)}</b> aguardando distribuir</span> · <span><b>{num(c.voltaram)}</b> voltaram da rua</span>{c.emRota > 0 && <> · <span><b>{num(c.emRota)}</b> com motoristas hoje</span></>}
              </p>
              <EstoqueTipos porTipo={c.porTipo} titulo="Por tipo de cobrança" />
              {c.entradas.length === 0 && <p className="small muted">Nenhuma entrada lançada para este cliente: lance em Painel ou Contagem para saber o que está aguardando.</p>}

              {abertas.length > 0 && (
                <>
                  <b className="small">Identificados ({abertas.length})</b>
                  <div className="tbl-wrap"><table className="tbl" style={{ marginTop: 6 }}><thead><tr><th>Voltou</th><th>Motorista</th><th>Motivo</th><th className="r">Qtd</th><th>Código</th><th>Anotação</th><th /></tr></thead><tbody>
                    {abertas.map(({ c: reg, o }) => (
                      <tr key={o.id}>
                        <td>{dataBR(reg.data).slice(0, 5)} <span className="muted small">há {diasDesde(reg.data, h)}d</span></td><td><b>{nomeM(reg.motoristaId)}</b></td><td>{nomeMotivo(o.motivo)}</td>
                        <td className="r">{num(o.qtd)}</td><td>{o.codigo || <span className="muted small">sem código</span>}</td><td className="small">{o.obs}</td>
                        <td><Acoes c={reg} o={o} /></td>
                      </tr>
                    ))}
                  </tbody></table></div>
                </>
              )}

              {c.voltaramSem.length > 0 && !busca && (
                <div style={{ marginTop: 12 }}>
                  <b className="small down">Voltaram sem motivo registrado ({num(c.semMotivoBase)})</b>
                  {c.voltaramSem.map(({ c: reg, n }) => (
                    <details key={reg.id} style={{ borderTop: '1px solid var(--line)', padding: '8px 0' }}>
                      <summary className="small" style={{ cursor: 'pointer' }}>{dataBR(reg.data).slice(0, 5)} · <b>{nomeM(reg.motoristaId)}</b> · <b className="warn">{num(n)}</b> pacote(s): registrar motivo</summary>
                      <div style={{ marginTop: 8 }}><NovaOcorrencia sem={n} modalidades={c.empresa.modalidades || []} onAdd={(o) => act.ocorrenciaAdd(reg.data, reg.motoristaId, reg.empresaId, o)} /></div>
                    </details>
                  ))}
                </div>
              )}
              {!abertas.length && !c.voltaramSem.length && c.naBase === 0 && <p className="up small">✔ Nada na base deste cliente.</p>}
            </div>
          );
        })}
      </div>
    </>
  );

  /* ---- COM MOTORISTAS (dia escolhido) ---- */
  const naRua = () => {
    const linhas = (S.contagens || []).filter((c) => c.data === dia && c.saiu != null && (!cli || c.empresaId === cli) && (!busca || norm(`${nomeM(c.motoristaId)} ${nomeE(c.empresaId)}`).includes(nb)))
      .map((c) => ({ c, falta: Math.max(0, c.saiu - (c.qtd || 0)) })).sort((a, b) => b.falta - a.falta);
    const total = linhas.reduce((t, l) => t + l.falta, 0);
    return (
      <div className="card">
        <div className="row between" style={{ gap: 12, flexWrap: 'wrap', marginBottom: 10 }}>
          <div className="row" style={{ gap: 6 }}>
            <button className="btn icon" onClick={() => setDia(addDias(dia, -1))} aria-label="Dia anterior"><Icon n="left" /></button>
            <input className="inp" type="date" value={dia} onChange={(e) => e.target.value && setDia(e.target.value)} style={{ width: 170 }} aria-label="Dia" />
            <button className="btn icon" onClick={() => setDia(addDias(dia, 1))} aria-label="Próximo dia"><Icon n="right" /></button>
          </div>
          <span><span className="small muted">Ainda com os motoristas</span> <b style={grande}>{num(total)}</b></span>
        </div>
        {linhas.length === 0 ? <p className="muted">Nenhuma carga lançada neste dia. Lance em Contagem.</p> : (
          <div className="tbl-wrap"><table className="tbl"><thead><tr><th>Motorista</th><th>Cliente</th><th className="r">Saiu</th><th className="r">Entregues</th><th className="r">Com ele</th><th>Por tipo</th><th>Dar baixa</th></tr></thead><tbody>
            {linhas.map(({ c, falta }) => (
              <tr key={c.id}><td><b>{nomeM(c.motoristaId)}</b></td><td>{nomeE(c.empresaId)}</td><td className="r">{num(c.saiu)}</td><td className="r up">{num(c.qtd || 0)}</td>
                <td className="r">{falta ? <b className="warn">{num(falta)}</b> : <span className="up">✔</span>}</td>
                <td className="small">{Object.entries(c.modais || {}).map(([id, v]) => { const mm = S.empresas.find((x) => x.id === c.empresaId)?.modalidades?.find((x) => x.id === id); const f = Math.max(0, (v.saiu || 0) - (v.qtd || 0)); return mm ? <div key={id}><b>{mm.nome}</b>: {num(f)} com ele <span className="muted">({num(v.saiu || 0)} saiu)</span></div> : null; })}</td>
                <td>{c.modais ? <button className="btn sm" onClick={() => ir('contagem', { dia, motorista: c.motoristaId, cliente: c.empresaId })}>Dar baixa por tipo na Contagem</button> : <div className="row" style={{ gap: 6, flexWrap: 'wrap' }}>
                  <button className="btn sm ac" onClick={() => act.contarCarga(dia, c.motoristaId, c.empresaId, { qtd: (c.qtd || 0) + 1 })}>+1</button>
                  <button className="btn sm" onClick={() => act.contarCarga(dia, c.motoristaId, c.empresaId, { qtd: (c.qtd || 0) + 5 })}>+5</button>
                  {falta > 0 && <button className="btn sm" onClick={() => act.contarCarga(dia, c.motoristaId, c.empresaId, { qtd: c.saiu })}><Icon n="check" size={14} /> Tudo</button>}
                </div>}</td></tr>
            ))}
          </tbody></table></div>
        )}
      </div>
    );
  };

  /* ---- NOTAS FISCAIS enviadas pelos motoristas ---- */
  const notasFiscais = () => {
    const lista = (S.notas || []).filter((n) => (sitNf === 'todas' || n.status === sitNf) && (!cli || n.empresaId === cli) && (!nb || norm(`${n.numero} ${nomeM(n.motoristaId)} ${nomeE(n.empresaId)} ${n.obs || ''}`).includes(nb))).sort((a, b) => b.data.localeCompare(a.data));
    return (
      <div className="card">
        <div className="row between" style={{ gap: 10, flexWrap: 'wrap', marginBottom: 10 }}><h2 style={{ margin: 0 }}>Notas fiscais dos motoristas ({lista.length})</h2><Chips valor={sitNf} onChange={setSitNf} opcoes={[['todas', 'Todas'], ['pendente', 'Pendentes'], ['entregue', 'Entregues']]} /></div>
        {lista.length === 0 ? <p className="muted">Nenhuma nota enviada ainda. Os motoristas enviam pelo login deles.</p> : (
          <div className="tbl-wrap"><table className="tbl"><thead><tr><th>Dia</th><th>Motorista</th><th>Cliente</th><th>NF</th><th className="r">Volumes</th><th>Situação</th><th /></tr></thead><tbody>
            {lista.map((n) => (
              <tr key={n.id}><td>{dataBR(n.data).slice(0, 5)}</td><td><b>{nomeM(n.motoristaId)}</b></td><td>{nomeE(n.empresaId)}</td><td>{n.numero}{n.obs ? <span className="muted small"> · {n.obs}</span> : null}{n.arquivo && <> <button className="btn sm" onClick={async () => { try { const u = await urlAnexo(n.arquivo); if (u) window.open(u, '_blank', 'noopener'); else window.alert('Na demonstração o arquivo não fica guardado.'); } catch (e) { window.alert(e.message || 'Não foi possível abrir o anexo.'); } }}>📎 Ver anexo</button></>}</td><td className="r">{num(n.volumes)}</td>
                <td>{n.status === 'entregue' ? <span className="up">✔ Entregue</span> : <b className="warn">Pendente</b>}</td>
                <td><div className="row" style={{ gap: 6 }}>
                  <button className="btn sm" onClick={() => act.nfStatus(n.id, n.status === 'entregue' ? 'pendente' : 'entregue')}>{n.status === 'entregue' ? 'Desfazer' : 'Marcar entregue'}</button>
                  <button className="btn sm danger" onClick={() => { if (window.confirm(`Apagar a NF ${n.numero}?`)) act.nfDel(n.id, n.arquivo); }} aria-label="Apagar NF"><Icon n="x" size={14} /></button>
                </div></td></tr>
            ))}
          </tbody></table></div>
        )}
      </div>
    );
  };

  /* ---- TRATADOS (histórico) ---- */
  const historico = () => (
    <div className="card">
      {tratados.length === 0 ? <p className="muted">Nada tratado ainda.</p> : (
        <div className="tbl-wrap"><table className="tbl"><thead><tr><th>Voltou</th><th>Motorista</th><th>Cliente</th><th>Motivo</th><th className="r">Qtd</th><th>Código</th><th>Anotação</th><th>Destino</th><th /></tr></thead><tbody>
          {tratados.map(({ c, o }) => (
            <tr key={o.id}><td>{dataBR(c.data).slice(0, 5)}</td><td><b>{nomeM(c.motoristaId)}</b></td><td>{nomeE(c.empresaId)}</td><td>{nomeMotivo(o.motivo)}</td><td className="r">{num(o.qtd)}</td><td>{o.codigo || <span className="muted small">sem código</span>}</td><td className="small">{o.obs}</td>
              <td className="up">{SITUACAO(o)}</td><td><button className="btn sm" onClick={() => act.ocorrenciaReabrir(c.data, c.motoristaId, c.empresaId, o.id)}>Desfazer</button></td></tr>
          ))}
        </tbody></table></div>
      )}
    </div>
  );

  return (
    <div className="stack">
      <div className="card">
        <div className="row between" style={{ gap: 12, flexWrap: 'wrap' }}>
          <div className="row" style={{ gap: 12, flexWrap: 'wrap' }}><Chips valor={tab} onChange={setTab} opcoes={[['base', 'Na base'], ['rua', 'Com motoristas'], ['tratados', 'Tratados'], ['notas', 'Notas fiscais']]} />{tab === 'base' && <OcultarTodos prefixo="base:" rotulo="detalhes" />}</div>
          <button className="btn sm" onClick={() => ir('relatorios', { cliente: cli })}><Icon n="print" size={16} /> Relatórios (PDF / Excel)</button>
          <input className="inp" placeholder="Buscar por código, cliente, motorista…" value={busca} onChange={(e) => setBusca(e.target.value)} style={{ width: 280 }} aria-label="Buscar" />
        </div>
        <div style={{ marginTop: 12 }}>
          <span className="small muted">Cliente:</span>{' '}
          <Chips valor={cli} onChange={setCli} opcoes={[['', 'Todos'], ...S.empresas.map((e) => [e.id, e.nome])]} />
        </div>
      </div>
      {tab === 'base' ? naBase() : tab === 'rua' ? naRua() : tab === 'notas' ? notasFiscais() : historico()}
    </div>
  );
}
