import React from "react";
import { Document, Page, Text, View, Image, StyleSheet } from "@react-pdf/renderer";
import { CORES, DocumentoFooter, formatCarimbo, formatDataBr, sharedStyles, type LogoSrc } from "./logistica-shared";

/**
 * Parecer Social — documentação formal do acompanhamento da Assistência Social sobre um atleta da
 * Base (ver docs/superpowers/specs/2026-10-05-assistencia-social-e-demandas-design.md, Parte 1, e a
 * revisão de 10/12/2026). Reaproveita o mesmo padrão visual dos outros documentos oficiais do
 * Futebol de Base (caixas de identidade) — diferente do Relatório de Dispensa, aqui não há grade de
 * notas nem motivo de desligamento: o corpo é o histórico de atendimentos, em ordem cronológica.
 *
 * Desde 10/12/2026 o documento deixou de ter assinatura: era uma assinatura ÚNICA por atleta (nunca
 * refletia os atendimentos lançados depois dela — bug apontado pelo Mateus), e virou "identificar
 * quem foi o responsável pelos atendimentos" em vez disso (`criadoPorNome` em cada item do
 * histórico). Também passou a mostrar seções de Dados pessoais/Endereço/Contato de emergência —
 * cada uma OPCIONAL (`null` esconde a seção inteira), escolhidas na tela de configuração antes de
 * gerar (`app/base/assistencia-social/[id]/parecer/page.tsx`).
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

/** Seção "Dados pessoais" — toda opcional (a tela de configuração decide o que entra), nunca inclui
 * nenhum dado bancário/de pagamento (fora do alcance da Assistência Social). */
export interface ParecerSocialDadosPessoais {
  rg: string | null;
  cpf: string | null;
  telefone: string | null;
  email: string | null;
  naturalidade: string | null;
  escola: string | null;
  alergia: string | null;
  /** Salário (CTPS) do contrato vigente, já formatado em R$ — `null` quando não há contrato
   * vigente com valor lançado. */
  salario: string | null;
}

/** Seção "Endereço" — `origem` vem `null` quando é igual ao atual (mesmo critério já usado na
 * ficha/tela "Ver atleta"), e nesse caso o PDF mostra só o atual com um aviso, sem repetir. */
export interface ParecerSocialEndereco {
  atual: string | null;
  origem: string | null;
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
  endereco,
  contatosEmergencia,
  atendimentos,
  emitidoEm,
}: {
  juventusLogoSrc: LogoSrc;
  fotoSrc: LogoSrc;
  atleta: ParecerSocialAtleta;
  /** `null` esconde a seção inteira (desmarcada na tela de configuração). */
  dadosPessoais: ParecerSocialDadosPessoais | null;
  endereco: ParecerSocialEndereco | null;
  contatosEmergencia: ParecerSocialContatoEmergencia[] | null;
  atendimentos: ParecerSocialAtendimento[];
  emitidoEm: Date;
}) {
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

        {dadosPessoais ? (
          <>
            <Text style={styles.secaoTitulo}>Dados pessoais</Text>
            <View style={styles.campoLinha}>
              <Campo label="RG" valor={dadosPessoais.rg} />
              <Campo label="CPF" valor={dadosPessoais.cpf} />
              <Campo label="Telefone" valor={dadosPessoais.telefone} />
              <Campo label="Email" valor={dadosPessoais.email} />
              <Campo label="Naturalidade" valor={dadosPessoais.naturalidade} />
              <Campo label="Escola" valor={dadosPessoais.escola} />
              <Campo label="Alergia a medicamento" valor={dadosPessoais.alergia} />
              <Campo label="Salário (CTPS)" valor={dadosPessoais.salario} />
            </View>
          </>
        ) : null}

        {endereco ? (
          <>
            <Text style={styles.secaoTitulo}>Endereço</Text>
            <Text style={{ fontSize: 8, fontWeight: 700, color: "#525252", marginTop: 6 }}>Atual</Text>
            <Text style={{ fontSize: 9, color: "#1a1a1a", marginTop: 2 }}>{endereco.atual ?? "—"}</Text>
            {endereco.origem ? (
              <>
                <Text style={{ fontSize: 8, fontWeight: 700, color: "#525252", marginTop: 6 }}>Origem</Text>
                <Text style={{ fontSize: 9, color: "#1a1a1a", marginTop: 2 }}>{endereco.origem}</Text>
              </>
            ) : (
              <Text style={{ fontSize: 7.5, color: "#a3a3a3", marginTop: 4, fontStyle: "italic" }}>
                O endereço de origem é o mesmo do atual.
              </Text>
            )}
          </>
        ) : null}

        {contatosEmergencia ? (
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
