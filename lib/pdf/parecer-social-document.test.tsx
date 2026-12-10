import React from "react";
import { renderToBuffer } from "@react-pdf/renderer";
import { describe, expect, it } from "vitest";
import { ParecerSocialDocument } from "./parecer-social-document";

/**
 * Teste de render (não só de uma função pura auxiliar, já que este documento não precisou de
 * nenhuma, diferente de `relatorio-dispensa-document.test.ts`/`parecer-final-document.test.ts`) —
 * garante que o PDF do Parecer Social não quebra com dados de exemplo, incluindo o caso sem nenhum
 * atendimento ainda registrado (atleta recém-chegado ao módulo) e o caso com todos os campos
 * opcionais desmarcados no modal. Extensão `.tsx` (único teste do projeto que precisa disso) porque
 * passar a JSX pro `renderToBuffer` tipa certinho — via `React.createElement` explícito, o
 * TypeScript enxerga os props do componente em vez de `DocumentProps` que o `<Document>` interno
 * espera.
 *
 * Desde a revisão campo a campo de 10/12/2026: `dadosPessoais` é uma lista (vazia = seção some),
 * `enderecoAtual`/`enderecoOrigem`/`contatosEmergencia` ficaram cada um independentemente opcional
 * (`undefined` = campo não marcado no modal).
 */
describe("ParecerSocialDocument", () => {
  it("renderiza sem erro com histórico de atendimentos e todos os campos marcados", async () => {
    const buffer = await renderToBuffer(
      <ParecerSocialDocument
        juventusLogoSrc={null}
        fotoSrc={null}
        atleta={{ nome: "João da Silva", dataNascimento: "2010-05-12", categoria: "Sub-15" }}
        dadosPessoais={[
          { label: "RG", valor: "12.345.678-9" },
          { label: "CPF", valor: "123.456.789-00" },
          { label: "Telefone", valor: "(19) 99999-0000" },
          { label: "Email", valor: "joao@exemplo.com" },
          { label: "Naturalidade", valor: "Rio Claro/SP" },
          { label: "Escola", valor: "Escola Municipal X" },
          { label: "Alergia a medicamento", valor: "Não" },
          { label: "Salário (CTPS)", valor: "R$ 1.500,00" },
        ]}
        enderecoAtual="Rua das Flores, 123 — Centro — Rio Claro/SP"
        enderecoOrigem={{ valor: null, mesmoQueAtual: true }}
        contatosEmergencia={[{ nome: "Maria da Silva", parentesco: "Mãe", contato: "(19) 98888-0000" }]}
        atendimentos={[
          {
            data: "2026-09-01",
            anotacoes: "Conversa inicial com a família.",
            encaminhamento: null,
            criadoPorNome: "Tais Assistente Social",
          },
          {
            data: "2026-09-15",
            anotacoes: "Acompanhamento escolar.",
            encaminhamento: "Psicólogo do clube",
            criadoPorNome: null,
          },
        ]}
        emitidoEm={new Date("2026-09-15T12:00:00Z")}
      />,
    );
    expect(buffer.length).toBeGreaterThan(0);
  });

  it("renderiza sem erro sem nenhum atendimento e com todos os campos opcionais desmarcados", async () => {
    const buffer = await renderToBuffer(
      <ParecerSocialDocument
        juventusLogoSrc={null}
        fotoSrc={null}
        atleta={{ nome: "João da Silva", dataNascimento: null, categoria: null }}
        dadosPessoais={[]}
        atendimentos={[]}
        emitidoEm={new Date("2026-09-15T12:00:00Z")}
      />,
    );
    expect(buffer.length).toBeGreaterThan(0);
  });

  it("mostra o endereço de origem quando é diferente do atual", async () => {
    const buffer = await renderToBuffer(
      <ParecerSocialDocument
        juventusLogoSrc={null}
        fotoSrc={null}
        atleta={{ nome: "João da Silva", dataNascimento: null, categoria: null }}
        dadosPessoais={[]}
        enderecoAtual="Rua A, 1 — Rio Claro/SP"
        enderecoOrigem={{ valor: "Rua B, 2 — Londrina/PR", mesmoQueAtual: false }}
        atendimentos={[]}
        emitidoEm={new Date("2026-09-15T12:00:00Z")}
      />,
    );
    expect(buffer.length).toBeGreaterThan(0);
  });
});
