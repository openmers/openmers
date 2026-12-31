import { asksEmail, type PopupKind } from "@openmers/contract/offers"
import { CalendarClock, ListChecks, MousePointerClick, Package, Type } from "@openmers/ui/icons"
import { m } from "../../../paraglide/messages.js"
import { popupDiscount } from "./popupDiscount"
import { popupOpens } from "./popupOpens"
import { popupStyle } from "./popupStyle"
import { type Config, filled, is, type OfferFieldGroup } from "./types"

const ready = m.offers_empty_ready()
const asks = ({ type }: Config) => asksEmail(type as PopupKind)

const content: OfferFieldGroup[] = [
  {
    title: m.offers_teaser(),
    icon: MousePointerClick,
    tab: "content",
    step: "teaser",
    fields: [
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
    ],
  },
  {
    title: m.offers_type(),
    icon: ListChecks,
    tab: "content",
    step: "window",
    fields: [
      {
        type: "choice",
        key: "type",
        label: m.type(),
        options: [
          { value: "signup", label: m.offers_type_signup() },
          { value: "wheel", label: m.offers_type_wheel() },
          { value: "scratch", label: m.offers_type_scratch() },
          { value: "message", label: m.offers_type_message() },
          { value: "products", label: m.offers_type_products() },
          { value: "quiz", label: m.offers_type_quiz() },
          { value: "age", label: m.offers_type_age() },
        ],
      },
      {
        type: "number",
        key: "minAge",
        label: m.offers_min_age(),
        min: 1,
        max: 99,
        when: is("type", "age"),
      },
      {
        type: "records",
        key: "products",
        of: "product",
        label: m.products(),
        when: is("type", "products"),
      },
      {
        type: "list",
        key: "answers",
        label: m.offers_answers(),
        row: m.offers_answer(),
        hint: m.offers_answers_hint(),
        add: m.offers_add_answer(),
        start: { text: "", href: "" },
        max: 6,
        when: is("type", "quiz"),
        fields: [
          { type: "text", key: "text", label: m.offers_answer(), max: 80 },
          {
            type: "text",
            key: "href",
            label: m.offers_answer_href(),
            hint: m.offers_href_hint(),
            max: 500,
          },
        ],
      },
    ],
  },
  {
    title: m.offers_texts(),
    icon: Type,
    tab: "content",
    step: "window",
    fields: [
      { type: "text", key: "heading", label: m.offers_title_field(), max: 120 },
      { type: "text", key: "badge", label: m.offers_badge(), max: 40 },
      { type: "text", key: "text", label: m.offers_text(), max: 400, long: true },
      {
        type: "text",
        key: "code",
        label: m.offers_code(),
        hint: m.offers_code_hint(),
        max: 64,
        when: is("type", "message"),
      },
    ],
  },
  {
    title: m.offers_button(),
    icon: MousePointerClick,
    tab: "content",
    step: "window",
    fields: [
      {
        type: "text",
        key: "buttonLabel",
        label: m.offers_button(),
        max: 60,
        when: ({ type }) => type !== "products" && type !== "quiz",
      },
      {
        type: "text",
        key: "buttonHref",
        label: m.offers_button_href(),
        hint: m.offers_href_hint(),
        max: 500,
        when: is("type", "message"),
      },
      {
        type: "text",
        key: "declineLabel",
        label: m.offers_decline(),
        hint: m.offers_decline_hint(),
        max: 60,
        when: ({ type }) => type !== "age",
      },
      { type: "switch", key: "askName", label: m.offers_ask_name(), when: asks },
      {
        type: "text",
        key: "legalText",
        label: m.offers_legal(),
        hint: ready,
        max: 300,
        long: true,
        when: asks,
      },
    ],
  },
  {
    title: m.offers_countdown(),
    icon: CalendarClock,
    tab: "content",
    step: "window",
    fields: [{ type: "countdown", key: "countdown", label: m.type() }],
  },
  {
    title: m.offers_success(),
    icon: Type,
    tab: "content",
    step: "success",
    fields: [
      {
        type: "text",
        key: "successHeading",
        label: m.offers_title_field(),
        hint: ready,
        max: 120,
      },
      { type: "text", key: "successText", label: m.offers_after_text(), max: 400, long: true },
      { type: "text", key: "successLabel", label: m.offers_button(), hint: ready, max: 60 },
      {
        type: "text",
        key: "successHref",
        label: m.offers_button_href(),
        hint: m.offers_href_hint(),
        max: 500,
      },
    ],
  },
  {
    title: m.offers_reminder(),
    icon: Package,
    tab: "content",
    step: "reminder",
    fields: [
      {
        type: "switch",
        key: "reminder",
        label: m.offers_reminder_on(),
        hint: m.offers_reminder_hint(),
      },
    ],
  },
]

export const popupFields: OfferFieldGroup[] = [
  ...popupOpens,
  ...content,
  ...popupDiscount,
  ...popupStyle,
]
