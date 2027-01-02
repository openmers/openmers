import { Container, Empty, Heading, Label, Switch, Text } from "@openmers/ui"
import { type ComponentProps, type ReactNode, useId } from "react"
import { PageContainer } from "../features/shell/PageContainer"

type Block = {
  title: string
  icon?: ReactNode
  hint?: ReactNode
  action?: ReactNode
  children?: ReactNode
}

function Title({ level, title, icon, hint, action }: Block & { level: "h1" | "h2" }) {
  return (
    <div className="flex flex-wrap items-center justify-between gap-3">
      {icon}
      <div className="flex min-w-0 flex-1 flex-col gap-1">
        <Heading level={level}>{title}</Heading>
        {hint ? (
          <Text size="small" className="text-muted-foreground">
            {hint}
          </Text>
        ) : null}
      </div>
      {action ? <div className="flex flex-wrap items-center gap-2">{action}</div> : null}
    </div>
  )
}

/** A settings page: its name on top, then titled sections of cards. `wide` = an editor with a list beside it. */
export function SettingsPage({ children, wide, ...title }: Block & { wide?: boolean }) {
  return (
    <PageContainer wide={wide} className="gap-8">
      <Title level="h1" {...title} />
      {children}
    </PageContainer>
  )
}

/** A titled part of a settings page; the cards are its children. */
export function SettingsSection({ children, id, ...title }: Block & { id?: string }) {
  return (
    <section id={id} className="flex scroll-mt-16 flex-col gap-3">
      <Title level="h2" {...title} />
      {children}
    </section>
  )
}

/** What a section says while it has no rows. */
export function EmptyCard(props: ComponentProps<typeof Empty>) {
  return (
    <Container>
      <Empty {...props} />
    </Container>
  )
}

type SwitchRowProps = {
  label: string
  hint?: ReactNode
  checked: boolean
  disabled?: boolean
  onChange: (checked: boolean) => void
}

/** A setting that is on or off: its name and meaning, with the switch at the end. */
export function SwitchRow({ label, hint, checked, disabled, onChange }: SwitchRowProps) {
  const id = useId()
  return (
    <div className="flex items-center justify-between gap-4">
      <div className="flex min-w-0 flex-col">
        <Label htmlFor={id} className="font-normal">
          {label}
        </Label>
        {hint ? (
          <Text size="small" className="text-muted-foreground">
            {hint}
          </Text>
        ) : null}
      </div>
      <Switch id={id} checked={checked} disabled={disabled} onCheckedChange={onChange} />
    </div>
  )
}
