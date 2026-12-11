-- Equipe (assistente, analista, operacional...): usuários com acesso só ao que o dono liberar, módulo por módulo.
-- Módulos: painel, contagem, entregas, motoristas, comissao, resultado, relatorios, caixa, veiculos, ajustes.
alter table public.perfis drop constraint if exists perfis_papel_check;
alter table public.perfis add constraint perfis_papel_check check (papel in ('dono','motorista','equipe'));
alter table public.perfis add column if not exists email text;
alter table public.perfis add column if not exists funcao text;                              -- rótulo: Assistente, Analista, Operacional...
alter table public.perfis add column if not exists permissoes jsonb not null default '{}';   -- { "contagem": "sim", "caixa": "sim", ... }
alter table public.perfis add column if not exists ativo boolean not null default true;

-- quem é da equipe (ativo)?
create or replace function public.eh_equipe() returns boolean
language sql stable security definer set search_path = public as $$
  select exists (select 1 from public.perfis where id = auth.uid() and papel = 'equipe' and ativo);
$$;
-- o usuário tem acesso a ALGUM destes módulos? ('*' = qualquer membro ativo da equipe). O dono sempre tem.
create or replace function public.pode_algum(ms text[]) returns boolean
language sql stable security definer set search_path = public as $$
  select exists (select 1 from public.perfis p where p.id = auth.uid() and (
    p.papel = 'dono'
    or (p.papel = 'equipe' and p.ativo and ('*' = any(ms) or exists (select 1 from unnest(ms) m where p.permissoes ->> m = 'sim')))
  ));
$$;
revoke all on function public.eh_equipe() from public, anon;
revoke all on function public.pode_algum(text[]) from public, anon;
grant execute on function public.eh_equipe() to authenticated;
grant execute on function public.pode_algum(text[]) to authenticated;

-- Regras por tabela: quem LÊ (qualquer destes módulos) e quem ESCREVE. São regras a mais: o dono continua com a "dono_total".
do $$
declare r record;
begin
  for r in select * from (values
    ('empresas',      array['*'],                                                                          array['ajustes']),
    ('motoristas',    array['*'],                                                                          array['ajustes']),
    ('ajustes',       array['*'],                                                                          array['ajustes']),
    ('contagens',     array['contagem','painel','entregas','motoristas','relatorios','comissao','resultado'], array['contagem']),
    ('entradas',      array['contagem','painel','entregas','relatorios','resultado'],                      array['contagem','entregas']),
    ('cobrancas',     array['contagem','painel','relatorios','resultado'],                                 array['contagem']),
    ('conferencias',  array['contagem','painel','relatorios','resultado'],                                 array['contagem','resultado']),
    ('relatos',       array['contagem','motoristas','relatorios'],                                         array['contagem','motoristas']),
    ('romaneios',     array['contagem','entregas','painel','relatorios'],                                  array['entregas','contagem']),
    ('paradas',       array['contagem','entregas','painel','relatorios'],                                  array['entregas','contagem']),
    ('notas',         array['motoristas','relatorios'],                                                    array['motoristas']),
    ('lancamentos',   array['caixa','resultado','painel','comissao','veiculos'],                           array['caixa','comissao','veiculos']),
    ('acertos',       array['comissao','resultado','painel'],                                              array['comissao']),
    ('veiculos',      array['veiculos','relatorios'],                                                      array['veiculos']),
    ('custos_veiculo',array['veiculos','relatorios'],                                                      array['veiculos'])
  ) as t(tab, leitura, escrita) loop
    execute format('drop policy if exists equipe_ler on public.%I', r.tab);
    execute format('create policy equipe_ler on public.%I for select to authenticated using ((select public.pode_algum(%L::text[])))', r.tab, r.leitura);
    execute format('drop policy if exists equipe_escrever on public.%I', r.tab);
    execute format('create policy equipe_escrever on public.%I for all to authenticated using ((select public.pode_algum(%L::text[]))) with check ((select public.pode_algum(%L::text[])))', r.tab, r.escrita, r.escrita);
  end loop;
end $$;

-- anexos das NFs (bucket privado): a equipe com o módulo "motoristas" vê e apaga
drop policy if exists notas_equipe_le on storage.objects;
create policy notas_equipe_le on storage.objects for select to authenticated using (bucket_id = 'notas' and (select public.pode_algum(array['motoristas','relatorios'])));
drop policy if exists notas_equipe_apaga on storage.objects;
create policy notas_equipe_apaga on storage.objects for delete to authenticated using (bucket_id = 'notas' and (select public.pode_algum(array['motoristas'])));
