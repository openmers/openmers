import { Button, Popover, PopoverContent, PopoverTrigger } from "@openmers/ui"
import { Plus } from "@openmers/ui/icons"
import { Fragment, type ReactNode, useState } from "react"
import { m } from "../../../paraglide/messages.js"
import type { ProductDetail } from "../productFormState"
import { OptionEditor } from "./OptionEditor"

/** Values named in the bar; the rest is counted. */
const NAMED = 6

/** The product's options with their values; each opens where it stands. */
export function OptionsBar({
  product,
  disabled,
  children,
}: {
  product: Pick<ProductDetail, "publicId" | "version" | "options">
  disabled: boolean
  /** At the end of the bar. */
  children?: ReactNode
}) {
  const [open, setOpen] = useState<string | null>(null)
  const { options } = product
  const editor = (code?: string) => (
    <PopoverContent className="w-96 max-w-full p-3">
      <OptionEditor product={product} code={code} onDone={() => setOpen(null)} />
    </PopoverContent>
  )
  const toggle = (key: string) => (next: boolean) => setOpen(next ? key : null)
  return (
    <div className="flex flex-wrap items-center gap-2 px-4 py-3">
      {options.map((option) => (
        <Popover key={option.code} open={open === option.code} onOpenChange={toggle(option.code)}>
          <PopoverTrigger asChild>
            <button
              type="button"
              disabled={disabled}
              aria-label={m.edit_option({ name: option.name })}
              className="flex min-h-7 max-w-full cursor-pointer items-center gap-2 rounded-full bg-background ps-3 pe-1 text-sm shadow-(--elevation-input) outline-none transition-colors duration-100 hover:bg-muted focus-visible:shadow-(--elevation-input-focus) disabled:cursor-default aria-expanded:shadow-(--elevation-input-focus)"
            >
              <span className="shrink-0 font-medium">{option.name}</span>
              <span className="flex min-w-0 flex-wrap items-center rounded-full bg-accent px-1">
                {option.values.slice(0, NAMED).map((value, index) => (
                  <Fragment key={value.code}>
                    {index > 0 ? <span aria-hidden className="h-3 w-px bg-border" /> : null}
                    <span className="px-1.5 py-px">{value.name}</span>
                  </Fragment>
                ))}
                {option.values.length > NAMED ? (
                  <span className="px-1.5 text-muted-foreground">
                    +{option.values.length - NAMED}
                  </span>
                ) : null}
              </span>
            </button>
          </PopoverTrigger>
          {editor(option.code)}
        </Popover>
      ))}
      {disabled ? null : (
        <Popover open={open === ""} onOpenChange={toggle("")}>
          <PopoverTrigger asChild>
            <Button
              type="button"
              size="small"
              variant="transparent"
              aria-label={m.add_option()}
              title={m.add_option()}
            >
              <Plus aria-hidden />
              {options.length === 0 ? m.add_option() : null}
            </Button>
          </PopoverTrigger>
          {editor()}
        </Popover>
      )}
      {children ? <div className="ms-auto">{children}</div> : null}
    </div>
  )
}
