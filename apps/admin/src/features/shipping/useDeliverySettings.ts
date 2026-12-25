import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query"
import { rpc } from "../../lib/api"

const { optionsGet, optionsUpdate } = rpc.admin.shippingMethods

export type DeliverySettings = Awaited<ReturnType<typeof optionsGet>>
export type DeliveryRule = DeliverySettings["rules"][number]
export type DeliveryEstimates = DeliverySettings["estimates"]

/** Rules and estimates of the checkout; saving writes only the part that is given. */
export function useDeliverySettings() {
  const queryClient = useQueryClient()
  const query = useQuery(optionsGet.queryOptions())
  const save = useMutation({
    mutationFn: (part: Partial<Pick<DeliverySettings, "rules" | "estimates">>) =>
      optionsUpdate(part),
    onSuccess: (data) => queryClient.setQueryData(optionsGet.queryOptions().queryKey, data),
  })
  return { query, save }
}

/** The channel's shipping methods, enough of them to choose from. */
export function useMethodNames(enabled = true) {
  return useQuery({
    ...rpc.admin.shippingMethods.list.queryOptions({ input: { limit: 100 } }),
    enabled,
  })
}
