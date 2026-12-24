import { createContext, use } from "react"

export type PromptVariant = "danger" | "confirmation"

export const PromptVariantContext = createContext<PromptVariant>("danger")

export function usePromptVariant(): PromptVariant {
  return use(PromptVariantContext)
}
