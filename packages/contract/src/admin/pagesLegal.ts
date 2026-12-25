import { z } from "zod"
import { adminProcedure } from "../shared/adminProcedure"
import { agentTool } from "../shared/agentTool"
import {
  legalPageRoleSchema,
  legalPagesInputSchema,
  legalPagesMapSchema,
} from "../shared/legalPages"

/** `admin.pages.legalRoles.get`: the current channel's legal role → page assignment. */
export const adminPagesLegalRolesGet = adminProcedure("pages:read")
  .meta(
    agentTool({
      risk: "read",
      summary:
        "Read which page fills each legal role (terms, privacy, returns, shipping, distance sales, pre-contract information, contact, legal notice).",
    }),
  )
  .output(legalPagesMapSchema)

/** `admin.pages.legalRoles.set`: replaces the assignment; every page must be published in the channel. */
export const adminPagesLegalRolesSet = adminProcedure("pages:write")
  .meta(
    agentTool({
      risk: "write",
      summary:
        "Assign published channel pages to legal roles (terms, privacy, returns, shipping, distance sales, pre-contract information, contact, legal notice).",
    }),
  )
  .input(legalPagesInputSchema)
  .output(legalPagesMapSchema)

export const adminPagesLegalRoles = {
  get: adminPagesLegalRolesGet,
  set: adminPagesLegalRolesSet,
}

const role = legalPageRoleSchema

/** `admin.pages.policies`: the shop's written policies, each kept as one page behind a legal role. */
export const adminPagesPolicies = {
  list: adminProcedure("pages:read")
    .meta(
      agentTool({
        risk: "read",
        summary:
          "List the shop's written policies: which have a text customers can read, which follow our text by themselves (`automated`) and which the law of the shop's country asks for.",
      }),
    )
    .output(
      z.object({
        items: z.array(
          z.object({
            role,
            required: z.boolean(),
            automated: z.boolean(),
            page: z
              .object({
                publicId: z.string(),
                version: z.number().int(),
                title: z.string(),
                live: z.boolean(),
              })
              .nullable(),
          }),
        ),
      }),
    ),
  automate: adminProcedure("pages:write")
    .meta(
      agentTool({
        risk: "destructive",
        summary:
          "Publish our text for a policy and keep it in step with the shop settings and later versions of our text. It replaces what is written there now, also its Turkish and English translations. Not for `legal-notice`. Company name, phone, address, e-mail and tax numbers come from store_settings_update. Tell the user to have it reviewed.",
      }),
    )
    .input(z.object({ role }))
    .output(z.object({ publicId: z.string(), version: z.number().int() })),
  variables: adminProcedure("pages:read")
    .meta(
      agentTool({
        risk: "read",
        summary:
          "List the {{variables}} a policy text may hold, what each stands for and its value now. Those of the group `order` are filled in the copy sent with the order e-mail and only fit the distance sales agreement and the pre-contract information.",
      }),
    )
    .input(z.object({ lang: z.string().trim().min(2).max(10) }))
    .output(
      z.object({
        items: z.array(
          z.object({
            name: z.string(),
            label: z.string(),
            group: z.enum(["shop", "order"]),
            source: z.enum(["store", "channel", "returns", "shipping"]).nullable(),
            value: z.string().nullable(),
          }),
        ),
      }),
    ),
  save: adminProcedure("pages:write")
    .meta(
      agentTool({
        risk: "destructive",
        summary:
          "Write one language of a policy by hand and publish it at once in the footer and at the checkout; it ends the automation of that policy. Prefer pages_policies_automate unless the user wants own wording. Start from pages_legalTemplates and keep its {{variables}} (pages_policies_variables lists them); fill every [bracket] with facts the user gave, never invented ones, and tell the user to have it reviewed.",
      }),
    )
    .input(
      z.object({
        role,
        lang: z.string().trim().min(2).max(10),
        title: z.string().trim().min(1).max(300),
        bodyMd: z.string().trim().min(1).max(200_000),
        version: z.number().int().min(0).optional(),
      }),
    )
    .output(z.object({ publicId: z.string(), version: z.number().int() })),
  remove: adminProcedure("pages:write")
    .meta(
      agentTool({
        risk: "destructive",
        summary: "Take a policy off the footer and the checkout; its page stays among the pages.",
      }),
    )
    .input(z.object({ role }))
    .output(z.object({ ok: z.literal(true) })),
}
