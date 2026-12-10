-- Autoria de cada atendimento da Assistência Social — pedido do Mateus em 10/12/2026: a assinatura
-- única do Parecer Social (uma por atleta, nunca se repete quando novos atendimentos são lançados)
-- não faz sentido pra um documento que cresce com o tempo; em vez de assinatura, cada atendimento
-- passa a guardar quem o registrou. Mesmo padrão já usado em `atleta_anotacoes`/`atleta_contratos`
-- (`criado_por_nome`): retrato de quem criou, capturado na hora (não um vínculo vivo com `perfis`),
-- pra continuar legível mesmo se o perfil for removido depois.
alter table public.assistencia_social_atendimentos
  add column if not exists criado_por_nome text;

notify pgrst, 'reload schema';
