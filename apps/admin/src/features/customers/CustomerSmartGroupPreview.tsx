import {
  Button,
  FocusModal,
  FocusModalBody,
  FocusModalClose,
  FocusModalContent,
  FocusModalFooter,
  FocusModalHeader,
  FocusModalTitle,
  Skeleton,
  Text,
} from "@openmers/ui"
import { m } from "../../paraglide/messages.js"

export type SmartGroupMember = {
  id: string
  email: string
  firstName: string | null
  lastName: string | null
  state: string
}
export type SmartGroupPreviewResult = { count: number; sample: SmartGroupMember[] }

const nameOf = (member: SmartGroupMember) =>
  [member.firstName, member.lastName].filter(Boolean).join(" ") || "-"

/** Preview count plus a read-only sample of the customers the rule matches in this view. */
export function SmartGroupPreview({
  preview,
  loading,
}: {
  preview: SmartGroupPreviewResult | null
  loading: boolean
}) {
  if (loading) return <Skeleton className="h-20 w-full" />
  if (!preview) {
    return (
      <Text size="small" className="text-muted-foreground">
        {m.preview_the_rule_to_see_how_many_customers()}
      </Text>
    )
  }
  return (
    <div className="flex flex-col gap-2">
      <Text size="small" weight="plus">
        {m.customers_match_in_this_view({ count: preview.count })}
      </Text>
      {preview.sample.length === 0 ? (
        <Text size="small" className="text-muted-foreground">
          {m.no_matching_customers_visible_in_this_view()}
        </Text>
      ) : (
        <ul className="flex flex-col gap-1">
          {preview.sample.map((member) => (
            <li key={member.id} className="flex min-w-0 flex-col rounded-md border p-2">
              <Text size="small" weight="plus" className="truncate">
                {member.email}
              </Text>
              <Text size="small" className="truncate text-muted-foreground">
                {nameOf(member)}
              </Text>
            </li>
          ))}
        </ul>
      )}
    </div>
  )
}

/** Read-only smart-group members dialog; the sample comes from the rule preview. */
export function SmartGroupMembersModal({
  title,
  open,
  onClose,
  preview,
  loading,
}: {
  title: string
  open: boolean
  onClose: () => void
  preview: SmartGroupPreviewResult | null
  loading: boolean
}) {
  return (
    <FocusModal open={open} onOpenChange={(next) => !next && onClose()}>
      <FocusModalContent>
        <FocusModalHeader>
          <FocusModalTitle>{m.members_3({ title })}</FocusModalTitle>
        </FocusModalHeader>
        <FocusModalBody>
          <SmartGroupPreview preview={preview} loading={loading} />
        </FocusModalBody>
        <FocusModalFooter>
          <FocusModalClose asChild>
            <Button type="button" variant="secondary">
              {m.close()}
            </Button>
          </FocusModalClose>
        </FocusModalFooter>
      </FocusModalContent>
    </FocusModal>
  )
}
