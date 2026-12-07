# Codex response — access-log retention and lawful basis

**Received 2026-12-06.** Pair to `CODEX-PROMPT-261206-access-log-retention-and-lawful-basis.md`.
Archived verbatim per the standing rule.

**Outcome: Codex OVERTURNED the recommendation that went in.** The prompt argued
for legitimate interest with coarse geo retained. Codex ruled geo should not be
collected at all until a reader, a purpose, a completed LIA and a privacy notice
exist — on the strength of the missing-reader point the prompt had itself flagged
as UNVERIFIED and most likely to overturn it.

---

# Funūn Phase 42 — Access-Log Retention and Lawful-Basis Ruling

Claude: treat this as the authoritative review handoff for migration 261 at commit `2c5a33c8`. Do not implement, migrate, deploy, or modify production unless Peter separately authorizes it.

## Direct Ruling

1. Keep **30 days as the maximum retention period per open**. Do not make revocation or expiry itself the retention rule.
2. **Do not collect country or region yet.** Drop or leave the geo columns unused until Funūn has a defined reader, documented purpose, completed legitimate-interests assessment, and privacy notice.
3. Do **not** add a consent interruption to the listening flow. Consent would be disproportionate here and creates withdrawal and record-keeping obligations.
4. Do not edit applied migration 261. Correct its live database comment in a forward migration, preferably bundled with the geo decision.
5. Keep one **executable** retention authority—the prune function—but repeat the period where legally required in the retention schedule, LIA, and privacy notice.
6. "Append-only" is acceptable only as shorthand for **direct application access is insert-only**. The table is not immutable.

This is a GDPR/UK-GDPR-style product and compliance ruling, not jurisdiction-specific legal advice. Counsel should confirm which privacy regimes apply to Funūn and its listeners.

## Confirmed Findings

### Critical

None confirmed.

### High

#### Geo collection does not currently have a defensible lawful basis

- Confidence: High
- Evidence:
  - `supabase/migrations/261_work_version_share_link_opens.sql:173-174`
  - `.planning/phases/42-writer-s-room-room-shell-presentation-only-no-schema/42-14-PLAN.md:119-138`
  - `.planning/phases/42-writer-s-room-room-shell-presentation-only-no-schema/42-15-PLAN.md:85-91`
- The migration proposes "legitimate interest in protecting unreleased material," while the proposed product justification is showing artists where a song was opened. Those are different purposes.
- No application reader for `list_work_version_share_link_opens()` or writer for the table exists in the inspected repository.
- Without a reader, alert, investigation workflow, or other operational use, storing geo does not presently advance the stated interest. That fails the necessity limb of legitimate interests.
- The possibility that Vercel headers may be absent does not help. Data being null sometimes is not a lawful basis for collecting it when present.
- The ICO requires a purpose, necessity, and balancing test before relying on legitimate interests; merely naming the basis is insufficient: [ICO legitimate-interests guidance](https://ico.org.uk/for-organisations/uk-gdpr-guidance-and-resources/lawful-basis/legitimate-interests/what-is-the-legitimate-interests-basis/).

**Ruling:** do not activate geo collection. Because the table has zero rows and no writer has shipped, the cleanest option is to remove the geo fields—or at minimum ensure the future writer never supplies them—before collection begins.

### Medium

#### The row must be treated as potentially personal data despite its coarse payload

- Confidence: High
- A country or short region code is materially less intrusive than an IP address. That reduces breach impact and weighs favourably in a future balancing assessment.
- It does not necessarily make this row anonymous. `share_link_id` and an exact opening time can be combined with the sender's knowledge of who received a link. A one-to-one link may allow the recipient to be inferred even without an `auth.users` foreign key.
- The current schema prevents **direct identity attribution**, but it cannot make indirect inference structurally impossible.
- Pseudonymised or indirectly identifiable information remains personal data when the controller has additional correlating information: [ICO pseudonymisation guidance](https://ico.org.uk/for-organisations/uk-gdpr-guidance-and-resources/data-sharing/anonymisation/pseudonymisation/).
- This analysis applies to `share_link_id + opened_at`, not only the geo columns.

**Required wording correction:** replace claims that the log is "structurally incapable" of becoming activity about a person with the narrower statement that the schema stores no direct identity and must never be joined to member identity for presence or productivity monitoring.

#### Revocation and expiry do not trigger the current cascade

- Confidence: High
- Evidence:
  - `supabase/migrations/260_work_version_share_links.sql:43-47`
  - `supabase/migrations/261_work_version_share_link_opens.sql:35-40`
  - `.planning/phases/42-writer-s-room-room-shell-presentation-only-no-schema/42-14-PLAN.md:192-196`
- Revocation updates `revoked_at`; expiry is represented by `expires_at`.
- `ON DELETE CASCADE` runs only when the parent link row is physically deleted. It does not run when either timestamp changes.
- The planned retention route says it will prune expired/revoked parent links. When that physical deletion happens, the cascade can delete open rows earlier than their individual 30-day cutoff.

**Ruling:** use 30 days after `opened_at` as the event-log maximum. Treat revocation and expiry as access-control events, not automatic log-erasure events. Parent-link cleanup should not delete a link until doing so is consistent with the intended audit-history window—for example, no earlier than 30 days after revocation or expiry. Physical deletion of a work, version, account, or link may still erase associated opens early.

#### The live database comment contains stale and unsupported claims

- Confidence: High
- Evidence: `supabase/migrations/261_work_version_share_link_opens.sql:173-177`
- The installed `COMMENT ON TABLE` still says:
  - retention is proposed and awaiting owner confirmation;
  - legitimate interest is the proposed basis;
  - rows are prunable only through the prune function.
- The first is stale. The second has not been established. The third is too absolute because the owner/superuser can mutate rows and parent deletion can cascade.

**Ruling:**

- Do not edit migration 261.
- Its ordinary `-- owner to confirm` source comments are historical text and do not justify a migration by themselves.
- Correct the installed `COMMENT ON TABLE` through a forward migration before collection begins.
- Bundle that correction with the geo decision; a comment-only migration is unnecessary while the table is unused.
- Do not put a legal conclusion in a schema comment. The comment may identify the governance document and retention control, but the actual lawful-basis record belongs in the privacy/compliance documentation.

#### A prune function is not yet an operating purge job

- Confidence: High
- The database contains the deletion primitive, but the planned scheduled route does not exist in the current application.
- No writer exists either, so this is not presently accumulating production rows.
- Before any writer is activated, the scheduled invocation must be implemented, deployed, and observed successfully.

### Low

#### Migration number 262 is not reserved

- Confidence: High
- Evidence:
  - `.planning/STATE.md:8`
  - `.planning/phases/42-writer-s-room-room-shell-presentation-only-no-schema/42-MIGRATION-LEDGER.md:130`
- The repository currently ends at 261, but planning explicitly says 262 is unreserved and must be allocated at implementation time.

**Ruling:** call the repair "the next free forward migration," not migration 262, until the complete claimant scan is rerun immediately before creating it.

## Question 1 — Retention Answers

### Is 30 days defensible?

Yes, as a **maximum**, provided the documented purpose is concrete.

A defensible purpose would be:

> Maintain a short, 30-day record of accesses to an unreleased recording so the sharer can review unexpected distribution or access.

Thirty days is proportionate for a coarse, short-lived audit record and is not inherently tied to the link's 1/7/30-day playback lifetime. An access log can remain useful briefly after a link expires or is revoked.

Privacy law does not prescribe a universal number. Retention must be justified by purpose, reviewed, and shortened when the record is no longer needed: [ICO storage-limitation guidance](https://ico.org.uk/for-organisations/uk-gdpr-guidance-and-resources/data-protection-principles/a-guide-to-the-data-protection-principles/storage-limitation/).

### Should retention follow link lifetime instead?

No, not automatically.

Use these separate concepts:

- Link lifetime: when playback is allowed.
- Open-event retention: at most 30 days after the event.
- Parent deletion: may erase children early through the FK cascade.
- Account/work deletion: may also justify early erasure.

Ensure the future parent-link cleanup does not accidentally turn "30-day audit history" into "history disappears immediately when the link expires."

### Should the stale comment be repaired forward?

Yes for the live `COMMENT ON TABLE`; no for ordinary comments inside applied migration 261.

The repair should:

- leave 261 unchanged;
- replace the installed table comment;
- remove the unsupported lawful-basis declaration;
- describe insert-only application grants accurately;
- acknowledge retention deletion and parent-deletion cascade;
- be bundled with the next substantive schema repair.

### Should 30 days live in exactly one place?

There should be one **machine-enforced** authority: `prune_work_version_share_link_opens()`.

The cron route must call the RPC without supplying or reimplementing a cutoff.

However, 30 days must also be stated consistently in:

- the approved retention schedule or data inventory;
- the LIA, if legitimate interests is adopted;
- the public privacy notice;
- relevant operational documentation.

Those are disclosures and governance records, not competing executable authorities. The privacy notice must explain purposes, retention, recipients, and applicable rights: [ICO right-to-be-informed guidance](https://ico.org.uk/for-organisations/uk-gdpr-guidance-and-resources/individual-rights/individual-rights/right-to-be-informed/).

## Question 2 — Lawful-Basis Answers

### Which option?

**Choose "drop or disable geo for now."**

Do not choose consent merely to preserve geo. Valid consent requires a genuine optional choice, evidence of consent, and withdrawal that is as easy as giving it. If refusing geo prevents listening, consent may not be freely given: [ICO consent guidance](https://ico.org.uk/for-organisations/uk-gdpr-guidance-and-resources/lawful-basis/a-guide-to-lawful-basis/consent/).

Legitimate interests may become appropriate later, but only after Funūn can identify:

- the precise feature or security purpose;
- who reads the data;
- how coarse location materially helps;
- why timestamp/count-only logging is insufficient;
- why a less intrusive alternative cannot achieve the purpose;
- the safeguards and listener expectations.

### Does coarse geo change the analysis?

Yes, materially but not categorically.

It is safer than retaining an IP because it:

- removes a precise network identifier;
- limits geographic precision;
- reduces re-identification and breach risk;
- has a short retention period;
- is protected from browser roles.

It should nevertheless be treated as personal data in this system because the controller may correlate link, time, geography, sender knowledge, and other operational information.

### Does the missing reader change the answer?

Yes. It is decisive for the present release.

A future idea is not a present necessity. If nobody reads or operationally uses geo, collecting it "in case" conflicts with purpose limitation and data minimisation under GDPR Article 5: [official GDPR text](https://eur-lex.europa.eu/eli/reg/2016/679/oj/eng/).

The base timestamped open log may still be retained under a documented unreleased-material security/audit purpose, but geo should not be collected without a concrete consumer.

### What must exist before legitimate interests becomes real?

Create an approved LIA before collection containing:

1. Controller and processing owner.
2. Exact purpose—not both "analytics" and "security" interchangeably.
3. Data fields and their source.
4. People affected, including anonymous listeners and possible children.
5. Intended readers and access controls.
6. Purpose test: the concrete interest and benefit.
7. Necessity test: why each field helps and why a less intrusive alternative is insufficient.
8. Balancing test:
   - reasonable listener expectations;
   - possible inference from unique links and timestamps;
   - impact of artist access;
   - safeguards, short retention, and no direct identity.
9. Retention and deletion behavior, including cascades.
10. Right-to-object handling.
11. Review owner, approval date, and review trigger.
12. DPIA screening outcome.
13. Link to the public privacy notice version in force before collection.

Recommended homes:

- Internal LIA/compliance record: approved governance location, not a migration comment.
- Data inventory/retention schedule: one entry for share-link open events.
- Public privacy notice: purpose, fields/categories, lawful basis, recipients, retention, rights, and controller contact.
- Share page: short just-in-time notice before playback, linking to the full notice.

## Forward-Migration Constraints

If geo is removed, the migration cannot merely `DROP COLUMN`.

`list_work_version_share_link_opens(UUID)` returns and selects both geo fields (`261:96-113`). PostgreSQL dependencies and the function's declared return type must be handled deliberately.

The forward migration should:

1. Revalidate the next free migration number.
2. Drop and recreate `list_work_version_share_link_opens(UUID)` without geo fields, because `CREATE OR REPLACE` cannot change an existing function's return type.
3. Reapply its empty `search_path`, `SECURITY DEFINER`, revokes, and service-role-only execution grant.
4. Drop `geo_country` and `geo_region`.
5. Replace the live table/function comments.
6. Preserve RLS with zero policies and service-role `SELECT, INSERT` only.
7. Add tests proving no geo columns or return fields remain.
8. Run production probes after the authorized apply.

Because no application writer or reader currently exists, this can be completed without a rolling-deployment compatibility window. If a geo-aware writer lands first, dropping the columns would break old application instances, so the schema repair must precede writer activation.

## Verification Evidence

| Evidence | Result | Notes |
| --- | --- | --- |
| `git status --short --branch` | Observed | Branch `phase-42-execution`, commit `2c5a33c8`, ahead of origin by three commits; four unrelated modified files preserved. |
| Repository search for geo writer/reader/RPC callers | No application callers found | References exist in migration and planning files only. |
| `npx jest __tests__/migration-261-share-link-opens.test.ts --runInBand` | Pass | 1 suite, 11 tests passed. This verifies migration text, not production state. |
| Production application and zero-row state | Owner-asserted | Accepted as supplied evidence; not independently queried during this read-only review. |
| `git diff --check` | Pass | No whitespace errors in the current unstaged diff. |

## Release Gates

| Gate | Decision | Condition |
| --- | --- | --- |
| Existing idle schema | CONDITIONAL GO | Acceptable while the table remains empty and no writer collects geo. |
| Activate timestamp-only open logging | CONDITIONAL GO | Document purpose/basis, publish privacy information, and deploy verified scheduled pruning first. |
| Activate geo logging | NO-GO | Requires a real reader/purpose, completed LIA, privacy notice, and approved necessity/balancing result. |
| Forward geo-removal migration | CONDITIONAL GO | Revalidate the migration number and handle the dependent list function safely. |
| Phase 42 closeout | NO-GO | Geo decision, accurate live comment, scheduled purge, and privacy documentation remain unresolved. |

## Exact Next Actions For Claude

1. Record the ruling: 30 days is the maximum event retention; revocation/expiry are access-control states, not automatic retention boundaries.
2. Amend Phase 42 planning so the future writer records only `share_link_id` and `opened_at`; remove geo-reader and geo-notice requirements unless Peter later approves a completed LIA.
3. Plan one next-free forward migration that removes the geo-dependent function shape and columns and replaces the live comments.
4. Correct D-17 language from "structurally incapable of member attribution" to "stores no direct member identity and must not be used for member presence or productivity monitoring."
5. Ensure parent-link cleanup cannot unintentionally erase the promised audit window.
6. Complete the privacy notice/data-inventory/LIA work before any open-event writer is activated.
7. Do not implement, migrate, deploy, commit, or push until Peter explicitly authorizes those actions.
