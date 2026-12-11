import { useEffect, useState } from 'react';
import { equipeAtualizar, equipeListar, usuariosEquipe } from '../auth.js';
import { temServidor } from '../auth.js';
import { Icon } from '../ui.jsx';

/* Módulos do sistema que o dono libera ou bloqueia para cada pessoa da equipe. 💰 = mostra valores em R$ da empresa. */
export const MODULOS = [
  ['painel', 'Painel e Dashboard', true, 'faturamento, margem, o que cada cliente paga'],
  ['contagem', 'Contagem', false, 'lançar entradas, saídas, baixas e confronto'],
  ['entregas', 'Entregas', false, 'pacotes na base, com motoristas, tratar ocorrências'],
  ['motoristas', 'Motoristas', false, 'notas fiscais, anexos e confronto com o motorista'],
  ['comissao', 'Comissão', true, 'acerto e valores dos motoristas'],
  ['resultado', 'Resultado do mês', true, 'entradas, saídas e sobra'],
  ['relatorios', 'Relatórios', false, 'PDF e Excel (alguns trazem valores)'],
  ['caixa', 'Caixa', true, 'entradas, saídas, previsão'],
  ['veiculos', 'Veículos', true, 'custos por placa (saem do Caixa)'],
  ['ajustes', 'Ajustes', true, 'parceiros, tarifas, motoristas, valores'],
];
export const FUNCOES = {
  Assistente: ['contagem', 'entregas', 'motoristas', 'relatorios'],
  Analista: ['painel', 'contagem', 'entregas', 'motoristas', 'relatorios', 'resultado', 'veiculos'],
  Operacional: ['contagem', 'entregas', 'motoristas', 'veiculos'],
  Financeiro: ['painel', 'comissao', 'resultado', 'caixa', 'relatorios', 'veiculos'],
  Personalizado: [],
};
const comoMapa = (lista) => Object.fromEntries(lista.map((m) => [m, 'sim']));

function Modulos({ valor, onChange }) {
  return (
    <div className="stack" style={{ gap: 6 }}>
      {MODULOS.map(([id, nome, fin, desc]) => (
        <label key={id} className="row" style={{ gap: 10, alignItems: 'flex-start' }}>
          <input type="checkbox" checked={valor[id] === 'sim'} onChange={(e) => onChange({ ...valor, [id]: e.target.checked ? 'sim' : undefined })} style={{ width: 18, height: 18, accentColor: 'var(--ac)', marginTop: 2 }} />
          <span className="small"><b>{nome}</b>{fin ? ' 💰' : ''} <span className="muted">· {desc}</span></span>
        </label>
      ))}
    </div>
  );
}

/* Equipe e acessos: o dono cria o usuário, escolhe a função (modelo) e marca o que ele pode ou não acessar. */
export default function Equipe() {
  const [lista, setLista] = useState(null);
  const [erro, setErro] = useState('');
  const [msg, setMsg] = useState('');
  const [busy, setBusy] = useState(false);
  const [novo, setNovo] = useState(false);
  const [f, setF] = useState({ nome: '', email: '', senha: '', funcao: 'Assistente', permissoes: comoMapa(FUNCOES.Assistente) });
  const [senhaDe, setSenhaDe] = useState({ id: '', senha: '' });
  const carregar = async () => { try { setLista(await equipeListar()); setErro(''); } catch (e) { setErro(e.message); setLista([]); } };
  useEffect(() => { if (temServidor) carregar(); }, []);

  if (!temServidor) return <div className="card"><h2>Equipe e acessos</h2><p className="muted small">Disponível no sistema publicado (com o servidor ligado). Aqui você cria os usuários de assistente, analista, operacional e escolhe o que cada um acessa.</p></div>;

  const trocarFuncao = (funcao) => setF({ ...f, funcao, permissoes: comoMapa(FUNCOES[funcao] || []) });
  const criar = async () => {
    setBusy(true); setMsg('');
    try { await usuariosEquipe('criar', { nome: f.nome, email: f.email, senha: f.senha, funcao: f.funcao === 'Personalizado' ? '' : f.funcao, permissoes: f.permissoes }); setMsg('Usuário criado. Passe o e-mail e a senha para a pessoa.'); setNovo(false); setF({ nome: '', email: '', senha: '', funcao: 'Assistente', permissoes: comoMapa(FUNCOES.Assistente) }); await carregar(); }
    catch (e) { setMsg(e.message); }
    setBusy(false);
  };
  const salvarPerm = async (u, permissoes) => { setLista((l) => l.map((x) => (x.id === u.id ? { ...x, permissoes } : x))); try { await equipeAtualizar(u.id, { permissoes: Object.fromEntries(Object.entries(permissoes).filter(([, v]) => v === 'sim')) }); setMsg('Acessos atualizados.'); } catch (e) { setMsg(e.message); carregar(); } };
  const alternar = async (u) => { try { await equipeAtualizar(u.id, { ativo: !u.ativo }); await carregar(); } catch (e) { setMsg(e.message); } };
  const trocarSenha = async () => { setBusy(true); try { await usuariosEquipe('senha', { userId: senhaDe.id, senha: senhaDe.senha }); setMsg('Senha trocada.'); setSenhaDe({ id: '', senha: '' }); } catch (e) { setMsg(e.message); } setBusy(false); };
  const remover = async (u) => { if (!window.confirm(`Remover o usuário ${u.nome || u.email}? Ele perde o acesso ao sistema. Não tem como desfazer.`)) return; try { await usuariosEquipe('remover', { userId: u.id }); setMsg('Usuário removido.'); await carregar(); } catch (e) { setMsg(e.message); } };

  return (
    <div className="card">
      <div className="row between" style={{ gap: 10, flexWrap: 'wrap' }}>
        <h2 style={{ margin: 0 }}>Equipe e acessos</h2>
        <button className="btn ac" onClick={() => setNovo(!novo)}><Icon n="plus" size={18} /> Novo usuário</button>
      </div>
      <p className="sub">Crie o acesso de assistentes, analistas, operacional e outros, e marque o que cada um pode ver. Módulos com 💰 mostram valores da empresa. O dono sempre vê tudo.</p>
      {erro && <p className="warn small" role="alert">{erro}</p>}
      {msg && <p className="small muted" role="status">{msg}</p>}

      {novo && (
        <div className="card" style={{ padding: 14, marginBottom: 12 }}>
          <div className="row" style={{ gap: 12, flexWrap: 'wrap' }}>
            <label className="f" style={{ flex: '1 1 180px' }}>Nome<input className="inp" value={f.nome} onChange={(e) => setF({ ...f, nome: e.target.value })} /></label>
            <label className="f" style={{ flex: '1 1 220px' }}>E-mail (login)<input className="inp" type="email" value={f.email} onChange={(e) => setF({ ...f, email: e.target.value })} autoComplete="off" /></label>
            <label className="f" style={{ flex: '1 1 160px' }}>Senha (mín. 8)<input className="inp" type="text" value={f.senha} onChange={(e) => setF({ ...f, senha: e.target.value })} autoComplete="new-password" /></label>
            <label className="f" style={{ flex: '1 1 160px' }}>Função (modelo de acesso)<select className="sel" value={f.funcao} onChange={(e) => trocarFuncao(e.target.value)}>{Object.keys(FUNCOES).map((x) => <option key={x}>{x}</option>)}</select></label>
          </div>
          <p className="small muted" style={{ margin: '10px 0 6px' }}>O modelo só preenche as caixas; você pode marcar ou desmarcar o que quiser.</p>
          <Modulos valor={f.permissoes} onChange={(p) => setF({ ...f, permissoes: p })} />
          <div className="row" style={{ marginTop: 12 }}><button className="btn ac" disabled={busy || !f.email || f.senha.length < 8 || !Object.values(f.permissoes).some((v) => v === 'sim')} onClick={criar}>Criar usuário</button><button className="btn" onClick={() => setNovo(false)}>Cancelar</button></div>
        </div>
      )}

      {lista === null ? <p className="muted">Carregando…</p> : lista.length === 0 ? <p className="muted">Nenhum usuário da equipe ainda.</p> : (
        <div className="list">
          {lista.map((u) => (
            <details key={u.id} className="item" style={{ display: 'block' }}>
              <summary style={{ cursor: 'pointer' }}><b>{u.nome || u.email}</b> <span className="muted small">· {u.email}{u.funcao ? ` · ${u.funcao}` : ''}</span> <span className={`tag ${u.ativo ? 'ok' : 'warn'}`}>{u.ativo ? 'Ativo' : 'Desativado'}</span></summary>
              <div style={{ padding: '10px 2px' }}>
                <Modulos valor={u.permissoes || {}} onChange={(p) => salvarPerm(u, p)} />
                <div className="row" style={{ gap: 8, flexWrap: 'wrap', marginTop: 12, alignItems: 'flex-end' }}>
                  <button className="btn sm" onClick={() => alternar(u)}>{u.ativo ? 'Desativar acesso' : 'Reativar acesso'}</button>
                  <label className="f" style={{ flex: '1 1 170px' }}>Nova senha<input className="inp" type="text" value={senhaDe.id === u.id ? senhaDe.senha : ''} onChange={(e) => setSenhaDe({ id: u.id, senha: e.target.value })} autoComplete="new-password" /></label>
                  <button className="btn sm ac" disabled={busy || senhaDe.id !== u.id || senhaDe.senha.length < 8} onClick={trocarSenha}>Trocar senha</button>
                  <button className="btn sm danger" onClick={() => remover(u)}>Remover usuário</button>
                </div>
              </div>
            </details>
          ))}
        </div>
      )}
    </div>
  );
}
