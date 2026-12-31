import {
  Gift,
  ListChecks,
  Palette,
  ShoppingCart,
  SlidersHorizontal,
  Type,
} from "@openmers/ui/icons"
import { m } from "../../../paraglide/messages.js"
import { is, type OfferFieldGroup, percentOff } from "./types"

export const cartFields: OfferFieldGroup[] = [
  {
    title: m.offers_cart(),
    icon: ShoppingCart,
    tab: "content",
    fields: [
      { type: "switch", key: "opensOnAdd", label: m.offers_opens_on_add() },
      { type: "switch", key: "coupon", label: m.offers_coupon_field() },
      { type: "switch", key: "savings", label: m.offers_savings() },
    ],
  },
  {
    title: m.offers_texts(),
    icon: Type,
    tab: "content",
    fields: [
      {
        type: "text",
        key: "title",
        label: m.offers_title_field(),
        hint: m.offers_empty_ready(),
        max: 80,
      },
      { type: "text", key: "topText", label: m.offers_top_text(), max: 200 },
      {
        type: "text",
        key: "checkoutLabel",
        label: m.offers_checkout_label(),
        hint: m.offers_empty_ready(),
        max: 60,
      },
      { type: "text", key: "note", label: m.offers_note(), max: 300 },
      { type: "text", key: "emptyText", label: m.offers_empty_text(), max: 200 },
    ],
  },
  {
    title: m.offers_suggestions(),
    icon: ListChecks,
    tab: "content",
    fields: [
      {
        type: "text",
        key: "suggestTitle",
        label: m.offers_title_field(),
        hint: m.offers_empty_ready(),
        max: 80,
      },
      {
        type: "records",
        key: "suggestions",
        of: "product",
        label: m.products(),
        hint: m.offers_suggestions_hint(),
      },
    ],
  },
  {
    title: m.offers_rewards(),
    hint: m.offers_rewards_hint(),
    icon: Gift,
    tab: "rewards",
    fields: [
      {
        type: "choice",
        key: "basis",
        label: m.offers_basis(),
        options: [
          { value: "amount", label: m.offers_basis_amount() },
          { value: "quantity", label: m.offers_basis_quantity() },
        ],
      },
      {
        type: "list",
        key: "tiers",
        label: m.offers_rewards(),
        row: m.offers_reward(),
        badges: (row, root) =>
          [root.basis === "quantity" ? `${row.at}×` : "", ...percentOff(row, "reward")].filter(
            Boolean,
          ),
        add: m.offers_add_reward(),
        max: 4,
        start: { at: 2, reward: "shipping", bp: 1000, amount: 1000, product: "", label: "" },
        fields: [
          {
            type: "money",
            key: "at",
            label: m.offers_reward_at_amount(),
            when: (_, root) => root.basis === "amount",
          },
          {
            type: "number",
            key: "at",
            label: m.offers_reward_at_items(),
            min: 1,
            max: 9999,
            when: (_, root) => root.basis === "quantity",
          },
          {
            type: "choice",
            key: "reward",
            label: m.offers_reward(),
            options: [
              { value: "shipping", label: m.offers_reward_shipping() },
              { value: "percent", label: m.offers_reward_percent() },
              { value: "amount", label: m.offers_reward_amount() },
              { value: "gift", label: m.offers_gift() },
            ],
          },
          { type: "percent", key: "bp", label: m.percentage(), when: is("reward", "percent") },
          { type: "money", key: "amount", label: m.fixed_amount(), when: is("reward", "amount") },
          {
            type: "records",
            key: "product",
            of: "product",
            single: true,
            label: m.offers_given(),
            when: is("reward", "gift"),
          },
          { type: "text", key: "label", label: m.offers_reward_label(), max: 60 },
        ],
      },
    ],
  },
  {
    title: m.offers_progress_look(),
    icon: SlidersHorizontal,
    tab: "rewards",
    fields: [
      {
        type: "choice",
        key: "progressLook",
        label: m.offers_progress_look(),
        options: [
          { value: "bar", label: m.offers_progress_bar() },
          { value: "steps", label: m.offers_progress_steps() },
          { value: "segments", label: m.offers_progress_segments() },
        ],
      },
      {
        type: "text",
        key: "remainingText",
        label: m.offers_remaining_text(),
        hint: m.offers_remaining_hint({ left: "{left}", reward: "{reward}" }),
        max: 120,
      },
      {
        type: "text",
        key: "doneText",
        label: m.offers_done_text(),
        hint: m.offers_empty_ready(),
        max: 120,
      },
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
      { type: "color", key: "buttonColor", label: m.offers_button_color() },
      { type: "color", key: "buttonTextColor", label: m.offers_button_text_color() },
    ],
  },
]
