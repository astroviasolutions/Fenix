-- Anexo da NF (foto ou PDF) no portal do motorista.
-- Arquivos ficam num bucket PRIVADO "notas", dentro da pasta do próprio usuário (<id do login>/arquivo.ext).
-- O motorista só enxerga/envia na pasta dele; o dono vê todas.

alter table public.notas add column if not exists arquivo text;

create or replace function public.eh_motorista() returns boolean
language sql stable security definer set search_path = public as $$
  select exists (select 1 from public.motoristas where user_id = auth.uid() and ativo)
$$;
revoke all on function public.eh_motorista() from public, anon;
grant execute on function public.eh_motorista() to authenticated;

insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('notas', 'notas', false, 8388608, array['image/jpeg','image/png','image/webp','application/pdf'])
on conflict (id) do update set public = false, file_size_limit = 8388608, allowed_mime_types = array['image/jpeg','image/png','image/webp','application/pdf'];

drop policy if exists notas_motorista_envia on storage.objects;
create policy notas_motorista_envia on storage.objects for insert to authenticated
  with check (bucket_id = 'notas' and (storage.foldername(name))[1] = (select auth.uid())::text and (select public.eh_motorista()));

drop policy if exists notas_le on storage.objects;
create policy notas_le on storage.objects for select to authenticated
  using (bucket_id = 'notas' and ((storage.foldername(name))[1] = (select auth.uid())::text or (select public.eh_dono())));

drop policy if exists notas_apaga on storage.objects;
create policy notas_apaga on storage.objects for delete to authenticated
  using (bucket_id = 'notas' and ((storage.foldername(name))[1] = (select auth.uid())::text or (select public.eh_dono())));

-- extrato passa a trazer o caminho do anexo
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
      select jsonb_agg(jsonb_build_object('id', n.id, 'data', n.data, 'empresa_id', n.empresa_id, 'numero', n.numero, 'volumes', n.volumes, 'status', n.status, 'obs', n.obs, 'arquivo', n.arquivo) order by n.data desc, n.criado_em desc)
      from public.notas n where n.motorista_id = mid and n.data between p_ini and p_fim), '[]'::jsonb));
end $$;

-- envio da NF com anexo opcional (o caminho precisa estar na pasta do próprio usuário)
drop function if exists public.motorista_nf_add(uuid, text, integer, text, date);
create or replace function public.motorista_nf_add(p_empresa uuid, p_numero text, p_volumes integer, p_obs text default null, p_data date default current_date, p_arquivo text default null) returns uuid
language plpgsql security definer set search_path = public as $$
declare mid uuid; novo uuid;
begin
  select id into mid from public.motoristas where user_id = auth.uid() and ativo;
  if mid is null then raise exception 'motorista_nao_vinculado'; end if;
  if coalesce(trim(p_numero), '') = '' then raise exception 'numero_obrigatorio'; end if;
  if p_arquivo is not null and p_arquivo not like (auth.uid()::text || '/%') then raise exception 'arquivo_invalido'; end if;
  insert into public.notas (data, motorista_id, empresa_id, numero, volumes, obs, arquivo) values (p_data, mid, p_empresa, trim(p_numero), greatest(coalesce(p_volumes, 1), 0), p_obs, p_arquivo) returning id into novo;
  return novo;
end $$;

revoke all on function public.motorista_nf_add(uuid, text, integer, text, date, text) from public, anon;
grant execute on function public.motorista_nf_add(uuid, text, integer, text, date, text) to authenticated;
