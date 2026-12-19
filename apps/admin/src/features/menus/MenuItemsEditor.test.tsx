import { render, screen } from "@testing-library/react"
import { describe, expect, it, vi } from "vitest"
import { MenuItemsEditor } from "./MenuItemsEditor"
import type { DraftItem } from "./menuTree"

const item = (patch: Partial<DraftItem> = {}): DraftItem => ({
  id: "mi_1",
  label: "Home",
  targetType: "url",
  target: "/",
  broken: false,
  children: [],
  ...patch,
})

function renderWithError(error: string) {
  return render(
    <MenuItemsEditor
      items={[item()]}
      errors={{ items: { mi_1: error } }}
      canSave
      onChange={vi.fn()}
    />,
  )
}

describe("MenuItemsEditor field errors", () => {
  it("flags only the target field when only the target is invalid", () => {
    renderWithError("Target is required.")

    expect(screen.getByLabelText("Label")).not.toHaveAttribute("aria-invalid", "true")
    expect(screen.getByLabelText("Target")).toHaveAttribute("aria-invalid", "true")
  })

  it("flags only the label field when only the label is invalid", () => {
    renderWithError("Label is required.")

    expect(screen.getByLabelText("Label")).toHaveAttribute("aria-invalid", "true")
    expect(screen.getByLabelText("Target")).not.toHaveAttribute("aria-invalid", "true")
  })
})

describe("MenuItemsEditor length limits", () => {
  it("caps label and target lengths by target type", () => {
    const { rerender } = render(
      <MenuItemsEditor items={[item()]} errors={{ items: {} }} canSave onChange={vi.fn()} />,
    )
    expect(screen.getByLabelText("Label")).toHaveAttribute("maxLength", "120")
    expect(screen.getByLabelText("Target")).toHaveAttribute("maxLength", "2048")

    rerender(
      <MenuItemsEditor
        items={[item({ targetType: "product", target: "prd_1" })]}
        errors={{ items: {} }}
        canSave
        onChange={vi.fn()}
      />,
    )
    expect(screen.getByLabelText("Target")).toHaveAttribute("maxLength", "64")
  })
})
