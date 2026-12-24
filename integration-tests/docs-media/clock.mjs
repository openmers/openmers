// Loaded into the demo shop's server: it lives on one fixed day, so pictures do not change with the date.
const real = Date
const offset = real.parse("2026-12-14T09:00:00Z") - real.now()
globalThis.Date = class extends real {
  constructor(...args) {
    if (args.length === 0) super(real.now() + offset)
    else super(...args)
  }
  static now() {
    return real.now() + offset
  }
}
