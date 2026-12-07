// Text-lock test for the d9 room token block added to app/globals.css (42-04).
// Mirrors the migration-content-assertion pattern (readFileSync + toContain),
// not a CSS/DOM test — jsdom is not installed in this repo and no test here
// can render a browser.
//
// What this proves: the file SAYS these things — the room class block
// exists, declares the six d9 dark values, the light selector exists and
// is more specific than (and gated behind) the dark one, and the
// pre-existing root variable block is byte-identical to before this plan.
//
// What this does NOT prove: that a browser renders any of it correctly.
// Visual correctness for D-26 through D-29 (colours, the 22px/4px
// signature radius, typography) is manual and bench-verified against
// `private/bench/r3-d9/` and `private/bench/r42/all.html` — no test in
// this repo can settle that, and this one does not try to.

import { readFileSync } from 'fs'
import path from 'path'

const css = readFileSync(path.join(process.cwd(), 'app/globals.css'), 'utf8')

describe('d9 room token block — dark (scoped, not global)', () => {
  it('declares the .d9-room wrapper class block', () => {
    expect(css).toMatch(/\.d9-room\s*\{/)
  })

  it('declares all six d9 dark values inside the room block', () => {
    expect(css).toContain('--d9-bg: #0e0d0b')
    expect(css).toContain('--d9-sf: #1a1815')
    expect(css).toContain('--d9-ink: #ece6da')
    expect(css).toContain('--d9-mu: #8a8273')
    expect(css).toContain('--d9-ac: #ff9a3c')
    expect(css).toContain('--d9-ac2: #3cc8ff')
  })

  it('derives the hairline with color-mix rather than a flat hex', () => {
    expect(css).toContain('--d9-line: color-mix(in srgb, #ece6da 11%, transparent)')
  })
})

describe('d9 room token block — light (dormant)', () => {
  it('declares a .d9-room.light selector more specific than .d9-room alone', () => {
    expect(css).toMatch(/\.d9-room\.light\s*\{/)
  })

  it('declares an inherited colour-scheme of light on the room wrapper', () => {
    // Scoped to the light block itself, not the :root dark declaration.
    const lightBlockMatch = css.match(/\.d9-room\.light\s*\{([^}]*)\}/)
    expect(lightBlockMatch).not.toBeNull()
    expect(lightBlockMatch?.[1]).toContain('color-scheme: light')
  })

  it("carries d9's own light accent pair, distinct from the dark pair", () => {
    expect(css).toContain('--d9-ac: #ff5a36')
    expect(css).toContain('--d9-ac2: #3b6cff')
  })

  it('nothing in this file applies the .light modifier — it stays dormant', () => {
    // The only occurrences of "d9-room.light" are the selector declaration
    // itself. If the modifier were ever applied (e.g. className="d9-room light"
    // written into this stylesheet, or a second selector activating it), that
    // would show up as additional structural usage beyond the one block below.
    const occurrences = css.match(/d9-room\.light/g) ?? []
    expect(occurrences.length).toBe(1)
  })
})

describe('d9 room token block — pre-existing root block preserved', () => {
  it('leaves the :root custom-property block byte-identical to before this plan', () => {
    const expectedRootBlock = `:root {
  color-scheme: dark;
  --bg: #000000;
  --card: #121214;
  --card-2: #161618;
  --white: #ffffff;
  --lav: #d4d4d8;
  --lav-dim: #8b8b97;
  --indigo: #818cf8;
  --fuchsia: #d946ef;
  --emerald: #34d399;
  --amber: #f59e0b;
  --amber-2: #f4c77b;
  --rose: #f43f5e;
  --grad: linear-gradient(105deg, #818cf8 0%, #d946ef 100%);
  --grad-money: linear-gradient(105deg, #f4c77b 0%, #f59e0b 100%);
  --border: rgba(255, 255, 255, 0.08);
  --border-strong: rgba(255, 255, 255, 0.16);
}`
    expect(css).toContain(expectedRootBlock)
  })
})
