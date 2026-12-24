import { z } from "zod"
import { adminProcedure } from "../shared/adminProcedure"
import { agentTool } from "../shared/agentTool"
import { cursorInputSchema, pageSchema } from "../shared/pagination"
import { shopImage } from "../shop/catalog"
import { uploadCreateInput, uploadResultSchema, uploadTicketSchema } from "../shop/uploads"

// Admin media library (12-medya): upload with a signed URL, confirm, list, delete. Delete is
// refused while a product, digital asset, fulfillment, poster or store logo still uses the item.

const id = z.string().min(1).max(64)
const folderName = z.string().trim().min(1).max(60)
const done = z.object({ ok: z.literal(true) })

export const adminMediaCreate = adminProcedure("media:write")
  .meta(agentTool({ risk: "write", summary: "Create a signed upload ticket for a media file." }))
  .input(
    uploadCreateInput.extend({
      /** Images up to 20 MB, videos and private files up to 100 MB. */
      bytes: z
        .number()
        .int()
        .min(1)
        .max(100 * 1024 * 1024),
      bucket: z.enum(["public", "private"]).default("public"),
      /** Original file name; only a sanitized basename is stored. */
      fileName: z.string().max(512).optional(),
    }),
  )
  .output(uploadTicketSchema)

export const adminMediaConfirm = adminProcedure("media:write")
  .meta(
    agentTool({ risk: "write", summary: "Confirm an uploaded media file and read its details." }),
  )
  .input(z.object({ id }))
  .output(uploadResultSchema)

export const adminMediaItem = z.object({
  id: z.string(),
  bucket: z.enum(["public", "private"]),
  mime: z.string().nullable(),
  bytes: z.number().int().nullable(),
  /** Sanitized upload basename; null for files uploaded before the column existed. */
  fileName: z.string().nullable(),
  /** Describes the picture; shown to screen readers and search engines. */
  alt: z.string().nullable().optional(),
  folder: z.string().nullable().optional(),
  /** Address of a public video. */
  videoUrl: z.string().nullable().optional(),
  /** Public pictures only; private files need a signed link. */
  image: shopImage.nullable(),
  createdAt: z.number().int(),
})

export const adminMediaList = adminProcedure("media:read")
  .meta(agentTool({ risk: "read", summary: "List media library items, newest first." }))
  .input(
    cursorInputSchema.extend({
      /**
       * Ends with "/" for a type prefix ("image/"), otherwise an exact type ("application/pdf");
       * "other" matches files that are neither image, video nor PDF.
       */
      mime: z.string().trim().min(1).max(100).optional(),
      q: z.string().trim().max(100).optional().describe("Part of the file name or its text."),
      folder: folderName.optional(),
    }),
  )
  .output(pageSchema(adminMediaItem))

export const adminMediaDelete = adminProcedure("media:write")
  .meta(agentTool({ risk: "destructive", summary: "Delete a media item that nothing uses." }))
  .input(z.object({ id }))
  .output(z.object({ ok: z.literal(true) }))

export const adminMediaUpdate = adminProcedure("media:write")
  .meta(
    agentTool({
      risk: "write",
      summary: "Change a media file's name, alternative text or folder; null clears a text.",
    }),
  )
  .input(
    z.object({
      id,
      fileName: z.string().trim().min(1).max(200).optional(),
      alt: z.string().trim().max(500).nullable().optional(),
      folder: folderName.nullable().optional(),
    }),
  )
  .output(done)

export const adminMediaReplace = adminProcedure("media:write")
  .meta(
    agentTool({
      risk: "destructive",
      summary:
        "Put a newly uploaded, unused file in the place of another of the same kind; everything that shows the old one shows the new one.",
    }),
  )
  .input(z.object({ id, withId: id }))
  .output(done)

export const adminMediaUsage = adminProcedure("media:read")
  .meta(agentTool({ risk: "read", summary: "List the records that show or use a media file." }))
  .input(z.object({ id }))
  .output(
    z.object({
      items: z.array(
        z.object({
          kind: z.enum([
            "product",
            "variant",
            "collection",
            "page",
            "post",
            "entry",
            "digital",
            "logo",
            "email",
            "app",
          ]),
          /** Opens the record; the product's id for `variant` and `digital`. */
          id: z.string(),
          label: z.string(),
        }),
      ),
    }),
  )

export const adminMediaFolders = adminProcedure("media:read")
  .meta(agentTool({ risk: "read", summary: "List the folder names used in the media library." }))
  .input(z.object({}))
  .output(z.object({ items: z.array(z.string()) }))

export const adminMedia = {
  update: adminMediaUpdate,
  replace: adminMediaReplace,
  usage: adminMediaUsage,
  folders: adminMediaFolders,
  create: adminMediaCreate,
  confirm: adminMediaConfirm,
  list: adminMediaList,
  delete: adminMediaDelete,
}
