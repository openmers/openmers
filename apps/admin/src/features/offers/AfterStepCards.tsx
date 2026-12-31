import { ConfigFields } from "./ConfigFields"
import { afterStepFields } from "./fields/after"
import type { Config } from "./fields/types"
import { SettingsCard } from "./SettingsCard"
import type { OfferDraft } from "./useOfferDraft"

/** Settings of one product offered after the order. */
export function AfterStepCards({ draft, index }: { draft: OfferDraft; index: number }) {
  const { config } = draft.shown
  const steps = config.steps as Config[]
  const step = steps[index]
  if (!step) return null
  const withStep = (key: string, value: unknown) =>
    steps.map((one, at) => (at === index ? { ...one, [key]: value } : one))
  return afterStepFields.map(({ title, icon, fields }) => (
    <SettingsCard key={title} icon={icon} title={title}>
      <ConfigFields
        fields={fields}
        config={step}
        root={config}
        onSet={(key, value) => draft.setConfig("steps", withStep(key, value))}
        onExpect={(key, values) =>
          draft.expect(
            "steps",
            values.map((value) => withStep(key, value)),
          )
        }
      />
    </SettingsCard>
  ))
}
