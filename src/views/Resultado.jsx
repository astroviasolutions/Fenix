import Fechamento from './Fechamento.jsx';
import TiposCobranca from './TiposCobranca.jsx';
import { useMemo, useState } from 'react';
import { agregarPacotes, brl, dataBR, hoje, num, pct, quinzena, quinzenaSeguinte, resultadoQuinzena, rotuloMes, shiftMes } from '../lib.js';
import { gerarPdf } from '../pdf.js';
import { act, useStore } from '../store.js';
import { Icon, Vazio } from '../ui.jsx';

const Linha = ({ nome, valor, sub, neg }) => (
  <div className="item" style={{ padding: '9px 2px' }}><span>{nome}{sub && <span className="muted small"> · {sub}</span>}</span><b className={neg ? 'down' : ''}>{neg ? '− ' : ''}{brl(valor)}</b></div>
);

function Coluna({ r }) {
  return (
    <div className="card">
      <div className="k-l">{dataBR(r.q.ini)} a {dataBR(r.q.fim)}</div>
      <div className="k-v" style={{ color: r.saldo >= 0 ? 'var(--ok)' : 'var(--bad)' }}>{brl(r.saldo)}</div>
      <div className="k-s">sobra da quinzena</div>
      {r.semTarifa && <p className="small warn" style={{ marginTop: 8 }}>Há parceiro sem “recebe por pacote” em Ajustes: a entrada está subestimada.</p>}
      {r.divergencias > 0 && <p className="small warn" style={{ marginTop: 8 }}>{r.divergencias} lançamento(s) diferem do que foi bipado. Veja em Contagem.</p>}
      <h3 className="sec">Entradas</h3>
      <div className="list">{r.entradas.map((x) => (<div key={x.id}><Linha nome={x.nome} sub={x.cobranca ? 'cobrança por tipo' : `${num(x.qtd)} pacotes`} valor={x.valor} />{x.tipos?.length > 0 && <div style={{ padding: '0 2px 8px 14px' }}><TiposCobranca linhas={x.tipos} titulo={null} compacto /></div>}</div>))}
        {!r.entradas.length && <p className="muted small">Sem pacotes lançados.</p>}</div>
      <Linha nome={<b>Total de entradas</b>} valor={r.receita} />
      <h3 className="sec">Saídas</h3>
      <div className="list">
        {r.motoristas.map((m) => <Linha key={m.id} nome={m.nome} sub={`${num(m.acerto.pacotes)} pacotes`} valor={m.acerto.bruto} neg />)}
        {r.fixas.map((f) => <Linha key={f.id} nome={f.nome} sub="fixa" valor={f.valor} neg />)}
        {r.comb > 0 && <Linha nome="Combustível" valor={r.comb} neg />}
        {r.impostos > 0 && <Linha nome="Impostos" sub={pct(r.impostos / (r.receita || 1))} valor={r.impostos} neg />}
      </div>
    </div>
  );
}

export default function Resultado() {
  const S = useStore();
  const [q, setQ] = useState(() => quinzena(hoje()));
  const q1 = useMemo(() => quinzena(q.ini.slice(0, 8) + '01'), [q]);
  const q2 = useMemo(() => quinzenaSeguinte(q1), [q1]);
  const [r1, r2] = useMemo(() => [resultadoQuinzena(S, q1), resultadoQuinzena(S, q2)], [S, q1, q2]);
  const mes = r1.saldo + r2.saldo;
  const vazio = !r1.receita && !r2.receita && !r1.custoMot && !r2.custoMot;

  const pdf = () => gerarPdf({
    titulo: 'Resultado do mês', subtitulo: `${dataBR(q1.ini)} a ${dataBR(q2.fim)}`, arquivo: `resultado-${q1.ini.slice(0, 7)}.pdf`,
    resumo: [['Entradas', brl(r1.receita + r2.receita)], ['Motoristas', brl(r1.custoMot + r2.custoMot)], ['Fixas', brl(r1.custoFixas + r2.custoFixas)], ['Combustível', brl(r1.comb + r2.comb)], ['Impostos', brl(r1.impostos + r2.impostos)], ['Resultado do mês', brl(mes)]],
    colunas: ['Quinzena', 'Entradas', 'Motoristas', 'Fixas', 'Combustível', 'Impostos', 'Sobra'],
    linhas: [r1, r2].flatMap((r) => [[`${dataBR(r.q.ini).slice(0, 5)} a ${dataBR(r.q.fim).slice(0, 5)}`, brl(r.receita), brl(r.custoMot), brl(r.custoFixas), brl(r.comb), brl(r.impostos), brl(r.saldo)], ...r.entradas.flatMap((x) => (x.tipos || []).map((l) => [`   > ${x.nome} · ${l.m.nome} (${num(l.nfs)} nota(s)${l.qtd ? `, ${num(l.qtd)} pac.` : ''})`, brl(l.receita), '', '', '', '', '']))]),
  });

  return (
    <div className="stack">
      <div className="card">
        <div className="row between" style={{ flexWrap: 'wrap', gap: 12 }}>
          <div className="row">
            <button className="btn icon" onClick={() => setQ(quinzena(shiftMes(q1.ini, -1)))} aria-label="Mês anterior"><Icon n="left" /></button>
            <b style={{ font: 'italic 800 24px var(--f1)' }}>{rotuloMes(q1.ini)}</b>
            <button className="btn icon" onClick={() => setQ(quinzena(shiftMes(q1.ini, 1)))} aria-label="Próximo mês"><Icon n="right" /></button>
          </div>
          <div className="row"><div style={{ textAlign: 'right' }}><div className="k-l">Resultado do mês</div><b style={{ font: 'italic 800 28px var(--f1)', color: mes >= 0 ? 'var(--ok)' : 'var(--bad)' }}>{brl(mes)}</b></div>
            <button className="btn" onClick={pdf}><Icon n="print" size={18} /> PDF</button></div>
        </div>
      </div>
      {vazio ? <div className="card"><Vazio titulo="Sem movimento neste mês" texto="O resultado aparece quando houver pacotes lançados em Contagem ou bipados pelos motoristas." /></div> : (
        <div className="grid g2"><Coluna r={r1} /><Coluna r={r2} /></div>
      )}
      <Fechamento q={q1} />
      <Fechamento q={q2} />
    </div>
  );
}
