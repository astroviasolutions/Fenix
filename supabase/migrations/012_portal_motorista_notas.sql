-- Portal do motorista: ele sobe as notas fiscais (NF), vê o extrato das cargas e o que entregou/falta de cada parceiro.
-- NADA financeiro: nenhuma função devolve tarifa, valor por pacote, comissão ou dados da empresa.

create table if not exists public.notas (
  id uuid primary key default gen_random_uuid(),
  data date not null default current_date,
  motorista_id uuid not null references public.motoristas(id) on delete cascade,
  empresa_id uuid references public.empresas(id) on delete set null,
  numero text not null,
  volumes integer not null default 1 check (volumes >= 0),
  status text not null default 'pendente' check (status in ('pendente','entregue')),
  obs text,
  entregue_em timestamptz,
  criado_em timestamptz not null default now()
);
create index if not exists notas_data on public.notas (data);
create index if not exists notas_motorista on public.notas (motorista_id, data);
alter table public.notas enable row level security;
drop policy if exists dono_total on public.notas;
create policy dono_total on public.notas for all to authenticated using ((select public.eh_dono())) with check ((select public.eh_dono()));
grant select, insert, update, delete on public.notas to authenticated;
grant select, insert, update, delete on public.notas to service_role;

-- Extrato do motorista no período: o que saiu / entregou por dia e parceiro, as NFs e a lista de parceiros (só nomes e tipos).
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
    'parceiros', coalesce((
      select jsonb_agg(jsonb_build_object('id', e.id, 'nome', e.nome,
        'tipos', coalesce((select jsonb_agg(jsonb_build_object('id', m->>'id', 'nome', m->>'nome')) from jsonb_array_elements(coalesce(e.modalidades,'[]'::jsonb)) m), '[]'::jsonb)))
      from public.empresas e), '[]'::jsonb),
    'notas', coalesce((
      select jsonb_agg(jsonb_build_object('id', n.id, 'data', n.data, 'empresa_id', n.empresa_id, 'numero', n.numero, 'volumes', n.volumes, 'status', n.status, 'obs', n.obs) order by n.data desc, n.criado_em desc)
      from public.notas n where n.motorista_id = mid and n.data between p_ini and p_fim), '[]'::jsonb));
end $$;

create or replace function public.motorista_nf_add(p_empresa uuid, p_numero text, p_volumes integer, p_obs text default null, p_data date default current_date) returns uuid
language plpgsql security definer set search_path = public as $$
declare mid uuid; novo uuid;
begin
  select id into mid from public.motoristas where user_id = auth.uid() and ativo;
  if mid is null then raise exception 'motorista_nao_vinculado'; end if;
  if coalesce(trim(p_numero), '') = '' then raise exception 'numero_obrigatorio'; end if;
  insert into public.notas (data, motorista_id, empresa_id, numero, volumes, obs) values (p_data, mid, p_empresa, trim(p_numero), greatest(coalesce(p_volumes, 1), 0), p_obs) returning id into novo;
  return novo;
end $$;

create or replace function public.motorista_nf_status(p_id uuid, p_status text) returns void
language plpgsql security definer set search_path = public as $$
declare mid uuid;
begin
  select id into mid from public.motoristas where user_id = auth.uid() and ativo;
  if mid is null then raise exception 'motorista_nao_vinculado'; end if;
  if p_status not in ('pendente','entregue') then raise exception 'status_invalido'; end if;
  update public.notas set status = p_status, entregue_em = case when p_status = 'entregue' then now() else null end where id = p_id and motorista_id = mid;
end $$;

create or replace function public.motorista_nf_del(p_id uuid) returns void
language plpgsql security definer set search_path = public as $$
declare mid uuid;
begin
  select id into mid from public.motoristas where user_id = auth.uid() and ativo;
  if mid is null then raise exception 'motorista_nao_vinculado'; end if;
  delete from public.notas where id = p_id and motorista_id = mid and status = 'pendente';
end $$;

revoke all on function public.motorista_extrato(date, date) from public, anon;
revoke all on function public.motorista_nf_add(uuid, text, integer, text, date) from public, anon;
revoke all on function public.motorista_nf_status(uuid, text) from public, anon;
revoke all on function public.motorista_nf_del(uuid) from public, anon;
grant execute on function public.motorista_extrato(date, date) to authenticated;
grant execute on function public.motorista_nf_add(uuid, text, integer, text, date) to authenticated;
grant execute on function public.motorista_nf_status(uuid, text) to authenticated;
grant execute on function public.motorista_nf_del(uuid) to authenticated;
