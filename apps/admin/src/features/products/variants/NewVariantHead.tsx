import { Button, toast } from "@openmers/ui"
import { useState } from "react"
import { m } from "../../../paraglide/messages.js"
import { OptionPicker } from "./OptionPicker"
import { Picture } from "./Picture"
import type { NewVariant } from "./useNewVariant"

/** On a narrow screen it opens below the list, out of sight. */
const reveal = (node: HTMLElement | null) => node?.scrollIntoView?.({ block: "nearest" })

/** What the new variant is: one value of every option. The first open one asks by itself. */
export function NewVariantHead({ added, url }: { added: NewVariant; url: string | null }) {
  const { options, chosen } = added
  const [asking, setAsking] = useState<string | null>(
    () => options.find((option) => !chosen[option.code])?.code ?? null,
  )
  const [pending, setPending] = useState(false)
  const next = (after: string) =>
    setAsking(options.find((option) => option.code !== after && !chosen[option.code])?.code ?? null)
  return (
    <div ref={reveal} className="flex scroll-mt-20 scroll-mb-80 flex-wrap items-center gap-3 pb-4">
      <Picture url={url} size="large" />
      <div className="flex min-w-0 flex-1 flex-col gap-2">
        <h3 className="font-medium text-sm">{m.new_variant()}</h3>
        {options.length > 0 ? (
          <div className="flex flex-wrap gap-2">
            {options.map((option) => (
              <OptionPicker
                key={option.code}
                name={option.name}
                values={option.values}
                value={chosen[option.code]}
                isTaken={(code) => added.isTaken(option.code, code)}
                open={asking === option.code}
                onOpenChange={(open) => setAsking(open ? option.code : null)}
                onPick={(code) => {
                  added.pick(option.code, code)
                  next(option.code)
                }}
                onAdd={(name) => {
                  added.addValue(option.code, name)
                  next(option.code)
                }}
              />
            ))}
          </div>
        ) : null}
      </div>
      <div className="flex gap-2">
        <Button
          type="button"
          size="small"
          variant="secondary"
          disabled={pending}
          onClick={added.stop}
        >
          {m.cancel()}
        </Button>
        <Button
          type="button"
          size="small"
          disabled={!added.ready}
          isLoading={pending}
          onClick={() => {
            setPending(true)
            void added
              .save()
              .then((saved) => saved && toast.success(m.variant_added()))
              .finally(() => setPending(false))
          }}
        >
          {m.add_2()}
        </Button>
      </div>
    </div>
  )
}
