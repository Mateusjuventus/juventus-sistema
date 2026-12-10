import { AppShell } from "@/components/app-shell";
import { createClient } from "@/lib/supabase/server";
import { getSignedPhotoUrl } from "@/lib/supabase/storage";
import type { AtletaCardDados } from "@/components/atletas/atleta-card";
import type { AtletaRow } from "@/lib/supabase/types";
import { AssistenciaSocialListagem } from "./assistencia-social-listagem";

export type AssistenciaSocialAtletaItem = AtletaCardDados & { href: string; categoria: string };

/**
 * Listagem de atletas da Base pro módulo Assistência Social — ver docs/superpowers/specs/
 * 2026-10-05-assistencia-social-e-demandas-design.md, Parte 1. Mesmo padrão visual/restrição de
 * dados da Fisioterapia (`app/departamento-medico/fisioterapia/page.tsx`): cards com dados básicos
 * (foto, nome, apelido, nascimento, posição), sem CPF nem contrato — aqui também sem `classificacao`
 * (G1/G2/G3 é avaliação técnica, não social) e sem indicador de "em tratamento" (não existe aqui).
 *
 * Desde 10/12/2026 (pedido do Mateus: "liberar... os dados tipo de atletas dispensados, inativos,
 * que não aparecem hoje") a busca deixou de filtrar por `ativo` — TODOS os atletas da Base vêm pro
 * cliente, e é a `AssistenciaSocialListagem` quem decide esconder dispensados/inativos por padrão
 * (um filtro separado, ligado/desligado — "cada um no card da sua categoria", não um grupo à parte).
 */
export default async function AssistenciaSocialListagemPage() {
  const supabase = createClient();

  const { data: atletasData } = await supabase
    .from("atletas")
    .select("*")
    .neq("categoria", "profissional")
    .order("nome_completo", { ascending: true });

  const atletas = (atletasData ?? []) as AtletaRow[];
  const fotoUrls = await Promise.all(atletas.map((a) => getSignedPhotoUrl(supabase, a.foto_path)));

  const itens: AssistenciaSocialAtletaItem[] = atletas.map((atleta, i) => ({
    id: atleta.id,
    nome: atleta.nome_completo,
    apelido: atleta.apelido,
    cpf: null,
    fotoUrl: fotoUrls[i],
    dataNascimento: atleta.data_nascimento,
    dataFimContrato: null,
    tipoContrato: null,
    posicao: atleta.posicao,
    numeroCamisa: atleta.numero_camisa,
    dispensado: atleta.status === "dispensado",
    ativo: atleta.ativo,
    categoria: atleta.categoria,
    href: `/base/assistencia-social/${atleta.id}`,
  }));

  return (
    <AppShell departamento="futebol_base" largura="total" breadcrumb="Assistência Social">
      <p className="mt-1 text-center text-sm text-neutral-500">
        Clique num atleta pra ver o histórico de atendimentos e registrar um novo.
      </p>

      <div className="mt-6">
        <AssistenciaSocialListagem atletas={itens} />
      </div>
    </AppShell>
  );
}
