import { CalendarClock, RefreshCw } from "@openmers/ui/icons"
import { m } from "../../../paraglide/messages.js"
import { is, type OfferFieldGroup } from "./types"

export const popupOpens: OfferFieldGroup[] = [
  {
    title: m.offers_opens(),
    hint: m.offers_opens_hint(),
    icon: CalendarClock,
    tab: "trigger",
    fields: [
      {
        type: "number",
        key: "afterSeconds",
        label: m.offers_after_seconds(),
        min: 0,
        max: 600,
        optional: true,
      },
      {
        type: "number",
        key: "onScroll",
        label: m.offers_on_scroll(),
        hint: m.offers_empty_not(),
        min: 1,
        max: 100,
        optional: true,
      },
      { type: "switch", key: "onExit", label: m.offers_on_exit() },
      { type: "switch", key: "onAdd", label: m.offers_on_add() },
    ],
  },
  {
    title: m.offers_again(),
    icon: RefreshCw,
    tab: "trigger",
    fields: [
      {
        type: "choice",
        key: "again",
        label: m.offers_again(),
        options: [
          { value: "days", label: m.offers_again_days() },
          { value: "visit", label: m.offers_again_visit() },
          { value: "always", label: m.offers_again_always() },
          { value: "never", label: m.offers_again_never() },
        ],
      },
      {
        type: "number",
        key: "againDays",
        label: m.offers_again_count(),
        min: 1,
        max: 365,
        when: is("again", "days"),
      },
      { type: "lines", key: "sources", label: m.offers_sources(), hint: m.offers_sources_hint() },
    ],
  },
]
