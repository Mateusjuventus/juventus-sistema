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
import {
  ParecerSocialDocument,
  type ParecerSocialDadosPessoais,
  type ParecerSocialEndereco,
} from "@/lib/pdf/parecer-social-document";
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
 * liberado, mesmo prefixo `/base/assistencia-social`). Separada da tela de configuração
 * (`../page.tsx`, que manda a seleção aqui via `?secoes=...` repetido) desde 10/12/2026, seguindo o
 * mesmo padrão já usado noutras telas do sistema (configuração/preview numa página, PDF na rota
 * irmã `/pdf`) — ver docs/superpowers/specs/2026-10-05-assistencia-social-e-demandas-design.md,
 * Parte 1, e a revisão de 10/12/2026 (dados pessoais configuráveis + autoria por atendimento no
 * lugar da assinatura única removida).
 */
export async function GET(request: Request, { params }: { params: { id: string } }) {
  const supabase = createClient();

  const secoes = new Set(new URL(request.url).searchParams.getAll("secoes"));

  const [{ data: atletaData }, { data: atendimentosData }, { data: contatosData }, { data: contratosData }] =
    await Promise.all([
      supabase.from("atletas").select("*").eq("id", params.id).single(),
      // Atendimentos não é opcional (ver `../page.tsx`) — sempre busca e sempre entra no PDF.
      supabase
        .from("assistencia_social_atendimentos")
        .select("*")
        .eq("atleta_id", params.id)
        .order("data", { ascending: true }),
      secoes.has("contato_emergencia")
        ? supabase
            .from("atleta_contatos_emergencia")
            .select("*")
            .eq("atleta_id", params.id)
            .order("created_at", { ascending: true })
        : Promise.resolve({ data: [] }),
      secoes.has("dados_pessoais")
        ? supabase.from("atleta_contratos").select("*").eq("atleta_id", params.id).order("created_at", { ascending: false })
        : Promise.resolve({ data: [] }),
    ]);
  if (!atletaData) return new NextResponse("Atleta não encontrado.", { status: 404 });
  const atleta = atletaData as AtletaRow;
  const atendimentos = (atendimentosData ?? []) as AssistenciaSocialAtendimentoRow[];
  const contatos = (contatosData ?? []) as AtletaContatoEmergenciaRow[];
  const contratos = (contratosData ?? []) as AtletaContratoRow[];

  const fotoUrl = await getSignedPhotoUrl(supabase, atleta.foto_path);

  const dadosPessoais: ParecerSocialDadosPessoais | null = secoes.has("dados_pessoais")
    ? (() => {
        const vigente = contratos.find((c) => c.vigente);
        const salario = vigente && !contratoVazio(vigente) ? formatMoeda(vigente.salario_ctps) : null;
        return {
          rg: atleta.rg,
          cpf: atleta.cpf ? formatCPF(atleta.cpf) : null,
          telefone: atleta.telefone ? formatTelefone(atleta.telefone) : null,
          email: atleta.email,
          naturalidade: atleta.cidade_natal
            ? `${atleta.cidade_natal}${atleta.uf_natal ? `/${atleta.uf_natal}` : ""}`
            : null,
          escola: atleta.escola,
          alergia: atleta.possui_alergia_medicamento ? atleta.alergia_medicamento_qual ?? "Sim" : "Não",
          salario,
        };
      })()
    : null;

  const endereco: ParecerSocialEndereco | null = secoes.has("endereco")
    ? (() => {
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
        return {
          atual: formatEnderecoLinha(atleta),
          origem: origemIgualAtual ? null : formatEnderecoLinha(origem),
        };
      })()
    : null;

  const contatosEmergencia = secoes.has("contato_emergencia")
    ? contatos.map((c) => ({ nome: c.nome, parentesco: c.parentesco, contato: c.contato }))
    : null;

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
      endereco={endereco}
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
