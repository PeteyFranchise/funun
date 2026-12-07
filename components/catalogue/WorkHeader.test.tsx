import { readFileSync } from 'fs'
import { join } from 'path'
import { renderToStaticMarkup } from 'react-dom/server'
import { WorkHeader } from './WorkHeader'

// No jsdom in this repo (testEnvironment: 'node') — asserted as static
// markup, same treatment as ComposerCard.test.tsx / GuidingLine.test.tsx.

const baseProps = {
  workId: 'work-1',
  title: 'Midnight',
  ownerHandle: 'peterzora',
  contributorNames: ['Ben Cooke'],
  splitsStatus: 'draft',
  canEdit: true,
}

describe('WorkHeader', () => {
  it('renders the title as an input carrying the current value', () => {
    const markup = renderToStaticMarkup(
      <WorkHeader
        {...baseProps}
        vocalState="primary"
        primaryPerformerLabel="peterzora"
      />
    )
    expect(markup).toContain('aria-label="Song title"')
    expect(markup).toContain('value="Midnight"')
  })

  it('renders the splits chip as a state word with no percent character next to a name', () => {
    const markup = renderToStaticMarkup(
      <WorkHeader {...baseProps} vocalState="primary" primaryPerformerLabel="peterzora" />
    )
    expect(markup).toContain('Splits: draft')
    expect(markup).not.toContain('%')
  })

  it('renders the contributor and owner chips as plain names — never a number beside one', () => {
    const markup = renderToStaticMarkup(
      <WorkHeader {...baseProps} vocalState="primary" primaryPerformerLabel="peterzora" />
    )
    expect(markup).toContain('@peterzora')
    expect(markup).toContain('Ben Cooke')
    expect(markup).not.toMatch(/Ben Cooke[^<]*\d/)
  })

  it('renders the primary state with the coverage line and the resolved performer', () => {
    const markup = renderToStaticMarkup(
      <WorkHeader {...baseProps} vocalState="primary" primaryPerformerLabel="peterzora" />
    )
    expect(markup).toContain('primary performer: @peterzora')
    expect(markup).toContain('every section, unless you tag someone else')
  })

  it('renders the varies state distinctly, without the coverage line', () => {
    const markup = renderToStaticMarkup(
      <WorkHeader {...baseProps} vocalState="varies" primaryPerformerLabel={null} />
    )
    expect(markup).toContain('Varies')
    expect(markup).toContain('per-block')
    expect(markup).not.toContain('every section, unless you tag someone else')
  })

  it('renders the instrumental state distinctly and states what it causes, without the coverage line', () => {
    const markup = renderToStaticMarkup(
      <WorkHeader {...baseProps} vocalState="instrumental" primaryPerformerLabel={null} />
    )
    expect(markup).toContain('Instrumental — no vocals')
    expect(markup).toContain('Crate vocal check')
    expect(markup).not.toContain('every section, unless you tag someone else')
  })

  it('each of the three vocal states renders its own distinct affordance', () => {
    const primary = renderToStaticMarkup(
      <WorkHeader {...baseProps} vocalState="primary" primaryPerformerLabel="peterzora" />
    )
    const varies = renderToStaticMarkup(
      <WorkHeader {...baseProps} vocalState="varies" primaryPerformerLabel={null} />
    )
    const instrumental = renderToStaticMarkup(
      <WorkHeader {...baseProps} vocalState="instrumental" primaryPerformerLabel={null} />
    )
    expect(primary).not.toBe(varies)
    expect(varies).not.toBe(instrumental)
    expect(primary).not.toBe(instrumental)
  })

  it('collapses the LearnWhy guardrail content on first paint', () => {
    const markup = renderToStaticMarkup(
      <WorkHeader {...baseProps} vocalState="primary" primaryPerformerLabel="peterzora" />
    )
    expect(markup).toContain('Why does the default work this way?')
    expect(markup).not.toContain('a plan, not a credit')
    expect(markup).not.toContain('hide behind the default')
  })

  it('disables the title input and vocal control when the viewer cannot edit', () => {
    const markup = renderToStaticMarkup(
      <WorkHeader {...baseProps} canEdit={false} vocalState="primary" primaryPerformerLabel="peterzora" />
    )
    expect(markup).toContain('disabled=""')
  })

  it('contains no raw hex colour', () => {
    const markup = renderToStaticMarkup(
      <WorkHeader {...baseProps} vocalState="primary" primaryPerformerLabel="peterzora" />
    )
    expect(markup).not.toMatch(/#[0-9a-fA-F]{3,8}\b/)
  })

  it('renders the "Unreleased work" label as an inline pill, not a stacked eyebrow', () => {
    const markup = renderToStaticMarkup(
      <WorkHeader {...baseProps} vocalState="primary" primaryPerformerLabel="peterzora" />
    )
    expect(markup).toContain('Unreleased work')
    expect(markup).not.toMatch(/brandindigo/)
  })

  it('renders the splits chip in a neutral tone, not a retired money token or a raw amber class', () => {
    const markup = renderToStaticMarkup(
      <WorkHeader {...baseProps} vocalState="primary" primaryPerformerLabel="peterzora" />
    )
    expect(markup).toContain('Splits: draft')
    expect(markup).not.toMatch(/\bmoney\b/)
    expect(markup).not.toMatch(/amber-/)
  })

  it('renders the owner and contributor identity chips in the people accent (d9ac2)', () => {
    const markup = renderToStaticMarkup(
      <WorkHeader {...baseProps} vocalState="primary" primaryPerformerLabel="peterzora" />
    )
    expect(markup).toMatch(/text-d9ac2/)
  })

  it('contains none of the pre-d9 tokens this re-skin retires', () => {
    // Source-level grep (matches the plan's own done criterion), not the
    // rendered markup — WorkHeader mounts the shared LearnWhy component,
    // which is out of this plan's scope and still carries its own
    // pre-d9 classes legitimately.
    const source = readFileSync(join(__dirname, 'WorkHeader.tsx'), 'utf8')
    expect(source).not.toMatch(/brandindigo|brandfuchsia|lavdim|bg-card|text-lav\b|border-hair\b|bg-grad|var\(--grad/)
  })

  it('contains no retired-lavender literal', () => {
    const markup = renderToStaticMarkup(
      <WorkHeader {...baseProps} vocalState="primary" primaryPerformerLabel="peterzora" />
    )
    expect(markup).not.toMatch(/rgba\(199,\s*203,\s*247/)
  })

  it('keeps the right-hand slot reserved and empty', () => {
    const markup = renderToStaticMarkup(
      <WorkHeader {...baseProps} vocalState="primary" primaryPerformerLabel="peterzora" />
    )
    expect(markup).toContain('aria-hidden="true"')
    expect(markup).not.toContain('Lead vocal set')
  })

  // ─── 42-SPLIT-READ-FIX — the null living-draft read ──────────────────
  // page.tsx now passes the literal string "No open draft" (never "none")
  // for every status outside LIVING_DRAFT_STATUSES, including when there is
  // no sheet at all. WorkHeader itself renders `splitsStatus` as an opaque
  // word (doctrine: no local branching per value — see this component's own
  // doc comment above) — these two tests pin the CONTRACT on both sides of
  // that boundary: the raw string this component is handed, and the fact
  // that it never substitutes "none" on its own.
  it('renders "No open draft" verbatim when the caller passes it, never "none"', () => {
    const markup = renderToStaticMarkup(
      <WorkHeader
        {...baseProps}
        splitsStatus="No open draft"
        vocalState="primary"
        primaryPerformerLabel="peterzora"
      />
    )
    expect(markup).toContain('Splits: No open draft')
    expect(markup).not.toContain('Splits: none')
  })

  it('still renders a real living-draft status verbatim — "No open draft" only replaces the null case, not every status', () => {
    const draft = renderToStaticMarkup(
      <WorkHeader {...baseProps} splitsStatus="draft" vocalState="primary" primaryPerformerLabel="peterzora" />
    )
    const countered = renderToStaticMarkup(
      <WorkHeader
        {...baseProps}
        splitsStatus="countered"
        vocalState="primary"
        primaryPerformerLabel="peterzora"
      />
    )
    expect(draft).toContain('Splits: draft')
    expect(countered).toContain('Splits: countered')
    expect(draft).not.toContain('No open draft')
    expect(countered).not.toContain('No open draft')
  })
})
