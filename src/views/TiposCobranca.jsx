import { brl, num } from '../lib.js';

/* Quantidade e valor de cada forma de pagamento (tipo de cobrança) de um parceiro. `linhas` vem de resumoModalidades. */
export default function TiposCobranca({ linhas, titulo = 'Por forma de pagamento', compacto = false }) {
  if (!linhas?.length) return null;
  const total = linhas.reduce((t, l) => t + l.receita, 0);
  const max = Math.max(...linhas.map((l) => l.receita), 1);
  return (
    <div style={{ marginTop: compacto ? 6 : 12 }}>
      {titulo && <p className="small muted" style={{ marginBottom: 6 }}><b>{titulo}</b></p>}
      <div className="stack" style={{ gap: 8 }}>
        {linhas.map((l) => (
          <div key={l.m.id} title={`${l.m.nome}: ${num(l.nfs)} nota(s), ${num(l.qtd)} pacote(s), ${brl(l.receita)}`}>
            <div className="row between small" style={{ gap: 8, flexWrap: 'wrap' }}>
              <span><b>{l.m.nome}</b> <span className="muted">{[l.nfs && `${num(l.nfs)} nota(s)`, l.qtd && `${num(l.qtd)} pacote(s)`, l.base && `base ${brl(l.base)}`].filter(Boolean).map((t) => ` · ${t}`).join('')}</span></span>
              <b>{brl(l.receita)}</b>
            </div>
            {!compacto && <div style={{ height: 6, borderRadius: 6, background: 'var(--line)', overflow: 'hidden', marginTop: 3 }}><div style={{ width: `${(l.receita / max) * 100}%`, height: '100%', borderRadius: 6, background: 'linear-gradient(90deg, #b8480a, var(--ac))' }} /></div>}
          </div>
        ))}
        <div className="row between small" style={{ borderTop: '1px solid var(--line)', paddingTop: 6 }}><span className="muted">Total das formas de pagamento</span><b>{brl(total)}</b></div>
      </div>
    </div>
  );
}
