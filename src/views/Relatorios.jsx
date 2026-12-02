import { useState } from 'react';
import { agregarPacotes, brl, dataBR, hoje, num, painelEmpresas, PERIODOS, periodo, quinzena, resumoModalidades, temModalidades } from '../lib.js';
import { gerarPdf } from '../pdf.js';
import { consumirNav } from '../nav.js';
import { useStore } from '../store.js';
import { Chips, Icon } from '../ui.jsx';
import { TIPOS } from './Veiculos.jsx';
import { nomeMotivo } from './ocorrencias.jsx';

const rotuloTipo = (t) => TIPOS.find((x) => x[0] === t)?.[1] || t;
const OPCOES_PER = [...PERIODOS, ['custom', 'Escolher datas']];

/* baixa uma planilha .xlsx com as mesmas linhas do PDF */
async function baixarExcel({ titulo, colunas, linhas, arquivo }) {
  const mod = await import('xlsx'); const X = mod.utils ? mod : mod.default;
  const ws = X.utils.aoa_to_sheet([[titulo], [], colunas, ...linhas]); const wb = X.utils.book_new(); X.utils.book_append_sheet(wb, ws, 'Relatório');
  X.writeFile(wb, arquivo.replace(/\.pdf$/, '.xlsx'));
}

/* Central de relatórios: cada um tem PDF e Excel. Os filtros de período, cliente, motorista e veículo valem para os que os usam. */
export default function Relatorios({ ir }) {
  const S = useStore();
  const h = hoje();
  const [inicial] = useState(() => consumirNav() || {});
  const [per, setPer] = useState('quinzena');
  const [custom, setCustom] = useState({ ini: quinzena(h).ini, fim: h });
  const [cli, setCli] = useState(inicial.cliente || '');
  const [mot, setMot] = useState(inicial.motorista || '');
  const [vei, setVei] = useState('');
  const q = per === 'custom' ? { ini: custom.ini <= custom.fim ? custom.ini : custom.fim, fim: custom.ini <= custom.fim ? custom.fim : custom.ini } : periodo(per);
  const sub = `${dataBR(q.ini)} a ${dataBR(q.fim)}`;
  const nomeM = (id) => S.motoristas.find((m) => m.id === id)?.nome || '—', nomeE = (id) => S.empresas.find((e) => e.id === id)?.nome || '—';
  const emps = S.empresas.filter((e) => !cli || e.id === cli);
  const regs = (S.contagens || []).filter((c) => c.data >= q.ini && c.data <= q.fim && (!cli || c.empresaId === cli) && (!mot || c.motoristaId === mot)).sort((a, b) => a.data.localeCompare(b.data));
  const faltou = (c) => Math.max(0, (c.saiu || 0) - (c.qtd || 0));
  const tipoNome = (empId, tid) => S.empresas.find((e) => e.id === empId)?.modalidades?.find((m) => m.id === tid)?.nome || 'Tipo';

  /* cada relatório devolve { titulo, subtitulo, resumo, colunas, linhas, arquivo } */
  const R = [
    {
      id: 'extrato', nome: 'Extrato do motorista', desc: 'O que saiu, o que foi entregue e o que faltou, por dia e parceiro. Escolha o motorista.', usa: 'período · motorista · cliente', precisa: !mot,
      monta: () => ({
        titulo: `Extrato das cargas · ${nomeM(mot)}`, subtitulo: sub, arquivo: `extrato-${nomeM(mot).replace(/\s+/g, '-').toLowerCase()}-${q.ini}.pdf`,
        resumo: [['Saíram', num(regs.reduce((t, c) => t + (c.saiu || 0), 0))], ['Entregues', num(regs.reduce((t, c) => t + (c.qtd || 0), 0))], ['Faltaram', num(regs.reduce((t, c) => t + faltou(c), 0))]],
        colunas: ['Data', 'Parceiro', 'Tipo', 'Saiu', 'Entregues', 'Faltam'],
        linhas: regs.flatMap((c) => (c.modais && Object.keys(c.modais).length ? Object.entries(c.modais).map(([tid, v]) => [dataBR(c.data), nomeE(c.empresaId), tipoNome(c.empresaId, tid), num(v.saiu || 0), num(v.qtd || 0), num(Math.max(0, (v.saiu || 0) - (v.qtd || 0)))]) : [[dataBR(c.data), nomeE(c.empresaId), '', num(c.saiu || 0), num(c.qtd || 0), num(faltou(c))]])),
      }),
    },
    {
      id: 'entregas', nome: 'Entregas por cliente: feitas e que faltam', desc: 'Para cada cliente: quanto enviou, quanto saiu, foi entregue e quanto falta (na base e com motoristas).', usa: 'período · cliente · motorista',
      monta: () => {
        const pe = painelEmpresas(S, q, h, mot).filter((c) => !cli || c.empresa.id === cli);
        const linhas = pe.flatMap((c) => {
          const rs = regs.filter((r) => r.empresaId === c.empresa.id);
          const saiu = rs.reduce((t, r) => t + (r.saiu || 0), 0), ent = rs.reduce((t, r) => t + (r.qtd || 0), 0);
          return [[c.empresa.nome, num(c.entrou), num(saiu), num(ent), num(Math.max(0, saiu - ent)), num(c.naBase), num(c.emRota)],
            ...c.porTipo.filter((t) => t.entrou || t.entregues).map((t) => [`   > ${t.m.nome}`, num(t.entrou), '', num(t.entregues), '', num(t.naBase), num(t.comMotoristas)])];
        });
        return { titulo: `Entregas por cliente${mot ? ` · ${nomeM(mot)}` : ''}`, subtitulo: sub, arquivo: `entregas-por-cliente-${q.ini}.pdf`, resumo: [['Clientes', num(pe.length)]], colunas: ['Cliente', 'Enviou (total)', 'Saiu', 'Entregues', 'Faltam', 'Na base', 'Com motoristas hoje'], linhas };
      },
    },
    {
      id: 'base', nome: 'Pacotes na base', desc: 'O que está na base agora: aguardando distribuir e o que voltou da rua, com motivo e código de cada pacote.', usa: 'cliente',
      monta: () => {
        const pe = painelEmpresas(S, quinzena(h), h).filter((c) => !cli || c.empresa.id === cli);
        const linhas = pe.flatMap((c) => [
          [c.empresa.nome, 'Aguardando distribuir', '', '', num(c.aguardando), '', ''],
          ...c.abertas.map(({ c: reg, o }) => [c.empresa.nome, `Voltou em ${dataBR(reg.data).slice(0, 5)}`, nomeM(reg.motoristaId), nomeMotivo(o.motivo), num(o.qtd), o.codigo || '', o.obs || '']),
          ...(c.semMotivoBase ? [[c.empresa.nome, 'Voltaram sem motivo registrado', '', '', num(c.semMotivoBase), '', '']] : []),
        ]);
        return { titulo: 'Pacotes na base', subtitulo: `Posição em ${dataBR(h)}`, arquivo: `pacotes-na-base-${h}.pdf`, resumo: [['Na base agora', num(pe.reduce((t, c) => t + c.naBase, 0))]], colunas: ['Cliente', 'Situação', 'Motorista', 'Motivo', 'Qtd', 'Código', 'Anotação'], linhas };
      },
    },
    {
      id: 'fechamento', nome: 'Fechamento da quinzena por parceiro', desc: 'Pago (lançado) × recebido do parceiro × diferença e ajuste, como na planilha REF 1 À 15.', usa: 'quinzena do início do período · cliente',
      monta: () => {
        const qz = quinzena(q.ini), u = agregarPacotes(S, { ini: qz.ini, fim: qz.fim });
        const linhas = emps.filter((e) => u.porEmpresa[e.id] || S.conferencias.some((c) => c.ini === qz.ini && c.empresaId === e.id)).map((e) => {
          const c = S.conferencias.find((x) => x.ini === qz.ini && x.empresaId === e.id), pago = u.porEmpresa[e.id] || 0, rec = c?.informado ?? null, aj = c?.ajuste || 0;
          return [e.nome, num(pago), rec == null ? '' : num(rec), rec == null ? '' : num(rec - pago), aj ? num(aj) : '', rec == null ? '' : (rec - pago - aj === 0 ? 'ok' : num(rec - pago - aj))];
        });
        return { titulo: 'Fechamento da quinzena', subtitulo: `REF ${dataBR(qz.ini).slice(0, 2)} À ${dataBR(qz.fim).slice(0, 2)} · ${sub}`, arquivo: `fechamento-${qz.ini}.pdf`, resumo: [], colunas: ['Parceiro', 'Pago (lançado)', 'Recebido', 'Dif', 'Ajuste', 'Falta'], linhas };
      },
    },
    {
      id: 'cobranca', nome: 'Formas de pagamento dos parceiros', desc: 'Para parceiros com regras diferentes (ex.: TX Log): notas, pacotes, valor-base e o que cada forma paga.', usa: 'período · cliente',
      monta: () => {
        const linhas = emps.filter(temModalidades).flatMap((e) => { const r = resumoModalidades(S, e.id, q.ini, q.fim); return [...r.linhas.map((l) => [e.nome, l.m.nome, num(l.nfs), num(l.qtd), l.base ? brl(l.base) : '', brl(l.receita)]), ...(r.linhas.length ? [[e.nome, 'Total', '', '', '', brl(r.total)]] : [])]; });
        return { titulo: 'Formas de pagamento dos parceiros', subtitulo: sub, arquivo: `formas-de-pagamento-${q.ini}.pdf`, resumo: [], colunas: ['Parceiro', 'Forma de pagamento', 'Notas', 'Pacotes', 'Valor-base', 'Valor'], linhas };
      },
    },
    {
      id: 'veiculos', nome: 'Custos dos veículos', desc: 'Abastecimento, pneu, manutenção e outros custos, por placa.', usa: 'período · veículo',
      monta: () => {
        const cs = (S.custos_veiculo || []).filter((c) => c.data >= q.ini && c.data <= q.fim && (!vei || c.veiculoId === vei)).sort((a, b) => a.data.localeCompare(b.data));
        const placa = (id) => S.veiculos.find((v) => v.id === id)?.placa || '—';
        const porTipo = new Map(); for (const c of cs) porTipo.set(c.tipo, (porTipo.get(c.tipo) || 0) + c.valor);
        return { titulo: `Custos dos veículos${vei ? ` · ${placa(vei)}` : ''}`, subtitulo: sub, arquivo: `custos-veiculos-${q.ini}.pdf`, resumo: [['Total', brl(cs.reduce((t, c) => t + c.valor, 0))], ...[...porTipo].map(([t, v]) => [rotuloTipo(t), brl(v)])], colunas: ['Placa', 'Dia', 'Tipo', 'Anotação', 'Litros', 'Km', 'Valor'], linhas: cs.map((c) => [placa(c.veiculoId), dataBR(c.data), rotuloTipo(c.tipo), c.descricao || '', c.litros ? String(c.litros) : '', c.km ? num(c.km) : '', brl(c.valor)]) };
      },
    },
    {
      id: 'notas', nome: 'Notas fiscais dos motoristas', desc: 'NFs enviadas pelos motoristas, com volumes e se já foram entregues.', usa: 'período · cliente · motorista',
      monta: () => {
        const ns = (S.notas || []).filter((n) => n.data >= q.ini && n.data <= q.fim && (!cli || n.empresaId === cli) && (!mot || n.motoristaId === mot)).sort((a, b) => a.data.localeCompare(b.data));
        return { titulo: 'Notas fiscais dos motoristas', subtitulo: sub, arquivo: `notas-fiscais-${q.ini}.pdf`, resumo: [['Notas', num(ns.length)], ['Pendentes', num(ns.filter((n) => n.status === 'pendente').length)]], colunas: ['Dia', 'Motorista', 'Cliente', 'NF', 'Volumes', 'Anexo', 'Situação'], linhas: ns.map((n) => [dataBR(n.data), nomeM(n.motoristaId), nomeE(n.empresaId), n.numero, num(n.volumes), n.arquivo ? 'Sim' : '', n.status === 'entregue' ? 'Entregue' : 'Pendente']) };
      },
    },
  ];

  return (
    <div className="stack">
      <div className="card">
        <Chips valor={per} onChange={setPer} opcoes={OPCOES_PER} />
        {per === 'custom' && (
          <div className="row" style={{ gap: 12, flexWrap: 'wrap', marginTop: 12 }}>
            <label className="f">De<input className="inp" type="date" value={custom.ini} onChange={(e) => e.target.value && setCustom({ ...custom, ini: e.target.value })} /></label>
            <label className="f">Até<input className="inp" type="date" value={custom.fim} onChange={(e) => e.target.value && setCustom({ ...custom, fim: e.target.value })} /></label>
          </div>
        )}
        <div className="row" style={{ gap: 12, flexWrap: 'wrap', marginTop: 12 }}>
          <label className="f">Cliente<select className="sel" value={cli} onChange={(e) => setCli(e.target.value)}><option value="">Todos</option>{S.empresas.map((e) => <option key={e.id} value={e.id}>{e.nome}</option>)}</select></label>
          <label className="f">Motorista<select className="sel" value={mot} onChange={(e) => setMot(e.target.value)}><option value="">Todos</option>{S.motoristas.map((m) => <option key={m.id} value={m.id}>{m.nome}</option>)}</select></label>
          <label className="f">Veículo<select className="sel" value={vei} onChange={(e) => setVei(e.target.value)}><option value="">Todos</option>{S.veiculos.map((v) => <option key={v.id} value={v.id}>{v.placa}</option>)}</select></label>
        </div>
        <p className="small muted" style={{ marginTop: 10 }}>Período: <b>{sub}</b>. Cada relatório usa só os filtros que fazem sentido para ele.</p>
      </div>

      <div className="grid g2">
        {R.map((r) => (
          <div className="card" key={r.id}>
            <h2 style={{ marginBottom: 4 }}>{r.nome}</h2>
            <p className="small muted" style={{ marginBottom: 6 }}>{r.desc}</p>
            <p className="small muted" style={{ marginBottom: 12 }}>Usa: {r.usa}</p>
            {r.precisa && <p className="small warn" style={{ marginBottom: 8 }}>Escolha um motorista acima.</p>}
            <div className="row" style={{ gap: 8, flexWrap: 'wrap' }}>
              <button className="btn ac" disabled={r.precisa} onClick={() => gerarPdf(r.monta())}><Icon n="print" size={18} /> Baixar PDF</button>
              <button className="btn" disabled={r.precisa} onClick={() => baixarExcel(r.monta())}><Icon n="upload" size={18} /> Baixar Excel</button>
            </div>
          </div>
        ))}
        <div className="card">
          <h2 style={{ marginBottom: 4 }}>Resultado, comissão e caixa</h2>
          <p className="small muted" style={{ marginBottom: 12 }}>Estes relatórios têm o botão de PDF dentro da própria tela.</p>
          <div className="row" style={{ gap: 8, flexWrap: 'wrap' }}>
            <button className="btn" onClick={() => ir('resultado')}>Resultado do mês</button>
            <button className="btn" onClick={() => ir('comissao')}>Fechamento da comissão</button>
            <button className="btn" onClick={() => ir('caixa')}>Caixa</button>
          </div>
        </div>
      </div>
    </div>
  );
}
