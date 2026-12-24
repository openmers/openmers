import {
  Alert,
  cn,
  FocusModal,
  FocusModalBody,
  FocusModalContent,
  FocusModalDescription,
  FocusModalHeader,
  FocusModalTitle,
  Input,
  Kbd,
  Skeleton,
  Text,
} from "@openmers/ui"
import { useNavigate } from "@tanstack/react-router"
import { Fragment, type KeyboardEvent as ReactKeyboardEvent, useEffect, useState } from "react"
import { type HostMessage, listenBridge } from "../../lib/hostBridge"
import { m } from "../../paraglide/messages.js"
import type { SearchResult } from "./globalSearchResults"
import { useGlobalSearch } from "./useGlobalSearch"

/** Command-style search dialog; opens from the sidebar button, Ctrl/Cmd+K and the host bridge. */
export function GlobalSearch({
  open,
  onOpenChange,
}: {
  open: boolean
  onOpenChange: (open: boolean) => void
}) {
  const navigate = useNavigate()
  const { query, setQuery, trimmed, results, errorMessage, loading } = useGlobalSearch(open)
  const [active, setActive] = useState(0)

  useEffect(() => {
    if (!open) {
      setQuery("")
      setActive(0)
    }
  }, [open, setQuery])

  useEffect(() => {
    function onKeyDown(event: globalThis.KeyboardEvent) {
      if ((event.metaKey || event.ctrlKey) && !event.altKey && event.key.toLowerCase() === "k") {
        event.preventDefault()
        onOpenChange(true)
      }
    }
    window.addEventListener("keydown", onKeyDown)
    return () => window.removeEventListener("keydown", onKeyDown)
  }, [onOpenChange])

  useEffect(
    () =>
      listenBridge<HostMessage>(
        window,
        () => window.parent,
        ["openSearch"],
        () => onOpenChange(true),
      ),
    [onOpenChange],
  )

  useEffect(() => {
    if (!open) return
    const id = `global-search-result-${active}`
    document.getElementById(id)?.scrollIntoView?.({ block: "nearest" })
  }, [active, open])

  function openResult(result: SearchResult) {
    onOpenChange(false)
    if (result.kind === "product") {
      void navigate({ to: "/products/$productId", params: { productId: result.productId } })
    } else if (result.kind === "order") {
      void navigate({ to: "/orders/$orderId", params: { orderId: result.orderId } })
    } else if (result.kind === "customer") {
      void navigate({ to: "/customers/$customerId", params: { customerId: result.customerId } })
    } else if (result.kind === "collection") {
      void navigate({
        to: "/collections/$collectionId",
        params: { collectionId: result.collectionId },
      })
    } else {
      void navigate({ to: "/pages/$pageId", params: { pageId: result.pageId } })
    }
  }

  function onInputKeyDown(event: ReactKeyboardEvent<HTMLInputElement>) {
    if (results.length === 0) return
    if (event.key === "ArrowDown") {
      event.preventDefault()
      setActive((current) => (current + 1) % results.length)
    } else if (event.key === "ArrowUp") {
      event.preventDefault()
      setActive((current) => (current - 1 + results.length) % results.length)
    } else if (event.key === "Enter" && results[active]) {
      event.preventDefault()
      openResult(results[active] as SearchResult)
    }
  }

  const activeResult = results[active]
  const labels = m.search_products_orders_customers_collections_and_pages()

  return (
    <FocusModal open={open} onOpenChange={onOpenChange}>
      <FocusModalContent className="max-w-lg">
        <FocusModalHeader>
          <FocusModalTitle>{m.search()}</FocusModalTitle>
        </FocusModalHeader>
        <FocusModalBody className="flex flex-col gap-3">
          <FocusModalDescription className="sr-only">{labels}.</FocusModalDescription>
          <Input
            autoFocus
            type="search"
            value={query}
            onChange={(event) => {
              setQuery(event.target.value)
              setActive(0)
            }}
            onKeyDown={onInputKeyDown}
            placeholder={labels}
            aria-label={labels}
            maxLength={100}
            role="combobox"
            aria-expanded={open}
            aria-controls={results.length > 0 ? "global-search-results" : undefined}
            aria-autocomplete="list"
            aria-activedescendant={activeResult ? `global-search-result-${active}` : undefined}
          />
          {errorMessage ? <Alert variant="error">{errorMessage}</Alert> : null}
          {loading ? (
            <div className="flex flex-col gap-2" aria-live="polite">
              <Skeleton className="h-7 w-full" />
              <Skeleton className="h-7 w-full" />
            </div>
          ) : results.length > 0 ? (
            <div
              role="listbox"
              id="global-search-results"
              aria-label={m.search_results()}
              className="flex max-h-96 flex-col gap-1 overflow-y-auto"
            >
              {results.map((result, index) => {
                const first = index === 0 || results[index - 1]?.group !== result.group
                return (
                  <Fragment key={`${result.kind}:${result.id}`}>
                    {first ? (
                      <Text
                        size="xsmall"
                        weight="plus"
                        className="px-3 pt-2 pb-1 text-muted-foreground"
                      >
                        {result.group}
                      </Text>
                    ) : null}
                    <button
                      type="button"
                      role="option"
                      id={`global-search-result-${index}`}
                      aria-selected={index === active}
                      onClick={() => openResult(result)}
                      onMouseEnter={() => setActive(index)}
                      className={cn(
                        "flex w-full items-center justify-between gap-3 rounded-lg px-3 py-2 text-start outline-hidden transition-colors",
                        index === active ? "bg-accent text-accent-foreground" : "hover:bg-accent",
                      )}
                    >
                      <span className="text-sm font-medium min-w-0 truncate">{result.label}</span>
                      {result.detail ? (
                        <span className="text-sm shrink-0 text-muted-foreground">
                          {result.detail}
                        </span>
                      ) : null}
                    </button>
                  </Fragment>
                )
              })}
            </div>
          ) : trimmed && !errorMessage ? (
            <Text size="small" className="text-muted-foreground">
              {m.no_results_for({ trimmed })}
            </Text>
          ) : (
            <Text size="small" className="text-muted-foreground">
              {labels}.
            </Text>
          )}
          <div className="flex items-center justify-end gap-2 border-t border-border pt-2">
            <Text size="xsmall" className="text-muted-foreground">
              {m.move()}
            </Text>
            <Kbd>↑</Kbd>
            <Kbd>↓</Kbd>
            <Text size="xsmall" className="text-muted-foreground">
              {m.open()}
            </Text>
            <Kbd>{m.enter()}</Kbd>
          </div>
        </FocusModalBody>
      </FocusModalContent>
    </FocusModal>
  )
}
