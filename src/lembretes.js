import { useEffect, useState } from 'react';
import { comissoesAbertas, confrontos, dataBR, painelEmpresas, quinzena, addDias } from './lib.js';

/* "Visto até": quando o dono olhou as notas fiscais pela última vez (neste navegador). Notas enviadas depois disso são "novas". */
const K = 'fenix_nf_visto';
export const lerVisto = () => { try { return localStorage.getItem(K) || '1970-01-01T00:00:00.000Z'; } catch { return '1970-01-01T00:00:00.000Z'; } };
export function marcarVisto() { try { localStorage.setItem(K, new Date().toISOString()); } catch { /* sem storage */ } window.dispatchEvent(new Event('fenix-visto')); }
export function useVisto() {
  const [v, setV] = useState(lerVisto);
  useEffect(() => { const f = () => setV(lerVisto()); window.addEventListener('fenix-visto', f); return () => window.removeEventListener('fenix-visto', f); }, []);
  return v;
}

export const DIAS_NF_PENDENTE = 2;      // NF pendente há mais de 2 dias vira lembrete
export const DIAS_BASE_ABERTA = 3;      // pacote na base sem destino há mais de 3 dias vira lembrete

/* O que o dono precisa olhar. Cada item leva à tela certa. nivel: 'alto' (vermelho) ou 'medio' (laranja). */
export function lembretes(S, h, visto) {
  const l = [];
  const notas = S.notas || [];
  const novas = notas.filter((n) => n.criadoEm && n.criadoEm > visto);
  if (novas.length) l.push({ id: 'nf-novas', nivel: 'alto', titulo: `${novas.length} nota(s) fiscal(is) nova(s) dos motoristas`, detalhe: [...new Set(novas.map((n) => S.motoristas.find((m) => m.id === n.motoristaId)?.nome).filter(Boolean))].join(', '), aba: 'motoristas', nav: { aba: 'notas' }, rotulo: 'Ver as notas' });
  const limite = addDias(h, -DIAS_NF_PENDENTE);
  const velhas = notas.filter((n) => n.status === 'pendente' && n.data <= limite);
  if (velhas.length) l.push({ id: 'nf-pendentes', nivel: 'medio', titulo: `${velhas.length} nota(s) fiscal(is) pendente(s) há mais de ${DIAS_NF_PENDENTE} dias`, detalhe: `a mais antiga é de ${dataBR(velhas.map((n) => n.data).sort()[0])}`, aba: 'motoristas', nav: { aba: 'notas' }, rotulo: 'Cobrar / conferir' });
  const pe = painelEmpresas(S, quinzena(h), h);
  const semMotivo = pe.reduce((t, c) => t + c.semMotivoBase, 0);
  if (semMotivo) l.push({ id: 'sem-motivo', nivel: 'medio', titulo: `${semMotivo} pacote(s) voltaram da rua sem motivo registrado`, detalhe: pe.filter((c) => c.semMotivoBase).map((c) => c.empresa.nome).join(', '), aba: 'entregas', nav: { aba: 'base' }, rotulo: 'Registrar motivo' });
  const limiteBase = addDias(h, -DIAS_BASE_ABERTA);
  const abertasVelhas = pe.flatMap((c) => c.abertas).filter(({ c }) => c.data <= limiteBase);
  if (abertasVelhas.length) l.push({ id: 'base-velha', nivel: 'alto', titulo: `${abertasVelhas.reduce((t, x) => t + x.o.qtd, 0)} pacote(s) parado(s) na base há mais de ${DIAS_BASE_ABERTA} dias`, detalhe: 'sem reentrega nem devolução', aba: 'entregas', nav: { aba: 'base' }, rotulo: 'Tratar agora' });
  const difs = confrontos(S, addDias(h, -7), h).filter((c) => c.estado === 'difere');
  if (difs.length) l.push({ id: 'confronto', nivel: 'alto', titulo: `${difs.length} diferença(s) entre o que o motorista lançou e a Contagem (últimos 7 dias)`, detalhe: [...new Set(difs.map((c) => S.motoristas.find((m) => m.id === c.motoristaId)?.nome).filter(Boolean))].join(', '), aba: 'motoristas', nav: { confronto: true }, rotulo: 'Conferir' });
  const com = comissoesAbertas(S);
  if (com.length) l.push({ id: 'comissao', nivel: 'medio', titulo: `${com.length} acerto(s) de comissão para aprovar`, detalhe: '', aba: 'comissao', nav: null, rotulo: 'Abrir comissão' });
  return l;
}
