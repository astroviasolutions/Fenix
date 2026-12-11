import { useSyncExternalStore } from 'react';
import { uid } from './lib.js';
import { sb, temServidor } from './auth.js';

/*
  Camada de dados. Dois drivers com a mesma API (useStore() e act.*):
   · demonstração: localStorage (só sem as variáveis VITE_SUPABASE_*, nunca em produção);
   · nuvem: Supabase. O estado fica em memória (nada de dado pessoal no navegador) e cada
     alteração é comparada com o estado anterior e gravada no banco, em fila.
     O dono lê/grava as tabelas (RLS); o motorista só usa as funções motorista_*.
*/
const KEY = 'fenix_v1';
const nuvem = temServidor;

export const vazio = () => ({
  v: 1, demo: false,
  empresas: [], motoristas: [], romaneios: [], paradas: [], lancamentos: [], acertos: [], veiculos: [], custos_veiculo: [], cobrancas: [], notas: [], relatos: [], portal: null,
  entradas: [],       // pacotes que chegaram de cada empresa: { data, empresaId, qtd, obs }
  contagens: [],      // lançamento manual: { data, motoristaId, empresaId, qtd }
  conferencias: [],   // conferência com o parceiro: { ini, empresaId, informado, ajuste }
  ajustes: { saldoInicial: 0, valorPadrao: 0, meta: 0, categorias: [], impostoPct: 0, fixas: [], usaCargas: false },
});

function carregar() {
  if (nuvem) return vazio();
  try {
    const raw = localStorage.getItem(KEY);
    if (raw) { const s = JSON.parse(raw); return { ...vazio(), ...s, ajustes: { ...vazio().ajustes, ...s.ajustes } }; }
  } catch { /* dados corrompidos: começa vazio */ }
  return vazio();
}

let state = carregar();
const subs = new Set();

export const getState = () => state;
export function setState(fn) {
  const antes = state;
  state = fn(state);
  if (nuvem) sincronizar(antes, state);
  else { try { localStorage.setItem(KEY, JSON.stringify(state)); } catch (e) { console.warn('Não foi possível salvar no navegador', e); } }
  subs.forEach((f) => f());
}
/* muda o estado sem gravar (dados que vieram do servidor) */
function setRemoto(fn) { state = fn(state); subs.forEach((f) => f()); }
export const useStore = () => useSyncExternalStore((f) => { subs.add(f); return () => subs.delete(f); }, () => state);

const somaModais = (modais, k) => Object.values(modais || {}).reduce((t, v) => t + (v[k] || 0), 0);
/* ajusta o "saiu" de um lançamento; com tipo (modalidade) mexe no tipo e refaz os totais */
function ajustaSaiu(c, mod, delta) {
  if (!mod) return { ...c, saiu: Math.max(0, (c.saiu || 0) + delta) || null };
  const modais = { ...(c.modais || {}) }, cur = { saiu: 0, qtd: 0, ...(modais[mod] || {}) };
  cur.saiu = Math.max(0, cur.saiu + delta);
  if (!cur.saiu && !cur.qtd) delete modais[mod]; else modais[mod] = cur;
  const tem = Object.keys(modais).length > 0;
  return { ...c, modais: tem ? modais : null, saiu: tem ? somaModais(modais, 'saiu') || null : c.saiu, qtd: tem ? somaModais(modais, 'qtd') : c.qtd };
}
const mesmaChave = (data, m, e) => (c) => c.data === data && c.motoristaId === m && c.empresaId === e;
const numOuNulo = (v) => (v === null || v === '' || v === undefined || Number.isNaN(v) ? null : Math.round(v));
/* aplica uma mudança no lançamento de um dia × motorista × parceiro (cria se não existe, apaga se ficar vazio) */
function mexerContagem(s, data, m, e, fn) {
  const ex = s.contagens.find(mesmaChave(data, m, e));
  const novo = fn(ex || { id: uid(), data, motoristaId: m, empresaId: e, qtd: null, saiu: null, ocorrencias: null });
  const resto = s.contagens.filter((c) => c !== ex);
  const vazio = novo.qtd == null && novo.saiu == null && !(novo.ocorrencias && novo.ocorrencias.length);
  return { ...s, contagens: vazio ? resto : [...resto, { ...novo, ocorrencias: novo.ocorrencias?.length ? novo.ocorrencias : null }] };
}

export const act = {
  /* na nuvem, "limpar" e "demo" apagariam o banco de verdade: ficam desligados */
  limpar: () => { if (nuvem) throw new Error('Desligado na nuvem: apagaria os dados reais.'); setState(() => vazio()); },
  async carregarDemo() { if (nuvem) throw new Error('Desligado na nuvem.'); const { gerarDemo } = await import('./seed.js'); setState(() => gerarDemo()); },
  add: (col, item) => { const id = uid(); setState((s) => ({ ...s, [col]: [...s[col], { id, ...item }] })); return id; },
  upd: (col, id, patch) => setState((s) => ({ ...s, [col]: s[col].map((x) => (x.id === id ? { ...x, ...patch } : x)) })),
  del: (col, id) => setState((s) => ({ ...s, [col]: s[col].filter((x) => x.id !== id) })),
  /* lança (ou apaga, se vazio) as entregues de um motorista × parceiro × dia */
  contar: (data, motoristaId, empresaId, qtd) => setState((s) => mexerContagem(s, data, motoristaId, empresaId, (c) => ({ ...c, qtd: numOuNulo(qtd) }))),
  /* baixa do dia: grava a carga (saiu) e/ou as entregues (qtd) sem apagar o outro campo. patch: { saiu?, qtd? } (null limpa) */
  contarCarga: (data, motoristaId, empresaId, patch) => setState((s) => mexerContagem(s, data, motoristaId, empresaId, (c) => ({ ...c, qtd: 'qtd' in patch ? numOuNulo(patch.qtd) : c.qtd, saiu: 'saiu' in patch ? numOuNulo(patch.saiu) : c.saiu }))),
  /* vários lançamentos de uma vez (cola do Excel / importação). campo 'qtd' = entregues (padrão); 'saiu' = pacotes que saíram. */
  contarLote: (itens, campo = 'qtd') => setState((s) => { const modal = new Set(s.empresas.filter((e) => e.modalidades?.length).map((e) => e.id)); return itens.filter((i) => !modal.has(i.empresaId)).reduce((acc, i) => mexerContagem(acc, i.data, i.motoristaId, i.empresaId, (c) => ({ ...c, [campo]: Math.round(i.qtd) })), s); }),
  /* ocorrência = o que ficou em base. Cada uma tem motivo, quantidade, código do pacote (opcional) e anotação, e um destino:
     aberto → reentrega (volta para a carga de outro dia) ou encerrado (devolvido ao parceiro / baixa por avaria). */
  ocorrenciaAdd: (data, motoristaId, empresaId, { motivo, qtd = 1, codigos = [], obs = '', modalidade = null }) => setState((s) => mexerContagem(s, data, motoristaId, empresaId, (c) => {
    const novos = codigos.length ? codigos.map((codigo) => ({ id: uid(), motivo, qtd: 1, codigo, obs, modalidade, status: 'aberto' })) : [{ id: uid(), motivo, qtd: Math.max(1, Math.round(qtd)), codigo: '', obs, modalidade, status: 'aberto' }];
    return { ...c, ocorrencias: [...(c.ocorrencias || []), ...novos] };
  })),
  ocorrenciaDel: (data, motoristaId, empresaId, id) => setState((s) => {
    const o = s.contagens.find(mesmaChave(data, motoristaId, empresaId))?.ocorrencias?.find((x) => x.id === id);
    let t = o?.status === 'reentrega' && o.destino ? mexerContagem(s, o.destino, motoristaId, empresaId, (c) => ajustaSaiu(c, o.modalidade, -o.qtd)) : s;
    return mexerContagem(t, data, motoristaId, empresaId, (c) => ({ ...c, ocorrencias: (c.ocorrencias || []).filter((x) => x.id !== id) }));
  }),
  /* reentrega soma os pacotes no "saiu" do dia de destino (mesmo motorista e parceiro); encerrar só fecha. */
  ocorrenciaTratar: (data, motoristaId, empresaId, id, acao, destino) => setState((s) => {
    const o = s.contagens.find(mesmaChave(data, motoristaId, empresaId))?.ocorrencias?.find((x) => x.id === id);
    if (!o || o.status !== 'aberto') return s;
    let t = acao === 'reentrega' && destino ? mexerContagem(s, destino, motoristaId, empresaId, (c) => ajustaSaiu(c, o.modalidade, o.qtd)) : s;
    return mexerContagem(t, data, motoristaId, empresaId, (c) => ({ ...c, ocorrencias: c.ocorrencias.map((x) => (x.id === id ? { ...x, status: acao, destino: acao === 'reentrega' ? destino : null, tratadoEm: new Date().toISOString() } : x)) }));
  }),
  /* desfaz um tratamento (clique errado): volta a ficar aberta e tira os pacotes da carga do dia de destino */
  ocorrenciaReabrir: (data, motoristaId, empresaId, id) => setState((s) => {
    const o = s.contagens.find(mesmaChave(data, motoristaId, empresaId))?.ocorrencias?.find((x) => x.id === id);
    if (!o || o.status === 'aberto') return s;
    let t = o.status === 'reentrega' && o.destino ? mexerContagem(s, o.destino, motoristaId, empresaId, (c) => ajustaSaiu(c, o.modalidade, -o.qtd)) : s;
    return mexerContagem(t, data, motoristaId, empresaId, (c) => ({ ...c, ocorrencias: c.ocorrencias.map((x) => (x.id === id ? { ...x, status: 'aberto', destino: null, tratadoEm: null } : x)) }));
  }),
  conferir: (ini, empresaId, patch) => setState((s) => {
    const ex = s.conferencias.find((c) => c.ini === ini && c.empresaId === empresaId);
    return { ...s, conferencias: ex ? s.conferencias.map((c) => (c === ex ? { ...c, ...patch } : c)) : [...s.conferencias, { id: uid(), ini, empresaId, informado: null, ajuste: 0, ...patch }] };
  }),
  ajustes: (patch) => setState((s) => ({ ...s, ajustes: { ...s.ajustes, ...patch } })),

  baixar: (id, status, gps) => {
    if (papel === 'motorista') return motoristaRpc('motorista_baixar', { p_parada: id, p_status: status, p_lat: gps?.lat ?? null, p_lng: gps?.lng ?? null },
      (p) => ({ ...p, status, baixaEm: new Date().toISOString(), gps: gps || null }), id);
    return act.upd('paradas', id, { status, baixaEm: new Date().toISOString(), gps: gps || null });
  },
  /* baixa em lote: [{ id, status }] (ou ids + um status) */
  baixarLote: (itens) => setState((s) => {
    const m = new Map(itens.map((i) => [i.id, i.status])); const agora = new Date().toISOString();
    return { ...s, paradas: s.paradas.map((p) => (m.has(p.id) ? (m.get(p.id) === 'pendente' ? { ...p, status: 'pendente', baixaEm: null, gps: null } : { ...p, status: m.get(p.id), baixaEm: agora }) : p)) };
  }),
  /* finaliza o romaneio e, se pedido, já dá baixa nos pendentes com o status escolhido */
  finalizarRomaneio: (id, statusPendentes = null) => {
    if (statusPendentes) act.baixarLote(getState().paradas.filter((p) => p.romaneioId === id && p.status === 'pendente').map((p) => ({ id: p.id, status: statusPendentes })));
    act.upd('romaneios', id, { finalizado: true });
  },
  desfazer: (id) => {
    if (papel === 'motorista') return motoristaRpc('motorista_desfazer', { p_parada: id }, (p) => ({ ...p, status: 'pendente', baixaEm: null, gps: null }), id);
    return act.upd('paradas', id, { status: 'pendente', baixaEm: null, gps: null });
  },

  /* grupos: [{ empresaId, paradas }] — um romaneio por parceiro (um PDF da Total pode trazer pacote e cartão) */
  importar: ({ data, arquivo, grupos, motoristaId = null }) => setState((s) => {
    const romaneios = [], paradas = [];
    for (const g of grupos) {
      const id = uid();
      romaneios.push({ id, empresaId: g.empresaId, data, arquivo, finalizado: false });
      for (const p of g.paradas) paradas.push({ id: uid(), romaneioId: id, status: 'pendente', baixaEm: null, bipadoEm: null, ...p, motoristaId: p.motoristaId || motoristaId });
    }
    return { ...s, romaneios: [...s.romaneios, ...romaneios], paradas: [...s.paradas, ...paradas] };
  }),
  /* distribuição: passa várias paradas de uma vez para um motorista (ou tira o motorista com null) */
  atribuir: (ids, motoristaId) => setState((s) => { const set = new Set(ids); return { ...s, paradas: s.paradas.map((p) => (set.has(p.id) ? { ...p, motoristaId: motoristaId || null } : p)) }; }),
  /* bipagem: confere o pacote na carga do motorista (e o atribui a ele se ainda não tinha dono) */
  bipar: (codigo, motoristaId) => {
    if (papel === 'motorista') return biparNuvem(codigo);
    const cod = String(codigo).trim().toLowerCase();
    const s = getState();
    const p = s.paradas.find((x) => x.pacotes.some((c) => c.toLowerCase() === cod));
    if (!p) return { ok: false, motivo: 'nao_achado' };
    if (p.motoristaId && p.motoristaId !== motoristaId) return { ok: false, motivo: 'outro_motorista', parada: p };
    const bip = { ...(p.bipados || {}) };
    if (bip[cod]) return { ok: true, repetido: true, parada: p };
    bip[cod] = new Date().toISOString();
    act.upd('paradas', p.id, { motoristaId: motoristaId || p.motoristaId, bipados: bip, bipadoEm: Object.keys(bip).length === p.pacotes.length ? new Date().toISOString() : p.bipadoEm || null });
    return { ok: true, parada: p, completa: Object.keys(bip).length === p.pacotes.length };
  },
  /* ---------- veículos: custos por placa viram saída no Caixa (abatem da carteira) ---------- */
  custoAdd: (veiculoId, { data, tipo, descricao = '', valor, litros = null, km = null, categoria, rotulo }) => {
    const v = getState().veiculos.find((x) => x.id === veiculoId);
    const lancId = act.add('lancamentos', { data, tipo: 'saida', categoria, pago: true, venc: data, origem: 'veiculo', descricao: `Veículo ${v?.placa || ''} · ${rotulo}${descricao ? ` · ${descricao}` : ''}`, valor });
    return act.add('custos_veiculo', { veiculoId, data, tipo, descricao, valor, litros, km, lancId });
  },
  custoDel: (id) => setState((s) => { const c = s.custos_veiculo.find((x) => x.id === id); return { ...s, custos_veiculo: s.custos_veiculo.filter((x) => x.id !== id), lancamentos: s.lancamentos.filter((l) => l.id !== c?.lancId) }; }),
  /* excluir com tudo que está ligado (a tela pede confirmação mostrando o que será apagado) */
  excluirVeiculo: (id) => setState((s) => {
    const cs = s.custos_veiculo.filter((c) => c.veiculoId === id), lids = new Set(cs.map((c) => c.lancId).filter(Boolean));
    return { ...s, custos_veiculo: s.custos_veiculo.filter((c) => c.veiculoId !== id), lancamentos: s.lancamentos.filter((l) => !lids.has(l.id)), veiculos: s.veiculos.filter((v) => v.id !== id) };
  }),
  excluirMotorista: (id) => setState((s) => {
    const ac = s.acertos.filter((a) => a.motoristaId === id), lids = new Set(ac.map((a) => a.lancId).filter(Boolean));
    return { ...s, contagens: s.contagens.filter((c) => c.motoristaId !== id), acertos: s.acertos.filter((a) => a.motoristaId !== id), lancamentos: s.lancamentos.filter((l) => !lids.has(l.id)),
      paradas: s.paradas.map((p) => (p.motoristaId === id ? { ...p, motoristaId: null } : p)), veiculos: s.veiculos.map((v) => (v.motoristaId === id ? { ...v, motoristaId: null } : v)), motoristas: s.motoristas.filter((m) => m.id !== id) };
  }),
  excluirEmpresa: (id) => setState((s) => {
    const rids = new Set(s.romaneios.filter((r) => r.empresaId === id).map((r) => r.id));
    return { ...s, contagens: s.contagens.filter((c) => c.empresaId !== id), cobrancas: s.cobrancas.filter((c) => c.empresaId !== id), entradas: s.entradas.filter((e) => e.empresaId !== id), conferencias: s.conferencias.filter((c) => c.empresaId !== id),
      paradas: s.paradas.filter((p) => !rids.has(p.romaneioId)), romaneios: s.romaneios.filter((r) => !rids.has(r.id)),
      motoristas: s.motoristas.map((m) => { if (!m.porParceiro || !(id in m.porParceiro)) return m; const { [id]: _x, ...resto } = m.porParceiro; return { ...m, porParceiro: resto }; }), empresas: s.empresas.filter((e) => e.id !== id) };
  }),
  /* distribuição / baixa por tipo (modalidade) de um parceiro com regras diferentes: "Fulano está com 40 da TX Log, tipo NF".
     Os totais (saiu e entregues) passam a ser a soma dos tipos. patch: { saiu?, qtd? } */
  contarModal: (data, motoristaId, empresaId, modId, patch) => setState((s) => mexerContagem(s, data, motoristaId, empresaId, (c) => {
    const modais = { ...(c.modais || {}) }, cur = { saiu: 0, qtd: 0, ...(modais[modId] || {}) };
    const n = (v) => Math.max(0, Math.round(Number(v) || 0));
    const novo = { ...cur, ...Object.fromEntries(Object.entries(patch).map(([k, v]) => [k, n(v)])) };
    if (!novo.saiu && !novo.qtd) delete modais[modId]; else modais[modId] = novo;
    const tem = Object.keys(modais).length > 0;
    return { ...c, modais: tem ? modais : null, saiu: tem ? somaModais(modais, 'saiu') || null : null, qtd: tem ? somaModais(modais, 'qtd') : null };
  })),
  /* entrada por tipo: soma ao que já foi lançado no dia (notas, pacotes, valor-base) */
  cobrancaSomar: (data, empresaId, modalidade, add) => setState((s) => {
    const ex = s.cobrancas.find((c) => c.data === data && c.empresaId === empresaId && c.modalidade === modalidade);
    const n = (v) => Math.max(0, Math.round(Number(v) || 0));
    const novo = { id: ex?.id || uid(), data, empresaId, modalidade, nfs: (ex?.nfs || 0) + n(add.nfs), qtd: (ex?.qtd || 0) + n(add.qtd), base: (ex?.base || 0) + n(add.base), obs: ex?.obs || '' };
    return { ...s, cobrancas: [...s.cobrancas.filter((c) => c !== ex), novo] };
  }),
  /* Confronto: o motorista lança os números dele (saiu / entregues, por parceiro e por tipo). Na nuvem vai pela função segura. */
  relatoSet: async ({ data, empresaId, saiu = null, qtd = null, modais = null, motoristaId }) => {
    const limpo = modais && Object.keys(modais).length ? modais : null;
    if (papel === 'motorista') {
      const antes = state;
      setRemoto((s) => {
        const rs = (s.portal?.relatos || []).filter((r) => !(r.data === data && r.empresa_id === empresaId));
        const vazio = !(saiu || qtd) && !limpo;
        return { ...s, portal: { ...s.portal, relatos: vazio ? rs : [...rs, { data, empresa_id: empresaId, saiu, qtd, modais: limpo }] } };
      });
      try { const c = await sb(); falha((await c.rpc('motorista_relato_set', { p_data: data, p_empresa: empresaId, p_saiu: saiu, p_qtd: qtd, p_modais: limpo })).error); setSync({ erro: '' }); }
      catch (e) { setRemoto(() => antes); setSync({ erro: e.message || 'Não foi possível salvar o seu lançamento.' }); }
      return;
    }
    const mid = motoristaId || getState().motoristas[0]?.id;
    setState((s) => {
      const ex = s.relatos.find((r) => r.data === data && r.motoristaId === mid && r.empresaId === empresaId);
      const resto = s.relatos.filter((r) => r !== ex), vazio = !(saiu || qtd) && !limpo;
      return { ...s, relatos: vazio ? resto : [...resto, { id: ex?.id || uid(), data, motoristaId: mid, empresaId, saiu, qtd, modais: limpo }] };
    });
  },
  /* NF do motorista: na nuvem (login de motorista) vai pela função segura; na demonstração/dono grava direto */
  nfAdd: async ({ empresaId, numero, volumes = 1, obs = '', data, motoristaId, arquivo = null }) => {
    const dia = data || new Date().toISOString().slice(0, 10);
    if (papel === 'motorista') {
      try {
        const c = await sb(); let caminho = null;
        if (arquivo) {
          const blob = await prepararAnexo(arquivo);
          const { data: u } = await c.auth.getUser();
          caminho = `${u.user.id}/${crypto.randomUUID()}.${blob.type === 'application/pdf' ? 'pdf' : 'jpg'}`;
          falha((await c.storage.from('notas').upload(caminho, blob, { contentType: blob.type, upsert: false })).error);
        }
        falha((await c.rpc('motorista_nf_add', { p_empresa: empresaId || null, p_numero: numero, p_volumes: volumes, p_obs: obs || null, p_data: dia, p_arquivo: caminho })).error);
        setSync({ erro: '' }); await recarregarPortal();
      } catch (e) { setSync({ erro: e.message || 'Não foi possível enviar a NF.' }); throw e; }
      return;
    }
    const mid = getState().motoristas[0]?.id;
    act.add('notas', { data: dia, motoristaId: motoristaId || mid, empresaId: empresaId || null, numero, volumes, status: 'pendente', obs, entregueEm: null, arquivo: arquivo ? `demo:${arquivo.name}` : null, criadoEm: new Date().toISOString() });
  },
  nfStatus: async (id, status) => {
    if (papel === 'motorista') {
      try { const c = await sb(); falha((await c.rpc('motorista_nf_status', { p_id: id, p_status: status })).error); setSync({ erro: '' }); await recarregarPortal(); } catch (e) { setSync({ erro: e.message || 'Não foi possível atualizar a NF.' }); }
      return;
    }
    act.upd('notas', id, { status, entregueEm: status === 'entregue' ? new Date().toISOString() : null });
  },
  nfDel: async (id, arquivo) => {
    if (papel === 'motorista') {
      try { const c = await sb(); falha((await c.rpc('motorista_nf_del', { p_id: id })).error); if (arquivo && !arquivo.startsWith('demo:')) await c.storage.from('notas').remove([arquivo]).catch(() => {}); setSync({ erro: '' }); await recarregarPortal(); } catch (e) { setSync({ erro: e.message || 'Não foi possível apagar a NF.' }); }
      return;
    }
    if (arquivo && !arquivo.startsWith('demo:') && nuvem) { try { const c = await sb(); await c.storage.from('notas').remove([arquivo]); } catch { /* segue */ } }
    act.del('notas', id);
  },
  /* cobrança por tipo (parceiro com regras diferentes): grava nº de notas, pacotes e valor-base de um tipo num dia; tudo zero apaga */
  cobrancaSet: (data, empresaId, modalidade, patch) => setState((s) => {
    const ex = s.cobrancas.find((c) => c.data === data && c.empresaId === empresaId && c.modalidade === modalidade);
    const n = (v) => Math.max(0, Math.round(Number(v) || 0));
    const novo = { id: ex?.id || uid(), data, empresaId, modalidade, nfs: ex?.nfs || 0, qtd: ex?.qtd || 0, base: ex?.base || 0, obs: ex?.obs || '', ...Object.fromEntries(Object.entries(patch).map(([k, v]) => [k, k === 'obs' ? v : n(v)])) };
    const resto = s.cobrancas.filter((c) => c !== ex);
    return { ...s, cobrancas: !novo.nfs && !novo.qtd && !novo.base ? resto : [...resto, novo] };
  }),
  /* exclusão em lote (uma confirmação só): romaneios com as paradas deles; paradas soltas */
  excluirRomaneios: (ids) => setState((s) => { const x = new Set(ids); return { ...s, romaneios: s.romaneios.filter((r) => !x.has(r.id)), paradas: s.paradas.filter((p) => !x.has(p.romaneioId)) }; }),
  excluirParadas: (ids) => setState((s) => { const x = new Set(ids); return { ...s, paradas: s.paradas.filter((p) => !x.has(p.id)) }; }),
  /* apaga os lançamentos (saiu, entregues, ocorrências) de um dia; filtros opcionais por cliente e motorista.
     Reentregas que tinham sido somadas em outro dia são desfeitas, para não sobrar carga fantasma. */
  limparLancamentos: (data, { empresaId = '', motoristaId = '' } = {}) => setState((s) => {
    const alvo = s.contagens.filter((c) => c.data === data && (!empresaId || c.empresaId === empresaId) && (!motoristaId || c.motoristaId === motoristaId));
    let t = s;
    for (const c of alvo) for (const o of c.ocorrencias || []) if (o.status === 'reentrega' && o.destino) t = mexerContagem(t, o.destino, c.motoristaId, c.empresaId, (r) => ajustaSaiu(r, o.modalidade, -o.qtd));
    const ids = new Set(alvo.map((c) => `${c.motoristaId}|${c.empresaId}`));
    return { ...t, contagens: t.contagens.filter((c) => !(c.data === data && ids.has(`${c.motoristaId}|${c.empresaId}`))) };
  }),
  /* apaga TODOS os lançamentos da Contagem (saiu, entregues, ocorrências) de um período. Reentregas que iriam para fora do período são desfeitas. */
  limparPeriodo: (ini, fim) => setState((s) => {
    const dentro = (d) => d >= ini && d <= fim;
    let t = s;
    for (const c of s.contagens) if (dentro(c.data)) for (const o of c.ocorrencias || []) if (o.status === 'reentrega' && o.destino && !dentro(o.destino)) t = mexerContagem(t, o.destino, c.motoristaId, c.empresaId, (r) => ajustaSaiu(r, o.modalidade, -o.qtd));
    return { ...t, contagens: t.contagens.filter((c) => !dentro(c.data)) };
  }),
  excluirRomaneio: (id) => setState((s) => ({ ...s, romaneios: s.romaneios.filter((r) => r.id !== id), paradas: s.paradas.filter((p) => p.romaneioId !== id) })),
  distribuir: (cidade, motoristaId) => setState((s) => ({
    ...s, paradas: s.paradas.map((p) => (!p.motoristaId && (p.cidade || 'Sem cidade') === cidade && p.status === 'pendente' ? { ...p, motoristaId } : p)),
  })),

  /* acerto quinzenal: cria o registro na primeira alteração */
  acertoGarantir: (motoristaId, q) => {
    const s = getState();
    const ex = s.acertos.find((a) => a.motoristaId === motoristaId && a.ini === q.ini);
    if (ex) return ex.id;
    return act.add('acertos', { motoristaId, ini: q.ini, fim: q.fim, descontos: [], aprovadoEm: null, lancId: null });
  },
  descontoAdd: (motoristaId, q, desc, valor) => {
    const id = act.acertoGarantir(motoristaId, q);
    setState((s) => ({ ...s, acertos: s.acertos.map((a) => (a.id === id ? { ...a, descontos: [...a.descontos, { id: uid(), desc, valor }] } : a)) }));
  },
  descontoDel: (acertoId, dId) => setState((s) => ({ ...s, acertos: s.acertos.map((a) => (a.id === acertoId ? { ...a, descontos: a.descontos.filter((d) => d.id !== dId) } : a)) })),
  aprovar: (motoristaId, q, liquido, nome, hojeISO) => {
    const id = act.acertoGarantir(motoristaId, q);
    const lancId = act.add('lancamentos', {
      data: hojeISO, tipo: 'saida', categoria: 'Comissão de motorista', pago: true, venc: hojeISO, origem: 'comissao',
      descricao: `Acerto ${nome} · ${q.ini.slice(8)}/${q.ini.slice(5, 7)} a ${q.fim.slice(8)}/${q.fim.slice(5, 7)}`, valor: liquido,
    });
    act.upd('acertos', id, { aprovadoEm: new Date().toISOString(), lancId });
  },
  desaprovar: (acertoId) => {
    const a = getState().acertos.find((x) => x.id === acertoId);
    if (a?.lancId) act.del('lancamentos', a.lancId);
    act.upd('acertos', acertoId, { aprovadoEm: null, lancId: null });
  },
};

/* ===================== driver de nuvem ===================== */
let papel = null;            // 'dono' | 'equipe' | 'motorista' | null
export const papelAtual = () => papel;
let canal = null, timer = 0;
/* o dono recebe as NFs novas dos motoristas sem precisar recarregar: confere a cada 45 s */
export async function atualizarNotas() {
  if (!nuvem || (papel !== 'dono' && papel !== 'equipe')) return;
  const c = await sb(); const linhas = (await lerTudo(c, 'notas')).map((r) => deLinha('notas', r));
  setRemoto((s) => (JSON.stringify(s.notas) === JSON.stringify(linhas) ? s : { ...s, notas: linhas }));
}

const snake = (k) => k.replace(/[A-Z]/g, (c) => '_' + c.toLowerCase());
const RENOMEAR = { lancId: 'lancamento_id' };
/* tabela → colunas (nomes do app) e, por tabela, o que vira data/numérico */
const TAB = {
  empresas: ['id', 'nome', 'tarifa', 'prazoDias', 'modalidades'],
  cobrancas: ['id', 'data', 'empresaId', 'modalidade', 'nfs', 'qtd', 'base', 'obs'],
  relatos: ['id', 'data', 'motoristaId', 'empresaId', 'saiu', 'qtd', 'modais'],
  notas: ['id', 'data', 'motoristaId', 'empresaId', 'numero', 'volumes', 'status', 'obs', 'entregueEm', 'arquivo', 'criadoEm'],
  entradas: ['id', 'data', 'empresaId', 'qtd', 'obs'],
  motoristas: ['id', 'nome', 'tipo', 'valor', 'ativo', 'porParceiro', 'mostrarAcerto'],       // userId só pela Edge Function
  romaneios: ['id', 'data', 'empresaId', 'arquivo', 'finalizado'],
  paradas: ['id', 'romaneioId', 'motoristaId', 'endereco', 'bairro', 'cidade', 'cliente', 'pacotes', 'status', 'baixaEm', 'gps', 'bipados', 'bipadoEm'],
  lancamentos: ['id', 'data', 'tipo', 'categoria', 'descricao', 'valor', 'pago', 'venc', 'origem'],
  acertos: ['id', 'motoristaId', 'ini', 'fim', 'descontos', 'aprovadoEm', 'lancId'],
  veiculos: ['id', 'placa', 'motoristaId', 'rastreadorId', 'instalado', 'ativo', 'modelo', 'obs'],
  custos_veiculo: ['id', 'veiculoId', 'data', 'tipo', 'descricao', 'valor', 'litros', 'km', 'lancId'],
  contagens: ['id', 'data', 'motoristaId', 'empresaId', 'qtd', 'saiu', 'ocorrencias', 'modais'],
  conferencias: ['id', 'ini', 'empresaId', 'informado', 'ajuste'],
};
const ORDEM = Object.keys(TAB);              // pais antes dos filhos
const COL_AJ = ['saldoInicial', 'valorPadrao', 'meta', 'categorias', 'impostoPct', 'fixas', 'contarPor', 'usaCargas'];

function paraLinha(col, x) {
  const r = {};
  for (const k of TAB[col]) {
    if (k === 'gps') { r.lat = x.gps?.lat ?? null; r.lng = x.gps?.lng ?? null; continue; }
    let v = x[k]; if (v === undefined || v === '') v = null;
    r[RENOMEAR[k] || snake(k)] = v;
  }
  // colunas NOT NULL que o app às vezes deixa vazias
  if (col === 'paradas') { r.pacotes = x.pacotes || []; r.bipados = x.bipados || {}; r.status = x.status || 'pendente'; }
  if (col === 'motoristas') r.por_parceiro = x.porParceiro || {};
  if (col === 'acertos') r.descontos = x.descontos || [];
  return r;
}
const camel = (k) => k.replace(/_([a-z])/g, (_, c) => c.toUpperCase());
function deLinha(col, r) {
  const o = {};
  for (const k of TAB[col]) {
    if (k === 'gps') { o.gps = r.lat != null && r.lng != null ? { lat: r.lat, lng: r.lng } : null; continue; }
    const c = RENOMEAR[k] || snake(k);
    o[k] = r[c] ?? (k === 'pacotes' ? [] : null);
  }
  if (col === 'motoristas') o.temLogin = Boolean(r.user_id);     // só leitura: o vínculo é feito pela Edge Function
  return o;
}
const ajDeLinha = (r) => Object.fromEntries(COL_AJ.map((k) => [k, k === 'impostoPct' ? Number(r[snake(k)]) : k === 'usaCargas' ? Boolean(r[snake(k)]) : r[snake(k)]]));
const ajParaLinha = (a) => ({ id: 1, ...Object.fromEntries(COL_AJ.map((k) => [snake(k), a[k]])) });

/* status de gravação (para o aviso na tela) */
const sSubs = new Set();
let sync = { pendentes: 0, erro: '' };
const setSync = (p) => { sync = { ...sync, ...p }; sSubs.forEach((f) => f()); };
export const useSync = () => useSyncExternalStore((f) => { sSubs.add(f); return () => sSubs.delete(f); }, () => sync);

let fila = Promise.resolve();
function enfileirar(tarefa) {
  setSync({ pendentes: sync.pendentes + 1 });
  fila = fila.then(async () => {
    let ultimo;
    for (let i = 0; i < 3; i++) {
      try { await tarefa(await sb()); setSync({ erro: '' }); return; } catch (e) { ultimo = e; await new Promise((r) => setTimeout(r, 600 * (i + 1))); }
    }
    console.error('Falha ao gravar', ultimo);
    setSync({ erro: 'Não foi possível salvar. Confira a internet; vou recarregar os dados do servidor.' });
    await carregarTudo().catch(() => {});
  }).finally(() => setSync({ pendentes: Math.max(0, sync.pendentes - 1) }));
}
const lotes = (a, n = 400) => Array.from({ length: Math.ceil(a.length / n) }, (_, i) => a.slice(i * n, i * n + n));
const falha = (e) => { if (e) throw new Error(e.message); };

function sincronizar(antes, depois) {
  if (papel !== 'dono' && papel !== 'equipe') return;
  const apagar = [], gravar = [];
  for (const col of ORDEM) {
    if (antes[col] === depois[col]) continue;
    const prev = new Map(antes[col].map((x) => [x.id, x])), atual = new Set(depois[col].map((x) => x.id));
    const rem = antes[col].filter((x) => !atual.has(x.id)).map((x) => x.id);
    const mud = depois[col].filter((x) => prev.get(x.id) !== x);
    if (rem.length) apagar.unshift([col, rem]);          // filhos antes dos pais
    if (mud.length) gravar.push([col, mud.map((x) => paraLinha(col, x))]);
  }
  const aj = antes.ajustes !== depois.ajustes ? ajParaLinha(depois.ajustes) : null;
  if (!apagar.length && !gravar.length && !aj) return;
  enfileirar(async (c) => {
    for (const [col, ids] of apagar) for (const l of lotes(ids)) falha((await c.from(col).delete().in('id', l)).error);
    for (const [col, linhas] of gravar) for (const l of lotes(linhas)) falha((await c.from(col).upsert(l, { onConflict: 'id' })).error);
    if (aj) falha((await c.from('ajustes').upsert(aj, { onConflict: 'id' })).error);
  });
}

async function lerTudo(c, tabela) {
  const todos = [];
  for (let de = 0; ; de += 1000) {
    const { data, error } = await c.from(tabela).select('*').order('id').range(de, de + 999);
    falha(error); todos.push(...data);
    if (data.length < 1000) break;
  }
  return todos;
}
async function carregarTudo() {
  const c = await sb();
  const [tabs, aj] = await Promise.all([
    Promise.all(ORDEM.map((t) => lerTudo(c, t))),
    c.from('ajustes').select('*').eq('id', 1).maybeSingle(),
  ]);
  falha(aj.error);
  const novo = { ...vazio(), demo: false };
  ORDEM.forEach((t, i) => { novo[t] = tabs[i].map((r) => deLinha(t, r)); });
  if (aj.data) novo.ajustes = { ...novo.ajustes, ...ajDeLinha(aj.data) };
  setRemoto(() => novo);
}

/* Foto da NF: reduz para no máximo 1800 px (JPEG) para enviar rápido no celular; PDF vai como está (até 8 MB). */
async function prepararAnexo(file) {
  if (file.type === 'application/pdf') { if (file.size > 8 * 1024 * 1024) throw new Error('O PDF passa de 8 MB. Envie um arquivo menor.'); return file; }
  if (!file.type.startsWith('image/')) throw new Error('Envie uma foto (JPG, PNG) ou um PDF.');
  const bmp = await createImageBitmap(file);
  const k = Math.min(1, 1800 / Math.max(bmp.width, bmp.height));
  const cv = document.createElement('canvas'); cv.width = Math.round(bmp.width * k); cv.height = Math.round(bmp.height * k);
  cv.getContext('2d').drawImage(bmp, 0, 0, cv.width, cv.height);
  const blob = await new Promise((r) => cv.toBlob(r, 'image/jpeg', 0.82));
  if (!blob) throw new Error('Não consegui preparar a foto. Tente outra.');
  return blob;
}
/* Endereço temporário (1 hora) para abrir o anexo de uma NF. Na demonstração não há arquivo real. */
export async function urlAnexo(caminho, baixarComo) {
  if (!caminho || caminho.startsWith('demo:') || !nuvem) return null;
  const c = await sb(); const { data, error } = await c.storage.from('notas').createSignedUrl(caminho, 3600, baixarComo ? { download: baixarComo } : undefined);
  if (error) throw new Error(error.message); return data.signedUrl;
}

/* Portal do motorista (nuvem): extrato dos últimos dois meses, parceiros e NFs, SEM nenhum dado financeiro. */
async function carregarPortal(c) {
  const hoje0 = new Date(); const iso = (d) => d.toISOString().slice(0, 10);
  const ini = new Date(hoje0.getTime() - 62 * 864e5), fim = new Date(hoje0.getTime() + 864e5);
  const { data, error } = await c.rpc('motorista_extrato', { p_ini: iso(ini), p_fim: iso(fim) });
  falha(error);
  if (data?.erro) return null;
  /* o acerto (valor a receber) só vem se o dono liberou para este motorista */
  let acerto = null;
  try { const r = await c.rpc('motorista_meu_acerto', { p_ini: iso(new Date(hoje0.getTime() - 40 * 864e5)), p_fim: iso(fim) }); if (!r.error && r.data?.mostrar) acerto = r.data; } catch { /* sem acerto */ }
  return { linhas: data.linhas || [], relatos: data.relatos || [], parceiros: data.parceiros || [], notas: data.notas || [], acerto };
}
export async function recarregarPortal() { if (!nuvem || papel !== 'motorista') return; const c = await sb(); const portal = await carregarPortal(c); setRemoto((s) => ({ ...s, portal })); }

async function carregarMotorista() {
  const c = await sb();
  const { data, error } = await c.rpc('motorista_meus_dados');
  falha(error);
  if (data?.erro) throw new Error('Seu login ainda não está vinculado a um motorista. Fale com a Fenix.');
  const m = data.motorista;
  const portal = await carregarPortal(c);
  setRemoto((s) => ({
    ...vazio(),
    motoristas: [{ id: m.id, nome: m.nome, tipo: m.tipo, valor: m.valor || 0, ativo: m.ativo, porParceiro: {}, mostrarAcerto: !!m.mostrar_acerto }],
    paradas: (data.paradas || []).map((p) => ({ id: p.id, romaneioId: null, motoristaId: m.id, endereco: p.endereco, bairro: p.bairro, cidade: p.cidade,
      cliente: p.cliente, pacotes: p.pacotes || [], status: p.status, baixaEm: p.baixa_em, gps: null, bipados: p.bipados || {}, bipadoEm: null })),
    ajustes: s.ajustes, portal,
  }));
  return m.id;
}

async function motoristaRpc(nome, args, aplicar, paradaId) {
  const antes = state;
  setRemoto((s) => ({ ...s, paradas: s.paradas.map((p) => (p.id === paradaId ? aplicar(p) : p)) }));   // otimista
  try { const c = await sb(); falha((await c.rpc(nome, args)).error); setSync({ erro: '' }); }
  catch (e) { setRemoto(() => antes); setSync({ erro: e.message || 'Não foi possível salvar a baixa.' }); }
}
async function biparNuvem(codigo) {
  try {
    const c = await sb();
    const { data, error } = await c.rpc('motorista_bipar', { p_codigo: codigo });
    falha(error);
    if (data.ok && !data.repetido) await carregarMotorista();
    const cod = String(codigo).trim().toLowerCase();
    const parada = state.paradas.find((p) => p.pacotes.some((x) => x.toLowerCase() === cod)) || { endereco: data.endereco || '' };
    return { ...data, parada, completa: parada.pacotes ? Object.keys(parada.bipados || {}).length === parada.pacotes.length : false };
  } catch (e) { return { ok: false, motivo: 'erro_rede' }; }
}

let geracao = 0;   // cada início invalida o anterior (o login pode disparar duas vezes seguidas)
export async function iniciarNuvem(p) {
  if (!nuvem) return;
  encerrarNuvem();
  const minha = ++geracao;
  papel = p;
  const c = await sb();
  if (p === 'dono' || p === 'equipe') {
    try { await carregarTudo(); } catch (e) { console.error('[fenix] falha ao carregar os dados', e); throw e; }
    if (minha !== geracao) return;   // um início mais novo assumiu: não cria canal duplicado
    /* nome único: o Supabase reaproveita o canal de mesmo nome, e adicionar ouvinte depois de subscribe() dá erro */
    canal = c.channel(`paradas-fenix-${minha}`).on('postgres_changes', { event: '*', schema: 'public', table: 'paradas' }, (ev) => {
      if (ev.eventType === 'DELETE') return setRemoto((s) => ({ ...s, paradas: s.paradas.filter((x) => x.id !== ev.old.id) }));
      const novo = deLinha('paradas', ev.new);
      setRemoto((s) => {
        const i = s.paradas.findIndex((x) => x.id === novo.id);
        if (i < 0) return { ...s, paradas: [...s.paradas, novo] };
        if (JSON.stringify(s.paradas[i]) === JSON.stringify(novo)) return s;
        const l = s.paradas.slice(); l[i] = novo; return { ...s, paradas: l };
      });
    }).subscribe();
    timer = setInterval(() => atualizarNotas().catch(() => {}), 45000);
  } else {
    await carregarMotorista();
    if (minha !== geracao) return;
    timer = setInterval(() => carregarMotorista().catch(() => {}), 30000);
  }
}
export function encerrarNuvem() {
  geracao++; papel = null; clearInterval(timer);
  if (canal) { sb().then((c) => c.removeChannel(canal)).catch(() => {}); canal = null; }
  if (nuvem) setRemoto(() => vazio());     // nada de dado pessoal na memória depois de sair
}

/* usado pela tela de Ajustes ao criar o login do motorista */
export const aguardarGravacao = () => fila;
export const marcarLogin = (id, temLogin) => setRemoto((s) => ({ ...s, motoristas: s.motoristas.map((m) => (m.id === id ? { ...m, temLogin } : m)) }));
