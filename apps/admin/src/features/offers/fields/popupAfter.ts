import { asksEmail, type PopupKind } from "@openmers/contract/offers"
import { m } from "../../../paraglide/messages.js"
import { DECORS } from "./banner"
import { filled, type OfferFieldGroup } from "./types"

const ready = m.offers_empty_ready()

export const popupSuccess: OfferFieldGroup = {
  title: m.offers_success(),
  when: ({ type }) => asksEmail(type as PopupKind),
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
    {
      type: "switch",
      key: "reminder",
      label: m.offers_reminder_on(),
      hint: m.offers_reminder_hint(),
    },
  ],
}

export const popupLook: OfferFieldGroup = {
  title: m.offers_look(),
  fields: [
    { type: "color", key: "background", label: m.offers_background() },
    { type: "color", key: "color", label: m.offers_color() },
    { type: "color", key: "accent", label: m.offers_accent() },
    { type: "color", key: "accentText", label: m.offers_button_text_color() },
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
}
