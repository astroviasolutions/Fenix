-- Veículos: ativar/desativar e custos por placa (abastecimento, pneu, manutenção...).
-- Cada custo gera uma saída no Caixa (lancamento_id) e abate da carteira.
alter table public.veiculos add column if not exists ativo boolean not null default true;
alter table public.veiculos add column if not exists modelo text;
alter table public.veiculos add column if not exists obs text;

create table if not exists public.custos_veiculo (
  id uuid primary key default gen_random_uuid(),
  veiculo_id uuid not null references public.veiculos(id) on delete cascade,
  data date not null,
  tipo text not null,                    -- abastecimento, pneu, manutencao, oleo, pecas, lavagem, seguro, ipva, multa, pedagio, outros
  descricao text,
  valor integer not null check (valor > 0),   -- centavos
  litros numeric,                        -- abastecimento
  km integer,                            -- odômetro (opcional)
  lancamento_id uuid references public.lancamentos(id) on delete set null
);
create index if not exists custos_veiculo_data on public.custos_veiculo (data);
create index if not exists custos_veiculo_veiculo on public.custos_veiculo (veiculo_id);
alter table public.custos_veiculo enable row level security;
drop policy if exists dono_total on public.custos_veiculo;
create policy dono_total on public.custos_veiculo for all to authenticated using ((select public.eh_dono())) with check ((select public.eh_dono()));
grant select, insert, update, delete on public.custos_veiculo to authenticated;
grant select, insert, update, delete on public.custos_veiculo to service_role;
