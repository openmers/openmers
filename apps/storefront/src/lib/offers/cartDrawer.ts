import { sendOfferEvent } from "./offerEvents"

/**
 * Browser side of the cart that slides in. The server draws its contents; every form in it, and the
 * "add to cart" form of a page, is sent as it is and answered with the new contents. Whatever goes wrong
 * falls back to the cart page, which works without any of this.
 */
export function runCartDrawer(dialog: HTMLDialogElement): void {
  const { offer = "", cartPath = "", drawerPath = "", opensOnAdd } = dialog.dataset
  const body = dialog.querySelector<HTMLElement>("[data-drawer-body]")
  if (!body) return

  const adds = (action: FormDataEntryValue | null) => action === "add" || action === "bundle"
  // not `form.action`: these forms have a field of that name
  const isCartForm = (form: HTMLFormElement) => form.getAttribute("action") === cartPath

  async function show(load: Promise<Response>): Promise<void> {
    dialog.setAttribute("aria-busy", "true")
    if (!dialog.open) {
      dialog.showModal()
      sendOfferEvent(offer, "view")
    }
    const response = await load
    if (!response.ok || !response.headers.has("x-om-drawer")) throw new Error("no drawer")
    const focused = body?.contains(document.activeElement)
      ? document.activeElement?.getAttribute("data-keep-focus")
      : null
    if (body) body.innerHTML = await response.text()
    dialog.removeAttribute("aria-busy")
    if (focused) {
      body?.querySelector<HTMLElement>(`[data-keep-focus="${CSS.escape(focused)}"]`)?.focus()
    }
  }

  document.addEventListener("click", (event) => {
    const target = event.target instanceof Element ? event.target : null
    if (target === dialog || target?.closest("[data-drawer-close]")) {
      dialog.close()
      return
    }
    const link = target?.closest("a")
    if (!link || dialog.contains(link) || new URL(link.href, location.href).pathname !== cartPath) {
      if (link?.hasAttribute("data-checkout")) sendOfferEvent(offer, "click")
      return
    }
    if (event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return
    event.preventDefault()
    show(fetch(drawerPath)).catch(() => location.assign(cartPath))
  })

  document.addEventListener("submit", (event) => {
    const form = event.target
    if (!(form instanceof HTMLFormElement) || event.defaultPrevented || !isCartForm(form)) return
    const data = new FormData(form, event.submitter)
    const inside = dialog.contains(form)
    if (!inside && (opensOnAdd === undefined || !adds(data.get("action")))) return
    event.preventDefault()
    data.set("drawer", "1")
    const files = [...data.values()].some((value) => value instanceof File)
    const sent = files ? data : new URLSearchParams([...data].map(([k, v]) => [k, String(v)]))
    show(fetch(cartPath, { method: "POST", body: sent })).catch(() => location.assign(cartPath))
  })

  // a typed quantity is sent when the field is left
  dialog.addEventListener("change", (event) => {
    if (event.target instanceof HTMLInputElement && event.target.name === "quantity") {
      event.target.form?.requestSubmit()
    }
  })
}
