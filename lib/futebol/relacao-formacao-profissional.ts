import type { AtletaContratoRow, AtletaContratoEvolucaoSalarialRow } from "@/lib/supabase/types";
import { atletaVisivelPorAtivo } from "./atletas-filtro";
import { CATEGORIAS_ATLETA } from "@/lib/auth/categorias-base";

/**
 * Lógica pura (sem Supabase) da Relação de Atletas (Formação e Profissional) pro Financeiro/
 * Controladoria — ver docs/superpowers/specs/2026-11-26-relacao-formacao-profissional-design.md.
 * Quem chama (página e rotas de PDF/Excel) busca `atletas`/`atleta_contratos`/`atleta_contrato_
 * evolucao_salarial`/exceções no Supabase e monta `AtletaParaRelacao[]`; este módulo só decide quem
 * entra, como agrupar e como calcular os totais — extraído puro pra poder ser testado sem bater no
 * banco nem renderizar PDF.
 */

/** Só os campos que este módulo realmente usa de `AtletaRow`, mais o contrato vigente já resolvido
 * (ou `null`, quando o atleta não tem nenhum contrato vigente lançado). */
export interface AtletaParaRelacao {
  id: string;
  nomeCompleto: string;
  cpf: string;
  dataNascimento: string;
  status: string;
  ativo: boolean;
  categoria: string;
  contratoVigente: AtletaContratoRow | null;
  /** Dados de pagamento do atleta (ver 0163_atletas_dados_pagamento_pf_pj.sql) — pedido do Mateus em
   * 26/11/2026 pra aparecer na Relação (tela/PDF/Excel), uma coluna por informação da conta. PF e PJ
   * são independentes (podem estar as duas marcadas); cada atleta normalmente só preenche um dos
   * dois blocos. */
  recebeComoPf: boolean;
  pfBanco: string | null;
  pfAgencia: string | null;
  pfConta: string | null;
  pfChavePixTipo: string | null;
  pfChavePix: string | null;
  recebeComoPj: boolean;
  empresaImagemNome: string | null;
  empresaImagemCnpj: string | null;
  empresaImagemChavePixTipo: string | null;
  empresaImagemChavePix: string | null;
}

export type TipoExcecao = "incluir" | "excluir";

export interface ExcecaoRelacao {
  atletaId: string;
  tipo: TipoExcecao;
}

const TIPOS_CONTRATO_RELACAO = ["formacao", "definitivo", "emprestimo"] as const;

/** Critério automático (ver spec, "Decisões"): categoria de Base (não "profissional"), contrato
 * vigente de Formação/Definitivo/Empréstimo (Amador e Iniciação ficam de fora), status diferente de
 * "dispensado" (Relatório de Dispensa formal) e `ativo === true`. Reusa `atletaVisivelPorAtivo`
 * (mesma regra que já esconde atleta inativo em todo o resto do sistema) em vez de checar `ativo` à
 * mão aqui — mesmo padrão, não duplicado. */
export function atletaEhCandidatoAutomatico(atleta: AtletaParaRelacao): boolean {
  if (atleta.categoria === "profissional") return false;
  if (atleta.status === "dispensado") return false;
  if (!atletaVisivelPorAtivo(atleta.ativo, false)) return false;
  const tipo = atleta.contratoVigente?.tipo_contrato;
  return tipo != null && (TIPOS_CONTRATO_RELACAO as readonly string[]).includes(tipo);
}

/** `(candidatos automáticos ∪ exceções 'incluir') − exceções 'excluir'` — ver spec, "Mecanismo de
 * exceções". `todosOsAtletas` precisa cobrir todo atleta candidato a uma exceção 'incluir' (não só
 * os candidatos automáticos), já que o objetivo da exceção é incluir alguém que o automático não
 * pegaria (outra categoria, outro tipo de contrato, até dispensado/inativo). Uma exceção cujo
 * `atletaId` não bate com ninguém em `todosOsAtletas` simplesmente não tem efeito (não derruba nem
 * silenciosamente "inventa" um atleta). */
export function calcularListaFinal(todosOsAtletas: AtletaParaRelacao[], excecoes: ExcecaoRelacao[]): AtletaParaRelacao[] {
  const incluirIds = new Set(excecoes.filter((e) => e.tipo === "incluir").map((e) => e.atletaId));
  const excluirIds = new Set(excecoes.filter((e) => e.tipo === "excluir").map((e) => e.atletaId));
  return todosOsAtletas.filter((a) => (atletaEhCandidatoAutomatico(a) || incluirIds.has(a.id)) && !excluirIds.has(a.id));
}

export interface LinhaRelacao {
  atleta: AtletaParaRelacao;
  contrato: AtletaContratoRow;
  valorTotal: number;
}

function ehBlocoFormacao(contrato: AtletaContratoRow): boolean {
  return contrato.tipo_contrato === "formacao";
}

/** Soma as 5 rubricas — mesma conta que o formulário de Contrato já faz no client pra mostrar "Valor
 * total" (ver `ContratoForm`), replicada aqui em JS puro pro PDF/Excel.
 *
 * 03/12/2026 — contrato tipo "formacao" sempre tem essas 5 rubricas zeradas (não se aplicam); quem
 * tem valor de verdade nesse caso é a Bolsa de aprendizagem (campo fora de `RubricaContrato`, só
 * existe no contrato de Formação). Até agora essa função ignorava isso e qualquer atleta de Formação
 * pago só por Bolsa de aprendizagem aparecia com "Valor Total" R$ 0,00 na Relação (tela/PDF/Excel) —
 * reportado pelo Mateus com o caso do Nicolas Silva Rubim (Bolsa de R$ 200,00 cadastrada, Relação
 * mostrando R$ 0,00). Mesmo ajuste já existia em `lib/futebol/financeiro.ts`/`financeiro-base.ts`
 * (Gasto Geral) desde 17/11/2026 — a Bolsa de aprendizagem substitui as 5 rubricas nesse caso, nunca
 * soma com elas. */
export function valorTotalContrato(c: AtletaContratoRow): number {
  if (c.tipo_contrato === "formacao") return c.bolsa_aprendizagem;
  return c.salario_ctps + c.direito_imagem + c.bonificacao + c.auxilio_moradia + c.outros;
}

/** Agrupa a lista final em Formação/Profissional, ordenado por nome dentro de cada bloco. Atletas
 * sem `contratoVigente` ficam de fora dos dois blocos (não tem rubrica nem tipo pra mostrar) — só
 * pode acontecer via uma exceção 'incluir' manual num atleta sem contrato vigente nenhum, já que
 * `atletaEhCandidatoAutomatico` nunca deixa passar quem não tem. Ver `atletasSemContratoParaAviso`
 * pra avisar esse caso na tela em vez de ele simplesmente sumir sem explicação. */
export function agruparPorBloco(lista: AtletaParaRelacao[]): { formacao: LinhaRelacao[]; profissional: LinhaRelacao[] } {
  const comContrato = lista.filter(
    (a): a is AtletaParaRelacao & { contratoVigente: AtletaContratoRow } => a.contratoVigente != null,
  );
  const linhas: LinhaRelacao[] = comContrato.map((a) => ({
    atleta: a,
    contrato: a.contratoVigente,
    valorTotal: valorTotalContrato(a.contratoVigente),
  }));
  const porNome = (a: LinhaRelacao, b: LinhaRelacao) => a.atleta.nomeCompleto.localeCompare(b.atleta.nomeCompleto, "pt-BR");
  return {
    formacao: linhas.filter((l) => ehBlocoFormacao(l.contrato)).sort(porNome),
    profissional: linhas.filter((l) => !ehBlocoFormacao(l.contrato)).sort(porNome),
  };
}

/** Atletas que entraram pela exceção 'incluir' mas não têm contrato vigente nenhum — ver nota de
 * `agruparPorBloco` acima. A tela mostra esta lista separada em vez de deixar esse atleta sumir da
 * relação sem explicação. */
export function atletasSemContratoParaAviso(lista: AtletaParaRelacao[]): AtletaParaRelacao[] {
  return lista.filter((a) => a.contratoVigente == null);
}

export interface GrupoPorCategoria {
  categoria: string;
  linhas: LinhaRelacao[];
}

/** Separa as linhas de um bloco (Formação ou Profissional) em sub-grupos pela `categoria` do
 * atleta, na ordem canônica de `CATEGORIAS_ATLETA` (Profissional primeiro, depois Sub-20 até
 * Sub-11) — pedido do Mateus em 02/12/2026 pro documento que vai pro financeiro ficar "separado e
 * agrupado por categoria" nos dois blocos. Dentro de cada grupo a ordem de `linhas` é preservada
 * (já vem por nome de `agruparPorBloco`), então não precisa reordenar aqui. Categorias sem nenhuma
 * linha simplesmente não aparecem (sem grupo vazio sobrando no meio do documento). */
export function agruparPorCategoria(linhas: LinhaRelacao[]): GrupoPorCategoria[] {
  const porCategoria = new Map<string, LinhaRelacao[]>();
  for (const l of linhas) {
    const grupo = porCategoria.get(l.atleta.categoria);
    if (grupo) {
      grupo.push(l);
    } else {
      porCategoria.set(l.atleta.categoria, [l]);
    }
  }
  return CATEGORIAS_ATLETA.map((c) => c.value)
    .filter((categoria) => porCategoria.has(categoria))
    .map((categoria) => ({ categoria, linhas: porCategoria.get(categoria)! }));
}

/** Mudanças futuras agendadas de qualquer rubrica pra um contrato, ordenadas por data — usado na
 * coluna "Observação" (tela/PDF/Excel), comum aos dois blocos desde 26/11/2026 (Formação
 * normalmente não tem nenhuma, já que usa `bolsa_aprendizagem`, fora de `RubricaContrato`). Mostra
 * TODAS as mudanças futuras agendadas (não só a próxima), uma por linha. */
export function evolucoesDoContrato(
  contratoId: string,
  todasEvolucoes: AtletaContratoEvolucaoSalarialRow[],
): AtletaContratoEvolucaoSalarialRow[] {
  return todasEvolucoes.filter((e) => e.contrato_id === contratoId).sort((a, b) => a.data_vigencia.localeCompare(b.data_vigencia));
}
