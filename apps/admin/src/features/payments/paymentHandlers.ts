import type { ContractClient, contract } from "@openmers/contract"
import { useQuery } from "@tanstack/react-query"
import { rpc } from "../../lib/api"

/** Handlers come from the server, since a store decides at build time which payment modules it has. */
export type HandlerDef = Awaited<
  ReturnType<ContractClient<typeof contract>["admin"]["paymentMethods"]["handlers"]>
>[number]
export type HandlerFieldDef = HandlerDef["fields"][number]
export type HandlerForm = Record<string, string>

/** `data` is `undefined` until loaded; the list only changes with a deploy. */
export function usePaymentHandlers() {
  return useQuery({
    ...rpc.admin.paymentMethods.handlers.queryOptions(),
    staleTime: Number.POSITIVE_INFINITY,
  })
}

export function findHandler(defs: readonly HandlerDef[], code: string): HandlerDef | undefined {
  return defs.find((def) => def.code === code)
}

/** A fresh argument set with the schema defaults; credentials are never part of it. */
export function emptyHandlerArgs(def: HandlerDef): HandlerForm {
  const form: HandlerForm = {}
  for (const field of def.fields) form[field.name] = field.defaultValue ?? ""
  return form
}

/** Stored `handlerArgs` → editable values; keys the form does not show are ignored. */
export function handlerToForm(
  def: HandlerDef | undefined,
  args: Record<string, unknown>,
): HandlerForm {
  if (!def) return {}
  const form: HandlerForm = {}
  for (const field of def.fields) {
    const value = args[field.name]
    if (field.kind === "int" || field.kind === "optionalInt") {
      form[field.name] = typeof value === "number" ? String(value) : (field.defaultValue ?? "")
    } else {
      form[field.name] = typeof value === "string" ? value : (field.defaultValue ?? "")
    }
  }
  return form
}

function parseString(
  raw: string | undefined,
  field: HandlerFieldDef,
): { value?: string; error?: string } {
  // IBANs are usually pasted in groups of four.
  const input = field.compact ? (raw ?? "").replace(/\s+/g, "").toUpperCase() : (raw ?? "")
  const text = input.trim()
  if (text === "") return field.kind === "optionalString" ? {} : { error: "required" }
  if (field.maxLength !== undefined && text.length > field.maxLength) return { error: "tooLong" }
  if (field.pattern && !new RegExp(field.pattern).test(text)) return { error: "pattern" }
  return { value: text }
}

function parseIntField(
  raw: string | undefined,
  field: HandlerFieldDef,
): { value?: number; error?: string } {
  const text = (raw ?? "").trim()
  if (text === "") {
    // An empty field must never become 0: required is an error, optional is omitted.
    return field.kind === "optionalInt" ? {} : { error: "required" }
  }
  const value = Number(text)
  if (!Number.isInteger(value)) return { error: "invalid" }
  if (field.min !== undefined && value < field.min) return { error: "invalid" }
  if (field.max !== undefined && value > field.max) return { error: "invalid" }
  return { value }
}

function describe(field: HandlerFieldDef, error: string): string {
  if (error === "required") return `${field.label} is required.`
  if (error === "tooLong") return `${field.label} must be at most ${field.maxLength} characters.`
  if (error === "pattern") return `${field.label}: ${field.patternHint ?? "invalid format."}`
  if (field.money) return `${field.label} must be a valid amount.`
  if (field.max !== undefined) {
    return `${field.label} must be a whole number between ${field.min ?? 0} and ${field.max}.`
  }
  if (field.min !== undefined) {
    return `${field.label} must be a whole number of ${field.min} or more.`
  }
  return `${field.label} must be a whole number.`
}

/** One handler's form values → the exact `handlerArgs` object, or a readable error. */
export function parseHandlerArgs(
  def: HandlerDef,
  form: HandlerForm,
): { args?: Record<string, unknown>; error?: string } {
  const args: Record<string, unknown> = {}
  for (const field of def.fields) {
    const result =
      field.kind === "int" || field.kind === "optionalInt"
        ? parseIntField(form[field.name], field)
        : parseString(form[field.name], field)
    if (result.error) return { error: describe(field, result.error) }
    if (result.value !== undefined) args[field.name] = result.value
  }
  return { args }
}
