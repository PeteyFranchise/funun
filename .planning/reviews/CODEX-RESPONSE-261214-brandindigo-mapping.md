# Codex response — O-1 CLOSED: brandindigo maps by rendered role, 3 doing / 6 people

**Received 2026-12-14.** Paired with `CODEX-PROMPT-261211-brandindigo-mapping.md`.
Owner deferred this decision to Codex; it is recorded as **O-1 CLOSED** in
`42.2-CONTEXT.md`.

## The mapping

| usage | canonical role |
|---|---|
| `MicroReactionBar` selected border and fill | **people** |
| `CollaboratorPicker` "Add new collaborator" | **doing** |
| `CollaboratorForm` invitation callout border and fill | **people** |
| `CollaboratorForm` "Invite instead" action | **doing** |
| `CollaboratorIdentityLabel` linked handle | **people** |
| `CollaboratorIdentityLabel` unlinked handle | **people** |
| Route "View original" action | **doing** |

**3 usages → `doing` · 6 → `people` · 0 → a neutral surface role.** Seven sites, nine
usages, because two sites carry both a border and a fill.

## Where my own reading was wrong

I proposed three action usages → `doing`, the two handles → `people`, and the
reaction-selected state → `people`. The first three were right and the reaction call was
right.

**I was wrong about the invitation callout.** I read
`border-brandindigo/20 bg-brandindigo/5` as an accent used as a surface wash and expected
D-8's *"neutral translucent fill → an ink role with alpha"* to neutralise it. The ruling
says no: its **content** is specifically about inviting a collaborator and letting that
person supply identity information, which is a real people-domain meaning. So
`border-theme-people/20` and `bg-theme-people/5`, with the action inside it still
`text-theme-doing`.

The precedent that follows is worth more than the mapping:

- generic explanatory information with no domain meaning → **neutral ink wash**
- information specifically about people, collaborators or identity → **people wash**
- the action available inside either panel → **doing**

With an explicit guard: *"Do not turn every informational box blue merely because this
one qualifies."* The adjacent legal-name guidance callout stays the neutral comparison.

## The three rulings that bind beyond the mapping

**Q1 — fanning across two accents is the correct outcome, not an exception.**
`brandindigo` is an overloaded implementation token, not a semantic role; mapping all
nine to one accent would preserve its old hue grouping while carrying its ambiguity into
the new contract. **Record all nine individually. Do not record a global equation** such
as "brandindigo = people". The selected reaction keeps its meaning from the filled
background, stronger border and `aria-pressed` — *"The colour family identifies the
social domain; it does not have to carry selection alone."*

**Q3 — linked and unlinked handles stay the same colour.** The datum is a person
identifier whether or not the viewer can open a profile, and *"changing its colour based
on clickability would make navigation capability look like a change in the datum's
meaning."* The underline and hover carry the affordance. My lean was right.

**Q4 — decide the principle globally, apply it to this surface only.** The rule is that
`brandindigo` **has no one-to-one canonical replacement** and every consumer must be
classified by rendered purpose. 42.2 applies it to its nine. *"The repo-wide count
demonstrates why a global find-and-replace is forbidden; it does not expand Phase 42.2 to
76 files."*

## Q5 — brandfuchsia is not decided here, and the pair need not retire together

Zero room consumers means there is no 42.2 mapping to make. Record it as a known
surviving legacy token with 27 repo-wide usages, routed to a later inventory. **Their
shared origin does not give them shared current semantics** — `brandindigo` became an
overloaded standalone accent while `brandfuchsia` is still heavily associated with
surviving gradients elsewhere. The room has retired both as gradient endpoints because it
has no surviving gradient consumer: **surface-local retirement, not repository-wide
definition retirement.**

## Q6 — the comments are incomplete, not false, and my framing was too strong

I asked whether `// gradient start` was "lying". It is not: **surviving gradients outside
the room still consume both tokens**, so the comments describe live behaviour. But the
`brandindigo` comment is **materially incomplete** and invites exactly the one-to-one
mapping error O-1 exposed. Correct the wording without changing either value or deleting
either definition:

```
brandindigo: '#818CF8', // legacy brand-gradient start; also overloaded as a general accent
brandfuchsia: '#D946EF', // legacy brand-gradient end; still used by surviving gradients
```

**Do not label either token globally retired. Do not say `brandindigo` means `doing` or
`people`.** Its defining fact is that it is overloaded and must be migrated per rendered
role.

## Scope unchanged

No typeface work, no root-variable repointing, no legacy-definition deletion, and no
change to `Topbar` follows from this ruling.
