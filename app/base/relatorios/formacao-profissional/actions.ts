"use server";

import { revalidatePath } from "next/cache";
import { createClient } from "@/lib/supabase/server";
import { isMaster } from "@/lib/auth/role";
import { nomeDaContaAtual } from "@/lib/auth/perfis";

const CAMINHO = "/base/relatorios/formacao-profissional";

/**
 * Cria (ou substitui — upsert por `atleta_id`, a tabela só permite uma exceção ativa por atleta) uma
 * exceção manual da Relação de Atletas (Formação e Profissional) — ver docs/superpowers/specs/
 * 2026-11-26-relacao-formacao-profissional-design.md. "incluir" traz pra relação alguém que o
 * critério automático não pegaria; "excluir" tira alguém que o critério automático pegaria. Só
 * master (checagem sempre no servidor, nunca só esconder o botão no client).
 */
export async function criarExcecao(formData: FormData): Promise<void> {
  const supabase = createClient();
  if (!(await isMaster(supabase))) return;

  const atletaId = String(formData.get("atletaId") ?? "");
  const tipo = String(formData.get("tipo") ?? "");
  if (!atletaId || (tipo !== "incluir" && tipo !== "excluir")) return;

  // 03/12/2026 — antes usava `createAdminClient()` (chave service_role) aqui, o que viola a própria
  // regra documentada em `lib/supabase/admin.ts` ("só estes três usos", e este não é um deles). A
  // política de RLS da tabela já libera qualquer usuário autenticado a gravar (`authenticated_full_
  // access`), então o cliente normal (sessão do usuário logado) é suficiente — sem precisar ignorar
  // RLS. Trocado ao investigar o relato do Mateus de que "Remover da relação"/"Incluir" não
  // pareciam fazer nada (clicava e a lista de Exceções ativas continuava vazia).
  const { error } = await supabase.from("atleta_relacao_formacao_profissional_excecoes").upsert(
    {
      atleta_id: atletaId,
      tipo,
      criado_por_nome: await nomeDaContaAtual(supabase),
    },
    { onConflict: "atleta_id" },
  );
  if (error) {
    // eslint-disable-next-line no-console
    console.error("criarExcecao: falha ao gravar exceção", error);
    throw new Error(`Não foi possível salvar a exceção: ${error.message}`);
  }
  revalidatePath(CAMINHO);
}

/** Remove a exceção do atleta (se existir) — volta ao comportamento 100% automático pra ele. Só
 * master. */
export async function removerExcecao(formData: FormData): Promise<void> {
  const supabase = createClient();
  if (!(await isMaster(supabase))) return;

  const atletaId = String(formData.get("atletaId") ?? "");
  if (!atletaId) return;

  // Mesma troca de `createAdminClient()` pro cliente normal explicada em `criarExcecao` acima.
  const { error } = await supabase
    .from("atleta_relacao_formacao_profissional_excecoes")
    .delete()
    .eq("atleta_id", atletaId);
  if (error) {
    // eslint-disable-next-line no-console
    console.error("removerExcecao: falha ao remover exceção", error);
    throw new Error(`Não foi possível remover a exceção: ${error.message}`);
  }
  revalidatePath(CAMINHO);
}
