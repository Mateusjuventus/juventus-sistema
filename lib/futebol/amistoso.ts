/**
 * Jogo amistoso — detectado pelo texto livre do campo "Competição" (`jogos.competicao`), não por um
 * campo/checkbox à parte. Pedido do Mateus em 10/12/2026: "quando for amistoso, ele não limitar a
 * convocação na parte dos reservas/suplentes" — perguntado se preferia um checkbox novo no cadastro
 * do jogo ou detectar pelo texto da Competição, Mateus escolheu usar a própria Competição ("Amistoso"
 * como valor do campo), então quem cadastra um amistoso digita/usa "Amistoso" ali.
 *
 * Comparação sem acento/case pra não depender de como foi digitado ("Amistoso", "amistoso",
 * "AMISTOSO" — todos contam) — usada em `ConvocacaoForm`/`ConvocacaoFormBase` pra liberar o limite
 * de reservas (o de titulares continua em 11, é regra de futebol, não documental).
 */
export function ehAmistoso(competicao: string): boolean {
  return competicao.trim().toLowerCase() === "amistoso";
}
