import { runCountdown } from "./banner"
import { sendOfferEvent } from "./offerEvents"
import { scratch, spin } from "./popupPlay"
import { mayOpen, type PopupMemory, type PopupRules, remembers } from "./popupRules"
import { markAdded, readMemory, readVisitor, takeAdded, writeMemory } from "./popupVisitor"

type Won = { prize: number | null; code: string | null; expiresAt: number | null }

const find = (root: HTMLElement, selector: string) => root.querySelector<HTMLElement>(selector)

/** Fills in what a sign-up won; `code` null means nothing was to be had. */
function showSuccess(root: HTMLElement, rules: PopupRules, { prize, code, expiresAt }: Won): void {
  const set = (selector: string, text: string | null) => {
    const element = find(root, selector)
    if (!element) return
    element.hidden = text === null
    if (text !== null && !element.querySelector("span")) element.textContent = text
  }
  const lost = prize !== null && !code
  for (const [selector, hidden] of [
    ["h2[data-won]", lost],
    ["span[data-won]", lost],
    ["[data-lost]", !lost],
    ["[data-code]", !code],
    ["[data-reveal]", !code],
  ] as const) {
    const element = find(root, selector)
    if (element) element.hidden = hidden
  }
  set("[data-prize]", prize !== null && code ? (rules.prizes[prize] ?? null) : null)
  if (code) {
    for (const text of root.querySelectorAll("[data-code-text], [data-reminder-code]")) {
      text.textContent = code
    }
    find(root, "[data-code] [data-copy]")?.setAttribute("data-copy", code)
    find(root, "[data-use]")?.setAttribute("href", `/discount/${encodeURIComponent(code)}`)
  }
  const until = find(root, "[data-expires]")
  if (until && expiresAt) {
    until.hidden = false
    const day = new Intl.DateTimeFormat(document.documentElement.lang, { dateStyle: "long" })
    const date = until.querySelector("span")
    if (date) date.textContent = day.format(expiresAt)
  }
}

const panel = (root: HTMLElement, name: "window" | "success") => {
  for (const one of root.querySelectorAll<HTMLElement>("[data-panel]")) {
    one.hidden = one.dataset.panel !== name
  }
}

/** Takes one pop-up through its steps. */
function control(root: HTMLElement, rules: PopupRules, preview: boolean) {
  const { offer: id = "" } = root.dataset
  const dialog = root.querySelector("dialog")
  const teaser = find(root, "[data-teaser]")
  const reminder = find(root, "[data-reminder]")
  let memory: PopupMemory = preview ? {} : readMemory(id)
  const remember = (more: PopupMemory) => {
    if (preview) return
    memory = { ...memory, at: Date.now(), visit: readVisitor().visit, ...more }
    writeMemory(id, memory)
  }
  const remind = () => {
    if (reminder && remembers(rules, memory, Date.now())) reminder.hidden = false
  }
  const open = (step: "window" | "success" = "window") => {
    if (!dialog || dialog.open) return
    if (teaser) teaser.hidden = true
    if (reminder) reminder.hidden = true
    panel(root, step)
    // opened in any other way it takes the focus, which belongs to the field the admin types in
    if (preview) dialog.open = true
    else if (dialog.classList.contains("fixed")) dialog.show()
    else dialog.showModal()
    if (step === "window") sendOfferEvent(id, "view")
  }

  dialog?.addEventListener("cancel", (event) => {
    if (rules.type === "age") event.preventDefault()
  })
  dialog?.addEventListener("close", () => {
    remember({})
    if (!memory.done && !preview) sendOfferEvent(id, "close")
    if (!memory.done && teaser && root.dataset.step !== "reminder") teaser.hidden = false
    remind()
  })
  root.addEventListener("click", (event) => {
    const target = event.target instanceof Element ? event.target : null
    const copy = target?.closest<HTMLElement>("[data-copy]")
    if (copy) void navigator.clipboard?.writeText(copy.dataset.copy ?? "")
    if (target?.closest("[data-teaser]")) open()
    else if (target?.closest("[data-reminder]")) open("success")
    else if (target?.closest("[data-refuse]")) {
      const sorry = find(root, "[data-sorry]")
      if (sorry) sorry.hidden = false
    } else if (target?.closest("[data-confirm]")) {
      remember({ done: true })
      sendOfferEvent(id, "click")
      dialog?.close()
    } else if (target?.closest("[data-used]") || copy) {
      if (target?.closest('[data-panel="window"]')) remember({ done: true })
      sendOfferEvent(id, "click")
    } else if (
      target?.closest("[data-close]") ||
      (target === dialog && rules.type !== "age" && dialog?.matches(":modal"))
    ) {
      dialog?.close()
    }
  })

  const form = root.querySelector<HTMLFormElement>("[data-signup]")
  form?.addEventListener("submit", async (event) => {
    event.preventDefault()
    if (preview) return
    const button = form.querySelector("button")
    const failed = form.querySelector<HTMLElement>("[data-error]")
    if (button) button.disabled = true
    if (failed) failed.hidden = true
    try {
      const lang = document.documentElement.lang
      const body = JSON.stringify({ id, lang, ...Object.fromEntries(new FormData(form)) })
      const headers = { "content-type": "application/json" }
      const response = await fetch("/offer-signup", { method: "POST", headers, body })
      if (!response.ok) throw new Error("refused")
      const won = (await response.json()) as Won
      remember({ done: true, code: won.code, expiresAt: won.expiresAt })
      if (won.prize !== null) await spin(root, won.prize)
      showSuccess(root, rules, won)
      panel(root, "success")
      if (won.code) scratch(root)
    } catch {
      if (failed) failed.hidden = false
    }
    if (button) button.disabled = false
  })
  for (const clock of root.querySelectorAll<HTMLElement>("[data-countdown]")) runCountdown(clock)
  if (!preview && memory.code) {
    const { code, expiresAt = null } = memory
    showSuccess(root, rules, { prize: null, code, expiresAt })
    remind()
  }
  return { id, rules, open, memory: () => memory, teaser, reminder }
}

/** Opens the first of the page's pop-ups whose moment comes; the others wait for another page. */
export function runPopups(roots: HTMLElement[]): void {
  const rulesOf = (root: HTMLElement) => JSON.parse(root.dataset.popup ?? "{}") as PopupRules
  const previewed = roots.find((root) => root.dataset.step)
  if (previewed) {
    preview(previewed, rulesOf(previewed))
    return
  }
  const visitor = readVisitor()
  const all = roots.map((root) => control(root, rulesOf(root), false))
  const waiting = all.filter(({ rules, memory }) => mayOpen(rules, memory(), visitor))
  let shown: (typeof all)[number] | undefined
  // `now` is a moment that does not come back, so the window opens without its small button
  const start = (one: (typeof all)[number], now = false) => {
    const closed = (one.memory().at ?? 0) >= visitor.now
    const waits = now && shown === one && !closed && one.teaser?.hidden === false
    if ((shown && !waits) || document.querySelector("dialog[open]")) return
    shown = one
    if (one.teaser && !now) one.teaser.hidden = false
    else one.open()
  }
  const on = (test: (rules: PopupRules) => boolean) => {
    const one = waiting.find(({ rules }) => test(rules))
    if (one) start(one, true)
  }
  for (const one of waiting) {
    const { after, scroll } = one.rules
    if (after !== null) setTimeout(() => start(one), after * 1000)
    if (scroll !== null) {
      const look = () => {
        const room = document.documentElement.scrollHeight - innerHeight
        if (room > 0 && (scrollY / room) * 100 < scroll) return
        removeEventListener("scroll", look)
        start(one)
      }
      addEventListener("scroll", look, { passive: true })
    }
  }
  document.documentElement.addEventListener("mouseleave", ({ clientY }) => {
    if (clientY <= 0) on(({ exit }) => exit)
  })
  const added = () => {
    if (takeAdded()) on(({ add }) => add)
  }
  document.addEventListener("submit", ({ target }) => {
    if (!(target instanceof HTMLFormElement)) return
    const action = new FormData(target).get("action")
    if (action === "add" || action === "bundle") markAdded()
  })
  // with the side cart the page stays; its own window goes first
  document.addEventListener("close", added, true)
  added()
}

/** The step the admin looks at, with a made-up code. */
function preview(root: HTMLElement, rules: PopupRules): void {
  const one = control(root, rules, true)
  const lucky = rules.type === "wheel" ? 0 : null
  showSuccess(root, rules, { prize: lucky, code: "HI7KQ2MX9P4T", expiresAt: null })
  const dialog = root.querySelector("dialog")
  const show = () => {
    const step = new URLSearchParams(location.hash.slice(1)).get("om_step") ?? "window"
    root.dataset.step = step
    if (one.teaser) one.teaser.hidden = step !== "teaser"
    if (one.reminder) one.reminder.hidden = step !== "reminder"
    if (step !== "window" && step !== "success") {
      dialog?.close()
      return
    }
    if (dialog?.open) panel(root, step)
    else one.open(step)
    if (step === "success") scratch(root)
  }
  show()
  addEventListener("hashchange", show)
}
