O estado do banco é o `supabase/schema.sql` (aplicado como migrations `schema_inicial_fenix`, `ajustes_contar_por` e `grants_authenticated` no projeto da Fenix).
Mudanças futuras: crie `NNN_descricao.sql` aqui e aplique no projeto; mantenha o schema.sql em dia.
- `006_contagens_saiu.sql`: coluna `saiu` e `qtd` opcional em `contagens` (baixa do dia: saiu × entregues) e `motivos` (por que ficou em base).
