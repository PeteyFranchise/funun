// ─── readBuyerTheme — first test for this resolver (42.1-04, Task 2) ────
// Two-line function, never tested before. The arm that matters: an
// unexpected cookie value fails CLOSED to the default rather than being
// passed through — this.ts has no third theme name to fall through to,
// but a passed-through unexpected string would still be a silent
// behaviour nobody decided.

import { readBuyerTheme, BUYER_THEME_COOKIE } from './theme'

describe('readBuyerTheme', () => {
  it('defaults to light when the cookie is absent', () => {
    expect(readBuyerTheme(undefined)).toBe('light')
    expect(readBuyerTheme(null)).toBe('light')
  })

  it('honours an explicit dark value', () => {
    expect(readBuyerTheme('dark')).toBe('dark')
  })

  it('honours an explicit light value', () => {
    expect(readBuyerTheme('light')).toBe('light')
  })

  it('fails closed to the default (light) on any unexpected value, rather than passing it through', () => {
    expect(readBuyerTheme('DARK')).toBe('light')
    expect(readBuyerTheme('')).toBe('light')
    expect(readBuyerTheme('system')).toBe('light')
    expect(readBuyerTheme('<script>')).toBe('light')
  })

  it('the cookie name constant is a non-empty string, imported rather than retyped at call sites', () => {
    expect(typeof BUYER_THEME_COOKIE).toBe('string')
    expect(BUYER_THEME_COOKIE.length).toBeGreaterThan(0)
  })
})
