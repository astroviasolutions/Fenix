-- Distribuição e baixa por tipo (modalidade) de um parceiro com regras diferentes:
-- { "<id do tipo>": { saiu: n, qtd: n } }. Os totais saiu/qtd da linha passam a ser a soma dos tipos.
alter table public.contagens add column if not exists modais jsonb;
