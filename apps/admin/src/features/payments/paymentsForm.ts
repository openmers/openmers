import type { ContractClient, contract } from "@openmers/contract"
import { m } from "../../paraglide/messages.js"
import {
  emptyHandlerArgs,
  findHandler,
  type HandlerDef,
  type HandlerForm,
  handlerToForm,
  parseHandlerArgs,
} from "./paymentHandlers"

type Client = ContractClient<typeof contract>
export type PaymentMethodDetail = Awaited<ReturnType<Client["admin"]["paymentMethods"]["get"]>>
export type PaymentMethodListItem = Awaited<
  ReturnType<Client["admin"]["paymentMethods"]["list"]>
>["items"][number]
export type CreateInput = Parameters<Client["admin"]["paymentMethods"]["create"]>[0]
export type UpdateInput = Parameters<Client["admin"]["paymentMethods"]["update"]>[0]

export type PaymentFormValues = {
  /** Externally visible identity; entered on create, read-only on edit. */
  code: string
  name: string
  position: string
  enabled: boolean
  handlerCode: string
  handler: HandlerForm
  channelIds: string[]
}

export type PaymentField = "code" | "name" | "position" | "handler" | "channelIds"
export type FieldErrors = Partial<Record<PaymentField | "form", string>>

const DEFAULT_HANDLER = "bankTransfer"

/** A new method starts disabled; the user has to enable it explicitly. */
export function emptyPayment(defs: readonly HandlerDef[]): PaymentFormValues {
  const def = findHandler(defs, DEFAULT_HANDLER)
  return {
    code: "",
    name: "",
    position: "",
    enabled: false,
    handlerCode: DEFAULT_HANDLER,
    handler: def ? emptyHandlerArgs(def) : {},
    channelIds: [],
  }
}

export function toValues(
  method: PaymentMethodDetail,
  defs: readonly HandlerDef[],
): PaymentFormValues {
  return {
    code: method.code,
    name: method.name,
    position: String(method.position),
    enabled: method.enabled,
    handlerCode: method.handlerCode,
    handler: handlerToForm(findHandler(defs, method.handlerCode), method.handlerArgs),
    channelIds: [...method.channelIds],
  }
}

/** Optional non-negative integer; an empty input is omitted, never coerced to 0. */
function parsePosition(raw: string): { value?: number; error?: string } {
  const text = raw.trim()
  if (text === "") return {}
  const value = Number(text)
  if (!Number.isInteger(value) || value < 0) return { error: "invalid" }
  return { value }
}

/** Code of a new method left without one: its name in plain letters, else the handler's. */
function newCode(values: PaymentFormValues): string {
  const fromName = values.name
    .toLowerCase()
    .replaceAll("ı", "i")
    .normalize("NFKD")
    .replace(/\p{M}/gu, "")
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-|-$/g, "")
    .slice(0, 64)
  return values.code.trim() || fromName || values.handlerCode
}

function validate(values: PaymentFormValues, isCreate: boolean, errors: FieldErrors) {
  if (isCreate) {
    const code = newCode(values)
    if (code.length > 64) errors.code = m.code_must_be_at_most_64_characters()
    else if (code === "new") errors.code = m.the_code_new_is_reserved()
  }
  const name = values.name.trim()
  if (name === "") errors.name = m.name_is_required()
  else if (name.length > 200) errors.name = m.name_must_be_at_most_200_characters()
  if (parsePosition(values.position).error) {
    errors.position = m.position_must_be_a_whole_number_of_0()
  }
}

/** Parses the selected handler; an unknown stored code is left out of the patch by the caller. */
function handlerArgs(
  values: PaymentFormValues,
  def: HandlerDef | undefined,
  errors: FieldErrors,
): { known: boolean; args: Record<string, unknown> } {
  if (!def) return { known: false, args: {} }
  const parsed = parseHandlerArgs(def, values.handler)
  if (parsed.error) errors.handler = parsed.error
  return { known: true, args: parsed.args ?? {} }
}

function basePatch(values: PaymentFormValues) {
  const position = parsePosition(values.position).value
  return {
    name: values.name.trim(),
    enabled: values.enabled,
    ...(position !== undefined ? { position } : {}),
  }
}

/** Builds and validates a create payload; checker fields are intentionally never sent. */
export function buildCreate(
  values: PaymentFormValues,
  defs: readonly HandlerDef[],
): {
  input: CreateInput
  errors: FieldErrors
} {
  const errors: FieldErrors = {}
  validate(values, true, errors)
  const handler = handlerArgs(values, findHandler(defs, values.handlerCode), errors)
  if (!handler.known) errors.handler = m.choose_a_handler()
  const position = parsePosition(values.position).value
  return {
    input: {
      code: newCode(values),
      name: values.name.trim(),
      enabled: values.enabled,
      ...(position !== undefined ? { position } : {}),
      handlerCode: values.handlerCode,
      handlerArgs: handler.args,
    },
    errors,
  }
}

/**
 * Builds and validates an update patch. A stored handler code that is not installed keeps its
 * handler and arguments untouched (neither is sent), and checker fields are never sent.
 */
export function buildUpdate(
  base: PaymentMethodDetail,
  values: PaymentFormValues,
  defs: readonly HandlerDef[],
): { input: UpdateInput; errors: FieldErrors } {
  const errors: FieldErrors = {}
  validate(values, false, errors)
  const def = findHandler(defs, values.handlerCode)
  const handler = handlerArgs(values, def, errors)
  // settings this form does not show survive an edit; the shown ones may have been cleared
  const hidden =
    def && values.handlerCode === base.handlerCode
      ? Object.fromEntries(
          Object.entries(base.handlerArgs).filter(
            ([name]) => !def.fields.some((field) => field.name === name),
          ),
        )
      : {}
  const patch = {
    ...basePatch(values),
    ...(def
      ? { handlerCode: values.handlerCode, handlerArgs: { ...hidden, ...handler.args } }
      : {}),
  }
  return { input: { code: base.code, patch }, errors }
}
