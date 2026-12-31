import { ArrowUp } from "lucide-react"
import { type ComponentProps, createContext, use } from "react"
import { Button } from "../../ui/button"
import { cn } from "../../utils/cn"

type Composer = {
  value: string
  onValueChange: (value: string) => void
  pending: boolean
  disabled: boolean
  ready: boolean
}

const Context = createContext<Composer | null>(null)

function useComposer() {
  const composer = use(Context)
  if (!composer) throw new Error("PromptComposer parts must be inside <PromptComposer>")
  return composer
}

/**
 * Where a request to an assistant is written. Enter sends, Shift+Enter breaks the line. The text stays
 * until the owner empties `value`, so nothing typed is lost when sending fails.
 */
export function PromptComposer({
  className,
  value,
  onValueChange,
  onSubmit,
  pending = false,
  disabled = false,
  ready = false,
  ...props
}: Omit<ComponentProps<"form">, "onSubmit"> &
  Pick<Composer, "value" | "onValueChange"> & {
    /** Runs with the trimmed text. */
    onSubmit: (value: string) => void
    /** An answer is on its way: the next text can be written, not sent. */
    pending?: boolean
    disabled?: boolean
    /** It says enough without a text, for example because a topic is picked. */
    ready?: boolean
  }) {
  return (
    <Context value={{ value, onValueChange, pending, disabled, ready }}>
      <form
        data-slot="prompt-composer"
        onSubmit={(event) => {
          event.preventDefault()
          if ((value.trim() || ready) && !pending && !disabled) onSubmit(value.trim())
        }}
        className={cn(
          "squircle flex w-full flex-col rounded-(--radius-card) bg-card text-sm shadow-(--elevation-card) transition-shadow duration-500 ease-in-out motion-reduce:transition-none has-[textarea:focus-visible]:shadow-(--elevation-input-focus)",
          className,
        )}
        {...props}
      />
    </Context>
  )
}

export function PromptComposerInput({
  className,
  onKeyDown,
  ...props
}: Omit<ComponentProps<"textarea">, "value" | "onChange" | "disabled">) {
  const { value, onValueChange, disabled } = useComposer()
  return (
    <textarea
      data-slot="prompt-composer-input"
      rows={1}
      value={value}
      disabled={disabled}
      onChange={(event) => onValueChange(event.target.value)}
      onKeyDown={(event) => {
        onKeyDown?.(event)
        // While an input method is composing, Enter accepts the suggestion.
        if (event.key !== "Enter" || event.shiftKey || event.nativeEvent.isComposing) return
        event.preventDefault()
        event.currentTarget.form?.requestSubmit()
      }}
      className={cn(
        "field-sizing-content max-h-48 min-h-14 min-w-0 flex-1 resize-none bg-transparent px-4 pt-3 pb-2 text-[1rem] outline-none placeholder:text-placeholder disabled:cursor-not-allowed disabled:text-disabled-foreground md:text-sm",
        className,
      )}
      {...props}
    />
  )
}

export function PromptComposerToolbar({ className, ...props }: ComponentProps<"div">) {
  return (
    <div
      data-slot="prompt-composer-toolbar"
      className={cn("flex shrink-0 items-center gap-1 p-2", className)}
      {...props}
    />
  )
}

/** The round send button; name it with `aria-label`. */
export function PromptComposerSubmit(
  props: Omit<ComponentProps<typeof Button>, "children" | "type"> & { "aria-label": string },
) {
  const { value, pending, disabled, ready } = useComposer()
  return (
    <Button
      type="submit"
      size="icon"
      loading={pending}
      disabled={disabled || (!value.trim() && !ready)}
      {...props}
    >
      <ArrowUp aria-hidden />
    </Button>
  )
}
