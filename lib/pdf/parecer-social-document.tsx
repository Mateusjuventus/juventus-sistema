import React from "react";
import { Document, Page, Text, View, Image, StyleSheet } from "@react-pdf/renderer";
import { CORES, DocumentoFooter, formatCarimbo, formatDataBr, sharedStyles, type LogoSrc } from "./logistica-shared";

/**
 * Parecer Social — documentação formal do acompanhamento da Assistência Social sobre um atleta da
 * Base (ver docs/superpowers/specs/2026-10-05-assistencia-social-e-demandas-design.md, Parte 1, e as
 * revisões de 10/12/2026). Reaproveita o mesmo padrão visual dos outros documentos oficiais do
 * Futebol de Base (caixas de identidade) — diferente do Relatório de Dispensa, aqui não há grade de
 * notas nem motivo de desligamento: o corpo é o histórico de atendimentos, em ordem cronológica.
 *
 * Desde 10/12/2026 o documento deixou de ter assinatura: era uma assinatura ÚNICA por atleta (nunca
 * refletia os atendimentos lançados depois dela — bug apontado pelo Mateus), e virou "identificar
 * quem foi o responsável pelos atendimentos" em vez disso (`criadoPorNome` em cada item do
 * histórico). Também passou a mostrar seções de Dados pessoais/Endereço/Contato de emergência —
 * cada uma OPCIONAL, escolhidas no modal antes de gerar (ver `gerar-parecer-social-button.tsx`).
 *
 * Revisão do mesmo dia (ainda 10/12/2026), depois do Mateus ver a tela ao vivo: "aparecer todos os
 * campos, tipo se eu não quiser o salário, eu tiro" — a seleção passou de 3 checkboxes por seção
 * inteira pra campo a campo (ver `lib/futebol/parecer-social-campos.ts`), então `dadosPessoais` virou
 * uma LISTA já filtrada pelos campos escolhidos (array vazio esconde a seção inteira, igual ao
 * padrão de `construirSecoesFichaAtleta` em `ficha-atleta.ts`) em vez de um objeto fixo com todos os
 * 8 campos. Endereço (atual/origem) e Contato de emergência também viraram independentes entre si
 * (cada um pode faltar sem desligar o outro) — `undefined` esconde, só `enderecoOrigem` carrega um
 * "mesmo que atual" calculado à parte da seleção (pode aparecer mesmo que "Endereço atual" não tenha
 * sido marcado).
 */

const styles = StyleSheet.create({
  headerRow: { flexDirection: "row", alignItems: "flex-start", gap: 14, marginBottom: 16 },
  foto: { width: 84, height: 104, borderRadius: 3, objectFit: "cover", borderWidth: 0.75, borderColor: "#c4c4c4" },
  fotoPlaceholder: {
    width: 84,
    height: 104,
    borderRadius: 3,
    backgroundColor: "#f5f5f5",
    borderWidth: 0.75,
    borderColor: "#c4c4c4",
  },
  tituloBox: { flex: 1, alignItems: "center", justifyContent: "center", paddingTop: 8 },
  tituloTexto: {
    fontSize: 19,
    fontWeight: 700,
    color: CORES.grenaEscuro,
    textTransform: "uppercase",
    letterSpacing: 1.2,
  },
  subtituloTexto: { fontSize: 10, color: "#404040", marginTop: 4, textTransform: "uppercase", letterSpacing: 0.8 },
  subtituloTextoSub: {
    fontSize: 8,
    color: "#737373",
    marginTop: 3,
    textTransform: "uppercase",
    letterSpacing: 0.6,
    textDecoration: "underline",
  },
  logo: { width: 52, height: 60, objectFit: "contain" },

  linhaCaixas: { flexDirection: "row", marginTop: -0.75 },
  caixa: { flex: 1, borderWidth: 0.75, borderColor: "#1a1a1a", marginLeft: -0.75 },
  caixaRotulo: {
    backgroundColor: CORES.grena,
    borderBottomWidth: 0.75,
    borderBottomColor: "#1a1a1a",
    paddingVertical: 3,
    fontSize: 7,
    fontWeight: 700,
    color: "#ffffff",
    textAlign: "center",
    textTransform: "uppercase",
    letterSpacing: 0.3,
  },
  caixaValor: { paddingVertical: 6, paddingHorizontal: 4, fontSize: 9, color: "#1a1a1a", textAlign: "center" },

  secaoTitulo: {
    fontSize: 10,
    fontWeight: 700,
    color: "#ffffff",
    backgroundColor: CORES.grena,
    paddingVertical: 5,
    paddingHorizontal: 8,
    marginTop: 14,
    textTransform: "uppercase",
    letterSpacing: 0.5,
  },

  campoLinha: { flexDirection: "row", flexWrap: "wrap", marginTop: 8, gap: 10 },
  campoBox: { minWidth: "28%" },
  campoLabel: { fontSize: 7, fontWeight: 700, color: "#737373", textTransform: "uppercase", letterSpacing: 0.3 },
  campoValor: { fontSize: 9, color: "#1a1a1a", marginTop: 1.5 },

  contatoBox: {
    flexDirection: "row",
    flexWrap: "wrap",
    gap: 10,
    borderWidth: 0.75,
    borderColor: "#e5e5e5",
    borderRadius: 2,
    marginTop: 6,
    padding: 6,
  },

  atendimentoBox: {
    borderWidth: 0.75,
    borderColor: "#d4d4d4",
    borderRadius: 2,
    marginTop: 8,
    padding: 8,
  },
  atendimentoData: { fontSize: 9, fontWeight: 700, color: CORES.grenaEscuro },
  atendimentoAnotacoes: { fontSize: 9, color: "#1a1a1a", marginTop: 4, lineHeight: 1.4 },
  atendimentoEncaminhamentoLabel: {
    fontSize: 7.5,
    fontWeight: 700,
    color: "#525252",
    textTransform: "uppercase",
    marginTop: 6,
  },
  atendimentoEncaminhamentoTexto: { fontSize: 8.5, color: "#404040", marginTop: 2, lineHeight: 1.4 },
  atendimentoAutor: { fontSize: 7.5, color: "#a3a3a3", marginTop: 6, fontStyle: "italic" },

  enderecoRotulo: { fontSize: 8, fontWeight: 700, color: "#525252", marginTop: 6 },
  enderecoValor: { fontSize: 9, color: "#1a1a1a", marginTop: 2 },
  enderecoMesmoQueAtual: { fontSize: 7.5, color: "#a3a3a3", marginTop: 4, fontStyle: "italic" },

  vazioTexto: { fontSize: 8.5, color: "#a3a3a3", marginTop: 8, fontStyle: "italic" },
});

function CaixaCampo({ label, valor, ultima }: { label: string; valor: string | null; ultima?: boolean }) {
  return (
    <View style={[styles.caixa, ultima ? { marginRight: -0.75 } : {}]}>
      <Text style={styles.caixaRotulo}>{label}</Text>
      <Text style={styles.caixaValor}>{valor ?? "—"}</Text>
    </View>
  );
}

function Campo({ label, valor }: { label: string; valor: string | null }) {
  return (
    <View style={styles.campoBox}>
      <Text style={styles.campoLabel}>{label}</Text>
      <Text style={styles.campoValor}>{valor && valor.trim() ? valor : "—"}</Text>
    </View>
  );
}

export interface ParecerSocialAtendimento {
  data: string;
  anotacoes: string;
  encaminhamento: string | null;
  /** Nome de quem registrou o atendimento (ver `criado_por_nome` em `assistencia_social_
   * atendimentos`) — `null` nos atendimentos lançados antes dessa coluna existir. */
  criadoPorNome: string | null;
}

export interface ParecerSocialAtleta {
  nome: string;
  dataNascimento: string | null;
  categoria: string | null;
}

/** Um campo de "Dados pessoais" já resolvido pro PDF (rota monta a lista só com os campos marcados
 * no modal — ver `lib/futebol/parecer-social-campos.ts`). */
export interface ParecerSocialCampoPessoal {
  label: string;
  valor: string | null;
}

export interface ParecerSocialContatoEmergencia {
  nome: string;
  parentesco: string | null;
  contato: string | null;
}

export function ParecerSocialDocument({
  juventusLogoSrc,
  fotoSrc,
  atleta,
  dadosPessoais,
  enderecoAtual,
  enderecoOrigem,
  contatosEmergencia,
  atendimentos,
  emitidoEm,
}: {
  juventusLogoSrc: LogoSrc;
  fotoSrc: LogoSrc;
  atleta: ParecerSocialAtleta;
  /** Lista já filtrada pelos campos marcados no modal — vazia esconde a seção "Dados pessoais"
   * inteira. */
  dadosPessoais: ParecerSocialCampoPessoal[];
  /** `undefined` = campo "Endereço atual" não marcado (linha some); `null`/string = marcado, com ou
   * sem valor cadastrado ("—" quando vazio). */
  enderecoAtual?: string | null;
  /** `undefined` = campo "Endereço de origem" não marcado. `mesmoQueAtual` é calculado a partir do
   * cadastro (independe de "Endereço atual" também estar marcado) — mesmo critério de sempre, pra
   * não repetir o endereço quando é idêntico. */
  enderecoOrigem?: { valor: string | null; mesmoQueAtual: boolean };
  /** `undefined` = campo não marcado (seção some); array (mesmo vazio) = marcado. */
  contatosEmergencia?: ParecerSocialContatoEmergencia[];
  atendimentos: ParecerSocialAtendimento[];
  emitidoEm: Date;
}) {
  const mostrarSecaoEndereco = enderecoAtual !== undefined || enderecoOrigem !== undefined;

  return (
    <Document>
      <Page size="A4" style={sharedStyles.page}>
        <View style={styles.headerRow}>
          {fotoSrc ? (
            // eslint-disable-next-line jsx-a11y/alt-text
            <Image style={styles.foto} src={fotoSrc as string} />
          ) : (
            <View style={styles.fotoPlaceholder} />
          )}
          <View style={styles.tituloBox}>
            <Text style={styles.tituloTexto}>Parecer Social</Text>
            <Text style={styles.subtituloTexto}>Acompanhamento da Assistência Social</Text>
            <Text style={styles.subtituloTextoSub}>Departamento de Futebol de Base</Text>
          </View>
          {juventusLogoSrc ? (
            // eslint-disable-next-line jsx-a11y/alt-text
            <Image style={styles.logo} src={juventusLogoSrc as string} />
          ) : null}
        </View>

        <View style={styles.linhaCaixas}>
          <CaixaCampo label="Nome do atleta" valor={atleta.nome} ultima />
        </View>
        <View style={styles.linhaCaixas}>
          <CaixaCampo label="Data de nascimento" valor={formatDataBr(atleta.dataNascimento)} />
          <CaixaCampo label="Categoria" valor={atleta.categoria} ultima />
        </View>

        {dadosPessoais.length > 0 ? (
          <>
            <Text style={styles.secaoTitulo}>Dados pessoais</Text>
            <View style={styles.campoLinha}>
              {dadosPessoais.map((campo, i) => (
                <Campo key={i} label={campo.label} valor={campo.valor} />
              ))}
            </View>
          </>
        ) : null}

        {mostrarSecaoEndereco ? (
          <>
            <Text style={styles.secaoTitulo}>Endereço</Text>
            {enderecoAtual !== undefined ? (
              <>
                <Text style={styles.enderecoRotulo}>Atual</Text>
                <Text style={styles.enderecoValor}>{enderecoAtual ?? "—"}</Text>
              </>
            ) : null}
            {enderecoOrigem !== undefined ? (
              enderecoOrigem.mesmoQueAtual ? (
                <Text style={styles.enderecoMesmoQueAtual}>O endereço de origem é o mesmo do atual.</Text>
              ) : (
                <>
                  <Text style={styles.enderecoRotulo}>Origem</Text>
                  <Text style={styles.enderecoValor}>{enderecoOrigem.valor ?? "—"}</Text>
                </>
              )
            ) : null}
          </>
        ) : null}

        {contatosEmergencia !== undefined ? (
          <>
            <Text style={styles.secaoTitulo}>Contato de emergência</Text>
            {contatosEmergencia.length === 0 ? (
              <Text style={styles.vazioTexto}>Nenhum contato de emergência cadastrado.</Text>
            ) : (
              contatosEmergencia.map((contato, i) => (
                <View style={styles.contatoBox} key={i}>
                  <Text style={{ fontSize: 9, fontWeight: 700, color: "#1a1a1a" }}>{contato.nome}</Text>
                  <Text style={{ fontSize: 9, color: "#525252" }}>{contato.parentesco ?? "—"}</Text>
                  <Text style={{ fontSize: 9, color: "#525252" }}>{contato.contato ?? "—"}</Text>
                </View>
              ))
            )}
          </>
        ) : null}

        <Text style={styles.secaoTitulo}>Histórico de atendimentos</Text>
        {atendimentos.length === 0 ? (
          <Text style={styles.vazioTexto}>Nenhum atendimento registrado até o momento.</Text>
        ) : (
          atendimentos.map((atendimento, i) => (
            <View style={styles.atendimentoBox} key={i} wrap={false}>
              <Text style={styles.atendimentoData}>{formatDataBr(atendimento.data)}</Text>
              <Text style={styles.atendimentoAnotacoes}>{atendimento.anotacoes}</Text>
              {atendimento.encaminhamento ? (
                <>
                  <Text style={styles.atendimentoEncaminhamentoLabel}>Encaminhamento</Text>
                  <Text style={styles.atendimentoEncaminhamentoTexto}>{atendimento.encaminhamento}</Text>
                </>
              ) : null}
              {atendimento.criadoPorNome ? (
                <Text style={styles.atendimentoAutor}>Atendido por {atendimento.criadoPorNome}</Text>
              ) : null}
            </View>
          ))
        )}

        <Text style={{ fontSize: 7, color: "#a3a3a3", textAlign: "center", marginTop: 10 }}>
          Emitido em {formatCarimbo(emitidoEm)}
        </Text>

        <DocumentoFooter geradoEm={emitidoEm} />
      </Page>
    </Document>
  );
}
