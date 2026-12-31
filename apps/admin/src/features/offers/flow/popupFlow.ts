import { asksEmail, popupConfig } from "@openmers/contract/offers"
import { Mail, Users } from "@openmers/ui/icons"
import { m } from "../../../paraglide/messages.js"
import type { Offer } from "../kinds"
import type { Flow, FlowEdge, FlowNode } from "./types"

function triggerText({ config, audience }: Offer): string {
  const { afterSeconds, onScroll, onExit, onAdd } = popupConfig.parse(config)
  const who = {
    all: m.offers_everyone(),
    new: m.offers_visitors_new(),
    returning: m.offers_visitors_returning(),
  }
  const when = [
    afterSeconds === null ? "" : m.offers_flow_after({ count: afterSeconds }),
    onScroll === null ? "" : m.offers_flow_scroll({ percent: onScroll }),
    onExit ? m.offers_on_exit_short() : "",
    onAdd ? m.offers_on_add_short() : "",
  ].filter(Boolean)
  const pages = audience.pages.length + audience.paths.length
  return [
    who[audience.visitors],
    when.join(", ") || m.offers_flow_never(),
    pages > 0 ? m.offers_some_pages() : m.offers_all_pages(),
  ].join(" · ")
}

/** From the small button to the mail with the code. */
export function popupFlow(offer: Offer): Flow {
  const popup = popupConfig.parse(offer.config)
  const { type, reward, teaser, reminder, mailCode, codeDays } = popup
  const asks = asksEmail(type)
  const gives = asks && (type === "wheel" || reward !== "none")
  const { stats } = offer
  const nodes: FlowNode[] = [
    {
      id: "teaser",
      col: 0,
      row: 0,
      number: 1,
      title: m.offers_teaser(),
      foot: m.offers_flow_when_teaser(),
      on: teaser,
      toggle: "teaser",
      opens: { step: "teaser" },
    },
    {
      id: "window",
      col: 1,
      row: 0,
      number: 2,
      title: m.offers_window(),
      foot: m.offers_flow_when_window(),
      count: m.offers_flow_views({ count: stats.views }),
      on: true,
      opens: { step: "window" },
    },
  ]
  const edges: FlowEdge[] = [
    { from: "trigger", to: teaser ? "teaser" : "window", dashed: true },
    { from: "teaser", to: "window", label: m.offers_flow_clicks(), dashed: !teaser },
  ]
  if (teaser && type !== "age")
    edges.push({
      from: "window",
      to: "teaser",
      label: m.offers_flow_back_teaser(),
      dashed: true,
    })
  if (asks) {
    nodes.push(
      {
        id: "success",
        col: 2,
        row: 0,
        number: 3,
        title: m.offers_success(),
        foot: m.offers_flow_when_success(),
        count: m.offers_flow_signups({ count: stats.signups }),
        on: true,
        opens: { step: "success" },
      },
      {
        id: "people",
        col: 1,
        row: 1,
        icon: Users,
        title: m.offers_flow_people(),
        text: m.offers_flow_people_text(),
        foot: m.offers_flow_when_mail(),
        on: true,
      },
    )
    edges.push(
      { from: "window", to: "success", label: m.offers_flow_signs() },
      { from: "window", to: "people", label: m.offers_flow_keeps() },
    )
  }
  if (gives) {
    nodes.push(
      {
        id: "reminder",
        col: 3,
        row: 0,
        number: 4,
        title: m.offers_reminder(),
        foot: m.offers_flow_when_reminder(),
        on: reminder,
        toggle: "reminder",
        opens: { step: "reminder" },
      },
      {
        id: "mail",
        col: 2,
        row: 1,
        icon: Mail,
        title: m.offers_mail(),
        text: codeDays > 0 ? m.offers_flow_mail_days({ count: codeDays }) : m.offers_flow_mail(),
        foot: m.offers_flow_when_mail(),
        on: mailCode,
        toggle: "mailCode",
        opens: { step: "success", part: "discount" },
      },
    )
    edges.push(
      { from: "success", to: "reminder", label: m.offers_flow_closes(), dashed: !reminder },
      { from: "success", to: "mail", label: m.offers_flow_mails(), dashed: !mailCode },
    )
  }
  return { title: m.offers_flow_popup(), trigger: triggerText(offer), nodes, edges }
}
