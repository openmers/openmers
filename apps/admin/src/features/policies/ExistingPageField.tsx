import {
  Container,
  Label,
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
  toast,
} from "@openmers/ui"
import { useMutation, useQuery } from "@tanstack/react-query"
import { rpc } from "../../lib/api"
import { toApiError } from "../../lib/apiError"
import { m } from "../../paraglide/messages.js"
import type { PolicyRole } from "./policyRoles"

/** For a shop that wrote the policy as an ordinary page before. */
export function ExistingPageField({ role }: { role: PolicyRole }) {
  const pages = useQuery(
    rpc.admin.pages.list.queryOptions({ input: { limit: 100, status: "published" } }),
  )
  const roles = useQuery(rpc.admin.pages.legalRoles.get.queryOptions())
  const assign = useMutation({
    mutationFn: async (publicId: string) => {
      if (roles.data) await rpc.admin.pages.legalRoles.set({ ...roles.data, [role]: publicId })
    },
    onSuccess: () => toast.success(m.policy_published()),
    onError: (error) => toast.error(toApiError(error).message),
  })
  if (!roles.data || !pages.data?.items.length) return null
  return (
    <Container className="flex flex-col gap-1">
      <Label htmlFor="policy-page">{m.or_use_a_page_you_already_have()}</Label>
      <Select disabled={assign.isPending} onValueChange={(publicId) => assign.mutate(publicId)}>
        <SelectTrigger id="policy-page">
          <SelectValue placeholder={m.choose_a_published_page()} />
        </SelectTrigger>
        <SelectContent>
          {pages.data.items.map((page) => (
            <SelectItem key={page.publicId} value={page.publicId}>
              {page.title || page.slug}
            </SelectItem>
          ))}
        </SelectContent>
      </Select>
    </Container>
  )
}
