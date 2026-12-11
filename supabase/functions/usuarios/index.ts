// Cria e gerencia usuários da EQUIPE (assistente, analista, operacional...). Só o DONO pode chamar.
// A service_role fica aqui (servidor), nunca no navegador.
import { createClient } from 'npm:@supabase/supabase-js@2';

const cors = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
};
const json = (o: unknown, status = 200) => new Response(JSON.stringify(o), { status, headers: { ...cors, 'Content-Type': 'application/json' } });
const MODULOS = ['painel', 'contagem', 'entregas', 'motoristas', 'comissao', 'resultado', 'relatorios', 'caixa', 'veiculos', 'ajustes'];

Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') return new Response('ok', { headers: cors });
  if (req.method !== 'POST') return json({ erro: 'método não permitido' }, 405);

  const admin = createClient(Deno.env.get('SUPABASE_URL')!, Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!, { auth: { persistSession: false } });
  const token = (req.headers.get('Authorization') || '').replace(/^Bearer\s+/i, '');
  const { data: u } = await admin.auth.getUser(token);
  if (!u?.user) return json({ erro: 'não autenticado' }, 401);
  const { data: quem } = await admin.from('perfis').select('papel').eq('id', u.user.id).maybeSingle();
  if (quem?.papel !== 'dono') return json({ erro: 'somente o dono' }, 403);

  const b = await req.json().catch(() => ({}));
  const acao = b.acao;

  if (acao === 'criar') {
    const email = String(b.email || '').trim().toLowerCase();
    const senha = String(b.senha || '');
    const nome = String(b.nome || '').trim() || email.split('@')[0];
    if (!/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(email)) return json({ erro: 'e-mail inválido' }, 400);
    if (senha.length < 8) return json({ erro: 'a senha precisa ter ao menos 8 caracteres' }, 400);
    const permissoes: Record<string, string> = {};
    for (const m of MODULOS) if (b.permissoes?.[m] === 'sim') permissoes[m] = 'sim';
    const { data, error } = await admin.auth.admin.createUser({ email, password: senha, email_confirm: true });
    if (error) return json({ erro: error.message.includes('already') ? 'este e-mail já está em uso' : error.message }, 400);
    const { error: e2 } = await admin.from('perfis').upsert({ id: data.user.id, papel: 'equipe', nome, email, funcao: String(b.funcao || '').trim() || null, permissoes, ativo: true });
    if (e2) { await admin.auth.admin.deleteUser(data.user.id); return json({ erro: e2.message }, 500); }
    return json({ ok: true, id: data.user.id });
  }

  // as demais ações mexem num usuário que PRECISA ser da equipe (nunca no dono nem em motorista)
  const { data: alvo } = await admin.from('perfis').select('id,papel').eq('id', String(b.userId || '')).maybeSingle();
  if (!alvo || alvo.papel !== 'equipe') return json({ erro: 'usuário da equipe não encontrado' }, 404);

  if (acao === 'senha') {
    const senha = String(b.senha || '');
    if (senha.length < 8) return json({ erro: 'a senha precisa ter ao menos 8 caracteres' }, 400);
    const { error } = await admin.auth.admin.updateUserById(alvo.id, { password: senha });
    return error ? json({ erro: error.message }, 400) : json({ ok: true });
  }
  if (acao === 'remover') {
    const { error } = await admin.auth.admin.deleteUser(alvo.id);   // o perfil sai junto (on delete cascade)
    return error ? json({ erro: error.message }, 400) : json({ ok: true });
  }
  return json({ erro: 'ação desconhecida' }, 400);
});
