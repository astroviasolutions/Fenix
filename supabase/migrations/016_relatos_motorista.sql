-- Confronto: o motorista lança os PRÓPRIOS números do dia (saiu / entregues, por parceiro e por tipo) no login dele.
-- O dono vê os dois lados (o que ele lançou na Contagem × o que o motorista lançou) e as diferenças; o motorista vê o que o dono lançou.

create table if not exists public.relatos (
  id uuid primary key default gen_random_uuid(),
  data date not null,
  motorista_id uuid not null references public.motoristas(id) on delete cascade,
  empresa_id uuid not null references public.empresas(id) on delete cascade,
  saiu integer,
  qtd integer,
  modais jsonb,                       -- { tipoId: { saiu, qtd } } quando o parceiro tem tipos de pagamento
  atualizado_em timestamptz not null default now(),
  unique (data, motorista_id, empresa_id)
);
create index if not exists relatos_data on public.relatos (data);
alter table public.relatos enable row level security;
drop policy if exists dono_total on public.relatos;
create policy dono_total on public.relatos for all to authenticated using ((select public.eh_dono())) with check ((select public.eh_dono()));
grant select, insert, update, delete on public.relatos to authenticated;
grant select, insert, update, delete on public.relatos to service_role;

-- O motorista grava o relato dele pela função (nunca direto na tabela). Vale para os últimos 45 dias; tudo vazio apaga.
create or replace function public.motorista_relato_set(p_data date, p_empresa uuid, p_saiu integer, p_qtd integer, p_modais jsonb default null) returns void
language plpgsql security definer set search_path = public as $$
declare mid uuid;
begin
  select id into mid from public.motoristas where user_id = auth.uid() and ativo;
  if mid is null then raise exception 'motorista_nao_vinculado'; end if;
  if p_data < current_date - 45 or p_data > current_date + 1 then raise exception 'data_fora_do_periodo'; end if;
  if coalesce(p_saiu, 0) = 0 and coalesce(p_qtd, 0) = 0 and (p_modais is null or p_modais = '{}'::jsonb) then
    delete from public.relatos where data = p_data and motorista_id = mid and empresa_id = p_empresa;
  else
    insert into public.relatos (data, motorista_id, empresa_id, saiu, qtd, modais, atualizado_em)
    values (p_data, mid, p_empresa, greatest(p_saiu, 0), greatest(p_qtd, 0), p_modais, now())
    on conflict (data, motorista_id, empresa_id) do update set saiu = excluded.saiu, qtd = excluded.qtd, modais = excluded.modais, atualizado_em = now();
  end if;
end $$;
revoke all on function public.motorista_relato_set(date, uuid, integer, integer, jsonb) from public, anon;
grant execute on function public.motorista_relato_set(date, uuid, integer, integer, jsonb) to authenticated;

-- o extrato do motorista passa a trazer também os relatos dele
create or replace function public.motorista_extrato(p_ini date, p_fim date) returns jsonb
language plpgsql stable security definer set search_path = public as $$
declare mid uuid;
begin
  select id into mid from public.motoristas where user_id = auth.uid() and ativo;
  if mid is null then return jsonb_build_object('erro','motorista_nao_vinculado'); end if;
  return jsonb_build_object(
    'linhas', coalesce((
      select jsonb_agg(jsonb_build_object('data', c.data, 'empresa_id', c.empresa_id, 'saiu', c.saiu, 'qtd', c.qtd, 'modais', c.modais) order by c.data)
      from public.contagens c where c.motorista_id = mid and c.data between p_ini and p_fim), '[]'::jsonb),
    'relatos', coalesce((
      select jsonb_agg(jsonb_build_object('data', r.data, 'empresa_id', r.empresa_id, 'saiu', r.saiu, 'qtd', r.qtd, 'modais', r.modais) order by r.data)
      from public.relatos r where r.motorista_id = mid and r.data between p_ini and p_fim), '[]'::jsonb),
    'parceiros', coalesce((
      select jsonb_agg(jsonb_build_object('id', e.id, 'nome', e.nome,
        'tipos', coalesce((select jsonb_agg(jsonb_build_object('id', m->>'id', 'nome', m->>'nome')) from jsonb_array_elements(coalesce(e.modalidades,'[]'::jsonb)) m), '[]'::jsonb)))
      from public.empresas e), '[]'::jsonb),
    'notas', coalesce((
      select jsonb_agg(jsonb_build_object('id', n.id, 'data', n.data, 'empresa_id', n.empresa_id, 'numero', n.numero, 'volumes', n.volumes, 'status', n.status, 'obs', n.obs, 'arquivo', n.arquivo) order by n.data desc, n.criado_em desc)
      from public.notas n where n.motorista_id = mid and n.data between p_ini and p_fim), '[]'::jsonb));
end $$;
