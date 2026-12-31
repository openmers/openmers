import { Package, Palette, ShoppingBag, Tag, Type, Users } from "@openmers/ui/icons"
import { m } from "../../../paraglide/messages.js"
import { is, type OfferFieldGroup } from "./types"

const ready = m.offers_empty_ready()

/** Settings of one offer in the way; they stand for one entry of `steps`. */
export const afterStepFields: OfferFieldGroup[] = [
  {
    title: m.offers_product(),
    icon: Package,
    tab: "content",
    fields: [
      {
        type: "choice",
        key: "when",
        label: m.offers_step_when(),
        options: [
          { value: "always", label: m.offers_step_always() },
          { value: "accepted", label: m.offers_step_accepted() },
          { value: "declined", label: m.offers_step_declined() },
        ],
        when: (step, { steps }) => Array.isArray(steps) && steps[0] !== step,
      },
      {
        type: "records",
        key: "product",
        of: "product",
        single: true,
        label: m.offers_product(),
      },
      { type: "number", key: "quantity", label: m.offers_quantity(), min: 1, max: 10 },
    ],
  },
  {
    title: m.offers_discount(),
    icon: Tag,
    tab: "content",
    fields: [
      {
        type: "choice",
        key: "discount",
        label: m.offers_discount(),
        options: [
          { value: "percent", label: m.offers_discount_percent() },
          { value: "amount", label: m.offers_discount_amount() },
          { value: "none", label: m.offers_discount_none() },
        ],
      },
      { type: "percent", key: "bp", label: m.percentage(), when: is("discount", "percent") },
      {
        type: "money",
        key: "amount",
        label: m.offers_each_amount(),
        when: is("discount", "amount"),
      },
      { type: "switch", key: "shipping", label: m.offers_with_shipping() },
    ],
  },
  {
    title: m.offers_texts(),
    icon: Type,
    tab: "content",
    fields: [
      {
        type: "text",
        key: "heading",
        label: m.offers_title_field(),
        hint: m.offers_name_empty(),
        max: 120,
      },
      { type: "text", key: "badge", label: m.offers_badge(), max: 40 },
      { type: "text", key: "text", label: m.offers_text(), max: 300, long: true },
      { type: "text", key: "acceptLabel", label: m.offers_accept(), hint: ready, max: 60 },
      { type: "text", key: "declineLabel", label: m.offers_refuse(), hint: ready, max: 60 },
    ],
  },
]

export const afterFields: OfferFieldGroup[] = [
  {
    title: m.offers_orders(),
    hint: m.offers_orders_hint(),
    icon: ShoppingBag,
    tab: "trigger",
    fields: [
      { type: "records", key: "products", of: "product", label: m.offers_orders_with() },
      {
        type: "records",
        key: "collections",
        of: "collection",
        label: m.offers_orders_from(),
        hint: m.offers_orders_hint(),
      },
      {
        type: "money",
        key: "minAmount",
        label: m.offers_order_least(),
        hint: m.offers_order_least_hint(),
      },
    ],
  },
  {
    title: m.offers_buyers(),
    icon: Users,
    tab: "trigger",
    fields: [
      {
        type: "choice",
        key: "customers",
        label: m.offers_buyers(),
        options: [
          { value: "all", label: m.offers_visitors_all() },
          { value: "new", label: m.offers_buyers_new() },
          { value: "returning", label: m.offers_buyers_returning() },
        ],
      },
      {
        type: "records",
        key: "countries",
        of: "country",
        label: m.countries(),
        hint: m.offers_countries_hint(),
      },
      { type: "number", key: "minutes", label: m.offers_minutes(), min: 5, max: 1440 },
    ],
  },
  {
    title: m.offers_colors(),
    hint: m.offers_colors_hint(),
    icon: Palette,
    tab: "style",
    fields: [
      { type: "switch", key: "clock", label: m.offers_clock() },
      { type: "color", key: "background", label: m.offers_background() },
      { type: "color", key: "color", label: m.offers_color() },
      { type: "color", key: "accent", label: m.offers_accent() },
      { type: "color", key: "accentText", label: m.offers_button_text_color() },
    ],
  },
]
