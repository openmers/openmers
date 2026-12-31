import { buttonVariants, IconButton, Switch, toast } from "@openmers/ui"
import { ArrowDown, ArrowUp, ListFilter, Plus } from "@openmers/ui/icons"
import { Link } from "@tanstack/react-router"
import { LinkRow, LinkRows } from "../../components/LinkRows"
import { EmptyCard, SettingsSection } from "../../components/SettingsPage"
import { toApiError } from "../../lib/apiError"
import { usePermissions } from "../../lib/permissions"
import { m } from "../../paraglide/messages.js"
import { ACTION_LABELS } from "./deliveryRuleForm"
import { type DeliveryRule, useDeliverySettings, useMethodNames } from "./useDeliverySettings"

/** What the checkout does with the offered methods; the rules run from top to bottom. */
export function DeliveryRulesSection() {
  const canWrite = usePermissions().can("settings:write")
  const { query, save } = useDeliverySettings()
  const rules = query.data?.rules
  const methods = useMethodNames(Boolean(rules?.length))
  if (!rules) return null

  const store = (next: DeliveryRule[]) =>
    save.mutate({ rules: next }, { onError: (error) => toast.error(toApiError(error).message) })
  function move(index: number, step: 1 | -1) {
    const next = [...(rules ?? [])]
    const [rule] = next.splice(index, 1)
    if (rule) next.splice(index + step, 0, rule)
    store(next)
  }
  const nameOf = (id: string) => methods.data?.items.find((item) => item.publicId === id)?.name
  const create = canWrite ? (
    <Link
      to="/settings/shipping/rules/$ruleId"
      params={{ ruleId: "new" }}
      className={buttonVariants({ size: "small", variant: "secondary" })}
    >
      <Plus aria-hidden />
      {m.new_delivery_rule()}
    </Link>
  ) : null

  return (
    <SettingsSection
      title={m.delivery_rules()}
      hint={m.delivery_rules_hint()}
      action={rules.length > 0 ? create : null}
    >
      {rules.length === 0 ? (
        <EmptyCard icon={ListFilter} title={m.no_delivery_rules()}>
          {create}
        </EmptyCard>
      ) : (
        <LinkRows label={m.delivery_rules()}>
          {rules.map((rule, index) => (
            <LinkRow
              key={rule.id}
              link={{ to: "/settings/shipping/rules/$ruleId", params: { ruleId: rule.id } }}
              title={rule.name}
              hint={`${ACTION_LABELS[rule.action]}: ${rule.methods
                .flatMap((id) => nameOf(id) ?? [])
                .join(", ")}`}
              end={
                <>
                  {canWrite && rules.length > 1 ? (
                    <>
                      <IconButton
                        size="small"
                        aria-label={m.move_up({ name: rule.name })}
                        disabled={index === 0 || save.isPending}
                        onClick={() => move(index, -1)}
                      >
                        <ArrowUp />
                      </IconButton>
                      <IconButton
                        size="small"
                        aria-label={m.move_down({ name: rule.name })}
                        disabled={index === rules.length - 1 || save.isPending}
                        onClick={() => move(index, 1)}
                      >
                        <ArrowDown />
                      </IconButton>
                    </>
                  ) : null}
                  <Switch
                    aria-label={rule.name}
                    checked={rule.enabled}
                    disabled={!canWrite || save.isPending}
                    onCheckedChange={(enabled) =>
                      store(
                        rules.map((item) => (item.id === rule.id ? { ...item, enabled } : item)),
                      )
                    }
                  />
                </>
              }
            />
          ))}
        </LinkRows>
      )}
    </SettingsSection>
  )
}
