-- Cada motorista pode ver o PRÓPRIO acerto (valor a receber) no login dele, se o dono ligar em Ajustes.
-- Nunca devolve tarifa de parceiro, receita, margem, caixa nem valores de outros motoristas.
alter table public.motoristas add column if not exists mostrar_acerto boolean not null default false;

-- os dados básicos do motorista deixam de trazer o valor por pacote (só vai pela função abaixo, e só se estiver liberado)
create or replace function public.motorista_meus_dados() returns jsonb
language plpgsql stable security definer set search_path = public as $$
declare mid uuid;
begin
  select id into mid from public.motoristas where user_id = auth.uid() and ativo;
  if mid is null then return jsonb_build_object('erro','motorista_nao_vinculado'); end if;
  return jsonb_build_object(
    'motorista', (select to_jsonb(m) - 'user_id' - 'valor' - 'por_parceiro' from public.motoristas m where m.id = mid),
    'paradas', coalesce((
      select jsonb_agg(jsonb_build_object('id',p.id,'endereco',p.endereco,'bairro',p.bairro,'cidade',p.cidade,
                                          'cliente',p.cliente,'pacotes',p.pacotes,'status',p.status,'baixa_em',p.baixa_em,'bipados',p.bipados))
      from public.paradas p
      where p.motorista_id = mid and (p.status = 'pendente' or p.baixa_em::date = current_date)
    ), '[]'::jsonb));
end $$;

-- O que o motorista precisa para ver o acerto dele: as taxas DELE e os descontos/aprovação das quinzenas do período.
create or replace function public.motorista_meu_acerto(p_ini date, p_fim date) returns jsonb
language plpgsql stable security definer set search_path = public as $$
declare m public.motoristas%rowtype;
begin
  select * into m from public.motoristas where user_id = auth.uid() and ativo;
  if m.id is null then return jsonb_build_object('erro','motorista_nao_vinculado'); end if;
  if not m.mostrar_acerto then return jsonb_build_object('mostrar', false); end if;
  return jsonb_build_object(
    'mostrar', true,
    'motorista', jsonb_build_object('tipo', m.tipo, 'valor', m.valor, 'por_parceiro', coalesce(m.por_parceiro, '{}'::jsonb)),
    'valor_padrao', coalesce((select valor_padrao from public.ajustes where id = 1), 0),
    'acertos', coalesce((select jsonb_agg(jsonb_build_object('ini', a.ini, 'fim', a.fim, 'descontos', a.descontos, 'aprovado_em', a.aprovado_em))
                         from public.acertos a where a.motorista_id = m.id and a.ini between (p_ini - 20) and p_fim), '[]'::jsonb));
end $$;

revoke all on function public.motorista_meu_acerto(date, date) from public, anon;
grant execute on function public.motorista_meu_acerto(date, date) to authenticated;
