O estado do banco é o `supabase/schema.sql` (aplicado como migrations `schema_inicial_fenix`, `ajustes_contar_por` e `grants_authenticated` no projeto da Fenix).
Mudanças futuras: crie `NNN_descricao.sql` aqui e aplique no projeto; mantenha o schema.sql em dia.
- `006_contagens_saiu.sql`: coluna `saiu` e `qtd` opcional em `contagens` (baixa do dia: saiu × entregues) e `motivos` (por que ficou em base).
- `007_tratar_motivos_e_modulo_cargas.sql`: `contagens.ocorrencias` (o que ficou em base, com motivo, código do pacote, anotação e destino) e `ajustes.usa_cargas` (módulo de cargas desligado por padrão).
- `008_entradas.sql`: tabela `entradas` (pacotes que chegaram de cada empresa), com RLS só do dono.
- `009_custos_veiculos.sql`: `veiculos.ativo/modelo/obs` e tabela `custos_veiculo` (custos por placa, geram saída no Caixa).
- `010_cobranca_por_tipo.sql`: `empresas.modalidades` e tabela `cobrancas` (parceiro com regras de cobrança diferentes, ex.: TX Log).
- `011_contagens_modais.sql`: `contagens.modais` (distribuição e baixa por tipo de cobrança do parceiro).
- `012_portal_motorista_notas.sql`: tabela `notas` (NF do motorista) e funções `motorista_extrato`, `motorista_nf_add/status/del` (sem dados financeiros).
- `013_anexo_nf.sql`: coluna `notas.arquivo`, bucket privado `notas` com regras por pasta e `motorista_nf_add` com anexo.
- `014_corrige_politica_anexo.sql`: função `eh_motorista()` e regra de envio do anexo (corrige erro de RLS no upload).
- `015_acerto_no_portal.sql`: `motoristas.mostrar_acerto` e `motorista_meu_acerto` (o motorista vê só o próprio acerto, se liberado); os dados básicos do motorista deixam de trazer o valor por pacote.
- `016_relatos_motorista.sql`: tabela `relatos` e `motorista_relato_set` (o motorista lança os números dele para o confronto com a Contagem) e extrato com os relatos.
- `017_equipe_permissoes.sql`: papel `equipe` com permissões por módulo (`perfis.permissoes`), funções `eh_equipe`/`pode_algum` e regras de acesso por tabela.
