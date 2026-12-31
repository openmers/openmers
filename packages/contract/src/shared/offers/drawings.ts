/** Small drawings behind the text of a banner or a pop-up, as paths in a box of 24. */
export const DECOR_SHAPES = {
  snow: "M12 2v20M3.3 7l17.4 10M20.7 7 3.3 17M9 4l3 2.5L15 4M9 20l3-2.5 3 2.5",
  sparkles: "M12 2c1 6 4 9 10 10-6 1-9 4-10 10-1-6-4-9-10-10 6-1 9-4 10-10z",
  hearts: "M12 21S3 15 3 8.5A4.8 4.8 0 0 1 12 6a4.8 4.8 0 0 1 9 2.5C21 15 12 21 12 21z",
  stars: "m12 2 3 6.5 7 .8-5.2 4.7 1.5 7L12 17.5 5.7 21l1.5-7L2 9.3l7-.8z",
  leaves: "M4 20C3 10 9 3 21 3c0 12-7 18-17 17zM4 20 14 10",
  confetti: "M7 3h5v11H7zM15 11h4v9h-4z",
} as const

const TOPS = [20, 62, 8, 48, 74, 14, 66, 10, 56, 24, 70, 12, 50]

/** Where they stand, always the same: percent from the side and from the top. */
export const DECOR_SPOTS = [2, 9, 15, 23, 31, 40, 52, 61, 69, 77, 84, 91, 97].map((x, index) => ({
  x: `${x}%`,
  y: `${TOPS[index]}%`,
  size: 10 + (index % 3) * 4,
  turn: index * 37,
}))

const rim = (degrees: number) => {
  const radians = ((degrees - 90) * Math.PI) / 180
  return `${(100 + 90 * Math.cos(radians)).toFixed(2)} ${(100 + 90 * Math.sin(radians)).toFixed(2)}`
}

/** One of `count` slices of a wheel in a box of 200, from the top on. */
export function slicePath(index: number, count: number): string {
  const angle = 360 / count
  if (count === 1) return "M100 10A90 90 0 1 1 99.99 10Z"
  return `M100 100L${rim(index * angle)}A90 90 0 ${angle > 180 ? 1 : 0} 1 ${rim((index + 1) * angle)}Z`
}
