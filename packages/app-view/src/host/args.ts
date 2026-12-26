import type { AppEvent } from "../tree"

type EventLike = {
  type: string
  key?: unknown
  currentTarget: EventTarget | null
  preventDefault(): void
}

const isEvent = (value: unknown): value is EventLike =>
  typeof value === "object" &&
  value !== null &&
  "currentTarget" in value &&
  "preventDefault" in value

function read(event: EventLike): AppEvent {
  const element = event.currentTarget as Partial<HTMLInputElement> | null
  const form =
    typeof HTMLFormElement !== "undefined" && element instanceof HTMLFormElement ? element : null
  const { value, checked, name } = form
    ? { value: undefined, checked: undefined, name: form.name }
    : (element ?? {})
  const fields = form
    ? [...new FormData(form)].flatMap(([field, entry]): [string, string][] =>
        typeof entry === "string" ? [[field, entry]] : [],
      )
    : undefined
  return {
    $event: {
      type: event.type,
      ...(typeof event.key === "string" ? { key: event.key } : {}),
      target: {
        ...(typeof value === "string" ? { value } : {}),
        ...(typeof checked === "boolean" ? { checked } : {}),
        ...(typeof name === "string" ? { name } : {}),
      },
      ...(fields ? { fields } : {}),
    },
  }
}

/** The arguments of a handler as data the app may see. A form stays on the page. */
export function argsFor(name: string, args: unknown[]): unknown[] {
  return args.flatMap((arg) => {
    if (isEvent(arg)) {
      const event = read(arg)
      if (name === "onSubmit") arg.preventDefault()
      return [event]
    }
    try {
      const text = JSON.stringify(arg)
      return [text === undefined ? undefined : JSON.parse(text)]
    } catch {
      return [undefined]
    }
  })
}

/** The new value in the arguments of a change handler. */
export function changed(name: "value" | "checked" | "pressed" | "open", args: unknown[]): unknown {
  const [first] = args as { $event?: AppEvent["$event"] }[]
  const target = first?.$event?.target
  return target ? target[name as "value"] : first
}
