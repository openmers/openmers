import { Image, Palette, SlidersHorizontal } from "@openmers/ui/icons"
import { m } from "../../../paraglide/messages.js"
import { DECORS } from "./banner"
import { filled, type OfferFieldGroup } from "./types"

export const popupStyle: OfferFieldGroup[] = [
  {
    title: m.offers_layout(),
    icon: SlidersHorizontal,
    tab: "style",
    fields: [
      {
        type: "choice",
        key: "place",
        label: m.offers_popup_place(),
        options: [
          { value: "center", label: m.offers_popup_center() },
          { value: "corner", label: m.offers_popup_corner() },
          { value: "full", label: m.offers_popup_full() },
        ],
      },
      {
        type: "choice",
        key: "size",
        label: m.offers_width(),
        options: [
          { value: "small", label: m.offers_width_small() },
          { value: "normal", label: m.offers_size_normal() },
          { value: "large", label: m.offers_width_large() },
        ],
        when: ({ place }) => place === "center",
      },
      { type: "choice", key: "decor", label: m.offers_decor(), options: DECORS },
    ],
  },
  {
    title: m.offers_part_image(),
    icon: Image,
    tab: "style",
    fields: [
      { type: "image", key: "image", label: m.offers_part_image() },
      {
        type: "choice",
        key: "imagePlace",
        label: m.offers_image_place(),
        options: [
          { value: "side", label: m.offers_image_side() },
          { value: "top", label: m.offers_image_top() },
          { value: "back", label: m.offers_image_back() },
        ],
        when: filled("image"),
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
      { type: "color", key: "accentText", label: m.offers_button_text_color() },
    ],
  },
]
