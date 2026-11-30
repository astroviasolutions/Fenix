// Backup diário: devolve TODAS as tabelas em JSON. Quem chama é o Google Apps Script da conta da Fenix,
// que guarda o arquivo no Google Drive. Protegido por um segredo (BACKUP_TOKEN), sem JWT.
import { createClient } from 'npm:@supabase/supabase-js@2';

const TABELAS = ['empresas', 'motoristas', 'romaneios', 'paradas', 'lancamentos', 'acertos', 'veiculos', 'contagens', 'conferencias', 'ajustes', 'perfis'];

function igual(a: string, b: string) {              // comparação em tempo constante
  if (a.length !== b.length) return false;
  let r = 0; for (let i = 0; i < a.length; i++) r |= a.charCodeAt(i) ^ b.charCodeAt(i);
  return r === 0;
}

Deno.serve(async (req) => {
  const esperado = Deno.env.get('BACKUP_TOKEN') || '';
  const recebido = (req.headers.get('Authorization') || '').replace(/^Bearer\s+/i, '');
  if (esperado.length < 32 || !igual(recebido, esperado)) return new Response('não autorizado', { status: 401 });

  const admin = createClient(Deno.env.get('SUPABASE_URL')!, Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!, { auth: { persistSession: false } });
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
