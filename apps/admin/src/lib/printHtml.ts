import { m } from "../paraglide/messages.js"

let lastFrame: HTMLIFrameElement | undefined

const FRAME_CLASS = "fixed bottom-0 end-0 h-0 w-0 border-0"

/**
 * Prints a standalone HTML document through a hidden sandboxed iframe. The frame allows same-origin
 * so `contentWindow.print()` can be called and modals so the print dialog may open; scripts stay off.
 * No popup window, and it works when the admin itself runs inside an iframe.
 * The browser may open the dialog only after `onload` returns, so the frame stays until the next print.
 */
export function printHtml(html: string): void {
  lastFrame?.remove()
  const frame = document.createElement("iframe")
  frame.setAttribute("sandbox", "allow-same-origin allow-modals")
  frame.setAttribute("aria-hidden", "true")
  frame.className = FRAME_CLASS
  frame.srcdoc = html
  frame.onload = () => {
    frame.contentWindow?.focus()
    frame.contentWindow?.print()
  }
  lastFrame = frame
  document.body.appendChild(frame)
}
