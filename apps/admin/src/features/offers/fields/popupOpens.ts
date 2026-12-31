import { m } from "../../../paraglide/messages.js"
import { filled, is, type OfferFieldGroup } from "./types"

export const popupOpens: OfferFieldGroup = {
  title: m.offers_opens(),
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
    {
      type: "switch",
      key: "teaser",
      label: m.offers_teaser_on(),
      hint: m.offers_teaser_hint(),
    },
    {
      type: "text",
      key: "teaserText",
      label: m.offers_teaser_text(),
      max: 60,
      when: filled("teaser"),
    },
    {
      type: "choice",
      key: "teaserSide",
      label: m.offers_teaser_side(),
      options: [
        { value: "start", label: m.offers_side_start() },
        { value: "end", label: m.offers_side_end() },
      ],
      when: ({ teaser, reminder }) => Boolean(teaser || reminder),
    },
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
}
