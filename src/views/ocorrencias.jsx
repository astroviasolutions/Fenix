import { useState } from 'react';
import { dataBR } from '../lib.js';
import { numeroOuNulo } from '../controle.js';
import { Icon } from '../ui.jsx';

export const MOTIVOS = [['avaria', 'Avaria'], ['devolucao', 'Devolução'], ['endereco', 'Endereço incorreto'], ['ausente', 'Cliente ausente'], ['outro', 'Outro']];
export const somaOc = (lista) => (lista || []).reduce((t, o) => t + (o.qtd || 0), 0);
export const SITUACAO = (o) => (o.status === 'aberto' ? 'Aberta' : o.status === 'reentrega' ? `Reentregue em ${dataBR(o.destino).slice(0, 5)}` : o.motivo === 'avaria' ? 'Baixa por avaria' : o.motivo === 'devolucao' ? 'Devolvido ao parceiro' : 'Encerrada');
export const FECHA = (motivo) => (motivo === 'avaria' ? 'Baixa por avaria' : motivo === 'devolucao' ? 'Devolvido ao parceiro' : 'Encerrar');
export const nomeMotivo = (k) => MOTIVOS.find(([x]) => x === k)?.[1] || k;

/* Registrar o que ficou em base: motivo + quantidade, e (se quiser) o código do pacote e uma anotação. Vários códigos de uma vez viram um registro por pacote. */
export function NovaOcorrencia({ sem, onAdd, modalidades = [] }) {
  const [f, setF] = useState({ motivo: 'devolucao', qtd: '', codigo: '', obs: '', modalidade: '' });
  const codigos = f.codigo.split(/[\s,;]+/).map((x) => x.trim()).filter(Boolean);
  const qtd = codigos.length || Math.max(1, numeroOuNulo(f.qtd) ?? (sem || 1));
  const adicionar = () => { onAdd({ motivo: f.motivo, qtd, codigos, obs: f.obs.trim(), modalidade: modalidades.length ? (f.modalidade || modalidades[0].id) : null }); setF({ ...f, qtd: '', codigo: '', obs: '' }); };
  return (
    <div className="row" style={{ gap: 8, flexWrap: 'wrap', alignItems: 'center' }}>
      <select className="sel" value={f.motivo} onChange={(e) => setF({ ...f, motivo: e.target.value })} aria-label="Motivo" style={{ padding: '4px 8px' }}>{MOTIVOS.map(([k, nome]) => <option key={k} value={k}>{nome}</option>)}</select>
      {modalidades.length > 0 && <select className="sel" value={f.modalidade || modalidades[0].id} onChange={(e) => setF({ ...f, modalidade: e.target.value })} aria-label="Tipo de cobrança" style={{ padding: '4px 8px' }}>{modalidades.map((m) => <option key={m.id} value={m.id}>{m.nome}</option>)}</select>}
      <input className="inp" inputMode="numeric" placeholder={codigos.length ? String(codigos.length) : String(sem || 1)} value={codigos.length ? '' : f.qtd} disabled={codigos.length > 0} onChange={(e) => setF({ ...f, qtd: e.target.value })} style={{ width: 64, padding: '4px 8px' }} aria-label="Quantidade" title="Quantidade" />
      <input className="inp" placeholder="Código(s) do pacote (opcional)" value={f.codigo} onChange={(e) => setF({ ...f, codigo: e.target.value })} style={{ width: 210, padding: '4px 8px' }} aria-label="Código do pacote" />
      <input className="inp" placeholder="Anotação: cliente, endereço…" value={f.obs} onChange={(e) => setF({ ...f, obs: e.target.value })} onKeyDown={(e) => e.key === 'Enter' && adicionar()} style={{ width: 210, padding: '4px 8px' }} aria-label="Anotação" />
      <button className="btn sm ac" onClick={adicionar}><Icon n="plus" size={14} /> Registrar{codigos.length > 1 ? ` ${codigos.length}` : ''}</button>
    </div>
  );
}
