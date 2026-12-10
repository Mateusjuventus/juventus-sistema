"use client";

import { useMemo, useState } from "react";
import { AtletaCard } from "@/components/atletas/atleta-card";
import { nomeExibido } from "@/lib/futebol/nome-atleta";
import {
  CATEGORIAS_BASE,
  CATEGORIA_BASE_COR,
  type CategoriaBase,
} from "@/lib/auth/categorias-base";
import type { AssistenciaSocialAtletaItem } from "./page";

function alternarNoConjunto<T>(atual: Set<T>, valor: T): Set<T> {
  const novo = new Set(atual);
  if (novo.has(valor)) novo.delete(valor);
  else novo.add(valor);
  return novo;
}

/** Borda do card pra sinalizar "Dispensado" quando o atleta continua `ativo` (ex.: dispensa recém-
 * lançada, antes de alguém marcar como inativo) — quem já está `ativo === false` ganha o
 * acinzentado + selo "Inativo" do próprio `AtletaCard`, então essa borda extra só entra nesse caso
 * pra não duplicar sinal. Âmbar por já ser a cor de "atenção" usada noutros selos do sistema (ex.:
 * "a vencer"). */
const BORDA_DISPENSADO = "border-amber-500";

/**
 * Grade de cards + busca por nome + filtro de categoria em cartões (ver docs/superpowers/specs/
 * 2026-10-05-assistencia-social-e-demandas-design.md, Parte 1, e
 * 2026-10-06-fisioterapia-base-filtros-categoria-status-design.md). Diferente da Fisioterapia, aqui
 * o clique navega direto pra ficha (`href` do próprio `AtletaCard`, `as="link"` padrão) — não há
 * modal intermediário.
 *
 * Reformulado em 10/12/2026 (pedido do Mateus, depois de ver a tela ao vivo: "nessa tela, precisamos
 * individualizar cada categoria e não aparecer geral... e a parte dos atletas inativos, aparecer
 * cada um na sua categoria também, colocar a opção ali no card da categoria, e quando selecionar,
 * aparecer somente os inativos"). Duas mudanças em relação à versão anterior (que tinha UM
 * checkbox global "Mostrar dispensados/inativos" e UMA grade só, misturando todas as categorias):
 *
 * 1. A grade agora é sempre agrupada por categoria — cada categoria com atleta vira sua própria
 *    seção, com cabeçalho e grade próprios, nunca uma lista "geral" misturada.
 * 2. O checkbox global de inativos saiu — cada card de categoria (na barra de filtro) ganhou seu
 *    próprio checkbox "Inativos". Quando ligado PRA AQUELA categoria, a seção dessa categoria troca
 *    de "ativos" pra "dispensados/inativos" (substitui, não mescla) — as outras categorias
 *    continuam mostrando ativos normalmente, a não ser que também tenham o checkbox ligado.
 *
 * O clique no corpo do card de categoria continua sendo o filtro de sempre (seleciona/desmarca
 * quais categorias aparecem) — o checkbox "Inativos" é um controle à parte, por isso o card virou
 * um `<div>` com um `<button>` (clique no nome/contagem) e um `<label>` (checkbox) lado a lado, em
 * vez de um `<button>` só (não dá pra aninhar um checkbox dentro de um `<button>`).
 */
export function AssistenciaSocialListagem({ atletas }: { atletas: AssistenciaSocialAtletaItem[] }) {
  const [busca, setBusca] = useState("");
  const [categoriaSel, setCategoriaSel] = useState<Set<CategoriaBase>>(new Set());
  const [categoriasInativas, setCategoriasInativas] = useState<Set<CategoriaBase>>(new Set());
  const buscaNormalizada = busca.trim().toLowerCase();

  const { ativosPorCategoria, inativosPorCategoria } = useMemo(() => {
    const ativos = new Map<CategoriaBase, AssistenciaSocialAtletaItem[]>();
    const inativos = new Map<CategoriaBase, AssistenciaSocialAtletaItem[]>();
    for (const atleta of atletas) {
      const categoria = atleta.categoria as CategoriaBase;
      const alvo = atleta.ativo === false || atleta.dispensado ? inativos : ativos;
      if (!alvo.has(categoria)) alvo.set(categoria, []);
      alvo.get(categoria)!.push(atleta);
    }
    return { ativosPorCategoria: ativos, inativosPorCategoria: inativos };
  }, [atletas]);

  function alternarCategoriaSel(categoria: CategoriaBase) {
    setCategoriaSel((atual) => alternarNoConjunto(atual, categoria));
  }

  function alternarInativos(categoria: CategoriaBase) {
    setCategoriasInativas((atual) => alternarNoConjunto(atual, categoria));
  }

  const algumFiltroAtivo = categoriaSel.size > 0 || buscaNormalizada.length > 0 || categoriasInativas.size > 0;

  return (
    <div>
      {atletas.length > 0 ? (
        <div className="card mb-3 p-4">
          <p className="mb-1.5 text-[11px] font-semibold uppercase tracking-wide text-neutral-500">
            Categoria · clique pra filtrar (uma ou mais) · marque &ldquo;Inativos&rdquo; pra ver só os
            dispensados/inativos daquela categoria
          </p>
          <div className="flex flex-wrap gap-1.5">
            {CATEGORIAS_BASE.map(({ value, label }) => {
              const totalCategoria =
                (ativosPorCategoria.get(value)?.length ?? 0) + (inativosPorCategoria.get(value)?.length ?? 0);
              if (totalCategoria === 0) return null;
              const selecionada = categoriaSel.has(value);
              const modoInativos = categoriasInativas.has(value);
              const count = modoInativos
                ? inativosPorCategoria.get(value)?.length ?? 0
                : ativosPorCategoria.get(value)?.length ?? 0;
              return (
                <div
                  key={value}
                  className={`rounded-md border px-2 py-1 ${
                    selecionada
                      ? "border-grena bg-grena/10"
                      : modoInativos
                        ? "border-amber-400 bg-amber-50"
                        : "border-neutral-200 bg-white"
                  }`}
                >
                  <button
                    type="button"
                    onClick={() => alternarCategoriaSel(value)}
                    className="block text-left"
                  >
                    <p
                      className={`flex items-center gap-1 text-[10px] font-bold leading-tight ${
                        selecionada ? "text-grena-escuro" : "text-neutral-800"
                      }`}
                    >
                      <span
                        className="h-2 w-2 shrink-0 rounded-sm"
                        style={{ backgroundColor: CATEGORIA_BASE_COR[value] }}
                        aria-hidden
                      />
                      {label}
                    </p>
                    <p className="whitespace-nowrap text-[9px] font-medium leading-tight text-neutral-500">
                      {count} {modoInativos ? `inativo${count === 1 ? "" : "s"}` : `atleta${count === 1 ? "" : "s"}`}
                    </p>
                  </button>
                  <label className="mt-1 flex items-center gap-1 text-[9px] text-neutral-500">
                    <input
                      type="checkbox"
                      checked={modoInativos}
                      onChange={() => alternarInativos(value)}
                      className="h-3 w-3 rounded border-neutral-300 text-amber-600 focus:ring-amber-500"
                    />
                    Inativos
                  </label>
                </div>
              );
            })}
          </div>
        </div>
      ) : null}

      <div className="flex flex-wrap items-center gap-3">
        <input
          type="text"
          value={busca}
          onChange={(e) => setBusca(e.target.value)}
          placeholder="Buscar atleta pelo nome..."
          className="field-input max-w-sm"
        />
        <button
          type="button"
          onClick={() => {
            setBusca("");
            setCategoriaSel(new Set());
            setCategoriasInativas(new Set());
          }}
          disabled={!algumFiltroAtivo}
          className="text-sm font-semibold text-grena hover:underline disabled:cursor-default disabled:text-neutral-300 disabled:no-underline"
        >
          Limpar filtros
        </button>
      </div>

      <div className="mt-4 space-y-6">
        {atletas.length === 0 ? (
          <p className="rounded-md bg-neutral-50 px-3 py-2 text-sm text-neutral-500">
            Nenhum atleta cadastrado na Base ainda.
          </p>
        ) : (
          CATEGORIAS_BASE.filter(({ value }) => categoriaSel.size === 0 || categoriaSel.has(value)).map(
            ({ value, label }) => {
              const totalCategoria =
                (ativosPorCategoria.get(value)?.length ?? 0) + (inativosPorCategoria.get(value)?.length ?? 0);
              if (totalCategoria === 0) return null;

              const modoInativos = categoriasInativas.has(value);
              const listaBase = modoInativos
                ? inativosPorCategoria.get(value) ?? []
                : ativosPorCategoria.get(value) ?? [];
              const lista = buscaNormalizada
                ? listaBase.filter((a) =>
                    nomeExibido({ apelido: a.apelido, nome_completo: a.nome }).toLowerCase().includes(buscaNormalizada),
                  )
                : listaBase;

              let mensagemVazia: string | null = null;
              if (lista.length === 0) {
                mensagemVazia = buscaNormalizada
                  ? "Nenhum atleta encontrado com esse nome."
                  : modoInativos
                    ? "Nenhum atleta dispensado/inativo nesta categoria."
                    : "Nenhum atleta ativo nesta categoria.";
              }

              return (
                <div key={value}>
                  <div className="mb-2 flex items-center gap-2">
                    <span
                      className="h-2.5 w-2.5 shrink-0 rounded-sm"
                      style={{ backgroundColor: CATEGORIA_BASE_COR[value] }}
                      aria-hidden
                    />
                    <h3 className="text-sm font-bold uppercase tracking-wide text-neutral-700">{label}</h3>
                    {modoInativos ? (
                      <span className="rounded-full bg-amber-100 px-2 py-0.5 text-[10px] font-semibold text-amber-800">
                        Dispensados/inativos
                      </span>
                    ) : null}
                  </div>
                  {mensagemVazia ? (
                    <p className="rounded-md bg-neutral-50 px-3 py-2 text-sm text-neutral-500">{mensagemVazia}</p>
                  ) : (
                    <div className="grid grid-cols-[repeat(auto-fill,minmax(116px,1fr))] gap-2">
                      {lista.map((atleta) => (
                        <AtletaCard
                          key={atleta.id}
                          atleta={atleta}
                          href={atleta.href}
                          mostrarCpf={false}
                          mostrarContrato={false}
                          corBordaExtra={atleta.dispensado && atleta.ativo !== false ? BORDA_DISPENSADO : undefined}
                        />
                      ))}
                    </div>
                  )}
                </div>
              );
            },
          )
        )}
      </div>
    </div>
  );
}
