import { ListChecks, Package, Palette, SlidersHorizontal, Type } from "@openmers/ui/icons"
import { m } from "../../../paraglide/messages.js"
import { is, type OfferFieldGroup, percentOff } from "./types"

export const upsellFields: OfferFieldGroup[] = [
  {
    title: m.offers_extras(),
    hint: m.offers_extras_hint(),
    icon: ListChecks,
    tab: "content",
    fields: [
      {
        type: "list",
        key: "items",
        label: m.offers_extras(),
        row: m.offers_product(),
        badges: (row) => percentOff(row),
        add: m.offers_add_product(),
        max: 8,
        start: { product: "", title: "", discount: "none", bp: 1000, amount: 100 },
        fields: [
          {
            type: "records",
            key: "product",
            of: "product",
            single: true,
            label: m.offers_product(),
          },
          {
            type: "choice",
            key: "discount",
            label: m.offers_discount(),
            options: [
              { value: "none", label: m.offers_discount_none() },
              { value: "percent", label: m.offers_discount_percent() },
              { value: "amount", label: m.fixed_amount() },
            ],
          },
          { type: "percent", key: "bp", label: m.percentage(), when: is("discount", "percent") },
          { type: "money", key: "amount", label: m.fixed_amount(), when: is("discount", "amount") },
          {
            type: "text",
            key: "title",
            label: m.offers_title_field(),
            hint: m.offers_name_empty(),
            max: 80,
          },
          { type: "text", key: "subtitle", label: m.offers_subtitle(), max: 120 },
          { type: "text", key: "badge", label: m.offers_badge(), max: 40 },
          {
            type: "switch",
            key: "selected",
            label: m.offers_ticked(),
            hint: m.offers_ticked_hint(),
          },
        ],
      },
    ],
  },
  {
    title: m.offers_block(),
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
        key: "discountName",
        label: m.offers_discount_name(),
        hint: m.offers_discount_name_hint(),
        max: 80,
      },
      { type: "countdown", key: "countdown", label: m.offers_countdown() },
    ],
  },
  {
    title: m.products(),
    hint: m.offers_products_hint(),
    icon: Package,
    tab: "visibility",
    fields: [
      { type: "records", key: "products", of: "product", label: m.offers_for_products() },
      {
        type: "records",
        key: "collections",
        of: "collection",
        label: m.offers_for_collections(),
        hint: m.offers_for_hint(),
      },
      { type: "records", key: "hiddenProducts", of: "product", label: m.offers_not_for() },
    ],
  },
  {
    title: m.offers_layout(),
    icon: SlidersHorizontal,
    tab: "style",
    fields: [
      {
        type: "choice",
        key: "layout",
        label: m.offers_layout(),
        options: [
          { value: "list", label: m.offers_layout_list() },
          { value: "scroll", label: m.offers_layout_grid() },
        ],
      },
      {
        type: "choice",
        key: "control",
        label: m.offers_control(),
        options: [
          { value: "checkbox", label: m.offers_control_checkbox() },
          { value: "switch", label: m.offers_control_switch() },
        ],
      },
      { type: "switch", key: "images", label: m.offers_images() },
      { type: "switch", key: "showTotal", label: m.offers_show_total() },
    ],
  },
  {
    title: m.offers_colors(),
    hint: m.offers_colors_hint(),
    icon: Palette,
    tab: "style",
    fields: [
      { type: "color", key: "accent", label: m.offers_accent() },
      { type: "color", key: "background", label: m.offers_background() },
      { type: "color", key: "badgeColor", label: m.offers_badge_color() },
      { type: "color", key: "badgeTextColor", label: m.offers_badge_text_color() },
    ],
  },
]
