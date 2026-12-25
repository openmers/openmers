// Shared template rules for the admin notification screen: load the effective (stored or built-in)
// template, render it with the type's sample data, and reject a template that cannot render.

import { renderSubject, renderTemplate, TemplateError } from "../../../lib/template"
import type { Db, Platform } from "../../../platform"
import { layoutForChannel } from "../template/layout"
import { storedTemplates } from "../template/stored"
import {
  defaultTemplates,
  type NotificationTypeDefinition,
  notificationType,
  toNotificationLang,
} from "../types"
import { NotificationAdminError } from "./errors"

export const SUBJECT_MAX = 200
export const HTML_MAX = 20000

export type TemplateTarget = {
  type: string
  /** Any language of the shop, also one we have no texts in. */
  lang: string
}

export type Rendered = { subject: string; html: string; text: string }

export function requireType(code: string): NotificationTypeDefinition {
  const definition = notificationType(code)
  if (!definition) throw new NotificationAdminError("NOT_FOUND", "unknown notification type")
  return definition
}

/** The type's sample data, validated once per call against its schema. */
export function sampleData(definition: NotificationTypeDefinition): unknown {
  return definition.dataSchema.parse(definition.sample)
}

export function assertSubject(subject: string): void {
  if (/[\r\n]/.test(subject)) {
    throw new NotificationAdminError("BAD_REQUEST", "subject must not contain line breaks")
  }
}

export function assertLengths(subject: string, html: string): void {
  if (subject.length > SUBJECT_MAX) {
    throw new NotificationAdminError("BAD_REQUEST", `subject is too long (max ${SUBJECT_MAX})`)
  }
  if (html.length > HTML_MAX) {
    throw new NotificationAdminError("BAD_REQUEST", `html is too long (max ${HTML_MAX})`)
  }
}

function render(
  definition: NotificationTypeDefinition,
  lang: string,
  subject: string,
  html: string,
): Rendered {
  const data = sampleData(definition)
  try {
    return {
      subject: renderSubject(subject, data),
      html: renderTemplate(html, data, "html"),
      text: renderTemplate(
        defaultTemplates(definition, toNotificationLang(lang)).text,
        data,
        "text",
      ),
    }
  } catch (error) {
    if (error instanceof TemplateError) {
      throw new NotificationAdminError("BAD_REQUEST", `template does not render: ${error.message}`)
    }
    throw error
  }
}

/** Render a subject/html pair against the type's sample; a bad template is a `BAD_REQUEST`. */
export function renderPair(
  definition: NotificationTypeDefinition,
  lang: string,
  subject: string,
  html: string,
): Rendered {
  assertSubject(subject)
  return render(definition, lang, subject, html)
}

export type EffectiveTemplate = {
  subject: string
  html: string
  defaultSubject: string
  defaultHtml: string
  customized: boolean
}

/** The language's own text wins; what would be sent without it is the default (same rule as delivery). */
export async function effectiveTemplate(
  db: Pick<Db, "select">,
  target: TemplateTarget & { channelId: number },
): Promise<EffectiveTemplate> {
  const definition = requireType(target.type)
  const builtIn = defaultTemplates(definition, toNotificationLang(target.lang))
  const { own, base } = await storedTemplates(db, target)
  const defaultSubject = base?.subject || builtIn.subject
  const defaultHtml = base?.body || builtIn.html
  return {
    subject: own?.subject || defaultSubject,
    html: own?.body || defaultHtml,
    defaultSubject,
    defaultHtml,
    customized: Boolean(own && (own.subject !== null || own.body.length > 0)),
  }
}

/** Preview/test-send: an unsaved override replaces the effective part; nothing is persisted. */
export async function renderPreview(
  p: Pick<Platform, "db" | "storage">,
  input: TemplateTarget & { channelId: number; subject?: string; html?: string },
): Promise<Rendered> {
  const effective = await effectiveTemplate(p.db, input)
  const subject = input.subject ?? effective.subject
  const html = input.html ?? effective.html
  const definition = requireType(input.type)
  const rendered = renderPair(definition, input.lang, subject, html)
  // the stand-in text is not in the asked language, so it keeps its own direction
  const written = html !== effective.defaultHtml
  const lang = written ? input.lang : toNotificationLang(input.lang)
  return {
    ...rendered,
    html: await layoutForChannel(p, input.channelId, rendered.html, lang),
  }
}
