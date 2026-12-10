import Link from "next/link";
import { notFound } from "next/navigation";
import { AppShell } from "@/components/app-shell";
import { createClient } from "@/lib/supabase/server";
import type { AtletaRow } from "@/lib/supabase/types";

/**
 * Tela de configuração do Parecer Social em PDF — pedido do Mateus em 10/12/2026: "na hora de gerar
 * o relatório dele, preciso decidir quais dados quero que apareça". Formulário simples (`method=
 * "GET"`, sem server action — é só um download) que manda a seleção pra `./pdf` via query string
 * (`secoes=...` repetido, um por checkbox marcado); `target="_blank"` mantém o mesmo comportamento
 * de sempre (abre o PDF numa aba nova, sem sair da ficha).
 *
 * Todas as seções vêm marcadas por padrão — inclusive "Atendimentos" (pedido explícito do Mateus
 * pra não esquecer disso aqui), que antes era o único conteúdo do PDF e continua sendo o mais
 * importante.
 */
export default async function ConfigurarParecerSocialPage({ params }: { params: { id: string } }) {
  const supabase = createClient();
  const { data } = await supabase.from("atletas").select("id, nome_completo").eq("id", params.id).maybeSingle();
  if (!data) notFound();
  const atleta = data as Pick<AtletaRow, "id" | "nome_completo">;

  return (
    <AppShell departamento="futebol_base" breadcrumb="Gerar Parecer Social">
      <Link href={`/base/assistencia-social/${atleta.id}`} className="text-sm font-medium text-grena hover:underline">
        ← Voltar pra ficha
      </Link>

      <div className="card mt-4 p-5">
        <h1 className="text-sm font-bold uppercase tracking-wide text-grena">Gerar Parecer Social em PDF</h1>
        <p className="mt-1 text-sm text-neutral-500">
          {atleta.nome_completo} — escolha quais dados devem aparecer no PDF.
        </p>

        <form action={`/base/assistencia-social/${atleta.id}/parecer/pdf`} target="_blank" className="mt-4 space-y-3">
          {/* Atendimentos não é um checkbox — pedido explícito do Mateus pra não esquecer disso no
              relatório ("e não esquecer dos atendimentos no relatório"), então sempre entra. */}
          <input type="hidden" name="secoes" value="atendimentos" />
          <p className="flex items-start gap-2 text-sm text-neutral-700">
            <span className="mt-0.5 flex h-4 w-4 shrink-0 items-center justify-center rounded border border-grena bg-grena text-[10px] font-bold text-white">
              ✓
            </span>
            <span>
              Atendimentos
              <span className="block text-xs text-neutral-400">
                Sempre incluído — histórico completo, com data, anotações e quem atendeu.
              </span>
            </span>
          </p>

          <label className="flex items-start gap-2 text-sm text-neutral-700">
            <input
              type="checkbox"
              name="secoes"
              value="dados_pessoais"
              defaultChecked
              className="mt-0.5 h-4 w-4 rounded border-neutral-300 text-grena focus:ring-grena"
            />
            <span>
              Dados pessoais
              <span className="block text-xs text-neutral-400">
                RG, CPF, telefone, email, naturalidade, escola, alergia e salário (CTPS) do contrato vigente.
              </span>
            </span>
          </label>

          <label className="flex items-start gap-2 text-sm text-neutral-700">
            <input
              type="checkbox"
              name="secoes"
              value="endereco"
              defaultChecked
              className="mt-0.5 h-4 w-4 rounded border-neutral-300 text-grena focus:ring-grena"
            />
            <span>
              Endereço
              <span className="block text-xs text-neutral-400">Endereço atual e, quando diferente, o de origem.</span>
            </span>
          </label>

          <label className="flex items-start gap-2 text-sm text-neutral-700">
            <input
              type="checkbox"
              name="secoes"
              value="contato_emergencia"
              defaultChecked
              className="mt-0.5 h-4 w-4 rounded border-neutral-300 text-grena focus:ring-grena"
            />
            <span>
              Contato de emergência
              <span className="block text-xs text-neutral-400">Nome, parentesco e contato de quem avisar.</span>
            </span>
          </label>

          <button type="submit" className="btn-primary mt-2">
            Gerar PDF
          </button>
        </form>
      </div>
    </AppShell>
  );
}
