import { asksEmail, type PopupKind } from "@openmers/contract/offers"
import { m } from "../../../paraglide/messages.js"
import { popupLook, popupSuccess } from "./popupAfter"
import { popupOpens } from "./popupOpens"
import { type Config, filled, is, type OfferField, type OfferFieldGroup } from "./types"

const asks = ({ type }: Config) => asksEmail(type as PopupKind)
const one = ({ type }: Config) => type === "signup" || type === "scratch"
/** Something is won, so there is a code to set up. */
const gives = (config: Config) =>
  config.type === "wheel" || (one(config) && config.reward !== "none")
const ready = m.offers_empty_ready()

const REWARD: OfferField[] = [
  {
    type: "choice",
    key: "reward",
    label: m.offers_reward(),
    options: [
      { value: "percent", label: m.offers_reward_percent() },
      { value: "amount", label: m.offers_reward_amount() },
      { value: "shipping", label: m.offers_reward_shipping() },
      { value: "none", label: m.offers_discount_none() },
    ],
  },
  { type: "percent", key: "bp", label: m.offers_discount(), when: is("reward", "percent") },
  { type: "money", key: "amount", label: m.offers_discount(), when: is("reward", "amount") },
]

const content: OfferFieldGroup = {
  title: m.offers_window(),
  fields: [
    {
      type: "choice",
      key: "type",
      label: m.offers_type(),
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
    { type: "text", key: "badge", label: m.offers_badge(), max: 40 },
    { type: "text", key: "heading", label: m.offers_title_field(), max: 120 },
    { type: "text", key: "text", label: m.offers_text(), max: 400, long: true },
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
    {
      type: "text",
      key: "code",
      label: m.offers_code(),
      hint: m.offers_code_hint(),
      max: 64,
      when: is("type", "message"),
    },
    { type: "switch", key: "askName", label: m.offers_ask_name(), when: asks },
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
    {
      type: "text",
      key: "legalText",
      label: m.offers_legal(),
      hint: ready,
      max: 300,
      long: true,
      when: asks,
    },
    { type: "countdown", key: "countdown", label: m.offers_countdown() },
  ],
}

const discount: OfferFieldGroup = {
  title: m.offers_reward_code(),
  when: asks,
  fields: [
    ...REWARD.map((field) => ({
      ...field,
      when: (config: Config) => one(config) && (field.when?.(config, config) ?? true),
    })),
    {
      type: "list",
      key: "prizes",
      label: m.offers_prizes(),
      hint: m.offers_prizes_hint(),
      add: m.offers_add_prize(),
      start: { label: "", reward: "percent", bp: 1000, amount: 1000, weight: 10 },
      max: 8,
      when: is("type", "wheel"),
      fields: [
        { type: "text", key: "label", label: m.offers_prize(), max: 40 },
        ...REWARD,
        {
          type: "number",
          key: "weight",
          label: m.offers_weight(),
          hint: m.offers_weight_hint(),
          min: 0,
          max: 100,
        },
      ],
    },
    {
      type: "money",
      key: "minAmount",
      label: m.offers_min_amount(),
      hint: m.offers_min_amount_hint(),
      when: gives,
    },
    {
      type: "text",
      key: "codePrefix",
      label: m.offers_code_prefix(),
      hint: m.offers_code_prefix_hint(),
      max: 12,
      when: gives,
    },
    {
      type: "number",
      key: "codeDays",
      label: m.offers_code_days(),
      hint: m.offers_code_days_hint(),
      min: 0,
      max: 365,
      when: gives,
    },
    { type: "switch", key: "mailCode", label: m.offers_mail_code(), when: gives },
  ],
}

export const popupFields = [popupOpens, content, discount, popupSuccess, popupLook]
