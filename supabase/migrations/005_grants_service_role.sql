-- A Edge Function (backup, motorista-login) usa a service_role: ela precisa de GRANT nas tabelas (ignora o RLS, mas não o GRANT).
grant select, insert, update, delete on all tables in schema public to service_role;
grant usage on schema public to service_role;
alter default privileges in schema public grant select, insert, update, delete on tables to service_role;
