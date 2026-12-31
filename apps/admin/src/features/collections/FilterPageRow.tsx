import { Button, buttonVariants, Input, StatusBadge, Text, toast } from "@openmers/ui"
import { Pencil, Plus } from "@openmers/ui/icons"
import { useMutation, useQueryClient } from "@tanstack/react-query"
import { Link } from "@tanstack/react-router"
import { useState } from "react"
import { rpc } from "../../lib/api"
import { toApiError } from "../../lib/apiError"
import { m } from "../../paraglide/messages.js"
import type { CollectionDetail } from "./collectionsForm"

type Item = Awaited<ReturnType<typeof rpc.admin.collections.filterPages>>["items"][number]

/** Below this a page looks empty, to people and to search engines. */
const FEW = 4

type Props = {
  item: Item
  parent: Pick<CollectionDetail, "publicId" | "translations">
  languages: string[]
  canCreate: boolean
}

/** One filter value: the page it has, or a name and a button to make one. */
export function FilterPageRow({ item, parent, languages, canCreate }: Props) {
  const queryClient = useQueryClient()
  const [main = "en"] = languages
  const value = item.names[main] ?? Object.values(item.names)[0] ?? item.code
  const parentName = (lang: string) => parent.translations.find((t) => t.lang === lang)?.name
  const [name, setName] = useState(() => [value, parentName(main)].filter(Boolean).join(" "))
  const create = useMutation({
    mutationFn: () => {
      // The other languages get the same words when both are translated; the rest is up to the shop.
      const others = languages.slice(1).flatMap((lang) => {
        const [own, above] = [item.names[lang], parentName(lang)]
        return own && above ? [{ lang, name: `${own} ${above}` }] : []
      })
      return rpc.admin.collections.create({
        parentId: parent.publicId,
        translations: [{ lang: main, name: name.trim() }, ...others],
        rule: { match: "all", values: [{ facetCode: item.facetCode, code: item.code }] },
      })
    },
    onSuccess: async () => {
      toast.success(m.the_filter_page_is_ready())
      await queryClient.invalidateQueries({ queryKey: rpc.admin.collections.key() })
    },
    onError: (error) => toast.error(toApiError(error).message),
  })

  return (
    <li className="px-4">
      <div className="flex flex-wrap items-center gap-3 border-b border-border py-3 in-[li:last-child]:border-b-0">
        <div className="flex min-w-40 flex-1 flex-col">
          <Text size="small">{value}</Text>
          <Text size="small" className="text-muted-foreground">
            {m.products_2({ count: item.productCount })}
          </Text>
        </div>
        {item.page ? (
          <>
            <StatusBadge color="green">{item.page.name}</StatusBadge>
            <Link
              to="/collections/$collectionId"
              params={{ collectionId: item.page.publicId }}
              aria-label={m.edit_name({ name: item.page.name })}
              className={buttonVariants({ size: "small", variant: "secondary" })}
            >
              <Pencil aria-hidden />
              {m.edit()}
            </Link>
          </>
        ) : (
          <>
            {item.productCount < FEW ? (
              <StatusBadge color="orange">{m.few_products()}</StatusBadge>
            ) : null}
            {canCreate ? (
              <form
                className="flex w-full items-center gap-2 sm:w-auto"
                onSubmit={(event) => {
                  event.preventDefault()
                  create.mutate()
                }}
              >
                <Input
                  aria-label={m.name_of_the_page_for({ value })}
                  className="flex-1 sm:w-64"
                  maxLength={300}
                  required
                  value={name}
                  onChange={(event) => setName(event.target.value)}
                />
                <Button type="submit" size="small" variant="secondary" isLoading={create.isPending}>
                  <Plus aria-hidden />
                  {m.create_page()}
                </Button>
              </form>
            ) : null}
          </>
        )}
      </div>
    </li>
  )
}
