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
  empresas: [], motoristas: [], romaneios: [], paradas: [], lancamentos: [], acertos: [], veiculos: [],
  contagens: [],      // lançamento manual: { data, motoristaId, empresaId, qtd }
  conferencias: [],   // conferência com o parceiro: { ini, empresaId, informado, ajuste }
  ajustes: { saldoInicial: 0, valorPadrao: 0, meta: 0, categorias: [], impostoPct: 0, fixas: [] },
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

export const act = {
  /* na nuvem, "limpar" e "demo" apagariam o banco de verdade: ficam desligados */
  limpar: () => { if (nuvem) throw new Error('Desligado na nuvem: apagaria os dados reais.'); setState(() => vazio()); },
  async carregarDemo() { if (nuvem) throw new Error('Desligado na nuvem.'); const { gerarDemo } = await import('./seed.js'); setState(() => gerarDemo()); },
  add: (col, item) => { const id = uid(); setState((s) => ({ ...s, [col]: [...s[col], { id, ...item }] })); return id; },
  upd: (col, id, patch) => setState((s) => ({ ...s, [col]: s[col].map((x) => (x.id === id ? { ...x, ...patch } : x)) })),
  del: (col, id) => setState((s) => ({ ...s, [col]: s[col].filter((x) => x.id !== id) })),
  /* lança (ou apaga, se vazio) a contagem manual de um motorista × parceiro × dia */
  contar: (data, motoristaId, empresaId, qtd) => setState((s) => {
    const mesmo = (c) => c.data === data && c.motoristaId === motoristaId && c.empresaId === empresaId;
    const ex = s.contagens.find(mesmo), resto = s.contagens.filter((c) => !mesmo(c));
    const vazio = qtd === null || qtd === '' || Number.isNaN(qtd);
    if (vazio && ex?.saiu == null) return { ...s, contagens: resto };
    return { ...s, contagens: [...resto, { id: ex?.id || uid(), data, motoristaId, empresaId, qtd: vazio ? null : Math.round(qtd), saiu: ex?.saiu ?? null, motivos: ex?.motivos ?? null }] };
  }),
  /* baixa do dia: grava a carga (saiu) e/ou as entregues (qtd) sem apagar o outro campo. patch: { saiu?, qtd? } (null limpa) */
  contarCarga: (data, motoristaId, empresaId, patch) => setState((s) => {
    const mesmo = (c) => c.data === data && c.motoristaId === motoristaId && c.empresaId === empresaId;
    const ex = s.contagens.find(mesmo), resto = s.contagens.filter((c) => !mesmo(c));
    const n = (v) => (v === null || v === '' || v === undefined || Number.isNaN(v) ? null : Math.round(v));
    const mot = 'motivos' in patch ? (Object.values(patch.motivos || {}).some((v) => v > 0) ? Object.fromEntries(Object.entries(patch.motivos).filter(([, v]) => v > 0)) : null) : (ex?.motivos ?? null);
    const novo = { id: ex?.id || uid(), data, motoristaId, empresaId, qtd: 'qtd' in patch ? n(patch.qtd) : (ex?.qtd ?? null), saiu: 'saiu' in patch ? n(patch.saiu) : (ex?.saiu ?? null), motivos: mot };
    return { ...s, contagens: novo.qtd == null && novo.saiu == null ? resto : [...resto, novo] };
  }),
  /* vários lançamentos de uma vez: [{ data, motoristaId, empresaId, qtd }] (cola do Excel / importação da planilha).
     campo 'qtd' = entregues (padrão); 'saiu' = pacotes que saíram. O outro campo e os motivos são preservados. */
  contarLote: (itens, campo = 'qtd') => setState((s) => {
    const chave = (c) => `${c.data}|${c.motoristaId}|${c.empresaId}`;
    const novos = new Map(itens.map((i) => [chave(i), i]));
    const antigos = new Map(s.contagens.map((c) => [chave(c), c]));
    const resto = s.contagens.filter((c) => !novos.has(chave(c)));
    return { ...s, contagens: [...resto, ...[...novos.entries()].map(([k, i]) => {
      const a = antigos.get(k);
      return { id: a?.id || uid(), data: i.data, motoristaId: i.motoristaId, empresaId: i.empresaId, qtd: campo === 'qtd' ? Math.round(i.qtd) : (a?.qtd ?? null), saiu: campo === 'saiu' ? Math.round(i.qtd) : (a?.saiu ?? null), motivos: a?.motivos ?? null };
    })] };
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
let papel = null;            // 'dono' | 'motorista' | null
let canal = null, timer = 0;

const snake = (k) => k.replace(/[A-Z]/g, (c) => '_' + c.toLowerCase());
const RENOMEAR = { lancId: 'lancamento_id' };
/* tabela → colunas (nomes do app) e, por tabela, o que vira data/numérico */
const TAB = {
  empresas: ['id', 'nome', 'tarifa', 'prazoDias'],
  motoristas: ['id', 'nome', 'tipo', 'valor', 'ativo', 'porParceiro'],       // userId só pela Edge Function
  romaneios: ['id', 'data', 'empresaId', 'arquivo', 'finalizado'],
  paradas: ['id', 'romaneioId', 'motoristaId', 'endereco', 'bairro', 'cidade', 'cliente', 'pacotes', 'status', 'baixaEm', 'gps', 'bipados', 'bipadoEm'],
  lancamentos: ['id', 'data', 'tipo', 'categoria', 'descricao', 'valor', 'pago', 'venc', 'origem'],
  acertos: ['id', 'motoristaId', 'ini', 'fim', 'descontos', 'aprovadoEm', 'lancId'],
  veiculos: ['id', 'placa', 'motoristaId', 'rastreadorId', 'instalado'],
  contagens: ['id', 'data', 'motoristaId', 'empresaId', 'qtd', 'saiu', 'motivos'],
  conferencias: ['id', 'ini', 'empresaId', 'informado', 'ajuste'],
};
const ORDEM = Object.keys(TAB);              // pais antes dos filhos
const COL_AJ = ['saldoInicial', 'valorPadrao', 'meta', 'categorias', 'impostoPct', 'fixas', 'contarPor'];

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
const ajDeLinha = (r) => Object.fromEntries(COL_AJ.map((k) => [k, k === 'impostoPct' ? Number(r[snake(k)]) : r[snake(k)]]));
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
  if (papel !== 'dono') return;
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

async function carregarMotorista() {
  const c = await sb();
  const { data, error } = await c.rpc('motorista_meus_dados');
  falha(error);
  if (data?.erro) throw new Error('Seu login ainda não está vinculado a um motorista. Fale com a Fenix.');
  const m = data.motorista;
  setRemoto((s) => ({
    ...vazio(),
    motoristas: [{ id: m.id, nome: m.nome, tipo: m.tipo, valor: m.valor, ativo: m.ativo, porParceiro: m.por_parceiro || {} }],
    paradas: (data.paradas || []).map((p) => ({ id: p.id, romaneioId: null, motoristaId: m.id, endereco: p.endereco, bairro: p.bairro, cidade: p.cidade,
      cliente: p.cliente, pacotes: p.pacotes || [], status: p.status, baixaEm: p.baixa_em, gps: null, bipados: p.bipados || {}, bipadoEm: null })),
    ajustes: s.ajustes,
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
  if (p === 'dono') {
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
