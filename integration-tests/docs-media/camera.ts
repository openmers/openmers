import { execFileSync } from "node:child_process"
import { createHash } from "node:crypto"
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from "node:fs"
import { tmpdir } from "node:os"
import { join } from "node:path"
import type { Locator, Page } from "playwright-core"

const MOVE_FRAMES = 5
const POINTER =
  '<svg width="28" height="28" viewBox="0 0 24 24"><path d="M5 3l14 9-6.5 1.2L9.5 19z" fill="#101010" stroke="#fff" stroke-width="1.6"/></svg>'

type Frame = { png: Buffer; ms: number }

/** Films one task: a drawn pointer, the clicks and the typing. Only what changes becomes a frame. */
export class Camera {
  private frames: Frame[] = []
  private stills: Buffer[] = []
  private notes: string[] = []
  private at = { x: 600, y: 420 }
  private open = 0

  constructor(readonly page: Page) {
    page.on("request", () => this.open++)
    page.on("requestfinished", () => this.open--)
    page.on("requestfailed", () => this.open--)
  }

  /** Waits until the screen has what it asked for. */
  async settle() {
    let quiet = 0
    for (let i = 0; i < 100 && quiet < 4; i++) {
      await this.page.waitForTimeout(50)
      const loading = await this.page.locator('[data-slot="skeleton"]').count()
      quiet = this.open <= 0 && loading === 0 ? quiet + 1 : 0
    }
  }

  private async draw(ring: boolean) {
    await this.page.evaluate(
      ([svg, x, y, ring]) => {
        let box = document.getElementById("docs-pointer")
        if (!box) {
          box = document.createElement("div")
          box.id = "docs-pointer"
          document.documentElement.append(box)
        }
        box.style.cssText = `position:fixed;left:${x}px;top:${y}px;z-index:2147483647;pointer-events:none`
        const circle = `<i style="position:absolute;left:-14px;top:-14px;width:34px;height:34px;border-radius:50%;background:#1650d055;border:2px solid #1650d0"></i>`
        box.innerHTML = `${ring ? circle : ""}<span style="position:absolute">${svg}</span>`
      },
      [POINTER, this.at.x, this.at.y, ring] as const,
    )
  }

  private async frame(ms: number) {
    const png = await this.page.screenshot({ animations: "disabled" })
    const last = this.frames.at(-1)
    if (last?.png.equals(png)) last.ms += ms
    else this.frames.push({ png, ms })
  }

  private async moveTo(target: Locator) {
    await target.scrollIntoViewIfNeeded()
    const box = await target.boundingBox()
    if (!box) throw new Error(`nothing to point at: ${target}`)
    const from = this.at
    const to = { x: box.x + Math.min(box.width / 2, 120), y: box.y + box.height / 2 }
    for (let i = 1; i <= MOVE_FRAMES; i++) {
      const part = i / MOVE_FRAMES
      const eased = part * part * (3 - 2 * part)
      this.at = { x: from.x + (to.x - from.x) * eased, y: from.y + (to.y - from.y) * eased }
      await this.draw(false)
      await this.frame(45)
    }
  }

  /** The first picture, before anything is clicked. */
  async begin() {
    await this.settle()
    await this.draw(false)
    await this.note()
    await this.frame(700)
  }

  async click(target: Locator, hold = 800) {
    await this.moveTo(target)
    await this.draw(true)
    await this.frame(180)
    await target.click()
    await this.settle()
    await this.draw(false)
    await this.note()
    await this.frame(hold)
  }

  async type(target: Locator, text: string) {
    await this.click(target, 120)
    await target.fill("")
    const third = Math.ceil(text.length / 3)
    for (let end = third; end < text.length + third; end += third) {
      await target.fill(text.slice(0, end))
      await this.frame(140)
    }
    await this.frame(450)
  }

  async choose(box: Locator, option: string | RegExp) {
    await this.click(box, 500)
    await this.click(this.page.getByRole("option", { name: option }).first(), 500)
  }

  /** Keeps the screen as a picture of its own, with a frame around what the text talks about. */
  async still(target?: Locator) {
    await this.settle()
    if (target) await target.scrollIntoViewIfNeeded()
    await this.note()
    const box = await target?.boundingBox()
    await this.page.evaluate((box) => {
      document.getElementById("docs-pointer")?.remove()
      if (!box) return
      const mark = document.createElement("div")
      mark.id = "docs-mark"
      mark.style.cssText = `position:fixed;left:${box.x - 5}px;top:${box.y - 5}px;width:${box.width + 10}px;height:${box.height + 10}px;border:2.5px solid #1650d0;border-radius:14px;z-index:2147483647;pointer-events:none`
      document.documentElement.append(mark)
    }, box)
    this.stills.push(await this.page.screenshot({ animations: "disabled" }))
    await this.page.evaluate(() => document.getElementById("docs-mark")?.remove())
  }

  /** Words, places and icons of the screen: what a reader would see change, without the pixel noise. */
  private async note() {
    const seen = await this.page.evaluate(() =>
      [...document.querySelectorAll("h1,h2,h3,p,span,a,button,input,textarea,td,th,label,img,svg")]
        .map((element) => {
          const { x, y, width, height } = element.getBoundingClientRect()
          if (width === 0 || y > innerHeight || y + height < 0) return ""
          const words = [...element.childNodes].filter((node) => node.nodeType === 3)
          const text = words.map((node) => node.textContent).join("")
          const value = element instanceof HTMLInputElement ? element.value : ""
          const icon = element.tagName === "svg" ? element.getAttribute("class") : ""
          return [text, value, icon, ...[x, y, width, height].map((n) => Math.round(n / 4))].join(
            "|",
          )
        })
        .join("\n"),
    )
    // ids and gift card codes are new in every run
    this.notes.push(seen.replace(/\b(?:[a-z]{2,4}_)?[A-Z0-9][A-Z0-9-]{7,}\b/g, "*"))
  }

  /** The same screens give the same key, so an unchanged task keeps its files. */
  key(look: string): string {
    // The shop's own address has another port and secret in every run.
    const notes = this.notes.join("\n\n").replace(/http:\/\/127\.0\.0\.1:\S*/g, "")
    const text = `${look}\n\n${notes}`
    return createHash("sha256").update(text).digest("hex").slice(0, 16)
  }

  /** `<id>.webp` plays the task; `<id>-1.webp`… are the pictures. */
  write(dir: string, id: string) {
    mkdirSync(dir, { recursive: true })
    const work = mkdtempSync(join(tmpdir(), "openmers-film-"))
    try {
      const ffmpeg = (args: string[]) =>
        execFileSync("ffmpeg", ["-y", "-v", "error", ...args], { cwd: work, stdio: "pipe" })
      const lines: string[] = []
      for (const [i, { png, ms }] of this.frames.entries()) {
        writeFileSync(join(work, `${i}.png`), png)
        const seconds = (i === this.frames.length - 1 ? ms + 1500 : ms) / 1000
        lines.push(`file ${i}.png`, `duration ${seconds}`)
      }
      lines.push(`file ${this.frames.length - 1}.png`)
      writeFileSync(join(work, "list.txt"), lines.join("\n"))
      const film = ["-f", "concat", "-i", "list.txt", "-fps_mode", "vfr", "-c:v", "libwebp_anim"]
      ffmpeg([
        ...film,
        "-q:v",
        "70",
        "-compression_level",
        "5",
        "-loop",
        "0",
        join(dir, `${id}.webp`),
      ])
      for (const [i, png] of this.stills.entries()) {
        writeFileSync(join(work, "still.png"), png)
        ffmpeg([
          "-i",
          "still.png",
          "-c:v",
          "libwebp",
          "-q:v",
          "82",
          join(dir, `${id}-${i + 1}.webp`),
        ])
      }
    } finally {
      rmSync(work, { recursive: true, force: true })
    }
  }
}
