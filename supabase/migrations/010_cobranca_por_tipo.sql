-- Parceiro com regras de cobrança diferentes (ex.: TX Log): cada tipo de pagamento tem sua regra.
--   modalidades = [{ id, nome, porNf (centavos por nota), porPacote (centavos por pacote), pct (0..1 sobre a base informada) }]
--   null = cobra a tarifa fixa por pacote de sempre.
alter table public.empresas add column if not exists modalidades jsonb;

-- O que o parceiro mandou de cada tipo, por dia: nº de notas, de pacotes e o valor-base (frete / valor) em centavos.
create table if not exists public.cobrancas (
  id uuid primary key default gen_random_uuid(),
  data date not null,
  empresa_id uuid not null references public.empresas(id) on delete cascade,
  modalidade text not null,
  nfs integer not null default 0,
  qtd integer not null default 0,
  base integer not null default 0,
  obs text,
  unique (data, empresa_id, modalidade)
);
create index if not exists cobrancas_data on public.cobrancas (data);
alter table public.cobrancas enable row level security;
drop policy if exists dono_total on public.cobrancas;
create policy dono_total on public.cobrancas for all to authenticated using ((select public.eh_dono())) with check ((select public.eh_dono()));
grant select, insert, update, delete on public.cobrancas to authenticated;
grant select, insert, update, delete on public.cobrancas to service_role;
