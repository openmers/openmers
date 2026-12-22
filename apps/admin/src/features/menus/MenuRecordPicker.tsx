import { Button, Hint, Input, Text } from "@openmers/ui"
import { useQuery } from "@tanstack/react-query"
import { useState } from "react"
import { rpc } from "../../lib/api"
import { toApiError } from "../../lib/apiError"
import { mainTranslation, useShopLanguages } from "../../lib/languages"
import type { MenuTargetType } from "./menuTypes"

export type MenuRecordType = Exclude<MenuTargetType, "url">
type Named = { id: string; name: string }

const LIMIT = 6

async function search(type: MenuRecordType, q: string | undefined): Promise<Named[]> {
  const input = { limit: LIMIT, q }
  if (type === "collection" || type === "product") {
    const list = type === "collection" ? rpc.admin.collections.list : rpc.admin.products.list
    return (await list(input)).items.map((row) => ({ id: row.publicId, name: row.name }))
  }
  const list = type === "page" ? rpc.admin.pages.list : rpc.admin.posts.list
  return (await list(input)).items.map((row) => ({ id: row.publicId, name: row.title }))
}

async function nameOf(type: MenuRecordType, publicId: string, languages: readonly string[]) {
  if (type === "collection" || type === "product") {
    const get = type === "collection" ? rpc.admin.collections.get : rpc.admin.products.get
    return mainTranslation((await get({ publicId })).translations, languages)?.name
  }
  const get = type === "page" ? rpc.admin.pages.get : rpc.admin.posts.get
  return mainTranslation((await get({ publicId })).translations, languages)?.title
}

/** The record a menu item opens, found by name. */
export function MenuRecordPicker({
  id,
  type,
  target,
  invalid,
  disabled,
  onPick,
}: {
  id: string
  type: MenuRecordType
  target: string
  invalid: true | undefined
  disabled: boolean
  /** An empty id clears the choice. */
  onPick: (record: Named) => void
}) {
  const [q, setQ] = useState("")
  const languages = useShopLanguages()
  const chosen = useQuery({
    queryKey: ["menu-target", type, target, languages],
    queryFn: async () => (await nameOf(type, target, languages)) ?? target,
    enabled: target !== "",
    retry: false,
  })
  const found = useQuery({
    queryKey: ["menu-target-search", type, q.trim()],
    queryFn: () => search(type, q.trim() || undefined),
    enabled: target === "" && !disabled,
  })

  if (target !== "") {
    return (
      <div className="flex items-center justify-between gap-2">
        {/* a deleted or unreadable record still shows what the item points to */}
        <Text size="small" className="min-w-0 break-words">
          {chosen.data ?? target}
        </Text>
        {disabled ? null : (
          <Button
            type="button"
            size="small"
            variant="secondary"
            onClick={() => onPick({ id: "", name: "" })}
          >
            Change
          </Button>
        )}
      </div>
    )
  }
  return (
    <div className="flex flex-col gap-1">
      <Input
        id={id}
        type="search"
        value={q}
        placeholder={`Search ${type}s by name`}
        disabled={disabled}
        aria-invalid={invalid}
        onChange={(event) => setQ(event.target.value)}
      />
      {found.error ? <Hint variant="error">{toApiError(found.error).message}</Hint> : null}
      {found.data?.map((record) => (
        <Button
          key={record.id}
          type="button"
          size="small"
          variant="transparent"
          className="justify-start"
          onClick={() => onPick(record)}
        >
          {record.name || record.id}
        </Button>
      ))}
      {found.data?.length === 0 ? <Hint>Nothing found.</Hint> : null}
    </div>
  )
}
