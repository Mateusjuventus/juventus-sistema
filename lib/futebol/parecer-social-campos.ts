/**
 * Campo a campo do Parecer Social em PDF — pedido do Mateus em 10/12/2026, depois de ver a telinha
 * de 3 seções inteiras (Dados pessoais/Endereço/Contato de emergência): "aparecer todos os campos,
 * tipo se eu não quiser o salário, eu tiro". Mesmo modelo de `lib/futebol/ficha-atleta.ts`
 * (`CAMPOS_FICHA_ATLETA_BASE`) — campo a campo, não por bloco inteiro, inclusive reaproveitando a
 * mesma ideia de lá de tratar "Endereço atual"/"Endereço de origem"/"Contato de emergência" como
 * campos individuais dentro da mesma lista (não seções à parte). "Atendimentos" fica de fora deste
 * catálogo de propósito — não é opcional (pedido anterior do Mateus pra nunca esquecer isso no
 * relatório), então nunca aparece como checkbox, sempre entra.
 *
 * Revisão de 10/12/2026 (mesmo dia): Mateus viu o modal e apontou "falta os demais dados" — o
 * catálogo inicial só cobria RG/CPF/telefone/email/naturalidade/escola/alergia/salário, mas a ficha
 * do atleta (`app/base/assistencia-social/[id]/page.tsx`) também mostra "Mora no alojamento do
 * clube" e o bloco "Responsáveis" (nome/telefone/email de mãe e pai) — todos entraram aqui também,
 * um campo por vez (mesma granularidade dos demais).
 */

export interface CampoParecerSocial {
  chave: string;
  label: string;
}

export const CAMPOS_PARECER_SOCIAL: CampoParecerSocial[] = [
  { chave: "rg", label: "RG" },
  { chave: "cpf", label: "CPF" },
  { chave: "telefone", label: "Telefone" },
  { chave: "email", label: "Email" },
  { chave: "naturalidade", label: "Naturalidade" },
  { chave: "escola", label: "Escola" },
  { chave: "alojamento", label: "Mora no alojamento do clube" },
  { chave: "alergia", label: "Alergia a medicamento" },
  { chave: "salario", label: "Salário (CTPS)" },
  { chave: "mae_nome", label: "Nome da mãe" },
  { chave: "mae_telefone", label: "Telefone da mãe" },
  { chave: "mae_email", label: "Email da mãe" },
  { chave: "pai_nome", label: "Nome do pai" },
  { chave: "pai_telefone", label: "Telefone do pai" },
  { chave: "pai_email", label: "Email do pai" },
  { chave: "endereco_atual", label: "Endereço atual" },
  { chave: "endereco_origem", label: "Endereço de origem" },
  { chave: "contato_emergencia", label: "Contato de emergência" },
];

/** Estado inicial do modal — todos os campos marcados, pra quem só clica "Gerar PDF" direto
 * continuar recebendo o parecer completo (mesmo espírito de `todosCamposFichaAtleta`). */
export function todosCamposParecerSocial(): Set<string> {
  return new Set(CAMPOS_PARECER_SOCIAL.map((c) => c.chave));
}

/** Serializa a seleção na query string do PDF (`campos=rg,cpf,...`). Com todos os campos marcados
 * (== parecer completo, igual a sempre) omite o parâmetro inteiro, pra não mudar o link de quem
 * nunca abriu o modal. */
export function camposParecerSocialParaQueryString(selecionados: Set<string>): string {
  if (selecionados.size >= CAMPOS_PARECER_SOCIAL.length) return "";
  return `campos=${[...selecionados].join(",")}`;
}

/** Caminho inverso — usado pela rota do PDF. Sem o parâmetro `campos` (link antigo, ou quem gerou
 * sem passar pelo modal), assume todos os campos marcados (parecer completo). */
export function camposParecerSocialDaQueryString(searchParams: URLSearchParams): Set<string> {
  const valor = searchParams.get("campos");
  if (valor === null) return todosCamposParecerSocial();
  return new Set(valor.split(",").filter(Boolean));
}
