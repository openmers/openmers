import {
  Button,
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuRadioGroup,
  DropdownMenuRadioItem,
  DropdownMenuTrigger,
  Hint,
  Label,
} from "@openmers/ui"
import { ChevronDown } from "@openmers/ui/icons"
import { useQuery } from "@tanstack/react-query"
import { TypePicker } from "../../components/TypePicker"
import { rpc } from "../../lib/api"
import { m } from "../../paraglide/messages.js"
import type { FieldForm } from "./fieldForm"
import { kindGroups, ONE_ONLY } from "./fieldKinds"

/** One value or a list, and of what. Neither changes once the field is there. */
export function FieldTypeField({
  form,
  created,
  onChange,
}: {
  form: FieldForm
  created: boolean
  onChange: (patch: Partial<FieldForm>) => void
}) {
  const types = useQuery(rpc.admin.contentTypes.list.queryOptions())
  const single = ONE_ONLY.has(form.kind)
  const list = form.list && !single
  return (
    <div className="flex flex-col gap-1">
      <Label id="field-type-label" htmlFor="field-type">
        {m.type()}
      </Label>
      <TypePicker
        id="field-type"
        labelledBy="field-type-label"
        groups={kindGroups(types.data?.items ?? [])}
        value={form.kind}
        disabled={created}
        start={
          <DropdownMenu>
            <DropdownMenuTrigger asChild>
              <Button
                type="button"
                size="small"
                variant="secondary"
                className="ms-1 h-6 shrink-0 rounded-(--radius-inner) bg-accent shadow-none"
                aria-label={m.one_or_list()}
                disabled={created || single}
              >
                {list ? m.list() : m.one_value()}
                <ChevronDown aria-hidden />
              </Button>
            </DropdownMenuTrigger>
            <DropdownMenuContent align="start">
              <DropdownMenuRadioGroup
                value={list ? "list" : "one"}
                onValueChange={(next) => onChange({ list: next === "list" })}
              >
                <DropdownMenuRadioItem value="one">{m.one_value_hint()}</DropdownMenuRadioItem>
                <DropdownMenuRadioItem value="list">{m.list_of_values()}</DropdownMenuRadioItem>
              </DropdownMenuRadioGroup>
            </DropdownMenuContent>
          </DropdownMenu>
        }
        // a limit of one type says nothing about another
        onChange={(kind) => onChange({ kind, min: "", max: "" })}
      />
      {created ? <Hint>{m.cannot_change()}</Hint> : null}
      {form.kind === "id" ? <Hint>{m.unique_id_hint()}</Hint> : null}
    </div>
  )
}
