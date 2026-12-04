import React from "react";
import { Document, Page, Text, View, Image, StyleSheet } from "@react-pdf/renderer";
import { CORES, DepartamentoEyebrow, DocumentoFooter, formatDataBr, sharedStyles, type LogoSrc } from "./logistica-shared";
import { categoriaAtletaLabel } from "../auth/categorias-base";
import { agruparPorCategoria, type AtletaParaRelacao, type LinhaRelacao } from "../futebol/relacao-formacao-profissional";
import { ATLETA_BASE_TIPO_CONTRATO_OPTIONS, STAFF_CHAVE_PIX_TIPOS } from "../validation/schemas";
import { formatCPF } from "../validation/cpf";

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

/** Pedido do Mateus em 03/12/2026 (2ª vez no mesmo dia): ele mandou print do PDF de verdade e viu
 * Banco/Agência/Conta ainda em 3 linhas dentro de UMA coluna só ("Dados Bancários (PF)") — achou que
 * "continua numa lista". Queria mesmo colunas separadas de verdade, igual a tela e o Excel já fazem:
 * Banco, Agência, Conta, Tipo Chave PIX e Chave PIX como 5 colunas distintas do PF; Empresa, CNPJ,
 * Tipo Chave PIX e Chave PIX como 4 colunas do PJ. As antigas `textoBancoPf`/`textoPixPf`/
 * `textoEmpresaPj`/`textoPixPj` (que combinavam vários campos numa string só, com quebra de linha
 * manual) saem; cada campo agora tem sua própria função de valor único, usada pela sua própria
 * coluna. Isso quase dobra o número de colunas da tabela (Formação: 7 → até 16 com PJ; Profissional,
 * que já tinha as 5 rubricas: 12 → até 21 com PJ) — por isso as larguras de coluna e a fonte do
 * cabeçalho/célula passaram a ser escolhidas dinamicamente pelo número de colunas visíveis em cada
 * bloco (ver `TabelaBloco` e os estilos `*Mini`/`*Nano` abaixo), não só por "Formação vs.
 * Profissional" como antes.
 *
 * "—" marca um dado de PF que falta apesar de se aplicar (ex: recebe como PF mas sem banco
 * cadastrado ainda); "" (vazio) marca o que nem se aplica — mesma regra de sempre (pedido do Mateus
 * em 02/12/2026) pro PJ: quem não recebe como PJ não mostra nada nessas colunas, nem um traço, já
 * que a imensa maioria dos atletas só tem PF. */
function textoBancoPf(atleta: AtletaParaRelacao): string {
  if (!atleta.recebeComoPf) return "—";
  return atleta.pfBanco ?? "—";
}

function textoAgenciaPf(atleta: AtletaParaRelacao): string {
  if (!atleta.recebeComoPf) return "—";
  return atleta.pfAgencia ?? "—";
}

function textoContaPf(atleta: AtletaParaRelacao): string {
  if (!atleta.recebeComoPf) return "—";
  return atleta.pfConta ?? "—";
}

function textoTipoPixPf(atleta: AtletaParaRelacao): string {
  if (!atleta.recebeComoPf) return "—";
  return pixTipoLabel(atleta.pfChavePixTipo) ?? "—";
}

function textoChavePixPf(atleta: AtletaParaRelacao): string {
  if (!atleta.recebeComoPf) return "—";
  return atleta.pfChavePix ?? "—";
}

function textoEmpresaPj(atleta: AtletaParaRelacao): string {
  if (!atleta.recebeComoPj) return "";
  return atleta.empresaImagemNome ?? "—";
}

function textoCnpjPj(atleta: AtletaParaRelacao): string {
  if (!atleta.recebeComoPj) return "";
  return atleta.empresaImagemCnpj ?? "—";
}

function textoTipoPixPj(atleta: AtletaParaRelacao): string {
  if (!atleta.recebeComoPj) return "";
  return pixTipoLabel(atleta.empresaImagemChavePixTipo) ?? "—";
}

function textoChavePixPj(atleta: AtletaParaRelacao): string {
  if (!atleta.recebeComoPj) return "";
  return atleta.empresaImagemChavePix ?? "—";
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
  // A partir de 03/12/2026 a tabela com dados de pagamento totalmente separados em colunas (ver nota
  // acima de `textoBancoPf`) pode chegar a 21 colunas (Profissional + PJ) — por isso agora há 4
  // "tamanhos" de fonte, não só 2: normal (<=11 colunas, hoje nunca usado nessas duas tabelas, mas
  // mantido como piso de legibilidade), compacta (12-14), mini (15-18) e nano (19+). `TabelaBloco`
  // escolhe entre eles pelo número de colunas realmente visíveis naquele bloco (com ou sem PJ).
  headerCellCompacta: { fontSize: 5.8, fontWeight: 700, color: "#525252", textTransform: "uppercase", lineHeight: 1.2 },
  cellCompacta: { fontSize: 6.6, color: "#262626", lineHeight: 1.25 },
  cellNomeCompacta: { fontSize: 7, fontWeight: 700, color: "#1f1f1f" },
  headerCellMini: { fontSize: 5.2, fontWeight: 700, color: "#525252", textTransform: "uppercase", lineHeight: 1.15 },
  cellMini: { fontSize: 6, color: "#262626", lineHeight: 1.2 },
  cellNomeMini: { fontSize: 6.4, fontWeight: 700, color: "#1f1f1f" },
  headerCellNano: { fontSize: 4.6, fontWeight: 700, color: "#525252", textTransform: "uppercase", lineHeight: 1.1 },
  cellNano: { fontSize: 5.3, color: "#262626", lineHeight: 1.15 },
  cellNomeNano: { fontSize: 5.6, fontWeight: 700, color: "#1f1f1f" },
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
  // total geral do bloco inteiro (Formação ou Profissional) — ver `TabelaBloco`. O tamanho da fonte
  // é ajustado dinamicamente (igual às células normais) pra não vazar nas colunas estreitas das
  // tabelas com muitas colunas — só a cor/peso/itálico vêm fixos daqui.
  subtotalRow: {
    flexDirection: "row",
    paddingVertical: 3,
    paddingHorizontal: 8,
    borderBottomWidth: 0.5,
    borderBottomColor: "#e5e5e5",
  },
  subtotalTexto: { fontWeight: 700, color: "#52525b", fontStyle: "italic" },
  totalGeralRow: {
    flexDirection: "row",
    paddingVertical: 5,
    paddingHorizontal: 8,
    backgroundColor: "#EEF0F2",
    borderTopWidth: 1,
    borderTopColor: CORES.grena,
  },
  totalGeralTexto: { fontWeight: 700, color: CORES.grenaEscuro, textTransform: "uppercase" },
  // Pedido do Mateus em 03/12/2026 (4ª vez no mesmo dia): resumo com a quantidade de atletas e os
  // valores totais de cada bloco (Formação/Profissional) logo no topo do documento, não só no fim
  // de cada tabela (que continua tendo o próprio "Total geral" — este resumo é hoje só um atalho
  // visual pra quem abre o PDF e quer o número de cara, sem descer até o fim de cada tabela).
  resumoRow: {
    flexDirection: "row",
    justifyContent: "space-around",
    backgroundColor: "#EEF0F2",
    borderRadius: 3,
    paddingVertical: 8,
    marginTop: 6,
    marginBottom: 10,
  },
  resumoItem: { alignItems: "center", paddingHorizontal: 10 },
  resumoValor: { fontSize: 13, fontWeight: 700, color: CORES.grenaEscuro },
  resumoLabel: { fontSize: 6.5, color: "#525252", textTransform: "uppercase", letterSpacing: 0.5, marginTop: 2 },
});

interface ColunaDef {
  chave: string;
  label: string;
  largura: number;
  // `numero` é a posição do atleta dentro da SUA categoria (1, 2, 3...), reiniciando a cada
  // categoria — ver nota da coluna "Nº" e `grupo.linhas.map` em `TabelaBloco`. Só a coluna "numero"
  // usa esse segundo argumento; as demais colunas continuam declarando só `(l) => ...`, o que é
  // válido em TS (é seguro aceitar uma função com menos parâmetros do que o tipo declara).
  valor: (l: LinhaRelacao, numero: number) => string;
}

// Larguras pensadas pra caber em A4 paisagem (841.89 - 2*32 de padding da página - 2*8 de padding
// da linha = 761.89pt úteis). Desde 03/12/2026 (2ª rodada do mesmo dia) "Dados de pagamento" virou
// 5 colunas de PF (Banco, Agência, Conta, Tipo Chave PIX, Chave PIX) + 4 de PJ (Empresa, CNPJ, Tipo
// Chave PIX, Chave PIX) em vez de 2+2 combinadas — por isso essas funções recebem `temPj` e
// retornam larguras diferentes conforme o bloco tem ou não atleta com PJ: sem PJ há bem mais espaço
// sobrando (só 12 colunas no total), então os campos fixos e de PF ficam um pouco mais largos; com
// PJ (16 colunas) o espaço é mais apertado. As 4 colunas de PJ só entram na lista quando `temPj` —
// continuam não aparecendo (nem a largura reservada) quando ninguém do bloco recebe como PJ, como
// já era desde 02/12/2026.
function construirColunasFormacao(temPj: boolean): ColunaDef[] {
  const fixas: ColunaDef[] = temPj
    ? [
        // Pedido do Mateus em 03/12/2026 (4ª vez no mesmo dia): numerar o atleta dentro da própria
        // categoria (1, 2, 3...), reiniciando a cada categoria — não é uma numeração corrida do
        // bloco inteiro. Por isso o valor vem do 2º argumento (`numero`), calculado em `TabelaBloco`
        // a partir da posição do atleta dentro de `grupo.linhas`, não de um campo do banco.
        { chave: "numero", label: "Nº", largura: 14, valor: (_l, numero) => String(numero) },
        { chave: "nome", label: "Nome", largura: 50, valor: (l) => l.atleta.nomeCompleto },
        { chave: "categoria", label: "Categ.", largura: 30, valor: (l) => categoriaAtletaLabel(l.atleta.categoria) },
        // CPF formatado ("123.456.789-00", 14 caracteres sem espaço pra quebrar linha) precisa de
        // mais largura do que parece à primeira vista — 38pt ainda estourava pra coluna de
        // nascimento no teste com dado real (ver `render-stress.tsx`).
        { chave: "cpf", label: "CPF", largura: 48, valor: (l) => (l.atleta.cpf ? formatCPF(l.atleta.cpf) : "—") },
        { chave: "nascimento", label: "Nasc.", largura: 34, valor: (l) => formatDataBr(l.atleta.dataNascimento) },
        { chave: "tipo", label: "Contrato", largura: 34, valor: (l) => tipoContratoLabel(l.contrato.tipo_contrato) },
        {
          chave: "vigencia",
          label: "Vigência",
          largura: 38,
          valor: (l) => `${formatDataBr(l.contrato.vigencia_inicio)} – ${formatDataBr(l.contrato.vigencia_fim)}`,
        },
        { chave: "total", label: "Valor Total", largura: 32, valor: (l) => formatMoeda(l.valorTotal) },
      ]
    : [
        { chave: "numero", label: "Nº", largura: 16, valor: (_l, numero) => String(numero) },
        { chave: "nome", label: "Nome", largura: 72, valor: (l) => l.atleta.nomeCompleto },
        { chave: "categoria", label: "Categ.", largura: 42, valor: (l) => categoriaAtletaLabel(l.atleta.categoria) },
        { chave: "cpf", label: "CPF", largura: 54, valor: (l) => (l.atleta.cpf ? formatCPF(l.atleta.cpf) : "—") },
        { chave: "nascimento", label: "Nasc.", largura: 38, valor: (l) => formatDataBr(l.atleta.dataNascimento) },
        { chave: "tipo", label: "Contrato", largura: 54, valor: (l) => tipoContratoLabel(l.contrato.tipo_contrato) },
        {
          chave: "vigencia",
          label: "Vigência",
          largura: 56,
          valor: (l) => `${formatDataBr(l.contrato.vigencia_inicio)} – ${formatDataBr(l.contrato.vigencia_fim)}`,
        },
        { chave: "total", label: "Valor Total", largura: 42, valor: (l) => formatMoeda(l.valorTotal) },
      ];

  const pf: ColunaDef[] = temPj
    ? [
        { chave: "banco_pf", label: "Banco (PF)", largura: 48, valor: (l) => textoBancoPf(l.atleta) },
        { chave: "agencia_pf", label: "Ag. (PF)", largura: 22, valor: (l) => textoAgenciaPf(l.atleta) },
        { chave: "conta_pf", label: "Conta (PF)", largura: 32, valor: (l) => textoContaPf(l.atleta) },
        { chave: "tipo_pix_pf", label: "Tipo Pix (PF)", largura: 30, valor: (l) => textoTipoPixPf(l.atleta) },
        { chave: "chave_pix_pf", label: "Pix (PF)", largura: 60, valor: (l) => textoChavePixPf(l.atleta) },
      ]
    : [
        { chave: "banco_pf", label: "Banco (PF)", largura: 66, valor: (l) => textoBancoPf(l.atleta) },
        { chave: "agencia_pf", label: "Ag. (PF)", largura: 30, valor: (l) => textoAgenciaPf(l.atleta) },
        { chave: "conta_pf", label: "Conta (PF)", largura: 44, valor: (l) => textoContaPf(l.atleta) },
        { chave: "tipo_pix_pf", label: "Tipo Pix (PF)", largura: 42, valor: (l) => textoTipoPixPf(l.atleta) },
        { chave: "chave_pix_pf", label: "Pix (PF)", largura: 86, valor: (l) => textoChavePixPf(l.atleta) },
      ];

  const pj: ColunaDef[] = [
    { chave: "empresa_pj", label: "Empresa (PJ)", largura: 46, valor: (l) => textoEmpresaPj(l.atleta) },
    // CNPJ formatado ("24.610.718/0001-37", 18 caracteres sem espaço — não quebra linha) precisa de
    // bem mais largura que o CPF (14 caracteres): 40pt ainda estourava pra coluna vizinha no teste
    // com dado real do Mateus ("260 - Nu Pagamentos (Nubank)" / CNPJ 24.610.718/0001-37, ver
    // `render-stress.tsx`) — tem sobra de espaço nesta tabela (Formação sem as 5 rubricas), então
    // não precisa tirar de nenhuma outra coluna pra isso.
    { chave: "cnpj_pj", label: "CNPJ (PJ)", largura: 56, valor: (l) => textoCnpjPj(l.atleta) },
    { chave: "tipo_pix_pj", label: "Tipo Pix (PJ)", largura: 28, valor: (l) => textoTipoPixPj(l.atleta) },
    { chave: "chave_pix_pj", label: "Pix (PJ)", largura: 56, valor: (l) => textoChavePixPj(l.atleta) },
  ];

  return temPj ? [...fixas, ...pf, ...pj] : [...fixas, ...pf];
}

// Mesma lógica de `construirColunasFormacao`, com as 5 rubricas no meio (Salário CTPS, Direito de
// Imagem, Bonificação, Auxílio Moradia e Outros) — por isso os demais campos ficam mais estreitos
// aqui pra sobrar espaço pras rubricas. Sem PJ são 17 colunas no total (12 fixas + 5 de PF); com PJ,
// 21 — a tabela mais apertada do documento, por isso usa a fonte "nano" quando o PJ aparece.
function construirColunasProfissional(temPj: boolean): ColunaDef[] {
  const fixas: ColunaDef[] = temPj
    ? [
        // Ver nota da coluna "Nº" em `construirColunasFormacao`.
        { chave: "numero", label: "Nº", largura: 12, valor: (_l, numero) => String(numero) },
        { chave: "nome", label: "Nome", largura: 38, valor: (l) => l.atleta.nomeCompleto },
        { chave: "categoria", label: "Categ.", largura: 38, valor: (l) => categoriaAtletaLabel(l.atleta.categoria) },
        // Mesmo caso do CNPJ/Total abaixo: 36pt ainda estourava pra coluna de nascimento no teste
        // com dado real — essa é a tabela mais apertada do documento, por isso teve que vir tirando
        // espaço de outras colunas (PF/PJ mais à frente) em vez de sobrar como na Formação.
        { chave: "cpf", label: "CPF", largura: 44, valor: (l) => (l.atleta.cpf ? formatCPF(l.atleta.cpf) : "—") },
        { chave: "nascimento", label: "Nasc.", largura: 30, valor: (l) => formatDataBr(l.atleta.dataNascimento) },
        {
          chave: "tipo",
          label: "Contrato",
          largura: 31,
          valor: (l) =>
            l.contrato.tipo_contrato === "emprestimo" && l.contrato.clube_origem
              ? `${tipoContratoLabel(l.contrato.tipo_contrato)} (${l.contrato.clube_origem})`
              : tipoContratoLabel(l.contrato.tipo_contrato),
        },
        {
          chave: "vigencia",
          label: "Vigência",
          largura: 40,
          valor: (l) => `${formatDataBr(l.contrato.vigencia_inicio)} – ${formatDataBr(l.contrato.vigencia_fim)}`,
        },
        { chave: "salario_ctps", label: "Sal. CTPS", largura: 27, valor: (l) => formatValorCompacto(l.contrato.salario_ctps) },
        { chave: "direito_imagem", label: "Dir. Imagem", largura: 22, valor: (l) => formatValorCompacto(l.contrato.direito_imagem) },
        { chave: "bonificacao", label: "Bonif.", largura: 21, valor: (l) => formatValorCompacto(l.contrato.bonificacao) },
        { chave: "auxilio_moradia", label: "Aux. Moradia", largura: 21, valor: (l) => formatValorCompacto(l.contrato.auxilio_moradia) },
        // Label abreviado ("Out." em vez de "Outros") só aqui, no cenário Profissional+PJ (nano, 21
        // colunas) — é o único caso onde sobra pouco espaço mesmo depois do preencherLargura, e o
        // cabeçalho "OUTROS" estava vazando em cima do "TOTAL" vizinho (visto no stressv3-1.png).
        { chave: "outros", label: "Out.", largura: 18, valor: (l) => formatValorCompacto(l.contrato.outros) },
        // "R$ 24.000,00" (valores altos do Profissional, diferente do "R$ 0,00"/"R$ 1.612,00" comuns
        // na Formação) precisou de mais espaço que o resto das colunas de valor — ver nota do CNPJ
        // logo abaixo sobre o mesmo tipo de estouro visto no teste com os dados reais do Mateus.
        { chave: "total", label: "Total", largura: 36, valor: (l) => formatMoeda(l.valorTotal) },
      ]
    : [
        { chave: "numero", label: "Nº", largura: 14, valor: (_l, numero) => String(numero) },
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
      ];

  const pf: ColunaDef[] = temPj
    ? [
        { chave: "banco_pf", label: "Banco (PF)", largura: 44, valor: (l) => textoBancoPf(l.atleta) },
        { chave: "agencia_pf", label: "Ag. (PF)", largura: 19, valor: (l) => textoAgenciaPf(l.atleta) },
        { chave: "conta_pf", label: "Conta (PF)", largura: 27, valor: (l) => textoContaPf(l.atleta) },
        { chave: "tipo_pix_pf", label: "Tipo Pix (PF)", largura: 28, valor: (l) => textoTipoPixPf(l.atleta) },
        { chave: "chave_pix_pf", label: "Pix (PF)", largura: 48, valor: (l) => textoChavePixPf(l.atleta) },
      ]
    : [
        { chave: "banco_pf", label: "Banco (PF)", largura: 56, valor: (l) => textoBancoPf(l.atleta) },
        { chave: "agencia_pf", label: "Ag. (PF)", largura: 22, valor: (l) => textoAgenciaPf(l.atleta) },
        { chave: "conta_pf", label: "Conta (PF)", largura: 34, valor: (l) => textoContaPf(l.atleta) },
        { chave: "tipo_pix_pf", label: "Tipo Pix (PF)", largura: 32, valor: (l) => textoTipoPixPf(l.atleta) },
        { chave: "chave_pix_pf", label: "Pix (PF)", largura: 70, valor: (l) => textoChavePixPf(l.atleta) },
      ];

  const pj: ColunaDef[] = [
    { chave: "empresa_pj", label: "Empresa (PJ)", largura: 34, valor: (l) => textoEmpresaPj(l.atleta) },
    // Ver nota do CNPJ em `construirColunasFormacao`: 18 caracteres sem espaço, bem mais largo que o
    // CPF — essa é a tabela mais apertada do documento (Profissional + PJ, até 21 colunas), por isso
    // essa largura veio tirando um pouco de outras colunas em vez de sobrar espaço como na Formação.
    { chave: "cnpj_pj", label: "CNPJ (PJ)", largura: 54, valor: (l) => textoCnpjPj(l.atleta) },
    { chave: "tipo_pix_pj", label: "Tipo Pix (PJ)", largura: 26, valor: (l) => textoTipoPixPj(l.atleta) },
    { chave: "chave_pix_pj", label: "Pix (PJ)", largura: 44, valor: (l) => textoChavePixPj(l.atleta) },
  ];

  return temPj ? [...fixas, ...pf, ...pj] : [...fixas, ...pf];
}

// Largura útil da página (ver nota no topo do arquivo: A4 paisagem 841.89pt, menos 18pt de cada lado
// de padding da página, menos 8pt de cada lado de padding da linha).
const LARGURA_UTIL_PAGINA = 841.89 - 2 * 18 - 2 * 8;

/** Pedido do Mateus em 03/12/2026 (3ª vez no mesmo dia): quando o bloco não tem PJ (ou tem poucas
 * colunas), as larguras fixas de `construirColunasFormacao`/`construirColunasProfissional` somadas
 * não chegam a usar toda a largura da página — sobra margem em branco do lado direito da tabela (o
 * comentário antigo aqui embaixo até comemorava isso como economia de espaço, mas o Mateus viu o PDF
 * de verdade e achou que dava pra aproveitar essa sobra pra deixar os dados maiores/mais claros,
 * perguntando se tinha "algum tipo de trava"). Esta função redistribui a sobra proporcionalmente
 * entre todas as colunas (nunca encolhe — só preenche quando há sobra), deixando 15pt de margem de
 * segurança em vez de usar os 100% em teoria disponíveis. Como só alarga colunas (nunca estreita),
 * não há risco de reabrir os estouros de texto que já foram corrigidos a duras penas nas colunas
 * mais apertadas (CPF/CNPJ/valores) — alargar sempre ajuda, nunca atrapalha.
 */
function preencherLargura(colunas: ColunaDef[]): ColunaDef[] {
  const paddingTotal = colunas.length * 4; // `col.paddingRight` de cada coluna, ver `styles.col`
  const somaAtual = colunas.reduce((soma, c) => soma + c.largura, 0);
  const alvo = LARGURA_UTIL_PAGINA - 15 - paddingTotal;
  if (alvo <= somaAtual) return colunas;
  const fator = alvo / somaAtual;
  return colunas.map((c) => ({ ...c, largura: Math.round(c.largura * fator * 10) / 10 }));
}

function TabelaBloco({
  titulo,
  linhas,
  construirColunas,
}: {
  titulo: string;
  linhas: LinhaRelacao[];
  /** Recebe se o bloco tem algum atleta com PJ e devolve as colunas já certas (com ou sem as 4 de
   * PJ) — ver `construirColunasFormacao`/`construirColunasProfissional`. */
  construirColunas: (temPj: boolean) => ColunaDef[];
}) {
  const grupos = agruparPorCategoria(linhas);
  // Pedido do Mateus em 02/12/2026: no PDF (ao contrário da tela, onde a coluna só fica com a
  // célula vazia) as colunas de PJ só existem de fato quando alguém do bloco recebe como PJ — senão
  // nem a largura reservada aparece. Até 03/12/2026 isso deixava sobrar margem em branco à direita
  // da tabela (sem PJ, bem menos colunas) — agora `preencherLargura` reaproveita essa sobra deixando
  // as colunas visíveis um pouco mais largas, em vez de só encolher a tabela.
  const temPj = linhas.some((l) => l.atleta.recebeComoPj);
  const colunasVisiveis = preencherLargura(construirColunas(temPj));
  // A partir de 03/12/2026 (colunas de pagamento totalmente separadas) o número de colunas visíveis
  // varia bastante bloco a bloco (12 a 21) — a fonte do cabeçalho/célula/subtotal é escolhida por
  // esse número, não mais fixa por tabela (ver nota nos estilos `*Compacta`/`*Mini`/`*Nano` acima).
  const numColunas = colunasVisiveis.length;
  const estiloHeader =
    numColunas >= 19 ? styles.headerCellNano : numColunas >= 15 ? styles.headerCellMini : numColunas >= 12 ? styles.headerCellCompacta : styles.headerCell;
  const estiloCelula = numColunas >= 19 ? styles.cellNano : numColunas >= 15 ? styles.cellMini : numColunas >= 12 ? styles.cellCompacta : styles.cell;
  const estiloCelulaNome =
    numColunas >= 19 ? styles.cellNomeNano : numColunas >= 15 ? styles.cellNomeMini : numColunas >= 12 ? styles.cellNomeCompacta : styles.cellNome;
  const fonteSubtotal = estiloCelula.fontSize;
  const fonteTotalGeral = estiloCelulaNome.fontSize;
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
                {grupo.linhas.map((l, idx) => (
                  // `wrap={false}` — achado ao testar o pior caso (Profissional + PJ, 21 colunas):
                  // sem isso, uma linha alta o bastante (nome comprido quebrando em várias linhas,
                  // mais comum agora que as colunas ficaram mais estreitas) podia cair bem no limite
                  // da página e o react-pdf partia a PRÓPRIA LINHA ao meio — o nome terminando numa
                  // página e a vigência (ou qualquer outra coluna) só aparecendo na página seguinte,
                  // parecendo um dado sumido. Com `wrap={false}` a linha inteira pula pra próxima
                  // página se não couber inteira na atual, nunca partindo no meio.
                  <View style={styles.tableRow} key={l.atleta.id} wrap={false}>
                    {colunasVisiveis.map((c) => (
                      <Text key={c.chave} style={[styles.col, c.chave === "nome" ? estiloCelulaNome : estiloCelula, { width: c.largura }]}>
                        {c.valor(l, idx + 1)}
                      </Text>
                    ))}
                  </View>
                ))}
                <View style={styles.subtotalRow}>
                  {colunasVisiveis.map((c) => (
                    <Text key={c.chave} style={[styles.col, styles.subtotalTexto, { width: c.largura, fontSize: fonteSubtotal }]}>
                      {c.chave === "nome" ? `Subtotal — ${categoriaAtletaLabel(grupo.categoria)}` : c.chave === "total" ? formatMoeda(subtotal) : ""}
                    </Text>
                  ))}
                </View>
              </View>
            );
          })}
          <View style={styles.totalGeralRow}>
            {colunasVisiveis.map((c) => (
              <Text key={c.chave} style={[styles.col, styles.totalGeralTexto, { width: c.largura, fontSize: fonteTotalGeral }]}>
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
  const valorTotalFormacao = formacao.reduce((soma, l) => soma + l.valorTotal, 0);
  const valorTotalProfissional = profissional.reduce((soma, l) => soma + l.valorTotal, 0);
  // Pedido do Mateus em 04/12/2026: além dos dois valores separados, o total geral (soma dos dois)
  // também no resumo do topo.
  const valorTotalGeral = valorTotalFormacao + valorTotalProfissional;
  return (
    <Document>
      {/* Pedido do Mateus em 03/12/2026: com os dados de pagamento totalmente separados em colunas
          (ver nota no topo do arquivo), o Profissional com PJ chega a 21 colunas — o padding padrão
          de 32pt de cada lado da página (`sharedStyles.page`, usado pelos outros documentos do
          sistema) não sobra o bastante. Reduzido só aqui (override local, não mexe no padrão
          compartilhado) pra 18pt de cada lado, recuperando ~28pt de largura útil pras colunas. */}
      <Page size="A4" orientation="landscape" style={[sharedStyles.page, { paddingLeft: 18, paddingRight: 18 }]}>
        <DepartamentoEyebrow departamento="base" />
        {juventusLogoSrc ? (
          // eslint-disable-next-line jsx-a11y/alt-text
          <Image style={styles.headerLogo} src={juventusLogoSrc as string} />
        ) : null}
        <Text style={styles.titulo}>Relação de Atletas — Formação e Profissional</Text>
        <Text style={styles.subtitulo}>Futebol de Base — Financeiro/Controladoria</Text>

        <View style={styles.resumoRow}>
          <View style={styles.resumoItem}>
            <Text style={styles.resumoValor}>{formacao.length}</Text>
            <Text style={styles.resumoLabel}>Atletas Formação</Text>
          </View>
          <View style={styles.resumoItem}>
            <Text style={styles.resumoValor}>{profissional.length}</Text>
            <Text style={styles.resumoLabel}>Atletas Profissional</Text>
          </View>
          <View style={styles.resumoItem}>
            <Text style={styles.resumoValor}>{formatMoeda(valorTotalFormacao)}</Text>
            <Text style={styles.resumoLabel}>Valor Total Formação</Text>
          </View>
          <View style={styles.resumoItem}>
            <Text style={styles.resumoValor}>{formatMoeda(valorTotalProfissional)}</Text>
            <Text style={styles.resumoLabel}>Valor Total Profissional</Text>
          </View>
          <View style={styles.resumoItem}>
            <Text style={styles.resumoValor}>{formatMoeda(valorTotalGeral)}</Text>
            <Text style={styles.resumoLabel}>Valor Total</Text>
          </View>
        </View>

        <TabelaBloco titulo="Formação" linhas={formacao} construirColunas={construirColunasFormacao} />
        <TabelaBloco titulo="Profissional" linhas={profissional} construirColunas={construirColunasProfissional} />

        <DocumentoFooter geradoEm={geradoEm} />
      </Page>
    </Document>
  );
}
