/* ---------- formatação e datas ---------- */
export const brl = (c = 0) => (c / 100).toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' });
export const num = (n = 0) => n.toLocaleString('pt-BR');
export const pad = (n) => String(n).padStart(2, '0');
export const iso = (d) => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
export const hoje = () => iso(new Date());
export const parse = (s) => new Date(s + 'T12:00:00');
export const addDias = (s, n) => { const d = parse(s); d.setDate(d.getDate() + n); return iso(d); };
export const diasEntre = (a, b) => Math.round((parse(b) - parse(a)) / 864e5);
export const dataBR = (s) => (s ? s.slice(0, 10).split('-').reverse().join('/') : '');
export const uid = () => (globalThis.crypto?.randomUUID ? crypto.randomUUID() : Math.random().toString(36).slice(2, 9) + Date.now().toString(36).slice(-3));
export const pct = (n) => `${(n * 100).toFixed((n * 100) % 1 === 0 ? 0 : 1).replace('.', ',')}%`;
export const MESES = ['Janeiro', 'Fevereiro', 'Março', 'Abril', 'Maio', 'Junho', 'Julho', 'Agosto', 'Setembro', 'Outubro', 'Novembro', 'Dezembro'];
export const rotuloMes = (s) => `${MESES[parse(s).getMonth()]} ${parse(s).getFullYear()}`;

/* "1.234,56" / "12,5" / 12.5 -> centavos (inteiro) */
export function centavos(v) {
  if (typeof v === 'number') return Math.round(v * 100);
  let s = String(v ?? '').trim().replace(/[R$\s]/g, '');
  if (!s) return 0;
  const neg = s.startsWith('-');
  s = s.replace(/^[-+]/, '');
  if (s.includes(',')) s = s.replace(/\./g, '').replace(',', '.');
  else if (/^\d{1,3}(\.\d{3})+$/.test(s)) s = s.replace(/\./g, '');
  const n = parseFloat(s);
  if (Number.isNaN(n)) return 0;
  return (neg ? -1 : 1) * Math.round(n * 100);
}
export const reais = (c) => (c ? (c / 100).toFixed(2).replace('.', ',') : '');

/* normaliza endereço: "R. das Flores, nº 10" == "rua das flores 10" */
export const norm = (s) =>
  String(s ?? '')
    .normalize('NFD').replace(/[̀-ͯ]/g, '')
    .toLowerCase()
    .replace(/\br\.\s*/g, 'rua ')
    .replace(/\bav\.\s*/g, 'avenida ')
    .replace(/n[º°]\s*/g, '')
    .replace(/[^a-z0-9 ]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();

/* ---------- períodos ---------- */
const diasNoMes = (y, m) => new Date(y, m + 1, 0).getDate();
export function shiftMes(s, n) {
  const d = parse(s);
  const y = d.getFullYear(), m = d.getMonth() + n;
  const alvo = new Date(y, m, 1);
  return iso(new Date(alvo.getFullYear(), alvo.getMonth(), Math.min(d.getDate(), diasNoMes(alvo.getFullYear(), alvo.getMonth()))));
}
export function quinzena(ref) {
  const d = parse(ref), y = d.getFullYear(), m = d.getMonth();
  return d.getDate() <= 15
    ? { ini: iso(new Date(y, m, 1)), fim: iso(new Date(y, m, 15)) }
    : { ini: iso(new Date(y, m, 16)), fim: iso(new Date(y, m, diasNoMes(y, m))) };
}
export const quinzenaAnterior = (q) => quinzena(addDias(q.ini, -1));
export const quinzenaSeguinte = (q) => quinzena(addDias(q.fim, 1));
const anterior = (ini, fim) => { const n = diasEntre(ini, fim) + 1; return { ini: addDias(ini, -n), fim: addDias(ini, -1) }; };

export const PERIODOS = [
  ['hoje', 'Hoje'], ['7d', '7 dias'], ['quinzena', 'Quinzena'], ['passada', 'Quinzena passada'], ['mes', 'Este mês'], ['3m', '3 meses'],
];
export function periodo(chave, ref = hoje()) {
  let ini = ref, fim = ref, ant;
  if (chave === '7d') ini = addDias(ref, -6);
  else if (chave === 'quinzena') ({ ini, fim } = quinzena(ref));
  else if (chave === 'passada') ({ ini, fim } = quinzenaAnterior(quinzena(ref)));
  else if (chave === 'mes') { ini = ref.slice(0, 8) + '01'; ant = { ini: shiftMes(ini, -1), fim: shiftMes(ref, -1) }; }
  else if (chave === '3m') { ini = shiftMes(ref.slice(0, 8) + '01', -2); ant = { ini: shiftMes(ini, -3), fim: shiftMes(ref, -3) }; }
  return { ini, fim, ant: ant || anterior(ini, fim) };
}

/* ---------- regras de negócio ---------- */
export const STATUS = {
  pendente: 'Pendente', entregue: 'Entregue', ausente: 'Cliente ausente', recusado: 'Recusado',
  avaria: 'Avaria', endereco_errado: 'Endereço errado', reagendar: 'Reagendar',
};
/* "Entregue com sucesso", "Cliente ausente", "Recusado"… (texto de planilha de parceiro) → status do sistema */
export function statusDoTexto(t) {
  const n = norm(t);
  if (!n) return null;
  if (/ausent/.test(n)) return 'ausente';
  if (/recus|rejeit/.test(n)) return 'recusado';
  if (/avari|danific|extravi/.test(n)) return 'avaria';
  if (/endereco|nao localiz|inexist|incorret/.test(n)) return 'endereco_errado';
  if (/reagend|reprogram|remarc|nao entreg|insucesso|devol/.test(n)) return 'reagendar';
  if (/pendent|aberto|em rota/.test(n)) return 'pendente';
  if (/entreg|deliver|conclu|baixad|sucesso|^ok$|^sim$|^s$/.test(n)) return 'entregue';
  return null;
}

/* Planeja uma baixa em lote a partir de [{ codigo, status }]. Só aplica na parada se TODOS os códigos dela estão na lista. */
export function planejarBaixa(S, entradas, { sobrescrever = false } = {}) {
  const porCodigo = new Map();
  for (const p of S.paradas) for (const c of p.pacotes) porCodigo.set(String(c).trim().toLowerCase(), p);
  const dec = new Map(); // paradaId → { parada, status por código }
  const naoAchados = [];
  for (const e of entradas) {
    const cod = String(e.codigo ?? '').trim().toLowerCase();
    if (!cod) continue;
    const p = porCodigo.get(cod);
    if (!p) { naoAchados.push(e.codigo); continue; }
    const d = dec.get(p.id) || { parada: p, cods: new Map() };
    d.cods.set(cod, e.status); dec.set(p.id, d);
  }
  const aplicar = [], parciais = [], jaBaixadas = [];
  for (const { parada: p, cods } of dec.values()) {
    if (cods.size < p.pacotes.length) { parciais.push(p); continue; }
    const st = [...cods.values()][0];
    if (p.status !== 'pendente' && !sobrescrever) { jaBaixadas.push(p); continue; }
    if (p.status === st) continue;
    aplicar.push({ id: p.id, status: st });
  }
  return { aplicar, parciais, jaBaixadas, naoAchados };
}

export const OCORRENCIAS = ['ausente', 'recusado', 'avaria', 'endereco_errado', 'reagendar'];
export const CATEGORIAS_BASE = ['Repasse de parceira', 'Combustível', 'Manutenção', 'Parcela de veículo', 'Impostos', 'Comissão de motorista', 'Outras'];
export const CAT_COMISSAO = 'Comissão de motorista';

export const valorMotorista = (S, m) => (m.valor > 0 ? m.valor : S.ajustes.valorPadrao || 0);
/* quanto o motorista recebe por pacote DE UM PARCEIRO: valor específico (ex.: cartão a R$ 1,20) ou o valor dele */
export const valorPacote = (S, m, empresaId) => (m.porParceiro?.[empresaId] > 0 ? m.porParceiro[empresaId] : valorMotorista(S, m));

/* Pacotes por dia × motorista × parceiro.
   O que o dono lança à mão (aba Contagem) vale mais; sem lançamento, vale o que foi bipado/baixado pelo motorista.
   Se os dois existem e são diferentes, marca divergência para conferir. */
export function pacotesPeriodo(S, { ini, fim, empresaId = '', motoristaId = '' }) {
  const rom = new Map(S.romaneios.map((r) => [r.id, r]));
  const mapa = new Map();
  const no = (data, m, e) => {
    const k = `${data}|${m || '_'}|${e}`;
    let x = mapa.get(k);
    if (!x) { x = { data, motoristaId: m || null, empresaId: e, manual: null, saiu: null, ocorrencias: null, modais: null, bipado: 0 }; mapa.set(k, x); }
    return x;
  };
  const passa = (data, m, e) => data >= ini && data <= fim && (!empresaId || e === empresaId) && (!motoristaId || m === motoristaId);
  /* base da contagem automática: só o que foi entregue (padrão) ou toda a carga distribuída ao motorista */
  const porCarga = S.ajustes.contarPor === 'carga';
  for (const p of S.paradas) {
    if (porCarga ? !p.motoristaId : p.status !== 'entregue') continue;
    const r = rom.get(p.romaneioId);
    if (r && passa(r.data, p.motoristaId, r.empresaId)) no(r.data, p.motoristaId, r.empresaId).bipado += p.pacotes.length;
  }
  for (const c of S.contagens || []) if (passa(c.data, c.motoristaId, c.empresaId)) { const x = no(c.data, c.motoristaId, c.empresaId); x.manual = c.qtd ?? null; x.saiu = c.saiu ?? null; x.ocorrencias = c.ocorrencias ?? null; x.modais = c.modais ?? null; }
  return [...mapa.values()].map((x) => ({ ...x, qtd: x.manual ?? x.bipado, diverge: x.manual != null && x.bipado > 0 && x.manual !== x.bipado }));
}

/* Cobrança por tipo (parceiro com regras diferentes): receita = nº de notas × valor por nota + pacotes × valor por pacote + base × %. */
export const receitaModalidade = (mod, c) => (c.nfs || 0) * (mod.porNf || 0) + (c.qtd || 0) * (mod.porPacote || 0) + Math.round((c.base || 0) * (mod.pct || 0));
export const temModalidades = (e) => !!(e?.modalidades && e.modalidades.length);
export function receitaCobrancas(S, empresaId, ini, fim) {
  const e = S.empresas.find((x) => x.id === empresaId);
  const mods = new Map((e?.modalidades || []).map((m) => [m.id, m]));
  return (S.cobrancas || []).filter((c) => c.empresaId === empresaId && c.data >= ini && c.data <= fim).reduce((t, c) => t + (mods.has(c.modalidade) ? receitaModalidade(mods.get(c.modalidade), c) : 0), 0);
}

/* Por tipo de cobrança de um parceiro no período: notas, pacotes, valor-base e quanto ele paga. Só os tipos com movimento. */
export function resumoModalidades(S, empresaId, ini, fim) {
  const e = S.empresas.find((x) => x.id === empresaId);
  const regs = (S.cobrancas || []).filter((c) => c.empresaId === empresaId && c.data >= ini && c.data <= fim);
  const linhas = (e?.modalidades || []).map((m) => {
    const rs = regs.filter((c) => c.modalidade === m.id);
    const c = { nfs: rs.reduce((t, x) => t + x.nfs, 0), qtd: rs.reduce((t, x) => t + x.qtd, 0), base: rs.reduce((t, x) => t + x.base, 0) };
    return { m, ...c, receita: receitaModalidade(m, c) };
  }).filter((l) => l.nfs || l.qtd || l.base);
  return { linhas, total: linhas.reduce((t, l) => t + l.receita, 0) };
}

export function agregarPacotes(S, filtros) {
  const emp = new Map(S.empresas.map((e) => [e.id, e]));
  const o = { total: 0, receita: 0, semTarifa: false, porMotorista: {}, porEmpresa: {}, porMotEmp: {}, porDia: {}, divergencias: [] };
  for (const x of pacotesPeriodo(S, filtros)) {
    if (!x.qtd) continue;
    o.total += x.qtd;
    if (x.motoristaId) o.porMotorista[x.motoristaId] = (o.porMotorista[x.motoristaId] || 0) + x.qtd;
    o.porEmpresa[x.empresaId] = (o.porEmpresa[x.empresaId] || 0) + x.qtd;
    if (x.motoristaId) { const pm = (o.porMotEmp[x.motoristaId] ||= {}); pm[x.empresaId] = (pm[x.empresaId] || 0) + x.qtd; }
    o.porDia[x.data] = (o.porDia[x.data] || 0) + x.qtd;
    const e = emp.get(x.empresaId);
    if (temModalidades(e)) { /* receita vem da cobrança por tipo, somada abaixo */ } else if (e?.tarifa > 0) o.receita += x.qtd * e.tarifa; else o.semTarifa = true;
    if (x.diverge) o.divergencias.push(x);
  }
  if (!filtros.motoristaId) for (const e of S.empresas) if (temModalidades(e) && (!filtros.empresaId || filtros.empresaId === e.id)) o.receita += receitaCobrancas(S, e.id, filtros.ini, filtros.fim);
  return o;
}

/* Percorre as paradas de um período, já aplicando filtros. */
export function metricas(S, { ini, fim, empresaId = '', motoristaId = '' }) {
  const rom = new Map(S.romaneios.map((r) => [r.id, r]));
  const emp = new Map(S.empresas.map((e) => [e.id, e]));
  const o = { entregues: 0, ocorrencias: 0, pendentes: 0, noPrazo: 0, foraPrazo: 0, receita: 0, semTarifa: false, porMotorista: {}, porCidade: {}, porDia: {} };
  for (const p of S.paradas) {
    const r = rom.get(p.romaneioId);
    if (!r || r.data < ini || r.data > fim) continue;
    if (empresaId && r.empresaId !== empresaId) continue;
    if (motoristaId && p.motoristaId !== motoristaId) continue;
    const n = p.pacotes.length;
    const mk = p.motoristaId || '_';
    const pm = (o.porMotorista[mk] ||= { entregues: 0, ocorrencias: 0 });
    if (p.status === 'entregue') {
      o.entregues += n; pm.entregues += n;
      o.porDia[r.data] = (o.porDia[r.data] || 0) + n;
      const e = emp.get(r.empresaId);
      if (e?.tarifa > 0) o.receita += n * e.tarifa; else o.semTarifa = true;
      const limite = addDias(r.data, e?.prazoDias ?? 1);
      if ((p.baixaEm || r.data).slice(0, 10) <= limite) o.noPrazo += n; else o.foraPrazo += n;
    } else if (p.status === 'pendente') {
      o.pendentes += n;
    } else {
      o.ocorrencias += n; pm.ocorrencias += n;
      const c = p.cidade || 'Sem cidade';
      o.porCidade[c] = (o.porCidade[c] || 0) + n;
    }
  }
  const u = agregarPacotes(S, { ini, fim, empresaId, motoristaId });
  o.entreguesBipadas = o.entregues;
  o.entregues = u.total; o.receita = u.receita; o.semTarifa = u.semTarifa; o.porDia = u.porDia; o.divergencias = u.divergencias;
  for (const k in o.porMotorista) o.porMotorista[k].entregues = 0;
  for (const [id, n] of Object.entries(u.porMotorista)) (o.porMotorista[id] ||= { entregues: 0, ocorrencias: 0 }).entregues = n;
  /* o que o dono lança na Contagem: saiu × entregues. O que ficou em base (não entregue) conta como ocorrência, com o motivo informado. */
  o.saiu = 0; o.emBase = 0; o.motivos = {}; o.semMotivo = 0;
  for (const c of S.contagens || []) {
    if (c.saiu == null || c.data < ini || c.data > fim) continue;
    if (empresaId && c.empresaId !== empresaId) continue;
    if (motoristaId && c.motoristaId !== motoristaId) continue;
    const falta = Math.max(0, c.saiu - (c.qtd || 0));
    o.saiu += c.saiu; o.emBase += falta;
    let classif = 0;
    for (const oc of c.ocorrencias || []) { o.motivos[oc.motivo] = (o.motivos[oc.motivo] || 0) + oc.qtd; classif += oc.qtd; }
    o.semMotivo += Math.max(0, falta - classif);
    if (falta) { o.ocorrencias += falta; (o.porMotorista[c.motoristaId || '_'] ||= { entregues: 0, ocorrencias: 0 }).ocorrencias += falta; }
  }
  return o;
}

/* Quanto custa cada motorista no período (por pacote, ou salário fixo proporcional aos dias). */
export function custoMotoristas(S, ini, fim, porMotorista, soMotorista = '') {
  const dias = Math.min(diasEntre(ini, fim) + 1, 30);
  const mapa = agregarPacotes(S, { ini, fim }).porMotEmp;
  const por = {}; let total = 0;
  for (const m of S.motoristas) {
    if (soMotorista && m.id !== soMotorista) continue;
    const v = m.tipo === 'fixo' ? Math.round((m.valor * dias) / 30) : Object.entries(mapa[m.id] || {}).reduce((t, [e, q]) => t + q * valorPacote(S, m, e), 0);
    if (v > 0) { por[m.id] = v; total += v; }
  }
  return { por, total };
}

/* Acerto quinzenal de um motorista. */
export function acertoQuinzena(S, m, q) {
  const dados = metricas(S, { ini: q.ini, fim: q.fim, motoristaId: m.id });
  const operou = S.romaneios.some((r) => r.data >= q.ini && r.data <= q.fim) || (S.contagens || []).some((c) => c.data >= q.ini && c.data <= q.fim);
  const pacotes = dados.entregues;
  const porEmp = agregarPacotes(S, { ini: q.ini, fim: q.fim, motoristaId: m.id }).porEmpresa;
  const bruto = m.tipo === 'fixo' ? (operou ? Math.round(m.valor / 2) : 0) : Object.entries(porEmp).reduce((t, [e, qtd]) => t + qtd * valorPacote(S, m, e), 0);
  const reg = S.acertos.find((a) => a.motoristaId === m.id && a.ini === q.ini);
  const descontos = reg?.descontos || [];
  const totalDesc = descontos.reduce((s, d) => s + d.valor, 0);
  return { motorista: m, pacotes, bruto, descontos, totalDesc, liquido: Math.max(bruto - totalDesc, 0), reg, aprovado: !!reg?.aprovadoEm };
}

/* Quinzenas com operação (a partir dos romaneios). */
export function quinzenasComOperacao(S) {
  const m = new Map();
  for (const r of S.romaneios) { const q = quinzena(r.data); m.set(q.ini, q); }
  for (const c of S.contagens || []) { if (!c.qtd) continue; const q = quinzena(c.data); m.set(q.ini, q); }
  return [...m.values()].sort((a, b) => a.ini.localeCompare(b.ini));
}

/* Comissões geradas pelas entregas que ainda não foram aprovadas/pagas. */
export function comissoesAbertas(S) {
  const lista = [];
  for (const q of quinzenasComOperacao(S)) {
    for (const m of S.motoristas) {
      const a = acertoQuinzena(S, m, q);
      if (a.liquido > 0 && !a.aprovado) lista.push({ ...a, q });
    }
  }
  return lista;
}

export function saldoHoje(S) {
  let s = S.ajustes.saldoInicial || 0;
  for (const l of S.lancamentos) if (l.pago) s += l.tipo === 'entrada' ? l.valor : -l.valor;
  return s;
}
export function saldoPrevisto(S, ate) {
  let s = saldoHoje(S);
  for (const l of S.lancamentos) if (!l.pago && (l.venc || l.data) <= ate) s += l.tipo === 'entrada' ? l.valor : -l.valor;
  return s - comissoesAbertas(S).reduce((t, c) => t + c.liquido, 0);
}
export function fluxoPeriodo(S, ini, fim) {
  let entradas = 0, saidas = 0, despesas = 0;
  for (const l of S.lancamentos) {
    if (!l.pago || l.data < ini || l.data > fim) continue;
    if (l.tipo === 'entrada') entradas += l.valor;
    else { saidas += l.valor; if (l.categoria !== CAT_COMISSAO) despesas += l.valor; }
  }
  return { entradas, saidas, despesas, resultado: entradas - saidas };
}

/* Resultado de uma quinzena, como na planilha do cliente:
   entradas (parceiros) − motoristas − fixas (só na 1ª quinzena do mês) − combustível − impostos. */
export function resultadoQuinzena(S, q) {
  const u = agregarPacotes(S, { ini: q.ini, fim: q.fim });
  const entradas = S.empresas.map((e) => { const mod = temModalidades(e); const cob = mod ? receitaCobrancas(S, e.id, q.ini, q.fim) : 0; return { id: e.id, nome: e.nome, tipos: mod ? resumoModalidades(S, e.id, q.ini, q.fim).linhas : [], qtd: u.porEmpresa[e.id] || 0, valor: mod ? cob : (u.porEmpresa[e.id] || 0) * (e.tarifa || 0), semTarifa: !mod && !(e.tarifa > 0) && (u.porEmpresa[e.id] || 0) > 0, cobranca: mod }; }).filter((x) => x.qtd > 0 || x.valor > 0);
  const motoristas = S.motoristas.map((m) => ({ id: m.id, nome: m.nome, acerto: acertoQuinzena(S, m, q) })).filter((x) => x.acerto.bruto > 0);
  const custoMot = motoristas.reduce((t, x) => t + x.acerto.bruto, 0);
  const receita = entradas.reduce((t, x) => t + x.valor, 0);
  const primeira = parse(q.ini).getDate() === 1;
  const fixas = primeira ? (S.ajustes.fixas || []) : [];
  const custoFixas = fixas.reduce((t, f) => t + f.valor, 0);
  const comb = S.lancamentos.filter((l) => l.tipo === 'saida' && l.categoria === 'Combustível' && l.data >= q.ini && l.data <= q.fim).reduce((t, l) => t + l.valor, 0);
  const impostos = Math.round(receita * (S.ajustes.impostoPct || 0));
  return { q, entradas, receita, motoristas, custoMot, fixas, custoFixas, comb, impostos, saldo: receita - custoMot - custoFixas - comb - impostos, divergencias: u.divergencias.length, semTarifa: entradas.some((x) => x.semTarifa) };
}


/* Mostruário por empresa: quanto entrou, quanto já foi entregue ou encerrado, quanto falta e ONDE está (com cada motorista hoje ou na base),
   o dinheiro da quinzena (recebe × paga) e os números que não batem. Tudo calculado do que é lançado na Contagem. */
export function painelEmpresas(S, q, hojeISO, motoristaId = '') {
  const contagens = S.contagens || [], entradasTodas = S.entradas || [];
  const nomeM = (id) => S.motoristas.find((m) => m.id === id)?.nome || '—';
  return S.empresas.map((e) => {
    const mods = e.modalidades || [];
    const cobRegs = temModalidades(e) ? (S.cobrancas || []).filter((c) => c.empresaId === e.id) : [];
    /* parceiro com cobrança por tipo: os pacotes lançados por tipo ("o parceiro mandou") também são a ENTRADA dele */
    const entradasCob = cobRegs.filter((c) => c.qtd > 0).map((c) => ({ id: `cob:${c.id}`, data: c.data, qtd: c.qtd, obs: mods.find((m) => m.id === c.modalidade)?.nome || '', origem: 'cobranca', cob: c }));
    const entradas = [...entradasTodas.filter((x) => x.empresaId === e.id), ...entradasCob].sort((a, b) => b.data.localeCompare(a.data));
    const entrou = entradas.reduce((t, x) => t + x.qtd, 0);
    const regs = contagens.filter((c) => c.empresaId === e.id);
    const entregues = regs.reduce((t, c) => t + (c.qtd || 0), 0);
    const encerrados = regs.reduce((t, c) => t + (c.ocorrencias || []).filter((o) => o.status === 'encerrado').reduce((a, o) => a + o.qtd, 0), 0);
    const falta = Math.max(0, entrou - entregues - encerrados);
    const regsM = motoristaId ? regs.filter((c) => c.motoristaId === motoristaId) : regs;   // com filtro de motorista: só o que é dele
    const rota = regsM.filter((c) => c.data === hojeISO && c.saiu != null).map((c) => ({ motoristaId: c.motoristaId, nome: nomeM(c.motoristaId), n: Math.max(0, c.saiu - (c.qtd || 0)), tipos: Object.entries(c.modais || {}).map(([id, v]) => ({ m: mods.find((x) => x.id === id), n: Math.max(0, (v.saiu || 0) - (v.qtd || 0)) })).filter((t) => t.m && t.n > 0) })).filter((x) => x.n > 0);
    const emRota = Math.min(rota.reduce((t, x) => t + x.n, 0), falta);
    /* NA BASE = o que nunca saiu (aguardando distribuir) + o que voltou da rua e ainda não teve destino.
       Registros do dia de referência não entram: ainda estão com o motorista. */
    const reent = regs.reduce((t, c) => t + (c.ocorrencias || []).filter((o) => o.status === 'reentrega').reduce((a, o) => a + o.qtd, 0), 0);
    /* distribuído = o que saiu; se só foram lançadas entregues (sem "saiu"), elas contam como distribuídas */
    const aguardando = Math.max(0, entrou - Math.max(0, regs.reduce((t, c) => t + Math.max(c.saiu || 0, c.qtd || 0), 0) - reent));
    let voltaram = 0, semMotivoBase = 0; const abertas = [], voltaramSem = [];
    for (const c of regs) {
      if (c.data === hojeISO || c.saiu == null) continue;
      const raw = Math.max(0, c.saiu - (c.qtd || 0));
      const oc = c.ocorrencias || [];
      const tratado = oc.filter((o) => o.status !== 'aberto').reduce((a, o) => a + o.qtd, 0);
      const aberto = oc.filter((o) => o.status === 'aberto').reduce((a, o) => a + o.qtd, 0);
      const restante = Math.max(0, raw - tratado);
      voltaram += restante;
      const sem = Math.max(0, restante - aberto);
      if (sem) { semMotivoBase += sem; voltaramSem.push({ c, n: sem }); }
    }
    for (const c of regs) for (const o of c.ocorrencias || []) if (o.status === 'aberto') abertas.push({ c, o });
    abertas.sort((a, b) => a.c.data.localeCompare(b.c.data));
    const naBase = aguardando + voltaram;
    const doPeriodo = regsM.filter((c) => c.data >= q.ini && c.data <= q.fim);
    const entrouQ = entradas.filter((x) => x.data >= q.ini && x.data <= q.fim).reduce((t, x) => t + x.qtd, 0);
    const saiuQ = doPeriodo.reduce((t, c) => t + (c.saiu || 0), 0);
    const entreguesQ = doPeriodo.reduce((t, c) => t + (c.qtd || 0), 0);
    const recebe = temModalidades(e) ? (motoristaId ? 0 : receitaCobrancas(S, e.id, q.ini, q.fim)) : (e.tarifa > 0 ? entreguesQ * e.tarifa : 0);
    let paga = 0;
    for (const m of S.motoristas) {
      if (m.tipo === 'fixo' || (motoristaId && m.id !== motoristaId)) continue;
      const n = doPeriodo.filter((c) => c.motoristaId === m.id).reduce((t, c) => t + (c.qtd || 0), 0);
      paga += n * valorPacote(S, m, e.id);
    }
    const conf = (S.conferencias || []).find((x) => x.ini === q.ini && x.empresaId === e.id);
    const informado = conf?.informado ?? null;
    const erros = [];
    if (entradas.length && entregues + encerrados > entrou) erros.push({ tipo: 'acima_entrada', texto: `Foram lançados ${entregues + encerrados} entregues/encerrados, mas só entraram ${entrou}. Sobram ${entregues + encerrados - entrou} no lançamento.`, n: entregues + encerrados - entrou });
    for (const c of regs) if (c.saiu != null && (c.qtd || 0) > c.saiu) erros.push({ tipo: 'mais_que_saiu', motoristaId: c.motoristaId, texto: `${nomeM(c.motoristaId)} em ${c.data.slice(8)}/${c.data.slice(5, 7)}: entregou ${c.qtd}, mas só saíram ${c.saiu}.`, n: c.qtd - c.saiu });
    if (informado != null && informado !== entreguesQ) erros.push({ tipo: 'parceiro_difere', texto: `O parceiro informa ${informado} na quinzena e foram lançados ${entreguesQ} (dif ${informado - entreguesQ > 0 ? '+' : ''}${informado - entreguesQ}).`, n: informado - entreguesQ });
    const tipos = temModalidades(e) ? resumoModalidades(S, e.id, q.ini, q.fim).linhas : [];
    /* estoque por tipo: quanto o parceiro mandou de cada tipo, quanto já foi entregue, quanto está na base e quanto está com motoristas */
    const porTipo = mods.map((m) => {
      const entrouM = cobRegs.filter((c) => c.modalidade === m.id).reduce((t, c) => t + (c.qtd || 0), 0);
      let saiuM = 0, entM = 0, reentM = 0, encM = 0, voltouM = 0, ruaM = 0;
      for (const c of regs) {
        const mm = c.modais?.[m.id];
        if (mm) { saiuM += mm.saiu || 0; entM += mm.qtd || 0; const f = Math.max(0, (mm.saiu || 0) - (mm.qtd || 0)); if (c.data === hojeISO) ruaM += f; else voltouM += f; }
        for (const o of c.ocorrencias || []) if (o.modalidade === m.id) { if (o.status === 'reentrega') reentM += o.qtd; if (o.status === 'encerrado') encM += o.qtd; }
      }
      const aguardM = Math.max(0, entrouM - Math.max(0, saiuM - reentM));
      return { m, entrou: entrouM, entregues: entM, encerrados: encM, comMotoristas: ruaM, naBase: aguardM + Math.max(0, voltouM - reentM - encM) };
    });
    return { empresa: e, tipos, porTipo, entradas, entrou, entrouQ, saiuQ, entregues, encerrados, falta, rota, emRota, naBase, aguardando, voltaram, abertas, voltaramSem, semMotivoBase, entreguesQ, recebe, paga, fica: recebe - paga, informado, erros, semEntrada: !entradas.length && entregues > 0 };
  });
}


/* O que está ligado a um motorista, empresa ou veículo e seria apagado junto com ele. Devolve [[rótulo, quantidade]] só com o que existe. */
export function vinculos(S, tipo, id) {
  const l = [];
  const add = (r, n, fica = false) => { if (n > 0) l.push([r, n, fica]); };   // fica = continua existindo, só perde o vínculo
  if (tipo === 'motorista') {
    const cs = S.contagens.filter((c) => c.motoristaId === id), ac = S.acertos.filter((a) => a.motoristaId === id);
    add(`Lançamentos da Contagem (${cs.reduce((t, c) => t + (c.qtd || 0), 0)} pacotes entregues)`, cs.length);
    add('Acertos de comissão', ac.length);
    add('Pagamentos desses acertos no Caixa', ac.filter((a) => a.lancId).length);
    add('Paradas atribuídas a ele (ficam sem motorista)', S.paradas.filter((p) => p.motoristaId === id).length, true);
    add('Veículos vinculados (ficam sem motorista)', S.veiculos.filter((v) => v.motoristaId === id).length, true);
  } else if (tipo === 'empresa') {
    const rs = S.romaneios.filter((r) => r.empresaId === id), rids = new Set(rs.map((r) => r.id));
    add('Lançamentos da Contagem', S.contagens.filter((c) => c.empresaId === id).length);
    add('Entradas lançadas', S.entradas.filter((e) => e.empresaId === id).length);
    add('Lançamentos de cobrança por tipo', (S.cobrancas || []).filter((c) => c.empresaId === id).length);
    add('Fechamentos / conferências', S.conferencias.filter((c) => c.empresaId === id).length);
    add('Cargas (romaneios) importadas', rs.length);
    add('Paradas dessas cargas', S.paradas.filter((p) => rids.has(p.romaneioId)).length);
    add('Motoristas com valor específico para este parceiro', S.motoristas.filter((m) => m.porParceiro && id in m.porParceiro).length);
  } else if (tipo === 'veiculo') {
    const cs = S.custos_veiculo.filter((c) => c.veiculoId === id);
    add(`Custos lançados (${(cs.reduce((t, c) => t + c.valor, 0) / 100).toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' })})`, cs.length);
    add('Saídas correspondentes no Caixa', cs.filter((c) => c.lancId).length);
  }
  return l;
}


/* Notas fiscais enviadas por um motorista no período, para conferir com o que a Contagem diz que ele entregou. */
export function notasMotorista(S, motoristaId, ini, fim) {
  const ns = (S.notas || []).filter((n) => n.motoristaId === motoristaId && n.data >= ini && n.data <= fim);
  const entregues = ns.filter((n) => n.status === 'entregue');
  return { lista: ns, n: ns.length, volumes: ns.reduce((t, x) => t + (x.volumes || 0), 0), volumesEntregues: entregues.reduce((t, x) => t + (x.volumes || 0), 0), pendentes: ns.filter((n) => n.status === 'pendente').length, comAnexo: ns.filter((n) => n.arquivo).length };
}


/* Confronto: o que a Fenix lançou (Contagem) × o que o motorista lançou no login dele, por dia, motorista e parceiro. */
export function confrontos(S, ini, fim, motoristaId = '') {
  const mapa = new Map();
  const no = (d, m, e) => { const k = `${d}|${m}|${e}`; let x = mapa.get(k); if (!x) { x = { data: d, motoristaId: m, empresaId: e, fenix: null, motorista: null }; mapa.set(k, x); } return x; };
  for (const c of S.contagens || []) if (c.data >= ini && c.data <= fim && (!motoristaId || c.motoristaId === motoristaId) && (c.saiu != null || c.qtd != null)) no(c.data, c.motoristaId, c.empresaId).fenix = { saiu: c.saiu ?? null, qtd: c.qtd ?? null, modais: c.modais || null };
  for (const r of S.relatos || []) if (r.data >= ini && r.data <= fim && (!motoristaId || r.motoristaId === motoristaId)) no(r.data, r.motoristaId, r.empresaId).motorista = { saiu: r.saiu ?? null, qtd: r.qtd ?? null, modais: r.modais || null };
  return [...mapa.values()].map((x) => {
    /* só compara o que os dois lados lançaram: se a Fenix não lançou o "saiu", a diferença considera só as entregues */
    const dif = (a, b) => (x.fenix && x.motorista && a != null && b != null ? a - b : null);
    const difS = dif(x.motorista?.saiu, x.fenix?.saiu), difQ = dif(x.motorista?.qtd, x.fenix?.qtd);
    const estado = !x.motorista ? 'so_fenix' : !x.fenix ? 'so_motorista' : ((difS == null || difS === 0) && (difQ == null || difQ === 0) ? 'bate' : 'difere');
    return { ...x, difS, difQ, estado };
  }).sort((a, b) => b.data.localeCompare(a.data));
}
