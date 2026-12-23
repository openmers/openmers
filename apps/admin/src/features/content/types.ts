import type { ContractClient, contract } from "@openmers/contract"

type Admin = ContractClient<typeof contract>["admin"]
export type ContentType = Awaited<ReturnType<Admin["contentTypes"]["list"]>>["items"][number]
export type ContentEntry = Awaited<ReturnType<Admin["contentEntries"]["list"]>>["items"][number]
