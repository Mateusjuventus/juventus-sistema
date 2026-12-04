"use client";

import { useState } from "react";
import { useFormState } from "react-dom";
import { FieldGroup, FormSection, SelectField, TextField } from "@/components/fields";
import { CpfField } from "@/components/cpf-field";
import { TelefoneField } from "@/components/telefone-field";
import { EnderecoFields } from "@/components/endereco-fields";
import { PhotoField } from "@/components/photo-field";
import { ChavePixFields } from "@/components/chave-pix-field";
import { BancoField } from "@/components/banco-field";
import { SubmitButton } from "@/components/submit-button";
import {
  CATEGORIAS_ATLETA,
  categoriaAtletaLabel,
  ehCategoriaBaseValida,
  type CategoriaAtleta,
} from "@/lib/auth/categorias-base";
import { ATLETA_POSICAO_OPTIONS, TAMANHO_UNIFORME_OPTIONS } from "@/lib/validation/schemas";
import { ATLETA_CLASSIFICACAO_OPTIONS } from "@/lib/futebol/classificacao-atleta";
import type { BancoCatalogoRow } from "@/lib/supabase/types";
import type { AtletaFormState } from "./actions";

const initialState: AtletaFormState = {};

/** Estado inicial do checkbox "Endereço de origem é diferente do atual" — ao reabrir um atleta já
 * cadastrado, parte de uma comparação campo a campo dos dois endereços (mesmo critério do `/ver`
 * em `app/atletas/[id]/ver/page.tsx`): se já eram iguais, começa desmarcado (colapsado); se já
 * tinha um endereço de origem diferente gravado, começa marcado, pra não esconder esse dado sem
 * avisar. Num atleta novo (sem nada preenchido ainda) os dois batem (vazio = vazio), então começa
 * desmarcado. Depois de um envio com erro de validação, `values.origemDiferente` já vem com "on"/""
 * ecoado pela action (mesmo padrão dos outros checkboxes) e tem prioridade sobre essa comparação. */
function enderecoOrigemDiferenteInicial(values: Record<string, string | undefined>): boolean {
  if (values.origemDiferente === "on") return true;
  if (values.origemDiferente === "") return false;
  return (
    (values.origemCep ?? "") !== (values.cep ?? "") ||
    (values.origemLogradouro ?? "") !== (values.logradouro ?? "") ||
    (values.origemNumero ?? "") !== (values.numero ?? "") ||
    (values.origemComplemento ?? "") !== (values.complemento ?? "") ||
    (values.origemBairro ?? "") !== (values.bairro ?? "") ||
    (values.origemCidade ?? "") !== (values.cidade ?? "") ||
    (values.origemUf ?? "") !== (values.uf ?? "")
  );
}

/**
 * Cadastro de Atleta — formulário único pro Futebol Profissional e pro Futebol de Base desde a
 * unificação de 28/10/2026 (ver docs/superpowers/specs/2026-10-28-unificacao-atletas-design.md).
 * Até então existiam `AtletaForm` (Profissional) e `AtletaBaseForm` (Base, quase idêntico, com
 * Categoria/Classificação/Responsáveis/Alojamento a mais) — colapsados aqui num só, com um
 * seletor de Categoria no topo que decide (reativamente, sem precisar salvar) quais seções
 * "Base-only" aparecem: "Responsáveis" e "Alojamento e escola" (dentro de Dados pessoais) e
 * "Agência" (Dados esportivos) só aparecem quando a categoria escolhida é uma das 7 categorias da
 * Base. Classificação (G1/G2/G3) e RG/CPF/data de nascimento valem pras duas categorias sem
 * distinção — RG/CPF/nascimento já eram obrigatórios nos dois formulários antigos, sem mudança
 * aqui.
 */
export function AtletaForm({
  action,
  entityId,
  defaultValues,
  fotoUrl,
  submitLabel,
  bancos = [],
}: {
  action: (prevState: AtletaFormState, formData: FormData) => Promise<AtletaFormState>;
  entityId?: string;
  defaultValues?: Record<string, string>;
  fotoUrl?: string | null;
  submitLabel: string;
  /** Catálogo de bancos (`bancos_catalogo`) pro select do campo "Banco" — ver `BancoField`. */
  bancos?: BancoCatalogoRow[];
}) {
  const [state, formAction] = useFormState(action, initialState);
  const values = state.values ?? defaultValues ?? {};
  const errors = state.fieldErrors ?? {};
  const [possuiAlergia, setPossuiAlergia] = useState(values.possuiAlergiaMedicamento === "on");
  const [categoria, setCategoria] = useState(values.categoria ?? "");
  const isBase = ehCategoriaBaseValida(categoria);
  const [recebeComoPf, setRecebeComoPf] = useState(values.recebeComoPf === "on");
  const [recebeComoPj, setRecebeComoPj] = useState(values.recebeComoPj === "on");
  const [origemDiferente, setOrigemDiferente] = useState(() => enderecoOrigemDiferenteInicial(values));

  return (
    <form action={formAction} className="space-y-6" encType="multipart/form-data">
      {entityId ? <input type="hidden" name="id" value={entityId} /> : null}

      <FormSection title="Categoria">
        <FieldGroup>
          {entityId ? (
            // Travado desde 05/11/2026 (ver docs/superpowers/specs/2026-11-04-atletas-
            // desativacao-transicao-pagamento-design.md) — a única forma de mudar a categoria de
            // um atleta já cadastrado passa a ser a ação "Transitar atleta" (quem tiver a
            // permissão), nunca este formulário. Um <select disabled> não posta valor nenhum, por
            // isso o hidden input ao lado garante que a categoria atual continue sendo enviada.
            <div>
              <span className="field-label">Categoria</span>
              <p className="rounded-md border border-linha bg-neutral-50 px-3 py-2 text-sm text-neutral-700">
                {categoria ? categoriaAtletaLabel(categoria as CategoriaAtleta) : "—"}
              </p>
              <input type="hidden" name="categoria" value={categoria} />
            </div>
          ) : (
            <SelectField
              label="Categoria"
              name="categoria"
              required
              defaultValue={categoria}
              onChange={setCategoria}
              error={errors.categoria}
            >
              <option value="">Selecione</option>
              {CATEGORIAS_ATLETA.map((cat) => (
                <option key={cat.value} value={cat.value}>
                  {cat.label}
                </option>
              ))}
            </SelectField>
          )}
        </FieldGroup>
      </FormSection>

      <FormSection title="Dados pessoais">
        <FieldGroup>
          <div className="sm:col-span-2">
            <PhotoField label="Foto" name="foto" currentUrl={fotoUrl} showDownload />
          </div>
          <TextField
            label="Nome completo"
            name="nomeCompleto"
            required
            defaultValue={values.nomeCompleto}
            error={errors.nomeCompleto}
          />
          <TextField
            label="Apelido"
            name="apelido"
            defaultValue={values.apelido}
            error={errors.apelido}
            placeholder="Como aparece nos pôsteres de Relacionados (ex: Thomas Kayck)"
          />
          <TextField label="RG" name="rg" required defaultValue={values.rg} error={errors.rg} />
          <CpfField label="CPF" name="cpf" required defaultValue={values.cpf} error={errors.cpf} />
          <TextField
            label="Data de nascimento"
            name="dataNascimento"
            type="date"
            required
            defaultValue={values.dataNascimento}
            error={errors.dataNascimento}
          />
          <TelefoneField
            label="Telefone"
            name="telefone"
            defaultValue={values.telefone}
            error={errors.telefone}
          />
          <TextField
            label="Email"
            name="email"
            type="email"
            defaultValue={values.email}
            error={errors.email}
          />
          <div className="sm:col-span-2">
            <div className="flex items-center gap-2">
              <input
                id="possuiAlergiaMedicamento"
                name="possuiAlergiaMedicamento"
                type="checkbox"
                checked={possuiAlergia}
                onChange={(e) => setPossuiAlergia(e.target.checked)}
                className="h-4 w-4 rounded border-neutral-300 text-grena focus:ring-grena"
              />
              <label htmlFor="possuiAlergiaMedicamento" className="text-sm font-medium text-neutral-700">
                Possui alergia a algum medicamento
              </label>
            </div>
            {possuiAlergia ? (
              <div className="mt-3">
                <TextField
                  label="Qual"
                  name="alergiaMedicamentoQual"
                  defaultValue={values.alergiaMedicamentoQual}
                  error={errors.alergiaMedicamentoQual}
                />
              </div>
            ) : null}
          </div>
          <TextField
            label="Naturalidade"
            name="cidadeNatal"
            defaultValue={values.cidadeNatal}
            error={errors.cidadeNatal}
          />
          <TextField
            label="UF natal"
            name="ufNatal"
            maxLength={2}
            defaultValue={values.ufNatal}
            error={errors.ufNatal}
            placeholder="Ex: SP"
          />
        </FieldGroup>
        <div className="mt-4">
          <p className="field-label">Endereço atual (com busca por CEP)</p>
          <EnderecoFields
            defaultValues={{
              cep: values.cep,
              logradouro: values.logradouro,
              numero: values.numero,
              complemento: values.complemento,
              bairro: values.bairro,
              cidade: values.cidade,
              uf: values.uf,
            }}
            errors={{
              cep: errors.cep,
              logradouro: errors.logradouro,
              numero: errors.numero,
              complemento: errors.complemento,
              bairro: errors.bairro,
              cidade: errors.cidade,
              uf: errors.uf,
            }}
          />
        </div>
        <div className="mt-4">
          {/* Até 17/11/2026 "Endereço de origem" ficava sempre visível, igual ao atual — Mateus
              achou que tomava espaço à toa num caso que é raro (maioria dos atletas mora onde
              nasceu/foi captado). Agora só aparece quando marcado aqui; desmarcado, a action grava
              o próprio endereço atual nos campos de origem (ver `resolverEnderecoOrigem` em
              app/atletas/actions.ts) — mesmo critério de "igual ao atual" que o `/ver` já usa pra
              não repetir os dois blocos. */}
          <label className="flex items-center gap-2 text-sm font-medium text-neutral-700">
            <input
              id="origemDiferente"
              name="origemDiferente"
              type="checkbox"
              checked={origemDiferente}
              onChange={(e) => setOrigemDiferente(e.target.checked)}
              className="h-4 w-4 rounded border-neutral-300 text-grena focus:ring-grena"
            />
            Endereço de origem é diferente do atual
          </label>
          {origemDiferente ? (
            <div className="mt-3">
              <p className="field-label">Endereço de origem (com busca por CEP)</p>
              <EnderecoFields
                namePrefix="origem"
                defaultValues={{
                  cep: values.origemCep,
                  logradouro: values.origemLogradouro,
                  numero: values.origemNumero,
                  complemento: values.origemComplemento,
                  bairro: values.origemBairro,
                  cidade: values.origemCidade,
                  uf: values.origemUf,
                }}
                errors={{
                  cep: errors.origemCep,
                  logradouro: errors.origemLogradouro,
                  numero: errors.origemNumero,
                  complemento: errors.origemComplemento,
                  bairro: errors.origemBairro,
                  cidade: errors.origemCidade,
                  uf: errors.origemUf,
                }}
              />
            </div>
          ) : (
            <p className="mt-2 text-sm text-neutral-500">O endereço de origem será o mesmo do atual.</p>
          )}
        </div>

        {/* Só faz sentido pra atleta menor de idade, então só aparece pras categorias da Base — os
            campos continuam existindo no banco pra qualquer categoria (ver `atletaSchema`), então
            nada se perde ao trocar a Categoria de ida e volta antes de salvar. */}
        {isBase ? (
          <div className="mt-4">
            <p className="field-label">Responsáveis</p>
            <FieldGroup>
              <TextField label="Nome da mãe" name="maeNome" defaultValue={values.maeNome} error={errors.maeNome} />
              <TelefoneField
                label="Telefone da mãe"
                name="maeTelefone"
                defaultValue={values.maeTelefone}
                error={errors.maeTelefone}
              />
              <TextField
                label="Email da mãe"
                name="emailMae"
                type="email"
                defaultValue={values.emailMae}
                error={errors.emailMae}
              />
              {/* CPF dos responsáveis — pedido pelo Contrato de Formação (ver docs/superpowers/
                  specs/2026-11-09-contrato-formacao-design.md): o modelo padrão do contrato exige
                  o CPF da mãe e do pai, que não existia neste formulário até então. */}
              <CpfField label="CPF da mãe" name="maeCpf" defaultValue={values.maeCpf} error={errors.maeCpf} />
              <TextField label="Nome do pai" name="paiNome" defaultValue={values.paiNome} error={errors.paiNome} />
              <TelefoneField
                label="Telefone do pai"
                name="paiTelefone"
                defaultValue={values.paiTelefone}
                error={errors.paiTelefone}
              />
              <TextField
                label="Email do pai"
                name="emailPai"
                type="email"
                defaultValue={values.emailPai}
                error={errors.emailPai}
              />
              <CpfField label="CPF do pai" name="paiCpf" defaultValue={values.paiCpf} error={errors.paiCpf} />
            </FieldGroup>
          </div>
        ) : null}

        {/* "Alojamento e ajuda de custo" deixou de ser uma seção própria em 17/11/2026 (pedido do
            Mateus) — "Valor de ajuda de custo" saiu de vez (ficou redundante com a Bolsa de
            aprendizagem, que já cobre esse valor pro Contrato de Formação), e o que sobrou
            (alojamento/escola) virou mais uma parte separada aqui dentro de "Dados pessoais",
            mesmo padrão visual de "Responsáveis" acima. */}
        {isBase ? (
          <div className="mt-4">
            <p className="field-label">Alojamento e escola</p>
            <FieldGroup>
              <div className="flex items-center gap-2 sm:col-span-2">
                <input
                  id="alojado"
                  name="alojado"
                  type="checkbox"
                  defaultChecked={values.alojado === "on"}
                  className="h-4 w-4 rounded border-neutral-300 text-grena focus:ring-grena"
                />
                <label htmlFor="alojado" className="text-sm font-medium text-neutral-700">
                  Mora no alojamento do clube
                </label>
              </div>
              <TextField label="Escola" name="escola" defaultValue={values.escola} error={errors.escola} />
            </FieldGroup>
          </div>
        ) : null}
      </FormSection>

      <FormSection title="Dados esportivos">
        <FieldGroup>
          <SelectField
            label="Posição"
            name="posicao"
            required
            defaultValue={values.posicao}
            error={errors.posicao}
          >
            <option value="">Selecione</option>
            {ATLETA_POSICAO_OPTIONS.map((posicao) => (
              <option key={posicao} value={posicao}>
                {posicao}
              </option>
            ))}
          </SelectField>
          <TextField
            label="Número da camisa"
            name="numeroCamisa"
            type="number"
            min={0}
            defaultValue={values.numeroCamisa}
            error={errors.numeroCamisa}
          />
          {/* Pedido do Mateus em 05/11/2026: movido pro topo da seção, perto de Posição/Número da
              camisa (era o último campo) — ver docs/superpowers/specs/2026-11-04-atletas-
              desativacao-transicao-pagamento-design.md. */}
          <SelectField
            label="Tamanho do uniforme"
            name="tamanhoUniforme"
            defaultValue={values.tamanhoUniforme}
            error={errors.tamanhoUniforme}
          >
            <option value="">Não informado</option>
            {TAMANHO_UNIFORME_OPTIONS.map((tamanho) => (
              <option key={tamanho} value={tamanho}>
                {tamanho}
              </option>
            ))}
          </SelectField>
          <TextField
            label="Número CBF"
            name="numeroCbf"
            type="number"
            min={0}
            defaultValue={values.numeroCbf}
            error={errors.numeroCbf}
          />
          <SelectField
            label="Pé dominante"
            name="peDominante"
            defaultValue={values.peDominante}
            error={errors.peDominante}
          >
            <option value="">Não informado</option>
            <option value="destro">Destro</option>
            <option value="canhoto">Canhoto</option>
            <option value="ambidestro">Ambidestro</option>
          </SelectField>
          <SelectField
            label="Status"
            name="status"
            defaultValue={values.status ?? "liberado"}
            error={errors.status}
          >
            <option value="liberado">Liberado</option>
            <option value="departamento_medico">Depto. Médico</option>
            <option value="transicao">Transição</option>
            {/* Normalmente só a tela de Relatório de Dispensa (Base) ou uma edição manual grava
                este valor — fica aqui também pra o <select> exibir certo um atleta já dispensado. */}
            <option value="dispensado">Dispensado</option>
          </SelectField>
          {/* Até 28/10/2026 era só da Base; a unificação estendeu pro Profissional também (decisão
              do Mateus). */}
          <SelectField
            label="Classificação"
            name="classificacao"
            defaultValue={values.classificacao}
            error={errors.classificacao}
          >
            <option value="">Não classificado</option>
            {ATLETA_CLASSIFICACAO_OPTIONS.map((opcao) => (
              <option key={opcao.value} value={opcao.value}>
                {opcao.label}
              </option>
            ))}
          </SelectField>
          <TextField
            label="Data de início no clube"
            name="dataInicioClube"
            type="date"
            defaultValue={values.dataInicioClube}
            error={errors.dataInicioClube}
          />
          <TextField
            label="Empresário/representante"
            name="empresarioNome"
            defaultValue={values.empresarioNome}
            error={errors.empresarioNome}
          />
          <TextField
            label="Telefone do empresário"
            name="empresarioTelefone"
            defaultValue={values.empresarioTelefone}
            error={errors.empresarioTelefone}
          />
          <TextField
            label="Email do empresário"
            name="empresarioEmail"
            type="email"
            defaultValue={values.empresarioEmail}
            error={errors.empresarioEmail}
          />
          {isBase ? (
            <TextField label="Agência" name="agencia" defaultValue={values.agencia} error={errors.agencia} />
          ) : null}
        </FieldGroup>
      </FormSection>

      {/* Até 17/11/2026 só aparecia com um Contrato Vigente Definitivo/Formação/Empréstimo
          cadastrado (`atletaTemDadosPagamento`) — Mateus pediu pra não depender disso: agora
          aparece sempre, e "Recebe como Pessoa Física"/"Pessoa Jurídica" abaixo são os próprios
          interruptores que ativam cada bloco, pra qualquer atleta, com ou sem contrato. */}
      <FormSection title="Dados de Pagamento">
          <FieldGroup>
            <div className="flex items-center gap-2 sm:col-span-2">
              <input
                id="recebeComoPf"
                name="recebeComoPf"
                type="checkbox"
                checked={recebeComoPf}
                onChange={(e) => setRecebeComoPf(e.target.checked)}
                className="h-4 w-4 rounded border-neutral-300 text-grena focus:ring-grena"
              />
              <label htmlFor="recebeComoPf" className="text-sm font-medium text-neutral-700">
                Recebe como Pessoa Física
              </label>
            </div>
            {recebeComoPf ? (
              <>
                <ChavePixFields
                  tipoDefaultValue={values.pfChavePixTipo}
                  chaveDefaultValue={values.pfChavePix}
                  tipoError={errors.pfChavePixTipo}
                  chaveError={errors.pfChavePix}
                  chaveRequired
                  nomeTipo="pfChavePixTipo"
                  nomeChave="pfChavePix"
                />
                <BancoField
                  bancos={bancos}
                  defaultValue={values.pfBanco}
                  error={errors.pfBanco}
                  novoBancoError={errors.novoBancoNome}
                />
                <TextField
                  label="Agência"
                  name="pfAgencia"
                  defaultValue={values.pfAgencia}
                  error={errors.pfAgencia}
                />
                <TextField label="Conta" name="pfConta" defaultValue={values.pfConta} error={errors.pfConta} />
              </>
            ) : null}
          </FieldGroup>
          <FieldGroup>
            <div className="flex items-center gap-2 sm:col-span-2">
              <input
                id="recebeComoPj"
                name="recebeComoPj"
                type="checkbox"
                checked={recebeComoPj}
                onChange={(e) => setRecebeComoPj(e.target.checked)}
                className="h-4 w-4 rounded border-neutral-300 text-grena focus:ring-grena"
              />
              <label htmlFor="recebeComoPj" className="text-sm font-medium text-neutral-700">
                Recebe como Pessoa Jurídica
              </label>
            </div>
            {recebeComoPj ? (
              <>
                <TextField
                  label="Nome da Empresa de Imagem"
                  name="empresaImagemNome"
                  defaultValue={values.empresaImagemNome}
                  error={errors.empresaImagemNome}
                />
                <TextField
                  label="CNPJ"
                  name="empresaImagemCnpj"
                  placeholder="00.000.000/0000-00"
                  defaultValue={values.empresaImagemCnpj}
                  error={errors.empresaImagemCnpj}
                />
                <ChavePixFields
                  tipoDefaultValue={values.empresaImagemChavePixTipo}
                  chaveDefaultValue={values.empresaImagemChavePix}
                  tipoError={errors.empresaImagemChavePixTipo}
                  chaveError={errors.empresaImagemChavePix}
                  chaveRequired
                  nomeTipo="empresaImagemChavePixTipo"
                  nomeChave="empresaImagemChavePix"
                />
              </>
            ) : null}
          </FieldGroup>
      </FormSection>

      {state.error ? (
        <p className="rounded-md bg-red-50 px-3 py-2 text-sm text-red-700">{state.error}</p>
      ) : null}

      <div className="flex gap-3">
        <SubmitButton label={submitLabel} />
      </div>
    </form>
  );
}
