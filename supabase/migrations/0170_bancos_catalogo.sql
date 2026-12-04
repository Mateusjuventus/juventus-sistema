-- Catálogo de bancos usado no campo "Banco" (Dados de Pagamento PF) do cadastro de Atleta — pedido
-- do Mateus em 03/12/2026, no mesmo dia em que o campo (até então texto livre) gerou divergência
-- ("Inter", "inter", "380", "Nu Pagamento" todos pro mesmo banco — ver a limpeza manual feita via
-- normalizar_pf_banco.sql mais cedo nesse dia). Mesmo padrão já usado em `staff_funcoes_catalogo`
-- (ver app/staff-operacional/funcoes) e no catálogo de itens de Estoque (`ESTOQUE_ITEM_NOVO_VALUE`):
-- um catálogo simples (id + nome) com cadastro inline de item novo direto no formulário que usa esse
-- catálogo, sem precisar de uma tela própria de gerenciamento (decisão do Mateus: só o cadastro
-- inline por agora).
--
-- `atletas.pf_banco` continua sendo texto solto (não virou chave estrangeira) — trocar o tipo da
-- coluna exigiria atualizar todo lugar que lê `pf_banco` como string (PDF da Relação Formação e
-- Profissional, exportações, ficha do atleta etc.) só pra resolver um problema de digitação, não de
-- modelagem. Este catálogo é só a fonte da lista do <select> e do cadastro de banco novo (ver
-- `resolveBancoNome` em app/atletas/actions.ts) — o valor salvo no atleta continua sendo o texto do
-- nome escolhido/cadastrado.
begin;

create table public.bancos_catalogo (
  id uuid primary key default gen_random_uuid(),
  nome text not null,
  created_at timestamptz not null default now(),
  unique (nome)
);

alter table public.bancos_catalogo enable row level security;

create policy "authenticated_full_access" on public.bancos_catalogo
  for all using (auth.role() = 'authenticated') with check (auth.role() = 'authenticated');

grant select, insert, update, delete on public.bancos_catalogo to authenticated;

-- Seed com os bancos já padronizados no sistema (ver normalizar_pf_banco.sql/
-- normalizar_pf_banco_caixa.sql/ajustar_nu_pagamentos.sql, rodados mais cedo no mesmo dia) — garante
-- que o <select> já abre populado com todo mundo que já aparece em algum cadastro, sem exigir que o
-- Mateus recadastre um por um.
insert into public.bancos_catalogo (nome) values
  ('001 - Banco do Brasil'),
  ('033 - Santander'),
  ('077 - Banco Inter'),
  ('104 - Caixa Econômica Federal'),
  ('237 - Bradesco'),
  ('260 - Nu Pagamentos'),
  ('336 - C6 Bank'),
  ('341 - Itaú'),
  ('380 - PicPay'),
  ('748 - Sicredi'),
  ('756 - Sicoob')
on conflict (nome) do nothing;

-- Reforço de segurança: cobre qualquer valor de pf_banco já cadastrado que não esteja na lista fixa
-- acima (ex.: um banco que apareceu depois da limpeza de hoje) — assim nenhum atleta existente fica
-- com um banco "órfão" fora do catálogo quando o campo virar <select>.
insert into public.bancos_catalogo (nome)
select distinct trim(pf_banco)
from public.atletas
where pf_banco is not null and trim(pf_banco) <> ''
on conflict (nome) do nothing;

notify pgrst, 'reload schema';

commit;

-- Conferência: lista o catálogo final.
select nome from public.bancos_catalogo order by nome;
