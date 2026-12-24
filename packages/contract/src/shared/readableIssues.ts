import { z } from "zod"

/**
 * Plain sentences for schema errors that a form shows next to its fields; messages written in a
 * schema still win. Global to the process, so only browser clients call it; `translate` puts a
 * sentence in the language of the page.
 */
export function setReadableIssues(translate = (text: string) => text): void {
  z.config({
    customError: (issue) => translate(readable(issue)),
  })
}

function readable(issue: z.core.$ZodRawIssue): string {
  switch (issue.code) {
    case "invalid_type":
      return issue.input === undefined || issue.input === null
        ? "This field is required."
        : issue.expected === "int"
          ? "Enter a whole number."
          : issue.expected === "number"
            ? "Enter a number."
            : "This value is not valid."
    case "too_small":
      if (issue.origin === "string") {
        return Number(issue.minimum) <= 1
          ? "This field is required."
          : `Use at least ${issue.minimum} characters.`
      }
      if (issue.origin === "array") return "Add at least one."
      return `Enter ${issue.inclusive === false ? "more than" : "at least"} ${issue.minimum}.`
    case "too_big":
      if (issue.origin === "string") return `Use at most ${issue.maximum} characters.`
      if (issue.origin === "array") return `Use at most ${issue.maximum} entries.`
      return `Enter ${issue.inclusive === false ? "less than" : "at most"} ${issue.maximum}.`
    case "invalid_format":
      if (issue.format === "email") return "Enter a valid e-mail address."
      if (issue.format === "url") return "Enter a valid web address."
      return "This value is not in the expected format."
    default:
      return "This value is not valid."
  }
}
