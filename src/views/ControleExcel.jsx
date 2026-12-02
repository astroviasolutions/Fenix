import { useEffect, useMemo, useRef, useState } from 'react';
import { tituloBR } from '../leitor/campos.js';
import { casarParceiro, classificar, exportarControle, lerColadoGeral, matrizDoTexto, nomeLimpoParceiro } from '../controle.js';
import { acertoQuinzena, agregarPacotes, brl, dataBR, norm, num, quinzena, uid } from '../lib.js';
import { act, getState, useStore } from '../store.js';
import { Icon, Modal } from '../ui.jsx';

/* quanto do que vai entrar já existe no sistema (para avisar antes de sobrescrever) */
function impacto(contagens, itens, campo = 'qtd') {
  const atual = new Map(contagens.map((c) => [`${c.data}|${c.motoristaId}|${c.empresaId}`, c[campo]]));
  let novos = 0, iguais = 0, trocam = 0;
  for (const i of itens) {
    const k = `${i.data}|${i.motoristaId}|${i.empresaId}`;
    if (atual.get(k) == null) novos++; else if (atual.get(k) === Math.round(i.qtd)) iguais++; else trocam++;
  }
  return { novos, iguais, trocam };
}
function AvisoImpacto({ im }) {
  return (
    <div className="card" role="alert" style={{ padding: 14 }}>
      <p><b>Confirme antes de aplicar.</b> Não há botão de desfazer.</p>
      <p className="small">{im.novos} valor(es) novo(s) · {im.iguais} já igual(is) (sem mudança)</p>
      {im.trocam > 0 ? <p className="warn small"><b>{im.trocam}</b> valor(es) já lançado(s) serão <b>substituídos</b> pelo da planilha, inclusive lançamentos feitos à mão.</p> : <p className="small muted">Nenhum valor existente será substituído.</p>}
    </div>
  );
}

/* Colar do Excel: cole o bloco copiado da planilha, de um motorista ou de TODOS de uma vez (coluna com o nome do motorista).
   Cabeçalho com nomes dos parceiros, coluna de data e de motorista são reconhecidos sozinhos. */
function Colar({ aberto, fechar, dia }) {
  const S = useStore();
  const [txt, setTxt] = useState('');
  const [mot, setMot] = useState('');
  const [campo, setCampo] = useState('qtd');
  const [data, setData] = useState(dia);
  const [cheio, setCheio] = useState(false);
  const [ok, setOk] = useState(false);
  useEffect(() => { if (aberto) setData(dia); }, [aberto, dia]);
  useEffect(() => { setOk(false); }, [txt, mot, campo, data]);
  const r = useMemo(() => (txt.trim() ? lerColadoGeral(matrizDoTexto(txt), S.empresas, S.motoristas, { dataPadrao: data, motPadrao: mot }) : null), [txt, S.empresas, S.motoristas, data, mot]);
  const im = useMemo(() => (r ? impacto(S.contagens, r.itens, campo) : null), [S.contagens, r, campo]);
  const pacotes = r ? r.itens.reduce((t, i) => t + i.qtd, 0) : 0;
  const aplicar = () => { act.contarLote(r.itens, campo); setTxt(''); setOk(false); fechar(); };
  return (
    <Modal aberto={aberto} fechar={fechar} titulo="Colar do Excel" largo cheio={cheio}>
      <div className="stack" style={cheio ? { minHeight: 'calc(100dvh - 140px)' } : undefined}>
        <div className="row between" style={{ gap: 10, flexWrap: 'wrap' }}>
          <p className="muted small" style={{ flex: 1, minWidth: 240 }}>Copie no Excel e cole abaixo. Pode ser de <b>todos os motoristas</b> (uma coluna com o nome), com cabeçalho dos parceiros e coluna de data. O que faltar, o sistema completa com as opções ao lado.</p>
          <button className="btn sm" onClick={() => setCheio(!cheio)}>{cheio ? 'Reduzir' : 'Ampliar a tela'}</button>
        </div>
        <div className="row" style={{ gap: 12, flexWrap: 'wrap', alignItems: 'flex-end' }}>
          <label className="f">Os números são<select className="sel" value={campo} onChange={(e) => setCampo(e.target.value)}><option value="qtd">Pacotes entregues</option><option value="saiu">Pacotes que saíram</option></select></label>
          <label className="f">Motorista<select className="sel" value={mot} onChange={(e) => setMot(e.target.value)}><option value="">Pelo nome na planilha</option>{S.motoristas.map((x) => <option key={x.id} value={x.id}>Só {x.nome}</option>)}</select></label>
          <label className="f">Dia (se a planilha não trouxer)<input className="inp" type="date" value={data} onChange={(e) => setData(e.target.value)} /></label>
        </div>
        <textarea className="inp" value={txt} onChange={(e) => setTxt(e.target.value)} placeholder="Cole aqui (Ctrl+V)" spellCheck={false}
          style={{ fontFamily: 'ui-monospace, monospace', fontSize: 13, resize: 'both', width: '100%', minHeight: cheio ? '45dvh' : 180, whiteSpace: 'pre', overflow: 'auto' }} />
        {r && (
          <p className={r.itens.length ? '' : 'down'}>{r.itens.length ? <><b>{r.itens.length}</b> valor(es) · <b>{num(pacotes)}</b> pacotes · <b>{r.motoristas}</b> motorista(s). {r.cabecalho ? 'Cabeçalho reconhecido.' : 'Sem cabeçalho: colunas na ordem dos parceiros.'}</> : 'Não reconheci números neste texto.'}
            {r.itens.some((i) => S.empresas.find((x) => x.id === i.empresaId)?.modalidades?.length) && <span className="warn"> Valores de parceiro com cobrança por tipo são ignorados aqui: lance por tipo na Contagem.</span>}
            {r.semParceiro > 0 && <span className="warn"> {r.semParceiro} coluna(s) com parceiro não cadastrado foram ignoradas.</span>}
            {r.semMotorista.length > 0 && <span className="warn"> Motorista não reconhecido, linhas ignoradas: {r.semMotorista.slice(0, 5).join(', ')}{r.semMotorista.length > 5 ? '…' : ''}.</span>}</p>
        )}
        {ok && r?.itens.length > 0 && <AvisoImpacto im={im} />}
        <div className="row acoes"><button className="btn ac" disabled={!r?.itens.length} onClick={ok ? aplicar : () => setOk(true)}><Icon n="check" size={18} /> {ok ? 'Confirmar e aplicar' : 'Aplicar'}</button><button className="btn" onClick={ok ? () => setOk(false) : fechar}>{ok ? 'Voltar' : 'Cancelar'}</button></div>
      </div>
    </Modal>
  );
}

/* Importa QUALQUER planilha do cliente: reconhece sozinho se é a de controle (aba por motorista), a da Total (QTD./CARTÃO)
   ou a FENIX (fixas e imposto) e puxa tudo o que o sistema precisa. */
export function ImportarPlanilha({ aberto, fechar, arquivoInicial }) {
  const S = useStore();
  const [res, setRes] = useState(null);       // resultado de classificar()
  const [abas, setAbas] = useState(null);     // controle: com checkbox
  const [erro, setErro] = useState('');
  const [feito, setFeito] = useState(null);
  const [busy, setBusy] = useState(false);
  const [confirma, setConfirma] = useState(null);
  const inp = useRef(null);
  const ultimo = useRef(null);

  async function receber(f) {
    setErro(''); setRes(null); setAbas(null); setFeito(null); setConfirma(null);
    if (!f) return;
    setBusy(true);
    try {
      const r = await classificar(f);
      if (r.tipo === 'desconhecido') throw new Error('Não reconheci esta planilha. Ela precisa ter abas por motorista (coluna DATA + parceiros), ou ser a TOTAL (QTD./CARTÃO) ou a FENIX (ENTRADAS/FIXAS).');
      setRes(r);
      if (r.tipo === 'controle') setAbas(r.abas.map((x) => ({ ...x, usar: true })));
    } catch (e) { setErro(e.message || 'Não consegui ler a planilha.'); }
    setBusy(false);
  }
  useEffect(() => { if (aberto && arquivoInicial && ultimo.current !== arquivoInicial) { ultimo.current = arquivoInicial; receber(arquivoInicial); } }, [aberto, arquivoInicial]); // eslint-disable-line react-hooks/exhaustive-deps

  const achaEmp = (est, nome, extra = []) => { const k = norm(nome); return est.empresas.find((e) => norm(e.nome) === k || extra.some((x) => norm(e.nome).includes(x))); };
  const garanteEmp = (nome, extra = []) => achaEmp(getState(), nome, extra)?.id || act.add('empresas', { nome, tarifa: 0, prazoDias: 1 });

  function pedirControle() {
    const usar = abas.filter((a) => a.usar);
    const est = getState();
    const mot = new Map(est.motoristas.map((m) => [norm(m.nome), m.id])), emp = new Map(est.empresas.map((e) => [norm(e.nome), e.id]));
    const itens = usar.flatMap((a) => a.lancamentos.map((l) => ({ data: l.data, motoristaId: mot.get(norm(a.nome)) || `novo:${a.nome}`, empresaId: emp.get(norm(l.parceiro)) || casarParceiro(l.parceiro, est.empresas) || `novo:${nomeLimpoParceiro(l.parceiro)}`, qtd: l.qtd })));
    const novosMot = usar.filter((a) => !mot.has(norm(a.nome))).map((a) => a.nome);
    const novosEmp = [...new Set(usar.flatMap((a) => a.lancamentos.map((l) => l.parceiro)).filter((n) => !emp.has(norm(n)) && !casarParceiro(n, est.empresas)).map(nomeLimpoParceiro))];
    setConfirma({ tipo: 'controle', im: impacto(est.contagens, itens), novosMot, novosEmp, n: usar.length, pacotes: itens.reduce((t, i) => t + i.qtd, 0) });
  }
  function importarControle() {
    const usar = abas.filter((a) => a.usar);
    const emp = new Map(getState().empresas.map((e) => [norm(e.nome), e.id]));
    const ensureEmp = (nome) => { const k = norm(nome); if (!emp.has(k)) emp.set(k, casarParceiro(nome, getState().empresas) || act.add('empresas', { nome: tituloBR(nomeLimpoParceiro(nome)), tarifa: 0, prazoDias: 1 })); return emp.get(k); };
    const itens = [], ids = {};
    for (const a of usar) {
      let mid = getState().motoristas.find((m) => norm(m.nome) === norm(a.nome))?.id;
      const porParceiro = {};
      for (const [pn, t] of Object.entries(a.taxas)) if (a.taxa && Math.abs(t - a.taxa) > 1e-9) porParceiro[ensureEmp(pn)] = Math.round(t * 100);
      if (!mid) mid = act.add('motoristas', { nome: tituloBR(a.nome.replace(/\s+/g, ' ').trim()), tipo: 'pacote', valor: Math.round((a.taxa || 0) * 100), porParceiro, ativo: true });
      else { const m = getState().motoristas.find((x) => x.id === mid); act.upd('motoristas', mid, { porParceiro: { ...(m.porParceiro || {}), ...porParceiro }, valor: m.valor || Math.round((a.taxa || 0) * 100) }); }
      ids[a.nome] = mid;
      for (const l of a.lancamentos) itens.push({ data: l.data, motoristaId: mid, empresaId: ensureEmp(l.parceiro), qtd: l.qtd });
    }
    act.contarLote(itens); setConfirma(null);
    setFeito({ tipo: 'controle', abas: usar, ids, total: itens.reduce((t, i) => t + i.qtd, 0) });
  }

  function importarTotal() {
    setConfirma(null);
    const idT = garanteEmp('Total', ['total']), idC = garanteEmp('Cartão', ['cartao']);
    if (res.tarifa) act.upd('empresas', idT, { tarifa: Math.round(res.tarifa * 100) });
    if (res.tarifaCartao) act.upd('empresas', idC, { tarifa: Math.round(res.tarifaCartao * 100) });
    for (const x of res.informado) { act.conferir(x.ini, idT, { informado: x.qtd }); if (x.cartao) act.conferir(x.ini, idC, { informado: x.cartao }); }
    setFeito({ tipo: 'total', n: res.informado.length });
  }

  function importarFenix() {
    setConfirma(null);
    const atuais = getState().ajustes.fixas || [];
    const nomes = new Set(res.fixas.map((f) => norm(f.nome)));
    const fixas = [...atuais.filter((f) => !nomes.has(norm(f.nome))), ...res.fixas.map((f) => ({ id: atuais.find((a) => norm(a.nome) === norm(f.nome))?.id || uid(), nome: f.nome.replace(/\s+/g, ' '), valor: f.valor }))];
    act.ajustes({ fixas, ...(res.impostoPct != null ? { impostoPct: res.impostoPct } : {}) });
    setFeito({ tipo: 'fenix', n: res.fixas.length });
  }

  /* conferência da planilha de controle: sistema × planilha, por motorista e quinzena */
  const conf = useMemo(() => {
    if (!feito || feito.tipo !== 'controle') return null;
    return feito.abas.map((a) => {
      const m = S.motoristas.find((x) => x.id === feito.ids[a.nome]);
      const blocos = a.blocos.filter((b) => b.soma || b.pago).map((b) => {
        const q = quinzena(b.ini);
        const sis = agregarPacotes(S, { ini: q.ini, fim: q.fim, motoristaId: m?.id }).total;
        const pagoSis = m ? acertoQuinzena(S, m, q).bruto / 100 : 0;
        return { q, soma: b.soma, sis, pago: b.pago, pagoSis, ok: sis === b.soma && Math.abs(pagoSis - b.pago) < 0.011 };
      });
      return { nome: a.nome, blocos };
    });
  }, [feito, S]);

  const sair = () => { fechar(); setConfirma(null); setRes(null); setAbas(null); setFeito(null); setErro(''); ultimo.current = null; };

  return (
    <Modal aberto={aberto} fechar={sair} titulo="Importar planilha do cliente" largo>
      <div className="stack">
        {!res && !feito && !confirma && (
          <>
            <p className="muted small">Traga qualquer planilha dele: a de <b>controle do mês</b> (ex.: NOV_2026.xlsx, uma aba por motorista), a <b>TOTAL_2026</b> (QTD. e CARTÃO) ou a <b>FENIX_2026</b> (fixas e imposto). O sistema reconhece qual é, puxa o que precisa e confere se bate.</p>
            <div className="drop" role="button" tabIndex={0} aria-busy={busy} onClick={() => inp.current.click()} onKeyDown={(e) => e.key === 'Enter' && inp.current.click()}>
              <Icon n="upload" size={26} /><p><b>{busy ? 'Lendo a planilha…' : 'Escolher a planilha (.xlsx)'}</b></p>
              <input ref={inp} type="file" accept=".xlsx,.xls" hidden onChange={(e) => { receber(e.target.files[0]); e.target.value = ''; }} />
            </div>
          </>
        )}
        {erro && <p className="down" role="alert">{erro}</p>}

        {res?.tipo === 'controle' && abas && !feito && !confirma && (
          <>
            <p><b>Planilha de controle</b> · {abas.length} aba(s) de motorista</p>
            <div className="tbl-wrap"><table className="tbl"><thead><tr><th /><th>Aba</th><th className="r">Lançamentos</th><th className="r">Pacotes</th><th className="r">Valor/pacote</th></tr></thead><tbody>
              {abas.map((a, i) => (
                <tr key={a.nome}><td><input type="checkbox" checked={a.usar} onChange={() => setAbas(abas.map((x, k) => (k === i ? { ...x, usar: !x.usar } : x)))} /></td>
                  <td><b>{a.nome}</b>{S.motoristas.some((m) => norm(m.nome) === norm(a.nome)) ? '' : <span className="tag warn" style={{ marginLeft: 8 }}>novo</span>}</td>
                  <td className="r">{a.lancamentos.length}</td><td className="r">{num(a.lancamentos.reduce((t, l) => t + l.qtd, 0))}</td><td className="r">{a.taxa ? brl(Math.round(a.taxa * 100)) : '—'}</td></tr>
              ))}
            </tbody></table></div>
            <p className="small muted">Motoristas e parceiros que ainda não existem serão cadastrados. Valor diferente por coluna (ex.: cartão a R$ 1,20) é guardado.</p>
            <div className="row acoes"><button className="btn ac" disabled={!abas.some((a) => a.usar)} onClick={pedirControle}><Icon n="check" size={18} /> Revisar e importar</button><button className="btn" onClick={() => { setRes(null); setAbas(null); }}>Voltar</button></div>
          </>
        )}

        {res?.tipo === 'total' && !feito && !confirma && (
          <>
            <p><b>Planilha da Total</b> · contagem informada por quinzena</p>
            <p className="small">Tarifa: <b>{res.tarifa ? brl(Math.round(res.tarifa * 100)) : '—'}</b> por pacote · <b>{res.tarifaCartao ? brl(Math.round(res.tarifaCartao * 100)) : '—'}</b> por cartão</p>
            <div className="tbl-wrap"><table className="tbl"><thead><tr><th>Quinzena</th><th>Mês</th><th className="r">QTD.</th><th className="r">CARTÃO</th></tr></thead><tbody>
              {res.informado.map((x) => <tr key={x.ini}><td>{dataBR(x.ini)}</td><td>{x.mes}</td><td className="r">{num(x.qtd)}</td><td className="r">{num(x.cartao)}</td></tr>)}
            </tbody></table></div>
            <p className="small muted">Isso vira o “informado pelo parceiro” na Conferência (Resultado) e ajusta o “recebe por pacote” de Total e Cartão.</p>
            <div className="row acoes"><button className="btn ac" onClick={() => setConfirma({ tipo: 'total' })}><Icon n="check" size={18} /> Importar</button><button className="btn" onClick={() => setRes(null)}>Voltar</button></div>
          </>
        )}

        {res?.tipo === 'fenix' && !feito && !confirma && (
          <>
            <p><b>Planilha FENIX</b> · despesas fixas (aba {res.mes}) e imposto</p>
            <div className="list">{res.fixas.map((f) => <div className="item" key={f.nome} style={{ padding: '6px 2px' }}><span>{f.nome}</span><b>{brl(f.valor)}</b></div>)}</div>
            <p className="small">Imposto sobre as entradas: <b>{res.impostoPct != null ? `${(res.impostoPct * 100).toLocaleString('pt-BR')}%` : 'não encontrado'}</b></p>
            <div className="row acoes"><button className="btn ac" disabled={!res.fixas.length && res.impostoPct == null} onClick={() => setConfirma({ tipo: 'fenix' })}><Icon n="check" size={18} /> Importar</button><button className="btn" onClick={() => setRes(null)}>Voltar</button></div>
          </>
        )}

        {confirma && !feito && (
          <div className="stack" role="alert">
            <p><b>Confirmar importação?</b></p>
            {confirma.tipo === 'controle' && (
              <>
                <p className="small">{confirma.n} aba(s) de motorista · {num(confirma.pacotes)} pacotes.</p>
                {(confirma.novosMot.length > 0 || confirma.novosEmp.length > 0) && <p className="small warn">Serão cadastrados{confirma.novosMot.length ? <> motorista(s): <b>{confirma.novosMot.join(', ')}</b></> : null}{confirma.novosMot.length && confirma.novosEmp.length ? ' e' : ''}{confirma.novosEmp.length ? <> parceiro(s): <b>{confirma.novosEmp.join(', ')}</b> (tarifa R$ 0,00 até você ajustar)</> : null}.</p>}
                <AvisoImpacto im={confirma.im} />
              </>
            )}
            {confirma.tipo === 'total' && <p className="small">Vai <b>substituir</b> o “informado pelo parceiro” das quinzenas listadas e a tarifa de Total e Cartão. Não há botão de desfazer.</p>}
            {confirma.tipo === 'fenix' && <p className="small">Vai <b>substituir</b> as despesas fixas de mesmo nome, incluir as novas e atualizar o imposto, se a planilha trouxer. Não há botão de desfazer.</p>}
            <div className="row">
              <button className="btn ac" onClick={confirma.tipo === 'controle' ? importarControle : confirma.tipo === 'total' ? importarTotal : importarFenix}><Icon n="check" size={18} /> Confirmar e importar</button>
              <button className="btn" onClick={() => setConfirma(null)}>Voltar</button>
            </div>
          </div>
        )}

        {feito?.tipo === 'controle' && conf && (
          <>
            <p><b>Importado:</b> {num(feito.total)} pacotes. Conferência com a planilha:</p>
            <div className="tbl-wrap"><table className="tbl"><thead><tr><th>Motorista</th><th>Quinzena</th><th className="r">Pacotes planilha</th><th className="r">Sistema</th><th className="r">Pago planilha</th><th className="r">Sistema</th><th /></tr></thead><tbody>
              {conf.flatMap((c) => c.blocos.map((b) => (
                <tr key={c.nome + b.q.ini}><td>{c.nome}</td><td className="small">{dataBR(b.q.ini).slice(0, 5)}–{dataBR(b.q.fim).slice(0, 5)}</td><td className="r">{num(b.soma)}</td><td className="r">{num(b.sis)}</td><td className="r">{brl(Math.round(b.pago * 100))}</td><td className="r">{brl(Math.round(b.pagoSis * 100))}</td><td>{b.ok ? <span className="up">✔ bate</span> : <span className="down">≠ diferença</span>}</td></tr>
              )))}
            </tbody></table></div>
            <div className="row acoes"><button className="btn" onClick={sair}>Fechar</button></div>
          </>
        )}
        {feito && feito.tipo !== 'controle' && (
          <><p className="up"><b>Pronto.</b> {feito.tipo === 'total' ? `${feito.n} quinzena(s) importada(s) para a conferência e tarifas atualizadas.` : `${feito.n} despesa(s) fixa(s) e o imposto foram importados.`}</p><div className="row acoes"><button className="btn" onClick={sair}>Fechar</button></div></>
        )}
      </div>
    </Modal>
  );
}

/* Apagar lançamentos da Contagem de um período (ex.: números de uma planilha importada por engano). */
function LimparPeriodo({ aberto, fechar }) {
  const S = useStore();
  const [r, setR] = useState({ ini: '', fim: '' });
  const reg = useMemo(() => (S.contagens || []).filter((c) => r.ini && r.fim && c.data >= r.ini && c.data <= r.fim), [S.contagens, r]);
  const pac = reg.reduce((t, c) => t + (c.qtd || 0), 0);
  const datas = (S.contagens || []).map((c) => c.data).sort();
  return (
    <Modal aberto={aberto} fechar={fechar} titulo="Limpar lançamentos">
      <div className="stack">
        <p className="muted small">Apaga os lançamentos da <b>Contagem</b> (saiu, entregues e ocorrências) do período escolhido. Não mexe em cargas, entradas nem em comissões já aprovadas. Não tem como desfazer.</p>
        {datas.length > 0 && <p className="small">Há lançamentos de <b>{dataBR(datas[0])}</b> a <b>{dataBR(datas[datas.length - 1])}</b> ({S.contagens.length} no total).</p>}
        <div className="row" style={{ gap: 12, flexWrap: 'wrap' }}>
          <label className="f">De<input className="inp" type="date" value={r.ini} onChange={(e) => setR({ ...r, ini: e.target.value })} /></label>
          <label className="f">Até<input className="inp" type="date" value={r.fim} onChange={(e) => setR({ ...r, fim: e.target.value })} /></label>
          {datas.length > 0 && <button className="btn sm" onClick={() => setR({ ini: datas[0], fim: datas[datas.length - 1] })}>Tudo</button>}
        </div>
        {r.ini && r.fim && <p className={reg.length ? 'warn' : 'muted'}>{reg.length ? <><b>{reg.length}</b> lançamento(s) · <b>{num(pac)}</b> pacotes entregues serão apagados.</> : 'Nenhum lançamento neste período.'}</p>}
        <div className="row acoes"><button className="btn danger" disabled={!reg.length} onClick={() => { if (window.confirm(`Apagar ${reg.length} lançamento(s) de ${dataBR(r.ini)} a ${dataBR(r.fim)}? Não tem como desfazer.`)) { act.limparPeriodo(r.ini, r.fim); fechar(); } }}>Apagar</button><button className="btn" onClick={fechar}>Cancelar</button></div>
      </div>
    </Modal>
  );
}

export function Ferramentas({ q, dia, ir }) {
  const [colar, setColar] = useState(false);
  const [imp, setImp] = useState(false);
  const [limp, setLimp] = useState(false);
  const S = useStore();
  return (
    <>
      <div className="row" style={{ flexWrap: 'wrap', gap: 8 }}>
        <button className="btn sm" onClick={() => setColar(true)}><Icon n="upload" size={16} /> Colar do Excel</button>
        <button className="btn sm" onClick={() => setImp(true)}><Icon n="upload" size={16} /> Importar planilha</button>
        <button className="btn sm" onClick={() => exportarControle(S, q.ini)}><Icon n="print" size={16} /> Exportar para Excel</button>
        {ir && <button className="btn sm" onClick={() => ir('relatorios')}><Icon n="print" size={16} /> Relatórios (PDF / Excel)</button>}
        <button className="btn sm danger" onClick={() => setLimp(true)}><Icon n="x" size={16} /> Limpar período</button>
      </div>
      <Colar aberto={colar} fechar={() => setColar(false)} dia={dia} />
      <ImportarPlanilha aberto={imp} fechar={() => setImp(false)} />
      <LimparPeriodo aberto={limp} fechar={() => setLimp(false)} />
    </>
  );
}
