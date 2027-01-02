import { expect, it } from "vitest"
import { FIELD_LABELS } from "./mailFieldLabels"
import { joinMail, readSubject, rewrite, splitMail, writeSubject } from "./mailWords"

const html =
  "<style>p { color: red }</style><p>Hi {{ customerName }},</p>\n  <p><strong>{{ number }}</strong> is on its way &amp; well.</p>" +
  "{{#if tip}}Tip: {{ tip }}<br>{{/if}}<ul>{{#each lines}}<li>{{ name }} &times; {{ quantity }}</li>{{/each}}</ul>" +
  '<a href="{{ url }}">See it</a>'
const words = (source: string) => splitMail(source).flatMap((part) => part.words ?? [])

it("gives the sentences of a mail and the very same HTML back", () => {
  expect(joinMail(splitMail(html))).toBe(html)
  expect(words(html).map(({ text, optional }) => [text, optional])).toEqual([
    ["Hi {Customer name},", false],
    ["{Order number} is on its way & well.", false],
    ["Tip: {Tip}", true],
    ["See it", false],
  ])
})

it("writes a changed sentence into its place, with its bold fields and its new lines", () => {
  const change = (text: string) =>
    joinMail(
      splitMail(html).map((part) =>
        part.words?.text.startsWith("{Order") ? rewrite(part, text) : part,
      ),
    )
  expect(change("Order {Order number}\nfor <you>, {Customer name} {unknown}")).toContain(
    "<p>Order <strong>{{ number }}</strong><br>for &lt;you&gt;, {{ customerName }} {unknown}</p>",
  )
  expect(change("")).toContain("\n  <p></p>{{#if tip}}")
})

it("keeps a subject the same there and back", () => {
  const subject = "{{ number }} for {{ other }}"
  expect(readSubject(subject)).toBe("{Order number} for {{ other }}")
  expect(writeSubject("{Order number}!")).toBe("{{ number }}!")
  expect(writeSubject("{{ number }} {x}")).toBe("{{ number }} {x}")
})

it("has a different name for every field", () => {
  const names = Object.values(FIELD_LABELS)
  expect(new Set(names).size).toBe(names.length)
})
