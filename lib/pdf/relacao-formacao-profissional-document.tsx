import React from "react";
import { Document, Page, Text, View, Image, StyleSheet } from "@react-pdf/renderer";
import { CORES, DepartamentoEyebrow, DocumentoFooter, formatDataBr, sharedStyles, type LogoSrc } from "./logistica-shared";
import { categoriaAtletaLabel } from "@/lib/auth/categorias-base";
import { agruparPorCategoria, type AtletaParaRelacao, type LinhaRelacao } from "@/lib/futebol/relacao-formacao-profissional";
import { ATLETA_BASE_TIPO_CONTRATO_OPTIONS, STAFF_CHAVE_PIX_TIPOS } from "@/lib/validation/schemas";
import { formatCPF } from "@/lib/validation/cpf";

/**
 * Relação de Atletas (Formação e Profissional) pro Financeiro/Controladoria — ver
 * docs/superpowers/specs/2026-11-26-relacao-formacao-profissional-design.md. Duas tabelas de
 * colunas FIXAS (diferente de `relatorio-avulso-document.tsx`/`relacao-atletas-base-document.tsx`,
 * cujas colunas são escolhidas pelo usuário) — por isso landscape direto, sem a lógica de
 * `decidirOrientacao`.
 *
 * Desde 02/12/2026 (pedido do Mateus, documento que vai pro financeiro): dentro de cada bloco, as
 * linhas vêm separadas em sub-grupos por categoria (ver `agruparPorCategoria`, `TabelaBloco` abaixo)
 * e a Formação deixou de detalhar as 5 rubricas (Salário CTPS etc.) — mostra só "Valor Total" (ver
 * `COLUNAS_FORMACAO` vs. `COLUNAS_PROFISSIONAL`).
 *
 * Mesma data, 2ª rodada de ajuste (Mateus viu o PDF de verdade e mandou print): a coluna
 * "Observação" saiu de vez (não ficou sendo usada na prática) e "Dados de pagamento" deixou de ser
 * um texto só (`PF: Banco, Ag X, Cc Y · PIX (tipo): chave` tudo junto, ver versão anterior deste
 * arquivo) — virou colunas de verdade, como a tela/Excel já fazem (ver `page.tsx`/`export/
 * route.ts`). Em A4 paisagem não cabem as mesmas 9 colunas separadas que a tela/Excel usam sem ficar
 * ilegível, então aqui PF e PJ ficam cada um com 2 colunas (identificação bancária + chave PIX) em
 * vez de 9 — o suficiente pra não misturar mais PF e PJ no mesmo texto, sem estourar a largura da
 * página. A Profissional (16 colunas ao todo, o dobro da Formação) usa fonte um pouco menor
 * (`compacto` em `TabelaBloco`) e cabeçalhos abreviados (Categ., Nasc., Contrato, Bonif., Dir.
 * Imagem...) — um rótulo por extenso numa coluna estreita foi exatamente o que vazava por cima da
 * coluna vizinha antes ("CATEGORIAICPF", "BONIFICAÇÃAUXÍLIO" no print que o Mateus mandou).
 *
 * 03/12/2026 (3ª rodada): as colunas de PJ (Empresa/CNPJ, Chave PIX) só aparecem na tabela quando
 * pelo menos um atleta do bloco recebe como PJ (ver `temPj`/`colunasVisiveis`) — do contrário
 * ficavam em branco mas continuavam reservando largura, como uma faixa vazia no meio da página.
 * Cada tabela ganhou um subtotal de "Valor Total" por categoria e um total geral no fim (ver
 * `subtotalRow`/`totalGeralRow`). E a função que inseria um espaço de largura zero pra forçar
 * quebra de linha em chave PIX aleatória/e-mail comprido foi removida — a fonte Helvetica do PDF
 * não tem esse glyph e alguns leitores de PDF (o do Mateus incluso) renderizavam um espaço visível
 * no meio de CPF/conta/telefone, parecendo erro de digitação (ver nota antes de `textoBancoPf`).
 */

function formatMoeda(valor: number): string {
  return valor.toLocaleString("pt-BR", { style: "currency", currency: "BRL" });
}

/** Mesma formatação, sem o prefixo "R$" — usado só nas 5 rubricas do Profissional (colunas
 * estreitas de propósito, ver nota de `COLUNAS_PROFISSIONAL`): o símbolo já fica implícito pelo
 * cabeçalho da coluna, e tirar esses 3 caracteres repetidos em toda linha é o que sobra espaço
 * suficiente pra "R$ 12.000,00" caber sem estourar a coluna vizinha. "Valor Total" (o resumo da
 * linha) continua com o "R$" de sempre nos dois blocos. */
function formatValorCompacto(valor: number): string {
  return valor.toLocaleString("pt-BR", { minimumFractionDigits: 2, maximumFractionDigits: 2 });
}

function tipoContratoLabel(valor: string): string {
  return ATLETA_BASE_TIPO_CONTRATO_OPTIONS.find((o) => o.value === valor)?.label ?? valor;
}

function pixTipoLabel(valor: string | null): string | null {
  if (!valor) return null;
  return STAFF_CHAVE_PIX_TIPOS.find((o) => o.value === valor)?.label ?? valor;
}

// Até 03/12/2026 esta função inseria um espaço de largura zero (​) depois de `. / - @`, pra
// forçar um ponto de quebra em chave PIX aleatória (UUID) ou e-mail comprido sem espaço nenhum (o
// react-pdf só quebra linha em espaço de verdade, e a hifenização automática está desligada
// globalmente — regra em português, ver `logistica-shared.tsx`). Tirada depois que o Mateus mandou
// print do PDF de verdade: a fonte Helvetica (padrão do PDF, sem glyph pra esse caractere) não
// renderiza o ​ como realmente invisível em todo leitor de PDF — no do Mateus aparecia um
// espaço visível bem no meio de CPF/conta/telefone ("15358748- 7", "524. 610. 718- 37"), parecendo
// erro de digitação. Sem o truque, CPF/agência/conta/telefone (curtos, sem essa necessidade) voltam
// a aparecer certos; uma chave aleatória ou e-mail realmente longo (hoje nenhum atleta tem) pode
// estourar a coluna — como "Chave PIX (PF/PJ)" é sempre a última coluna visível da tabela (ver
// `COLUNAS_FORMACAO`/`COLUNAS_PROFISSIONAL`), isso vaza pra margem em branco da página, não por
// cima de outra coluna — o mesmo raciocínio já aceito pro e-mail longo antes dessa mudança.

/** "Banco" numa linha, "Agência" e "Conta" cada um na sua — pedido do Mateus em 03/12/2026 (ele viu
 * "Ag 0001 · Cc 94660277-3" junto numa linha só e achou que ainda tava "tudo junto"): agora cada
 * dado fica no seu próprio bloco/linha dentro da célula, igual o Empresa/CNPJ do PJ logo abaixo. */
function textoBancoPf(atleta: AtletaParaRelacao): string {
  if (!atleta.recebeComoPf) return "—";
  return `${atleta.pfBanco ?? "—"}\nAg: ${atleta.pfAgencia ?? "—"}\nCc: ${atleta.pfConta ?? "—"}`;
}

function textoPixPf(atleta: AtletaParaRelacao): string {
  if (!atleta.recebeComoPf || !atleta.pfChavePix) return "—";
  const tipo = pixTipoLabel(atleta.pfChavePixTipo);
  return tipo ? `${tipo}: ${atleta.pfChavePix}` : atleta.pfChavePix;
}

// "—" marca um dado que falta apesar de se aplicar (ex: PJ marcado mas CNPJ ainda não preenchido);
// "" (vazio) marca o que nem se aplica — pedido do Mateus em 02/12/2026: quem não recebe como PJ
// não precisa mostrar nada nessa área, nem um traço, já que a imensa maioria dos atletas só tem PF.
function textoEmpresaPj(atleta: AtletaParaRelacao): string {
  if (!atleta.recebeComoPj) return "";
  return `${atleta.empresaImagemNome ?? "—"}\n${atleta.empresaImagemCnpj ?? "—"}`;
}

function textoPixPj(atleta: AtletaParaRelacao): string {
  if (!atleta.recebeComoPj) return "";
  if (!atleta.empresaImagemChavePix) return "—";
  const tipo = pixTipoLabel(atleta.empresaImagemChavePixTipo);
  return tipo ? `${tipo}: ${atleta.empresaImagemChavePix}` : atleta.empresaImagemChavePix;
}

const styles = StyleSheet.create({
  headerLogo: { width: 50, height: 62, alignSelf: "center", objectFit: "contain", marginTop: 2 },
  titulo: {
    textAlign: "center",
    fontSize: 17,
    fontWeight: 700,
    color: CORES.grenaEscuro,
    marginTop: 8,
    textTransform: "uppercase",
    letterSpacing: 1,
  },
  subtitulo: { textAlign: "center", fontSize: 9, color: "#525252", marginTop: 4, marginBottom: 10 },
  secaoTitulo: {
    fontSize: 9.5,
    fontWeight: 700,
    color: "#404040",
    backgroundColor: "#EEF0F2",
    paddingVertical: 5,
    paddingHorizontal: 8,
    marginTop: 14,
  },
  tableHeaderRow: {
    flexDirection: "row",
    borderBottomWidth: 1,
    borderBottomColor: "#d4d4d4",
    paddingVertical: 5,
    paddingHorizontal: 8,
    backgroundColor: "#f5f5f5",
  },
  tableRow: {
    flexDirection: "row",
    borderBottomWidth: 0.5,
    borderBottomColor: "#e5e5e5",
    paddingVertical: 5,
    paddingHorizontal: 8,
  },
  headerCell: { fontSize: 6.5, fontWeight: 700, color: "#525252", textTransform: "uppercase", lineHeight: 1.25 },
  cell: { fontSize: 7.5, color: "#262626", lineHeight: 1.3 },
  cellNome: { fontSize: 8, fontWeight: 700, color: "#1f1f1f" },
  // Profissional tem o dobro de colunas da Formação (16 vs 11, ver `COLUNAS_PROFISSIONAL`) — fonte
  // um pouco menor só nessa tabela pra cada coluna estreita caber seu valor sem invadir a vizinha,
  // em vez de apertar ainda mais as larguras a ponto de "R$ 12.000,00" não caber em nenhuma delas.
  headerCellCompacta: { fontSize: 5.8, fontWeight: 700, color: "#525252", textTransform: "uppercase", lineHeight: 1.2 },
  cellCompacta: { fontSize: 6.6, color: "#262626", lineHeight: 1.25 },
  cellNomeCompacta: { fontSize: 7, fontWeight: 700, color: "#1f1f1f" },
  col: { paddingRight: 4, flexShrink: 0 },
  categoriaHeaderRow: {
    backgroundColor: "#FAFAF9",
    borderBottomWidth: 0.5,
    borderBottomColor: "#e5e5e5",
    paddingVertical: 3,
    paddingHorizontal: 8,
  },
  categoriaHeaderText: { fontSize: 7.5, fontWeight: 700, color: "#52525b", textTransform: "uppercase", letterSpacing: 0.5 },
  // Pedido do Mateus em 03/12/2026: subtotal (soma do Valor Total) de cada categoria, e depois um
  // total geral do bloco inteiro (Formação ou Profissional) — ver `TabelaBloco`.
  subtotalRow: {
    flexDirection: "row",
    paddingVertical: 3,
    paddingHorizontal: 8,
    borderBottomWidth: 0.5,
    borderBottomColor: "#e5e5e5",
  },
  subtotalTexto: { fontSize: 7, fontWeight: 700, color: "#52525b", fontStyle: "italic" },
  totalGeralRow: {
    flexDirection: "row",
    paddingVertical: 5,
    paddingHorizontal: 8,
    backgroundColor: "#EEF0F2",
    borderTopWidth: 1,
    borderTopColor: CORES.grena,
  },
  totalGeralTexto: { fontSize: 8, fontWeight: 700, color: CORES.grenaEscuro, textTransform: "uppercase" },
});

interface ColunaDef {
  chave: string;
  label: string;
  largura: number;
  valor: (l: LinhaRelacao) => string;
}

// Larguras pensadas pra caber em A4 paisagem (841.89 - 2*32 de padding da página - 2*8 de padding
// da linha = 761.89pt úteis, menos a folga de segurança abaixo dela pro texto não encostar na borda
// da página). A soma de larguras de cada tabela + 4pt de `col.paddingRight` por coluna fica sempre
// abaixo desse teto — ver comentário em cada tabela.
const COLUNAS_FORMACAO: ColunaDef[] = [
  { chave: "nome", label: "Nome", largura: 76, valor: (l) => l.atleta.nomeCompleto },
  { chave: "categoria", label: "Categ.", largura: 48, valor: (l) => categoriaAtletaLabel(l.atleta.categoria) },
  { chave: "cpf", label: "CPF", largura: 56, valor: (l) => (l.atleta.cpf ? formatCPF(l.atleta.cpf) : "—") },
  { chave: "nascimento", label: "Nasc.", largura: 42, valor: (l) => formatDataBr(l.atleta.dataNascimento) },
  { chave: "tipo", label: "Contrato", largura: 58, valor: (l) => tipoContratoLabel(l.contrato.tipo_contrato) },
  {
    chave: "vigencia",
    label: "Vigência",
    largura: 60,
    valor: (l) => `${formatDataBr(l.contrato.vigencia_inicio)} – ${formatDataBr(l.contrato.vigencia_fim)}`,
  },
  { chave: "total", label: "Valor Total", largura: 44, valor: (l) => formatMoeda(l.valorTotal) },
  { chave: "banco_pf", label: "Dados Bancários (PF)", largura: 70, valor: (l) => textoBancoPf(l.atleta) },
  { chave: "pix_pf", label: "Chave PIX (PF)", largura: 78, valor: (l) => textoPixPf(l.atleta) },
  { chave: "empresa_pj", label: "Empresa / CNPJ (PJ)", largura: 74, valor: (l) => textoEmpresaPj(l.atleta) },
  { chave: "pix_pj", label: "Chave PIX (PJ)", largura: 78, valor: (l) => textoPixPj(l.atleta) },
];
// 11 colunas: soma das larguras (684) + 11*4 de padding (44) = 728pt, dentro do teto de 761.89pt.

// Mesmas colunas de `COLUNAS_FORMACAO`, só que com as 5 rubricas no meio (Salário CTPS, Direito de
// Imagem, Bonificação, Auxílio Moradia e Outros) — por isso os demais campos (inclusive os de
// pagamento) ficam mais estreitos aqui pra sobrar espaço pras rubricas, os rótulos de cabeçalho vêm
// abreviados e a tabela inteira usa a fonte `compacto` (ver `TabelaBloco`).
const COLUNAS_PROFISSIONAL: ColunaDef[] = [
  { chave: "nome", label: "Nome", largura: 50, valor: (l) => l.atleta.nomeCompleto },
  { chave: "categoria", label: "Categ.", largura: 38, valor: (l) => categoriaAtletaLabel(l.atleta.categoria) },
  { chave: "cpf", label: "CPF", largura: 48, valor: (l) => (l.atleta.cpf ? formatCPF(l.atleta.cpf) : "—") },
  { chave: "nascimento", label: "Nasc.", largura: 34, valor: (l) => formatDataBr(l.atleta.dataNascimento) },
  {
    chave: "tipo",
    label: "Contrato",
    largura: 44,
    valor: (l) =>
      l.contrato.tipo_contrato === "emprestimo" && l.contrato.clube_origem
        ? `${tipoContratoLabel(l.contrato.tipo_contrato)} (${l.contrato.clube_origem})`
        : tipoContratoLabel(l.contrato.tipo_contrato),
  },
  {
    chave: "vigencia",
    label: "Vigência",
    largura: 44,
    valor: (l) => `${formatDataBr(l.contrato.vigencia_inicio)} – ${formatDataBr(l.contrato.vigencia_fim)}`,
  },
  { chave: "salario_ctps", label: "Sal. CTPS", largura: 36, valor: (l) => formatValorCompacto(l.contrato.salario_ctps) },
  { chave: "direito_imagem", label: "Dir. Imagem", largura: 36, valor: (l) => formatValorCompacto(l.contrato.direito_imagem) },
  { chave: "bonificacao", label: "Bonif.", largura: 30, valor: (l) => formatValorCompacto(l.contrato.bonificacao) },
  { chave: "auxilio_moradia", label: "Aux. Moradia", largura: 36, valor: (l) => formatValorCompacto(l.contrato.auxilio_moradia) },
  { chave: "outros", label: "Outros", largura: 28, valor: (l) => formatValorCompacto(l.contrato.outros) },
  { chave: "total", label: "Total", largura: 42, valor: (l) => formatMoeda(l.valorTotal) },
  { chave: "banco_pf", label: "Dados Bancários (PF)", largura: 52, valor: (l) => textoBancoPf(l.atleta) },
  { chave: "pix_pf", label: "Chave PIX (PF)", largura: 58, valor: (l) => textoPixPf(l.atleta) },
  { chave: "empresa_pj", label: "Empresa / CNPJ (PJ)", largura: 56, valor: (l) => textoEmpresaPj(l.atleta) },
  { chave: "pix_pj", label: "Chave PIX (PJ)", largura: 58, valor: (l) => textoPixPj(l.atleta) },
];
// 16 colunas: soma das larguras (690) + 16*4 de padding (64) = 754pt, dentro do teto de 761.89pt.

function TabelaBloco({
  titulo,
  linhas,
  colunas,
  compacto = false,
}: {
  titulo: string;
  linhas: LinhaRelacao[];
  colunas: ColunaDef[];
  /** Fonte um pouco menor (ver `headerCellCompacta`/`cellCompacta` acima) — usado só na tabela do
   * Profissional, com o dobro de colunas da Formação. */
  compacto?: boolean;
}) {
  const grupos = agruparPorCategoria(linhas);
  const estiloHeader = compacto ? styles.headerCellCompacta : styles.headerCell;
  const estiloCelula = compacto ? styles.cellCompacta : styles.cell;
  const estiloCelulaNome = compacto ? styles.cellNomeCompacta : styles.cellNome;
  // Pedido do Mateus em 02/12/2026 (3ª rodada): no PDF (ao contrário da tela, onde a coluna só
  // fica com a célula vazia) as colunas de PJ têm largura fixa — se ninguém nesta tabela recebe
  // como PJ, as duas colunas (Empresa/CNPJ e Chave PIX) ficavam inteiramente em branco mas
  // continuavam ocupando espaço, parecendo uma faixa vazia quebrada no meio da página. Como são as
  // duas últimas colunas da lista, tirá-las da tabela inteira (não só da célula) só encolhe a
  // tabela, sobrando uma margem em branco discreta à direita — sem precisar redistribuir largura.
  const temPj = linhas.some((l) => l.atleta.recebeComoPj);
  const colunasVisiveis = temPj ? colunas : colunas.filter((c) => c.chave !== "empresa_pj" && c.chave !== "pix_pj");
  // Pedido do Mateus em 03/12/2026: subtotal de "Valor Total" por categoria (logo depois das linhas
  // daquela categoria) e um total geral do bloco inteiro no fim da tabela.
  const totalGeral = linhas.reduce((soma, l) => soma + l.valorTotal, 0);
  return (
    <View>
      <Text style={styles.secaoTitulo}>
        {titulo} ({linhas.length})
      </Text>
      {linhas.length === 0 ? (
        <Text style={sharedStyles.emptyState}>Nenhum atleta nesta relação.</Text>
      ) : (
        <View style={sharedStyles.table}>
          <View style={styles.tableHeaderRow}>
            {colunasVisiveis.map((c) => (
              <Text key={c.chave} style={[styles.col, estiloHeader, { width: c.largura }]}>
                {c.label}
              </Text>
            ))}
          </View>
          {grupos.map((grupo) => {
            const subtotal = grupo.linhas.reduce((soma, l) => soma + l.valorTotal, 0);
            return (
              <View key={grupo.categoria}>
                <View style={styles.categoriaHeaderRow}>
                  <Text style={styles.categoriaHeaderText}>
                    {categoriaAtletaLabel(grupo.categoria)} ({grupo.linhas.length})
                  </Text>
                </View>
                {grupo.linhas.map((l) => (
                  <View style={styles.tableRow} key={l.atleta.id}>
                    {colunasVisiveis.map((c) => (
                      <Text key={c.chave} style={[styles.col, c.chave === "nome" ? estiloCelulaNome : estiloCelula, { width: c.largura }]}>
                        {c.valor(l)}
                      </Text>
                    ))}
                  </View>
                ))}
                <View style={styles.subtotalRow}>
                  {colunasVisiveis.map((c) => (
                    <Text key={c.chave} style={[styles.col, styles.subtotalTexto, { width: c.largura }]}>
                      {c.chave === "nome" ? `Subtotal — ${categoriaAtletaLabel(grupo.categoria)}` : c.chave === "total" ? formatMoeda(subtotal) : ""}
                    </Text>
                  ))}
                </View>
              </View>
            );
          })}
          <View style={styles.totalGeralRow}>
            {colunasVisiveis.map((c) => (
              <Text key={c.chave} style={[styles.col, styles.totalGeralTexto, { width: c.largura }]}>
                {c.chave === "nome" ? "Total geral" : c.chave === "total" ? formatMoeda(totalGeral) : ""}
              </Text>
            ))}
          </View>
        </View>
      )}
    </View>
  );
}

export function RelacaoFormacaoProfissionalDocument({
  juventusLogoSrc,
  formacao,
  profissional,
  geradoEm,
}: {
  juventusLogoSrc: LogoSrc;
  formacao: LinhaRelacao[];
  profissional: LinhaRelacao[];
  geradoEm: Date;
}) {
  return (
    <Document>
      <Page size="A4" orientation="landscape" style={sharedStyles.page}>
        <DepartamentoEyebrow departamento="base" />
        {juventusLogoSrc ? (
          // eslint-disable-next-line jsx-a11y/alt-text
          <Image style={styles.headerLogo} src={juventusLogoSrc as string} />
        ) : null}
        <Text style={styles.titulo}>Relação de Atletas — Formação e Profissional</Text>
        <Text style={styles.subtitulo}>Futebol de Base — Financeiro/Controladoria</Text>

        <TabelaBloco titulo="Formação" linhas={formacao} colunas={COLUNAS_FORMACAO} />
        <TabelaBloco titulo="Profissional" linhas={profissional} colunas={COLUNAS_PROFISSIONAL} compacto />

        <DocumentoFooter geradoEm={geradoEm} />
      </Page>
    </Document>
  );
}
