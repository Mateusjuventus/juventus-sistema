export const runtime = "nodejs";

import { readFileSync } from "node:fs";
import path from "node:path";
import { NextResponse } from "next/server";
import { renderToBuffer } from "@react-pdf/renderer";
import { createClient } from "@/lib/supabase/server";
import { getSignedPhotoUrl } from "@/lib/supabase/storage";
import { categoriaBaseLabel } from "@/lib/auth/categorias-base";
import { formatCPF } from "@/lib/validation/cpf";
import { formatTelefone } from "@/lib/validation/telefone";
import { formatCEP } from "@/lib/validation/cep";
import { contratoVazio } from "@/lib/futebol/contrato";
import { camposParecerSocialDaQueryString } from "@/lib/futebol/parecer-social-campos";
import { ParecerSocialDocument, type ParecerSocialCampoPessoal } from "@/lib/pdf/parecer-social-document";
import type {
  AssistenciaSocialAtendimentoRow,
  AtletaContatoEmergenciaRow,
  AtletaContratoRow,
  AtletaRow,
} from "@/lib/supabase/types";

function formatMoeda(valor: number): string {
  return valor.toLocaleString("pt-BR", { style: "currency", currency: "BRL" });
}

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

/** Mesmo critério de `app/atletas/[id]/ver/page.tsx` — compara campo a campo (vazio e null contam
 * como iguais). */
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

function formatEnderecoLinha(e: EnderecoEstruturado): string | null {
  if (enderecoVazio(e)) return null;
  const linha1 = [e.logradouro, e.numero].filter(Boolean).join(", ");
  const partes = [linha1, e.complemento, e.bairro, e.cidade && e.uf ? `${e.cidade}/${e.uf}` : e.cidade || e.uf]
    .map((p) => p?.trim())
    .filter((p): p is string => Boolean(p));
  const cep = e.cep ? `CEP ${formatCEP(e.cep)}` : null;
  return [partes.join(" — "), cep].filter(Boolean).join(" — ") || null;
}

/**
 * Rota do PDF do Parecer Social — acesso já garantido pelo middleware (módulo `assistencia_social`
 * liberado, mesmo prefixo `/base/assistencia-social`). Separada do modal de configuração
 * (`gerar-parecer-social-button.tsx`, que manda a seleção aqui via `?campos=...`, um id por campo
 * marcado — ver `lib/futebol/parecer-social-campos.ts`) desde 10/12/2026, seguindo o mesmo padrão já
 * usado noutras telas do sistema (configuração numa tela, PDF na rota irmã `/pdf`).
 *
 * Campo a campo (não mais 3 seções inteiras) desde a revisão do mesmo dia: cada campo de "Dados
 * pessoais" (RG/CPF/telefone/email/naturalidade/escola/alergia/salário) só entra se foi marcado, e
 * "Endereço atual"/"Endereço de origem"/"Contato de emergência" viraram campos independentes dentro
 * do mesmo catálogo (podem ser escondidos um sem o outro). Sem o parâmetro `campos` (link antigo, ou
 * quem nunca abriu o modal), assume tudo marcado. "Atendimentos" nunca é opcional — sempre busca e
 * sempre entra no PDF (pedido do Mateus pra nunca esquecer disso no relatório).
 */
export async function GET(request: Request, { params }: { params: { id: string } }) {
  const supabase = createClient();

  const campos = camposParecerSocialDaQueryString(new URL(request.url).searchParams);

  const [{ data: atletaData }, { data: atendimentosData }, { data: contatosData }, { data: contratosData }] =
    await Promise.all([
      supabase.from("atletas").select("*").eq("id", params.id).single(),
      // Atendimentos não é opcional — sempre busca e sempre entra no PDF.
      supabase
        .from("assistencia_social_atendimentos")
        .select("*")
        .eq("atleta_id", params.id)
        .order("data", { ascending: true }),
      campos.has("contato_emergencia")
        ? supabase
            .from("atleta_contatos_emergencia")
            .select("*")
            .eq("atleta_id", params.id)
            .order("created_at", { ascending: true })
        : Promise.resolve({ data: [] }),
      campos.has("salario")
        ? supabase.from("atleta_contratos").select("*").eq("atleta_id", params.id).order("created_at", { ascending: false })
        : Promise.resolve({ data: [] }),
    ]);
  if (!atletaData) return new NextResponse("Atleta não encontrado.", { status: 404 });
  const atleta = atletaData as AtletaRow;
  const atendimentos = (atendimentosData ?? []) as AssistenciaSocialAtendimentoRow[];
  const contatos = (contatosData ?? []) as AtletaContatoEmergenciaRow[];
  const contratos = (contratosData ?? []) as AtletaContratoRow[];

  const fotoUrl = await getSignedPhotoUrl(supabase, atleta.foto_path);

  const dadosPessoais: ParecerSocialCampoPessoal[] = [];
  if (campos.has("rg")) dadosPessoais.push({ label: "RG", valor: atleta.rg });
  if (campos.has("cpf")) dadosPessoais.push({ label: "CPF", valor: atleta.cpf ? formatCPF(atleta.cpf) : null });
  if (campos.has("telefone")) {
    dadosPessoais.push({ label: "Telefone", valor: atleta.telefone ? formatTelefone(atleta.telefone) : null });
  }
  if (campos.has("email")) dadosPessoais.push({ label: "Email", valor: atleta.email });
  if (campos.has("naturalidade")) {
    dadosPessoais.push({
      label: "Naturalidade",
      valor: atleta.cidade_natal ? `${atleta.cidade_natal}${atleta.uf_natal ? `/${atleta.uf_natal}` : ""}` : null,
    });
  }
  if (campos.has("escola")) dadosPessoais.push({ label: "Escola", valor: atleta.escola });
  if (campos.has("alojamento")) {
    dadosPessoais.push({ label: "Mora no alojamento do clube", valor: atleta.alojado ? "Sim" : "Não" });
  }
  if (campos.has("alergia")) {
    dadosPessoais.push({
      label: "Alergia a medicamento",
      valor: atleta.possui_alergia_medicamento ? atleta.alergia_medicamento_qual ?? "Sim" : "Não",
    });
  }
  if (campos.has("salario")) {
    const vigente = contratos.find((c) => c.vigente);
    const salario = vigente && !contratoVazio(vigente) ? formatMoeda(vigente.salario_ctps) : null;
    dadosPessoais.push({ label: "Salário (CTPS)", valor: salario });
  }
  if (campos.has("mae_nome")) dadosPessoais.push({ label: "Nome da mãe", valor: atleta.mae_nome });
  if (campos.has("mae_telefone")) {
    dadosPessoais.push({ label: "Telefone da mãe", valor: atleta.mae_telefone ? formatTelefone(atleta.mae_telefone) : null });
  }
  if (campos.has("mae_email")) dadosPessoais.push({ label: "Email da mãe", valor: atleta.email_mae });
  if (campos.has("pai_nome")) dadosPessoais.push({ label: "Nome do pai", valor: atleta.pai_nome });
  if (campos.has("pai_telefone")) {
    dadosPessoais.push({ label: "Telefone do pai", valor: atleta.pai_telefone ? formatTelefone(atleta.pai_telefone) : null });
  }
  if (campos.has("pai_email")) dadosPessoais.push({ label: "Email do pai", valor: atleta.email_pai });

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

  const enderecoAtual = campos.has("endereco_atual") ? formatEnderecoLinha(atleta) : undefined;
  const enderecoOrigem = campos.has("endereco_origem")
    ? { valor: origemIgualAtual ? null : formatEnderecoLinha(origem), mesmoQueAtual: origemIgualAtual }
    : undefined;

  const contatosEmergencia = campos.has("contato_emergencia")
    ? contatos.map((c) => ({ nome: c.nome, parentesco: c.parentesco, contato: c.contato }))
    : undefined;

  const juventusLogoPath = path.join(process.cwd(), "public/brand/juventus-escudo.png");
  const juventusLogoSrc = { data: readFileSync(juventusLogoPath), format: "png" as const };

  const buffer = await renderToBuffer(
    <ParecerSocialDocument
      juventusLogoSrc={juventusLogoSrc}
      fotoSrc={fotoUrl}
      atleta={{
        nome: atleta.nome_completo,
        dataNascimento: atleta.data_nascimento,
        categoria: categoriaBaseLabel(atleta.categoria),
      }}
      dadosPessoais={dadosPessoais}
      enderecoAtual={enderecoAtual}
      enderecoOrigem={enderecoOrigem}
      contatosEmergencia={contatosEmergencia}
      atendimentos={atendimentos.map((a) => ({
        data: a.data,
        anotacoes: a.anotacoes,
        encaminhamento: a.encaminhamento,
        criadoPorNome: a.criado_por_nome,
      }))}
      emitidoEm={new Date()}
    />,
  );

  const nomeArquivo = `parecer-social-${atleta.nome_completo.toLowerCase().replace(/[^a-z0-9]+/g, "-")}.pdf`;

  return new NextResponse(new Uint8Array(buffer), {
    headers: {
      "Content-Type": "application/pdf",
      "Content-Disposition": `inline; filename="${nomeArquivo}"`,
    },
  });
}
