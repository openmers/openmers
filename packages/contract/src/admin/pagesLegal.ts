import { z } from "zod"
import { adminProcedure } from "../shared/adminProcedure"
import { agentTool } from "../shared/agentTool"
import { legalPageRoleSchema, legalPagesMapSchema } from "../shared/legalPages"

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
  .input(legalPagesMapSchema)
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
          "List the shop's written policies: which have a text customers can read and which the law of the shop's country asks for.",
      }),
    )
    .output(
      z.object({
        items: z.array(
          z.object({
            role,
            required: z.boolean(),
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
  save: adminProcedure("pages:write")
    .meta(
      agentTool({
        risk: "destructive",
        summary:
          "Write one language of a policy and publish it at once in the footer and at the checkout. Start from pages_legalTemplates, fill every [bracket] with facts the user gave, never invented ones, and tell the user to have it reviewed.",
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
