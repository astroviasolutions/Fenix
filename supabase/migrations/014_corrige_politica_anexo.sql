-- Corrige o envio do anexo da NF: "new row violates row-level security policy".
-- A regra de envio consultava a tabela motoristas, mas o motorista não pode ler essa tabela (RLS). A checagem passa a ser feita por uma função segura.
create or replace function public.eh_motorista() returns boolean
language sql stable security definer set search_path = public as $$
  select exists (select 1 from public.motoristas where user_id = auth.uid() and ativo)
$$;
revoke all on function public.eh_motorista() from public, anon;
grant execute on function public.eh_motorista() to authenticated;

drop policy if exists notas_motorista_envia on storage.objects;
create policy notas_motorista_envia on storage.objects for insert to authenticated
  with check (bucket_id = 'notas' and (storage.foldername(name))[1] = (select auth.uid())::text and (select public.eh_motorista()));
