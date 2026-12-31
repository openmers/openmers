import {
  CalendarClock,
  MousePointerClick,
  Palette,
  SlidersHorizontal,
  Type,
} from "@openmers/ui/icons"
import { m } from "../../../paraglide/messages.js"
import { filled, type OfferFieldGroup } from "./types"

export const DECORS = [
  { value: "none", label: m.offers_decor_none() },
  { value: "sparkles", label: m.offers_decor_sparkles() },
  { value: "snow", label: m.offers_decor_snow() },
  { value: "hearts", label: m.offers_decor_hearts() },
  { value: "confetti", label: m.offers_decor_confetti() },
  { value: "stars", label: m.offers_decor_stars() },
  { value: "leaves", label: m.offers_decor_leaves() },
]

export const bannerFields: OfferFieldGroup[] = [
  {
    title: m.offers_text(),
    icon: Type,
    tab: "content",
    fields: [
      { type: "text", key: "text", label: m.offers_text(), max: 300, wide: true },
      { type: "text", key: "code", label: m.offers_code(), hint: m.offers_code_hint(), max: 64 },
      { type: "switch", key: "ticker", label: m.offers_ticker(), hint: m.offers_ticker_hint() },
    ],
  },
  {
    title: m.offers_button(),
    icon: MousePointerClick,
    tab: "content",
    fields: [
      { type: "text", key: "buttonLabel", label: m.offers_button(), max: 60 },
      {
        type: "text",
        key: "buttonHref",
        label: m.offers_button_href(),
        hint: m.offers_href_hint(),
        max: 500,
      },
    ],
  },
  {
    title: m.offers_countdown(),
    icon: CalendarClock,
    tab: "content",
    fields: [{ type: "countdown", key: "countdown", label: m.type() }],
  },
  {
    title: m.offers_layout(),
    icon: SlidersHorizontal,
    tab: "style",
    fields: [
      {
        type: "choice",
        key: "place",
        label: m.offers_place(),
        options: [
          { value: "top", label: m.offers_place_top() },
          { value: "bottom", label: m.offers_place_bottom() },
        ],
      },
      {
        type: "choice",
        key: "size",
        label: m.offers_size(),
        options: [
          { value: "slim", label: m.offers_size_slim() },
          { value: "normal", label: m.offers_size_normal() },
          { value: "large", label: m.offers_size_large() },
        ],
      },
      { type: "choice", key: "decor", label: m.offers_decor(), options: DECORS },
      {
        type: "switch",
        key: "sticky",
        label: m.offers_sticky(),
        when: (config) => config.place === "top",
      },
      { type: "switch", key: "closable", label: m.offers_closable() },
    ],
  },
  {
    title: m.offers_colors(),
    hint: m.offers_colors_hint(),
    icon: Palette,
    tab: "style",
    fields: [
      { type: "color", key: "background", label: m.offers_background() },
      {
        type: "color",
        key: "backgroundEnd",
        label: m.offers_background_end(),
        when: filled("background"),
      },
      { type: "color", key: "color", label: m.offers_color() },
      {
        type: "color",
        key: "buttonColor",
        label: m.offers_button_color(),
        when: filled("buttonLabel"),
      },
      {
        type: "color",
        key: "buttonTextColor",
        label: m.offers_button_text_color(),
        when: filled("buttonLabel"),
      },
    ],
  },
]
