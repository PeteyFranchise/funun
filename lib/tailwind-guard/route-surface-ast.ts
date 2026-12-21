// ─── Route-surface AST primitives (42.4) ────────────────────────────────
//
// WHY AN AST AND NOT A GREP, stated as the finding that forced it:
// `app/(artist)/deals/page.tsx:1` imports `redirect` from `next/navigation`
// for its auth guard (`:32`, `:38`) and then renders a 125-line server
// component. An import-based redirect detector calls that a redirect and is
// wrong. Every predicate in this file is therefore answered from the parsed
// syntax tree — "does this module contain a JSX element", "is this
// identifier the binding imported from next/navigation", "what literal was
// that binding called with" — never from the presence of a name in the
// file's bytes.
//
// WHY THIS FILE DOES NOT BLANK COMMENTS, and must not grow a copy of the
// handler that does: the class-text scanning below reads STRING AND
// TEMPLATE LITERALS out of the AST. A comment is not a literal, so comment
// text cannot reach the corpus at all — the property
// `blankCommentsPreservingPositions` exists to guarantee is obtained here
// structurally instead. `surface-closure.ts:109` still holds the only copy
// of that function in the repository (42.3 exports it; that export is
// parked in PR #255). A second copy is what produced the 65% undercount
// recorded in 42.2-SURFACE-HANDOFF-TEMPLATE.md §7.
//
// NO jsdom, directly or transitively: this module imports only `typescript`
// and node builtins, so it is loadable under Jest's CJS loader.

import { readFileSync } from 'node:fs'
import * as ts from 'typescript'

// ─── Parsing ────────────────────────────────────────────────────────────

export function parseRouteText(text: string, fileName: string): ts.SourceFile {
  return ts.createSourceFile(fileName, text, ts.ScriptTarget.Latest, true, ts.ScriptKind.TSX)
}

export function parseRouteFile(absPath: string): ts.SourceFile {
  return parseRouteText(readFileSync(absPath, 'utf8'), absPath)
}

function lineOf(sf: ts.SourceFile, pos: number): number {
  return sf.getLineAndCharacterOfPosition(pos).line + 1
}

// ─── JSX population ─────────────────────────────────────────────────────

export type JsxFinding = { line: number; tag: string }

/** Every JSX element, self-closing element or fragment in the module. A
 * module with an empty result renders nothing of its own. */
export function findJsxElements(sf: ts.SourceFile): JsxFinding[] {
  const out: JsxFinding[] = []
  const visit = (node: ts.Node): void => {
    if (ts.isJsxSelfClosingElement(node)) {
      out.push({ line: lineOf(sf, node.getStart(sf)), tag: node.tagName.getText(sf) })
    } else if (ts.isJsxOpeningElement(node)) {
      out.push({ line: lineOf(sf, node.getStart(sf)), tag: node.tagName.getText(sf) })
    } else if (ts.isJsxOpeningFragment(node)) {
      out.push({ line: lineOf(sf, node.getStart(sf)), tag: '<>' })
    }
    ts.forEachChild(node, visit)
  }
  visit(sf)
  return out
}

/** Names of locally declared functions whose body contains JSX — the
 * module's own rendered component population. A redirect route must have
 * none; `deals` has `DealsPage` and so is `rendered`. */
export function findLocalRenderedComponents(sf: ts.SourceFile): { name: string; line: number }[] {
  const out: { name: string; line: number }[] = []
  const containsJsx = (node: ts.Node): boolean => {
    let found = false
    const walk = (n: ts.Node): void => {
      if (found) return
      if (
        ts.isJsxElement(n) ||
        ts.isJsxSelfClosingElement(n) ||
        ts.isJsxFragment(n)
      ) {
        found = true
        return
      }
      ts.forEachChild(n, walk)
    }
    walk(node)
    return found
  }

  const visit = (node: ts.Node): void => {
    if (ts.isFunctionDeclaration(node) && node.body && containsJsx(node.body)) {
      out.push({
        name: node.name ? node.name.text : '(anonymous function declaration)',
        line: lineOf(sf, node.getStart(sf)),
      })
    } else if (
      ts.isVariableDeclaration(node) &&
      node.initializer &&
      (ts.isArrowFunction(node.initializer) || ts.isFunctionExpression(node.initializer)) &&
      containsJsx(node.initializer)
    ) {
      out.push({ name: node.name.getText(sf), line: lineOf(sf, node.getStart(sf)) })
    }
    ts.forEachChild(node, visit)
  }
  visit(sf)
  return out
}

// ─── Import bindings ────────────────────────────────────────────────────

export type ImportedBinding = { imported: string; local: string; line: number }

/** Named import bindings this module takes from `moduleSpecifier`,
 * reporting the LOCAL name — so a renamed import (`redirect as go`) is
 * followed to the identifier actually called. */
export function findNamedImportBindings(sf: ts.SourceFile, moduleSpecifier: string): ImportedBinding[] {
  const out: ImportedBinding[] = []
  for (const stmt of sf.statements) {
    if (!ts.isImportDeclaration(stmt)) continue
    if (!ts.isStringLiteral(stmt.moduleSpecifier)) continue
    if (stmt.moduleSpecifier.text !== moduleSpecifier) continue
    const clause = stmt.importClause
    if (!clause || !clause.namedBindings || !ts.isNamedImports(clause.namedBindings)) continue
    for (const el of clause.namedBindings.elements) {
      out.push({
        imported: (el.propertyName ?? el.name).text,
        local: el.name.text,
        line: lineOf(sf, el.getStart(sf)),
      })
    }
  }
  return out
}

// ─── Call sites ─────────────────────────────────────────────────────────

export type CallFinding = { line: number; literalArgument: string | null; argumentText: string }

/** Every call expression whose callee is the bare identifier `localName`.
 * `literalArgument` is the first argument's text when and only when it is a
 * string literal — a computed destination is reported as `null` rather than
 * guessed at. */
export function findCallsToIdentifier(sf: ts.SourceFile, localName: string): CallFinding[] {
  const out: CallFinding[] = []
  const visit = (node: ts.Node): void => {
    if (ts.isCallExpression(node) && ts.isIdentifier(node.expression) && node.expression.text === localName) {
      const first = node.arguments[0]
      const isLiteral =
        first !== undefined && (ts.isStringLiteral(first) || ts.isNoSubstitutionTemplateLiteral(first))
      out.push({
        line: lineOf(sf, node.getStart(sf)),
        literalArgument: isLiteral ? (first as ts.StringLiteralLike).text : null,
        argumentText: first ? first.getText(sf) : '(no argument)',
      })
    }
    ts.forEachChild(node, visit)
  }
  visit(sf)
  return out
}

// ─── JSX attributes ─────────────────────────────────────────────────────

export type AttributeFinding = { line: number; value: string | null; onTag: string }

/** Every JSX attribute named `attrName`, with its literal value when it has
 * one. Used to count the print island's `data-surface-policy` declaration. */
export function findJsxAttributes(sf: ts.SourceFile, attrName: string): AttributeFinding[] {
  const out: AttributeFinding[] = []
  const visit = (node: ts.Node): void => {
    if (ts.isJsxAttribute(node) && node.name.getText(sf) === attrName) {
      let value: string | null = null
      const init = node.initializer
      if (init && ts.isStringLiteral(init)) value = init.text
      else if (
        init &&
        ts.isJsxExpression(init) &&
        init.expression &&
        (ts.isStringLiteral(init.expression) || ts.isNoSubstitutionTemplateLiteral(init.expression))
      ) {
        value = init.expression.text
      }
      let onTag = '(unknown)'
      const parent = node.parent
      if (parent && ts.isJsxAttributes(parent)) {
        const owner = parent.parent
        if (ts.isJsxOpeningElement(owner) || ts.isJsxSelfClosingElement(owner)) {
          onTag = owner.tagName.getText(sf)
        }
      }
      out.push({ line: lineOf(sf, node.getStart(sf)), value, onTag })
    }
    ts.forEachChild(node, visit)
  }
  visit(sf)
  return out
}

// ─── Literal corpus — comment-free by construction ──────────────────────

export type LiteralCorpus = {
  /** Every string/template literal text in the module, one literal per
   * corpus entry, newline-joined. Comments cannot appear here: a comment is
   * trivia, not a literal node. */
  text: string
  /** Maps a 1-based corpus line back to the 1-based real source line. */
  realLine: (corpusLine: number) => number
  /** How many literal nodes contributed — the non-vacuity figure. */
  literalCount: number
}

export function buildLiteralCorpus(sf: ts.SourceFile): LiteralCorpus {
  const pieces: string[] = []
  const anchors: { corpusStart: number; realStart: number }[] = []
  let corpusLine = 1

  const push = (text: string, pos: number): void => {
    anchors.push({ corpusStart: corpusLine, realStart: lineOf(sf, pos) })
    pieces.push(text)
    corpusLine += text.split('\n').length
  }

  const visit = (node: ts.Node): void => {
    if (ts.isStringLiteral(node) || ts.isNoSubstitutionTemplateLiteral(node)) {
      push(node.text, node.getStart(sf))
    } else if (ts.isTemplateExpression(node)) {
      push(node.head.text, node.head.getStart(sf))
      for (const span of node.templateSpans) {
        push(span.literal.text, span.literal.getStart(sf))
      }
    } else if (ts.isJsxText(node)) {
      push(node.text, node.getStart(sf))
    }
    ts.forEachChild(node, visit)
  }
  visit(sf)

  const text = pieces.join('\n')
  return {
    text,
    literalCount: anchors.length,
    realLine: (line: number) => {
      let best = anchors[0]
      for (const a of anchors) {
        if (a.corpusStart <= line) best = a
        else break
      }
      if (!best) return line
      return best.realStart + (line - best.corpusStart)
    },
  }
}

export function corpusLineOfOffset(corpusText: string, offset: number): number {
  return corpusText.slice(0, offset).split('\n').length
}
