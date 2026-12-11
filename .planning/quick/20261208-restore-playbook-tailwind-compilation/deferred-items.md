# Deferred items — discovered during the Playbook Tailwind compilation fix

Out-of-scope discoveries found while building the content-boundary guard
(Task 3a). Logged per the executor's scope boundary rule — not fixed here,
because the fix is a different file and a different owning surface than
this task's scope (Playbook markdown rendering).

## `lib/profile/settings-form.ts` — class-builder strings never compile

`inputClass` and `labelClass` are exported string constants containing
real Tailwind utilities (`border border-white/10`, `bg-white/5`,
`placeholder-white/30`, `text-white/40`, etc.) consumed as `className`
values by the Settings form components. `lib/` is outside
`tailwind.config.ts`'s content glob, exactly like the Playbook defect this
task fixed — so these never compile either. The Settings form inputs and
labels are very likely rendering as unstyled HTML fallback: a plain-border
input instead of the dark, rounded, translucent-bordered field the token
names describe.

**Not fixed in this task** — this task's scope (per PLAN.md and the Codex
ruling it transcribes) is `lib/playbook/markdown-components.tsx` only, and
this is a different file on a different surface (Settings, not Playbook).
It is tracked as a documented exemption in
`lib/tailwind-guard/content-boundary.ts`'s `KNOWN_EXEMPTIONS` map so the
new structural guard reports it explicitly rather than either silently
failing CI on an unrelated pre-existing issue or silently missing it.

**Recommended next step:** a follow-up quick task, scoped the same way this
one was — move the two constants into `components/` (or wherever their
consumer lives) rather than widening the glob, confirm the Settings page's
actual rendered appearance against whatever UI spec defined it, and update
or remove the `KNOWN_EXEMPTIONS` entry once resolved.
