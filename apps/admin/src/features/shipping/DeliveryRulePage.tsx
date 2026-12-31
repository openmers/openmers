import {
  Alert,
  Button,
  Heading,
  Hint,
  Input,
  Label,
  prompt,
  SkeletonPage,
  toast,
} from "@openmers/ui"
import { Trash2 } from "@openmers/ui/icons"
import { useNavigate } from "@tanstack/react-router"
import { useState } from "react"
import { ChoiceField } from "../../components/ChoiceField"
import { SettingsForm } from "../../components/SettingsForm"
import { toApiError } from "../../lib/apiError"
import { usePermissions } from "../../lib/permissions"
import { m } from "../../paraglide/messages.js"
import { DeliveryRuleConditions } from "./DeliveryRuleConditions"
import {
  ACTION_LABELS,
  formToRule,
  type RuleAction,
  type RuleForm,
  ruleToForm,
} from "./deliveryRuleForm"
import { MethodChecks } from "./MethodChecks"
import { type DeliveryRule, useDeliverySettings } from "./useDeliverySettings"

const BACK = "/settings/shipping"
const actions = Object.entries(ACTION_LABELS).map(([value, label]) => ({ value, label }))

/** One delivery rule, or a new one for the id `new`. */
export function DeliveryRulePage({ id }: { id: string }) {
  const { query } = useDeliverySettings()
  if (query.error) return <Alert variant="error">{toApiError(query.error).message}</Alert>
  if (!query.data) return <SkeletonPage />
  const rule = query.data.rules.find((item) => item.id === id)
  if (!rule && id !== "new") return <Alert variant="error">{m.this_delivery_rule_is_gone()}</Alert>
  return <RuleEditor rule={rule} rules={query.data.rules} />
}

function RuleEditor({ rule, rules }: { rule: DeliveryRule | undefined; rules: DeliveryRule[] }) {
  const navigate = useNavigate()
  const canWrite = usePermissions().can("settings:write")
  const { save } = useDeliverySettings()
  const [form, setForm] = useState<RuleForm>(() => ruleToForm(rule))
  const [dirty, setDirty] = useState(false)
  const [error, setError] = useState<string>()
  function change(part: Partial<RuleForm>) {
    setForm((current) => ({ ...current, ...part }))
    setDirty(true)
  }
  function store(next: DeliveryRule[], message: string) {
    save.mutate(
      { rules: next },
      {
        onSuccess: () => {
          toast.success(message)
          void navigate({ to: BACK, ignoreBlocker: true })
        },
        onError: (failure) => setError(toApiError(failure).message),
      },
    )
  }
  function submit() {
    const built = formToRule(form, rule?.id ?? crypto.randomUUID(), rule?.enabled ?? true)
    setError("error" in built ? built.error : undefined)
    if ("error" in built) return
    store(
      rule
        ? rules.map((item) => (item.id === rule.id ? built.rule : item))
        : [...rules, built.rule],
      m.delivery_rule_saved(),
    )
  }
  async function remove() {
    const confirmed = await prompt({
      title: m.delete_delivery_rule(),
      description: m.delete_delivery_rule_hint(),
      confirmText: m.delete(),
    })
    if (!confirmed) return
    const rest = rules.filter((item) => item.id !== rule?.id)
    store(rest, m.delivery_rule_deleted())
  }

  return (
    <SettingsForm
      title={rule?.name ?? m.new_delivery_rule()}
      closeTo={BACK}
      canSave={canWrite}
      dirty={dirty}
      isPending={save.isPending}
      onSave={submit}
      noValidate
      extra={
        rule ? (
          <Button type="button" variant="danger" onClick={() => void remove()}>
            <Trash2 aria-hidden />
            {m.delete()}
          </Button>
        ) : null
      }
    >
      <div className="flex max-w-lg flex-col gap-1">
        <Label htmlFor="rule-name">{m.name()}</Label>
        <Input
          id="rule-name"
          maxLength={200}
          value={form.name}
          onChange={(event) => change({ name: event.target.value })}
        />
        <Hint>{m.only_you_see_this_name()}</Hint>
      </div>
      <ChoiceField
        id="rule-action"
        label={m.what_it_does()}
        value={form.action}
        options={actions}
        disabled={!canWrite}
        onChange={(action) => change({ action: action as RuleAction })}
      />
      {form.action === "rename" ? (
        <div className="flex max-w-lg flex-col gap-1">
          <Label htmlFor="rule-title">{m.new_name_for_buyers()}</Label>
          <Input
            id="rule-title"
            maxLength={200}
            value={form.title}
            onChange={(event) => change({ title: event.target.value })}
          />
        </div>
      ) : null}
      <MethodChecks value={form.methods} onChange={(methods) => change({ methods })} />
      <Heading level="h2">{m.when_it_applies()}</Heading>
      <DeliveryRuleConditions form={form} disabled={!canWrite} onChange={change} />
      {error ? <Alert variant="error">{error}</Alert> : null}
    </SettingsForm>
  )
}
