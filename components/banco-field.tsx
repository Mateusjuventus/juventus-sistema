"use client";

import { useState } from "react";
import { NOVO_BANCO_VALUE } from "@/lib/validation/schemas";
import type { BancoCatalogoRow } from "@/lib/supabase/types";

/**
 * Campo "Banco" (Dados de Pagamento PF) do cadastro de Atleta: um select alimentado pelo catálogo
 * `bancos_catalogo`, com uma opção para cadastrar um banco novo na hora — sem sair da tela nem
 * depender de alteração no código. Pedido do Mateus em 03/12/2026, mesmo dia em que o campo (até
 * então texto livre) foi identificado como causa de divergência de dados (ver
 * 0170_bancos_catalogo.sql). Mesmo padrão de `StaffFuncaoField`, com uma diferença: lá o valor
 * salvo é o `id` do catálogo (chave estrangeira); aqui o valor salvo em `atletas.pf_banco` continua
 * sendo o NOME do banco (texto solto, sem FK — ver nota na migration), então o select usa `f.nome`
 * como `value` de cada opção, não `f.id`.
 *
 * `defaultValue` fora do catálogo (ex.: um atleta com banco cadastrado antes dessa mudança, cujo
 * texto não bate com nenhum item de `bancos` — improvável depois do backfill da migration, mas não
 * impossível se o catálogo mudar depois) é injetado como uma opção extra no topo, pra nunca trocar
 * silenciosamente o valor já salvo do atleta por um select "em branco" só porque o texto exato não
 * está na lista.
 */
export function BancoField({
  bancos,
  defaultValue,
  error,
  novoBancoError,
}: {
  bancos: BancoCatalogoRow[];
  defaultValue?: string;
  error?: string;
  novoBancoError?: string;
}) {
  const [criandoNovo, setCriandoNovo] = useState(defaultValue === NOVO_BANCO_VALUE);
  const valorForaDoCatalogo =
    defaultValue && defaultValue !== NOVO_BANCO_VALUE && !bancos.some((b) => b.nome === defaultValue)
      ? defaultValue
      : null;

  return (
    <div>
      <label htmlFor="pfBanco" className="field-label">
        Banco
      </label>
      <select
        id="pfBanco"
        name="pfBanco"
        defaultValue={defaultValue ?? ""}
        className="field-input"
        onChange={(e) => setCriandoNovo(e.target.value === NOVO_BANCO_VALUE)}
      >
        <option value="">Selecione</option>
        {valorForaDoCatalogo ? <option value={valorForaDoCatalogo}>{valorForaDoCatalogo}</option> : null}
        {bancos.map((b) => (
          <option key={b.id} value={b.nome}>
            {b.nome}
          </option>
        ))}
        <option value={NOVO_BANCO_VALUE}>+ Cadastrar novo banco...</option>
      </select>
      {error ? <p className="field-error">{error}</p> : null}

      {criandoNovo ? (
        <div className="mt-2">
          <input name="novoBancoNome" required placeholder="Nome do novo banco" className="field-input" />
          {novoBancoError ? <p className="field-error">{novoBancoError}</p> : null}
        </div>
      ) : null}
    </div>
  );
}
