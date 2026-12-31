// ─── Surface closure gate (42.2-04) ─────────────────────────────────────
//
// WHAT THIS PROVES, as the ruling's own formula:
//
//   reachable_modules(surface) ∩ legacy_palette_consumers = ∅
//
// HISTORICAL (42.2 D-14, retired 2026-12-19 by 42.3-04b): this formula
// carried a second conjunct — "every reachable compatibility consumer
// resolves to its declared canonical target under the surface policy" —
// enforced by a membership arm in `buildSurfaceClosureReport` keyed to a
// named bridging inventory. That seam no longer exists in any form. Its
// reintroduction guard is now the repository-wide deletion gate in
// `lib/tailwind-guard/compat-retirement.ts`, which is broader: it scans
// every tracked file under app/, components/, lib/, scripts/ and
// tailwind.config.ts rather than only this surface's reachable set.
//
// The entry point is a marked JSX ELEMENT, not a module. D-3 forbids
// excluding the entry module's sibling layout component by filename —
// "a filename exception would encode an implementation accident rather
// than the owned surface" — so this gate locates the one element carrying
// the canonical policy class (`.fnart-canon`) inside the entry module's
// JSX, and walks the REAL import graph rooted at the imports whose only
// reference is a JSX tag rendered OUTSIDE that element's span. The sibling
// layout component falls outside because the gate can SEE it is a sibling,
// never because its filename is excluded anywhere below — assert that for
// yourself: this file's own source names no excluded component by
// filename anywhere in its logic (see `collectBoundaryIncludedBindings`'s
// header for the structural rule that does the excluding).
//
// TWO WALKS, two different root sets, two different numbers, both named:
//   - `reachableFromModule`  — walks from EVERY top-level static import of
//     the entry module (the whole route file's own import graph), PLUS the
//     entry module itself.
//   - `reachableFromBoundary` — walks from every top-level import EXCEPT
//     those whose only reference is a JSX tag rendered outside the marked
//     element's span, PLUS the entry module itself.
// Measured in this checkout: 101 and 100. The only import present in the
// module walk and absent from the boundary walk is the sibling layout
// component mentioned above — a zero-import leaf, so no further nodes hide
// behind it.
//
// SEARCH SPACE: `git ls-files` only, per the gate_design's own instruction.
// `.claude/worktrees/` is a second, UNTRACKED checkout of this repository
// (`.git/info/exclude:12`) and must never enter any count this module
// produces.

import { existsSync, readFileSync, statSync } from 'node:fs'
import { execSync } from 'node:child_process'
import path from 'node:path'
import * as ts from 'typescript'
import { VARIANT_CHAIN, MODIFIER_GROUP } from './d9-census'
import { PAINT_PREFIX_GROUP } from './paint-prefixes'

// ─── The eleven-key legacy vocabulary — ONE constant, read by the gate,
// the tests and the report (interface_context's explicit instruction: a
// second copy is how a vocabulary goes stale; CONTEXT.md records a 65%
// undercount from exactly that mistake). ─────────────────────────────────
export const LEGACY_VOCABULARY = [
  'brandfuchsia',
  'brandindigo',
  'card2', // longer-first: card2 before card, hairstrong before hair, lavdim before lav
  'card',
  'hairstrong',
  'hair',
  'ink',
  'lavdim',
  'lav',
  'money2',
  'money',
] as const
export type LegacyToken = (typeof LEGACY_VOCABULARY)[number]

// Utility prefixes a legacy key can follow: `PAINT_PREFIX_GROUP`, the ONE
// enumeration in `./paint-prefixes`, shared with V2's canonical-paint
// scanner.
//
// HISTORICAL (42.1 → 42.4-02): this was a module-private seven-prefix
// group, `(?:bg|text|border|outline|accent|decoration|ring)`. That was a
// PREDICATE BUG, not a narrower vocabulary — the eleven keys were
// invisible to every V1 gate whenever they appeared as a gradient stop, a
// placeholder, a stroke, a divide, a ring offset or a directional border
// side. 26 real usages in the artist union sat in exactly those positions
// and no gate had ever seen one. Widened by 42.4-03, with
// `LEGACY_VOCABULARY` deliberately unchanged; see `./paint-prefixes` for
// the full account, and `scripts/verify-v1-artist-census.ts` for the
// narrow-matcher figures this moved and by how much.
//
// THE VOCABULARY IS NOT THE PREFIX SET. Adding a key to
// `LEGACY_VOCABULARY` changes what "legacy" MEANS and is forbidden;
// recognising an existing key in a position Tailwind actually paints in is
// the predicate doing what its name says.

function legacyTokenAlternation(): string {
  return [...LEGACY_VOCABULARY].sort((a, b) => b.length - a.length).join('|')
}

function buildLegacyRegex(): RegExp {
  return new RegExp(
    `(?<![\\w:-])${VARIANT_CHAIN}${PAINT_PREFIX_GROUP}-(?:${legacyTokenAlternation()})${MODIFIER_GROUP}(?![\\w])`,
    'g'
  )
}

/** Extracts the bare legacy token name a matched class carries, e.g.
 * `border-hairstrong/20` -> `hairstrong`. */
function tokenFromMatch(rawMatch: string): LegacyToken {
  const withoutVariants = rawMatch.replace(new RegExp(`^${VARIANT_CHAIN}`), '')
  const withoutPrefix = withoutVariants.replace(new RegExp(`^${PAINT_PREFIX_GROUP}-`), '')
  const withoutModifier = withoutPrefix.replace(/\/.*$/, '')
  return withoutModifier as LegacyToken
}

// ─── Position-preserving comment blanking ───────────────────────────────

/**
 * Which grammar's comments to blank. `.css` has `/* *\/` and NOTHING else
 * — `//` is not a CSS comment and occurs for real inside
 * `url(https://…)`. TypeScript and JavaScript share one grammar here, but
 * the parse mode still matters: `.tsx`/`.jsx` must be parsed as JSX or the
 * tree is wrong, and a `.ts` file must not be, so the two are separate.
 */
export type CommentLanguage = 'ts' | 'tsx' | 'css'

/** The language for a file path. `.css` → `css`; `.tsx`/`.jsx` → `tsx`;
 * everything else (`.ts`, `.js`, `.mjs`, `.cjs`) → `ts`. Callers that hold
 * a path should pass `languageForPath(path)` rather than relying on the
 * default — the default exists for the handful of call sites that scan a
 * known-TSX string with no path in hand. */
export function languageForPath(filePath: string): CommentLanguage {
  const lower = filePath.toLowerCase()
  if (lower.endsWith('.css')) return 'css'
  if (lower.endsWith('.tsx') || lower.endsWith('.jsx')) return 'tsx'
  return 'ts'
}

type CommentSpan = { pos: number; end: number }

/**
 * Comment ranges in TS/TSX/JS, obtained from the real parser.
 *
 * HOW, and why this shape: comments are TRIVIA, so every comment in a
 * well-formed file lives in the GAP between two consecutive leaf tokens
 * (the gap before the first token, and the one before `EndOfFileToken`,
 * included). Walking the token leaves and asking
 * `ts.getLeadingCommentRanges` at each gap's start therefore enumerates
 * every comment and NOTHING ELSE. A regex cannot do this, because `//`
 * inside a regex literal, a string, a template span or JSX text is not a
 * comment and the regex has no way to know.
 *
 * JSX text is the case that makes the gap formulation necessary rather
 * than merely tidy. `<div>// not a comment</div>` parses to a `JsxText`
 * token whose own `getStart` stops AT the comment-looking text (TS's
 * `getTokenPosOfNode` passes `stopAtComments: true` for `JsxText`), so the
 * gap before it is empty and the text is inside a token, where it belongs.
 * Asking for leading comment ranges at each node's full start instead
 * would have reported it as a comment and blanked the rest of the line.
 */
function typeScriptCommentSpans(source: string, language: 'ts' | 'tsx'): CommentSpan[] {
  const sourceFile = ts.createSourceFile(
    language === 'tsx' ? '__blank__.tsx' : '__blank__.ts',
    source,
    ts.ScriptTarget.Latest,
    /* setParentNodes */ true,
    language === 'tsx' ? ts.ScriptKind.TSX : ts.ScriptKind.TS
  )

  const spans: CommentSpan[] = []
  let cursor = 0

  const consumeGapBefore = (tokenStart: number): void => {
    if (tokenStart <= cursor) return
    // BOTH halves are required, and neither alone is sufficient.
    // `getTrailingCommentRanges` returns comments on the SAME LINE as
    // `cursor` and stops at the first line break;
    // `getLeadingCommentRanges` only starts collecting AFTER a line break
    // (TS's `iterateCommentRanges` sets `collecting = trailing` and flips
    // it to true on a newline, so a same-line `// …` is invisible to the
    // leading form unless `pos === 0`). Using the leading form alone
    // silently missed every end-of-line comment, every `{/* … */}` JSX
    // comment and every single-line trailing block comment — caught by the
    // fixtures in `__tests__/comment-blanking-position-contract.test.ts`
    // rather than shipped.
    const ranges = [
      ...(ts.getTrailingCommentRanges(source, cursor) ?? []),
      ...(ts.getLeadingCommentRanges(source, cursor) ?? []),
    ]
    for (const range of ranges) {
      if (range.pos >= cursor && range.end <= tokenStart) spans.push({ pos: range.pos, end: range.end })
    }
  }

  const walk = (node: ts.Node): void => {
    // JSDoc nodes are PARSED NODES whose text is comment text. `getChildren`
    // yields them, so descending into them would advance the cursor past a
    // `/** … */` block and leave it unblanked. Skipping the subtree leaves
    // that text in the gap, where `consumeGapBefore` recognises it as the
    // comment it is.
    if (node.kind >= ts.SyntaxKind.FirstJSDocNode && node.kind <= ts.SyntaxKind.LastJSDocNode) return

    const children = node.getChildren(sourceFile)
    if (children.length === 0) {
      consumeGapBefore(node.getStart(sourceFile, /* includeJsDocComment */ false))
      cursor = Math.max(cursor, node.getEnd())
      return
    }
    for (const child of children) walk(child)
  }

  walk(sourceFile)
  // A trailing comment after the last real token sits in the gap before
  // `EndOfFileToken`, which `walk` already visits as a leaf. The guard
  // below is for a file that is nothing but a comment, where the parser
  // can place EOF's start at the file end without a preceding leaf.
  consumeGapBefore(source.length)
  return spans
}

/**
 * Comment ranges in CSS: `/* *\/` and nothing else, with string literals
 * respected so `content: "/*"` is not read as a comment opener and
 * `url(https://…)` is not read as a comment at all.
 *
 * Deliberately a hand-written character scan rather than a PostCSS
 * dependency: the whole contract is offsets, and a scan is the shortest
 * thing that can be read and verified end to end. An unterminated `/*`
 * blanks to end of file, which is what a CSS parser does with it too.
 */
function cssCommentSpans(source: string): CommentSpan[] {
  const spans: CommentSpan[] = []
  let i = 0
  while (i < source.length) {
    const ch = source[i]
    if (ch === '"' || ch === "'") {
      const quote = ch
      i += 1
      while (i < source.length) {
        if (source[i] === '\\') {
          i += 2
          continue
        }
        if (source[i] === quote || source[i] === '\n') {
          i += 1
          break
        }
        i += 1
      }
      continue
    }
    if (ch === '/' && source[i + 1] === '*') {
      const close = source.indexOf('*/', i + 2)
      const end = close === -1 ? source.length : close + 2
      spans.push({ pos: i, end })
      i = end
      continue
    }
    i += 1
  }
  return spans
}

/**
 * Blanks comment TEXT with spaces (newlines preserved) rather than
 * removing it — deliberately NOT `lib/source-text/strip-comments.ts`. That
 * helper REMOVES comment text, which shifts every subsequent line number
 * and character offset; this gate needs file:line accuracy in every
 * emitted violation, and needs the marked element's character span to stay
 * valid against the scanned text. A distinct function for a distinct
 * requirement — not a reintroduction of the thrice-repeated "read a
 * comment as code" defect D-11 fixed, because this one still refuses to
 * let comment TEXT satisfy a class match; it only differs in HOW it
 * refuses (blank, not delete).
 *
 * THE CONTRACT, asserted by regression fixtures rather than described:
 * the returned string has the SAME LENGTH as the input, and every
 * character outside a real comment is at its original offset and
 * unchanged. Only comment interiors become spaces, and newlines inside
 * comments survive so line numbers never move.
 *
 * HISTORICAL DEFECT, repaired 2026-12-28 by 42.4-03. This function used
 * two regexes, the second of which blanked from `//` to end of line. In a
 * JavaScript regex literal `//` is not a comment:
 *
 *     in : const re = /^https?:\/\//i; const c = "border-white/15"
 *     out: const re = /^https?:\/\                      <- rest destroyed
 *
 * On a long single-line JSX row that destroyed real source text and any
 * paint written after it — `components/ideas/IdeasInbox.tsx:207` lost a
 * genuine `border-white/15`. It was recorded as a "known limit" when
 * found, on the evidence that V1's totals happened not to move; that was
 * the wrong disposition. The totals not moving was luck about which lines
 * carried which vocabulary, not a property of the handler, and the next
 * scan to land on a different line would have lost paint silently. The
 * implementation is now token-aware: the TypeScript parser supplies
 * comment ranges for TS/TSX/JS, a CSS-aware scan supplies them for CSS,
 * and only those ranges are blanked.
 *
 * There is still exactly ONE of these in the repository, and a test
 * asserts it. A second copy is what produced the 65% undercount recorded
 * in `42.2-SURFACE-HANDOFF-TEMPLATE.md` §7.
 */
export function blankCommentsPreservingPositions(source: string, language: CommentLanguage = 'tsx'): string {
  const spans = language === 'css' ? cssCommentSpans(source) : typeScriptCommentSpans(source, language)
  if (spans.length === 0) return source

  // `split('')`, NOT `[...source]`. The spread iterator yields CODE
  // POINTS, so one astral character (an emoji in a string literal, which
  // this repository does have) would collapse two UTF-16 units into one
  // array slot and every comment offset after it would address the wrong
  // character. `split('')` yields code units, which is exactly what a
  // TypeScript `CommentRange` offset means.
  const chars = source.split('')
  for (const span of spans) {
    for (let i = span.pos; i < span.end && i < chars.length; i += 1) {
      if (chars[i] !== '\n' && chars[i] !== '\r') chars[i] = ' '
    }
  }
  return chars.join('')
}

export type LegacyConsumer = { site: string; token: LegacyToken }

/** Finds every legacy-vocabulary usage in `content` (already comment-
 * blanked), returning `{ line, token }` for each. `content` is the FULL
 * file text when `region` is omitted; when `region` is given, only matches
 * whose start offset falls within `[region.start, region.end)` are
 * returned — the entry module's region-sensitive rule from
 * `<gate_design>`. */
export function findLegacyUsages(
  content: string,
  region?: { start: number; end: number }
): { line: number; token: LegacyToken }[] {
  const regex = buildLegacyRegex()
  const out: { line: number; token: LegacyToken }[] = []
  let m: RegExpExecArray | null
  while ((m = regex.exec(content)) !== null) {
    if (region && (m.index < region.start || m.index >= region.end)) continue
    const before = content.slice(0, m.index)
    const line = before.split('\n').length
    out.push({ line, token: tokenFromMatch(m[0]) })
  }
  return out
}

// ─── Search space: tracked files only (git ls-files) ───────────────────

let TRACKED_FILES_CACHE: Set<string> | null = null

/** The set of tracked files (relative POSIX paths from repo root), via
 * `git ls-files` — never a filesystem walk, so `.claude/worktrees/`
 * (excluded at `.git/info/exclude:12`) can never enter any count this
 * module produces. Cached per-process; callers that need a fresh view
 * (none today) can bypass via `refresh`. */
export function trackedFiles(repoRoot: string = process.cwd(), refresh = false): Set<string> {
  if (TRACKED_FILES_CACHE && !refresh) return TRACKED_FILES_CACHE
  const out = execSync('git ls-files', { cwd: repoRoot, encoding: 'utf8' })
  TRACKED_FILES_CACHE = new Set(out.split('\n').filter(Boolean))
  return TRACKED_FILES_CACHE
}

// ─── Specifier classification ───────────────────────────────────────────

export type SpecifierClass = 'local' | 'external' | 'unknown'

function isLocalSpecifier(specifier: string): boolean {
  return specifier.startsWith('.') || specifier.startsWith('@/')
}

// A real Node builtin specifier, and ONLY that form: `node:` followed by a
// bare module name (letters, digits, `_`, `-` — no further colon, no
// whitespace, no slash-qualified subpath needed by anything this gate
// reaches today). The base regex below rejects every colon, which is
// correct for a made-up colon-bearing specifier (`data:text/js`) but wrong
// for `node:crypto` (lib/split-sheets/identity-policy.ts:53, reachable from
// this cluster) — a legitimate Node builtin, not a disguise. Widened to
// accept exactly this one colon-bearing shape and nothing else with a
// colon.
function isNodeBuiltinSpecifier(specifier: string): boolean {
  return /^node:[a-zA-Z][\w-]*$/.test(specifier)
}

// A conservative, deliberately narrow "this looks like a real npm/node
// bare specifier" test — letters, digits, `@`, `.`, `/`, `_`, `-` only, no
// template-literal residue (`${`), no whitespace, non-empty. Anything that
// fails this is "unknown candidate": a specifier that is neither
// resolvable locally nor recognizably external.
function looksLikeValidExternalSpecifier(specifier: string): boolean {
  if (specifier.length === 0) return false
  if (isNodeBuiltinSpecifier(specifier)) return true
  return /^[a-zA-Z@][\w@./-]*$/.test(specifier)
}

export function classifySpecifier(specifier: string): SpecifierClass {
  if (isLocalSpecifier(specifier)) return 'local'
  if (looksLikeValidExternalSpecifier(specifier)) return 'external'
  return 'unknown'
}

/** Resolves a LOCAL specifier (`.`-relative or `@/`-aliased) to an absolute
 * file path, trying the same extension order Next.js module resolution
 * does: exact path, `.tsx`, `.ts`, `/index.tsx`, `/index.ts`. Returns
 * `undefined` if none exists on disk — the "unresolved import edge" case,
 * never silently treated as absent. */
export function resolveLocalSpecifier(specifier: string, fromFileAbsDir: string, repoRoot: string): string | undefined {
  const basePath = specifier.startsWith('@/')
    ? path.join(repoRoot, specifier.slice(2))
    : path.resolve(fromFileAbsDir, specifier)
  const candidates = [
    basePath,
    `${basePath}.tsx`,
    `${basePath}.ts`,
    path.join(basePath, 'index.tsx'),
    path.join(basePath, 'index.ts'),
  ]
  for (const candidate of candidates) {
    try {
      if (existsSync(candidate) && statSync(candidate).isFile()) return candidate
    } catch {
      // fall through
    }
  }
  return undefined
}

// ─── AST helpers (TypeScript compiler API — a real parser, never a regex
// pretending to understand JSX) ───────────────────────────────────────────

function parseSource(absPath: string): ts.SourceFile {
  const text = readFileSync(absPath, 'utf8')
  const kind = absPath.endsWith('.tsx') ? ts.ScriptKind.TSX : ts.ScriptKind.TS
  return ts.createSourceFile(absPath, text, ts.ScriptTarget.Latest, true, kind)
}

type RawImportSpecifier = { specifier: string; line: number }
type DynamicImportSite = { line: number; resolvable: false } | { line: number; resolvable: true; specifier: string }

/** Every STATIC import/export-from specifier in a module (import
 * declarations AND `export ... from` / `export * from`), plus every
 * dynamic `import(...)` call site, classified by whether its argument is a
 * string literal (statically resolvable) or not (a computed specifier, a
 * template literal with interpolation, a bare identifier — none of which
 * this gate can resolve, and none of which it silently ignores). */
function extractModuleEdges(sourceFile: ts.SourceFile): {
  staticSpecifiers: RawImportSpecifier[]
  dynamicSites: DynamicImportSite[]
} {
  const staticSpecifiers: RawImportSpecifier[] = []
  const dynamicSites: DynamicImportSite[] = []

  function lineOf(node: ts.Node): number {
    return sourceFile.getLineAndCharacterOfPosition(node.getStart(sourceFile)).line + 1
  }

  function visit(node: ts.Node) {
    if (
      (ts.isImportDeclaration(node) || ts.isExportDeclaration(node)) &&
      node.moduleSpecifier &&
      ts.isStringLiteral(node.moduleSpecifier)
    ) {
      staticSpecifiers.push({ specifier: node.moduleSpecifier.text, line: lineOf(node) })
    } else if (
      ts.isCallExpression(node) &&
      node.expression.kind === ts.SyntaxKind.ImportKeyword
    ) {
      const arg = node.arguments[0]
      if (arg && ts.isStringLiteral(arg)) {
        dynamicSites.push({ line: lineOf(node), resolvable: true, specifier: arg.text })
      } else {
        dynamicSites.push({ line: lineOf(node), resolvable: false })
      }
    }
    ts.forEachChild(node, visit)
  }
  visit(sourceFile)
  return { staticSpecifiers, dynamicSites }
}

/** Finds JSX component tag-name identifiers (capitalized — never a lowercase
 * intrinsic DOM tag) used anywhere within `[start, end)`. Used ONLY for the
 * "unclassifiable import" fail check below — a capitalized JSX tag inside
 * the boundary with NO import binding at all (not a locally-defined
 * component, not an intrinsic) is a real failure
 * `collectBoundaryIncludedBindings` cannot see, because that function only
 * ever looks at names that already have a binding. */
function collectJsxComponentIdentifiers(sourceFile: ts.SourceFile, start: number, end: number): Set<string> {
  const names = new Set<string>()
  function tagNameOf(tag: ts.JsxTagNameExpression): string | null {
    if (ts.isIdentifier(tag)) return tag.text
    if (ts.isPropertyAccessExpression(tag)) {
      let left: ts.Expression = tag
      while (ts.isPropertyAccessExpression(left)) left = left.expression
      return ts.isIdentifier(left) ? left.text : null
    }
    return null
  }
  function visit(node: ts.Node) {
    const pos = node.getStart(sourceFile)
    if (pos >= start && pos < end) {
      if (ts.isJsxOpeningElement(node) || ts.isJsxSelfClosingElement(node)) {
        const name = tagNameOf(node.tagName)
        if (name && /^[A-Z]/.test(name)) names.add(name)
      }
    }
    if (node.getStart(sourceFile) < end) ts.forEachChild(node, visit)
  }
  visit(sourceFile)
  return names
}

/**
 * Determines, for EVERY top-level import binding of the entry module,
 * whether it belongs in the boundary root set.
 *
 * The rule, derived from the real shape of this route module rather than
 * assumed: an import is EXCLUDED from the boundary only when every
 * reference to its local name is a JSX tag-name usage located OUTSIDE the
 * marked element's span — exactly the signature of the entry module's
 * sibling layout component (one reference, rendered as a JSX tag, a
 * sibling of the marked div). Every other import — including the fourteen
 * server-side data-loading modules `page.tsx` calls in its function body
 * BEFORE the return statement, to build the props it passes into the
 * surface's own root component — is INCLUDED, because that usage is not a
 * competing rendered sibling; it is exactly the data that flows into what
 * the marked element renders. A binding with zero references found (should
 * not happen for a used import) is included conservatively rather than
 * silently dropped.
 *
 * This is the structural reason `reachableFromBoundary` (100) differs from
 * `reachableFromModule` (101) by EXACTLY one node — the sibling layout
 * component's own module, a zero-import leaf — and by no others: every
 * other import this module makes contributes to what is rendered inside
 * the boundary, one way or
 * another, and the gate's walk follows that rather than a narrower "JSX
 * tag only" rule that would have falsely excluded the server-data modules
 * that make the Writer's Room function.
 */
function collectBoundaryIncludedBindings(sourceFile: ts.SourceFile, bindings: ImportBinding[], boundaryRegion: { start: number; end: number }): ImportBinding[] {
  function isWithinImportDeclaration(node: ts.Node): boolean {
    let p: ts.Node | undefined = node.parent
    while (p) {
      if (ts.isImportDeclaration(p)) return true
      p = p.parent
    }
    return false
  }
  function isJsxTagNameUsage(node: ts.Identifier): boolean {
    const parent = node.parent
    if (!parent) return false
    if (ts.isJsxOpeningElement(parent) || ts.isJsxSelfClosingElement(parent) || ts.isJsxClosingElement(parent)) {
      return parent.tagName === node
    }
    return false
  }
  function collectReferences(name: string): ts.Identifier[] {
    const refs: ts.Identifier[] = []
    function visit(node: ts.Node) {
      if (ts.isIdentifier(node) && node.text === name && !isWithinImportDeclaration(node)) {
        refs.push(node)
      }
      ts.forEachChild(node, visit)
    }
    visit(sourceFile)
    return refs
  }

  const seen = new Set<string>()
  const included: ImportBinding[] = []
  for (const binding of bindings) {
    if (seen.has(binding.localName)) continue
    seen.add(binding.localName)
    const refs = collectReferences(binding.localName)
    const allOutsideAsJsxTag =
      refs.length > 0 &&
      refs.every(r => isJsxTagNameUsage(r) && (r.getStart(sourceFile) < boundaryRegion.start || r.getStart(sourceFile) >= boundaryRegion.end))
    if (!allOutsideAsJsxTag) included.push(binding)
  }
  return included
}

export type ImportBinding = { localName: string; specifier: string }

/** Every top-level import binding in a module: default, named (including
 * aliased), namespace, and the specifiers of bare `import 'x'` statements. */
function collectImportBindings(sourceFile: ts.SourceFile): ImportBinding[] {
  const out: ImportBinding[] = []
  for (const stmt of sourceFile.statements) {
    if (!ts.isImportDeclaration(stmt) || !ts.isStringLiteral(stmt.moduleSpecifier)) continue
    const specifier = stmt.moduleSpecifier.text
    const clause = stmt.importClause
    if (!clause) continue
    if (clause.name) out.push({ localName: clause.name.text, specifier })
    if (clause.namedBindings) {
      if (ts.isNamespaceImport(clause.namedBindings)) {
        out.push({ localName: clause.namedBindings.name.text, specifier })
      } else if (ts.isNamedImports(clause.namedBindings)) {
        for (const el of clause.namedBindings.elements) {
          out.push({ localName: el.name.text, specifier })
        }
      }
    }
  }
  return out
}

/** Every top-level STATIC import specifier of a module, regardless of
 * whether anything imported is ever used in JSX — the root set for the
 * "reachable from MODULE" walk, which by definition is the module's own
 * whole import list. */
function collectTopLevelImportSpecifiers(sourceFile: ts.SourceFile): string[] {
  const out: string[] = []
  for (const stmt of sourceFile.statements) {
    if (ts.isImportDeclaration(stmt) && ts.isStringLiteral(stmt.moduleSpecifier)) {
      out.push(stmt.moduleSpecifier.text)
    }
  }
  return out
}

/** Locates every JSX element whose `className` attribute carries
 * `policyClassName` as a whitespace-delimited token (never a substring
 * match — `fnart-canon-x` must never satisfy a search for `fnart-canon`).
 * Returns the matching ELEMENT nodes (not just their opening tags), so a
 * caller can use the element's full span as the subtree boundary. */
function findElementsCarryingClass(sourceFile: ts.SourceFile, policyClassName: string): ts.JsxElement[] {
  const matches: ts.JsxElement[] = []
  function classNameOf(attrs: ts.JsxAttributes): string | null {
    for (const prop of attrs.properties) {
      if (ts.isJsxAttribute(prop) && prop.name.getText(sourceFile) === 'className' && prop.initializer) {
        if (ts.isStringLiteral(prop.initializer)) return prop.initializer.text
        if (
          ts.isJsxExpression(prop.initializer) &&
          prop.initializer.expression &&
          ts.isStringLiteral(prop.initializer.expression)
        ) {
          return prop.initializer.expression.text
        }
      }
    }
    return null
  }
  function visit(node: ts.Node) {
    if (ts.isJsxElement(node)) {
      const className = classNameOf(node.openingElement.attributes)
      if (className && className.split(/\s+/).includes(policyClassName)) {
        matches.push(node)
      }
    }
    ts.forEachChild(node, visit)
  }
  visit(sourceFile)
  return matches
}

// ─── Transitive closure ──────────────────────────────────────────────────

export type ClosureResult = {
  reached: Set<string> // absolute paths
  unresolvedImportEdges: string[] // "relFile:line -> specifier (reason)"
  externalSpecifiers: Map<string, Set<string>> // specifier -> importing files (relative)
  unknownCandidates: string[] // "relFile:line -> specifier"
}

function rel(absPath: string, repoRoot: string): string {
  return path.relative(repoRoot, absPath).split(path.sep).join('/')
}

/** Walks the real import graph from `roots` (absolute file paths),
 * following EVERY static import/export-from specifier and failing closed
 * on any dynamic `import()` whose argument is not a string literal, and on
 * any local specifier that does not resolve to a file on disk. This is the
 * SAME function for both the module-level walk and the boundary walk —
 * only the root set differs. */
export function transitiveClosure(roots: readonly string[], repoRoot: string): ClosureResult {
  const reached = new Set<string>()
  const queue: string[] = [...roots]
  const unresolvedImportEdges: string[] = []
  const externalSpecifiers = new Map<string, Set<string>>()
  const unknownCandidates: string[] = []

  while (queue.length > 0) {
    const file = queue.shift()!
    if (reached.has(file)) continue
    reached.add(file)

    let sourceFile: ts.SourceFile
    try {
      sourceFile = parseSource(file)
    } catch {
      unresolvedImportEdges.push(`${rel(file, repoRoot)} (failed to parse)`)
      continue
    }
    const { staticSpecifiers, dynamicSites } = extractModuleEdges(sourceFile)

    for (const site of dynamicSites) {
      if (!site.resolvable) {
        unresolvedImportEdges.push(`${rel(file, repoRoot)}:${site.line} (dynamic import with a non-string-literal specifier)`)
        continue
      }
      handleSpecifier(site.specifier, site.line)
    }
    for (const { specifier, line } of staticSpecifiers) {
      handleSpecifier(specifier, line)
    }

    function handleSpecifier(specifier: string, line: number) {
      const cls = classifySpecifier(specifier)
      if (cls === 'local') {
        const resolved = resolveLocalSpecifier(specifier, path.dirname(file), repoRoot)
        if (resolved) {
          if (!reached.has(resolved)) queue.push(resolved)
        } else {
          unresolvedImportEdges.push(`${rel(file, repoRoot)}:${line} -> ${specifier} (no file on disk for this specifier)`)
        }
      } else if (cls === 'external') {
        if (!externalSpecifiers.has(specifier)) externalSpecifiers.set(specifier, new Set())
        externalSpecifiers.get(specifier)!.add(rel(file, repoRoot))
      } else {
        unknownCandidates.push(`${rel(file, repoRoot)}:${line} -> ${specifier}`)
      }
    }
  }

  return { reached, unresolvedImportEdges, externalSpecifiers, unknownCandidates }
}

// ─── Portal inventory (D-5) ──────────────────────────────────────────────

export type PortalFinding = { site: string; destination: 'outside' | 'unresolved' }

/** Enumerates every call that moves rendered output out of its DOM
 * position, over the REACHABLE graph only — `createPortal` from
 * `react-dom`, and any JSX element whose tag name contains `Portal`. D-5:
 * "no repo-wide createPortal ban... proving the relevant property beats a
 * structurally green grep." Measured today: zero occurrences anywhere
 * under app/, components/, lib/ — this function's empty-array return is a
 * FINDING, not an assumption baked into the gate. */
export function findPortalsInReachableGraph(files: readonly string[], repoRoot: string): PortalFinding[] {
  const findings: PortalFinding[] = []
  for (const file of files) {
    let sourceFile: ts.SourceFile
    try {
      sourceFile = parseSource(file)
    } catch {
      continue
    }
    const bindings = collectImportBindings(sourceFile)
    const createPortalLocal = bindings.find(b => b.specifier === 'react-dom' && b.localName === 'createPortal')?.localName

    function lineOf(node: ts.Node): number {
      return sourceFile.getLineAndCharacterOfPosition(node.getStart(sourceFile)).line + 1
    }

    function classifyDestination(arg: ts.Expression | undefined): 'outside' | 'unresolved' {
      if (!arg) return 'unresolved'
      const text = arg.getText(sourceFile)
      if (text === 'document.body') return 'outside'
      if (/^document\.getElementById\(\s*['"`]/.test(text)) return 'outside'
      return 'unresolved'
    }

    function visit(node: ts.Node) {
      if (
        createPortalLocal &&
        ts.isCallExpression(node) &&
        ts.isIdentifier(node.expression) &&
        node.expression.text === createPortalLocal
      ) {
        findings.push({
          site: `${rel(file, repoRoot)}:${lineOf(node)}`,
          destination: classifyDestination(node.arguments[1]),
        })
      }
      if (
        (ts.isJsxOpeningElement(node) || ts.isJsxSelfClosingElement(node)) &&
        ts.isIdentifier(node.tagName) &&
        /Portal/.test(node.tagName.text)
      ) {
        findings.push({ site: `${rel(file, repoRoot)}:${lineOf(node)}`, destination: 'unresolved' })
      }
      ts.forEachChild(node, visit)
    }
    visit(sourceFile)
  }
  return findings
}

// ─── Shared-component cross-policy callers ──────────────────────────────

export type SharedComponentCrossing = {
  component: string
  inSurfaceCallers: string[]
  outOfSurfaceCallers: string[]
}

/** For each named shared-component path, finds every TRACKED `.ts`/`.tsx`
 * file that imports it (by resolved specifier, never a filename
 * substring — this phase's own recorded failure mode), then splits the
 * caller set by whether the caller is itself inside `reachableFromBoundary`.
 * Generic over the repository rather than hardcoded from the inventory, so
 * a caller added or removed since the inventory was written is still
 * found. */
export function findSharedComponentCrossings(
  componentRelPaths: readonly string[],
  reachableFromBoundary: ReadonlySet<string>,
  repoRoot: string
): SharedComponentCrossing[] {
  if (componentRelPaths.length === 0) return []
  const targets = componentRelPaths.map(p => path.join(repoRoot, p))
  const callersByTarget = new Map<string, Set<string>>(targets.map(t => [t, new Set<string>()]))

  const candidateFiles = [...trackedFiles(repoRoot)].filter(f => /\.(ts|tsx)$/.test(f))
  for (const relFile of candidateFiles) {
    const abs = path.join(repoRoot, relFile)
    let sourceFile: ts.SourceFile
    try {
      sourceFile = parseSource(abs)
    } catch {
      continue
    }
    for (const spec of collectTopLevelImportSpecifiers(sourceFile)) {
      if (classifySpecifier(spec) !== 'local') continue
      const resolved = resolveLocalSpecifier(spec, path.dirname(abs), repoRoot)
      if (resolved && callersByTarget.has(resolved) && resolved !== abs) {
        callersByTarget.get(resolved)!.add(abs)
      }
    }
  }

  return targets.map((target, i) => {
    const callers = [...(callersByTarget.get(target) ?? [])]
    const inSurface = callers.filter(c => reachableFromBoundary.has(c)).map(c => rel(c, repoRoot))
    const outOfSurface = callers.filter(c => !reachableFromBoundary.has(c)).map(c => rel(c, repoRoot))
    return { component: componentRelPaths[i], inSurfaceCallers: inSurface.sort(), outOfSurfaceCallers: outOfSurface.sort() }
  })
}

// ─── The report shape and the gate itself ───────────────────────────────

export type SurfaceClosureReport = {
  surfaceId: string
  entryPoint: { module: string; markedElementLine: number }
  scopeOwner: string
  /** One entry per marked boundary (42.3-02a amendment B). For a
   * single-boundary surface this is always length 1 and its one entry's
   * fields equal `entryPoint.markedElementLine` / `scopeOwner` /
   * `reachableFromBoundary` exactly — the pre-amendment report shape is a
   * special case of this one, not a divergent one. */
  boundaries: { markedElementLine: number; scopeOwner: string; reachableFromBoundary: string[] }[]
  reachableFromBoundary: string[] // relative paths, sorted — the UNION across all boundaries
  reachableFromModule: string[] // relative paths, sorted
  legacyConsumers: LegacyConsumer[] // within reachableFromBoundary, named
  intersection: LegacyConsumer[] // legacyConsumers minus deferrals
  importPaths: Record<string, string[]> // violation site -> ordered path from boundary root
  unresolvedImportEdges: string[]
  unknownCandidates: string[]
  externalSpecifiers: { specifier: string; usedBy: string[] }[]
  sharedComponentsCrossingPolicies: SharedComponentCrossing[]
  portalInventory: PortalFinding[]
  deferrals: { site: string; token: LegacyToken; key: string }[]
  passed: boolean
  failReason?: string
}

export type SurfaceClosureOptions = {
  repoRoot?: string
  entryModuleRelPath: string
  policyClassName: string
  /** This surface's own stable identity, named in every returned report.
   * Defaults to the Writer's Room identity so no existing caller's
   * behaviour changes — the committed 42.2 baseline keeps matching a
   * report built with no override. */
  surfaceId?: string
  /** How many elements carrying `policyClassName` the entry module is
   * expected to declare. Defaults to 1 (today's single-boundary rule,
   * unchanged). A surface with mutually exclusive rendered branches (e.g.
   * `split-sheets/[id]`'s initiator vs. read-only-party branches) declares
   * more than one; each marked element becomes its own boundary, walked
   * separately, then unioned — see `<measured_surface>` in
   * 42.3-02a-PLAN.md. */
  expectedMarkerCount?: number
  /** The four shared components this gate names explicitly when reporting
   * `sharedComponentsCrossingPolicies` — real module paths, never display
   * names. */
  sharedComponentRelPaths?: readonly string[]
  /** The O-1 deferral list. Empty by default because O-1 CLOSED
   * 2026-12-14, BEFORE this gate's own plan executed — see
   * `42.2-CONTEXT.md`'s O-1 section. Accepted as a parameter (rather than
   * hardcoded) so a future surface can supply its own named, expiring
   * deferral list without editing this function. */
  deferrals?: readonly { site: string; token: LegacyToken; key: string }[]
  /** Committed floor for `reachableFromBoundary.length`. Below this, the
   * gate fails — see `<floor_revision>` for how a cluster legitimately
   * moves it. Defaults to the measured value for this phase, 100. */
  reachableFloor?: number
}

const DEFAULT_SHARED_COMPONENTS = [
  'components/ui/LearnWhy.tsx',
  'components/collaborators/CollaboratorPicker.tsx',
  'components/collaborators/CollaboratorForm.tsx',
  'components/collaborators/CollaboratorIdentityLabel.tsx',
] as const

/** Builds the ordered import path from the boundary's own roots to
 * `target`, by walking the SAME edges `transitiveClosure` followed,
 * recorded via a parent-pointer BFS rather than re-deriving edges a second
 * way (which would make the reported path a second, possibly-inconsistent
 * claim about the same graph). */
function buildImportPath(roots: readonly string[], target: string, repoRoot: string): string[] {
  const parent = new Map<string, string | null>()
  const queue: string[] = []
  for (const r of roots) {
    if (!parent.has(r)) {
      parent.set(r, null)
      queue.push(r)
    }
  }
  while (queue.length > 0) {
    const file = queue.shift()!
    if (file === target) break
    let sourceFile: ts.SourceFile
    try {
      sourceFile = parseSource(file)
    } catch {
      continue
    }
    const { staticSpecifiers } = extractModuleEdges(sourceFile)
    for (const { specifier } of staticSpecifiers) {
      if (classifySpecifier(specifier) !== 'local') continue
      const resolved = resolveLocalSpecifier(specifier, path.dirname(file), repoRoot)
      if (resolved && !parent.has(resolved)) {
        parent.set(resolved, file)
        queue.push(resolved)
      }
    }
  }
  if (!parent.has(target)) return []
  const out: string[] = []
  let cur: string | null = target
  while (cur !== null) {
    out.push(rel(cur, repoRoot))
    cur = parent.get(cur) ?? null
  }
  return out.reverse()
}

/**
 * Computes the full surface-closure report for the marked JSX boundary in
 * `entryModuleRelPath`, and the predicate's pass/fail verdict with a named
 * reason. This is the single function both the Jest structural suite and
 * `42.2-CLOSURE-REPORT.md`'s generation call — one implementation, not a
 * report written by hand from a reading of this function's output.
 */
export function buildSurfaceClosureReport(options: SurfaceClosureOptions): SurfaceClosureReport {
  const repoRoot = options.repoRoot ?? process.cwd()
  const surfaceId = options.surfaceId ?? 'writers-room-content-surface'
  const expectedMarkerCount = options.expectedMarkerCount ?? 1
  const sharedComponentRelPaths = options.sharedComponentRelPaths ?? DEFAULT_SHARED_COMPONENTS
  const deferrals = options.deferrals ?? []
  const reachableFloor = options.reachableFloor ?? 100

  const entryAbsPath = path.join(repoRoot, options.entryModuleRelPath)
  const fail = (reason: string): SurfaceClosureReport => ({
    surfaceId,
    entryPoint: { module: options.entryModuleRelPath, markedElementLine: -1 },
    scopeOwner: options.entryModuleRelPath,
    boundaries: [],
    reachableFromBoundary: [],
    reachableFromModule: [],
    legacyConsumers: [],
    intersection: [],
    importPaths: {},
    unresolvedImportEdges: [],
    unknownCandidates: [],
    externalSpecifiers: [],
    sharedComponentsCrossingPolicies: [],
    portalInventory: [],
    deferrals: [...deferrals],
    passed: false,
    failReason: reason,
  })

  if (!existsSync(entryAbsPath)) {
    return fail(`missing entry point: ${options.entryModuleRelPath} does not exist`)
  }

  let entrySource: ts.SourceFile
  try {
    entrySource = parseSource(entryAbsPath)
  } catch (err) {
    return fail(`missing entry point: ${options.entryModuleRelPath} failed to parse (${(err as Error).message})`)
  }

  const markedElements = findElementsCarryingClass(entrySource, options.policyClassName)
  if (markedElements.length === 0) {
    return fail(`missing-scope-marker: no JSX element in ${options.entryModuleRelPath} carries className "${options.policyClassName}"`)
  }
  if (markedElements.length !== expectedMarkerCount) {
    // The single-boundary default (`expectedMarkerCount` 1) keeps emitting
    // TODAY's exact reason string verbatim — 42.2's own must-fail partner
    // (`__tests__/surface-closure-gate.test.ts:144` as of this amendment)
    // asserts it by identity. A surface declaring more than one boundary
    // gets a NEW reason, textually distinct, naming both numbers.
    if (expectedMarkerCount === 1) {
      return fail(
        `ambiguous scope marker: ${markedElements.length} elements in ${options.entryModuleRelPath} carry className "${options.policyClassName}" — D-1 allows exactly one`
      )
    }
    return fail(
      `boundary count mismatch: declared ${expectedMarkerCount} boundaries in ${options.entryModuleRelPath}, found ${markedElements.length} elements carrying className "${options.policyClassName}"`
    )
  }

  // ─── Per-boundary walk. For the default single-boundary surface this is
  // byte-for-byte the original single-marker algorithm, run once; for a
  // surface declaring more than one boundary (C-2/C-3's mutually exclusive
  // rendered branches, e.g. `split-sheets/[id]`'s initiator vs. read-only-
  // party branches, each a local function in the SAME module), the SAME
  // per-boundary algorithm runs once per marked element and the results are
  // unioned below. ──────────────────────────────────────────────────────
  const bindings = collectImportBindings(entrySource)
  const bindingLocalNames = new Set(bindings.map(b => b.localName))

  type BoundaryOk = {
    ok: true
    markedElementLine: number
    scopeOwner: string
    region: { start: number; end: number }
    reachedAbs: Set<string>
    boundaryRootsAbs: string[]
    externalSpecifiersMap: Map<string, Set<string>>
  }
  type BoundaryFail = { ok: false; failReason: string }

  function computeOneBoundary(markedElement: ts.JsxElement): BoundaryOk | BoundaryFail {
    const markedElementLine = entrySource.getLineAndCharacterOfPosition(markedElement.getStart(entrySource)).line + 1
    const region = { start: markedElement.getStart(entrySource), end: markedElement.getEnd() }

    // ── Boundary walk: every top-level import whose usage is not confined
    // to a JSX tag rendered OUTSIDE this marked subtree (see
    // `collectBoundaryIncludedBindings`'s header for the full reasoning). ─
    const jsxIdentifiersInBoundary = collectJsxComponentIdentifiers(entrySource, region.start, region.end)
    for (const identifier of jsxIdentifiersInBoundary) {
      if (!bindingLocalNames.has(identifier)) {
        return {
          ok: false,
          failReason: `unclassifiable import: JSX identifier "${identifier}" inside the marked boundary in ${options.entryModuleRelPath} has no import binding`,
        }
      }
    }
    const includedBindings = collectBoundaryIncludedBindings(entrySource, bindings, region)

    const boundaryRootsAbs: string[] = []
    const externalSpecifiersMap = new Map<string, Set<string>>()
    const unknownCandidates: string[] = []
    const unresolvedImportEdges: string[] = []

    for (const { localName, specifier } of includedBindings) {
      const cls = classifySpecifier(specifier)
      if (cls === 'local') {
        const resolved = resolveLocalSpecifier(specifier, path.dirname(entryAbsPath), repoRoot)
        if (resolved) {
          boundaryRootsAbs.push(resolved)
        } else {
          unresolvedImportEdges.push(`${options.entryModuleRelPath} -> ${specifier} (binding "${localName}", no file on disk for this specifier)`)
        }
      } else if (cls === 'external') {
        if (!externalSpecifiersMap.has(specifier)) externalSpecifiersMap.set(specifier, new Set())
        externalSpecifiersMap.get(specifier)!.add(options.entryModuleRelPath)
      } else {
        unknownCandidates.push(`${options.entryModuleRelPath} -> ${specifier} (binding "${localName}")`)
      }
    }
    if (unresolvedImportEdges.length > 0) {
      return { ok: false, failReason: `unresolved import edge: ${unresolvedImportEdges.join('; ')}` }
    }
    if (unknownCandidates.length > 0) {
      return { ok: false, failReason: `unknown candidate: ${unknownCandidates.join('; ')}` }
    }

    const boundaryClosure = transitiveClosure(boundaryRootsAbs, repoRoot)
    if (boundaryClosure.unresolvedImportEdges.length > 0) {
      return { ok: false, failReason: `unresolved import edge: ${boundaryClosure.unresolvedImportEdges.join('; ')}` }
    }
    if (boundaryClosure.unknownCandidates.length > 0) {
      return { ok: false, failReason: `unknown candidate: ${boundaryClosure.unknownCandidates.join('; ')}` }
    }
    for (const [spec, files] of boundaryClosure.externalSpecifiers) {
      if (!externalSpecifiersMap.has(spec)) externalSpecifiersMap.set(spec, new Set())
      for (const f of files) externalSpecifiersMap.get(spec)!.add(f)
    }

    if (boundaryClosure.reached.size === 0) {
      return {
        ok: false,
        failReason: 'empty reachable set: the boundary walk reached zero modules — the single most dangerous green, an empty intersection over an empty set',
      }
    }

    // The entry module itself is one of the "modules reachable from the
    // boundary" — the boundary lives inside it, so the file that OWNS the
    // boundary is trivially reachable from it. Included AFTER the emptiness
    // check above, which must still be able to fire on a genuinely empty
    // walk — the same ordering the original single-boundary algorithm used,
    // preserved per-boundary here.
    boundaryClosure.reached.add(entryAbsPath)

    return {
      ok: true,
      markedElementLine,
      scopeOwner: `${options.entryModuleRelPath}:${markedElementLine}`,
      region,
      reachedAbs: boundaryClosure.reached,
      boundaryRootsAbs,
      externalSpecifiersMap,
    }
  }

  const boundaryComputations = markedElements.map(computeOneBoundary)
  const firstFailure = boundaryComputations.find((b): b is BoundaryFail => !b.ok)
  if (firstFailure) {
    return fail(firstFailure.failReason)
  }
  const okBoundaries = boundaryComputations as BoundaryOk[]

  // ─── Aggregate across boundaries. For a single-boundary surface this is
  // exactly that one boundary's own set — the floor and the token
  // intersection are always computed over the UNION. ──────────────────────
  const aggregateReached = new Set<string>()
  const aggregateExternalSpecifiersMap = new Map<string, Set<string>>()
  const aggregateBoundaryRootsAbs: string[] = []
  for (const b of okBoundaries) {
    for (const f of b.reachedAbs) aggregateReached.add(f)
    for (const [spec, files] of b.externalSpecifiersMap) {
      if (!aggregateExternalSpecifiersMap.has(spec)) aggregateExternalSpecifiersMap.set(spec, new Set())
      for (const f of files) aggregateExternalSpecifiersMap.get(spec)!.add(f)
    }
    aggregateBoundaryRootsAbs.push(...b.boundaryRootsAbs)
  }

  if (aggregateReached.size < reachableFloor) {
    return fail(
      `reachable set below committed floor: boundary walk reached ${aggregateReached.size} modules, floor is ${reachableFloor} — a silently shrinking graph would pass a token check while hiding files (see <floor_revision> for the legitimate way to move this floor)`
    )
  }

  const boundaries = okBoundaries.map(b => ({
    markedElementLine: b.markedElementLine,
    scopeOwner: b.scopeOwner,
    reachableFromBoundary: [...b.reachedAbs].map(f => rel(f, repoRoot)).sort(),
  }))

  // ─── Module walk: EVERY top-level static import of the entry module ────
  const moduleRootSpecifiers = collectTopLevelImportSpecifiers(entrySource)
  const moduleRoots: string[] = []
  for (const specifier of moduleRootSpecifiers) {
    if (classifySpecifier(specifier) !== 'local') continue
    const resolved = resolveLocalSpecifier(specifier, path.dirname(entryAbsPath), repoRoot)
    if (resolved) moduleRoots.push(resolved)
  }
  const moduleClosure = transitiveClosure(moduleRoots, repoRoot)
  if (moduleClosure.unresolvedImportEdges.length > 0) {
    return fail(`unresolved import edge (module walk): ${moduleClosure.unresolvedImportEdges.join('; ')}`)
  }
  if (moduleClosure.unknownCandidates.length > 0) {
    return fail(`unknown candidate (module walk): ${moduleClosure.unknownCandidates.join('; ')}`)
  }
  if (moduleClosure.reached.size === 0) {
    return fail('empty reachable set: the module walk reached zero modules')
  }
  moduleClosure.reached.add(entryAbsPath)

  // ─── Legacy-consumer classification ─────────────────────────────────────
  // Region rule applies ONLY to the entry module (it is the one module that
  // contains both in-boundary and out-of-boundary JSX), and now over EVERY
  // declared region — a legacy class in the SECOND marked region must be
  // reported, not treated as outside the boundary (C-3's six-for-five).
  // Every transitively reached module outside the entry module is reached
  // only from inside some boundary, so it is classified whole-file.
  const legacyConsumers: LegacyConsumer[] = []
  const legacySeen = new Set<string>()
  function addLegacyConsumer(site: string, token: LegacyToken) {
    const key = `${site}|${token}`
    if (legacySeen.has(key)) return
    legacySeen.add(key)
    legacyConsumers.push({ site, token })
  }

  const entryBlanked = blankCommentsPreservingPositions(readFileSync(entryAbsPath, 'utf8'), languageForPath(entryAbsPath))
  for (const b of okBoundaries) {
    for (const usage of findLegacyUsages(entryBlanked, b.region)) {
      addLegacyConsumer(`${options.entryModuleRelPath}:${usage.line}`, usage.token)
    }
  }
  for (const file of aggregateReached) {
    if (file === entryAbsPath) continue // already scanned region-sensitively above
    const blanked = blankCommentsPreservingPositions(readFileSync(file, 'utf8'), languageForPath(file))
    for (const usage of findLegacyUsages(blanked)) {
      addLegacyConsumer(`${rel(file, repoRoot)}:${usage.line}`, usage.token)
    }
  }

  const deferredSites = new Set(deferrals.map(d => d.site))
  const intersection = legacyConsumers.filter(c => !deferredSites.has(c.site))

  // Every deferral must correspond to a REAL, currently-present legacy
  // consumer — a deferral that names a site no longer carrying a legacy
  // class is stale bookkeeping, not an exemption.
  for (const d of deferrals) {
    if (!legacyConsumers.some(c => c.site === d.site && c.token === d.token)) {
      return fail(`stale deferral: "${d.site}" (${d.token}, key ${d.key}) is listed as a deferral but is not a current legacy consumer`)
    }
  }

  if (intersection.length > 0) {
    const importPaths: Record<string, string[]> = {}
    for (const c of intersection) {
      const file = c.site.split(':')[0]
      const target = path.join(repoRoot, file)
      importPaths[c.site] =
        file === options.entryModuleRelPath
          ? [options.entryModuleRelPath]
          : [options.entryModuleRelPath, ...buildImportPath(aggregateBoundaryRootsAbs, target, repoRoot)]
    }
    return {
      surfaceId,
      entryPoint: { module: options.entryModuleRelPath, markedElementLine: okBoundaries[0].markedElementLine },
      scopeOwner: okBoundaries[0].scopeOwner,
      boundaries,
      reachableFromBoundary: [...aggregateReached].map(f => rel(f, repoRoot)).sort(),
      reachableFromModule: [...moduleClosure.reached].map(f => rel(f, repoRoot)).sort(),
      legacyConsumers,
      intersection,
      importPaths,
      unresolvedImportEdges: [],
      unknownCandidates: [],
      externalSpecifiers: [...aggregateExternalSpecifiersMap].map(([specifier, files]) => ({ specifier, usedBy: [...files].sort() })),
      sharedComponentsCrossingPolicies: [],
      portalInventory: [],
      deferrals: [...deferrals],
      passed: false,
      failReason: `non-empty undeferred intersection: ${intersection.map(c => `${c.site} (${c.token})`).join('; ')}`,
    }
  }

  // ─── Deferral-list exactness: if any deferral was configured, verify the
  // configured list is EXACTLY the legacy consumers that remain, no more
  // and no fewer (a deferral that can grow silently is an exemption). ─────
  if (deferrals.length > 0) {
    const legacySites = new Set(legacyConsumers.map(c => c.site))
    const extraDeferrals = deferrals.filter(d => !legacySites.has(d.site))
    if (extraDeferrals.length > 0) {
      return fail(`deferral list is not exactly the named entries: extra deferral(s) ${extraDeferrals.map(d => d.site).join(', ')}`)
    }
  }

  // ─── Shared components crossing policies ────────────────────────────────
  const sharedComponentsCrossingPolicies = findSharedComponentCrossings(sharedComponentRelPaths, aggregateReached, repoRoot)

  // ─── Portal inventory (D-5) ──────────────────────────────────────────────
  const portalInventory = findPortalsInReachableGraph([...aggregateReached], repoRoot)
  const unresolvedPortals = portalInventory.filter(p => p.destination === 'unresolved')
  if (unresolvedPortals.length > 0) {
    return fail(`unresolved portal destination: ${unresolvedPortals.map(p => p.site).join(', ')}`)
  }

  return {
    surfaceId,
    entryPoint: { module: options.entryModuleRelPath, markedElementLine: okBoundaries[0].markedElementLine },
    scopeOwner: okBoundaries[0].scopeOwner,
    boundaries,
    reachableFromBoundary: [...aggregateReached].map(f => rel(f, repoRoot)).sort(),
    reachableFromModule: [...moduleClosure.reached].map(f => rel(f, repoRoot)).sort(),
    legacyConsumers,
    intersection: [],
    importPaths: {},
    unresolvedImportEdges: [],
    unknownCandidates: [],
    externalSpecifiers: [...aggregateExternalSpecifiersMap].map(([specifier, files]) => ({ specifier, usedBy: [...files].sort() })),
    sharedComponentsCrossingPolicies,
    portalInventory,
    deferrals: [...deferrals],
    passed: true,
  }
}

export function surfaceClosurePassed(report: SurfaceClosureReport): boolean {
  return report.passed === true
}
