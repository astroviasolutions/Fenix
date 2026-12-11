/*
  Autenticação. Sem as variáveis VITE_SUPABASE_* o sistema roda em modo demonstração
  (sem senha, dados só neste navegador). Com elas, usa o Supabase Auth de verdade.
*/
const URL_SB = import.meta.env.VITE_SUPABASE_URL;
const CHAVE_SB = import.meta.env.VITE_SUPABASE_PUBLISHABLE_KEY;
export const temServidor = Boolean(URL_SB && CHAVE_SB);
/* Demonstração (sem senha) só em desenvolvimento ou se VITE_ALLOW_DEMO=1 (preview de venda).
   Em produção, sem as variáveis do Supabase o app NÃO abre: mostra "não configurado". */
export const modoDemo = !temServidor && (import.meta.env.DEV || import.meta.env.VITE_ALLOW_DEMO === '1');

let cliente;
export async function sb() {
  if (!temServidor) throw new Error('Supabase não configurado');
  if (!cliente) {
    const { createClient } = await import('@supabase/supabase-js');
    cliente = createClient(URL_SB, CHAVE_SB, { auth: { persistSession: true, autoRefreshToken: true } });
  }
  return cliente;
}

/* papel do usuário logado; motorista também traz o id do cadastro dele (pela função, sem ler tabelas) */
async function montarSessao(c, user) {
  const { data: perfil, error } = await c.from('perfis').select('papel,nome,permissoes,ativo').eq('id', user.id).maybeSingle();
  if (error || !perfil) return null;
  if (perfil.papel === 'equipe') return perfil.ativo === false ? null : { papel: 'equipe', email: user.email, nome: perfil.nome, permissoes: perfil.permissoes || {} };
  if (perfil.papel !== 'motorista') return { papel: perfil.papel, email: user.email };
  const { data } = await c.rpc('motorista_meus_dados');
  if (!data || data.erro) return null;       // login sem motorista vinculado: sem acesso
  return { papel: 'motorista', email: user.email, motoristaId: data.motorista.id };
}

export async function entrar(email, senha) {
  const c = await sb();
  const { data, error } = await c.auth.signInWithPassword({ email, password: senha });
  if (error) throw new Error(error.message === 'Invalid login credentials' ? 'E-mail ou senha incorretos.' : error.message);
  const s = await montarSessao(c, data.user);
  if (!s) { await c.auth.signOut(); throw new Error('Este usuário ainda não tem acesso liberado. Fale com a Fenix.'); }
  return s;
}

export async function sessaoAtual() {
  if (!temServidor) return null;
  const c = await sb();
  const { data } = await c.auth.getSession();
  if (!data.session) return null;
  const s = await montarSessao(c, data.session.user);
  if (!s) await c.auth.signOut();
  return s;
}

/* Criação/gestão de logins de motorista: SÓ pela Edge Function (a service_role fica no servidor). */
export async function loginMotorista(acao, dados) {
  const c = await sb();
  const { data, error } = await c.functions.invoke('motorista-login', { body: { acao, ...dados } });
  if (error) { let m = error.message; try { m = (await error.context.json()).erro || m; } catch { /* sem corpo */ } throw new Error(m); }
  return data;
}

/* Equipe (assistente, analista, operacional...): criar/trocar senha/remover só pela Edge Function; lista e permissões pelo próprio dono. */
export async function usuariosEquipe(acao, dados) {
  const c = await sb();
  const { data, error } = await c.functions.invoke('usuarios', { body: { acao, ...dados } });
  if (error) { let m = error.message; try { m = (await error.context.json()).erro || m; } catch { /* sem corpo */ } throw new Error(m); }
  return data;
}
export async function equipeListar() {
  const c = await sb();
  const { data, error } = await c.from('perfis').select('id,nome,email,funcao,permissoes,ativo').eq('papel', 'equipe').order('nome');
  if (error) throw new Error(error.message);
  return data || [];
}
export async function equipeAtualizar(id, patch) {
  const c = await sb();
  const { error } = await c.from('perfis').update(patch).eq('id', id);
  if (error) throw new Error(error.message);
}

export async function sair() {
  if (temServidor) { const c = await sb(); await c.auth.signOut(); }
}
