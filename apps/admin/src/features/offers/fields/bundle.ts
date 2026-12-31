import { Layers, Package, Palette, SlidersHorizontal, Tag, Type } from "@openmers/ui/icons"
import { m } from "../../../paraglide/messages.js"
import { type Config, is, type OfferFieldGroup, percentOff } from "./types"

const inMode =
  (...modes: string[]) =>
  (_: Config, root: Config) =>
    modes.includes(String(root.mode))

export const bundleFields: OfferFieldGroup[] = [
  {
    title: m.offers_mode(),
    icon: Layers,
    tab: "content",
    fields: [
      {
        type: "choice",
        key: "mode",
        label: m.type(),
        options: [
          { value: "quantity", label: m.offers_mode_quantity() },
          { value: "set", label: m.offers_mode_set() },
          { value: "mix", label: m.offers_mode_mix() },
        ],
      },
      {
        type: "list",
        key: "items",
        label: m.offers_set_items(),
        row: m.offers_product(),
        hint: m.offers_set_hint(),
        add: m.offers_add_product(),
        max: 8,
        start: { product: "", quantity: 1 },
        when: is("mode", "set"),
        fields: [
          {
            type: "records",
            key: "product",
            of: "product",
            single: true,
            label: m.offers_product(),
          },
          { type: "number", key: "quantity", label: m.quantity(), min: 1, max: 99 },
        ],
      },
    ],
  },
  {
    title: m.offers_choices(),
    hint: m.offers_choices_hint(),
    icon: Tag,
    tab: "content",
    fields: [
      {
        type: "list",
        key: "tiers",
        label: m.offers_choices(),
        row: m.offers_choice(),
        badges: (row, root) =>
          [root.mode === "set" ? "" : `${row.quantity}×`, ...percentOff(row)].filter(Boolean),
        add: m.offers_add_choice(),
        max: 6,
        start: { quantity: 2, discount: "percent", bp: 1000, title: "" },
        fields: [
          {
            type: "number",
            key: "quantity",
            label: m.quantity(),
            min: 1,
            max: 999,
            when: inMode("quantity", "mix"),
          },
          {
            type: "choice",
            key: "discount",
            label: m.offers_discount(),
            options: [
              { value: "none", label: m.offers_discount_none() },
              { value: "percent", label: m.offers_discount_percent() },
              { value: "amount", label: m.offers_discount_amount() },
              { value: "price", label: m.offers_discount_price() },
              { value: "free", label: m.offers_discount_free() },
            ],
          },
          { type: "percent", key: "bp", label: m.percentage(), when: is("discount", "percent") },
          { type: "money", key: "amount", label: m.fixed_amount(), when: is("discount", "amount") },
          { type: "money", key: "price", label: m.price(), when: is("discount", "price") },
          {
            type: "number",
            key: "free",
            label: m.offers_free_count(),
            min: 1,
            max: 998,
            when: is("discount", "free"),
          },
          {
            type: "switch",
            key: "shipping",
            label: m.offers_with_shipping(),
            when: inMode("quantity", "mix"),
          },
          {
            type: "records",
            key: "gift",
            of: "product",
            single: true,
            label: m.offers_with_gift(),
            when: inMode("quantity", "mix"),
          },
          {
            type: "text",
            key: "title",
            label: m.offers_title_field(),
            hint: m.offers_empty_ready(),
            max: 80,
            when: inMode("quantity", "mix"),
          },
          {
            type: "text",
            key: "subtitle",
            label: m.offers_subtitle(),
            max: 120,
            when: inMode("quantity"),
          },
          {
            type: "text",
            key: "badge",
            label: m.offers_badge(),
            max: 40,
            when: inMode("quantity", "mix"),
          },
          {
            type: "switch",
            key: "selected",
            label: m.offers_selected(),
            when: inMode("quantity"),
          },
        ],
      },
    ],
  },
  {
    title: m.products(),
    hint: m.offers_products_hint(),
    icon: Package,
    tab: "visibility",
    when: ({ mode }) => mode !== "set",
    fields: [
      {
        type: "records",
        key: "products",
        of: "product",
        label: m.offers_for_products(),
        when: inMode("quantity", "mix"),
      },
      {
        type: "records",
        key: "collections",
        of: "collection",
        label: m.offers_for_collections(),
        hint: m.offers_for_hint(),
        when: is("mode", "quantity"),
      },
      {
        type: "records",
        key: "collections",
        of: "collection",
        label: m.offers_for_collections(),
        hint: m.offers_mix_hint(),
        when: is("mode", "mix"),
      },
      {
        type: "records",
        key: "hiddenProducts",
        of: "product",
        label: m.offers_not_for(),
        when: inMode("quantity", "mix"),
      },
    ],
  },
  {
    title: m.offers_layout(),
    icon: SlidersHorizontal,
    tab: "style",
    when: is("mode", "quantity"),
    fields: [
      {
        type: "choice",
        key: "layout",
        label: m.offers_layout(),
        options: [
          { value: "list", label: m.offers_layout_list() },
          { value: "grid", label: m.offers_layout_grid() },
        ],
        when: is("mode", "quantity"),
      },
      {
        type: "switch",
        key: "chooseVariants",
        label: m.offers_choose_variants(),
        when: is("mode", "quantity"),
      },
      {
        type: "switch",
        key: "showEach",
        label: m.offers_show_each(),
        when: is("mode", "quantity"),
      },
    ],
  },
  {
    title: m.offers_colors(),
    hint: m.offers_colors_hint(),
    icon: Palette,
    tab: "style",
    fields: [
      { type: "color", key: "accent", label: m.offers_accent() },
      { type: "color", key: "accentText", label: m.offers_button_text_color() },
      { type: "color", key: "background", label: m.offers_background() },
      { type: "color", key: "badgeColor", label: m.offers_badge_color() },
      { type: "color", key: "badgeTextColor", label: m.offers_badge_text_color() },
    ],
  },
  {
    title: m.offers_texts(),
    icon: Type,
    tab: "more",
    fields: [
      { type: "text", key: "heading", label: m.offers_title_field(), max: 120 },
      {
        type: "text",
        key: "buttonLabel",
        label: m.offers_button(),
        hint: m.offers_empty_ready(),
        max: 60,
      },
      {
        type: "text",
        key: "discountName",
        label: m.offers_discount_name(),
        hint: m.offers_discount_name_hint(),
        max: 80,
      },
      { type: "countdown", key: "countdown", label: m.offers_countdown() },
    ],
  },
]
