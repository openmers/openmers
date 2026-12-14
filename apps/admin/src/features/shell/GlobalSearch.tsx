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
import { keepPreviousData, useQuery } from "@tanstack/react-query"
import { useNavigate } from "@tanstack/react-router"
import {
  Fragment,
  type KeyboardEvent as ReactKeyboardEvent,
  useEffect,
  useMemo,
  useState,
} from "react"
import { rpc } from "../../lib/api"
import { toApiError } from "../../lib/apiError"
import { usePermissions } from "../../lib/permissions"
import { mapSearchResults, type SearchResult } from "./globalSearchResults"

function useDebouncedValue(value: string, delay: number) {
  const [debounced, setDebounced] = useState(value)
  useEffect(() => {
    const timer = setTimeout(() => setDebounced(value), delay)
    return () => clearTimeout(timer)
  }, [value, delay])
  return debounced
}

/** Command-style search dialog; opens from the sidebar button and Ctrl/Cmd+K. */
export function GlobalSearch({
  open,
  onOpenChange,
}: {
  open: boolean
  onOpenChange: (open: boolean) => void
}) {
  const navigate = useNavigate()
  const { can } = usePermissions()
  const [query, setQuery] = useState("")
  const [active, setActive] = useState(0)
  const trimmed = query.trim()
  const debounced = useDebouncedValue(trimmed, 250)
  const canProducts = can("products:read")
  const canOrders = can("orders:read")
  const canCustomers = can("customers:read")
  const enabled = open && debounced.length > 0

  const products = useQuery({
    ...rpc.admin.products.list.queryOptions({ input: { q: debounced, limit: 5 } }),
    enabled: enabled && canProducts,
    placeholderData: keepPreviousData,
  })
  const orders = useQuery({
    ...rpc.admin.orders.list.queryOptions({ input: { q: debounced, limit: 5 } }),
    enabled: enabled && canOrders,
    placeholderData: keepPreviousData,
  })
  const customers = useQuery({
    ...rpc.admin.customers.list.queryOptions({ input: { q: debounced, limit: 5 } }),
    enabled: enabled && canCustomers,
    placeholderData: keepPreviousData,
  })

  const results = useMemo(
    () =>
      mapSearchResults({
        products: canProducts ? products.data?.items : undefined,
        orders: canOrders ? orders.data?.items : undefined,
        customers: canCustomers ? customers.data?.items : undefined,
      }),
    [canProducts, canOrders, canCustomers, products.data, orders.data, customers.data],
  )

  const error = products.error ?? orders.error ?? customers.error
  const errorMessage = error ? toApiError(error).message : null
  const waiting = trimmed.length > 0 && debounced !== trimmed
  const loading =
    enabled && (waiting || products.isLoading || orders.isLoading || customers.isLoading)
  const activeResult = results[active]

  useEffect(() => {
    if (!open) {
      setQuery("")
      setActive(0)
    }
  }, [open])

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
    } else {
      void navigate({ to: "/customers/$customerId", params: { customerId: result.customerId } })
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
    } else if (event.key === "Enter" && activeResult) {
      event.preventDefault()
      openResult(activeResult)
    }
  }

  return (
    <FocusModal open={open} onOpenChange={onOpenChange}>
      <FocusModalContent className="max-w-lg">
        <FocusModalHeader>
          <FocusModalTitle>Search</FocusModalTitle>
        </FocusModalHeader>
        <FocusModalBody className="flex flex-col gap-3">
          <FocusModalDescription className="sr-only">
            Search products, orders and customers.
          </FocusModalDescription>
          <Input
            autoFocus
            type="search"
            value={query}
            onChange={(event) => {
              setQuery(event.target.value)
              setActive(0)
            }}
            onKeyDown={onInputKeyDown}
            placeholder="Search products, orders and customers"
            aria-label="Search products, orders and customers"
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
              <Skeleton className="h-7 w-full" />
            </div>
          ) : results.length > 0 ? (
            <div
              role="listbox"
              id="global-search-results"
              aria-label="Search results"
              className="flex max-h-96 flex-col gap-1 overflow-y-auto"
            >
              {results.map((result, index) => {
                const first = index === 0 || results[index - 1]?.group !== result.group
                return (
                  <Fragment key={`${result.kind}:${result.id}`}>
                    {first ? (
                      <Text size="xsmall" weight="plus" className="px-3 pt-2 pb-1 text-fg-muted">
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
                        "flex w-full items-center justify-between gap-3 rounded-lg px-3 py-2 text-left outline-hidden transition-colors",
                        index === active ? "bg-accent text-accent-foreground" : "hover:bg-accent",
                      )}
                    >
                      <span className="txt-compact-small-plus min-w-0 truncate">
                        {result.label}
                      </span>
                      {result.detail ? (
                        <span className="txt-compact-small shrink-0 text-fg-muted">
                          {result.detail}
                        </span>
                      ) : null}
                    </button>
                  </Fragment>
                )
              })}
            </div>
          ) : trimmed && !errorMessage ? (
            <Text size="small" className="text-fg-muted">
              No results for “{trimmed}”.
            </Text>
          ) : (
            <Text size="small" className="text-fg-muted">
              Search products, orders and customers.
            </Text>
          )}
          <div className="flex items-center justify-end gap-2 border-t border-border pt-2">
            <Text size="xsmall" className="text-fg-muted">
              Move
            </Text>
            <Kbd>↑</Kbd>
            <Kbd>↓</Kbd>
            <Text size="xsmall" className="text-fg-muted">
              Open
            </Text>
            <Kbd>Enter</Kbd>
          </div>
        </FocusModalBody>
      </FocusModalContent>
    </FocusModal>
  )
}
