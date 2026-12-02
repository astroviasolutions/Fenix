import { useEffect, useState } from 'react';
import { hoje } from '../lib.js';
import { lembretes, marcarVisto, useVisto } from '../lembretes.js';
import { useStore } from '../store.js';
import { Icon } from '../ui.jsx';

/* Lembretes do dono: o que precisa de atenção agora. Fica no topo do Painel; os números também aparecem no menu. */
export default function Lembretes({ ir }) {
  const S = useStore();
  const visto = useVisto();
  const lista = lembretes(S, hoje(), visto);
  const [aviso, setAviso] = useState(() => { try { return localStorage.getItem('fenix_aviso_nf') === '1'; } catch { return false; } });
  const suporta = typeof Notification !== 'undefined';
  useEffect(() => { try { localStorage.setItem('fenix_aviso_nf', aviso ? '1' : '0'); } catch { /* sem storage */ } }, [aviso]);
  const ligar = async () => {
    if (!suporta) return window.alert('Este navegador não permite avisos.');
    if (aviso) return setAviso(false);
    const p = Notification.permission === 'granted' ? 'granted' : await Notification.requestPermission();
    if (p === 'granted') setAviso(true); else window.alert('O navegador bloqueou os avisos. Libere nas permissões do site.');
  };
  return (
    <div className="card" style={{ borderColor: lista.some((x) => x.nivel === 'alto') ? 'var(--bad, #d9463a)' : undefined }}>
      <div className="row between" style={{ gap: 10, flexWrap: 'wrap' }}>
        <h2 style={{ margin: 0 }}>Lembretes {lista.length > 0 && <span className="tag warn" style={{ marginLeft: 6 }}>{lista.length}</span>}</h2>
        <div className="row" style={{ gap: 8, flexWrap: 'wrap' }}>
          {lista.some((x) => x.id === 'nf-novas') && <button className="btn sm" onClick={marcarVisto}><Icon n="check" size={14} /> Marcar notas como vistas</button>}
          {suporta && <button className="btn sm" onClick={ligar} aria-pressed={aviso}>{aviso ? '🔔 Avisos no navegador ligados' : 'Avisar no navegador quando chegar NF'}</button>}
        </div>
      </div>
      {lista.length === 0 ? <p className="up" style={{ marginTop: 10 }}>✔ Nada pendente agora.</p> : (
        <div className="list" style={{ marginTop: 10 }}>
          {lista.map((x) => (
            <div className="item" key={x.id}>
              <span><b className={x.nivel === 'alto' ? 'down' : 'warn'}>{x.nivel === 'alto' ? '●' : '○'}</b> <b>{x.titulo}</b>{x.detalhe ? <span className="muted small"> · {x.detalhe}</span> : null}</span>
              <button className="btn sm ac" onClick={() => ir(x.aba, x.nav)}>{x.rotulo}</button>
            </div>
          ))}
        </div>
      )}
      <p className="small muted" style={{ marginTop: 10 }}>Os avisos no navegador funcionam enquanto o sistema está aberto numa aba. Notas pendentes há mais de 2 dias e pacotes parados na base há mais de 3 dias viram lembrete.</p>
    </div>
  );
}
