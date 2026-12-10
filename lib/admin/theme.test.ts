// ─── readAdminTheme — first test for this resolver (42.1-04, Task 2) ────
// Mirrors lib/buyers/theme.test.ts's shape exactly; DARK is the default
// here, the opposite of the buyer resolver, which is the point of each
// having its own cookie and its own fail-closed default (T-25-13).

import { readAdminTheme, ADMIN_THEME_COOKIE } from './theme'

describe('readAdminTheme', () => {
  it('defaults to dark when the cookie is absent', () => {
    expect(readAdminTheme(undefined)).toBe('dark')
    expect(readAdminTheme(null)).toBe('dark')
  })

  it('honours an explicit light value', () => {
    expect(readAdminTheme('light')).toBe('light')
  })

  it('honours an explicit dark value', () => {
    expect(readAdminTheme('dark')).toBe('dark')
  })

  it('fails closed to the default (dark) on any unexpected value, rather than passing it through', () => {
    expect(readAdminTheme('LIGHT')).toBe('dark')
    expect(readAdminTheme('')).toBe('dark')
    expect(readAdminTheme('system')).toBe('dark')
    expect(readAdminTheme('<script>')).toBe('dark')
  })

  it('the cookie name constant is a non-empty string, and is distinct from the buyer cookie name', () => {
    expect(typeof ADMIN_THEME_COOKIE).toBe('string')
    expect(ADMIN_THEME_COOKIE.length).toBeGreaterThan(0)
    expect(ADMIN_THEME_COOKIE).not.toBe('fnbl_theme')
  })
})
