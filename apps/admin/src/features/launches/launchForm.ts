import type { rpc } from "../../lib/api"
import { dateInput, dateMs } from "../../lib/dateInput"
import { m } from "../../paraglide/messages.js"
import { colorFieldErrors } from "../themes/themeForm"

export type Launch = Awaited<ReturnType<typeof rpc.admin.launches.get>>

export type LaunchValues = {
  name: string
  startsAt: string
  endsAt: string
  promotions: string[]
  priceLists: string[]
  /** Theme settings that change; a color left empty is not in it. */
  theme: Record<string, unknown>
}

export const emptyLaunch: LaunchValues = {
  name: "",
  startsAt: "",
  endsAt: "",
  promotions: [],
  priceLists: [],
  theme: {},
}

export function toLaunchValues(launch: Launch): LaunchValues {
  return {
    name: launch.name,
    startsAt: dateInput(launch.startsAt),
    endsAt: dateInput(launch.endsAt),
    promotions: launch.promotions.map((record) => record.publicId),
    priceLists: launch.priceLists.map((record) => record.publicId),
    theme: launch.theme,
  }
}

export function readLaunch(values: LaunchValues) {
  const input = {
    ...values,
    name: values.name.trim(),
    startsAt: dateMs(values.startsAt),
    endsAt: dateMs(values.endsAt),
  }
  const { name, startsAt, endsAt, theme } = input
  const problem =
    name === ""
      ? m.name_is_required()
      : startsAt !== null && endsAt !== null && startsAt >= endsAt
        ? m.end_before_start()
        : Object.keys(colorFieldErrors(theme)).length > 0
          ? m.fix_the_invalid_color_values_before_saving()
          : null
  return { input, problem }
}
