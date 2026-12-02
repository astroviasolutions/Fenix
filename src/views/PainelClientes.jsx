import { useMemo, useState } from 'react';
import { acertoQuinzena, brl, dataBR, hoje, num, painelEmpresas, PERIODOS, pct, periodo, quinzena, quinzenaSeguinte } from '../lib.js';
import { gerarPdf } from '../pdf.js';
import { act, useStore } from '../store.js';
import { Chips, Icon, OcultarBtn, Vazio } from '../ui.jsx';
import Entrada from './EntradaModal.jsx';
import EstoqueTipos from './EstoqueTipos.jsx';
import TiposCobranca from './TiposCobranca.jsx';

const grande = { font: 'italic 800 28px var(--f1)', fontVariantNumeric: 'tabular-nums' };
const enorme = { font: 'italic 800 40px var(--f1)', lineHeight: 1, fontVariantNumeric: 'tabular-nums' };
const OPCOES_PER = [...PERIODOS, ['custom', 'Escolher datas']];

export default function PainelClientes({ ir }) {
  const S = useStore();
  const h = hoje();
  const [per, setPer] = useState(() => { try { return localStorage.getItem('fenix_painel_per') || 'quinzena'; } catch { return 'quinzena'; } });
  const [custom, setCustom] = useState({ ini: quinzena(h).ini, fim: h });
  const [mot, setMot] = useState('');                       // filtro de motorista: continua no painel, só muda os números
  const [entrada, setEntrada] = useState({ aberto: false, empresaId: '' });
  const mudarPer = (v) => { setPer(v); try { localStorage.setItem('fenix_painel_per', v); } catch { /* sem storage */ } };
  const q = useMemo(() => (per === 'custom' ? { ini: custom.ini <= custom.fim ? custom.ini : custom.fim, fim: custom.ini <= custom.fim ? custom.fim : custom.ini } : periodo(per)), [per, custom]);
  const cards = useMemo(() => painelEmpresas(S, q, h, mot), [S, q, h, mot]);
  const motorista = S.motoristas.find((m) => m.id === mot);
  /* pagamentos: todas as quinzenas que tocam o período escolhido */
  const acertos = useMemo(() => {
    const lista = [];
    for (let qz = quinzena(q.ini); qz.ini <= q.fim; qz = quinzenaSeguinte(qz)) for (const m of S.motoristas) { if (mot && m.id !== mot) continue; const a = acertoQuinzena(S, m, qz); if (a.bruto > 0 || a.reg) lista.push(a); }
    return lista;
  }, [S, q, mot]);

  if (!S.empresas.length) {
    return (
      <div className="card"><Vazio titulo="Nada por aqui ainda" texto="Importe a planilha dele na Contagem (ela cadastra motoristas e empresas) e lance a entrada de cada empresa aqui.">
        <div className="row" style={{ justifyContent: 'center' }}><button className="btn ac" onClick={() => ir('contagem')}><Icon n="grid" size={18} /> Ir para a Contagem</button></div>
      </Vazio></div>
    );
  }

  const t = (f) => cards.reduce((s, c) => s + f(c), 0);
  const entrouQ = t((c) => c.entrouQ), saldo = t((c) => c.falta), entreguesQ = t((c) => c.entreguesQ), recebe = t((c) => c.recebe), paga = t((c) => c.paga);
  const jaPago = acertos.filter((a) => a.aprovado).reduce((s, a) => s + a.liquido, 0);
  const aPagar = acertos.filter((a) => !a.aprovado).reduce((s, a) => s + a.liquido, 0);
  const erros = cards.flatMap((c) => c.erros.map((e) => ({ ...e, empresa: c.empresa.nome })));
  const semTarifa = cards.some((c) => !c.empresa.modalidades?.length && c.empresa.tarifa <= 0 && c.entreguesQ > 0);
  const rotulo = `${dataBR(q.ini)} a ${dataBR(q.fim)}`;

  const pdf = () => gerarPdf({
    titulo: `Painel por empresa${motorista ? ` · ${motorista.nome}` : ''}`, subtitulo: rotulo, arquivo: `painel-${q.ini}-${q.fim}.pdf`,
    resumo: [['Entregues no período', num(entreguesQ)], ['Falta entregar (total)', num(saldo)], ['Recebe das empresas', brl(recebe)], ['Paga aos motoristas', brl(paga)], ['Fica', brl(recebe - paga)]],
    colunas: ['Empresa', 'Entrou', 'Entregues', 'Falta', 'Recebe', 'Paga', 'Fica'],
    linhas: cards.flatMap((c) => [[c.empresa.nome, num(c.entrou), num(c.entreguesQ), num(c.falta), brl(c.recebe), brl(c.paga), brl(c.fica)], ...c.tipos.map((l) => [`   > ${l.m.nome} (${num(l.nfs)} nota(s)${l.qtd ? `, ${num(l.qtd)} pac.` : ''})`, '', '', '', brl(l.receita), '', ''])]),
  });

  return (
    <div className="stack">
      <div className="card">
        <div className="row between" style={{ gap: 12, flexWrap: 'wrap' }}>
          <Chips valor={per} onChange={mudarPer} opcoes={OPCOES_PER} />
          <div className="row" style={{ gap: 8, flexWrap: 'wrap' }}>
            <button className="btn ac" onClick={() => ir('contagem', { dia: h, motorista: mot })}><Icon n="grid" size={18} /> Lançar o dia</button>
            <button className="btn" onClick={() => setEntrada({ aberto: true, empresaId: '' })}><Icon n="plus" size={18} /> Entrada</button>
            <button className="btn" onClick={pdf}><Icon n="print" size={18} /> PDF</button>
          </div>
        </div>
        {per === 'custom' && (
          <div className="row" style={{ gap: 12, flexWrap: 'wrap', marginTop: 12, alignItems: 'flex-end' }}>
            <label className="f">De<input className="inp" type="date" value={custom.ini} onChange={(e) => e.target.value && setCustom({ ...custom, ini: e.target.value })} /></label>
            <label className="f">Até<input className="inp" type="date" value={custom.fim} onChange={(e) => e.target.value && setCustom({ ...custom, fim: e.target.value })} /></label>
          </div>
        )}
        <p className="small muted" style={{ marginTop: 10 }}>Período: <b>{rotulo}</b>. Os números de <b>entrega, recebe e paga</b> são deste período; <b>entrou e falta entregar</b> são o saldo de cada cliente.</p>
        {S.motoristas.length > 0 && (
          <div style={{ marginTop: 8 }}>
            <span className="small muted">Motorista:</span>{' '}
            <Chips valor={mot} onChange={setMot} opcoes={[['', 'Todos'], ...S.motoristas.map((m) => [m.id, m.nome])]} />
            {mot && <button className="btn sm" style={{ marginLeft: 8 }} onClick={() => ir('contagem', { dia: h, motorista: mot })}>Abrir {motorista?.nome} na Contagem</button>}
          </div>
        )}
      </div>

      <div className="card">
        <div className="row" style={{ gap: 30, flexWrap: 'wrap' }}>
          <span><span className="small muted">Entrou no período</span><br /><b style={grande}>{num(entrouQ)}</b></span>
          <span><span className="small muted">Entregues{motorista ? ` por ${motorista.nome}` : ''}</span><br /><b className="up" style={grande}>{num(entreguesQ)}</b></span>
          <span><span className="small muted">Falta entregar (saldo)</span><br /><b className={saldo ? 'warn' : 'up'} style={grande}>{num(saldo)}</b></span>
          <span><span className="small muted">Recebe das empresas</span><br /><b style={grande}>{brl(recebe)}</b></span>
          <span><span className="small muted">Paga {motorista ? `a ${motorista.nome}` : 'aos motoristas'}</span><br /><b style={grande}>{brl(paga)}</b></span>
          <span><span className="small muted">Fica</span><br /><b className={recebe - paga < 0 ? 'down' : 'up'} style={grande}>{brl(recebe - paga)}</b></span>
        </div>
        <div className="row" style={{ gap: 20, flexWrap: 'wrap', marginTop: 14 }}>
          <span className="small"><span className="muted">Já pago</span> <b>{brl(jaPago)}</b></span>
          <span className="small"><span className="muted">A pagar</span> <b className={aPagar ? 'warn' : ''}>{brl(aPagar)}</b>{aPagar > 0 && <> · <button className="btn sm" onClick={() => ir('comissao')}>Ver comissões</button></>}</span>
          {semTarifa && <span className="small warn">Falta a tarifa de alguma empresa. <button className="btn sm" onClick={() => ir('ajustes')}>Abrir Ajustes</button></span>}
        </div>
      </div>

      {erros.length > 0 && (
        <div className="card" role="alert" style={{ borderColor: 'var(--bad, #d9463a)' }}>
          <h2 style={{ marginBottom: 8 }}>Números que não batem</h2>
          <div className="list">{erros.filter((e) => !mot || e.tipo !== 'mais_que_saiu' || e.motoristaId === mot).map((e, i) => <div className="item" key={i}><span><b className="down">{e.empresa}</b> · {e.texto}</span></div>)}</div>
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
                <span className="row" style={{ gap: 6 }}><button className="btn sm" onClick={() => setEntrada({ aberto: true, empresaId: e.id })}><Icon n="plus" size={14} /> Entrada</button><OcultarBtn id={`pcl:${e.id}`} tudo rotulo="detalhes" /></span>
              </div>
              {c.entradas.length === 0 ? (
                <p className="muted" style={{ margin: '14px 0' }}>Nenhuma entrada lançada.{c.semEntrada ? ` Já há ${num(c.entregues)} entregues lançados; lance a entrada para acompanhar o que falta.` : ' Lance quando a empresa entregar a carga.'}</p>
              ) : (
                <>
                  <div style={{ margin: '14px 0 8px' }}>
                    <span className="small muted">Falta entregar (saldo do cliente)</span><br />
                    <b className={c.falta ? 'warn' : 'up'} style={enorme}>{num(c.falta)}</b> <span className="muted">de {num(c.entrou)}</span>
                  </div>
                  <div style={{ height: 10, borderRadius: 6, background: 'var(--line)', overflow: 'hidden' }} role="progressbar" aria-valuenow={p} aria-valuemin={0} aria-valuemax={100} aria-label={`${e.nome}: ${p}% concluído`}>
                    <div style={{ width: `${p}%`, height: '100%', background: p >= 100 ? 'var(--up, #2e9e5b)' : 'var(--ac)', transition: 'width 0.4s' }} />
                  </div>
                  <p className="small muted" style={{ margin: '6px 0 14px' }}>{pct(p / 100)} concluído · enviou {num(c.entrou)} · entregues {num(c.entregues)}{c.encerrados ? ` · devolvidos ${num(c.encerrados)}` : ''}</p>
                </>
              )}
              <div className="list">
                <div className="item"><span>Entregues no período{motorista ? ` (${motorista.nome})` : ''}</span><b className="up">{num(c.entreguesQ)}</b></div>
                {c.saiuQ > 0 && <div className="item"><span>Saíram no período</span><b>{num(c.saiuQ)}</b></div>}
                {c.entrou > 0 && (
                  <div className="item"><span>{motorista ? `Hoje com ${motorista.nome}` : 'Onde está o que falta'}</span><span className="small" style={{ textAlign: 'right' }}>
                    {c.rota.map((r) => <span key={r.motoristaId} style={{ marginLeft: 8 }}><b>{num(r.n)}</b> com {r.nome}</span>)}
                    {!motorista && c.naBase > 0 && <span style={{ marginLeft: 8 }}><b>{num(c.naBase)}</b> na base</span>}
                    {!c.rota.length && (motorista || !c.naBase) && <span className={motorista ? 'muted' : 'up'}>{motorista ? 'nada com ele hoje' : 'tudo entregue'}</span>}
                  </span></div>
                )}
                <div className="item"><span>Recebe no período</span><b>{e.modalidades?.length || e.tarifa > 0 ? brl(c.recebe) : <span className="warn small">sem tarifa</span>}</b></div>
                <div className="item"><span>Paga {motorista ? `a ${motorista.nome}` : 'aos motoristas'}</span><b>− {brl(c.paga)}</b></div>
                <div className="item"><span>Fica</span><b className={c.fica < 0 ? 'down' : 'up'}>{brl(c.fica)}</b></div>
              </div>
              <EstoqueTipos porTipo={c.porTipo} />
              <TiposCobranca linhas={c.tipos} />
              {e.modalidades?.length > 0 && !c.tipos.length && <p className="small muted" style={{ marginTop: 10 }}>Nenhuma cobrança por tipo lançada neste período. Lance na Contagem.</p>}
              {c.erros.length > 0 && <p className="down small" style={{ marginTop: 10 }}>⚠ {c.erros.length} número(s) não batem. Veja o alerta acima.</p>}
              {c.entradas.length > 0 && (
                <details style={{ marginTop: 10 }}>
                  <summary className="small muted" style={{ cursor: 'pointer' }}>Entradas lançadas ({c.entradas.length})</summary>
                  <div className="list" style={{ marginTop: 6 }}>
                    {c.entradas.map((x) => (
                      <div className="item" key={x.id}><span className="small">{dataBR(x.data).slice(0, 5)} · <b>{num(x.qtd)}</b>{x.obs ? ` · ${x.obs}` : ''}</span>
                        <button className="btn sm danger" onClick={() => { if (window.confirm(`Excluir a entrada de ${num(x.qtd)} pacotes de ${dataBR(x.data)}${x.origem === 'cobranca' ? ` (${x.obs})` : ''}?`)) { if (x.origem === 'cobranca') act.cobrancaSet(x.cob.data, x.cob.empresaId, x.cob.modalidade, { qtd: 0 }); else act.del('entradas', x.id); } }} aria-label="Excluir entrada"><Icon n="x" size={14} /></button></div>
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
