create schema if not exists privado;
revoke all on schema privado from public, anon, authenticated;
create table privado.backup_config (chave text primary key default replace(gen_random_uuid()::text || gen_random_uuid()::text, '-', ''));
alter table privado.backup_config enable row level security;
revoke all on privado.backup_config from public, anon, authenticated;
insert into privado.backup_config default values;
create or replace function public.backup_chave_confere(p text) returns boolean
language sql stable security definer set search_path = '' as $$ select exists (select 1 from privado.backup_config where chave = p); $$;
revoke all on function public.backup_chave_confere(text) from public, anon, authenticated;
grant execute on function public.backup_chave_confere(text) to service_role;
