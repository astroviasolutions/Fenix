-- Ocorrências do que ficou em base (substitui o uso da coluna `motivos` da 006, que fica sem uso).
-- [{ id, motivo, qtd, codigo, obs, status: 'aberto'|'reentrega'|'encerrado', destino, tratadoEm }]
alter table public.contagens add column if not exists ocorrencias jsonb;

-- Módulo de cargas (romaneios, entregas por parada, bipagem no celular): desligado por padrão; o dono liga em Ajustes quando quiser.
alter table public.ajustes add column if not exists usa_cargas boolean not null default false;
