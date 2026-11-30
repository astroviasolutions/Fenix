// Cria/gerencia o login de um motorista. Só o DONO pode chamar. A service_role fica aqui (servidor), nunca no front.
import { createClient } from 'npm:@supabase/supabase-js@2';

const cors = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
};
const json = (o: unknown, status = 200) => new Response(JSON.stringify(o), { status, headers: { ...cors, 'Content-Type': 'application/json' } });

Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') return new Response('ok', { headers: cors });
  if (req.method !== 'POST') return json({ erro: 'método não permitido' }, 405);

  const url = Deno.env.get('SUPABASE_URL')!;
  const admin = createClient(url, Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!, { auth: { persistSession: false } });

  // quem chama? (token do usuário logado) e é dono?
  const token = (req.headers.get('Authorization') || '').replace(/^Bearer\s+/i, '');
  const { data: u } = await admin.auth.getUser(token);
  if (!u?.user) return json({ erro: 'não autenticado' }, 401);
  const { data: perfil } = await admin.from('perfis').select('papel').eq('id', u.user.id).maybeSingle();
  if (perfil?.papel !== 'dono') return json({ erro: 'somente o dono' }, 403);

  const b = await req.json().catch(() => ({}));
  const { acao, motoristaId } = b;
  const { data: mot } = await admin.from('motoristas').select('id,nome,user_id').eq('id', motoristaId).maybeSingle();
  if (!mot) return json({ erro: 'motorista não encontrado' }, 404);

  if (acao === 'criar') {
    const email = String(b.email || '').trim().toLowerCase();
    const senha = String(b.senha || '');
    if (!/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(email)) return json({ erro: 'e-mail inválido' }, 400);
    if (senha.length < 8) return json({ erro: 'a senha precisa ter ao menos 8 caracteres' }, 400);
    if (mot.user_id) return json({ erro: 'este motorista já tem login; use "trocar senha"' }, 409);
    const { data, error } = await admin.auth.admin.createUser({ email, password: senha, email_confirm: true });
    if (error) return json({ erro: error.message.includes('already') ? 'este e-mail já está em uso' : error.message }, 400);
    await admin.from('perfis').upsert({ id: data.user.id, papel: 'motorista', nome: mot.nome });
    const { error: e2 } = await admin.from('motoristas').update({ user_id: data.user.id }).eq('id', mot.id);
    if (e2) { await admin.auth.admin.deleteUser(data.user.id); return json({ erro: e2.message }, 500); }
    return json({ ok: true, email });
  }
  if (!mot.user_id) return json({ erro: 'este motorista ainda não tem login' }, 409);
  if (acao === 'senha') {
    const senha = String(b.senha || '');
    if (senha.length < 8) return json({ erro: 'a senha precisa ter ao menos 8 caracteres' }, 400);
    const { error } = await admin.auth.admin.updateUserById(mot.user_id, { password: senha });
    return error ? json({ erro: error.message }, 400) : json({ ok: true });
  }
  if (acao === 'remover') {
    const { error } = await admin.auth.admin.deleteUser(mot.user_id);   // user_id vira null (on delete set null)
    return error ? json({ erro: error.message }, 400) : json({ ok: true });
  }
  if (acao === 'consultar') {
    const { data } = await admin.auth.admin.getUserById(mot.user_id);
    return json({ ok: true, email: data?.user?.email || null });
  }
  return json({ erro: 'ação desconhecida' }, 400);
});
