// ─── d9 class colour resolution (42.1-03) ────────────────────────────────
// WHAT THIS MODULE PROVES: for a given census class and a given compiled
// stylesheet, the resolved channel tuple that class's colour value
// expression computes to. This is the half of 42.1-03's census work that
// resolves a COMPUTED STYLE, so per the plan's AMENDED banner it is NEVER
// imported by a Jest test file — Jest's CJS loader cannot load jsdom
// (`lib/tailwind-guard/computed-style.ts` is unloadable there; see the
// AMENDED banner and `CODEX-RESPONSE-261208-harness-blocker.md`). This
// module is imported only by `scripts/generate-d9-baseline.ts` and
// `scripts/verify-token-contract.ts`, both standalone Node programs run
// outside Jest.
//
// MECHANIC (not inferable, stated per the plan's interface_context): jsdom
// resolves `background-color`, `color` and the `border-*-color` family
// reliably. `accent-color` and `text-decoration-color` it may return as an
// empty string, and `ring-*` utilities declare into the Tailwind custom
// property `--tw-ring-color` rather than any resolvable CSS colour
// property at all. An empty computed value would satisfy almost any
// equality assertion vacuously. So this module never queries the
// utility's OWN declared property — it lifts the colour VALUE EXPRESSION
// verbatim from the real compiled rule, then evaluates that exact
// expression string through ONE property jsdom certainly computes
// (`background-color`, on a synthetic wrapper rule). The value itself is
// never retyped; only the wrapper rule is hand-written.

import { normalizeColor, createStyleDocument, computedProperty } from './computed-style'
import { type ColourTuple, parseColourTuple, tuplesEqual, extractColourExpression } from './d9-colour-expression'

export type { ColourTuple }
export { parseColourTuple, tuplesEqual, extractColourExpression }

/**
 * Evaluates a colour value expression lifted verbatim from a compiled rule
 * against a FULL stylesheet (so its `var()` references resolve against
 * that stylesheet's real `:root` declarations), through the one property
 * jsdom certainly computes. `fullCssForVars` must be the stylesheet whose
 * cascade the expression is meant to resolve against — the real compiled
 * artifact for every arm in this plan.
 */
export function resolveColourExpression(fullCssForVars: string, expression: string): string {
  const wrapperCss = `${fullCssForVars}\n.d9-colour-resolve-wrapper{background-color: ${expression};}`
  const window = createStyleDocument(wrapperCss, '<div class="d9-colour-resolve-wrapper" id="w"></div>')
  const raw = computedProperty(window, '#w', 'backgroundColor')
  return normalizeColor(raw)
}

export type ResolvedCensusEntry = {
  className: string
  declaredExpression: string | null
  computed: string | null
  tuple: ColourTuple | null
}

/**
 * Resolves every census class against `compiledCss` (the stylesheet whose
 * rules supply the colour EXPRESSION for each class) and `cascadeCss` (the
 * stylesheet whose `:root` supplies the VARIABLES that expression resolves
 * against). The two are the same string in the ordinary case; they differ
 * only for a must-fail arm that compiles the class rules against one
 * config while evaluating against a `:root`-stripped cascade.
 */
export function resolveCensusColours(
  classNames: readonly string[],
  compiledCss: string,
  cascadeCss: string = compiledCss
): ResolvedCensusEntry[] {
  return classNames.map(className => {
    const declaredExpression = extractColourExpression(compiledCss, className)
    if (declaredExpression === null) {
      return { className, declaredExpression: null, computed: null, tuple: null }
    }
    const computed = resolveColourExpression(cascadeCss, declaredExpression)
    return { className, declaredExpression, computed, tuple: parseColourTuple(computed) }
  })
}
