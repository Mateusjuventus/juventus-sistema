"use server";

import { randomUUID } from "node:crypto";
import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { createClient } from "@/lib/supabase/server";
import { uploadFotoRedimensionada } from "@/lib/supabase/storage";
import {
  ativarDesativarAtletaSchema,
  atletaAnotacaoSchema,
  atletaContatoEmergenciaSchema,
  atletaSchema,
  NOVO_BANCO_VALUE,
} from "@/lib/validation/schemas";
import { normalizeCPF } from "@/lib/validation/cpf";
import { hojeBrasilia } from "@/lib/data-brasil";
import { registrarStatusAtleta } from "@/lib/futebol/status-historico";
import { registrarAtivoAtleta } from "@/lib/futebol/ativo-historico";
import { nomeDaContaAtual } from "@/lib/auth/perfis";
import { cruzaFronteiraBaseProfissional, getPodeTransitarCategoriaAtleta, isMaster } from "@/lib/auth/role";
import { CATEGORIAS_ATLETA, ehCategoriaAtletaValida } from "@/lib/auth/categorias-base";
import type { AtletaAtivoHistoricoRow, AtletaStatus } from "@/lib/supabase/types";

/**
 * Cadastro de Atleta — ações únicas pro Futebol Profissional e pro Futebol de Base desde a
 * unificação de 28/10/2026 (ver docs/superpowers/specs/2026-10-28-unificacao-atletas-design.md).
 * Até então existiam `app/atletas/actions.ts` (Profissional) e `app/base/atletas/actions.ts`
 * (Base) quase idênticos, gravando na mesma tabela `atletas` desde a migração 0150 — a separação
 * de verdade estava só no roteamento (categoria no path) e nos campos extras da Base. Como a
 * listagem/cadastro agora vivem todos sob `/atletas` (a categoria vira query string, não path —
 * ver `app/atletas/page.tsx`), redirecionar/revalidar não precisa mais de nenhuma lógica
 * condicional por categoria: toda ação volta pra `/atletas?categoria=<categoria do atleta>` ou
 * `/atletas/<id>/...`, direto.
 */
export interface AtletaFormState {
  error?: string;
  fieldErrors?: Record<string, string>;
  values?: Record<string, string | undefined>;
}

function parseForm(formData: FormData) {
  const raw = {
    categoria: String(formData.get("categoria") ?? ""),
    nomeCompleto: String(formData.get("nomeCompleto") ?? ""),
    apelido: String(formData.get("apelido") ?? ""),
    rg: String(formData.get("rg") ?? ""),
    cpf: String(formData.get("cpf") ?? ""),
    dataNascimento: String(formData.get("dataNascimento") ?? ""),
    posicao: String(formData.get("posicao") ?? ""),
    numeroCamisa: String(formData.get("numeroCamisa") ?? "") || undefined,
    numeroCbf: String(formData.get("numeroCbf") ?? "") || undefined,
    peDominante: String(formData.get("peDominante") ?? "") || undefined,
    telefone: String(formData.get("telefone") ?? ""),
    email: String(formData.get("email") ?? ""),
    cidadeNatal: String(formData.get("cidadeNatal") ?? ""),
    ufNatal: String(formData.get("ufNatal") ?? ""),
    enderecoAtual: String(formData.get("enderecoAtual") ?? ""),
    cep: String(formData.get("cep") ?? ""),
    logradouro: String(formData.get("logradouro") ?? ""),
    numero: String(formData.get("numero") ?? ""),
    complemento: String(formData.get("complemento") ?? ""),
    bairro: String(formData.get("bairro") ?? ""),
    cidade: String(formData.get("cidade") ?? ""),
    uf: String(formData.get("uf") ?? ""),
    origemCep: String(formData.get("origem_cep") ?? ""),
    origemLogradouro: String(formData.get("origem_logradouro") ?? ""),
    origemNumero: String(formData.get("origem_numero") ?? ""),
    origemComplemento: String(formData.get("origem_complemento") ?? ""),
    origemBairro: String(formData.get("origem_bairro") ?? ""),
    origemCidade: String(formData.get("origem_cidade") ?? ""),
    origemUf: String(formData.get("origem_uf") ?? ""),
    origemDiferente: formData.get("origemDiferente") === "on",
    dataInicioClube: String(formData.get("dataInicioClube") ?? ""),
    empresarioNome: String(formData.get("empresarioNome") ?? ""),
    empresarioTelefone: String(formData.get("empresarioTelefone") ?? ""),
    empresarioEmail: String(formData.get("empresarioEmail") ?? ""),
    tamanhoUniforme: String(formData.get("tamanhoUniforme") ?? "") || undefined,
    status: String(formData.get("status") ?? "liberado"),
    classificacao: String(formData.get("classificacao") ?? "") || undefined,
    possuiAlergiaMedicamento: formData.get("possuiAlergiaMedicamento") === "on",
    alergiaMedicamentoQual: String(formData.get("alergiaMedicamentoQual") ?? ""),
    // Campos exibidos no formulário só pra categoria de Base (ver `AtletaForm`), mas existem no
    // schema/banco pra qualquer categoria — ver comentário em `atletaSchema`.
    emailPai: String(formData.get("emailPai") ?? ""),
    emailMae: String(formData.get("emailMae") ?? ""),
    alojado: formData.get("alojado") === "on",
    agencia: String(formData.get("agencia") ?? ""),
    maeNome: String(formData.get("maeNome") ?? ""),
    maeTelefone: String(formData.get("maeTelefone") ?? ""),
    maeCpf: String(formData.get("maeCpf") ?? ""),
    paiNome: String(formData.get("paiNome") ?? ""),
    paiTelefone: String(formData.get("paiTelefone") ?? ""),
    paiCpf: String(formData.get("paiCpf") ?? ""),
    escola: String(formData.get("escola") ?? ""),
    recebeComoPf: formData.get("recebeComoPf") === "on",
    pfChavePixTipo: String(formData.get("pfChavePixTipo") ?? ""),
    pfChavePix: String(formData.get("pfChavePix") ?? ""),
    pfBanco: String(formData.get("pfBanco") ?? ""),
    novoBancoNome: String(formData.get("novoBancoNome") ?? ""),
    pfAgencia: String(formData.get("pfAgencia") ?? ""),
    pfConta: String(formData.get("pfConta") ?? ""),
    recebeComoPj: formData.get("recebeComoPj") === "on",
    empresaImagemNome: String(formData.get("empresaImagemNome") ?? ""),
    empresaImagemCnpj: String(formData.get("empresaImagemCnpj") ?? ""),
    empresaImagemChavePixTipo: String(formData.get("empresaImagemChavePixTipo") ?? ""),
    empresaImagemChavePix: String(formData.get("empresaImagemChavePix") ?? ""),
  };

  const result = atletaSchema.safeParse(raw);
  return {
    raw: {
      ...raw,
      possuiAlergiaMedicamento: raw.possuiAlergiaMedicamento ? "on" : "",
      alojado: raw.alojado ? "on" : "",
      recebeComoPf: raw.recebeComoPf ? "on" : "",
      recebeComoPj: raw.recebeComoPj ? "on" : "",
      origemDiferente: raw.origemDiferente ? "on" : "",
    },
    result,
  };
}

/** Resolve os 7 campos `origem_*` gravados no banco a partir do formulário — ver comentário de
 * `origemEnderecoFields` em lib/validation/schemas.ts. Quando `origemDiferente` não está marcado,
 * o "Endereço de origem" nem aparece no formulário (campos vazios), então grava o endereço ATUAL
 * nesses campos também, em vez de apagar o que já estava lá — mesmo princípio do `/ver`, que trata
 * origem igual a atual como "sem nada de diferente pra mostrar". */
function resolverEnderecoOrigem(data: {
  origemDiferente: boolean;
  origemCep?: string;
  origemLogradouro?: string;
  origemNumero?: string;
  origemComplemento?: string;
  origemBairro?: string;
  origemCidade?: string;
  origemUf?: string;
  cep?: string;
  logradouro?: string;
  numero?: string;
  complemento?: string;
  bairro?: string;
  cidade?: string;
  uf?: string;
}) {
  if (!data.origemDiferente) {
    return {
      origem_cep: data.cep || null,
      origem_logradouro: data.logradouro || null,
      origem_numero: data.numero || null,
      origem_complemento: data.complemento || null,
      origem_bairro: data.bairro || null,
      origem_cidade: data.cidade || null,
      origem_uf: data.uf ? data.uf.toUpperCase() : null,
    };
  }
  return {
    origem_cep: data.origemCep || null,
    origem_logradouro: data.origemLogradouro || null,
    origem_numero: data.origemNumero || null,
    origem_complemento: data.origemComplemento || null,
    origem_bairro: data.origemBairro || null,
    origem_cidade: data.origemCidade || null,
    origem_uf: data.origemUf ? data.origemUf.toUpperCase() : null,
  };
}

/**
 * Resolve o texto final de `pf_banco` a gravar: se o usuário escolheu "+ Cadastrar novo banco...",
 * cria (ou reaproveita, se já existir com o mesmo nome) o banco no catálogo `bancos_catalogo` antes
 * de salvar o atleta — mesmo padrão de `resolveFuncaoId` (app/staff-operacional/actions.ts), com uma
 * diferença: aqui devolve o NOME do banco (o que é gravado em `atletas.pf_banco`, que continua
 * texto solto, não virou chave estrangeira), não um id.
 */
async function resolveBancoNome(
  supabase: ReturnType<typeof createClient>,
  pfBanco: string,
  novoBancoNome: string,
): Promise<{ nome?: string; error?: string }> {
  if (pfBanco !== NOVO_BANCO_VALUE) return { nome: pfBanco };

  const nome = novoBancoNome.trim();
  const { data: existente } = await supabase
    .from("bancos_catalogo")
    .select("nome")
    .ilike("nome", nome)
    .maybeSingle();

  if (existente) return { nome: (existente as { nome: string }).nome };

  const { data: criado, error } = await supabase
    .from("bancos_catalogo")
    .insert({ nome })
    .select("nome")
    .single();

  if (error || !criado) return { error: "Não foi possível cadastrar o novo banco. Tente novamente." };
  return { nome: (criado as { nome: string }).nome };
}

function friendlyDbError(error: { code?: string; message: string }): string {
  if (error.code === "23505") {
    if (error.message.includes("cpf")) return "Já existe um atleta cadastrado com este CPF.";
    if (error.message.includes("rg")) return "Já existe um atleta cadastrado com este RG.";
    return "Já existe um registro com esses dados.";
  }
  return "Não foi possível salvar. Tente novamente.";
}

async function uploadFotoIfPresent(
  supabase: ReturnType<typeof createClient>,
  formData: FormData,
  atletaId: string,
): Promise<{ path?: string | null; error?: string }> {
  const file = formData.get("foto");
  if (!(file instanceof File) || file.size === 0) return {};

  const { path, error } = await uploadFotoRedimensionada(supabase, file, "atletas", atletaId);

  if (error) return { error: "Não foi possível enviar a foto. O restante dos dados não foi salvo." };
  return { path };
}

export async function createAtleta(
  _prevState: AtletaFormState,
  formData: FormData,
): Promise<AtletaFormState> {
  const { raw, result } = parseForm(formData);

  if (!result.success) {
    const fieldErrors: Record<string, string> = {};
    for (const issue of result.error.issues) {
      fieldErrors[String(issue.path[0])] = issue.message;
    }
    return { fieldErrors, values: raw };
  }

  const supabase = createClient();
  const id = randomUUID();
  const data = result.data;

  const { error: uploadError, path: fotoPath } = await uploadFotoIfPresent(supabase, formData, id);
  if (uploadError) return { error: uploadError, values: raw };

  const bancoResolvido = await resolveBancoNome(supabase, data.pfBanco ?? "", data.novoBancoNome ?? "");
  if (bancoResolvido.error) return { error: bancoResolvido.error, values: raw };

  const { error } = await supabase.from("atletas").insert({
    id,
    categoria: data.categoria,
    nome_completo: data.nomeCompleto,
    apelido: data.apelido || null,
    rg: data.rg,
    cpf: normalizeCPF(data.cpf),
    data_nascimento: data.dataNascimento,
    posicao: data.posicao,
    numero_camisa: data.numeroCamisa ?? null,
    numero_cbf: data.numeroCbf ?? null,
    pe_dominante: data.peDominante ?? null,
    telefone: data.telefone || null,
    email: data.email || null,
    email_pai: data.emailPai || null,
    email_mae: data.emailMae || null,
    cidade_natal: data.cidadeNatal || null,
    uf_natal: data.ufNatal ? data.ufNatal.toUpperCase() : null,
    endereco_atual: data.enderecoAtual || null,
    cep: data.cep || null,
    logradouro: data.logradouro || null,
    numero: data.numero || null,
    complemento: data.complemento || null,
    bairro: data.bairro || null,
    cidade: data.cidade || null,
    uf: data.uf ? data.uf.toUpperCase() : null,
    ...resolverEnderecoOrigem(data),
    data_inicio_clube: data.dataInicioClube || null,
    empresario_nome: data.empresarioNome || null,
    empresario_telefone: data.empresarioTelefone || null,
    empresario_email: data.empresarioEmail || null,
    tamanho_uniforme: data.tamanhoUniforme || null,
    foto_path: fotoPath ?? null,
    status: data.status,
    classificacao: data.classificacao ?? null,
    possui_alergia_medicamento: data.possuiAlergiaMedicamento,
    alergia_medicamento_qual: data.possuiAlergiaMedicamento ? data.alergiaMedicamentoQual || null : null,
    alojado: data.alojado,
    agencia: data.agencia || null,
    mae_nome: data.maeNome || null,
    mae_telefone: data.maeTelefone || null,
    mae_cpf: data.maeCpf || null,
    pai_nome: data.paiNome || null,
    pai_telefone: data.paiTelefone || null,
    pai_cpf: data.paiCpf || null,
    escola: data.escola || null,
    recebe_como_pf: data.recebeComoPf,
    pf_chave_pix_tipo: data.pfChavePixTipo || null,
    pf_chave_pix: data.pfChavePix || null,
    pf_banco: bancoResolvido.nome || null,
    pf_agencia: data.pfAgencia || null,
    pf_conta: data.pfConta || null,
    recebe_como_pj: data.recebeComoPj,
    empresa_imagem_nome: data.empresaImagemNome || null,
    empresa_imagem_cnpj: data.empresaImagemCnpj || null,
    empresa_imagem_chave_pix_tipo: data.empresaImagemChavePixTipo || null,
    empresa_imagem_chave_pix: data.empresaImagemChavePix || null,
  });

  if (error) {
    return { error: friendlyDbError(error), values: raw };
  }

  // Semeia a primeira linha da linha do tempo de status (ver docs/superpowers/specs/
  // 2026-10-01-departamento-medico-historico-status-design.md, seção 3) — sem isso, um atleta
  // cadastrado direto com status "Depto. Médico"/"Transição"/"Dispensado" apareceria sem nenhum
  // lançamento no histórico até a próxima mudança.
  await registrarStatusAtleta(supabase, id, data.status, hojeBrasilia());

  revalidatePath("/atletas");
  redirect(`/atletas?categoria=${data.categoria}`);
}

export async function updateAtleta(
  _prevState: AtletaFormState,
  formData: FormData,
): Promise<AtletaFormState> {
  const id = String(formData.get("id") ?? "");
  const { raw, result } = parseForm(formData);

  if (!result.success) {
    const fieldErrors: Record<string, string> = {};
    for (const issue of result.error.issues) {
      fieldErrors[String(issue.path[0])] = issue.message;
    }
    return { fieldErrors, values: raw };
  }

  const supabase = createClient();
  const data = result.data;

  // Status muda por fora do `updatePayload` abaixo (ver depois do update) — precisa do valor DE
  // ANTES pra saber se precisa lançar uma linha nova no histórico (ver docs/superpowers/specs/
  // 2026-10-01-departamento-medico-historico-status-design.md, seção 3): editar qualquer outro
  // campo do atleta não deve criar um lançamento repetido se o status não mudou.
  const { data: atletaAntes } = await supabase.from("atletas").select("status").eq("id", id).maybeSingle();
  const statusAntes = (atletaAntes as { status: AtletaStatus } | null)?.status;

  const { error: uploadError, path: fotoPath } = await uploadFotoIfPresent(supabase, formData, id);
  if (uploadError) return { error: uploadError, values: raw };

  const bancoResolvido = await resolveBancoNome(supabase, data.pfBanco ?? "", data.novoBancoNome ?? "");
  if (bancoResolvido.error) return { error: bancoResolvido.error, values: raw };

  const updatePayload: Record<string, unknown> = {
    categoria: data.categoria,
    nome_completo: data.nomeCompleto,
    apelido: data.apelido || null,
    rg: data.rg,
    cpf: normalizeCPF(data.cpf),
    data_nascimento: data.dataNascimento,
    posicao: data.posicao,
    numero_camisa: data.numeroCamisa ?? null,
    numero_cbf: data.numeroCbf ?? null,
    pe_dominante: data.peDominante ?? null,
    telefone: data.telefone || null,
    email: data.email || null,
    email_pai: data.emailPai || null,
    email_mae: data.emailMae || null,
    cidade_natal: data.cidadeNatal || null,
    uf_natal: data.ufNatal ? data.ufNatal.toUpperCase() : null,
    endereco_atual: data.enderecoAtual || null,
    cep: data.cep || null,
    logradouro: data.logradouro || null,
    numero: data.numero || null,
    complemento: data.complemento || null,
    bairro: data.bairro || null,
    cidade: data.cidade || null,
    uf: data.uf ? data.uf.toUpperCase() : null,
    ...resolverEnderecoOrigem(data),
    data_inicio_clube: data.dataInicioClube || null,
    empresario_nome: data.empresarioNome || null,
    empresario_telefone: data.empresarioTelefone || null,
    empresario_email: data.empresarioEmail || null,
    tamanho_uniforme: data.tamanhoUniforme || null,
    status: data.status,
    classificacao: data.classificacao ?? null,
    possui_alergia_medicamento: data.possuiAlergiaMedicamento,
    alergia_medicamento_qual: data.possuiAlergiaMedicamento ? data.alergiaMedicamentoQual || null : null,
    alojado: data.alojado,
    agencia: data.agencia || null,
    mae_nome: data.maeNome || null,
    mae_telefone: data.maeTelefone || null,
    mae_cpf: data.maeCpf || null,
    pai_nome: data.paiNome || null,
    pai_telefone: data.paiTelefone || null,
    pai_cpf: data.paiCpf || null,
    escola: data.escola || null,
    recebe_como_pf: data.recebeComoPf,
    pf_chave_pix_tipo: data.pfChavePixTipo || null,
    pf_chave_pix: data.pfChavePix || null,
    pf_banco: bancoResolvido.nome || null,
    pf_agencia: data.pfAgencia || null,
    pf_conta: data.pfConta || null,
    recebe_como_pj: data.recebeComoPj,
    empresa_imagem_nome: data.empresaImagemNome || null,
    empresa_imagem_cnpj: data.empresaImagemCnpj || null,
    empresa_imagem_chave_pix_tipo: data.empresaImagemChavePixTipo || null,
    empresa_imagem_chave_pix: data.empresaImagemChavePix || null,
  };
  if (fotoPath) updatePayload.foto_path = fotoPath;

  const { error } = await supabase.from("atletas").update(updatePayload).eq("id", id);

  if (error) {
    return { error: friendlyDbError(error), values: raw };
  }

  // Lança uma linha no histórico só quando o status muda de verdade — editar qualquer outro campo
  // do cadastro não deve criar um lançamento repetido (ver comentário acima de `statusAntes`).
  if (statusAntes !== data.status) {
    await registrarStatusAtleta(supabase, id, data.status, hojeBrasilia());
  }

  revalidatePath("/atletas");
  revalidatePath(`/atletas/${id}`);
  redirect(`/atletas?categoria=${data.categoria}`);
}

export interface DeleteAtletaState {
  error?: string;
}

export async function deleteAtleta(
  _prevState: DeleteAtletaState,
  formData: FormData,
): Promise<DeleteAtletaState> {
  const id = String(formData.get("id") ?? "");
  const supabase = createClient();

  const { data } = await supabase.from("atletas").select("categoria").eq("id", id).maybeSingle();
  const categoria = (data as { categoria?: string } | null)?.categoria;

  const { error } = await supabase.from("atletas").delete().eq("id", id);

  if (error) {
    if (error.code === "23503") {
      return {
        error: "Não é possível excluir: este atleta ainda está vinculado a outro registro do sistema.",
      };
    }
    return { error: "Não foi possível excluir. Tente novamente." };
  }

  revalidatePath("/atletas");
  // Chamado agora de dentro do próprio cadastro (`/atletas/[id]`, ver `DeleteButton` no fim do
  // formulário de edição — a listagem virou uma grade de cards só de foto, sem botão de excluir) —
  // sem o redirect, a pessoa ficava numa tela de um atleta que acabou de apagar.
  redirect(categoria ? `/atletas?categoria=${categoria}` : "/atletas");
}

export interface AtivarDesativarAtletaFormState {
  error?: string;
  fieldErrors?: Record<string, string>;
}

/** Ativa/desativa um atleta (ver 0098_atleta_ativo.sql e docs/superpowers/specs/2026-11-04-
 * atletas-desativacao-transicao-pagamento-design.md) — independente do status esportivo (Liberado/
 * Depto. Médico/Transição/Dispensado). Mesmo padrão de `alternarStaffAtivo`
 * (app/staff-operacional/actions.ts): em vez de excluir, o cadastro fica marcado como inativo e
 * some da listagem por padrão (checkbox "Mostrar inativos"). Desde 05/11/2026 pede motivo
 * (desativar) ou observação (reativar) e fica registrado em `atletas_ativo_historico` — ver
 * `registrarAtivoAtleta`. Vale pra qualquer atleta, Profissional ou Base (mesmo botão na página
 * "Ver atleta" pras duas categorias). */
export async function alternarAtletaAtivoComMotivo(
  _prevState: AtivarDesativarAtletaFormState,
  formData: FormData,
): Promise<AtivarDesativarAtletaFormState> {
  const id = String(formData.get("id") ?? "");
  if (!id) return { error: "Atleta inválido." };

  const raw = {
    ativo: String(formData.get("ativo") ?? ""),
    motivo: String(formData.get("motivo") ?? "") || undefined,
    motivoOutro: String(formData.get("motivoOutro") ?? ""),
    observacao: String(formData.get("observacao") ?? ""),
  };
  const result = ativarDesativarAtletaSchema.safeParse(raw);
  if (!result.success) {
    const fieldErrors: Record<string, string> = {};
    for (const issue of result.error.issues) fieldErrors[String(issue.path[0])] = issue.message;
    return { fieldErrors };
  }

  const data = result.data;
  const novoValor = data.ativo === "true";
  // Motivo final gravado no histórico: o rótulo "outro" vira o texto digitado; os demais gravam o
  // próprio valor fixo (a tela de histórico resolve o rótulo pra exibir). Na reativação não há
  // motivo (`null`) — só a observação.
  const motivoGravado = novoValor ? null : data.motivo === "outro" ? (data.motivoOutro ?? "").trim() : data.motivo ?? null;
  const observacaoGravada = data.observacao?.trim() || null;

  const supabase = createClient();
  const { error } = await registrarAtivoAtleta(supabase, id, novoValor, motivoGravado, observacaoGravada, hojeBrasilia());
  if (error) return { error };

  revalidatePath("/atletas");
  revalidatePath(`/atletas/${id}/ver`);
  return {};
}

/** Linha do tempo de ativo/inativo completa de um atleta — mesmo padrão de `buscarHistoricoStatus`
 * (app/departamento-medico/fisioterapia/[atletaId]/actions.ts): busca sob demanda, não vem
 * pré-carregada na página. */
export async function buscarHistoricoAtivo(atletaId: string): Promise<AtletaAtivoHistoricoRow[]> {
  const supabase = createClient();
  const { data } = await supabase
    .from("atletas_ativo_historico")
    .select("*")
    .eq("atleta_id", atletaId)
    .order("data", { ascending: false });
  return (data ?? []) as AtletaAtivoHistoricoRow[];
}

export interface TransitarCategoriaFormState {
  error?: string;
}

/** "Transitar atleta" — troca a categoria de QUALQUER atleta (Base ou Profissional), inclusive
 * promovendo/rebaixando pro Profissional (ver docs/superpowers/specs/2026-11-04-atletas-
 * desativacao-transicao-pagamento-design.md). Só quem tem `pode_transitar_categoria_atleta` (ou é
 * master) pode chamar — checagem sempre no servidor, nunca só escondendo o botão no client (mesmo
 * princípio de `salvarParecerCaptacao`/`salvarRelatorioDispensaTreinador`). Sem motivo, sem
 * histórico — é uma troca direta (decisão do Mateus em 05/11/2026).
 *
 * Desde 14/11/2026, cruzar a fronteira Base↔Profissional é reservado ao "master" mesmo que a
 * pessoa tenha `pode_transitar_categoria_atleta` — ver `cruzaFronteiraBaseProfissional` em
 * lib/auth/role.ts. Não existe (nem vai existir) um perfil "Gerente do Profissional": dentro do
 * mesmo lado da fronteira, a permissão normal continua valendo igual. */
export async function transitarCategoriaAtleta(
  _prevState: TransitarCategoriaFormState,
  formData: FormData,
): Promise<TransitarCategoriaFormState> {
  const supabase = createClient();
  if (!(await getPodeTransitarCategoriaAtleta(supabase))) {
    return { error: "Você não tem permissão para fazer isso." };
  }

  const atletaId = String(formData.get("atletaId") ?? "");
  const novaCategoria = String(formData.get("novaCategoria") ?? "");
  if (!atletaId) return { error: "Atleta inválido." };
  if (!ehCategoriaAtletaValida(novaCategoria)) return { error: "Escolha uma categoria válida." };

  const { data: atletaAtual } = await supabase.from("atletas").select("categoria").eq("id", atletaId).maybeSingle();
  if (!atletaAtual) return { error: "Atleta não encontrado." };
  if (atletaAtual.categoria === novaCategoria) return { error: "O atleta já está nessa categoria." };

  if (cruzaFronteiraBaseProfissional(atletaAtual.categoria, novaCategoria) && !(await isMaster(supabase))) {
    return { error: "Só o Master pode transitar um atleta entre o Futebol de Base e o Profissional." };
  }

  const { error } = await supabase.from("atletas").update({ categoria: novaCategoria }).eq("id", atletaId);
  if (error) return { error: `Não foi possível trocar a categoria. Tente novamente. (${error.message})` };

  revalidatePath("/atletas");
  revalidatePath(`/atletas/${atletaId}/ver`);
  revalidatePath(`/atletas/${atletaId}`);
  return {};
}

/** Liga/desliga a Ficha de Cadastro pública (`/cadastro-atleta-base`) — recurso só da Base (desde
 * o ajuste de 19/08, essa tela cria/edita atletas do clube direto pelo link público, sem relação
 * com a Captação — ver docs/superpowers/specs/2026-08-19-captacao-atletas-separacao-design.md).
 * Sem uso esperado fora da Base, mas a função em si não depende de categoria nenhuma. */
export async function alternarFichaCadastroAtletaBase(formData: FormData): Promise<void> {
  const id = String(formData.get("id") ?? "");
  const novoValor = String(formData.get("novoValor") ?? "") === "true";
  if (!id) return;

  const supabase = createClient();
  await supabase
    .from("configuracoes_cadastro_atleta_base")
    .update({ cadastro_publico_ativo: novoValor })
    .eq("id", id);

  revalidatePath("/atletas");
  revalidatePath("/cadastro-atleta-base");
}

export interface ContatoEmergenciaFormState {
  error?: string;
  success?: boolean;
}

/** Adiciona um contato de emergência (Nome/Parentesco/Contato) — lista, pode haver mais de um por
 * atleta (ver docs/superpowers/specs/2026-10-16-atleta-dados-pessoais-design.md). Mesmo padrão de
 * `adicionarDocumento` (app/atletas/[id]/documentacao/actions.ts), sem upload de arquivo. */
export async function adicionarContatoEmergencia(
  _prevState: ContatoEmergenciaFormState,
  formData: FormData,
): Promise<ContatoEmergenciaFormState> {
  const atletaId = String(formData.get("atletaId") ?? "");
  if (!atletaId) return { error: "Atleta não identificado. Recarregue a página e tente novamente." };

  const result = atletaContatoEmergenciaSchema.safeParse({
    nome: String(formData.get("nome") ?? ""),
    parentesco: String(formData.get("parentesco") ?? ""),
    contato: String(formData.get("contato") ?? ""),
  });
  if (!result.success) {
    return { error: result.error.issues[0]?.message ?? "Dados inválidos." };
  }

  const supabase = createClient();
  const { error } = await supabase.from("atleta_contatos_emergencia").insert({
    atleta_id: atletaId,
    nome: result.data.nome,
    parentesco: result.data.parentesco || null,
    contato: result.data.contato || null,
  });

  if (error) return { error: "Não foi possível salvar o contato. Tente novamente." };

  revalidatePath(`/atletas/${atletaId}`);
  return { success: true };
}

export async function removerContatoEmergencia(formData: FormData): Promise<void> {
  const id = String(formData.get("id") ?? "");
  if (!id) return;

  const supabase = createClient();
  const { data: contato } = await supabase
    .from("atleta_contatos_emergencia")
    .select("atleta_id")
    .eq("id", id)
    .single();

  await supabase.from("atleta_contatos_emergencia").delete().eq("id", id);

  if (contato) revalidatePath(`/atletas/${(contato as { atleta_id: string }).atleta_id}`);
}

export interface AnotacaoFormState {
  error?: string;
  success?: boolean;
}

/** Adiciona uma anotação ao histórico do atleta (aba "Anotações") — texto livre, nunca editado
 * depois de criado. Autor nunca vem do formulário: sempre o perfil logado. Também escrita pelo
 * Treinador (ação própria, `adicionarAnotacaoTreinador` em `app/treinador/atletas/actions.ts`,
 * checagem de categoria diferente). Ver docs/superpowers/specs/2026-10-27-ficha-atleta-dossie-
 * anotacoes-design.md. */
export async function adicionarAnotacao(
  _prevState: AnotacaoFormState,
  formData: FormData,
): Promise<AnotacaoFormState> {
  const atletaId = String(formData.get("atletaId") ?? "");
  if (!atletaId) return { error: "Atleta não identificado. Recarregue a página e tente novamente." };

  const result = atletaAnotacaoSchema.safeParse({ texto: String(formData.get("texto") ?? "") });
  if (!result.success) return { error: result.error.issues[0]?.message ?? "Dados inválidos." };

  const supabase = createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  const nomeAtual = await nomeDaContaAtual(supabase);

  const { error } = await supabase.from("atleta_anotacoes").insert({
    atleta_id: atletaId,
    texto: result.data.texto,
    criado_por_perfil_id: user?.id ?? null,
    criado_por_nome: nomeAtual,
  });

  if (error) return { error: "Não foi possível salvar a anotação. Tente novamente." };

  revalidatePath(`/atletas/${atletaId}/anotacoes`);
  return { success: true };
}

/** Apaga uma anotação — só quem é "master" (ver docs/superpowers/specs/2026-10-27-ficha-atleta-
 * dossie-anotacoes-design.md, "Exclusão"). A tela já esconde o botão pra quem não é master; esta
 * checagem no servidor é a que de fato impede a exclusão, não só a tela. */
export async function removerAnotacao(formData: FormData): Promise<void> {
  const id = String(formData.get("id") ?? "");
  if (!id) return;

  const supabase = createClient();
  if (!(await isMaster(supabase))) return;

  const { data: anotacao } = await supabase.from("atleta_anotacoes").select("atleta_id").eq("id", id).single();

  await supabase.from("atleta_anotacoes").delete().eq("id", id);

  if (anotacao) revalidatePath(`/atletas/${(anotacao as { atleta_id: string }).atleta_id}/anotacoes`);
}
