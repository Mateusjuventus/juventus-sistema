import { createClient } from "@/lib/supabase/server";
import { isMaster } from "@/lib/auth/role";
import { buildXlsxResponse } from "@/lib/xlsx-export";
import { formatCPF } from "@/lib/validation/cpf";
import { ATLETA_BASE_TIPO_CONTRATO_OPTIONS } from "@/lib/validation/schemas";
import { categoriaAtletaLabel } from "@/lib/auth/categorias-base";
import {
  agruparPorBloco,
  agruparPorCategoria,
  calcularListaFinal,
  evolucoesDoContrato,
  type AtletaParaRelacao,
  type ExcecaoRelacao,
  type LinhaRelacao,
} from "@/lib/futebol/relacao-formacao-profissional";
import type {
  AtletaContratoEvolucaoSalarialRow,
  AtletaContratoRow,
  AtletaRelacaoFormacaoProfissionalExcecaoRow,
  AtletaRow,
  RubricaContrato,
} from "@/lib/supabase/types";

export const dynamic = "force-dynamic";

function formatData(data: string | null): string {
  if (!data) return "";
  const [ano, mes, dia] = data.split("-");
  return `${dia}/${mes}/${ano}`;
}

function formatMoeda(valor: number): string {
  return valor.toLocaleString("pt-BR", { style: "currency", currency: "BRL" });
}

function tipoContratoLabel(valor: string): string {
  return ATLETA_BASE_TIPO_CONTRATO_OPTIONS.find((o) => o.value === valor)?.label ?? valor;
}

const RUBRICA_LABEL: Record<RubricaContrato, string> = {
  salario_ctps: "Salário CTPS",
  direito_imagem: "Direito de Imagem",
  bonificacao: "Bonificação",
  auxilio_moradia: "Auxílio Moradia",
  outros: "Outros",
};

function textoEvolucoes(evolucoes: AtletaContratoEvolucaoSalarialRow[]): string {
  if (evolucoes.length === 0) return "";
  return evolucoes.map((e) => `${formatData(e.data_vigencia)}: ${RUBRICA_LABEL[e.rubrica]} → ${formatMoeda(e.novo_valor)}`).join("; ");
}

/** Dados bancários (PF e PJ) + Observação, comuns às duas planilhas (Formação e Profissional). */
function camposComuns(l: LinhaRelacao, evolucoes: AtletaContratoEvolucaoSalarialRow[]) {
  return {
    "Banco (PF)": l.atleta.pfBanco ?? "",
    "Agência (PF)": l.atleta.pfAgencia ?? "",
    "Conta (PF)": l.atleta.pfConta ?? "",
    "Tipo Chave PIX (PF)": l.atleta.pfChavePixTipo ?? "",
    "Chave PIX (PF)": l.atleta.pfChavePix ?? "",
    "Empresa (PJ)": l.atleta.empresaImagemNome ?? "",
    "CNPJ (PJ)": l.atleta.empresaImagemCnpj ?? "",
    "Tipo Chave PIX (PJ)": l.atleta.empresaImagemChavePixTipo ?? "",
    "Chave PIX (PJ)": l.atleta.empresaImagemChavePix ?? "",
    Observação: textoEvolucoes(evolucoesDoContrato(l.contrato.id, evolucoes)),
  };
}

/** Planilha da Formação — pedido do Mateus em 02/12/2026: sem o detalhamento das 5 rubricas (só
 * "Valor Total"), já que esse documento vai pro financeiro e na Formação a prática não costuma
 * lançar rubrica por rubrica (ver nota de `evolucoesDoContrato`). Diferente da Profissional, que
 * mantém o detalhamento completo (ver `linhaProfissional` abaixo). */
function linhaFormacao(l: LinhaRelacao, evolucoes: AtletaContratoEvolucaoSalarialRow[]) {
  return {
    Nome: l.atleta.nomeCompleto,
    Categoria: categoriaAtletaLabel(l.atleta.categoria),
    CPF: l.atleta.cpf ? formatCPF(l.atleta.cpf) : "",
    "Data de nascimento": formatData(l.atleta.dataNascimento),
    "Tipo de contrato": tipoContratoLabel(l.contrato.tipo_contrato),
    "Vigência: Início": formatData(l.contrato.vigencia_inicio),
    "Vigência: Término": formatData(l.contrato.vigencia_fim),
    "Valor Total": formatMoeda(l.valorTotal),
    ...camposComuns(l, evolucoes),
  };
}

/** Linha "divisória" entre categorias dentro de uma planilha (ver `agruparPorCategoria`) — mesmas
 * colunas da linha de dados, com "" em tudo e o texto do grupo só na primeira coluna (Nome), pra
 * não desalinhar o cabeçalho que o `json_to_sheet` infere a partir da primeira linha. */
function divisoriaFormacao(texto: string): ReturnType<typeof linhaFormacao> {
  return {
    Nome: texto,
    Categoria: "",
    CPF: "",
    "Data de nascimento": "",
    "Tipo de contrato": "",
    "Vigência: Início": "",
    "Vigência: Término": "",
    "Valor Total": "",
    "Banco (PF)": "",
    "Agência (PF)": "",
    "Conta (PF)": "",
    "Tipo Chave PIX (PF)": "",
    "Chave PIX (PF)": "",
    "Empresa (PJ)": "",
    "CNPJ (PJ)": "",
    "Tipo Chave PIX (PJ)": "",
    "Chave PIX (PJ)": "",
    Observação: "",
  };
}

/** Planilha do Profissional — mantém o detalhamento completo das 5 rubricas + Valor Total (pedido
 * do Mateus em 02/12/2026: só a Formação deixa de mostrar rubrica por rubrica). */
function linhaProfissional(l: LinhaRelacao, evolucoes: AtletaContratoEvolucaoSalarialRow[]) {
  return {
    Nome: l.atleta.nomeCompleto,
    Categoria: categoriaAtletaLabel(l.atleta.categoria),
    CPF: l.atleta.cpf ? formatCPF(l.atleta.cpf) : "",
    "Data de nascimento": formatData(l.atleta.dataNascimento),
    "Tipo de contrato":
      l.contrato.tipo_contrato === "emprestimo" && l.contrato.clube_origem
        ? `${tipoContratoLabel(l.contrato.tipo_contrato)} (${l.contrato.clube_origem})`
        : tipoContratoLabel(l.contrato.tipo_contrato),
    "Vigência: Início": formatData(l.contrato.vigencia_inicio),
    "Vigência: Término": formatData(l.contrato.vigencia_fim),
    "Salário CTPS": formatMoeda(l.contrato.salario_ctps),
    "Direito de Imagem": formatMoeda(l.contrato.direito_imagem),
    Bonificação: formatMoeda(l.contrato.bonificacao),
    "Auxílio Moradia": formatMoeda(l.contrato.auxilio_moradia),
    Outros: formatMoeda(l.contrato.outros),
    "Valor Total": formatMoeda(l.valorTotal),
    ...camposComuns(l, evolucoes),
  };
}

function divisoriaProfissional(texto: string): ReturnType<typeof linhaProfissional> {
  return {
    Nome: texto,
    Categoria: "",
    CPF: "",
    "Data de nascimento": "",
    "Tipo de contrato": "",
    "Vigência: Início": "",
    "Vigência: Término": "",
    "Salário CTPS": "",
    "Direito de Imagem": "",
    Bonificação: "",
    "Auxílio Moradia": "",
    Outros: "",
    "Valor Total": "",
    "Banco (PF)": "",
    "Agência (PF)": "",
    "Conta (PF)": "",
    "Tipo Chave PIX (PF)": "",
    "Chave PIX (PF)": "",
    "Empresa (PJ)": "",
    "CNPJ (PJ)": "",
    "Tipo Chave PIX (PJ)": "",
    "Chave PIX (PJ)": "",
    Observação: "",
  };
}

/** Monta as linhas de uma planilha separadas por categoria (pedido do Mateus em 02/12/2026, ver
 * `agruparPorCategoria`): uma linha "— CATEGORIA (n) —" antes de cada grupo, nos dois blocos. */
function linhasAgrupadasPorCategoria<T>(
  linhas: LinhaRelacao[],
  evolucoes: AtletaContratoEvolucaoSalarialRow[],
  montarLinha: (l: LinhaRelacao, evolucoes: AtletaContratoEvolucaoSalarialRow[]) => T,
  montarDivisoria: (texto: string) => T,
): T[] {
  const resultado: T[] = [];
  for (const grupo of agruparPorCategoria(linhas)) {
    resultado.push(montarDivisoria(`— ${categoriaAtletaLabel(grupo.categoria).toUpperCase()} (${grupo.linhas.length}) —`));
    for (const l of grupo.linhas) resultado.push(montarLinha(l, evolucoes));
  }
  return resultado;
}

/** Exporta a Relação de Atletas (Formação e Profissional) pra Excel — ver docs/superpowers/specs/
 * 2026-11-26-relacao-formacao-profissional-design.md. Categoria, dados bancários (PF e PJ, cada
 * informação numa coluna) e Observação (evolução salarial) nos dois blocos — pedido do Mateus em
 * 26/11/2026. Desde 02/12/2026, as duas planilhas também vêm separadas por categoria (uma linha
 * "— CATEGORIA —" antes de cada grupo, ver `linhasAgrupadasPorCategoria`), e só a Profissional
 * mantém o detalhamento das 5 rubricas — a Formação mostra só "Valor Total" (ver `linhaFormacao`).
 * Só master, mesma trava da tela (403 aqui, já que é uma rota de arquivo, sem pra onde
 * redirecionar). */
export async function GET() {
  const supabase = createClient();
  if (!(await isMaster(supabase))) {
    return new Response(JSON.stringify({ error: "Não autorizado." }), { status: 403 });
  }

  const [{ data: atletasData }, { data: contratosData }, { data: excecoesData }, { data: evolucoesData }] = await Promise.all([
    supabase
      .from("atletas")
      // String literal única (sem concatenação) de propósito: `+` entre strings faz o TS inferir
      // `string` largo em vez de um tipo literal, e o `.select()` tipado do Supabase precisa do
      // literal pra resolver as colunas — com `string` largo ele cai no tipo de erro interno
      // `GenericStringError`, quebrando o `as AtletaCampos[]` logo abaixo (visto no tsc em 02/12/2026).
      .select(
        "id, nome_completo, cpf, data_nascimento, status, ativo, categoria, recebe_como_pf, pf_banco, pf_agencia, pf_conta, pf_chave_pix_tipo, pf_chave_pix, recebe_como_pj, empresa_imagem_nome, empresa_imagem_cnpj, empresa_imagem_chave_pix_tipo, empresa_imagem_chave_pix",
      ),
    supabase.from("atleta_contratos").select("*").eq("vigente", true),
    supabase.from("atleta_relacao_formacao_profissional_excecoes").select("*"),
    supabase.from("atleta_contrato_evolucao_salarial").select("*"),
  ]);

  type AtletaCampos = Pick<
    AtletaRow,
    | "id"
    | "nome_completo"
    | "cpf"
    | "data_nascimento"
    | "status"
    | "ativo"
    | "categoria"
    | "recebe_como_pf"
    | "pf_banco"
    | "pf_agencia"
    | "pf_conta"
    | "pf_chave_pix_tipo"
    | "pf_chave_pix"
    | "recebe_como_pj"
    | "empresa_imagem_nome"
    | "empresa_imagem_cnpj"
    | "empresa_imagem_chave_pix_tipo"
    | "empresa_imagem_chave_pix"
  >;
  const atletas = (atletasData ?? []) as AtletaCampos[];
  const contratos = (contratosData ?? []) as AtletaContratoRow[];
  const excecoes = (excecoesData ?? []) as AtletaRelacaoFormacaoProfissionalExcecaoRow[];
  const evolucoes = (evolucoesData ?? []) as AtletaContratoEvolucaoSalarialRow[];

  const contratoPorAtleta = new Map(contratos.map((c) => [c.atleta_id, c]));
  const todosParaRelacao: AtletaParaRelacao[] = atletas.map((a) => ({
    id: a.id,
    nomeCompleto: a.nome_completo,
    cpf: a.cpf,
    dataNascimento: a.data_nascimento,
    status: a.status,
    ativo: a.ativo,
    categoria: a.categoria,
    contratoVigente: contratoPorAtleta.get(a.id) ?? null,
    recebeComoPf: a.recebe_como_pf,
    pfBanco: a.pf_banco,
    pfAgencia: a.pf_agencia,
    pfConta: a.pf_conta,
    pfChavePixTipo: a.pf_chave_pix_tipo,
    pfChavePix: a.pf_chave_pix,
    recebeComoPj: a.recebe_como_pj,
    empresaImagemNome: a.empresa_imagem_nome,
    empresaImagemCnpj: a.empresa_imagem_cnpj,
    empresaImagemChavePixTipo: a.empresa_imagem_chave_pix_tipo,
    empresaImagemChavePix: a.empresa_imagem_chave_pix,
  }));

  const excecoesParaLib: ExcecaoRelacao[] = excecoes.map((e) => ({ atletaId: e.atleta_id, tipo: e.tipo }));
  const listaFinal = calcularListaFinal(todosParaRelacao, excecoesParaLib);
  const { formacao, profissional } = agruparPorBloco(listaFinal);

  const linhasFormacao = linhasAgrupadasPorCategoria(formacao, evolucoes, linhaFormacao, divisoriaFormacao);
  const linhasProfissional = linhasAgrupadasPorCategoria(profissional, evolucoes, linhaProfissional, divisoriaProfissional);

  return buildXlsxResponse("relacao-formacao-profissional.xlsx", [
    { nome: "Formação", linhas: linhasFormacao },
    { nome: "Profissional", linhas: linhasProfissional },
  ]);
}
