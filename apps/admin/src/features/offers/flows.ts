import { afterConfig, asksEmail, type OfferKind, popupConfig } from "@openmers/contract/offers"
import {
  Bell,
  CalendarClock,
  CircleCheck,
  CreditCard,
  Gift,
  type LucideIcon,
  Mail,
  MessageSquareText,
  MousePointerClick,
  ShoppingBag,
} from "@openmers/ui/icons"
import { m } from "../../paraglide/messages.js"
import type { Offer } from "./kinds"

/** One stop on the way of a visitor through a sales tool. */
export type FlowStep = {
  id: string
  icon: LucideIcon
  title: string
  /** What happens there, in the words of its settings. */
  text: string
  /** Off ones stand in the way too, so it can be seen that they exist. */
  on: boolean
  /** The preview can show it. */
  shows?: boolean
  /** Name of the group of settings it is set in. */
  group: string
  count?: string
  /** What was said on the way to it. */
  after?: string
}

function popupFlow({ config, stats }: Offer): FlowStep[] {
  const popup = popupConfig.parse(config)
  const { afterSeconds, onScroll, onExit, onAdd, codeDays, mailCode, reminder, teaser } = popup
  const when = [
    afterSeconds === null ? "" : m.offers_flow_after({ count: afterSeconds }),
    onScroll === null ? "" : m.offers_flow_scroll({ percent: onScroll }),
    onExit ? m.offers_on_exit() : "",
    onAdd ? m.offers_on_add() : "",
  ].filter(Boolean)
  const asks = asksEmail(popup.type)
  const gives = asks && (popup.type === "wheel" || popup.reward !== "none")
  return [
    {
      id: "trigger",
      icon: CalendarClock,
      title: m.offers_opens(),
      text: when.join(" · ") || m.offers_flow_never(),
      on: when.length > 0,
      group: m.offers_opens(),
    },
    {
      id: "teaser",
      icon: MousePointerClick,
      title: m.offers_teaser(),
      text: teaser ? popup.teaserText || popup.heading : m.offers_off(),
      on: teaser,
      shows: teaser,
      group: m.offers_opens(),
    },
    {
      id: "window",
      icon: MessageSquareText,
      title: m.offers_window(),
      text: popup.heading,
      on: true,
      shows: true,
      group: m.offers_window(),
      count: m.offers_flow_views({ count: stats.views }),
    },
    ...(asks
      ? [
          {
            id: "success",
            icon: CircleCheck,
            title: m.offers_success(),
            text: popup.successHeading || m.offers_flow_thanks(),
            on: true,
            shows: true,
            group: m.offers_success(),
            count: m.offers_flow_signups({ count: stats.signups }),
          },
          {
            id: "reminder",
            icon: Bell,
            title: m.offers_reminder(),
            text: reminder && gives ? m.offers_flow_reminder() : m.offers_off(),
            on: reminder && gives,
            shows: reminder && gives,
            group: m.offers_success(),
          },
          {
            id: "mail",
            icon: Mail,
            title: m.offers_mail(),
            text:
              mailCode && gives
                ? codeDays > 0
                  ? m.offers_flow_mail_days({ count: codeDays })
                  : m.offers_flow_mail()
                : m.offers_off(),
            on: mailCode && gives,
            group: m.offers_reward_code(),
          },
        ]
      : []),
  ]
}

const SAID = {
  always: undefined,
  accepted: m.offers_flow_yes(),
  declined: m.offers_flow_no(),
}

function afterFlow({ config, stats }: Offer): FlowStep[] {
  const { steps, products, collections, minAmount, customers, countries } =
    afterConfig.parse(config)
  const narrow =
    products.length + collections.length + countries.length + minAmount > 0 || customers !== "all"
  return [
    {
      id: "order",
      icon: ShoppingBag,
      title: m.offers_flow_order(),
      text: narrow ? m.offers_flow_some() : m.offers_flow_every(),
      on: true,
      group: m.offers_orders(),
    },
    ...steps.map((step, index) => ({
      id: String(index),
      icon: Gift,
      title: m.offers_flow_offer({ number: index + 1 }),
      text: step.product ? step.heading : m.offers_flow_no_product(),
      on: Boolean(step.product),
      shows: true,
      group: m.offers_steps(),
      count: m.offers_flow_answers(stats.answers?.[index] ?? { accepted: 0, declined: 0 }),
      after: index > 0 ? SAID[step.when] : undefined,
    })),
    {
      id: "pay",
      icon: CreditCard,
      title: m.offers_flow_pay(),
      text: m.offers_flow_pay_text(),
      on: true,
      group: m.offers_steps(),
    },
  ]
}

const FLOWS: { [K in OfferKind]?: (offer: Offer) => FlowStep[] } = {
  popup: popupFlow,
  after: afterFlow,
}

/** The way through one, for the kinds that have more than one step. */
export const flowOf = (offer: Offer): FlowStep[] => FLOWS[offer.kind]?.(offer) ?? []
