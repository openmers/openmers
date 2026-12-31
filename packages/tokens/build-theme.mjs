// tokens.json -> packages/ui/src/theme.css (Tailwind 4) and the token block of apps/docs/theme.css.
// No dependencies, Node only.
import { readFileSync, writeFileSync } from "node:fs"

const here = new URL(".", import.meta.url)
const tokens = JSON.parse(readFileSync(new URL("src/tokens.json", here), "utf8"))
const out = new URL("../ui/src/theme.css", here)

const vars = (obj, prefix = "") =>
  Object.entries(obj)
    .map(([name, value]) => `  --${prefix}${name}: ${value};`)
    .join("\n")

const colorNames = Object.keys(tokens.colors.light)
const colors = colorNames.map((name) => `  --color-${name}: var(--${name});`).join("\n")
const text = Object.entries(tokens.text)
  .map(
    ([name, size]) =>
      `  --text-${name}: ${size.fontSize};\n  --text-${name}--line-height: ${size.lineHeight};`,
  )
  .join("\n")

/** `data-open:` and friends: one name for the state Radix writes and for a plain data attribute. */
const states = [
  ["open", '[data-state="open"]'],
  ["closed", '[data-state="closed"]'],
  ["checked", '[data-state="checked"]'],
  ["unchecked", '[data-state="unchecked"]'],
  ["active", '[data-state="active"]'],
  ["horizontal", '[data-orientation="horizontal"]'],
  ["vertical", '[data-orientation="vertical"]'],
]
const variants = states
  .map(
    ([name, selector]) =>
      `@custom-variant data-${name} (&:where(${selector}, [data-${name}]:not([data-${name}="false"])));`,
  )
  .join("\n")

const css = `/* GENERATED, do not edit by hand. Source: packages/tokens/src/tokens.json, command: pnpm --filter @openmers/tokens build:theme */
@import "tw-animate-css";
@import "inter-ui/inter-variable.css";
@import "@fontsource-variable/noto-sans-arabic";

@custom-variant dark (&:where(.dark, .dark *, [data-mode="dark"], [data-mode="dark"] *));
${variants}

@theme inline {
${colors}

  --font-sans: ${tokens.fonts.sans};
  --font-mono: ${tokens.fonts.mono};

${text}

${vars(tokens.radius, "radius-")}

  --animate-shimmer: shimmer 1.6s linear infinite;
  --animate-dot: dot 0.85s linear infinite;
  --animate-float: float 4.6s ease-in-out infinite;
  --animate-blink: blink 5s infinite;
  --animate-glance: glance 10s ease-in-out infinite;
  --animate-ponder: glance 2.4s ease-in-out infinite;

  @keyframes shimmer {
    to {
      background-position: -200% 0;
    }
  }

  @keyframes float {
    50% {
      transform: translateY(-3px);
    }
  }
  @keyframes blink {
    0%,
    94%,
    100% {
      transform: scaleY(1);
    }
    97% {
      transform: scaleY(0.1);
    }
  }
  @keyframes glance {
    0%,
    18%,
    76%,
    100% {
      transform: translateX(0);
    }
    24%,
    44% {
      transform: translateX(-8px);
    }
    50%,
    70% {
      transform: translateX(8px);
    }
  }
  @keyframes dot {
    0%,
    40%,
    100% {
      opacity: 0.22;
    }

    12% {
      opacity: 1;
    }
  }
}

:root {
${vars(tokens.colors.light)}

${vars(tokens.root)}
}

.dark,
[data-mode="dark"] {
${vars(tokens.colors.dark)}

${vars(tokens.rootDark)}
}

@utility squircle {
  corner-shape: superellipse(1.333);
}

@utility no-scrollbar {
  scrollbar-width: none;

  &::-webkit-scrollbar {
    display: none;
  }
}

@layer base {
  * {
    border-color: var(--border);
  }

  body {
    background-color: var(--background);
    color: var(--foreground);
    font-size: 0.8125rem;
    line-height: 1.25rem;
    letter-spacing: -0.01em;
    font-feature-settings: "calt", "ss03", "cv02", "cv03", "cv04", "cv09";
    -webkit-font-smoothing: antialiased;
  }

  /* Icons render at 16px here; lucide defaults to 24px. An explicit size class (size-*) overrides this. */
  svg.lucide {
    width: 1rem;
    height: 1rem;
  }

  /* Thinner than lucide's own 2; an icon that sets its own width keeps it. */
  svg.lucide[stroke-width="2"] {
    stroke-width: 1.7;
  }

  button:not(:disabled),
  [role="button"]:not(:disabled) {
    cursor: pointer;
  }
}
`

writeFileSync(out, css)

// The docs site has its own framework and lockfile, so it gets the values instead of the package.
const docs = new URL("../../apps/docs/theme.css", here)
const [start, end] = ["/* tokens:start */", "/* tokens:end */"]
const page = readFileSync(docs, "utf8")
if (!page.includes(start) || !page.includes(end))
  throw new Error("apps/docs/theme.css: no token block")
const block = `${start}
:root {
${vars(tokens.colors.light)}

${vars(tokens.root)}
}

:root[data-theme="dark"] {
${vars(tokens.colors.dark)}

${vars(tokens.rootDark)}
}
${end}`
writeFileSync(
  docs,
  page.slice(0, page.indexOf(start)) + block + page.slice(page.indexOf(end) + end.length),
)
console.log(`theme.css written: ${colorNames.length} colours`)
