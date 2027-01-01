import { Alert, Button, Checkbox, Hint, Input, Label, toast } from "@openmers/ui"
import { Trash2, X } from "@openmers/ui/icons"
import { useMutation, useQueryClient } from "@tanstack/react-query"
import { useState } from "react"
import { rpc } from "../../../lib/api"
import { m } from "../../../paraglide/messages.js"
import type { ProductDetail } from "../productFormState"
import {
  type OptionValues,
  optionsProblem,
  quoted,
  splitValues,
  toOptionRows,
  toOptions,
} from "../productOptionsForm"
import { variantErrorMessage } from "../variantFormState"

/** Name and values of one option, or of a new one without a `code`. Saves at once, with the variants it calls for. */
export function OptionEditor({
  product,
  code,
  onDone,
}: {
  product: Pick<ProductDetail, "publicId" | "version" | "options">
  code?: string
  onDone: () => void
}) {
  const queryClient = useQueryClient()
  const option = product.options.find((item) => item.code === code)
  const [name, setName] = useState(option?.name ?? "")
  const [values, setValues] = useState(() => option?.values.map((value) => value.name) ?? [])
  const [text, setText] = useState("")
  const [createMissing, setCreateMissing] = useState(true)
  const [problem, setProblem] = useState<string | null>(null)

  const save = useMutation({
    mutationFn: (options: ReturnType<typeof toOptions>) =>
      rpc.admin.products.setOptions({
        publicId: product.publicId,
        version: product.version,
        options,
        createMissing,
      }),
    onSuccess: ({ created }) => {
      toast.success(created > 0 ? m.options_saved_variants_added({ created }) : m.options_saved())
      onDone()
    },
    onError: (error) => setProblem(variantErrorMessage(error)),
    // Also after a failure: some of the new variants may exist by then.
    onSettled: () => queryClient.invalidateQueries({ queryKey: rpc.admin.products.key() }),
  })

  /** What is typed counts too, so a forgotten Enter loses nothing. */
  const all = (typed = text) => [...new Set([...values, ...splitValues(typed).filter(Boolean)])]
  function add(typed = text) {
    setValues(all(typed))
    setText("")
  }

  function write(rows: OptionValues[]) {
    const options = toOptions(rows, product.options)
    const found = optionsProblem(options)
    setProblem(found)
    if (!found) save.mutate(options)
  }
  function submit() {
    const row = { code, name, values: all().map(quoted).join(", ") }
    if (!name.trim() && !row.values) return setProblem(m.give_every_option_a_name_like_size())
    const rows = toOptionRows(product.options)
    write(option ? rows.map((item) => (item.code === code ? row : item)) : [...rows, row])
  }

  return (
    <div className="flex flex-col gap-3">
      {problem ? <Alert variant="error">{problem}</Alert> : null}
      <div className="flex flex-col gap-1">
        <Label htmlFor="option-name">{m.option_name()}</Label>
        <Input
          id="option-name"
          value={name}
          maxLength={100}
          placeholder={m.size()}
          onChange={(event) => setName(event.target.value)}
        />
      </div>
      <div className="flex flex-col gap-1">
        <Label htmlFor="option-value">{m.values()}</Label>
        {values.length > 0 ? (
          <ul className="flex max-h-40 flex-wrap gap-1 overflow-y-auto pb-1">
            {values.map((value) => (
              <li
                key={value}
                className="flex min-h-6 items-center gap-1 rounded-(--radius-badge) bg-accent px-2 text-sm"
              >
                {value}
                <button
                  type="button"
                  aria-label={m.remove({ name: value })}
                  className="-me-1 cursor-pointer rounded-full p-0.5 text-muted-foreground outline-ring hover:text-foreground focus-visible:outline-2"
                  onClick={() => setValues(values.filter((item) => item !== value))}
                >
                  <X aria-hidden className="size-3" />
                </button>
              </li>
            ))}
          </ul>
        ) : null}
        <Input
          id="option-value"
          value={text}
          maxLength={2000}
          placeholder={m.small_medium_large()}
          onChange={(event) => {
            const typed = event.target.value
            // a comma ends a value, unless it is inside quotes
            const ended = typed.endsWith(",") && (typed.match(/"/g)?.length ?? 0) % 2 === 0
            if (ended) add(typed)
            else setText(typed)
          }}
          onKeyDown={(event) => {
            if (event.key !== "Enter") return
            event.preventDefault()
            if (text.trim()) add()
            else submit()
          }}
        />
        <Hint>{m.option_values_hint()}</Hint>
      </div>
      <div className="flex items-start gap-2">
        <Checkbox id="create-missing" checked={createMissing} onCheckedChange={setCreateMissing} />
        <Label htmlFor="create-missing">{m.add_a_variant_for_every_missing_combination_at()}</Label>
      </div>
      {option ? null : <Hint>{m.existing_variants_get_the_first_value_of_a()}</Hint>}
      <div className="flex items-center justify-between gap-2">
        {option ? (
          <Button
            type="button"
            size="small"
            variant="transparent"
            className="text-destructive hover:text-destructive"
            disabled={save.isPending}
            onClick={() =>
              write(toOptionRows(product.options).filter((item) => item.code !== code))
            }
          >
            <Trash2 aria-hidden />
            {m.remove_2()}
          </Button>
        ) : (
          <span />
        )}
        <Button type="button" size="small" isLoading={save.isPending} onClick={submit}>
          {m.save_option()}
        </Button>
      </div>
    </div>
  )
}
