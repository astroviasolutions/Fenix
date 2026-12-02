import { useMemo, useState } from 'react';
import { addDias, brl, dataBR, hoje, num, vinculos } from '../lib.js';
import { act, useStore } from '../store.js';
import { Chips, Icon, Modal, Money, Vazio } from '../ui.jsx';
import ConfirmarExclusao from './ConfirmarExclusao.jsx';

/* [id, rótulo, categoria do Caixa onde a saída aparece] */
export const TIPOS = [
  ['abastecimento', 'Abastecimento', 'Combustível'], ['pneu', 'Pneu', 'Manutenção'], ['manutencao', 'Manutenção', 'Manutenção'], ['oleo', 'Troca de óleo', 'Manutenção'],
  ['pecas', 'Peças', 'Manutenção'], ['lavagem', 'Lavagem', 'Outras'], ['seguro', 'Seguro', 'Outras'], ['ipva', 'IPVA / licenciamento', 'Outras'],
  ['multa', 'Multa', 'Outras'], ['pedagio', 'Pedágio', 'Outras'], ['outros', 'Outros', 'Outras'],
];
const rotuloTipo = (t) => TIPOS.find((x) => x[0] === t)?.[1] || t;
const PERIODOS = [['mes', 'Este mês'], ['3m', '3 meses'], ['ano', 'Este ano'], ['tudo', 'Tudo']];
const grande = { font: 'italic 800 26px var(--f1)', fontVariantNumeric: 'tabular-nums' };

function intervalo(per, h) {
  if (per === 'mes') return [h.slice(0, 8) + '01', h];
  if (per === '3m') return [addDias(h, -90), h];
  if (per === 'ano') return [h.slice(0, 4) + '-01-01', h];
  return ['0000-01-01', '9999-12-31'];
}

/* Lançar um custo: vira uma saída no Caixa e abate da carteira. */
function CustoModal({ aberto, fechar, veiculos, veiculoId }) {
  const [f, setF] = useState({ v: '', tipo: 'abastecimento', data: hoje(), valor: 0, litros: '', km: '', descricao: '' });
  const vid = f.v || veiculoId || veiculos[0]?.id || '';
  const t = TIPOS.find((x) => x[0] === f.tipo);
  const pode = vid && f.valor > 0;
  const salvar = () => {
    if (!pode) return;
    act.custoAdd(vid, { data: f.data, tipo: f.tipo, descricao: f.descricao.trim(), valor: f.valor, litros: f.tipo === 'abastecimento' && f.litros ? Number(String(f.litros).replace(',', '.')) || null : null, km: f.km ? parseInt(f.km, 10) || null : null, categoria: t[2], rotulo: t[1] });
    setF({ ...f, v: '', valor: 0, litros: '', km: '', descricao: '' }); fechar();
  };
  return (
    <Modal aberto={aberto} fechar={fechar} titulo="Lançar custo do veículo">
      <div className="stack">
        <label className="f">Veículo (placa)<select className="sel" value={vid} onChange={(e) => setF({ ...f, v: e.target.value })}>{veiculos.map((v) => <option key={v.id} value={v.id}>{v.placa}{v.modelo ? ` · ${v.modelo}` : ''}</option>)}</select></label>
        <label className="f">Tipo de custo<select className="sel" value={f.tipo} onChange={(e) => setF({ ...f, tipo: e.target.value })}>{TIPOS.map(([id, r]) => <option key={id} value={id}>{r}</option>)}</select></label>
        <div className="row" style={{ gap: 12, flexWrap: 'wrap' }}>
          <label className="f" style={{ flex: '1 1 140px' }}>Valor<Money valor={f.valor} onChange={(v) => setF({ ...f, valor: v })} live /></label>
          <label className="f" style={{ flex: '1 1 150px' }}>Dia<input className="inp" type="date" value={f.data} onChange={(e) => setF({ ...f, data: e.target.value })} /></label>
        </div>
        {f.tipo === 'abastecimento' && <label className="f">Litros (opcional)<input className="inp" inputMode="decimal" value={f.litros} onChange={(e) => setF({ ...f, litros: e.target.value })} placeholder="Ex.: 42,5" /></label>}
        <label className="f">Km do veículo (opcional)<input className="inp" inputMode="numeric" value={f.km} onChange={(e) => setF({ ...f, km: e.target.value })} /></label>
        <label className="f">Anotação (opcional)<input className="inp" value={f.descricao} onChange={(e) => setF({ ...f, descricao: e.target.value })} placeholder="Ex.: posto Shell, pneu dianteiro" /></label>
        <p className="small muted">Este custo aparece sozinho no <b>Caixa</b> como saída de <b>{t[2]}</b> e abate da carteira.</p>
        <div className="row acoes"><button className="btn ac" disabled={!pode} onClick={salvar}><Icon n="check" size={18} /> Lançar custo</button><button className="btn" onClick={fechar}>Cancelar</button></div>
      </div>
    </Modal>
  );
}

function NovoVeiculo({ aberto, fechar }) {
  const S = useStore();
  const [f, setF] = useState({ placa: '', modelo: '', motoristaId: '' });
  const placa = f.placa.trim().toUpperCase();
  const repetida = S.veiculos.some((v) => v.placa.toUpperCase() === placa);
  const salvar = () => { if (!placa || repetida) return; act.add('veiculos', { placa, modelo: f.modelo.trim(), motoristaId: f.motoristaId || null, rastreadorId: '', instalado: false, ativo: true, obs: '' }); setF({ placa: '', modelo: '', motoristaId: '' }); fechar(); };
  return (
    <Modal aberto={aberto} fechar={fechar} titulo="Novo veículo">
      <div className="stack">
        <label className="f">Placa<input className="inp" value={f.placa} onChange={(e) => setF({ ...f, placa: e.target.value.toUpperCase() })} placeholder="ABC1D23" autoFocus /></label>
        {repetida && <p className="down small">Já existe um veículo com esta placa.</p>}
        <label className="f">Modelo (opcional)<input className="inp" value={f.modelo} onChange={(e) => setF({ ...f, modelo: e.target.value })} placeholder="Ex.: Fiorino 2021" /></label>
        <label className="f">Motorista (opcional)<select className="sel" value={f.motoristaId} onChange={(e) => setF({ ...f, motoristaId: e.target.value })}><option value="">Sem motorista</option>{S.motoristas.map((m) => <option key={m.id} value={m.id}>{m.nome}</option>)}</select></label>
        <div className="row acoes"><button className="btn ac" disabled={!placa || repetida} onClick={salvar}><Icon n="check" size={18} /> Cadastrar</button><button className="btn" onClick={fechar}>Cancelar</button></div>
      </div>
    </Modal>
  );
}

export default function Veiculos({ ir }) {
  const S = useStore();
  const h = hoje();
  const [filtro, setFiltro] = useState('ativos');
  const [per, setPer] = useState('mes');
  const [novo, setNovo] = useState(false);
  const [custo, setCusto] = useState({ aberto: false, veiculoId: '' });
  const [excl, setExcl] = useState(null);
  const [ini, fim] = intervalo(per, h);
  const vis = S.veiculos.filter((v) => filtro === 'todos' || (filtro === 'ativos' ? v.ativo !== false : v.ativo === false)).sort((a, b) => a.placa.localeCompare(b.placa));
  const noPer = (c) => c.data >= ini && c.data <= fim;
  const custosDe = (id) => S.custos_veiculo.filter((c) => c.veiculoId === id);
  const totais = useMemo(() => vis.map((v) => ({ v, total: custosDe(v.id).filter(noPer).reduce((t, c) => t + c.valor, 0) })), [S.custos_veiculo, S.veiculos, filtro, per]);  // eslint-disable-line react-hooks/exhaustive-deps
  const totalGeral = totais.reduce((t, x) => t + x.total, 0);
  const porTipo = useMemo(() => { const m = new Map(); for (const { v } of totais) for (const c of custosDe(v.id).filter(noPer)) m.set(c.tipo, (m.get(c.tipo) || 0) + c.valor); return [...m].sort((a, b) => b[1] - a[1]); }, [totais]);  // eslint-disable-line react-hooks/exhaustive-deps
  const maxTipo = Math.max(...porTipo.map((x) => x[1]), 1), maxVeic = Math.max(...totais.map((x) => x.total), 1);
  const nomeM = (id) => S.motoristas.find((m) => m.id === id)?.nome;
  const ativos = S.veiculos.filter((v) => v.ativo !== false);

  return (
    <div className="stack">
      <div className="card">
        <div className="row between" style={{ gap: 12, flexWrap: 'wrap' }}>
          <div className="row" style={{ gap: 12, flexWrap: 'wrap' }}>
            <Chips valor={filtro} onChange={setFiltro} opcoes={[['ativos', 'Ativos', S.veiculos.filter((v) => v.ativo !== false).length], ['inativos', 'Inativos', S.veiculos.filter((v) => v.ativo === false).length], ['todos', 'Todos']]} />
            <Chips valor={per} onChange={setPer} opcoes={PERIODOS} />
          </div>
          <div className="row" style={{ gap: 8 }}>
            <button className="btn ac" disabled={!ativos.length} onClick={() => setCusto({ aberto: true, veiculoId: '' })}><Icon n="plus" size={18} /> Lançar custo</button>
            <button className="btn" onClick={() => setNovo(true)}><Icon n="plus" size={18} /> Novo veículo</button>
            {ir && <button className="btn" onClick={() => ir('relatorios')}><Icon n="print" size={18} /> Relatório (PDF / Excel)</button>}
          </div>
        </div>
        <p className="small muted" style={{ marginTop: 10 }}>Todo custo lançado aqui aparece sozinho no <b>Caixa</b> como saída e abate da carteira. Desativar um veículo não apaga nada.</p>
      </div>

      {S.veiculos.length === 0 ? (
        <div className="card"><Vazio titulo="Nenhum veículo ainda" texto="Cadastre a placa de cada veículo para lançar abastecimento, pneu, manutenção e outros custos por placa."><div className="row" style={{ justifyContent: 'center' }}><button className="btn ac" onClick={() => setNovo(true)}><Icon n="plus" size={18} /> Novo veículo</button></div></Vazio></div>
      ) : (
        <>
          <div className="grid g2">
            <div className="card">
              <span className="small muted">Custos no período</span><br /><b style={grande}>{brl(totalGeral)}</b>
              <div className="stack" style={{ gap: 8, marginTop: 14 }}>
                {porTipo.length === 0 ? <p className="muted small">Nenhum custo no período.</p> : porTipo.map(([t, v]) => (
                  <div key={t} title={`${rotuloTipo(t)}: ${brl(v)}`}>
                    <div className="row between small"><span>{rotuloTipo(t)}</span><b>{brl(v)}</b></div>
                    <div style={{ height: 8, borderRadius: 6, background: 'var(--line)', overflow: 'hidden', marginTop: 3 }}><div style={{ width: `${(v / maxTipo) * 100}%`, height: '100%', background: 'linear-gradient(90deg, #b8480a, var(--ac))', borderRadius: 6 }} /></div>
                  </div>
                ))}
              </div>
            </div>
            <div className="card">
              <span className="small muted">Por placa</span>
              <div className="stack" style={{ gap: 8, marginTop: 10 }}>
                {totais.slice().sort((a, b) => b.total - a.total).map(({ v, total }) => (
                  <div key={v.id}>
                    <div className="row between small"><b>{v.placa}{v.ativo === false ? ' (inativo)' : ''}</b><b>{brl(total)}</b></div>
                    <div style={{ height: 8, borderRadius: 6, background: 'var(--line)', overflow: 'hidden', marginTop: 3 }}><div style={{ width: `${(total / maxVeic) * 100}%`, height: '100%', background: 'linear-gradient(90deg, #b8480a, var(--ac))', borderRadius: 6 }} /></div>
                  </div>
                ))}
                {!totais.length && <p className="muted small">Nenhum veículo neste filtro.</p>}
              </div>
            </div>
          </div>

          <div className="grid g2">
            {vis.map((v) => {
              const cs = custosDe(v.id).slice().sort((a, b) => b.data.localeCompare(a.data));
              const dentro = cs.filter(noPer);
              const total = dentro.reduce((t, c) => t + c.valor, 0);
              const litros = dentro.filter((c) => c.litros).reduce((t, c) => t + c.litros, 0);
              const inativo = v.ativo === false;
              return (
                <div className="card" key={v.id} style={inativo ? { opacity: 0.7 } : undefined}>
                  <div className="row between" style={{ gap: 8, flexWrap: 'wrap' }}>
                    <div><h2 style={{ margin: 0 }}>{v.placa}</h2><span className="small muted">{v.modelo || 'Sem modelo'}</span></div>
                    <div className="row" style={{ gap: 6 }}>
                      <button className={`chip${inativo ? '' : ' on'}`} onClick={() => act.upd('veiculos', v.id, { ativo: inativo })} aria-pressed={!inativo} title={inativo ? 'Ativar este veículo' : 'Desativar (não apaga nada)'}>{inativo ? 'Inativo · ativar' : 'Ativo'}</button>
                    </div>
                  </div>
                  <label className="f" style={{ marginTop: 10 }}>Motorista<select className="sel" value={v.motoristaId || ''} onChange={(e) => act.upd('veiculos', v.id, { motoristaId: e.target.value || null })}><option value="">Sem motorista</option>{S.motoristas.map((m) => <option key={m.id} value={m.id}>{m.nome}</option>)}</select></label>
                  <div style={{ margin: '14px 0 6px' }}><span className="small muted">Custos no período</span><br /><b style={grande}>{brl(total)}</b>{litros > 0 && <span className="small muted"> · {num(Math.round(litros))} L abastecidos</span>}</div>
                  <div className="row" style={{ gap: 8, flexWrap: 'wrap' }}>
                    <button className="btn sm ac" disabled={inativo} onClick={() => setCusto({ aberto: true, veiculoId: v.id })} title={inativo ? 'Ative o veículo para lançar custos' : ''}><Icon n="plus" size={14} /> Lançar custo</button>
                    <button className="btn sm danger" onClick={() => setExcl(v.id)}><Icon n="x" size={14} /> Excluir veículo</button>
                  </div>
                  {cs.length > 0 && (
                    <details style={{ marginTop: 12 }}>
                      <summary className="small muted" style={{ cursor: 'pointer' }}>Custos lançados ({cs.length})</summary>
                      <div className="list" style={{ marginTop: 6 }}>
                        {cs.slice(0, 40).map((c) => (
                          <div className="item" key={c.id}>
                            <span className="small">{dataBR(c.data).slice(0, 5)} · <b>{rotuloTipo(c.tipo)}</b>{c.descricao ? ` · ${c.descricao}` : ''}{c.litros ? ` · ${c.litros} L` : ''}{c.km ? ` · ${num(c.km)} km` : ''}</span>
                            <span className="row" style={{ gap: 6 }}><b>{brl(c.valor)}</b><button className="btn sm danger" onClick={() => { if (window.confirm(`Apagar este custo de ${brl(c.valor)}? A saída no Caixa também será apagada.`)) act.custoDel(c.id); }} aria-label="Apagar custo"><Icon n="x" size={14} /></button></span>
                          </div>
                        ))}
                      </div>
                    </details>
                  )}
                </div>
              );
            })}
          </div>
        </>
      )}

      <NovoVeiculo aberto={novo} fechar={() => setNovo(false)} />
      <CustoModal aberto={custo.aberto} fechar={() => setCusto({ aberto: false, veiculoId: '' })} veiculos={ativos} veiculoId={custo.veiculoId} />
      {excl && (() => { const v = S.veiculos.find((x) => x.id === excl); return v ? (
        <ConfirmarExclusao aberto fechar={() => setExcl(null)} titulo="Excluir veículo" nome={`o veículo ${v.placa}`} itens={vinculos(S, 'veiculo', v.id)} onConfirm={() => act.excluirVeiculo(v.id)} />
      ) : null; })()}
    </div>
  );
}
