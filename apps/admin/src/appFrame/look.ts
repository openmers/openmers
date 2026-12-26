const pause = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms))

/** Until no call is open for a moment, at most five seconds. */
async function settled(openCalls: () => number): Promise<void> {
  for (let quiet = 0, left = 25; quiet < 3 && left > 0; left -= 1) {
    await pause(200)
    quiet = openCalls() === 0 ? quiet + 1 : 0
  }
}

/** What a reader finds on the page: its text, and what its fields hold. */
function read(): string {
  const fields = [...document.querySelectorAll("input, textarea")].map((field) => {
    const { value, labels, placeholder } = field as HTMLInputElement
    return `[field ${labels?.[0]?.innerText ?? placeholder}: ${JSON.stringify(value)}]`
  })
  return [document.body.innerText.trim() || "(empty page)", ...fields].join("\n")
}

/** `openCalls`: calls the page still waits for. Reads the page, then again after each button named in `press`. */
export async function look(press: readonly string[], openCalls: () => number): Promise<string> {
  await settled(openCalls)
  const seen = [read()]
  for (const name of press) {
    const button = [...document.querySelectorAll<HTMLElement>("button, a, [role=button]")].find(
      (element) => element.innerText.trim() === name,
    )
    if (!button) {
      seen.push(`--- there is no button "${name}"`)
      break
    }
    button.click()
    await settled(openCalls)
    seen.push(`--- after pressing "${name}"`, read())
  }
  return seen.join("\n")
}
