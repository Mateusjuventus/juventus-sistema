import Link from "next/link";
import type { ReactNode } from "react";
import { notFound } from "next/navigation";
import { AppShell } from "@/components/app-shell";
import { AtletaAvatarCirculo } from "@/components/atleta-avatar";
import { FieldGroup, FormSection } from "@/components/fields";
import { DetailField } from "@/components/detail-field";
import { createClient } from "@/lib/supabase/server";
import { getSignedPhotoUrl } from "@/lib/supabase/storage";
import { categoriaBaseLabel } from "@/lib/auth/categorias-base";
import { formatDataBr } from "@/lib/pdf/logistica-shared";
import { formatCPF } from "@/lib/validation/cpf";
import { formatTelefone } from "@/lib/validation/telefone";
import { formatCEP } from "@/lib/validation/cep";
import { contratoVazio } from "@/lib/futebol/contrato";
import type { AssistenciaSocialAtendimentoRow, AtletaContatoEmergenciaRow, AtletaContratoRow, AtletaRow } from "@/lib/supabase/types";
import { AtendimentoItem, NovoAtendimentoForm } from "./atendimento-forms";

interface EnderecoEstruturado {
  logradouro: string | null;
  numero: string | null;
  complemento: string | null;
  bairro: string | null;
  cidade: string | null;
  uf: string | null;
  cep: string | null;
}

function enderecoVazio(e: EnderecoEstruturado): boolean {
  return !e.logradouro && !e.numero && !e.complemento && !e.bairro && !e.cidade && !e.uf && !e.cep;
}

/** Compara campo a campo (vazio e null contam como iguais) — mesmo critério de
 * `app/atletas/[id]/ver/page.tsx`: não repetir o endereço de origem quando é idêntico ao atual. */
function enderecosIguais(a: EnderecoEstruturado, b: EnderecoEstruturado): boolean {
  return (
    (a.logradouro ?? "") === (b.logradouro ?? "") &&
    (a.numero ?? "") === (b.numero ?? "") &&
    (a.complemento ?? "") === (b.complemento ?? "") &&
    (a.bairro ?? "") === (b.bairro ?? "") &&
    (a.cidade ?? "") === (b.cidade ?? "") &&
    (a.uf ?? "") === (b.uf ?? "") &&
    (a.cep ?? "") === (b.cep ?? "")
  );
}

/** Mesma caixinha com borda de `app/atletas/[id]/ver/page.tsx`, copiada aqui — não há export
 * compartilhado (ver nota de `StatCard` em `app/base/relatorios/formacao-profissional/page.tsx`
 * pro mesmo tipo de situação). */
function BlocoDetalhe({ titulo, children }: { titulo: string; children: ReactNode }) {
  return (
    <div className="rounded-lg border border-neutral-200 p-4">
      <p className="mb-3 inline-block rounded-full bg-grena/10 px-2.5 py-1 text-xs font-semibold uppercase tracking-wide text-grena-escuro">
        {titulo}
      </p>
      <FieldGroup>{children}</FieldGroup>
    </div>
  );
}

function formatMoeda(valor: number): string {
  return valor.toLocaleString("pt-BR", { style: "currency", currency: "BRL" });
}

/**
 * Ficha do atleta no módulo Assistência Social — histórico de atendimentos cronológico + link pro
 * Parecer Social em PDF. Ver docs/superpowers/specs/2026-10-05-assistencia-social-e-demandas-
 * design.md, Parte 1.
 *
 * Desde 10/12/2026 (pedido do Mateus: "liberar para acessar todos os dados pessoais do atleta... o
 * salário pode ficar, mas tira os dados bancários") a seção "Dados pessoais" deixou de ser uma
 * lista curta e própria — passa a mostrar o mesmo cadastro completo de `app/atletas/[id]/ver`
 * (RG/CPF/email/endereço/contato de emergência/salário do contrato vigente), só sem nenhum campo
 * de pagamento (`pf_*`/`empresa_imagem_*`/chave PIX), que continuam fora do alcance da Assistência
 * Social. A assinatura única do Parecer Social saiu daqui — ver `AtendimentoItem`/`registrarAtendimento`,
 * que agora guardam quem registrou cada atendimento em vez disso.
 */
export default async function AssistenciaSocialAtletaPage({ params }: { params: { id: string } }) {
  const supabase = createClient();

  const [{ data: atletaData }, { data: atendimentosData }, { data: contatosData }, { data: contratosData }] =
    await Promise.all([
      supabase.from("atletas").select("*").eq("id", params.id).maybeSingle(),
      supabase
        .from("assistencia_social_atendimentos")
        .select("*")
        .eq("atleta_id", params.id)
        .order("data", { ascending: false }),
      supabase
        .from("atleta_contatos_emergencia")
        .select("*")
        .eq("atleta_id", params.id)
        .order("created_at", { ascending: true }),
      supabase.from("atleta_contratos").select("*").eq("atleta_id", params.id).order("created_at", { ascending: false }),
    ]);

  if (!atletaData) notFound();
  const atleta = atletaData as AtletaRow;
  const atendimentos = (atendimentosData ?? []) as AssistenciaSocialAtendimentoRow[];
  const contatos = (contatosData ?? []) as AtletaContatoEmergenciaRow[];
  const contratos = (contratosData ?? []) as AtletaContratoRow[];

  const vigente = contratos.find((c) => c.vigente);
  const salario = vigente && !contratoVazio(vigente) ? formatMoeda(vigente.salario_ctps) : null;

  const origem: EnderecoEstruturado = {
    logradouro: atleta.origem_logradouro,
    numero: atleta.origem_numero,
    complemento: atleta.origem_complemento,
    bairro: atleta.origem_bairro,
    cidade: atleta.origem_cidade,
    uf: atleta.origem_uf,
    cep: atleta.origem_cep,
  };
  const origemIgualAtual = !enderecoVazio(atleta) && (enderecoVazio(origem) || enderecosIguais(atleta, origem));

  const fotoUrl = await getSignedPhotoUrl(supabase, atleta.foto_path);

  return (
    <AppShell departamento="futebol_base" breadcrumb="Ficha do atleta">
      <Link href="/base/assistencia-social" className="text-sm font-medium text-grena hover:underline">
        ← Voltar
      </Link>

      <div className="card mt-4 flex flex-wrap items-center justify-between gap-4 p-5">
        <div className="flex items-center gap-4">
          <AtletaAvatarCirculo nome={atleta.nome_completo} fotoUrl={fotoUrl} className="h-16 w-16" />
          <div>
            <p className="text-lg font-semibold text-neutral-800">{atleta.nome_completo}</p>
            {atleta.apelido ? <p className="text-sm text-neutral-500">&ldquo;{atleta.apelido}&rdquo;</p> : null}
            <p className="mt-1 text-sm text-neutral-500">
              {categoriaBaseLabel(atleta.categoria)} · Nasc. {formatDataBr(atleta.data_nascimento)}
            </p>
          </div>
        </div>
        <Link href={`/base/assistencia-social/${atleta.id}/parecer`} className="btn-secondary">
          Gerar Parecer Social em PDF
        </Link>
      </div>

      <div className="mt-4 space-y-4">
        <FormSection title="Dados pessoais">
          <div className="space-y-4">
            <FieldGroup>
              <DetailField label="RG" value={atleta.rg} />
              <DetailField label="CPF" value={atleta.cpf ? formatCPF(atleta.cpf) : null} />
              <DetailField label="Telefone" value={atleta.telefone ? formatTelefone(atleta.telefone) : null} />
              <DetailField label="Email" value={atleta.email} />
              <DetailField label="Naturalidade" value={atleta.cidade_natal} />
              <DetailField label="UF natal" value={atleta.uf_natal} />
              <DetailField label="Escola" value={atleta.escola} />
              <DetailField label="Mora no alojamento do clube" value={atleta.alojado ? "Sim" : "Não"} />
              <DetailField
                label="Possui alergia a algum medicamento"
                value={atleta.possui_alergia_medicamento ? "Sim" : "Não"}
              />
              {atleta.possui_alergia_medicamento ? (
                <DetailField label="Qual" value={atleta.alergia_medicamento_qual} />
              ) : null}
              {/* Pedido do Mateus: "o salário pode ficar, mas tira os dados bancários" — só o valor
                  do contrato vigente, sem banco/agência/conta/PIX. */}
              <DetailField label="Salário (CTPS)" value={salario} />
            </FieldGroup>

            <BlocoDetalhe titulo="Responsáveis">
              <DetailField label="Nome da mãe" value={atleta.mae_nome} />
              <DetailField label="Telefone da mãe" value={atleta.mae_telefone ? formatTelefone(atleta.mae_telefone) : null} />
              <DetailField label="Email da mãe" value={atleta.email_mae} />
              <DetailField label="Nome do pai" value={atleta.pai_nome} />
              <DetailField label="Telefone do pai" value={atleta.pai_telefone ? formatTelefone(atleta.pai_telefone) : null} />
              <DetailField label="Email do pai" value={atleta.email_pai} />
            </BlocoDetalhe>
          </div>
        </FormSection>

        <FormSection title="Endereço">
          <div className="space-y-4">
            <BlocoDetalhe titulo="Atual">
              <DetailField label="Logradouro" value={atleta.logradouro} />
              <DetailField label="Número" value={atleta.numero} />
              <DetailField label="Complemento" value={atleta.complemento} />
              <DetailField label="Bairro" value={atleta.bairro} />
              <DetailField label="Cidade" value={atleta.cidade} />
              <DetailField label="UF" value={atleta.uf} />
              <DetailField label="CEP" value={atleta.cep ? formatCEP(atleta.cep) : null} />
            </BlocoDetalhe>

            {origemIgualAtual ? (
              <p className="rounded-md border border-dashed border-neutral-300 bg-neutral-50 px-3 py-2 text-sm text-neutral-500">
                O endereço de origem é o mesmo do atual.
              </p>
            ) : (
              <BlocoDetalhe titulo="Origem">
                <DetailField label="Logradouro" value={atleta.origem_logradouro} />
                <DetailField label="Número" value={atleta.origem_numero} />
                <DetailField label="Complemento" value={atleta.origem_complemento} />
                <DetailField label="Bairro" value={atleta.origem_bairro} />
                <DetailField label="Cidade" value={atleta.origem_cidade} />
                <DetailField label="UF" value={atleta.origem_uf} />
                <DetailField label="CEP" value={atleta.origem_cep ? formatCEP(atleta.origem_cep) : null} />
              </BlocoDetalhe>
            )}
          </div>
        </FormSection>

        <FormSection title="Contato de emergência">
          {contatos.length > 0 ? (
            <div className="space-y-2">
              {contatos.map((contato) => (
                <div key={contato.id} className="flex flex-wrap gap-3 rounded-md bg-neutral-50 px-3 py-2 text-sm">
                  <span className="min-w-[160px] flex-1 font-medium text-neutral-800">{contato.nome}</span>
                  <span className="text-neutral-500">{contato.parentesco || "—"}</span>
                  <span className="text-neutral-500">{contato.contato || "—"}</span>
                </div>
              ))}
            </div>
          ) : (
            <p className="text-sm text-neutral-400">Nenhum contato de emergência cadastrado ainda.</p>
          )}
        </FormSection>

        <FormSection title="Atendimentos">
          {atendimentos.length === 0 ? (
            <p className="text-sm text-neutral-400">Nenhum atendimento registrado ainda.</p>
          ) : (
            <ul className="space-y-3">
              {atendimentos.map((atendimento) => (
                <li key={atendimento.id} className="border-t border-neutral-100 pt-2 first:border-t-0 first:pt-0">
                  <AtendimentoItem atletaId={atleta.id} atendimento={atendimento} />
                </li>
              ))}
            </ul>
          )}
          <NovoAtendimentoForm atletaId={atleta.id} />
        </FormSection>
      </div>
    </AppShell>
  );
}
