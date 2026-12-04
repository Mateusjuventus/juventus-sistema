import { redirect } from "next/navigation";
import { AppShell } from "@/components/app-shell";
import { createClient } from "@/lib/supabase/server";
import { isMaster } from "@/lib/auth/role";
import { ATLETA_BASE_TIPO_CONTRATO_OPTIONS } from "@/lib/validation/schemas";
import { CATEGORIAS_ATLETA, categoriaAtletaLabel } from "@/lib/auth/categorias-base";
import {
  agruparPorBloco,
  agruparPorCategoria,
  atletasSemContratoParaAviso,
  calcularListaFinal,
  valorTotalContrato,
  type AtletaParaRelacao,
  type ExcecaoRelacao,
  type LinhaRelacao,
} from "@/lib/futebol/relacao-formacao-profissional";
import type {
  AtletaContratoRow,
  AtletaRelacaoFormacaoProfissionalExcecaoRow,
  AtletaRow,
} from "@/lib/supabase/types";
import { criarExcecao, removerExcecao } from "./actions";
import { AdicionarExcecaoForm, type AtletaCandidato } from "./adicionar-excecao-form";

function formatData(data: string | null): string {
  if (!data) return "—";
  const [ano, mes, dia] = data.split("-");
  return `${dia}/${mes}/${ano}`;
}

function formatMoeda(valor: number): string {
  return valor.toLocaleString("pt-BR", { style: "currency", currency: "BRL" });
}

function tipoContratoLabel(valor: string): string {
  return ATLETA_BASE_TIPO_CONTRATO_OPTIONS.find((o) => o.value === valor)?.label ?? valor;
}

function campo(valor: string | null): string {
  return valor && valor.trim() !== "" ? valor : "—";
}

/** Mesma ideia de `campo`, mas pras 4 colunas de PJ (Empresa/CNPJ/Tipo Chave PIX/Chave PIX): quando
 * o atleta nem recebe como PJ, a célula fica vazia (sem nem o "—") — pedido do Mateus em 02/12/2026,
 * já que a imensa maioria só tem PF e um traço repetido nas 4 colunas em toda linha virou ruído
 * visual. Com PJ marcado mas o campo específico ainda não preenchido, continua mostrando "—" (dado
 * que falta apesar de se aplicar, diferente de "nem se aplica"). */
function campoPj(valor: string | null, recebeComoPj: boolean): string {
  return recebeComoPj ? campo(valor) : "";
}

/** Mesmo componente/estilo de resumo já usado em `app/financeiro/page.tsx` — pedido do Mateus em
 * 04/12/2026 pra repetir no painel (tela) o mesmo resumo de quantidade/valores que já tinha sido
 * colocado no topo do PDF (ver `RelacaoFormacaoProfissionalDocument`), não só no documento gerado. */
function StatCard({ label, valor }: { label: string; valor: string }) {
  return (
    <div className="card p-4">
      <p className="text-xs font-medium uppercase tracking-wide text-neutral-500">{label}</p>
      <p className="mt-1 text-2xl font-bold text-grena-escuro">{valor}</p>
    </div>
  );
}

/** Agrupa qualquer lista por categoria (na mesma ordem canônica de `CATEGORIAS_ATLETA`) — pedido do
 * Mateus em 03/12/2026 pras duas listas soltas de baixo da tela ("Incluído manualmente, mas sem
 * contrato vigente" e "Exceções ativas") agruparem por categoria igual a tabela principal já faz
 * (ver `agruparPorCategoria` em lib/futebol/relacao-formacao-profissional.ts — aqui local porque
 * essas duas listas não são `LinhaRelacao[]`, a função de lá não serve pra elas). Item sem
 * categoria identificável (ex.: exceção de um atleta já excluído do cadastro) cai num grupo "Sem
 * categoria" no fim, em vez de sumir. */
function agruparPorCategoriaGenerico<T>(
  itens: T[],
  categoriaDe: (item: T) => string | null | undefined,
): { categoria: string | null; itens: T[] }[] {
  const porCategoria = new Map<string, T[]>();
  const semCategoria: T[] = [];
  for (const item of itens) {
    const categoria = categoriaDe(item);
    if (!categoria) {
      semCategoria.push(item);
      continue;
    }
    const grupo = porCategoria.get(categoria);
    if (grupo) {
      grupo.push(item);
    } else {
      porCategoria.set(categoria, [item]);
    }
  }
  // Anotado explicitamente: sem isso o TS infere `categoria` como o tipo estreito de
  // `CATEGORIAS_ATLETA` (ex. `CategoriaComissaoTecnica`), e o `.push` do grupo "Sem categoria" logo
  // abaixo (categoria: null) quebra o build (visto no `npm run build` do Mateus em 03/12/2026).
  const grupos: { categoria: string | null; itens: T[] }[] = CATEGORIAS_ATLETA.map((c) => c.value)
    .filter((categoria) => porCategoria.has(categoria))
    .map((categoria) => ({ categoria, itens: porCategoria.get(categoria)! }));
  if (semCategoria.length > 0) grupos.push({ categoria: null, itens: semCategoria });
  return grupos;
}

/**
 * Colunas de dados bancários/categoria — pedido do Mateus em 26/11/2026 (ver print da tela que ele
 * mandou): categoria do atleta, cada informação da conta PF e da conta PJ numa coluna própria (não
 * combinadas num texto só). Desde 02/12/2026 (pedido do Mateus, documento que vai pro financeiro)
 * cada bloco vem separado em sub-grupos por categoria (ver `agruparPorCategoria`) — ex.: "Profissional"
 * pode ter atletas marcados como categoria Profissional e também algum Sub-20/Sub-17 com contrato
 * Definitivo/Empréstimo mas categoria ainda não atualizada no cadastro. A coluna "Observação" (que
 * mostrava a evolução salarial já agendada pro contrato) saiu nessa mesma rodada — não ficou sendo
 * usada na prática e o Mateus pediu pra tirar depois de ver o documento de verdade.
 */
function TabelaBloco({
  titulo,
  linhas,
}: {
  titulo: string;
  linhas: LinhaRelacao[];
}) {
  const grupos = agruparPorCategoria(linhas);
  // Pedido do Mateus em 03/12/2026: as 4 colunas de PJ (Empresa/CNPJ/Tipo Chave PIX/Chave PIX)
  // continuavam aparecendo na tela mesmo quando ninguém do bloco recebe como PJ — célula vazia em
  // toda linha, mas a coluna inteira ainda lá. Mesma ideia que já foi aplicada no PDF: se nenhum
  // atleta do bloco (Formação ou Profissional, cada um verificado à parte) recebe como PJ, essas 4
  // colunas somem da tabela inteira, não só da célula.
  const temPj = linhas.some((l) => l.atleta.recebeComoPj);
  // +1 pela coluna "Nº" (ver comentário dela abaixo) — antes 15/11, agora 16/12.
  const colSpanDivisoria = temPj ? 16 : 12;
  // Pedido do Mateus em 03/12/2026: a tela já agrupava por categoria, mas não mostrava nenhuma soma
  // — a mesma soma por categoria + total geral do bloco inteiro que já tinha sido adicionada ao PDF
  // (ver `TabelaBloco` em lib/pdf/relacao-formacao-profissional-document.tsx). Cada linha de
  // subtotal/total geral abaixo repete a mesma quantidade de `<td>` de uma linha normal (10 campos +
  // a coluna "Nº" + as 4 de PJ quando `temPj` + a coluna de ação), só preenchendo as colunas que
  // fazem sentido numa linha de soma — o resto fica em branco, pra manter as colunas alinhadas sem
  // precisar de colSpan.
  const totalGeral = linhas.reduce((soma, l) => soma + valorTotalContrato(l.contrato), 0);
  return (
    <div className="card p-4">
      <h2 className="text-sm font-semibold uppercase tracking-wide text-grena">
        {titulo} ({linhas.length})
      </h2>
      {linhas.length === 0 ? (
        <p className="mt-2 text-sm text-neutral-400">Nenhum atleta nesta relação.</p>
      ) : (
        <div className="mt-2 overflow-x-auto">
          <table className={`w-full text-sm ${temPj ? "min-w-[1800px]" : "min-w-[1300px]"}`}>
            <thead>
              <tr className="border-b border-neutral-200 text-left text-xs font-semibold uppercase text-neutral-500">
                {/* Pedido do Mateus em 04/12/2026: numeração ao lado do nome, reiniciando a cada
                    categoria — mesma ideia já aplicada no PDF (ver coluna "Nº" em
                    `construirColunasFormacao`/`construirColunasProfissional`, lib/pdf/relacao-
                    formacao-profissional-document.tsx). */}
                <th className="py-2 pr-3">Nº</th>
                <th className="py-2 pr-3">Nome</th>
                <th className="py-2 pr-3">Categoria</th>
                <th className="py-2 pr-3">Tipo de contrato</th>
                <th className="py-2 pr-3">Vigência</th>
                <th className="py-2 pr-3">Valor total</th>
                <th className="py-2 pr-3">Banco (PF)</th>
                <th className="py-2 pr-3">Agência (PF)</th>
                <th className="py-2 pr-3">Conta (PF)</th>
                <th className="py-2 pr-3">Tipo Chave PIX (PF)</th>
                <th className="py-2 pr-3">Chave PIX (PF)</th>
                {temPj ? (
                  <>
                    <th className="py-2 pr-3">Empresa (PJ)</th>
                    <th className="py-2 pr-3">CNPJ (PJ)</th>
                    <th className="py-2 pr-3">Tipo Chave PIX (PJ)</th>
                    <th className="py-2 pr-3">Chave PIX (PJ)</th>
                  </>
                ) : null}
                <th className="py-2 pr-3" />
              </tr>
            </thead>
            {grupos.map((grupo) => {
              const subtotal = grupo.linhas.reduce((soma, l) => soma + valorTotalContrato(l.contrato), 0);
              return (
              <tbody key={grupo.categoria}>
                <tr className="bg-neutral-50">
                  <td colSpan={colSpanDivisoria} className="py-1.5 pr-3 text-xs font-semibold uppercase tracking-wide text-neutral-500">
                    {categoriaAtletaLabel(grupo.categoria)} ({grupo.linhas.length})
                  </td>
                </tr>
                {grupo.linhas.map((l, idx) => (
                  <tr key={l.atleta.id} className="border-b border-neutral-100">
                    <td className="py-2 pr-3 text-neutral-500">{idx + 1}</td>
                    <td className="py-2 pr-3 font-medium text-neutral-800">{l.atleta.nomeCompleto}</td>
                    <td className="py-2 pr-3 text-neutral-600">{categoriaAtletaLabel(l.atleta.categoria)}</td>
                    <td className="py-2 pr-3 text-neutral-600">
                      {tipoContratoLabel(l.contrato.tipo_contrato)}
                      {l.contrato.tipo_contrato === "emprestimo" && l.contrato.clube_origem ? ` (${l.contrato.clube_origem})` : ""}
                    </td>
                    <td className="py-2 pr-3 text-neutral-600">
                      {formatData(l.contrato.vigencia_inicio)} – {formatData(l.contrato.vigencia_fim)}
                    </td>
                    <td className="py-2 pr-3 text-neutral-600">{formatMoeda(valorTotalContrato(l.contrato))}</td>
                    <td className="py-2 pr-3 text-neutral-600">{campo(l.atleta.pfBanco)}</td>
                    <td className="py-2 pr-3 text-neutral-600">{campo(l.atleta.pfAgencia)}</td>
                    <td className="py-2 pr-3 text-neutral-600">{campo(l.atleta.pfConta)}</td>
                    <td className="py-2 pr-3 text-neutral-600">{campo(l.atleta.pfChavePixTipo)}</td>
                    <td className="py-2 pr-3 text-neutral-600">{campo(l.atleta.pfChavePix)}</td>
                    {temPj ? (
                      <>
                        <td className="py-2 pr-3 text-neutral-600">{campoPj(l.atleta.empresaImagemNome, l.atleta.recebeComoPj)}</td>
                        <td className="py-2 pr-3 text-neutral-600">{campoPj(l.atleta.empresaImagemCnpj, l.atleta.recebeComoPj)}</td>
                        <td className="py-2 pr-3 text-neutral-600">{campoPj(l.atleta.empresaImagemChavePixTipo, l.atleta.recebeComoPj)}</td>
                        <td className="py-2 pr-3 text-neutral-600">{campoPj(l.atleta.empresaImagemChavePix, l.atleta.recebeComoPj)}</td>
                      </>
                    ) : null}
                    <td className="py-2 pr-3 text-right">
                      <form action={criarExcecao}>
                        <input type="hidden" name="atletaId" value={l.atleta.id} />
                        <input type="hidden" name="tipo" value="excluir" />
                        <button type="submit" className="text-xs font-medium text-red-600 hover:underline">
                          Remover da relação
                        </button>
                      </form>
                    </td>
                  </tr>
                ))}
                <tr className="border-b border-neutral-100 text-xs italic text-neutral-500">
                  <td className="py-1.5 pr-3" />
                  {/* Pedido do Mateus em 04/12/2026: igual já tinha o valor total de cada categoria
                      (soma em R$), colocar aqui também o total de atletas da categoria. */}
                  <td className="py-1.5 pr-3 font-medium">
                    Subtotal — {categoriaAtletaLabel(grupo.categoria)} ({grupo.linhas.length} atletas)
                  </td>
                  <td className="py-1.5 pr-3" />
                  <td className="py-1.5 pr-3" />
                  <td className="py-1.5 pr-3" />
                  <td className="py-1.5 pr-3 font-semibold">{formatMoeda(subtotal)}</td>
                  <td className="py-1.5 pr-3" />
                  <td className="py-1.5 pr-3" />
                  <td className="py-1.5 pr-3" />
                  <td className="py-1.5 pr-3" />
                  <td className="py-1.5 pr-3" />
                  {temPj ? (
                    <>
                      <td className="py-1.5 pr-3" />
                      <td className="py-1.5 pr-3" />
                      <td className="py-1.5 pr-3" />
                      <td className="py-1.5 pr-3" />
                    </>
                  ) : null}
                  <td className="py-1.5 pr-3" />
                </tr>
              </tbody>
              );
            })}
            <tbody>
              <tr className="border-t-2 border-grena bg-neutral-50 text-xs font-semibold uppercase text-grena-escuro">
                <td className="py-2 pr-3" />
                <td className="py-2 pr-3">Total geral ({linhas.length} atletas)</td>
                <td className="py-2 pr-3" />
                <td className="py-2 pr-3" />
                <td className="py-2 pr-3" />
                <td className="py-2 pr-3">{formatMoeda(totalGeral)}</td>
                <td className="py-2 pr-3" />
                <td className="py-2 pr-3" />
                <td className="py-2 pr-3" />
                <td className="py-2 pr-3" />
                <td className="py-2 pr-3" />
                {temPj ? (
                  <>
                    <td className="py-2 pr-3" />
                    <td className="py-2 pr-3" />
                    <td className="py-2 pr-3" />
                    <td className="py-2 pr-3" />
                  </>
                ) : null}
                <td className="py-2 pr-3" />
              </tr>
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
}

/**
 * Relação mensal de atletas (Formação e Profissional) pro Financeiro/Controladoria — ver
 * docs/superpowers/specs/2026-11-26-relacao-formacao-profissional-design.md. Inclusão automática
 * (categoria de Base + contrato vigente de Formação/Definitivo/Empréstimo + status diferente de
 * "dispensado" + ativo) com exceções manuais persistentes. Só master (dado financeiro sensível,
 * mesmo padrão das demais telas restritas do sistema).
 */
export default async function RelacaoFormacaoProfissionalPage() {
  const supabase = createClient();
  if (!(await isMaster(supabase))) redirect("/base");

  const [{ data: atletasData }, { data: contratosData }, { data: excecoesData }] = await Promise.all([
    supabase
      .from("atletas")
      // String literal única (sem concatenação) de propósito: `+` entre strings faz o TS inferir
      // `string` largo em vez de um tipo literal, e o `.select()` tipado do Supabase precisa do
      // literal pra resolver as colunas — com `string` largo ele cai no tipo de erro interno
      // `GenericStringError`, quebrando o `as AtletaCampos[]` logo abaixo (visto no tsc em 02/12/2026).
      .select(
        "id, nome_completo, cpf, data_nascimento, status, ativo, categoria, recebe_como_pf, pf_banco, pf_agencia, pf_conta, pf_chave_pix_tipo, pf_chave_pix, recebe_como_pj, empresa_imagem_nome, empresa_imagem_cnpj, empresa_imagem_chave_pix_tipo, empresa_imagem_chave_pix",
      )
      .order("nome_completo", { ascending: true }),
    supabase.from("atleta_contratos").select("*").eq("vigente", true),
    supabase.from("atleta_relacao_formacao_profissional_excecoes").select("*"),
  ]);

  type AtletaCampos = Pick<
    AtletaRow,
    | "id"
    | "nome_completo"
    | "cpf"
    | "data_nascimento"
    | "status"
    | "ativo"
    | "categoria"
    | "recebe_como_pf"
    | "pf_banco"
    | "pf_agencia"
    | "pf_conta"
    | "pf_chave_pix_tipo"
    | "pf_chave_pix"
    | "recebe_como_pj"
    | "empresa_imagem_nome"
    | "empresa_imagem_cnpj"
    | "empresa_imagem_chave_pix_tipo"
    | "empresa_imagem_chave_pix"
  >;
  const atletas = (atletasData ?? []) as AtletaCampos[];
  const contratos = (contratosData ?? []) as AtletaContratoRow[];
  const excecoes = (excecoesData ?? []) as AtletaRelacaoFormacaoProfissionalExcecaoRow[];

  const contratoPorAtleta = new Map(contratos.map((c) => [c.atleta_id, c]));
  const todosParaRelacao: AtletaParaRelacao[] = atletas.map((a) => ({
    id: a.id,
    nomeCompleto: a.nome_completo,
    cpf: a.cpf,
    dataNascimento: a.data_nascimento,
    status: a.status,
    ativo: a.ativo,
    categoria: a.categoria,
    contratoVigente: contratoPorAtleta.get(a.id) ?? null,
    recebeComoPf: a.recebe_como_pf,
    pfBanco: a.pf_banco,
    pfAgencia: a.pf_agencia,
    pfConta: a.pf_conta,
    pfChavePixTipo: a.pf_chave_pix_tipo,
    pfChavePix: a.pf_chave_pix,
    recebeComoPj: a.recebe_como_pj,
    empresaImagemNome: a.empresa_imagem_nome,
    empresaImagemCnpj: a.empresa_imagem_cnpj,
    empresaImagemChavePixTipo: a.empresa_imagem_chave_pix_tipo,
    empresaImagemChavePix: a.empresa_imagem_chave_pix,
  }));

  const excecoesParaLib: ExcecaoRelacao[] = excecoes.map((e) => ({ atletaId: e.atleta_id, tipo: e.tipo }));
  const listaFinal = calcularListaFinal(todosParaRelacao, excecoesParaLib);
  const { formacao, profissional } = agruparPorBloco(listaFinal);
  const semContrato = atletasSemContratoParaAviso(listaFinal);

  // Resumo pro painel (mesmos números do resumo que já existe no topo do PDF, ver comentário de
  // `StatCard` acima) — calculado aqui (e não dentro de `TabelaBloco`) porque o bloco inteiro
  // (Formação e Profissional) precisa entrar na soma do "Valor Total" geral, não só um bloco.
  const valorTotalFormacao = formacao.reduce((soma, l) => soma + valorTotalContrato(l.contrato), 0);
  const valorTotalProfissional = profissional.reduce((soma, l) => soma + valorTotalContrato(l.contrato), 0);
  const valorTotalGeral = valorTotalFormacao + valorTotalProfissional;

  const idsNaLista = new Set(listaFinal.map((a) => a.id));
  const candidatosFora: AtletaCandidato[] = atletas
    .filter((a) => !idsNaLista.has(a.id))
    .map((a) => ({ id: a.id, nome: a.nome_completo }));

  const atletaPorId = new Map(atletas.map((a) => [a.id, a]));

  return (
    <AppShell departamento="futebol_base" breadcrumb="Relação Formação e Profissional">
      <h1 className="mt-2 text-2xl font-bold text-grena-escuro">Relação de Atletas — Formação e Profissional</h1>
      <p className="mt-1 text-sm text-neutral-500">
        Lista mensal pro Financeiro/Controladoria: atletas do Futebol de Base com contrato de
        Formação, Definitivo ou Empréstimo vigente. Entra e sai automaticamente conforme os
        contratos mudam — use as exceções abaixo só pra ajustar um caso pontual.
      </p>

      <div className="mt-4 flex flex-wrap gap-3">
        <a href="/base/relatorios/formacao-profissional/pdf" className="btn-primary">
          Baixar PDF
        </a>
        <a href="/base/relatorios/formacao-profissional/export" className="btn-secondary">
          Baixar Excel
        </a>
      </div>

      <div className="mt-4 grid grid-cols-2 gap-3 sm:grid-cols-5">
        <StatCard label="Atletas Formação" valor={String(formacao.length)} />
        <StatCard label="Atletas Profissional" valor={String(profissional.length)} />
        <StatCard label="Valor Total Formação" valor={formatMoeda(valorTotalFormacao)} />
        <StatCard label="Valor Total Profissional" valor={formatMoeda(valorTotalProfissional)} />
        <StatCard label="Valor Total" valor={formatMoeda(valorTotalGeral)} />
      </div>

      <div className="mt-6 space-y-4">
        <TabelaBloco titulo="Formação" linhas={formacao} />
        <TabelaBloco titulo="Profissional" linhas={profissional} />
      </div>

      {semContrato.length > 0 ? (
        <div className="card mt-4 border-amber-200 bg-amber-50 p-4">
          <h3 className="text-sm font-semibold text-amber-800">Incluído manualmente, mas sem contrato vigente</h3>
          <p className="mt-1 text-xs text-amber-700">
            Não aparece no PDF/Excel (não tem rubrica nem tipo de contrato pra mostrar) — lance um
            contrato ou remova a exceção.
          </p>
          <div className="mt-2 space-y-3">
            {agruparPorCategoriaGenerico(semContrato, (a) => a.categoria).map((grupo) => (
              <div key={grupo.categoria ?? "sem-categoria"}>
                <p className="text-xs font-semibold uppercase tracking-wide text-amber-700">
                  {grupo.categoria ? categoriaAtletaLabel(grupo.categoria) : "Sem categoria"} ({grupo.itens.length})
                </p>
                <ul className="mt-1 space-y-1 text-sm text-amber-900">
                  {grupo.itens.map((a) => (
                    <li key={a.id}>{a.nomeCompleto}</li>
                  ))}
                </ul>
              </div>
            ))}
          </div>
        </div>
      ) : null}

      <div className="mt-6">
        <AdicionarExcecaoForm atletas={candidatosFora} />
      </div>

      <div className="card mt-4 p-4">
        <h3 className="text-sm font-semibold uppercase tracking-wide text-grena">Exceções ativas</h3>
        {excecoes.length === 0 ? (
          <p className="mt-2 text-sm text-neutral-400">Nenhuma exceção manual no momento.</p>
        ) : (
          <div className="mt-2 space-y-3">
            {agruparPorCategoriaGenerico(excecoes, (e) => atletaPorId.get(e.atleta_id)?.categoria).map((grupo) => (
              <div key={grupo.categoria ?? "sem-categoria"}>
                <p className="text-xs font-semibold uppercase tracking-wide text-neutral-500">
                  {grupo.categoria ? categoriaAtletaLabel(grupo.categoria) : "Sem categoria"} ({grupo.itens.length})
                </p>
                <ul className="divide-y divide-neutral-100">
                  {grupo.itens.map((e) => (
                    <li key={e.id} className="flex items-center justify-between gap-2 py-2 text-sm">
                      <span>
                        {atletaPorId.get(e.atleta_id)?.nome_completo ?? "(atleta não encontrado)"} —{" "}
                        <span className={e.tipo === "incluir" ? "text-green-700" : "text-red-700"}>
                          {e.tipo === "incluir" ? "Sempre incluir" : "Sempre excluir"}
                        </span>
                      </span>
                      <form action={removerExcecao}>
                        <input type="hidden" name="atletaId" value={e.atleta_id} />
                        <button type="submit" className="text-xs font-medium text-grena hover:underline">
                          Remover exceção
                        </button>
                      </form>
                    </li>
                  ))}
                </ul>
              </div>
            ))}
          </div>
        )}
      </div>
    </AppShell>
  );
}
