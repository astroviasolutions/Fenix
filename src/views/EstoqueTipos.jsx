import { num } from '../lib.js';

/* Parceiro com cobrança por tipo: para cada tipo, quanto mandou, quanto já foi entregue, quanto está na base e quanto está com os motoristas. */
export default function EstoqueTipos({ porTipo, titulo = 'Estoque por tipo' }) {
  const lista = (porTipo || []).filter((t) => t.entrou || t.entregues || t.comMotoristas || t.naBase);
  if (!lista.length) return null;
  return (
    <div style={{ marginTop: 8 }}>
      {titulo && <p className="small muted" style={{ marginBottom: 6 }}><b>{titulo}</b></p>}
      <div className="stack" style={{ gap: 6 }}>
        {lista.map((t) => (
          <div key={t.m.id} className="row between small" style={{ gap: 8, flexWrap: 'wrap' }}>
            <b>{t.m.nome}</b>
            <span style={{ display: 'inline-flex', gap: 12, flexWrap: 'wrap' }}>
              <span><span className="muted">enviou</span> <b>{num(t.entrou)}</b></span>
              <span><span className="muted">entregues</span> <b className="up">{num(t.entregues)}</b></span>
              <span><span className="muted">na base</span> <b className={t.naBase ? 'warn' : ''}>{num(t.naBase)}</b></span>
              <span><span className="muted">com motoristas</span> <b>{num(t.comMotoristas)}</b></span>
            </span>
          </div>
        ))}
      </div>
    </div>
  );
}
