import { turnTo } from "./popupRules"

const still = () => matchMedia("(prefers-reduced-motion: reduce)").matches

/** Turns the wheel to the slice the shop drew, and comes back once it rests. */
export async function spin(root: HTMLElement, slice: number): Promise<void> {
  const wheel = root.querySelector<SVGElement>("[data-wheel]")
  if (!wheel) return
  wheel.style.transform = `rotate(${turnTo(slice, Number(wheel.dataset.angle))}deg)`
  await new Promise((resolve) => setTimeout(resolve, still() ? 0 : 4300))
}

/** Covers the code with a layer that a finger or the mouse rubs away. */
export function scratch(root: HTMLElement): void {
  const canvas = root.querySelector<HTMLCanvasElement>("[data-scratch]")
  const paint = canvas?.getContext("2d")
  if (!canvas || !paint || canvas.dataset.scratch) return
  canvas.dataset.scratch = "on"
  const button = root.querySelector<HTMLElement>("[data-reveal]")
  const reveal = () => {
    canvas.remove()
    button?.remove()
  }
  const { width, height } = canvas.getBoundingClientRect()
  canvas.width = width
  canvas.height = height
  // the accent, worked out: a canvas cannot read a theme's variable
  paint.fillStyle = getComputedStyle(root.querySelector("a[data-used]") ?? root).backgroundColor
  paint.fillRect(0, 0, width, height)
  paint.globalCompositeOperation = "destination-out"
  let rubbed = 0
  canvas.addEventListener("pointermove", ({ offsetX, offsetY, buttons, pointerType }) => {
    if (buttons === 0 && pointerType === "mouse") return
    paint.beginPath()
    paint.arc(offsetX, offsetY, 18, 0, 2 * Math.PI)
    paint.fill()
    rubbed += 1
    if (rubbed > 45) reveal()
  })
  button?.addEventListener("click", reveal)
}
