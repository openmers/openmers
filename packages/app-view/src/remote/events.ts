import type { AppEvent } from "../tree"

const isEvent = (value: unknown): value is AppEvent =>
  typeof value === "object" && value !== null && "$event" in value

/** The arguments of a handler; an event has what the page read of it, and the methods handlers like to call. */
export function revive(args: unknown[]): unknown[] {
  return args.map((arg) => {
    if (!isEvent(arg)) return arg
    const { target, fields, ...event } = arg.$event
    const element = { ...target, fields, reset: () => undefined }
    // the page has stopped the form from leaving already
    const nothing = () => undefined
    return {
      ...event,
      target: element,
      currentTarget: element,
      preventDefault: nothing,
      stopPropagation: nothing,
      persist: nothing,
    }
  })
}

/** `new FormData(event.currentTarget)` works as in a page: the fields came with the event. */
export function installFormData(): void {
  const Native = globalThis.FormData
  if (!Native) return
  globalThis.FormData = class extends Native {
    constructor(form?: HTMLFormElement | { fields?: [string, string][] }, button?: HTMLElement) {
      const fields = form && "fields" in form && Array.isArray(form.fields) ? form.fields : null
      // a real form, where the page and the app share one thread (the preview in the admin)
      super(fields ? undefined : (form as HTMLFormElement | undefined), button)
      for (const [name, value] of fields ?? []) this.append(name, value)
    }
  } as typeof FormData
}
