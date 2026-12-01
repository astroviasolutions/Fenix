import { useState } from 'react';
import { uid } from '../lib.js';
import { act } from '../store.js';
import { Icon, Money } from '../ui.jsx';

/* Modelo da TX Log (planilha TX_LOG_2026): confirme os valores com o cliente antes de usar. */
const MODELO_TX = () => [
  { id: uid(), nome: 'Percentual do frete', porNf: 0, porPacote: 0, pct: 0.25 },
  { id: uid(), nome: 'Variável (% do valor + valor por nota)', porNf: 1500, porPacote: 0, pct: 0.15 },
  { id: uid(), nome: 'Fixo por nota', porNf: 1500, porPacote: 0, pct: 0 },
  { id: uid(), nome: 'Fixo por pacote', porNf: 0, porPacote: 300, pct: 0 },
];

function Texto({ valor, onSave }) {
  const [t, setT] = useState(valor);
  return <input className="inp" value={t} onChange={(e) => setT(e.target.value)} onBlur={() => { const v = t.trim(); if (v && v !== valor) onSave(v); else setT(valor); }} />;
}

/* Parceiro com regras de cobrança diferentes: cada tipo de pagamento tem sua regra.
   receita = notas × valor por nota + pacotes × valor por pacote + valor-base × %. */
export default function Modalidades({ e }) {
  const mods = e.modalidades || [];
  const salvar = (lista) => act.upd('empresas', e.id, { modalidades: lista.length ? lista : null });
  const mudar = (id, patch) => salvar(mods.map((m) => (m.id === id ? { ...m, ...patch } : m)));
  return (
    <details style={{ flex: '1 1 100%' }} open={mods.length > 0 ? undefined : false}>
      <summary className="small" style={{ cursor: 'pointer' }}>{mods.length ? `Cobrança por tipo (${mods.length} tipos): este parceiro tem regras diferentes` : 'Este parceiro cobra de forma diferente? Configurar cobrança por tipo'}</summary>
      <div className="stack" style={{ marginTop: 10 }}>
        <p className="small muted">Para um parceiro como a TX Log, em que cada tipo de pagamento tem uma regra (percentual do frete, variável, preço fixo). Você lança na Contagem quanto o parceiro mandou de cada tipo e o sistema calcula o que ele paga. Enquanto houver tipos aqui, a tarifa fixa por pacote deste parceiro <b>não é usada</b>.</p>
        {mods.map((m) => (
          <div key={m.id} className="row" style={{ gap: 10, flexWrap: 'wrap', alignItems: 'flex-end', borderTop: '1px solid var(--line)', paddingTop: 10 }}>
            <label className="f" style={{ flex: '2 1 180px' }}>Tipo<Texto valor={m.nome} onSave={(v) => mudar(m.id, { nome: v })} /></label>
            <label className="f" style={{ flex: '1 1 110px' }}>Por nota (NF)<Money valor={m.porNf || 0} onChange={(v) => mudar(m.id, { porNf: v })} /></label>
            <label className="f" style={{ flex: '1 1 110px' }}>Por pacote<Money valor={m.porPacote || 0} onChange={(v) => mudar(m.id, { porPacote: v })} /></label>
            <label className="f" style={{ flex: '1 1 110px' }}>% do valor informado<input className="inp" type="number" min="0" max="100" step="0.5" value={Math.round((m.pct || 0) * 1000) / 10} onChange={(ev) => mudar(m.id, { pct: Math.min(100, Math.max(0, Number(ev.target.value) || 0)) / 100 })} /></label>
            <button className="btn sm danger" onClick={() => { if (window.confirm(`Remover o tipo "${m.nome}"? Os lançamentos já feitos desse tipo deixam de contar.`)) salvar(mods.filter((x) => x.id !== m.id)); }} aria-label={`Remover ${m.nome}`}><Icon n="x" size={14} /></button>
          </div>
        ))}
        <div className="row" style={{ gap: 8, flexWrap: 'wrap' }}>
          <button className="btn sm" onClick={() => salvar([...mods, { id: uid(), nome: 'Novo tipo', porNf: 0, porPacote: 0, pct: 0 }])}><Icon n="plus" size={14} /> Adicionar tipo</button>
          {!mods.length && <button className="btn sm ac" onClick={() => salvar(MODELO_TX())}>Usar o modelo da TX Log</button>}
          {mods.length > 0 && <button className="btn sm" onClick={() => { if (window.confirm('Voltar a cobrar a tarifa fixa por pacote? Os tipos configurados serão apagados.')) salvar([]); }}>Voltar para tarifa fixa</button>}
        </div>
      </div>
    </details>
  );
}
