import { useQuery } from "@tanstack/react-query"
import { Link, useSearch } from "@tanstack/react-router"
import { usePermissions } from "../../lib/permissions"
import { meQuery } from "../../lib/session"
import { m } from "../../paraglide/messages.js"
import { PageContainer } from "../shell/PageContainer"
import { HomeGoals } from "./HomeGoals"
import { HomeMetrics } from "./HomeMetrics"
import { HomePrompt } from "./HomePrompt"
import { HomeSetup } from "./HomeSetup"
import { HomeSuggestions } from "./HomeSuggestions"
import { useToDo } from "./useToDo"

/** "Good morning" by the clock of the shop, not of the browser. */
function greeting(timeZone = "UTC") {
  const hour = Number(
    new Intl.DateTimeFormat("en-US", { timeZone, hour: "numeric", hourCycle: "h23" }).format(),
  )
  if (hour >= 5 && hour < 12) return m.good_morning()
  return hour >= 12 && hour < 18 ? m.good_afternoon() : m.good_evening()
}

/** `/home`: how the shop does, what waits, the assistant, and what to set up next. */
export function Home() {
  const { data: me } = useQuery(meQuery())
  const { can } = usePermissions()
  const toDo = useToDo()
  // Beside the chat there is a message box already.
  const embedded = useSearch({ from: "/_app" }).embedded === 1
  return (
    <PageContainer className="max-w-5xl gap-6">
      {can("reports:read") ? <HomeMetrics /> : null}
      <div className="mx-auto flex w-full max-w-2xl flex-col gap-6 py-8 md:py-14">
        <h1 className="text-center font-medium text-2xl text-balance tracking-tight">
          {greeting(me?.timezone)}.{" "}
          {toDo.toShip ? (
            <Link to="/orders" search={{ status: "to_ship" }} className="hover:underline">
              {toDo.toShip === "1"
                ? m.one_order_waits_to_be_packed()
                : m.orders_wait_to_be_packed({ count: toDo.toShip })}
            </Link>
          ) : (
            m.welcome({ name: me?.admin.name ?? "" })
          )}
        </h1>
        {can("agent:use") && !embedded ? <HomePrompt /> : null}
        <HomeSuggestions toDo={toDo} />
      </div>
      {can("settings:read") ? (
        <>
          <HomeSetup />
          <HomeGoals />
        </>
      ) : null}
    </PageContainer>
  )
}
