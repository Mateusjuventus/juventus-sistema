import { describe, expect, it } from "vitest";
import { ehAmistoso } from "./amistoso";

describe("ehAmistoso", () => {
  it("reconhece 'Amistoso' em qualquer variação de maiúsculas/minúsculas", () => {
    expect(ehAmistoso("Amistoso")).toBe(true);
    expect(ehAmistoso("amistoso")).toBe(true);
    expect(ehAmistoso("AMISTOSO")).toBe(true);
  });

  it("ignora espaços nas pontas", () => {
    expect(ehAmistoso("  Amistoso  ")).toBe(true);
  });

  it("não reconhece competições de verdade, mesmo parecidas", () => {
    expect(ehAmistoso("Copa Amistosa Internacional")).toBe(false);
    expect(ehAmistoso("Campeonato Paulista")).toBe(false);
    expect(ehAmistoso("")).toBe(false);
  });
});
