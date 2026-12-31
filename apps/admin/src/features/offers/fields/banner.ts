import type { OfferKind } from "@openmers/contract/offers"
import { m } from "../../paraglide/messages.js"

type Config = Record<string, unknown>
type Base = { key: string; label: string; hint?: string; when?: (config: Config) => boolean }
export type OfferField =
  | (Base & { type: "text"; max: number })
  | (Base & { type: "switch" })
  | (Base & { type: "color" })
  | (Base & { type: "countdown" })
  | (Base & { type: "choice"; options: { value: string; label: string }[] })
export type OfferFieldGroup = { title: string; fields: OfferField[] }

const filled = (key: string) => (config: Config) => Boolean(config[key])

/** The settings of each kind, as the form shows them. */
export const OFFER_FIELDS: Record<OfferKind, OfferFieldGroup[]> = {
  banner: [
    {
      title: m.offers_content(),
      fields: [
        { type: "text", key: "text", label: m.offers_text(), max: 300 },
        { type: "text", key: "code", label: m.offers_code(), hint: m.offers_code_hint(), max: 64 },
        { type: "text", key: "buttonLabel", label: m.offers_button(), max: 60 },
        {
          type: "text",
          key: "buttonHref",
          label: m.offers_button_href(),
          hint: m.offers_href_hint(),
          max: 500,
          when: filled("buttonLabel"),
        },
        { type: "countdown", key: "countdown", label: m.offers_countdown() },
      ],
    },
    {
      title: m.offers_look(),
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
        {
          type: "choice",
          key: "decor",
          label: m.offers_decor(),
          options: [
            { value: "none", label: m.offers_decor_none() },
            { value: "sparkles", label: m.offers_decor_sparkles() },
            { value: "snow", label: m.offers_decor_snow() },
            { value: "hearts", label: m.offers_decor_hearts() },
            { value: "confetti", label: m.offers_decor_confetti() },
            { value: "stars", label: m.offers_decor_stars() },
            { value: "leaves", label: m.offers_decor_leaves() },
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
        {
          type: "choice",
          key: "place",
          label: m.offers_place(),
          options: [
            { value: "top", label: m.offers_place_top() },
            { value: "bottom", label: m.offers_place_bottom() },
          ],
        },
        { type: "switch", key: "ticker", label: m.offers_ticker(), hint: m.offers_ticker_hint() },
        {
          type: "switch",
          key: "sticky",
          label: m.offers_sticky(),
          when: (config) => config.place === "top",
        },
        { type: "switch", key: "closable", label: m.offers_closable() },
      ],
    },
  ],
}
