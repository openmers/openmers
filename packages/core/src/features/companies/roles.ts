export const COMPANY_ROLES = ["admin", "buyer", "approver", "viewer"] as const
export type CompanyRole = (typeof COMPANY_ROLES)[number]
export type CompanyAbility = "order" | "approve" | "manage_members" | "view_orders" | "view_quotes"

/** Role to ability table; data, so the admin screen and the checks read the same source. */
export const ROLE_ABILITIES: Readonly<Record<CompanyRole, readonly CompanyAbility[]>> = {
  admin: ["order", "approve", "manage_members", "view_orders", "view_quotes"],
  approver: ["approve", "view_orders", "view_quotes"],
  buyer: ["order", "view_orders", "view_quotes"],
  viewer: ["view_orders", "view_quotes"],
}

/** Roles that hold one ability; same table the admin screen and the checks read. */
export function rolesWithAbility(ability: CompanyAbility): CompanyRole[] {
  return COMPANY_ROLES.filter((role) => ROLE_ABILITIES[role].includes(ability))
}
