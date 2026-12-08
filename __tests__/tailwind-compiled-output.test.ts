// Compiled-output half of the 2026-12-08 Playbook Tailwind guard. See
// .planning/quick/20261208-restore-playbook-tailwind-compilation/PLAN.md
// Task 3b/4. A file being inside the content glob only proves Tailwind
// scanned it — this proves the specific classes it writes were actually
// emitted, using high-entropy selectors that no other scanned file is
// likely to also produce.

import {
  compileTailwindUtilities,
  cssClassSelector,
  missingSelectors,
  PLAYBOOK_CALLOUT_SELECTORS,
  REQUIRED_PLAYBOOK_SELECTORS,
} from '@/lib/tailwind-guard/compiled-selectors'
import tailwindConfig from '@/tailwind.config'

describe('cssClassSelector / missingSelectors', () => {
  it('escapes a utility token the way Tailwind escapes the emitted selector', () => {
    expect(cssClassSelector('min-w-[560px]')).toBe('.min-w-\\[560px\\]')
    expect(cssClassSelector('bg-[#60A5FA0F]')).toBe('.bg-\\[\\#60A5FA0F\\]')
  })

  it('FAILS (reports as missing) when given empty compiler output', () => {
    expect(missingSelectors('', REQUIRED_PLAYBOOK_SELECTORS)).toEqual([...REQUIRED_PLAYBOOK_SELECTORS])
  })

  it('FAILS when a required selector is absent from otherwise-real CSS', () => {
    const css = '.rounded-xl { border-radius: 0.75rem }'
    expect(missingSelectors(css, ['min-w-[560px]'])).toEqual(['min-w-[560px]'])
  })

  it('passes when the selector is present', () => {
    const css = '.min-w-\\[560px\\] { min-width: 560px }'
    expect(missingSelectors(css, ['min-w-[560px]'])).toEqual([])
  })
})

describe('compileTailwindUtilities — Tailwind compilation error surfaces, never silently', () => {
  it('rejects rather than returning empty CSS when the config is structurally invalid', async () => {
    // A content array containing a non-glob, non-string value is the kind
    // of malformed config Tailwind itself throws on — assert it propagates
    // instead of being swallowed into a false "pass".
    await expect(
      compileTailwindUtilities([{ not: 'a glob' } as unknown as string])
    ).rejects.toBeTruthy()
  })
})

describe('compiled Playbook selectors — real production config', () => {
  jest.setTimeout(30000)

  it('emits every required high-entropy selector', async () => {
    const css = await compileTailwindUtilities(tailwindConfig.content as string[])
    const missing = missingSelectors(css, REQUIRED_PLAYBOOK_SELECTORS)
    expect(missing).toEqual([])
  })

  it('emits each of the four callout colour rules distinctly', async () => {
    const css = await compileTailwindUtilities(tailwindConfig.content as string[])
    for (const callout of PLAYBOOK_CALLOUT_SELECTORS) {
      const missing = missingSelectors(css, [callout.bg, callout.border])
      expect({ callout: callout.label, missing }).toEqual({ callout: callout.label, missing: [] })
    }
  })

  it('FAILS the emitted-selector check when a config excludes the Playbook source', async () => {
    // Stronger than merely asserting the production config currently
    // passes: prove the check can fail by handing it a config that
    // deliberately cannot see components/playbook/markdown-components.tsx.
    const withoutPlaybook = (tailwindConfig.content as string[]).concat([
      '!./components/playbook/**/*.{ts,tsx}',
    ])
    const css = await compileTailwindUtilities(withoutPlaybook)
    const missing = missingSelectors(css, REQUIRED_PLAYBOOK_SELECTORS)
    expect(missing.length).toBeGreaterThan(0)
  })
})
