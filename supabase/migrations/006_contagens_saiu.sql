-- Baixa do dia: quantos pacotes SAÍRAM com o motorista (carga) × quantos já foram ENTREGUES (qtd).
-- Aditiva e compatível com a versão anterior do app: coluna nova opcional; qtd passa a aceitar vazio
-- (carga lançada, nenhuma entrega ainda).
alter table public.contagens add column if not exists saiu integer;
alter table public.contagens alter column qtd drop not null;
-- Motivo do que ficou em base (não entregue): { avaria: n, devolucao: n, endereco: n, ausente: n, outro: n }
alter table public.contagens add column if not exists motivos jsonb;
