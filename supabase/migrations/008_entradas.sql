-- Entrada de pacotes por empresa/parceiro (ex.: "Diálogo chegou com 1000 peças"). A baixa vem da Contagem:
-- o painel abate das entradas o que foi entregue ou encerrado e mostra quanto falta e onde está.
create table if not exists public.entradas (
  id uuid primary key default gen_random_uuid(),
  data date not null,
  empresa_id uuid not null references public.empresas(id) on delete cascade,
  qtd integer not null check (qtd > 0),
  obs text
);
create index if not exists entradas_data on public.entradas (data);
alter table public.entradas enable row level security;
drop policy if exists dono_total on public.entradas;
create policy dono_total on public.entradas for all to authenticated using ((select public.eh_dono())) with check ((select public.eh_dono()));
grant select, insert, update, delete on public.entradas to authenticated;
grant select, insert, update, delete on public.entradas to service_role;
