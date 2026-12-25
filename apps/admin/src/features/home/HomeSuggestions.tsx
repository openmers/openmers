import { Suggestion, SuggestionGroup } from "@openmers/ui"
import { useQuery } from "@tanstack/react-query"
import { Link } from "@tanstack/react-router"
import { useState } from "react"
import { rpc } from "../../lib/api"
import { usePermissions } from "../../lib/permissions"
import { readStored, writeStored } from "../../lib/storage"
import { m } from "../../paraglide/messages.js"
import type { useToDo } from "./useToDo"

const DISMISSED_KEY = "openmers.admin.home.dismissed"

/** What to do next: waiting transfers and returns, and the variant that runs out first. */
export function HomeSuggestions({ toDo }: { toDo: ReturnType<typeof useToDo> }) {
  const { can } = usePermissions()
  const [dismissed, setDismissed] = useState(() => readStored(DISMISSED_KEY))
  const lowStock = useQuery({
    ...rpc.admin.reports.lowStock.queryOptions({ input: { limit: 1 } }),
    enabled: can("reports:read"),
  })
  const low = lowStock.data?.items[0]
  // Comes back once the stock is another one.
  const lowKey = low ? `${low.variantPublicId}:${low.available}` : null
  const showLow = low && lowKey !== dismissed
  if (!toDo.transfers && !toDo.returns && !showLow) return null
  return (
    <SuggestionGroup aria-label={m.to_do()}>
      {toDo.transfers ? (
        <Suggestion>
          <Link to="/orders">
            {toDo.transfers}{" "}
            {toDo.transfers === "1" ? m.bank_transfer_to_confirm() : m.bank_transfers_to_confirm()}
          </Link>
        </Suggestion>
      ) : null}
      {toDo.returns ? (
        <Suggestion>
          <Link to="/returns" search={{ status: "requested" }}>
            {toDo.returns} {toDo.returns === "1" ? m.return_to_answer() : m.returns_to_answer()}
          </Link>
        </Suggestion>
      ) : null}
      {showLow ? (
        <Suggestion
          onDismiss={() => {
            setDismissed(lowKey)
            writeStored(DISMISSED_KEY, lowKey)
          }}
        >
          <Link
            to="/settings/stock/$variantPublicId"
            params={{ variantPublicId: low.variantPublicId }}
          >
            {m.restock_name_count_left({
              name: [low.productName, low.variantName].filter(Boolean).join(", "),
              count: low.available,
            })}
          </Link>
        </Suggestion>
      ) : null}
    </SuggestionGroup>
  )
}
