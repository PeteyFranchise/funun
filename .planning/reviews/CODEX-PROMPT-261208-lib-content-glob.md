# Codex prompt — the `lib/` content glob: who owns it, and when

**Sent 2026-12-08.** Fourth open question from Phase 42.1 research. Archived per the
standing rule.

---

## The prompt as sent

Phase 42.1 research found a live defect I need placed correctly. It is small, it is
real, and it sits exactly on the boundary of the phase.

**Answer in ONE fenced code block.**

### The defect

`tailwind.config.ts:9`:

```js
content: ['./app/**/*.{ts,tsx}', './components/**/*.{ts,tsx}'],
```

**`lib/` is not in the glob, so any Tailwind class written there compiles to
nothing.** Verified live: all four Playbook markdown callout tints are absent from
the compiled stylesheet.

**The same file's own comment contradicts it**, claiming the 356 slash-opacity
usages span *"app/, components/ and lib/"*. The `lib/` ones have never produced CSS.

### The blast radius, measured rather than guessed

I expected "unknown." It is narrow:

| | |
|---|---|
| files in `lib/` writing **real** Tailwind | **1** — `lib/playbook/markdown-components.tsx` |
| distinct utility classes in it | **63**, none currently compiled |
| rendered to users? | **yes** — `components/playbook/MarkdownDoc.tsx`, `DigestPanel.tsx` |

Every other `lib/` hit I found was a **false positive**: `border-radius` and
`text-decoration` inside inline-CSS strings in email templates, which are not
Tailwind at all.

### The part that makes this interesting rather than clerical

Those 63 classes are not token-based in one voice. They mix:

```
bg-[color:var(--panel)]        border-[color:var(--border)]     <- admin .fncon vocabulary
bg-[#F59E0B0F]                 border-[#F59E0B]                 <- arbitrary hex, the callouts
border-l-[3px]  leading-[1.1]  leading-[1.6]                    <- arbitrary non-colour
```

**`--panel` and `--border` are `.fncon`'s vocabulary — the exact vocabulary your
Phase 42.1 ruling says to promote into the canonical contract.** So the Playbook
markdown renderer was written against the contract 42.1 is about to formalise, and
none of it has ever rendered.

The callout tints, by contrast, are arbitrary hex (`#60A5FA`, `#34D399`, `#F59E0B`,
`#FB7185`) and sit outside any contract.

### Context that constrains the answer

Your Phase 42.1 ruling (`CODEX-RESPONSE-261208-phase-42.1-rediscuss.md`) scoped
42.1 as **token-contract reconciliation and d9 wiring**, with the artist port in
42.2 and artist light in 42.3. You also required a **reproducible inventory that
classifies definitions, aliases, tests and rendered consumers separately** — and
these 63 classes are a category that inventory must get right: *written, rendered by
a component, and compiled to nothing.*

This repository has shipped **four structurally-green controls that enforced
nothing**, and research found **six further live invisible defects** in passing,
of which this is one.

### The questions

1. **Does the glob fix belong in 42.1, in its own task, or somewhere else
   entirely?** It is one line. But adding `lib/` generates 63 class rules that have
   been absent for months, which is a visual change to a shipped surface, and 42.1
   is explicitly *not* the phase that changes how things look.

2. **Should the fix and the visual change be separated?** I can add the glob and
   simultaneously neutralise the newly-live classes, then let a later phase decide
   what the Playbook should look like. That is more steps but keeps "make the build
   see the file" apart from "change a rendered surface."

3. **Do the callout tints get tokens, and in which phase?** They are arbitrary hex
   on a surface that otherwise consumes `--panel`/`--border`. Folding them into the
   canonical contract is tempting while the contract is being defined, but it is
   scope creep into a phase you deliberately made small.

4. **What should the inventory do with a class that is written and rendered but
   never compiled?** It is not a "rendered consumer" in any useful sense, and
   counting it as one would make the burn-down lie in the optimistic direction.
   Should uncompiled classes be their own bucket, and should their existence fail a
   gate rather than merely appear in a report?

5. **Is there a general guard?** A class written outside the content glob fails
   silently and forever. Nothing in lint, typecheck, or the 744-suite test run
   notices. Is there a check worth adding — and if so, how does it avoid being a
   fifth structurally-green one?

I will do the implementation work. I need the placement.
