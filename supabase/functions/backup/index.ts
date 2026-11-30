// Backup diário: devolve TODAS as tabelas em JSON. Quem chama é o Google Apps Script da conta da Fenix.
// Sem JWT: protegido pela chave que fica em privado.backup_config (conferida no banco, nunca exposta pela API).
import { createClient } from 'npm:@supabase/supabase-js@2';

const TABELAS = ['empresas', 'motoristas', 'romaneios', 'paradas', 'lancamentos', 'acertos', 'veiculos', 'contagens', 'conferencias', 'ajustes', 'perfis'];

Deno.serve(async (req) => {
  const recebido = (req.headers.get('Authorization') || '').replace(/^Bearer\s+/i, '');
  const admin = createClient(Deno.env.get('SUPABASE_URL')!, Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!, { auth: { persistSession: false } });
  if (recebido.length < 32) return new Response('não autorizado', { status: 401 });
  const { data: ok } = await admin.rpc('backup_chave_confere', { p: recebido });
  if (ok !== true) return new Response('não autorizado', { status: 401 });

  const out: Record<string, unknown[]> = {};
  for (const t of TABELAS) {
    const linhas: unknown[] = [];
    for (let de = 0; ; de += 1000) {
      const { data, error } = await admin.from(t).select('*').range(de, de + 999);
      if (error) return new Response(`erro em ${t}: ${error.message}`, { status: 500 });
      linhas.push(...data);
      if (data.length < 1000) break;
    }
    out[t] = linhas;
  }
  return new Response(JSON.stringify({ gerado_em: new Date().toISOString(), versao: 1, tabelas: out }), {
    headers: { 'Content-Type': 'application/json; charset=utf-8' },
  });
});
