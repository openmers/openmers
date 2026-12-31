import { Eye, Gift, Palette, ShoppingCart, Type } from "@openmers/ui/icons"
import { m } from "../../../paraglide/messages.js"
import { is, type OfferFieldGroup } from "./types"

export const giftFields: OfferFieldGroup[] = [
  {
    title: m.offers_given(),
    icon: Gift,
    tab: "content",
    fields: [
      { type: "records", key: "product", of: "product", single: true, label: m.offers_product() },
      {
        type: "records",
        key: "variant",
        of: "variant",
        single: true,
        label: m.offers_given_variant(),
        hint: m.offers_given_variant_hint(),
      },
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
        hint: m.offers_empty_ready(),
        max: 120,
      },
      {
        type: "text",
        key: "subtitle",
        label: m.offers_subtitle(),
        hint: m.offers_empty_ready(),
        max: 160,
      },
      {
        type: "text",
        key: "badge",
        label: m.offers_badge(),
        hint: m.offers_empty_ready(),
        max: 40,
      },
      { type: "countdown", key: "countdown", label: m.offers_countdown() },
    ],
  },
  {
    title: m.offers_earned(),
    icon: ShoppingCart,
    tab: "visibility",
    fields: [
      {
        type: "choice",
        key: "basis",
        label: m.offers_basis(),
        options: [
          { value: "quantity", label: m.offers_basis_quantity() },
          { value: "amount", label: m.offers_basis_amount() },
        ],
      },
      {
        type: "number",
        key: "at",
        label: m.offers_reward_at_items(),
        min: 1,
        max: 9999,
        when: is("basis", "quantity"),
      },
      {
        type: "money",
        key: "at",
        label: m.offers_reward_at_amount(),
        when: is("basis", "amount"),
      },
      { type: "records", key: "products", of: "product", label: m.offers_counts_products() },
      {
        type: "records",
        key: "collections",
        of: "collection",
        label: m.offers_counts_collections(),
        hint: m.offers_counts_hint(),
      },
    ],
  },
  {
    title: m.offers_visible(),
    icon: Eye,
    tab: "style",
    fields: [
      { type: "switch", key: "showOnProduct", label: m.offers_show_on_product() },
      { type: "switch", key: "showWorth", label: m.offers_show_worth() },
    ],
  },
  {
    title: m.offers_colors(),
    hint: m.offers_colors_hint(),
    icon: Palette,
    tab: "style",
    fields: [
      { type: "color", key: "background", label: m.offers_background() },
      { type: "color", key: "color", label: m.offers_color() },
      { type: "color", key: "accent", label: m.offers_accent() },
      { type: "color", key: "accentText", label: m.offers_badge_text_color() },
    ],
  },
]
