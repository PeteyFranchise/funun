// ─── shared TypeScript-source comment stripper (42.2-04, D-11) ─────────────
// D-11 decided: "the legacy predicate must strip comments" and "extract one
// shared helper... as the fix for a thrice-repeated defect." This module is
// that one helper, for TypeScript/TSX source only.
//
// D-11's own corrected inventory (42.2-CONTEXT.md): there are ELEVEN copies
// of a comment-stripper across this repository, split by language. SIX strip
// SQL (`--`) and stay exactly as they are — a `--` stripper and a `//`
// stripper are different functions that happen to share a name, and merging
// them would be the broader cleanup CONTEXT.md's Deferred Ideas explicitly
// excludes. FIVE strip TS/JSX source (`//`, `/* */`); this module replaces
// three of those five call sites (the two CONTEXT.md did not name as
// deferred): `lib/vault/pdf/fonts.test.ts:122`,
// `scripts/verify-token-contract.ts:838` (now `:838` was the pre-extraction
// line; see that file's own import), and the new surface-closure gate this
// phase adds. The remaining two TS/JSX copies
// (`__tests__/wave-unplayed-role.test.ts`,
// `__tests__/storage-usage-rpc-caller-lock.test.ts`) are left alone, named
// here and in the SUMMARY, per CONTEXT.md's Deferred Ideas list.
//
// LIMITATION, stated and asserted (never left to be discovered): this is NOT
// a tokenizer. A string literal or template literal containing `//` or
// `/* */`-shaped text is affected exactly as if it were a real comment,
// because the regex has no concept of being "inside a string." Every current
// caller scans `.ts`/`.tsx` source for Tailwind class names, identifier
// text, or font-family literals — plain identifiers and class-name strings
// never legitimately contain `//` or `/*`, so this limitation is harmless
// for all of them. A future caller that scans arbitrary USER text (not
// source code) must not reuse this function; see
// `__tests__/strip-comments.test.ts` for the pinned known-imperfect cases.

/**
 * Strips `//` line comments and `/* ... *\/` block comments from TypeScript
 * (or TSX) source text. Preserves the canonical two-replace shape every
 * existing TS-source caller already used
 * (`scripts/verify-token-contract.ts`'s pre-extraction text is the
 * canonical form this function is copied from verbatim), so no caller's
 * existing assertions change meaning.
 *
 * NOT a tokenizer — see the module header's LIMITATION note. A `//` or
 * `/* *\/`-shaped sequence inside a string or template literal is stripped
 * exactly as if it were a real comment.
 */
export function stripComments(source: string): string {
  return source.replace(/\/\*[\s\S]*?\*\//g, '').replace(/\/\/.*$/gm, '')
}
