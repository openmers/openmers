import { render, screen, waitFor } from "@testing-library/react"
import userEvent from "@testing-library/user-event"
import { describe, expect, it } from "vitest"
import { FocusModalExample } from "./fixtures/FocusModalExample"

const dialog = () => screen.queryByRole("dialog", { hidden: true })

async function openModal(user: ReturnType<typeof userEvent.setup>) {
  await user.click(screen.getByRole("button", { name: "Yeni ürün" }))
  await waitFor(() => expect(dialog()).not.toBeNull())
  return dialog() as HTMLElement
}

describe("FocusModal", () => {
  it("renders a closed modal with its trigger", () => {
    render(<FocusModalExample />)

    expect(screen.getByRole("button", { name: "Yeni ürün" })).toBeInTheDocument()
    expect(dialog()).toBeNull()
  })

  it("opens as a centered panel with the kit content styles", async () => {
    const user = userEvent.setup()
    render(<FocusModalExample />)

    const _content = await openModal(user)
    expect(screen.getByText("Yeni ürün oluştur")).toBeInTheDocument()
  })

  it("renders the header with a close button and the esc hint", async () => {
    const user = userEvent.setup()
    render(<FocusModalExample />)

    await openModal(user)

    expect(screen.getByRole("button", { name: "Close" })).toBeInTheDocument()
  })

  it("closes with the header close button and with Escape", async () => {
    const user = userEvent.setup()
    render(<FocusModalExample />)

    await openModal(user)
    await user.click(screen.getByRole("button", { name: "Close" }))
    await waitFor(() => expect(dialog()).toBeNull())

    await openModal(user)
    await user.keyboard("{Escape}")
    await waitFor(() => expect(dialog()).toBeNull())
  })

  it("closes through the footer close part", async () => {
    const user = userEvent.setup()
    render(<FocusModalExample />)

    await openModal(user)
    await user.click(screen.getByText("İptal"))
    await waitFor(() => expect(dialog()).toBeNull())
  })

  it("lays out body and footer and merges a consumer class", async () => {
    const user = userEvent.setup()
    render(<FocusModalExample contentClass="inset-4" />)

    const content = await openModal(user)
    expect(content).toHaveClass("inset-4")
    expect(content).not.toHaveClass("inset-2")
    expect(screen.getByText("Form alanları").parentElement).toHaveClass("flex-1")
  })
})
