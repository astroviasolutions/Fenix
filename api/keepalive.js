// Mantém o projeto Supabase (plano gratuito) ativo: uma consulta por dia. Rodado pelo cron da Vercel.
// Só usa a chave publicável (pública); a consulta bate no banco e o RLS devolve vazio.
export default async function handler(req, res) {
  const url = process.env.VITE_SUPABASE_URL, key = process.env.VITE_SUPABASE_PUBLISHABLE_KEY;
  if (!url || !key) return res.status(500).json({ ok: false, erro: 'sem variáveis' });
  try {
    const r = await fetch(`${url}/rest/v1/empresas?select=id&limit=1`, { headers: { apikey: key, Authorization: `Bearer ${key}` } });
    return res.status(r.ok ? 200 : 502).json({ ok: r.ok, status: r.status, em: new Date().toISOString() });
  } catch (e) { return res.status(502).json({ ok: false }); }
}
