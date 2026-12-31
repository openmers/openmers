import {
  Alert,
  Button,
  Checkbox,
  type DataTableInstance,
  type DataTableRowData,
  Hint,
  Input,
  Label,
  Popover,
  PopoverContent,
  PopoverTrigger,
  Text,
} from "@openmers/ui"
import { Eye, Trash2 } from "@openmers/ui/icons"
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query"
import { type FormEvent, useState } from "react"
import { rpc } from "../lib/api"
import { toApiError } from "../lib/apiError"
import type { ListScreen, useListColumns } from "../lib/useListColumns"
import { m } from "../paraglide/messages.js"

/** Filter values under the screen's own names; an unset filter is left out. */
export type ViewFilters = Record<string, string | undefined>

const given = (filters: ViewFilters) =>
  Object.fromEntries(
    Object.entries(filters).flatMap(([key, value]) => (value ? [[key, value]] : [])),
  )

/** Toolbar button of a list: saved filters under a name, and which columns are shown. */
export function ListViews<TData extends DataTableRowData>({
  screen,
  instance,
  columns,
  filters,
  onApply,
}: {
  screen: ListScreen
  instance: DataTableInstance<TData>
  columns: ReturnType<typeof useListColumns>
  filters: ViewFilters
  /** Sets every filter of the screen; one that is missing is cleared. */
  onApply: (filters: ViewFilters) => void
}) {
  const [open, setOpen] = useState(false)
  const [name, setName] = useState("")
  const queryClient = useQueryClient()
  const views = useQuery({
    ...rpc.admin.savedViews.list.queryOptions({ input: { screen } }),
    enabled: open,
  })
  const refresh = () => queryClient.invalidateQueries({ queryKey: rpc.admin.savedViews.key() })
  const create = useMutation({
    mutationFn: () =>
      rpc.admin.savedViews.create({
        screen,
        name: name.trim(),
        filters: given(filters),
        hidden: columns.hidden,
      }),
    onSuccess: async () => {
      setName("")
      await refresh()
    },
  })
  const remove = useMutation({
    mutationFn: (id: string) => rpc.admin.savedViews.delete({ id }),
    onSuccess: refresh,
  })
  const failed = views.error ?? create.error ?? remove.error
  const choices = instance
    .getAllColumns()
    .flatMap(({ id, columnDef }) =>
      typeof columnDef.header === "string" ? [{ id, label: columnDef.header }] : [],
    )

  const shown = choices.filter(({ id }) => !columns.hidden.includes(id))

  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (name.trim()) create.mutate()
  }

  return (
    <Popover open={open} onOpenChange={setOpen}>
      <PopoverTrigger asChild>
        <Button type="button" size="small" variant="secondary">
          <Eye aria-hidden />
          {m.view()}
        </Button>
      </PopoverTrigger>
      <PopoverContent align="end" className="flex w-72 flex-col gap-3 p-3">
        {failed ? <Alert variant="error">{toApiError(failed).message}</Alert> : null}
        <Text size="small" weight="plus">
          {m.saved_views()}
        </Text>
        {views.data?.items.length === 0 ? <Hint>{m.none_yet()}</Hint> : null}
        {views.data?.items.map((view) => (
          <div key={view.id} className="flex items-center justify-between gap-2">
            <Button
              type="button"
              size="small"
              variant="transparent"
              className="min-w-0 flex-1 justify-start"
              onClick={() => {
                onApply(view.filters)
                columns.setHidden(view.hidden)
                setOpen(false)
              }}
            >
              <span className="truncate">{view.name}</span>
            </Button>
            <Button
              type="button"
              size="small"
              variant="transparent"
              aria-label={m.delete_view({ name: view.name })}
              disabled={remove.isPending}
              onClick={() => remove.mutate(view.id)}
            >
              <Trash2 aria-hidden />
              {m.delete()}
            </Button>
          </div>
        ))}
        <form className="flex items-end gap-2" onSubmit={submit}>
          <div className="flex min-w-0 flex-1 flex-col gap-1">
            <Label htmlFor="view-name">{m.save_the_filters_as_they_are_now()}</Label>
            <Input
              id="view-name"
              size="small"
              maxLength={60}
              placeholder={m.name()}
              value={name}
              onChange={(event) => setName(event.target.value)}
            />
          </div>
          <Button type="submit" size="small" isLoading={create.isPending} disabled={!name.trim()}>
            {m.save()}
          </Button>
        </form>
        <Text size="small" weight="plus">
          {m.columns()}
        </Text>
        {choices.map(({ id, label }) => (
          <div key={id} className="flex items-center gap-2">
            <Checkbox
              id={`column-${id}`}
              checked={!columns.hidden.includes(id)}
              // a table without any column could not be read
              disabled={shown.length === 1 && shown[0]?.id === id}
              onCheckedChange={(checked) =>
                columns.setHidden(
                  checked === true
                    ? columns.hidden.filter((other) => other !== id)
                    : [...columns.hidden, id],
                )
              }
            />
            <Label htmlFor={`column-${id}`}>{label}</Label>
          </div>
        ))}
      </PopoverContent>
    </Popover>
  )
}
