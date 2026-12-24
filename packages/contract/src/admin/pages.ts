import { z } from "zod"
import { adminProcedure } from "../shared/adminProcedure"
import { agentTool } from "../shared/agentTool"
import { legalPageRoleSchema } from "../shared/legalPages"
import { LOCALES } from "../shared/locales"
import { cursorInputSchema, pageSchema } from "../shared/pagination"
import { adminPagesLegalRoles, adminPagesPolicies } from "./pagesLegal"

// Admin content pages: a flat, channel-linked record with per-language title/slug, a Markdown body,
// SEO fields, a draft/published status and a publish date. Identified by `public_id`.

const publicIdSchema = z.string().trim().min(1).max(64)
const translationSchema = z.object({
  lang: z.string().trim().min(2).max(10),
  title: z.string().trim().min(1).max(300),
  /** Missing/empty means "keep the stored slug or generate one from the title". */
  slug: z.string().trim().max(200).optional(),
  bodyMd: z.string().max(200_000).nullish(),
  seoTitle: z.string().max(200).nullish(),
  seoDescription: z.string().max(500).nullish(),
})
const translationsSchema = z.array(translationSchema).min(1).max(50)
const channelIdsSchema = z.array(z.string().min(1).max(64)).max(100)
const statusSchema = z.enum(["draft", "published"])

const storedTranslationSchema = z.object({
  lang: z.string(),
  title: z.string(),
  slug: z.string(),
  bodyMd: z.string(),
  seoTitle: z.string().nullable(),
  seoDescription: z.string().nullable(),
})

export const pageCreateInputSchema = z.object({
  publicId: z.string().min(1).max(64).optional(),
  status: statusSchema.optional(),
  publishedAt: z.number().int().nullish(),
  robots: z.string().max(200).nullish(),
  translations: translationsSchema,
})

export const pageUpdateInputSchema = z.object({
  publicId: publicIdSchema,
  version: z.number().int().min(0),
  translations: translationsSchema.optional(),
  patch: z.object({
    status: statusSchema.optional(),
    publishedAt: z.number().int().nullish(),
    robots: z.string().max(200).nullish(),
  }),
})

export const pageSetChannelsInputSchema = z.object({
  publicId: publicIdSchema,
  channelIds: channelIdsSchema,
})

const pageListItemSchema = z.object({
  publicId: z.string(),
  version: z.number().int(),
  status: statusSchema,
  publishedAt: z.number().int().nullable(),
  title: z.string(),
  slug: z.string(),
  channelIds: z.array(z.string()),
  createdAt: z.number().int(),
  updatedAt: z.number().int(),
})

const pageDetailSchema = z.object({
  publicId: z.string(),
  version: z.number().int(),
  status: statusSchema,
  publishedAt: z.number().int().nullable(),
  robots: z.string().nullable(),
  translations: z.array(storedTranslationSchema),
  channelIds: z.array(z.string()),
  createdAt: z.number().int(),
  updatedAt: z.number().int(),
})

const pageWriteResultSchema = z.object({
  ok: z.literal(true),
  publicId: z.string(),
  version: z.number().int(),
})

/** `admin.pages.list`: keyset page of the current channel's pages. */
export const adminPagesList = adminProcedure("pages:read")
  .meta(
    agentTool({ risk: "read", summary: "List or search content pages of the current channel." }),
  )
  .input(
    cursorInputSchema.extend({
      q: z.string().trim().max(100).optional(),
      status: statusSchema.optional(),
    }),
  )
  .output(pageSchema(pageListItemSchema))

/** `admin.pages.legalTemplates`: a starting text for every policy; not legal advice. */
export const adminPagesLegalTemplates = adminProcedure("pages:read")
  .meta(
    agentTool({
      risk: "read",
      summary:
        "Read starting texts for every written policy, in every language Openmers has texts in. `{{variables}}` in them are filled from the shop settings whenever a customer reads the page; `previewHtml` shows how it reads now, with [brackets] for what is missing. They need a legal review.",
    }),
  )
  .output(
    z.array(
      z.object({
        key: z.string(),
        role: legalPageRoleSchema,
        lang: z.enum(LOCALES),
        title: z.string(),
        bodyMd: z.string(),
        previewHtml: z.string(),
      }),
    ),
  )

/** `admin.pages.get`: one page with translations and channels. */
export const adminPagesGet = adminProcedure("pages:read")
  .meta(agentTool({ risk: "read", summary: "Read one page with its translations." }))
  .input(z.object({ publicId: publicIdSchema }))
  .output(pageDetailSchema)

/** `admin.pages.create`: linked to the caller's and the default channel. */
export const adminPagesCreate = adminProcedure("pages:write")
  .meta(
    agentTool({
      risk: "write",
      summary:
        "Create a page with translated titles and slugs; a future publish date schedules it.",
    }),
  )
  .input(pageCreateInputSchema)
  .output(pageWriteResultSchema)

/** `admin.pages.update`: versioned patch of status/publish date/robots or the translation set. */
export const adminPagesUpdate = adminProcedure("pages:write")
  .meta(
    agentTool({
      risk: "write",
      summary:
        "Update a page's fields or translations; a future publish date schedules it. Changes to a published page are live at once. translations replaces the whole set: send every language with its full body, an omitted body is saved empty.",
    }),
  )
  .input(pageUpdateInputSchema)
  .output(pageWriteResultSchema)

/** `admin.pages.duplicate`: draft copy (no channels) with " (copy)" titles and free slugs. */
export const adminPagesDuplicate = adminProcedure("pages:write")
  .meta(agentTool({ risk: "write", summary: "Copy a page as a new draft with no channels." }))
  .input(z.object({ publicId: publicIdSchema }))
  .output(pageWriteResultSchema)

/** `admin.pages.delete`: soft delete. */
export const adminPagesDelete = adminProcedure("pages:write")
  .meta(agentTool({ risk: "destructive", summary: "Delete a page from the storefront." }))
  .input(z.object({ publicId: publicIdSchema, version: z.number().int().min(0) }))
  .output(pageWriteResultSchema)

/** `admin.pages.setChannels`: replaces the whole set; an empty list hides it everywhere. */
export const adminPagesSetChannels = adminProcedure("pages:write")
  .meta(
    agentTool({
      risk: "destructive",
      name: "pages_set_channels",
      summary: "Replace a page's channel assignment; an empty list hides it everywhere.",
    }),
  )
  .input(pageSetChannelsInputSchema)
  .output(z.object({ ok: z.literal(true), publicId: z.string(), channelIds: z.array(z.string()) }))

export const adminPages = {
  list: adminPagesList,
  get: adminPagesGet,
  legalTemplates: adminPagesLegalTemplates,
  legalRoles: adminPagesLegalRoles,
  policies: adminPagesPolicies,
  create: adminPagesCreate,
  update: adminPagesUpdate,
  duplicate: adminPagesDuplicate,
  delete: adminPagesDelete,
  setChannels: adminPagesSetChannels,
}
