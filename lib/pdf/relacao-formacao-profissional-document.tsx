import React from "react";
import { Document, Page, Text, View, Image, StyleSheet } from "@react-pdf/renderer";
import { CORES, DepartamentoEyebrow, DocumentoFooter, formatDataBr, sharedStyles, type LogoSrc } from "./logistica-shared";
import { categoriaAtletaLabel } from "@/lib/auth/categorias-base";
import { agruparPorCategoria, evolucoesDoContrato, type AtletaParaRelacao, type LinhaRelacao } from "@/lib/futebol/relacao-formacao-profissional";
import { ATLETA_BASE_TIPO_CONTRATO_OPTIONS } from "@/lib/validation/schemas";
import { formatCPF } from "@/lib/validation/cpf";
import type { AtletaContratoEvolucaoSalarialRow, RubricaContrato } from "@/lib/supabase/types";

/**
 * Relação de Atletas (Formação e Profissional) pro Financeiro/Controladoria — ver
 * docs/superpowers/specs/2026-11-26-relacao-formacao-profissional-design.md. Duas tabelas de
 * colunas FIXAS (diferente de `relatorio-avulso-document.tsx`/`relacao-atletas-base-document.tsx`,
 * cujas colunas são escolhidas pelo usuário) — por isso landscape direto, sem a lógica de
 * `decidirOrientacao`: com as 5 rubricas + total + vigência já enchendo a largura mesmo em retrato.
 *
 * Categoria/Dados de pagamento/Observação (pedido do Mateus em 26/11/2026): na tela e no Excel cada
 * informação de PF/PJ é uma coluna própria (ver `page.tsx`/`export/route.ts`), mas aqui no PDF, em
 * A4 paisagem, não cabem mais ~9 colunas estreitas além das que já existem sem ficar ilegível — por
 * isso "Dados de pagamento" junta PF/PJ num texto só (`textoDadosPagamento`), e "Observação" (a
 * evolução salarial) passa a aparecer nos dois blocos, não só no Profissional, já que agora é uma
 * coluna comum às duas tabelas.
 *
 * Desde 02/12/2026 (pedido do Mateus, documento que vai pro financeiro): dentro de cada bloco, as
 * linhas vêm separadas em sub-grupos por categoria (ver `agruparPorCategoria`, `TabelaBloco` abaixo)
 * e a Formação deixou de detalhar as 5 rubricas (Salário CTPS etc.) — mostra só "Valor Total", já
 * que esse detalhamento continua só fazendo sentido pro Profissional (ver `COLUNAS_FORMACAO` vs.
 * `COLUNAS_PROFISSIONAL`). Isso sobrou largura na Formação, redistribuída pras colunas que ficam.
 */

const RUBRICA_LABEL: Record<RubricaContrato, string> = {
  salario_ctps: "Salário CTPS",
  direito_imagem: "Direito de Imagem",
  bonificacao: "Bonificação",
  auxilio_moradia: "Auxílio Moradia",
  outros: "Outros",
};

function formatMoeda(valor: number): string {
  return valor.toLocaleString("pt-BR", { style: "currency", currency: "BRL" });
}

function tipoContratoLabel(valor: string): string {
  return ATLETA_BASE_TIPO_CONTRATO_OPTIONS.find((o) => o.value === valor)?.label ?? valor;
}

function textoEvolucoes(evolucoes: AtletaContratoEvolucaoSalarialRow[]): string {
  if (evolucoes.length === 0) return "—";
  return evolucoes.map((e) => `${formatDataBr(e.data_vigencia)}: ${RUBRICA_LABEL[e.rubrica]} → ${formatMoeda(e.novo_valor)}`).join("\n");
}

function textoDadosPagamento(atleta: AtletaParaRelacao): string {
  const partes: string[] = [];
  if (atleta.recebeComoPf) {
    const pix = atleta.pfChavePix ? ` · PIX${atleta.pfChavePixTipo ? ` (${atleta.pfChavePixTipo})` : ""}: ${atleta.pfChavePix}` : "";
    partes.push(`PF: ${atleta.pfBanco ?? "—"}, Ag ${atleta.pfAgencia ?? "—"}, Cc ${atleta.pfConta ?? "—"}${pix}`);
  }
  if (atleta.recebeComoPj) {
    const pix = atleta.empresaImagemChavePix
      ? ` · PIX${atleta.empresaImagemChavePixTipo ? ` (${atleta.empresaImagemChavePixTipo})` : ""}: ${atleta.empresaImagemChavePix}`
      : "";
    partes.push(`PJ: ${atleta.empresaImagemNome ?? "—"} (${atleta.empresaImagemCnpj ?? "—"})${pix}`);
  }
  return partes.length === 0 ? "—" : partes.join("\n");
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
  headerCell: { fontSize: 7, fontWeight: 700, color: "#525252", textTransform: "uppercase" },
  cell: { fontSize: 7.5, color: "#262626" },
  cellNome: { fontSize: 8, fontWeight: 700, color: "#1f1f1f" },
  col: { paddingRight: 4, flexShrink: 0 },
  categoriaHeaderRow: {
    backgroundColor: "#FAFAF9",
    borderBottomWidth: 0.5,
    borderBottomColor: "#e5e5e5",
    paddingVertical: 3,
    paddingHorizontal: 8,
  },
  categoriaHeaderText: { fontSize: 7.5, fontWeight: 700, color: "#52525b", textTransform: "uppercase", letterSpacing: 0.5 },
});

interface ColunaDef {
  chave: string;
  label: string;
  largura: number;
  valor: (l: LinhaRelacao, evolucoes: AtletaContratoEvolucaoSalarialRow[]) => string;
}

// Larguras pensadas pra caber em A4 paisagem (841.89 - 2*32 de padding da página - 2*8 de padding
// da linha = 761.89pt úteis), com folga — ver nota de `flexShrink: 0` em `relatorio-avulso-
// document.tsx`: sem isso o motor de layout encolhe as colunas de volta, ignorando o piso definido
// aqui. Desde 02/12/2026 a Formação não detalha mais as 5 rubricas (só "Valor Total" — ver nota de
// topo do arquivo), o que sobrou ~214pt de largura, redistribuídos pras colunas que ficam (soma
// final ≈706pt, ainda com folga dentro do orçamento).
const COLUNAS_FORMACAO: ColunaDef[] = [
  { chave: "nome", label: "Nome", largura: 90, valor: (l) => l.atleta.nomeCompleto },
  { chave: "categoria", label: "Categoria", largura: 50, valor: (l) => categoriaAtletaLabel(l.atleta.categoria) },
  { chave: "cpf", label: "CPF", largura: 60, valor: (l) => (l.atleta.cpf ? formatCPF(l.atleta.cpf) : "—") },
  { chave: "nascimento", label: "Nascimento", largura: 46, valor: (l) => formatDataBr(l.atleta.dataNascimento) },
  { chave: "tipo", label: "Tipo de contrato", largura: 65, valor: (l) => tipoContratoLabel(l.contrato.tipo_contrato) },
  {
    chave: "vigencia",
    label: "Vigência",
    largura: 70,
    valor: (l) => `${formatDataBr(l.contrato.vigencia_inicio)} – ${formatDataBr(l.contrato.vigencia_fim)}`,
  },
  { chave: "total", label: "Valor Total", largura: 55, valor: (l) => formatMoeda(l.valorTotal) },
  { chave: "pagamento", label: "Dados de pagamento", largura: 160, valor: (l) => textoDadosPagamento(l.atleta) },
  { chave: "observacao", label: "Observação", largura: 110, valor: (_l, evolucoes) => textoEvolucoes(evolucoes) },
];

// Mesmas colunas de `COLUNAS_FORMACAO`, um pouco mais estreitas ainda (sobra mais espaço aqui já
// que "Tipo de contrato" costuma ser mais curto que na Formação, exceto quando leva o clube de
// origem do Empréstimo junto).
const COLUNAS_PROFISSIONAL: ColunaDef[] = [
  { chave: "nome", label: "Nome", largura: 72, valor: (l) => l.atleta.nomeCompleto },
  { chave: "categoria", label: "Categoria", largura: 36, valor: (l) => categoriaAtletaLabel(l.atleta.categoria) },
  { chave: "cpf", label: "CPF", largura: 56, valor: (l) => (l.atleta.cpf ? formatCPF(l.atleta.cpf) : "—") },
  { chave: "nascimento", label: "Nascimento", largura: 36, valor: (l) => formatDataBr(l.atleta.dataNascimento) },
  {
    chave: "tipo",
    label: "Tipo de contrato",
    largura: 50,
    valor: (l) =>
      l.contrato.tipo_contrato === "emprestimo" && l.contrato.clube_origem
        ? `${tipoContratoLabel(l.contrato.tipo_contrato)} (${l.contrato.clube_origem})`
        : tipoContratoLabel(l.contrato.tipo_contrato),
  },
  {
    chave: "vigencia",
    label: "Vigência",
    largura: 60,
    valor: (l) => `${formatDataBr(l.contrato.vigencia_inicio)} – ${formatDataBr(l.contrato.vigencia_fim)}`,
  },
  { chave: "salario_ctps", label: "Salário CTPS", largura: 38, valor: (l) => formatMoeda(l.contrato.salario_ctps) },
  { chave: "direito_imagem", label: "Direito de Imagem", largura: 38, valor: (l) => formatMoeda(l.contrato.direito_imagem) },
  { chave: "bonificacao", label: "Bonificação", largura: 38, valor: (l) => formatMoeda(l.contrato.bonificacao) },
  { chave: "auxilio_moradia", label: "Auxílio Moradia", largura: 38, valor: (l) => formatMoeda(l.contrato.auxilio_moradia) },
  { chave: "outros", label: "Outros", largura: 32, valor: (l) => formatMoeda(l.contrato.outros) },
  { chave: "total", label: "Valor Total", largura: 40, valor: (l) => formatMoeda(l.valorTotal) },
  { chave: "pagamento", label: "Dados de pagamento", largura: 130, valor: (l) => textoDadosPagamento(l.atleta) },
  { chave: "observacao", label: "Observação", largura: 70, valor: (_l, evolucoes) => textoEvolucoes(evolucoes) },
];

function TabelaBloco({
  titulo,
  linhas,
  colunas,
  todasEvolucoes,
}: {
  titulo: string;
  linhas: LinhaRelacao[];
  colunas: ColunaDef[];
  /** Todas as evoluções salariais já lançadas no sistema — a coluna "Observação" filtra pelo
   * `contrato_id` de cada linha na hora (ver `evolucoesDoContrato`). Comum aos dois blocos desde
   * 26/11/2026 (antes só existia no Profissional). */
  todasEvolucoes: AtletaContratoEvolucaoSalarialRow[];
}) {
  const grupos = agruparPorCategoria(linhas);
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
            {colunas.map((c) => (
              <Text key={c.chave} style={[styles.col, styles.headerCell, { width: c.largura }]}>
                {c.label}
              </Text>
            ))}
          </View>
          {grupos.map((grupo) => (
            <View key={grupo.categoria}>
              <View style={styles.categoriaHeaderRow}>
                <Text style={styles.categoriaHeaderText}>
                  {categoriaAtletaLabel(grupo.categoria)} ({grupo.linhas.length})
                </Text>
              </View>
              {grupo.linhas.map((l) => {
                const evolucoes = evolucoesDoContrato(l.contrato.id, todasEvolucoes);
                return (
                  <View style={styles.tableRow} key={l.atleta.id}>
                    {colunas.map((c) => (
                      <Text
                        key={c.chave}
                        style={[styles.col, c.chave === "nome" ? styles.cellNome : styles.cell, { width: c.largura }]}
                      >
                        {c.valor(l, evolucoes)}
                      </Text>
                    ))}
                  </View>
                );
              })}
            </View>
          ))}
        </View>
      )}
    </View>
  );
}

export function RelacaoFormacaoProfissionalDocument({
  juventusLogoSrc,
  formacao,
  profissional,
  evolucoes,
  geradoEm,
}: {
  juventusLogoSrc: LogoSrc;
  formacao: LinhaRelacao[];
  profissional: LinhaRelacao[];
  /** Todas as evoluções salariais já lançadas no sistema — cada tabela filtra pelo `contrato_id`
   * de cada linha na hora de montar a coluna "Observação" (ver `evolucoesDoContrato`). */
  evolucoes: AtletaContratoEvolucaoSalarialRow[];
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

        <TabelaBloco titulo="Formação" linhas={formacao} colunas={COLUNAS_FORMACAO} todasEvolucoes={evolucoes} />
        <TabelaBloco titulo="Profissional" linhas={profissional} colunas={COLUNAS_PROFISSIONAL} todasEvolucoes={evolucoes} />

        <DocumentoFooter geradoEm={geradoEm} />
      </Page>
    </Document>
  );
}
