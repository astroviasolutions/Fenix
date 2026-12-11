import { lazy, Suspense, useEffect, useRef, useState } from 'react';
import { sair, sessaoAtual, temServidor } from './auth.js';
import Login from './Login.jsx';
import { encerrarNuvem, iniciarNuvem, useStore, useSync } from './store.js';
import { hoje } from './lib.js';
import { logoRedonda, useTema } from './theme.js';
import { definirNav } from './nav.js';
import { lembretes, useVisto } from './lembretes.js';
import { Icon } from './ui.jsx';

const Painel = lazy(() => import('./views/Painel.jsx'));
const Romaneio = lazy(() => import('./views/Romaneio.jsx'));
const Contagem = lazy(() => import('./views/Contagem.jsx'));
const Resultado = lazy(() => import('./views/Resultado.jsx'));
const Entregas = lazy(() => import('./views/Entregas.jsx'));
const Veiculos = lazy(() => import('./views/Veiculos.jsx'));
const PortalMotorista = lazy(() => import('./views/PortalMotorista.jsx'));
const Relatorios = lazy(() => import('./views/Relatorios.jsx'));
const Motoristas = lazy(() => import('./views/Motoristas.jsx'));
const Pacotes = lazy(() => import('./views/Pacotes.jsx'));
const Motorista = lazy(() => import('./views/Motorista.jsx'));
const Comissao = lazy(() => import('./views/Comissao.jsx'));
const Caixa = lazy(() => import('./views/Caixa.jsx'));
const Rastreador = lazy(() => import('./views/Rastreador.jsx'));
const Ajustes = lazy(() => import('./views/Ajustes.jsx'));

const NAV = [
  ['painel', 'Painel', 'Visão geral em gráficos: evolução, quem mais entregou e faturou, clientes e motoristas', 'home', Painel],
  ['contagem', 'Contagem', 'Onde tudo é lançado: pacotes que saíram, entregues e o que ficou em base', 'grid', Contagem],
  ['entregas', 'Entregas', 'Onde estão os pacotes: na base, com os motoristas, e o que fazer com cada um', 'box', Pacotes],
  ['motoristas', 'Motoristas', 'Notas fiscais enviadas, anexos, extrato e conferência de cada motorista', 'truck', Motoristas],
  ['comissao', 'Comissão', 'Acerto quinzenal dos motoristas, com vales e descontos', 'percent', Comissao],
  ['resultado', 'Resultado', 'Entradas, saídas e sobra de cada quinzena', 'chart', Resultado],
  ['relatorios', 'Relatórios', 'PDF e Excel: extrato do motorista, entregas por cliente, base, fechamento, custos e notas', 'print', Relatorios],
  ['caixa', 'Caixa', 'Entradas, saídas e previsão', 'wallet', Caixa],
  ['veiculos', 'Veículos', 'Custos por placa: abastecimento, pneu, manutenção. Saem do Caixa sozinhos', 'truck', Veiculos],
  ['ajustes', 'Ajustes', 'Motoristas, parceiros, fixas e impostos', 'sliders', Ajustes],
  /* módulo de cargas: desligado por padrão (Ajustes) */
  ['romaneio', 'Cargas', 'Suba o romaneio do parceiro (PDF ou Excel) para ter endereços e entregas por parada', 'upload', Romaneio],
  ['paradas', 'Paradas', 'Todas as paradas das cargas importadas e o que já foi baixado', 'box', Entregas],
  ['motorista', 'Motorista', 'Como o motorista vê e dá baixa no celular', 'scan', Motorista],
  ['rastreador', 'Rastreador', 'Veículos e integração com rastreamento', 'pin', Rastreador],
];
const OPCIONAIS = new Set(['romaneio', 'paradas', 'motorista', 'rastreador']);   // só aparecem com o módulo de cargas ligado em Ajustes
/* aba do menu → módulo de permissão (as abas do módulo de cargas e o rastreador seguem a permissão de Entregas e Veículos) */
const MODULO_DE = { romaneio: 'entregas', paradas: 'entregas', motorista: 'motoristas', rastreador: 'veiculos' };
const K_SESSAO = 'fenix_sessao';
const K_ABA = 'fenix_aba';
const K_MENU = 'fenix_menu';

/* se a carga dos dados passar de 15 s, mostra o que fazer em vez de ficar parado em silêncio */
function Carregando2({ saiu }) {
  const [lento, setLento] = useState(false);
  useEffect(() => { const t = setTimeout(() => setLento(true), 15000); return () => clearTimeout(t); }, []);
  return (
    <div className="empty" role="status">Carregando os dados…
      {lento && <><br /><span className="small">Está demorando mais que o normal. Confira a internet e tente de novo.</span><br /><button className="btn" onClick={() => location.reload()}>Tentar de novo</button> <button className="btn" onClick={saiu}>Sair</button></>}
    </div>
  );
}

export default function App() {
  const [tema, alternar] = useTema();
  const S = useStore();
  const sync = useSync();
  const visto = useVisto();
  const [sessao, setSessao] = useState(undefined);
  const [pronto, setPronto] = useState(!temServidor);
  const [erroNuvem, setErroNuvem] = useState('');
  const [aba, setAba] = useState(() => { try { return localStorage.getItem(K_ABA) || 'contagem'; } catch { return 'painel'; } });

  useEffect(() => {
    (async () => {
      if (temServidor) return setSessao(await sessaoAtual());
      try { setSessao(JSON.parse(sessionStorage.getItem(K_SESSAO)) || null); } catch { setSessao(null); }
    })();
  }, []);
  /* na nuvem: carrega os dados (ou só os do motorista) assim que há sessão */
  useEffect(() => {
    if (!temServidor || !sessao) return undefined;
    let vivo = true; setPronto(false); setErroNuvem('');
    iniciarNuvem(sessao.papel).then(() => vivo && setPronto(true)).catch((e) => vivo && setErroNuvem(e.message || 'Não foi possível carregar os dados.'));
    return () => { vivo = false; };
  }, [sessao]);
  const [menuAberto, setMenuAberto] = useState(() => { try { return localStorage.getItem(K_MENU) === '1'; } catch { return false; } });
  useEffect(() => { try { localStorage.setItem(K_MENU, menuAberto ? '1' : '0'); } catch { /* sem storage */ } }, [menuAberto]);
  /* aviso do navegador quando chega NF nova (só se o dono ligou, e com o sistema aberto) */
  const novasNF = (S.notas || []).filter((n) => n.criadoEm && n.criadoEm > visto).length;
  const anteriorNF = useRef(novasNF);
  useEffect(() => {
    if (sessao?.papel === 'dono' && novasNF > anteriorNF.current && typeof Notification !== 'undefined' && Notification.permission === 'granted') {
      let ligado = false; try { ligado = localStorage.getItem('fenix_aviso_nf') === '1'; } catch { /* sem storage */ }
      if (ligado) { try { new Notification('Fenix · nova nota fiscal', { body: `${novasNF} nota(s) nova(s) dos motoristas.` }); } catch { /* sem permissão */ } }
    }
    anteriorNF.current = novasNF;
  }, [novasNF, sessao]);
  useEffect(() => { try { localStorage.setItem(K_ABA, aba); } catch { /* sem storage */ } }, [aba]);

  /* brilho que segue o mouse nos cartões */
  useEffect(() => {
    const f = (e) => {
      const c = e.target.closest?.('.card'); if (!c) return;
      const r = c.getBoundingClientRect();
      c.style.setProperty('--mx', `${e.clientX - r.left}px`); c.style.setProperty('--my', `${e.clientY - r.top}px`);
    };
    document.addEventListener('pointermove', f, { passive: true });
    return () => document.removeEventListener('pointermove', f);
  }, []);

  const entrou = (s) => { if (!temServidor) sessionStorage.setItem(K_SESSAO, JSON.stringify(s)); setSessao(s); };
  const saiu = async () => { encerrarNuvem(); await sair(); sessionStorage.removeItem(K_SESSAO); setSessao(null); };

  if (sessao === undefined) return null;
  if (!sessao) return <Login tema={tema} onEntrar={entrou} />;
  if (erroNuvem) return <div className="empty" role="alert">{erroNuvem}<br /><button className="btn" onClick={saiu}>Sair</button></div>;
  if (!pronto) return <Carregando2 saiu={saiu} />;

  const Toggle = (
    <button className="btn icon" onClick={alternar} aria-label={tema === 'escuro' ? 'Usar tema claro' : 'Usar tema escuro'} title="Tema">
      <Icon n={tema === 'escuro' ? 'sun' : 'moon'} size={20} />
    </button>
  );
  const Status = <span className="pill" role="status"><b />{!temServidor ? 'Demonstração · salvo neste navegador' : sync.erro ? 'Erro ao salvar' : sync.pendentes ? 'Salvando…' : 'Salvo na nuvem'}</span>;
  const Aviso = sync.erro ? <div className="demo-strip" role="alert" style={{ background: 'var(--bad, #b3261e)' }}>{sync.erro}</div> : null;
  const Carregando = <div className="empty">Carregando…</div>;

  /* motorista: só a tela do celular */
  if (sessao.papel === 'motorista') {
    return (
      <main className="main" style={{ marginLeft: 0 }}>
        <div className="row between" style={{ marginBottom: 16 }}>
          <img src={logoRedonda(tema)} alt="Fenix Logística" width="52" height="52" style={{ borderRadius: '50%' }} />
          <div className="row">{Toggle}<button className="btn icon" onClick={saiu} aria-label="Sair"><Icon n="logout" size={20} /></button></div>
        </div>
 {Aviso}
        <Suspense fallback={Carregando}><PortalMotorista motoristaId={sessao.motoristaId} /></Suspense>
      </main>
    );
  }

  const usaCargas = !!S.ajustes.usaCargas;
  const lem = lembretes(S, hoje(), visto);
  const contagem = { painel: lem.length, entregas: lem.filter((x) => x.aba === 'entregas').length, motoristas: lem.filter((x) => x.aba === 'motoristas').length, comissao: lem.filter((x) => x.aba === 'comissao').length };
  const perm = sessao.papel === 'equipe' ? sessao.permissoes || {} : null;   // equipe: só o que o dono liberou
  const menu = NAV.filter((n) => (usaCargas || !OPCIONAIS.has(n[0])) && (!perm || perm[MODULO_DE[n[0]] || n[0]] === 'sim'));
  if (!menu.length) return <div className="empty" role="alert">Seu acesso ainda não tem nenhum módulo liberado. Fale com o administrador.<br /><button className="btn" onClick={saiu}>Sair</button></div>;
  const [, titulo, sub, , Tela] = menu.find((n) => n[0] === aba) || menu[0];
  return (
    <>
      <nav className={`rail${menuAberto ? ' open' : ''}`} aria-label="Menu principal">
        <img className="logo" src={logoRedonda(tema)} alt="Fenix Logística" />
        <button className="toggle" onClick={() => setMenuAberto((v) => !v)} title={menuAberto ? 'Recolher legendas' : 'Mostrar legendas'} aria-label={menuAberto ? 'Recolher legendas do menu' : 'Mostrar legendas do menu'} aria-expanded={menuAberto}>
          <Icon n="menu" /><span className="lbl">Recolher</span>
        </button>
        {menu.map(([id, nome, , icone]) => (
          <button key={id} className={aba === id ? 'on' : ''} onClick={() => setAba(id)} title={nome} aria-label={nome} aria-current={aba === id ? 'page' : undefined}>
            <Icon n={icone} /><span className="lbl">{nome}</span>{contagem[id] > 0 && <span className="badge" aria-label={`${contagem[id]} lembrete(s)`}>{contagem[id]}</span>}
          </button>
        ))}
        <span className="sp" />
        <button onClick={saiu} title="Sair" aria-label="Sair"><Icon n="logout" /><span className="lbl">Sair</span></button>
      </nav>
      <main className={`main${menuAberto ? ' menu-aberto' : ''}`}>
        {Aviso}
        {S.demo && <div className="demo-strip">DADOS FICTÍCIOS DE DEMONSTRAÇÃO · NADA AQUI É OPERAÇÃO REAL</div>}
        <header className="head">
          <div><h1>{titulo}</h1><p>{sub}</p></div>
          <div className="tools">{Status}{Toggle}</div>
        </header>
        <Suspense fallback={Carregando}><Tela ir={(id, ex) => { definirNav(ex); setAba(id); }} /></Suspense>
      </main>
    </>
  );
}
