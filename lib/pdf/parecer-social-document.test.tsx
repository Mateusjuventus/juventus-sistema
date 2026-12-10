import React from "react";
import { renderToBuffer } from "@react-pdf/renderer";
import { describe, expect, it } from "vitest";
import { ParecerSocialDocument } from "./parecer-social-document";

/**
 * Teste de render (não só de uma função pura auxiliar, já que este documento não precisou de
 * nenhuma, diferente de `relatorio-dispensa-document.test.ts`/`parecer-final-document.test.ts`) —
 * garante que o PDF do Parecer Social não quebra com dados de exemplo, incluindo o caso sem nenhum
 * atendimento ainda registrado (atleta recém-chegado ao módulo) e o caso com todas as seções
 * opcionais desmarcadas na tela de configuração. Extensão `.tsx` (único teste do projeto que
 * precisa disso) porque passar a JSX pro `renderToBuffer` tipa certinho — via `React.createElement`
 * explícito, o TypeScript enxerga os props do componente em vez de `DocumentProps` que o
 * `<Document>` interno espera.
 */
describe("ParecerSocialDocument", () => {
  it("renderiza sem erro com histórico de atendimentos e todas as seções marcadas", async () => {
    const buffer = await renderToBuffer(
      <ParecerSocialDocument
        juventusLogoSrc={null}
        fotoSrc={null}
        atleta={{ nome: "João da Silva", dataNascimento: "2010-05-12", categoria: "Sub-15" }}
        dadosPessoais={{
          rg: "12.345.678-9",
          cpf: "123.456.789-00",
          telefone: "(19) 99999-0000",
          email: "joao@exemplo.com",
          naturalidade: "Rio Claro/SP",
          escola: "Escola Municipal X",
          alergia: "Não",
          salario: "R$ 1.500,00",
        }}
        endereco={{ atual: "Rua das Flores, 123 — Centro — Rio Claro/SP", origem: null }}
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

  it("renderiza sem erro sem nenhum atendimento e com todas as seções opcionais desmarcadas", async () => {
    const buffer = await renderToBuffer(
      <ParecerSocialDocument
        juventusLogoSrc={null}
        fotoSrc={null}
        atleta={{ nome: "João da Silva", dataNascimento: null, categoria: null }}
        dadosPessoais={null}
        endereco={null}
        contatosEmergencia={null}
        atendimentos={[]}
        emitidoEm={new Date("2026-09-15T12:00:00Z")}
      />,
    );
    expect(buffer.length).toBeGreaterThan(0);
  });
});
