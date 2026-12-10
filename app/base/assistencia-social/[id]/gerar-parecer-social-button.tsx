"use client";

import { useState } from "react";
import { ModalShell } from "@/components/programacao/modal";
import {
  CAMPOS_PARECER_SOCIAL,
  camposParecerSocialParaQueryString,
  todosCamposParecerSocial,
} from "@/lib/futebol/parecer-social-campos";

/**
 * Botão + modal "Gerar Parecer Social em PDF" — pedido do Mateus em 10/12/2026, depois de ver a tela
 * de configuração ao vivo: a seleção não deveria navegar pra outra página, e sim abrir "como se
 * fosse uma caixa sobreposta que nem os demais" (mesmo padrão de `GerarFichaAtletaButton`/
 * `FichaAtletaModal`, em `components/atletas/`). Substitui o antigo `parecer/page.tsx` (apagado).
 *
 * Seleção campo a campo (mesma ideia de `lib/futebol/ficha-atleta.ts`) — "Atendimentos" fica de fora
 * do checklist de propósito (sempre incluído no PDF, ver `parecer/pdf/route.tsx`) por pedido
 * anterior do Mateus de nunca esquecer disso no relatório.
 */
export function GerarParecerSocialButton({ atletaId }: { atletaId: string }) {
  const [aberto, setAberto] = useState(false);

  return (
    <>
      <button type="button" onClick={() => setAberto(true)} className="btn-secondary">
        Gerar Parecer Social em PDF
      </button>
      {aberto ? <ParecerSocialModal atletaId={atletaId} onClose={() => setAberto(false)} /> : null}
    </>
  );
}

function ParecerSocialModal({ atletaId, onClose }: { atletaId: string; onClose: () => void }) {
  const [selecionados, setSelecionados] = useState<Set<string>>(todosCamposParecerSocial());

  function alternar(chave: string) {
    setSelecionados((atual) => {
      const novo = new Set(atual);
      if (novo.has(chave)) novo.delete(chave);
      else novo.add(chave);
      return novo;
    });
  }

  function gerar() {
    const extra = camposParecerSocialParaQueryString(selecionados);
    const href = extra
      ? `/base/assistencia-social/${atletaId}/parecer/pdf?${extra}`
      : `/base/assistencia-social/${atletaId}/parecer/pdf`;
    window.open(href, "_blank");
    onClose();
  }

  return (
    <ModalShell
      titulo="Gerar Parecer Social em PDF"
      subtitulo="Marque os dados que devem aparecer no PDF. Atendimentos sempre entra."
      onClose={onClose}
      footer={
        <>
          <button type="button" onClick={onClose} className="btn-secondary">
            Cancelar
          </button>
          <button type="button" onClick={gerar} className="btn-primary">
            Gerar PDF
          </button>
        </>
      }
    >
      <div>
        <p className="mb-2 text-xs font-semibold uppercase tracking-wide text-grena-escuro">Dados pessoais</p>
        <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
          {CAMPOS_PARECER_SOCIAL.map((campo) => (
            <label key={campo.chave} className="flex items-center gap-2 text-sm text-neutral-700">
              <input
                type="checkbox"
                checked={selecionados.has(campo.chave)}
                onChange={() => alternar(campo.chave)}
                className="h-4 w-4 rounded border-neutral-300 text-grena focus:ring-grena"
              />
              {campo.label}
            </label>
          ))}
        </div>
      </div>
    </ModalShell>
  );
}
