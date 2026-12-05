# Requirements: Funūn — Wave 4: The Green Room (v1.2)

**Defined:** 2026-07-03
**Core Value:** Funūn is where an independent artist's whole career lives — and where the industry comes to find them. The Green Room turns a profile into a professional identity and a network: artists connect with producers, supervisors, A&R, and execs, and real relationships — not just tools — are what keep them on the platform.

## v1 Requirements

Requirements for this milestone. Each maps to roadmap phases.

### Profile (rich member identity)

- [x] **PROFILE-01**: User can view a rich profile header — banner, avatar with online presence dot, name, pronouns, verified badge, and multi-role badges with the lead role highlighted
- [x] **PROFILE-02**: User can add a custom title alongside standard industry roles (Artist, Producer, Songwriter, Music Supervisor, A&R, Exec)
- [x] **PROFILE-03**: User can set a location and sees their tenure ("On Funūn since [year]") on their profile
- [x] **PROFILE-04**: User can set "Open to" availability status (sync licensing, co-writes, features, brand deals) and it displays as chips on their profile
- [x] **PROFILE-05**: User can pin one release as a "Featured" spotlight on their profile
- [x] **PROFILE-06**: User sees a stats sidebar (followers, monthly listeners, placements, avg. readiness) on any profile
- [x] **PROFILE-07**: User sees a releases grid with readiness rings on any profile
- [x] **PROFILE-08**: Profile owner sees Edit profile / Share / View analytics actions; visitors see Follow / Message / more-options instead
- [x] **PROFILE-09**: User can upload and edit their own banner and avatar images

### Discover (search & discovery)

- [ ] **DISCOVER-01**: User can search for members by name, role, or keyword via a global search bar
- [ ] **DISCOVER-02**: User can filter search/discovery results by role, "Open to" status, location, and genre
- [ ] **DISCOVER-03**: User can browse a Discover tab organized by role category and genre
- [x] **DISCOVER-04**: User can browse a Network tab showing people they follow, are connected with, or have pending requests with

### Feed (network activity & exploration)

- [ ] **FEED-01**: User can click "The Green Room" from the left-side app navigation and land on a Green Room feed that shows recent public activity from members they follow, are connected with, and discoverable public members
- [ ] **FEED-02**: Feed items include enough actor context to drive exploration: avatar, name, role, handle, activity type, timestamp, and a link to the relevant profile/release/thread
- [ ] **FEED-03**: User can take lightweight actions from feed cards where appropriate: follow/connect/message/view profile/open release, without needing to start from search
- [ ] **FEED-04**: Feed reads run server-side and exclude blocked members, non-public profiles, and activity the viewer is not allowed to see
- [ ] **FEED-05**: Feed layout reserves clearly labeled promotional/sponsored placement slots for future monetization, without shipping paid ad buying or targeting in v1
- [ ] **FEED-06**: The Green Room destination can also be surfaced from secondary entry points, such as the authenticated header or dashboard cards, without creating duplicate feed logic or competing routes
- [ ] **FEED-07**: User can create posts from a guided composer that feels like a simple "Share an update" box but stores a structured post type such as general update, collaborator request, release announcement, question, win/milestone, feedback request, or opportunity/need
- [ ] **FEED-08**: User can set post visibility to Public, Followers, Connections, Draft, or Custom Audience, with server-enforced audience checks
- [ ] **FEED-09**: Custom Audience supports relationship, role, genre, location, and specific-person targeting with safety limits, capped complexity, and clear "Visible to..." labels
- [ ] **FEED-10**: Feed ranking is smart but transparent, using relationship strength, freshness, and relevance while labeling why items appear
- [ ] **FEED-11**: Admins can curate featured/sponsored placements for members, public releases/projects, opportunities/open calls, partner cards, curated programs, or future paid placements
- [ ] **FEED-12**: Users can leave lightweight comments on feed posts and react with Like, Love, Fire, Congrats, Inspired, Helpful, or Interested
- [ ] **FEED-13**: Feed posts can attach linked Funūn objects in v1 — profiles, releases/projects, public tracks, or opportunities — while uploaded images are deferred until moderation/reporting is stronger
- [ ] **FEED-14**: Users can repost/share eligible feed content with strong safeguards: clear original attribution, owner-controlled resharing, rate limits, report/remove controls, mute controls, and automatic disappearance when original visibility changes
- [ ] **FEED-15**: Feed updates in real time with gentle controls: new-activity pill, animated insertion, and user-controlled jump-to-new behavior
- [ ] **FEED-16**: Green Room launches with For You, Following, Discover, and Opportunities tabs, with a plan to expand toward specialized tabs later
- [ ] **FEED-17**: Opportunities use a hybrid model: formal opportunities stay in Antenna, while lighter collab/opportunity posts can live in the feed and later graduate into Antenna
- [ ] **FEED-18**: Artists and industry members use the same Green Room structure, but feed ranking/emphasis adapts by role/capability

### Connect (relationship model)

- [x] **CONNECT-01**: User can follow another member (one-way, no approval required)
- [x] **CONNECT-02**: User can send a Connect request to another member; recipient can accept or decline, establishing a mutual connection
- [x] **CONNECT-03**: User can send a message request to a non-connection; recipient can accept (opens a DM thread), decline, or block
- [x] **CONNECT-04**: User is rate-limited on outbound cold message requests (e.g. 10/week) to prevent spam
- [x] **CONNECT-05**: User can message directly, with no request step, once mutually connected

### Notifications

- [x] **NOTIF-01**: User receives a notification for: new follower, connection request, connection accepted, message request, new DM, release comment, endorsement received, and wall post received
- [x] **NOTIF-02**: User sees an unread count badge on the notifications bell, separate from an unread count badge on the messages icon
- [x] **NOTIF-03**: User can view a notification list/panel and mark all as read

### Presence & DMs

- [x] **PRESENCE-01**: User sees an online presence dot on another member's avatar when that member is actively on the platform
- [x] **PRESENCE-02**: User sees "Active now" or "Active X ago" status in the DM widget header
- [x] **PRESENCE-03**: The floating DM widget shows an unread message count badge

### Trust & Safety

- [x] **SAFETY-01**: User can block another member; a blocked member cannot view the blocker's profile, message them, or see them in search/discovery results
- [x] **SAFETY-02**: User can report a member profile or a specific message for admin review
- [x] **SAFETY-03**: Admin can grant a verified badge to a member profile
- [x] **SAFETY-04**: User can set profile visibility (public / connections-only) and can hide their "Open to" status from public view

## v2 Requirements

Deferred to a future release (v1.x). Tracked but not in this milestone's roadmap.

### Presence & DMs

- **PRESENCE-04**: Typing indicator in the DM widget (via a Realtime Broadcast channel, separate from Presence)

### Notifications

- **NOTIF-04**: Digest email (daily/weekly batch) for low-priority notifications
- **NOTIF-05**: "Industry member viewed your profile" notification, shown only for verified/industry-role viewers

## Out of Scope

Explicitly excluded from this milestone. Documented to prevent scope creep.

| Feature | Reason |
|---------|--------|
| Readiness / sync-cleared filters in Discovery | Funūn's real differentiator for supervisors, but member readiness data isn't dense enough yet across the network for the filter to be reliably useful — revisit in v2+ once more releases carry readiness scores |
| AI-assisted discovery recommendations | Requires ML infrastructure and enough network density to avoid a cold-start problem; Wave 5+ |
| Profile analytics view (viewer counts, follower growth over time) | High implementation cost for v1; "View analytics" button is stubbed in the design but not wired up this milestone |
| Automated verified-badge self-application workflow | Admin-manual grant is sufficient at this network size; automate only if volume demands it |
| Group messaging / team channels | Different complexity profile from 1:1 DMs; the "team" use case is already served by the collaborators table and shared vault access |
| Live push notifications (FCM/APNs) | Requires service workers and platform approvals; in-app bell badge covers v1 |
| Industry Round Table (live panels/replays/Q&A) | Distinct feature from the network layer itself; candidate for a follow-on social milestone (see `SEED-001`) |
| Self-serve paid ad buying / targeting | Feed should reserve sponsored placement slots now, but paid campaign creation, targeting, billing, and ad review need their own monetization/safety phase |
| Deep external integrations (Songstats, Buffer API push, Meta/TikTok OAuth publishing, SoundCloud/Bandsintown/YouTube) | Belongs to the originally-planned "deep integrations" Wave 4 track, not the social-layer track this milestone follows |
| Pulling live Spotify/SoundCloud stats automatically into the stats sidebar | OAuth scope creep; self-reported stats with a "provided by artist" label are sufficient for v1 |
| Swipe-based discovery | Not appropriate for a professional-context network; grid/list browse with filters is the correct pattern here |
| Paid cold-messaging (InMail-style) | Pay-to-play gatekeeping damages network trust; free rate-limited message requests instead |

## Traceability

Which phases cover which requirements. Updated during roadmap creation.

| Requirement | Phase | Status |
|-------------|-------|--------|
| PROFILE-01 | Phase 9 | Complete |
| PROFILE-02 | Phase 9 | Complete |
| PROFILE-03 | Phase 9 | Complete |
| PROFILE-04 | Phase 9 | Complete |
| PROFILE-05 | Phase 9 | Complete |
| PROFILE-06 | Phase 9 | Complete |
| PROFILE-07 | Phase 9 | Complete |
| PROFILE-08 | Phase 9 | Complete |
| PROFILE-09 | Phase 9 | Complete |
| DISCOVER-01 | Phase 12 | Pending |
| DISCOVER-02 | Phase 12 | Pending |
| DISCOVER-03 | Phase 12 | Pending |
| DISCOVER-04 | Phase 13 | Complete |
| FEED-01 | Phase 12 | Pending |
| FEED-02 | Phase 12 | Pending |
| FEED-03 | Phase 12 | Pending |
| FEED-04 | Phase 12 | Pending |
| FEED-05 | Phase 12 | Pending |
| FEED-06 | Phase 12 | Pending |
| FEED-07 | Phase 12 | Pending |
| FEED-08 | Phase 12 | Pending |
| FEED-09 | Phase 12 | Pending |
| FEED-10 | Phase 12 | Pending |
| FEED-11 | Phase 12 | Pending |
| FEED-12 | Phase 12 | Pending |
| FEED-13 | Phase 12 | Pending |
| FEED-14 | Phase 12 | Pending |
| FEED-15 | Phase 12 | Pending |
| FEED-16 | Phase 12 | Pending |
| FEED-17 | Phase 12 | Pending |
| FEED-18 | Phase 12 | Pending |
| CONNECT-01 | Phase 10 | Complete |
| CONNECT-02 | Phase 10 | Complete |
| CONNECT-03 | Phase 11 | Complete |
| CONNECT-04 | Phase 11 | Complete |
| CONNECT-05 | Phase 11 | Complete |
| NOTIF-01 | Phase 10 | Complete |
| NOTIF-02 | Phase 10 | Complete |
| NOTIF-03 | Phase 10 | Complete |
| PRESENCE-01 | Phase 11 | Complete |
| PRESENCE-02 | Phase 11 | Complete |
| PRESENCE-03 | Phase 11 | Complete |
| SAFETY-01 | Phase 13 | Complete |
| SAFETY-02 | Phase 13 | Complete |
| SAFETY-03 | Phase 13 | Complete |
| SAFETY-04 | Phase 13 | Complete |

**Coverage:**

- v1 requirements: 46 total
- Mapped to phases: 46 ✓
- Unmapped: 0 ✓

**Phase note:** Phase 8 (Identity & Schema Foundation) carries no user-facing requirement by design — it is the schema/migration root every Phase 9–13 requirement depends on (column-privilege lockdown, block enforcement, identity-race avoidance). Its success is verified structurally, not by a mapped requirement.

## v1.3-pre — Phase 17: Split-Sheet E-Sign Requirements

**Defined:** 2026-07-19 (registered during plan-phase). **Source:** 17-CONTEXT.md locked inputs D-18b + AM-1..AM-5 (`.planning/deliberations/esign-split-sheet-economics.md`). Phase 17 executes before Phase 16 (AM-5). All Pending. These are tracked separately from the v1.2 coverage math above.

- [ ] **ESIGN-01**: DocuSeal implemented behind the existing `lib/esign/provider.ts` seam (hosted API + MIT `@docuseal/react` embed), dual-provider architecture (D-18b)
- [x] **ESIGN-02**: Split-sheet PDF renderer generating the Funūn template from captured composers/splits/PRO/IPI, with per-party DocuSeal signature fields (AM-2 template-only)
- [ ] **ESIGN-03**: Two-table envelope schema (`esign_envelopes` + `esign_envelope_signers`) preserving void→re-mint audit history (P17-02)
- [x] **ESIGN-04**: Two-step approve→sign default reusing the party's `/approve/[token]` link, plus an initiator fast lane that backfills approval from signature (P17-01)
- [ ] **ESIGN-05**: Any-party objection voids a minted envelope and returns the sheet to negotiation; re-consensus mints a new one (P17-02)
- [x] **ESIGN-06**: Embedded, mobile-first signing surface verified at a 375px viewport — the signer is never redirected (D-18b)
- [x] **ESIGN-07**: Signature-verified, idempotent completion webhook re-hosting the executed PDF + Certificate of Signature (Funūn's first live e-sign webhook)
- [ ] **ESIGN-08**: 5/10/15 readiness tiering for the 15-point split-sheets item in BOTH the DB trigger and the TS twin, kept in provable parity (P17-03/P17-03-impl)
- [x] **ESIGN-09**: Initiator notifications — party approved/signed, counter received (highest urgency), fully executed, and a viewed-but-no-action nudge (P17-04)
- [x] **ESIGN-10**: Executed-document cross-account distribution to every account-holder party's Contract Locker, including the standalone (projectless) query path (P17-06)
- [x] **ESIGN-11**: Standalone sheets get full e-sign and are attachable to a matching vault project later, moving that project's readiness (P17-05/P17-05a)
- [x] **ESIGN-12**: Offered (never silent) write-back of executed splits into `tracks.metadata.composers[]` via a confirmable diff (P17-07)
- [ ] **ESIGN-13**: Server-side ~10/mo per-initiator cap enforced at envelope mint, with an admin bump path and a single void-counting config flag (AM-2)
- [x] **ESIGN-14**: Usage/cost telemetry — completed-envelope count + estimated spend, admin-visible, feeding the AM-3 $500/mo re-decision trigger

**Added 2026-07-20 (provider-verification review — see 17-PROVIDER-VERIFICATION.md):**

- [x] **ESIGN-15**: Unicode-safe PDF rendering — a bundled, embedded font (Noto Sans, SIL OFL) registered once and used by all three renderers, so a collaborator's legal name is never corrupted on a generated document (P17-08, SHIPPED bug)
- [ ] **ESIGN-16**: Legal-grade split-sheet agreement — explicit composition-vs-master scope, agreement + per-signature dates, legal names distinct from professional names, publisher name/PRO/IPI per writer, separately stated writer and publisher shares, sample/interpolation disclosure, ISWC/ISRC linkage, and operative agreement language (P17-09)
- [ ] **ESIGN-17**: Attorney review gate on the operative agreement language, enforced by a production-only mint guard — the product organizes documents, it does not substitute for counsel (P17-09a, ROADMAP guardrail)
- [ ] **ESIGN-18**: Funūn-owned signature invitations — the provider's invite email disabled at mint, per-submitter reply-to, and a Funūn-branded Resend invite linking only to Funūn's own approve page (P17-10)
- [ ] **ESIGN-19**: Funūn Certificate of Completion — Funūn's own artist-facing completion artifact citing DocuSeal as signing provider and referencing its audit log as underlying evidence, with provider-reported facts structurally confined to an attributed provenance section (P17-10)

**Traceability (Phase 17):**

| Requirement | Phase | Status |
|-------------|-------|--------|
| ESIGN-01 | Phase 17 | Pending |
| ESIGN-02 | Phase 17 | Complete |
| ESIGN-03 | Phase 17 | Pending |
| ESIGN-04 | Phase 17 | Complete |
| ESIGN-05 | Phase 17 | Pending |
| ESIGN-06 | Phase 17 | Complete |
| ESIGN-07 | Phase 17 | Complete |
| ESIGN-08 | Phase 17 | Pending |
| ESIGN-09 | Phase 17 | Complete |
| ESIGN-10 | Phase 17 | Complete |
| ESIGN-11 | Phase 17 | Complete |
| ESIGN-12 | Phase 17 | Complete |
| ESIGN-13 | Phase 17 | Pending |
| ESIGN-14 | Phase 17 | Complete |
| ESIGN-15 | Phase 17 | Complete |
| ESIGN-16 | Phase 17 | Pending |
| ESIGN-17 | Phase 17 | Pending |
| ESIGN-18 | Phase 17 | Pending |
| ESIGN-19 | Phase 17 | Pending |

**Data-integrity note (2026-07-20):** the ESIGN-09..12 checklist entries and traceability rows were duplicated with conflicting states, almost certainly by concurrent wave-3 executors (17-04 and 17-05) editing this file in parallel. Deduplicated here against the authoritative source — the `requirements-completed` frontmatter of 17-04-SUMMARY.md (ESIGN-04, ESIGN-06, ESIGN-09) and 17-05-SUMMARY.md (ESIGN-10, ESIGN-11, ESIGN-12). ROADMAP.md's Phase 17 plan list carried the same duplication and was repaired in the same pass.

## v1.3-pre — Phase 18: Split-Sheet Home Requirements

**Defined:** 2026-07-20 (registered during plan-phase). **Source:** 18-CONTEXT.md locked decisions P18-01..P18-14, whose authoritative design is `.planning/phases/17-split-sheet-esign/17-DUAL-ENTRY-DESIGN.md`. Phase 18 executes after Phase 17, before Phase 16. All Pending.

**Identity/collaborator replan (2026-07-22):** a new wave-1 plan **18-05 (Identity Foundation)** was added and 18-01/18-02 rewritten to incorporate the identity/collaborator redesign (`split-sheet-identity-and-collaborator-model.md` §1/§2/§4/§6/§7/§9). 18-05 is infrastructure — migration 066 (`collaborators.legal_name`/`status`, `artist_profiles.legal_name_locked_at`), the `resolvePartyIdentity()` live-link resolver, and the Settings legal-name confirm-and-lock — that ENABLES the HOME-02 (locked legal name for the read-only party-1 row) and HOME-03 (live-linked identity, fast collaborator add, pending/confirmed roster status) surfaces built in 18-01. No HOME requirement moved out of 18-01/18-02; 18-05 is the enabling layer. HOME-09..12 remain owned by the untouched 18-03/18-04.

**Living-draft surface (18-01):**

- [x] **HOME-01**: A split-sheet list — every sheet the user initiated, plus every sheet they are a party to — reachable from navigation, closing the orphaned-`/split-sheets` finding
- [x] **HOME-02**: `/split-sheets/[id]` detail page with `SplitSheetBuilder` in edit mode, loading persisted parties and PATCHing them — the first UI caller `PATCH /api/split-sheets/[id]` has ever had
- [x] **HOME-03**: `CollaboratorPicker` available on an existing draft plus add-and-redistribute (proportional or even), so adding a fourth writer never destroys three negotiated percentages (P18-07)
- [x] **HOME-04**: Read-only draft share — a collaborator sees proposed splits without the sheet becoming a formal signing request; the sheet stays in draft and the shared view offers no approve or counter action (P18-08)
- [x] **HOME-05**: The freeze boundary surfaced in its own words, and consensus resets summarized as named from/to changes rather than a bare re-approval request (P18-06, P18-09)

**Contract Locker as workspace (18-02):**

- [x] **HOME-06**: Attention-first Locker landing reading BOTH `vault_documents` and in-flight `split_sheets` — awaiting signature with per-party progress, drafts in progress, unattached executed sheets, songs with no sheet — derived by structured query with no model call, plus create actions, the settled archive, and a reserved-but-unbuilt `ask` slot (P18-10)
- [x] **HOME-07**: Per-party Locker views — one document, N lockers, each in the viewer's own context; drafts initiator-only until sent; removal is a per-viewer soft hide that never deletes a shared legal record (P18-11)
- [x] **HOME-08**: The block exception made deliberate — an in-source note at the Locker and attachment queries recording that block filtering intentionally does NOT apply to shared executed agreements, with its narrow scope and a citation, so a later audit does not "fix" correct behavior; and no cross-party action anywhere in the phase accepts user-supplied free text (P18-12, P18-13)

**Song-level attachment (18-03):**

- [x] **HOME-09**: `split_sheets.track_id` (nullable, `ON DELETE SET NULL`), the `split_sheet_attachments` join table with a backfill from existing `vault_project_id` values, and the `source` provenance field — field only, no extraction (P18-02, P18-03, P18-05)
- [x] **HOME-10**: Attach route v2 accepting an optional track, extending 17-05's route under its unchanged party-AND-owner double check, with the executed-only gate relaxed because attachment is orthogonal to the signing lifecycle; plus detach (P18-04)
- [x] **HOME-11**: Attach from both directions — Locker-side and Vault-side with fuzzy title matching that suggests without preselecting — plus the conflict flag for two sheets on one song and explicit handling of rename-after-signing, deleted track, deleted project, and multi-project attachment, with no PDF regeneration path anywhere

**Coverage-based readiness (18-04):**

- [x] **HOME-12**: Coverage-based split-sheet scoring replacing the all-or-nothing gate — `covered / needing` across the project's tracks, MINIMUM tier across the needing set, implemented in BOTH `readinessItemsForProject()` and `calculate_vault_readiness()` against one shared scenario fixture, preserving the legacy wet-sign path (P18-14)

**Traceability (Phase 18):**

| Requirement | Phase | Plan | Status |
|-------------|-------|------|--------|
| HOME-01 | Phase 18 | 18-01 | Pending |
| HOME-02 | Phase 18 | 18-05, 18-01 | Pending |
| HOME-03 | Phase 18 | 18-05, 18-01 | Pending |
| HOME-04 | Phase 18 | 18-01 | Pending |
| HOME-05 | Phase 18 | 18-01 | Pending |
| HOME-06 | Phase 18 | 18-02 | Pending |
| HOME-07 | Phase 18 | 18-02 | Pending |
| HOME-08 | Phase 18 | 18-02 | Pending |
| HOME-09 | Phase 18 | 18-03 | Pending |
| HOME-10 | Phase 18 | 18-03 | Pending |
| HOME-11 | Phase 18 | 18-03 | Pending |
| HOME-12 | Phase 18 | 18-04 | Pending |

**Concurrency note:** Phase 17's wave-3 executors duplicated entries in this file by editing it in parallel. Phase 18's plans are assigned non-overlapping files per wave, but this file is shared by every executor — a plan updating its own requirement statuses should re-read this section immediately before writing.

## v1.3-pre — Phase 19: Profile & Identity Model Cleanup Requirements

**Defined:** 2026-07-23 (registered during plan-phase, retroactively logged at 19-01 execution). **Source:** `.planning/phases/19-profile-identity-model-cleanup/19-SPEC.md` — 5 locked requirements, Ambiguity 0.13. Each requirement spans multiple plans across Phase 19's 3 waves; a requirement is only complete once ALL of its owning plans have landed (R1/R2/R3 specifically require the human-gated migration checkpoint in 19-07, not just the pure-logic foundation built in 19-01).

- [x] **R1**: Delete the duplicate `user_profiles`, re-point `claim_collaborators()` + `backfill_claimed_collaborators()` to `artist_profiles`, with a semantic-blank data-rescue migration before the drop (the "saved PRO reads None" bug fix) — **verified; migrations 071–073 live**
- [x] **R2**: Confirmable reverse profile pre-fill on claim — per-field provenance + unconfirmed flag, idempotent, most-recent-wins on conflict — **implementation verified; live claim round-trip UAT pending (19-UAT.md #1)**
- [x] **R3**: Preserve the existing claimed-collaborator live-link + `esign_pending`/`executed` freeze boundary through the table consolidation — **verified: `live-identity.ts` byte-unchanged since Phase 18**
- [x] **R4**: Flag-for-fix path for a claimed user's own identity on frozen sheets; no cross-user edits; guided apply (void-first for `esign_pending`, guided pointer for `executed`) — **implementation verified; live flag/notify/void UAT pending (19-UAT.md #2)**
- [x] **R5**: "Note to licensees" callout on newly-generated split-sheet PDFs and read-only share/export views — **verified in the rendered PDF byte stream + share view; visual-breakpoint UAT pending (19-UAT.md #3)**

**19-01 (foundation, wave 1, complete 2026-07-24):** built the pure-TypeScript SQL-parity twins `lib/profile/semantic-blank.ts` (R1) and `lib/profile/claim-prefill.ts` (R2), and confirmed R3's freeze-boundary regression coverage (pre-existing from Phase 18-05) is unchanged. This is the machine-checked contract 19-04/19-05's migrations and UI build against — it does not itself touch the database, so R1/R2/R3 stay unchecked here until 19-04/19-05/19-07 land.

**19-04 (wave 2, complete 2026-07-24):** authored migrations 071 (semantic-blank rescue, R1), 072 (both DB readers re-pointed + `claim_prefill` column + R2 reverse pre-fill), and 073 (drop `user_profiles`, strictly last) — all three structurally verified and twin-tested green, but NOT pushed to the remote database. R1/R2/R3 stay unchecked here until 19-05 (runtime removal + confirm UI) and 19-07 (the human-gated live push) also land.

**19-05 (wave 2, complete 2026-07-24):** deleted the duplicate "Rights Identity" Settings section + `/api/user-profiles` route (R1 runtime removal, done ahead of the human-gated migration 073 drop per the ordering safety design) and added the D-12 help line; built the per-field claim pre-fill confirm UI in `ProfileForm.tsx` + the `confirm_prefill_fields` server signal in `/api/profile` (R2), plus a companion migration-content test anchoring 072/073's current state. R1/R2 still stay unchecked here — both require the 19-07 human-gated live push (migrations 071-074) before the runtime code they now assume (single rights input; `claim_prefill` populated) is actually exercisable end-to-end.

**19-06 (wave 2, complete 2026-07-24):** built R4's frontend surfaces on top of 19-03's backend — the Contract Locker's "this info is wrong" flag entry (claimed user's own row, `esign_pending`/`executed` only, structured field + suggested-value, no free text/term control) and the owner's `?stagedFlag=` staged-correction panel (void-first for `esign_pending`, guided-pointer-only Link to a new sheet for `executed`, no amendment mechanism). R4 stays unchecked here — it requires the 19-07 human-gated live push of migration 074 (`split_sheet_identity_flags`) before the live flag → notify → staged-panel round trip is actually exercisable end-to-end.

**19-07 (wave 3, human-gated checkpoint, complete 2026-07-24):** Pete pushed migrations 071→075 via Codex; `supabase migration list` confirms LOCAL=REMOTE for 001–075. Migration 075 was added during the preflight (Codex found two privilege gaps in 072/074 — SECURITY DEFINER EXECUTE not revoked; weak flags INSERT policy — fixed as a new migration, 071–074 untouched). The schema cutover is live: `user_profiles` dropped; `artist_profiles.claim_prefill` live; both claim functions read `artist_profiles`; `split_sheet_identity_flags` live with hardened privileges. Phase verification (19-VERIFICATION.md) scored 9/9 must-haves at the code/test level; status is `human_needed` for 3 live-app UAT items (19-UAT.md).

**Traceability (Phase 19):**

| Requirement | Phase | Plan | Status |
|-------------|-------|------|--------|
| R1 | Phase 19 | 19-01, 19-04, 19-05, 19-07 | Complete (migrations live; verified) |
| R2 | Phase 19 | 19-01, 19-04, 19-05, 19-07 | Impl complete; live claim UAT pending (19-UAT.md #1) |
| R3 | Phase 19 | 19-01, 19-04 | Complete (preserve verified; byte-unchanged) |
| R4 | Phase 19 | 19-03, 19-06, 19-07 | Impl complete; live flag/notify/void UAT pending (19-UAT.md #2) |
| R5 | Phase 19 | 19-02 | Impl complete; visual-breakpoint UAT pending (19-UAT.md #3) |

## v1.3 — Phase 16: GTM Beta Launch & Buyer Portal Requirements

**Defined:** 2026-08-03 (registered by plan 16-10, per the plan's own task instruction). **Source:** `.planning/phases/16-gtm-beta-buyer-portal/16-CONTEXT.md` locked decisions D-01 through D-20. 34 IDs across nine families — BUYER, DEAL, PORTAL, ARTIST, ADMIN, MONEY, PAPER, DELIVERY, METRICS. Registered here as an additive section; the v1.2 Green Room sections above (and their coverage counts) are untouched by this edit.

**Naming note:** these use the `METRICS-` prefix, not `GTM-`. `GTM-01` through `GTM-07` are already taken — they are the GTM validation metric IDs defined in `16-VALIDATION.md`'s GTM Validation table, not requirement IDs. Where a description below cites `GTM-0N`, that is a citation of the validation doc's metric definition, not a requirement ID.

**Registration is traceability, not completion.** IDs whose implementing plan is deferred or partial (`DELIVERY-01`, `PAPER-01..04`, `MONEY-01..03`) are registered with a `Pending`/`Deferred` status below and are intentionally left unmarked in the top-of-file requirement checkboxes convention this milestone doesn't use (Phase 16 requirements live only in this section's traceability table, mirroring Phase 17/18/19's format).

### Buyer identity (D-04, D-11..D-14, D-13a)

- **BUYER-01**: Separate buyer account type with no `user_profiles` row (D-04/D-11)
- **BUYER-02**: Buyer org and member schema with two permission tiers (D-11/D-13)
- **BUYER-03**: Admin-created org plus first org-admin invite (D-12)
- **BUYER-04**: Org-admin employee invites with scoped tiers (D-13)
- **BUYER-05**: Org-level verification inherited by members (D-14)
- **BUYER-06**: Dedicated buyer access landing and portal gate (D-11)
- **BUYER-07**: Dual-level individual and company attribution (D-13a)

### Deal substrate (D-07, D-15, D-15a, D-16a, D-20)

- **DEAL-01**: First-class license-request schema (D-07)
- **DEAL-02**: Multi-track requests via join table
- **DEAL-03**: Deal-stage pipeline (D-16a)
- **DEAL-04**: Per-project pre-cleared terms, the Marmoset five (D-15)
- **DEAL-05**: Pre-cleared matching with admin-negotiation routing (D-15a)
- **DEAL-06**: Commission economics on every deal (D-20)
- **DEAL-07**: Server-owned writes and column-privilege doctrine on all deal tables

### Buyer portal (D-02, D-07, D-14c, D-16, D-16a)

- **PORTAL-01**: Filtered rights-ready catalog browse with no free-text search (D-16)
- **PORTAL-02**: The single tunable rights-ready helper
- **PORTAL-03**: Org-shared shortlists (D-14c)
- **PORTAL-04**: Structured request composer (D-02/D-07)
- **PORTAL-05**: Org request dashboard with stages (D-16a)

### Artist-facing (D-15, D-15b)

- **ARTIST-01**: Artist Deals room across all projects (D-15b)
- **ARTIST-02**: Per-project pre-cleared terms settings (D-15)

### Admin workflow (D-03, D-06, D-15a)

- **ADMIN-01**: Admin negotiation queue (D-15a/D-06)
- **ADMIN-02**: Server-owned stage, owner, and commission transitions
- **ADMIN-03**: Manual intake writing to the same tables (D-03)

### Money (D-17, D-17a, D-20)

- **MONEY-01**: Stripe Connect Express onboarding, transfers-only (D-17a)
- **MONEY-02**: Buyer Checkout payment with destination split (D-17/D-20)
- **MONEY-03**: Signature-verified Stripe webhook

### Paper — e-sign (D-08, D-18, D-18c)

- **PAPER-01**: Sync-license signing on Phase 17's reused DocuSeal adapter behind the e-sign interface — no new adapter, no new credentials (D-18c, supersedes the SignWell framing of D-18a/D-18b)
- **PAPER-02**: Admin-drafted sync license sent for embedded signature (D-18)
- **PAPER-03**: Signed contract filed into Contract Locker (D-08)
- **PAPER-04**: E-sign integration doc updated to the single-provider DocuSeal decision (D-18c)

### Delivery (D-19)

- **DELIVERY-01**: Portal export-pack delivery unlock after signature and payment (D-19)

### Metrics (D-06, D-10)

- **METRICS-01**: GTM beta metrics dashboard over real deal data (D-10)
- **METRICS-02**: Founder-led sales instrumentation including support burden (D-10/D-06)

**Traceability (Phase 16):**

| Requirement | Phase | Plan | Status |
|-------------|-------|------|--------|
| BUYER-01 | Phase 16 | 16-01 | Complete |
| BUYER-02 | Phase 16 | 16-01 | Complete |
| BUYER-03 | Phase 16 | 16-03 | Complete |
| BUYER-04 | Phase 16 | 16-03 | Complete |
| BUYER-05 | Phase 16 | 16-01 | Complete |
| BUYER-06 | Phase 16 | 16-03 | Complete |
| BUYER-07 | Phase 16 | 16-01, 16-02 | Complete |
| DEAL-01 | Phase 16 | 16-02 | Complete |
| DEAL-02 | Phase 16 | 16-02 | Complete |
| DEAL-03 | Phase 16 | 16-02, 16-07 | Complete |
| DEAL-04 | Phase 16 | 16-02, 16-04 | Complete |
| DEAL-05 | Phase 16 | 16-02, 16-06 | Complete |
| DEAL-06 | Phase 16 | 16-02, 16-07 | Complete |
| DEAL-07 | Phase 16 | 16-02 | Complete |
| PORTAL-01 | Phase 16 | 16-05 | Complete |
| PORTAL-02 | Phase 16 | 16-05 | Complete |
| PORTAL-03 | Phase 16 | 16-05 | Complete |
| PORTAL-04 | Phase 16 | 16-06 | Complete |
| PORTAL-05 | Phase 16 | 16-06 | Complete |
| ARTIST-01 | Phase 16 | 16-04 | Complete |
| ARTIST-02 | Phase 16 | 16-04 | Complete |
| ADMIN-01 | Phase 16 | 16-07 | Complete |
| ADMIN-02 | Phase 16 | 16-07 | Complete |
| ADMIN-03 | Phase 16 | 16-07 | Complete |
| MONEY-01 | Phase 16 | 16-08 | Pending (code + migration 084 authored; awaiting owner Stripe setup + live push) |
| MONEY-02 | Phase 16 | 16-08 | Pending (code + migration 084 authored; awaiting owner Stripe setup + live push) |
| MONEY-03 | Phase 16 | 16-08 | Pending (code authored; awaiting owner Stripe setup + live push) |
| PAPER-01 | Phase 16 | 16-09 | Deferred — sync-license signing model undecided, see `.planning/deliberations/sync-license-signing-model.md` |
| PAPER-02 | Phase 16 | 16-09 | Deferred (same blocker as PAPER-01) |
| PAPER-03 | Phase 16 | 16-09 | Deferred (same blocker as PAPER-01) |
| PAPER-04 | Phase 16 | 16-09 | Deferred (same blocker as PAPER-01) |
| DELIVERY-01 | Phase 16 | 16-10 | Deferred — depends on 16-09 (signed contract) and 16-08 (paid deal), both pending/deferred; explicitly not built in 16-10's partial execution |
| METRICS-01 | Phase 16 | 16-10 | Complete |
| METRICS-02 | Phase 16 | 16-10 | Complete |

**Coverage (Phase 16):**

- Phase 16 requirement IDs: 34 total
- Complete: 27
- Pending (awaiting owner Stripe setup + live push): 3 (MONEY-01..03)
- Deferred (blocked on signing-model decision): 5 (PAPER-01..04, DELIVERY-01)

## v1.4 — Phase 28: Industry Accounts & Green Room Access Requirements

Industry becomes a first-class account capability: external professionals (curators, A&R, publishers, supervisors) can be invited, post opportunities to the Antenna, and participate in the Green Room — while Funūn staff and Client-Partner (buyer) accounts are held out of the Green Room. Backed by corrective migrations 085 (industry capability grant + Green Room RLS gate), 086 (restore buyer branch), 087 (SECURITY DEFINER Green Room eligibility helper), and 088 (author-own-row SELECT policy fixing INSERT..RETURNING) — all live (`LOCAL=REMOTE` through 088) and end-to-end smoke-verified against production.

### Industry capability & Antenna

- **INDUSTRY-01**: Industry members can post opportunities to the Antenna, gated solely by the `industry` capability (`hasCapability`); the dead `industry_profiles` double-gate is removed
- **INDUSTRY-04**: A shared `provisionIndustryAccount()` primitive mints an industry account (no email) for both the admin-invite and curator-claim call sites, reconciling `member_type='industry'` + an approved `industry` capability grant independent of trigger timing
- **INDUSTRY-06**: `capability_grants` is the single source of truth for the `industry` capability, kept in lockstep with `member_type`

### Green Room access

- **INDUSTRY-02**: Only Artist and Industry accounts may post in the Green Room — enforced at the app layer (`greenRoomPosterGate`) and backstopped by DB RLS on `green_room_posts`
- **INDUSTRY-07**: Funūn staff cannot post in the Green Room under a `@funun.studio` email — they must use a personal Artist or Industry account

### Onboarding & directory

- **INDUSTRY-03**: Industry accounts are created by invitation (admin / team-member invite); the curator-claim path is repointed onto the shared industry provisioning
- **INDUSTRY-05**: The curators directory is relocated under PitchPlug (out of the admin area)

**Traceability (Phase 28):**

| Requirement | Phase | Plan | Status |
|-------------|-------|------|--------|
| INDUSTRY-01 | Phase 28 | 28-01, 28-05 | Complete |
| INDUSTRY-02 | Phase 28 | 28-02, 28-05 | Complete |
| INDUSTRY-03 | Phase 28 | 28-03 | Complete |
| INDUSTRY-04 | Phase 28 | 28-03 | Complete |
| INDUSTRY-05 | Phase 28 | 28-04 | Complete |
| INDUSTRY-06 | Phase 28 | 28-01, 28-05 | Complete |
| INDUSTRY-07 | Phase 28 | 28-02 | Complete |

**Coverage (Phase 28):**

- Phase 28 requirement IDs: 7 total
- Complete: 7 (all live-verified via production smoke — industry posts an Antenna opportunity; artist + industry post in the Green Room; buyer RLS-rejected; @funun app-blocked)

## v1.4 — Phase 25: Funūn Team Accounts & AE (Staff RBAC) Requirements

Internal Funūn Team Member accounts become first-class, role-typed (Leadership / AE / BD), with a service-role-only staff schema, assignment-scoped Client Partner management, an audited admin surface, a themeable Team Console, and an all-roles Team Member Directory. Backed by migrations 089 (funun_staff + staff_audit_log, RLS-enabled zero-policy), 090 (buyer_orgs.ae_user_id private), and 091 (REVOKE ALL hardening closing 089's TRUNCATE gap) — all live (`LOCAL=REMOTE` through 091) and verified by a six-point production security smoke.

### Gate & schema

- **TEAM-01**: Staff role gate — `getStaffRole`/`requireStaff` (leadership/ae/bd) generalized from `is_admin`, with the `verifyAdmin` alias preserved so existing admin routes are untouched; `is_admin=true` falls back to Leadership
- **TEAM-02**: Staff schema — `funun_staff` + `staff_audit_log` are service-role-only (RLS-enabled, zero-policy, REVOKE ALL from anon/authenticated), and `buyer_orgs.ae_user_id` is a private column (not in the authenticated SELECT allowlist)

### Provisioning & Client Partner management

- **TEAM-03**: Staff provisioning — `createStaffAccount` (atomic `app_metadata.staff_role`, phantom-row reconciliation, `funun_staff` insert, invite) behind leadership-only `/api/admin/staff` routes
- **TEAM-04**: Assignment-scoped Client Partner editing + AE assignment — field-allowlisted edits gated by `isAssignedToOrg` (404-not-403 on scope denial), leadership-only AE assignment and reassignment (notifies both gaining and losing AE)
- **TEAM-05**: Staff audit trail — `logStaffAction` writes exactly one `staff_audit_log` row per staff action
- **TEAM-06**: Lead/work routing — AE-assigned notification builders + the AE/BD-scoped "My Client Partners" queue (the buyer-signup lead-routing call site lands in Phase 23)

### Admin surface, theme & directory

- **TEAM-07**: Staff admin surface — `/admin` widened from binary `is_admin` to any staff role, with a role-aware sidebar (leadership-only links gated; AE/BD see their scoped surfaces)
- **TEAM-08**: Team Console light/dark theme — cookie-backed, no-flash toggle across the `(admin)` surface
- **TEAM-09**: Team Member Directory — all-roles contact directory with card and list views

**Traceability (Phase 25):**

| Requirement | Phase | Plan | Status |
|-------------|-------|------|--------|
| TEAM-01 | Phase 25 | 25-01 | Complete |
| TEAM-02 | Phase 25 | 25-03, 25-07 (+091) | Complete |
| TEAM-03 | Phase 25 | 25-04 | Complete |
| TEAM-04 | Phase 25 | 25-05, 25-09 | Complete |
| TEAM-05 | Phase 25 | 25-02 | Complete |
| TEAM-06 | Phase 25 | 25-02, 25-06 | Complete |
| TEAM-07 | Phase 25 | 25-06 | Complete |
| TEAM-08 | Phase 25 | 25-08 | Complete |
| TEAM-09 | Phase 25 | 25-10 | Complete |

**Coverage (Phase 25):**

- Phase 25 requirement IDs: 9 total
- Complete: 9 (all live-verified via the 25-07 production security smoke — staff tables service-role-only incl. no TRUNCATE after 091; `ae_user_id` private; assignment-scope 404; one audit row per action; AE-scoped queue; leadership-only page redirect; owner seeded Leadership + directory row)

## v1.4 — Phase 23: Buyer Onboarding (Model A) & /sync Unification Requirements

Model A (sales-led B2B) buyer onboarding plus the shared front-end foundation both onboarding models reuse: the Browse Catalogue opens to public browsing, a Funūn-styled Login/Register modal turns interest into a light-touch buyer **company** account, and Funūn leadership assigns an AE who shepherds the company from `pending_onboarding` to `active`. Built on the now-live Phase 25 AE/lead-routing infra + migration 095. All live-verified against production Supabase via the 23-08 onboarding-loop smoke; the deployed `/sync` surface goes live when this branch deploys.

### Public browse & modal

- **SYNC-02**: The Browse Catalogue is public — a logged-out visitor can browse `/sync/catalog` and play previews, with engagement (shortlist / License) gated behind the login/register modal
- **SYNC-07**: A Funūn light `.fnbl` Login/Register modal (Marmoset mirror) opens over the browse (scrim); both "Register" and "Talk to a sales rep" doors are surfaced
- **SYNC-09**: The buyer namespace is unified under `/sync/*` with a public `/sync` landing page (the shared foundation both onboarding models reuse)

### Account model & register pipeline

- **SYNC-01**: The buyer **company** account model — `buyer_orgs.status` lifecycle (`pending_onboarding` → `active`) + lead-qualifying fields (contact name/email/phone/role, use-case, source), with a column-privacy split (status + use_case buyer-readable; contact_* / source staff-only) [migration 095]
- **SYNC-03**: Light-touch Register creates a real buyer company account (work email + phone minimum) — not a bare lead — via the public, rate-limited, enumeration-safe `POST /api/sync/register`
- **SYNC-04**: Both "Register" and "Talk to a sales rep" doors feed one account-creation pipeline
- **SYNC-05**: A new-buyer signup lands in the admin queue AND routes to the assigned AE/BD in-app + a Resend email (the shipped Phase 25 lead-routing hook)
- **SYNC-08**: Existing buyers log in with email/password (buyer password auth), landing role-aware on `/sync/catalog`

### AE-assisted onboarding & oversight

- **SYNC-06**: AE-assisted onboarding — leadership assigns one AE (unassigned-lead queue), and the AE advances the company `pending_onboarding` → `active` from the `/admin/client-partners/[orgId]` detail page the lead notification links to
- **SYNC-10**: Cross-company purchase visibility — company members see their own company's activity via migration 081 RLS (the approver-only spend-oversight UI is deferred)

**Traceability (Phase 23):**

| Requirement | Phase | Plan | Status |
|-------------|-------|------|--------|
| SYNC-01 | Phase 23 | 23-01 (+095) | Complete |
| SYNC-02 | Phase 23 | 23-03 | Complete |
| SYNC-03 | Phase 23 | 23-04 | Complete |
| SYNC-04 | Phase 23 | 23-04 | Complete |
| SYNC-05 | Phase 23 | 23-04 | Complete |
| SYNC-06 | Phase 23 | 23-06 | Complete |
| SYNC-07 | Phase 23 | 23-07 | Complete |
| SYNC-08 | Phase 23 | 23-05 | Complete |
| SYNC-09 | Phase 23 | 23-02 | Complete |
| SYNC-10 | Phase 23 | 23-06 (existing 081 RLS) | Complete (oversight UI deferred) |

**Coverage (Phase 23):**

- Phase 23 requirement IDs: 10 total
- Complete: 10 (all verified via the 23-08 production onboarding-loop smoke against live Supabase after migrations 092–095 landed — register → pending_onboarding → admin queue → AE assign → detail page (no 404) → Active → password login → gated browse; deployed-domain `/sync` UAT pending the code deploy; SYNC-10 spend-oversight UI deferred)

## v1.2 — Phase 26: Sync-Library Inclusion & Artist Submission Requirements

The curated sync-library supply pipeline — how songs get into the buyer catalogue. Artists submit (invited spotlight OR self-apply from the Vault) → sign a sign-once blanket agreement authorizing Funūn to shop → staff admit each song → it becomes browsable/licensable. Song-level (a buyer licenses one song at a time). Backed by migration 096 (`sync_listings` per-song state machine; `capability_grants` `sync_library` capability + `admin_invited`/`self_applied` sources; `vault_documents.type='blanket_agreement'`) — live (`LOCAL=REMOTE` through 096). Deployed to production via PR #59 (main `be4e24e`); live-env UAT pending.

### Schema & domain core
- **SYNCLIB-01**: `sync_listings` per-song admission state machine (`applied`/`invited` → `agreement_pending` → `pending_admit` → `admitted`/`rejected`/`withdrawn`/`removed`) with one-active-listing-per-track uniqueness, RLS + column lockdown; a shared TS state machine + eligibility predicate mirror the CHECK enum
- **SYNCLIB-02**: "Sync-library participant" grant via `capability_grants` (`sync_library` capability) with two sources — `admin_invited` (staff invite) and `self_applied` (accepted application)

### Submission (self-apply + invited)
- **SYNCLIB-03**: Ungated per-song self-apply — a "Submit to Sync Library" action on any Vault song (all artists), song-level, batched submit / per-song admission
- **SYNCLIB-04**: Artist withdrawal of a listing → `withdrawn`, removed from the catalogue
- **SYNCLIB-05**: Staff invite an artist → mints an `admin_invited` grant → the non-dismissible dashboard spotlight card surfaces for that artist (persists until acted on; disappears post-submission)

### Blanket agreement
- **SYNCLIB-06**: Sign-once-per-artist blanket agreement via the lightweight `vault_documents.document_data.esign` JSONB path (not `esign_envelopes`), versioned/swappable template, Unicode-safe PDF; later songs skip signing ("covered by your agreement")
- **SYNCLIB-07**: DocuSeal webhook dispatch-by-lookup — blanket-agreement completions dispatched separately from split-sheet completions, preserving raw-body→verify→parse ordering + idempotency

### Admission, removal & catalogue gate
- **SYNCLIB-08**: Single staff admit/reject curation gate — every song (invited OR self-applied) passes one human gate; unconditional `logStaffAction` audit
- **SYNCLIB-09**: Optional short rejection reason (and removal reason), shown to the artist via notification
- **SYNCLIB-10**: Catalogue admission gate — one `isAdmittedToSyncLibrary` helper replaces the duplicated `is_public` eligibility checks (`isRightsReady`, `authorizeRequestTarget`, `loadShortlistEntries`); catalogue shows only admitted songs
- **SYNCLIB-15**: Admin Sync-Library section — invite panel + curation queue + LEADERSHIP-ONLY "Remove from Sync Library" takedown (`requireStaff(['leadership'])`)

### Artist surfaces
- **SYNCLIB-11**: Vault song-row submission action + on-song status chips (dot+pill idiom) + "covered by agreement" indicator
- **SYNCLIB-12**: Post-admission Sync Library hub, anchored on "In progress" (workspace framing), then "Admitted songs", then "Your agreement"
- **SYNCLIB-13**: Server-gated "Sync Library" nav item under "Deals", visible ONLY after ≥1 admitted song (progressive disclosure); "Split Sheets" moved under "Contract Locker"
- **SYNCLIB-14**: New-feature highlight when the hub unlocks — admission notification + "New" nav dot until first open + a reusable coach-mark primitive

**Traceability (Phase 26):**

| Requirement | Phase | Plan | Status |
|-------------|-------|------|--------|
| SYNCLIB-01 | Phase 26 | 26-01, 26-02 | Complete |
| SYNCLIB-02 | Phase 26 | 26-01, 26-05 | Complete |
| SYNCLIB-03 | Phase 26 | 26-03, 26-07 | Complete |
| SYNCLIB-04 | Phase 26 | 26-03 | Complete |
| SYNCLIB-05 | Phase 26 | 26-05, 26-08 | Complete |
| SYNCLIB-06 | Phase 26 | 26-04, 26-07 | Complete |
| SYNCLIB-07 | Phase 26 | 26-04 | Complete |
| SYNCLIB-08 | Phase 26 | 26-05, 26-10 | Complete |
| SYNCLIB-09 | Phase 26 | 26-05, 26-10 | Complete |
| SYNCLIB-10 | Phase 26 | 26-06 | Complete |
| SYNCLIB-11 | Phase 26 | 26-07 | Complete |
| SYNCLIB-12 | Phase 26 | 26-09 | Complete |
| SYNCLIB-13 | Phase 26 | 26-09 | Complete |
| SYNCLIB-14 | Phase 26 | 26-05, 26-09 | Complete |
| SYNCLIB-15 | Phase 26 | 26-10 | Complete |

**Coverage (Phase 26):**

- Phase 26 requirement IDs: 15 total
- Complete (code + automated): 15 — all built; 1723 tests + tsc + build green; deployed via PR #59. Live-env UAT (11 flow tests in 26-UAT.md) BLOCKED pending real auth/data; live DocuSeal sign round-trip deferred; counsel-approved agreement swap-in pending.

## v1.2 — Phase 30: The Crate — Catalogue Engine & Sync Readiness Requirements

Turns the catalogue from a passive list into a managed engine. A staff **inclusion gate** (rights + quality + metadata) decides what is browsable; **Sync Readiness** — a sync-specific *subset* of the Sound Vault readiness — routes incomplete tracks into a **worklist queue** the Funūn team works to guide artists to sync-ready (incomplete ≠ rejected). **Layered tagging** lets AI, artist, and staff tags coexist non-destructively, with AE tag proposals gated behind Leadership/A&R approval. **One role-aware Crate** serves a clean storefront to buyers and staff-only layers (rights, readiness, notes, in-progress) to the team on the SAME `/sync/catalog` surface. Backed by migrations 107 (`sync_listings` quality-review columns + `staff_notes`), 108 (`funun_staff` CHECK adds the `anr` A&R role), 109 (migration-005 column drift reconcile) — all live on the remote. Built on `feat/lane1-catalogue-menu-help` (2141 tests + tsc + production build green). Scope source: `.planning/notes/team-member-rooms-review.md` (Deep Dive #1).

### Sync Readiness & inclusion gate
- **CRATE-01**: Sync Readiness per-track derivation — a sync-specific *subset* of the Sound Vault readiness (`lib/sync-library/readiness.ts`: `syncReadinessForTrack`, `missingSyncItems`, `isSyncMetadataComplete`) that COMPOSES the existing `readinessItemsForProject`, so there is one readiness source of truth
- **CRATE-02**: Inclusion-gate predicate + rights badge — `evaluateInclusionGate` returns `admit_eligible | needs_completion` (never auto-reject; incomplete ≠ rejected) and `rightsBadge` derives the tri-state catalogue rights code (`lib/sync-library/gate.ts`)
- **CRATE-04**: Catalogue admission wired to the gate — admission runs through the single inclusion-gate predicate; admitting an incomplete track is a non-terminal 409 (routes it into the Sync Readiness pipeline) rather than a rejection

### Sync Readiness worklist (completion pipeline)
- **CRATE-03**: Sync Readiness worklist queue — a staff-gated worklist (pure shaper `lib/sync-library/worklist.ts` + batched GET `app/api/sync-library/worklist`) listing each incomplete listing with its EXACT missing items, so the Funūn team can guide artists/artist-teams to sync-ready

### Curation & quality (leadership)
- **CRATE-05**: Leadership-only curation — admit/reject gated to `requireStaff(['leadership'])`, plus a leadership-only quality review (pass/fail + staff notes) surfaced in the Sync Library backstage UI
- **CRATE-09**: `sync_listings` quality-review columns + `staff_notes` + access control — migration 107 adds 5 additive nullable quality/notes columns; the quality/notes write route is leadership-only

### Layered tagging (AI + artist + staff)
- **CRATE-06**: Layered tagging — INSTRUMENT vocabulary + AI tag-suggest (`lib/tagging/ai-tag.ts`) + NON-DESTRUCTIVE merge onto artist/staff tags (`lib/tagging/tag-merge.ts`), so AI, artist, and staff tags coexist without overwrite
- **CRATE-10**: Descriptor provenance + A&R role + tag-approval workflow — descriptor v2 carries `ai_suggested`/`staff_refined_by`/`pending` provenance; an AE tag proposal enters `pending`; Leadership OR the new A&R (`anr`) role approves/rejects (migration 108 adds `anr`; `TAG_APPROVER_ROLES=['leadership','anr']`)

### One role-aware Crate
- **CRATE-07**: One role-aware Crate — the SAME `/sync/catalog` surface renders a clean storefront for buyers and staff-only layers (rights, readiness, notes, in-progress) for the team, server-resolved via `staffMode` (`getStaffRole`), no fork
- **CRATE-08**: Live-data slice (deferred Phase 22 "22-05") — live catalogue rows render REAL authored tags + REAL tri-state rights via `loadCatalogPage` enrichment, replacing fixture-only display

**Traceability (Phase 30):**

| Requirement | Phase | Plan | Status |
|-------------|-------|------|--------|
| CRATE-01 | Phase 30 | 30-01 | Complete (code) |
| CRATE-02 | Phase 30 | 30-01 | Complete (code) |
| CRATE-03 | Phase 30 | 30-05, 30-09 | Complete (code; UI UAT deferred) |
| CRATE-04 | Phase 30 | 30-04 | Complete (code) |
| CRATE-05 | Phase 30 | 30-04, 30-09 | Complete (code; UI UAT deferred) |
| CRATE-06 | Phase 30 | 30-02, 30-06 | Complete (code) |
| CRATE-07 | Phase 30 | 30-08 | Complete (code; UAT deferred) |
| CRATE-08 | Phase 30 | 30-07, 30-08 | Complete (code) |
| CRATE-09 | Phase 30 | 30-03, 30-04 | Complete (code; migration 107 live) |
| CRATE-10 | Phase 30 | 30-02, 30-03, 30-06 | Complete (code; migration 108 live) |

**Coverage (Phase 30):**

- Phase 30 requirement IDs: 10 total
- Complete (code + automated): 10 — all built; 2141 tests + tsc + production build green; committed on `feat/lane1-catalogue-menu-help`. Migrations 107/108/109 live on the remote. Human staff-session UAT (role-aware Crate staff layers; backstage curation leadership-vs-AE; live tag-propose→approve; admit-409 on an incomplete track) DEFERRED — tracked in `30-UAT.md`, resumable via `/gsd-verify-work 30`.

## v1.2 — Phase 31: AE Client Workspace + Selects (Slice 1) Requirements

**Defined:** 2026-08-16 (registered at phase-execution close; the IDs were locked in `31-SPEC.md` at plan time, 2026-08-15). **Source:** `.planning/phases/31-ae-client-workspace-selects-my-client-partners-client-partne/31-SPEC.md` — 14 locked requirements (R1–R14). Phase 31 was split along the locked **D-04** boundary into two slices; **this phase = Slice 1** and delivered **R1, R2, R5, R10, R11, R12** (the outbound Selects motion a client can receive). The rest — R3/R4 (relationship health + rules), R6/R7 (leadership control tower + assign-to-AE), R8/R9 (assignment email + The Playbook SOPs), R13 (Selects engagement tracking), R14 (call Game Plan) — are **Slice 2 → Phase 31.1**, not yet built.

**ID-namespace note (collision resolution):** these R-IDs are **phase-scoped**, per this file's per-phase-section convention. Phase 31's `R1`/`R2`/`R5` are DISTINCT from Phase 19's `R1`/`R2`/`R5` (profile/split-sheet cleanup) — they share only the bare letter-number token, never a meaning; qualify as "Phase 31 R5" when referenced outside this section. The `D-NN` codes below are `31-CONTEXT.md` decision IDs the requirements embody (also phase-local; unrelated to Phase 16's D-01..D-20).

Backed by migrations **111** (`selects` / `selects_tracks`→`tracks.id` / `selects_reactions` / `selects_saved_searches`), **112** (`buyer_org_contacts` multi-contact-one-primary / `client_relationship_log` / `buyer_orgs.website`), and **113** (`selects.changes_requested_reason`) — all live (`LOCAL=REMOTE` through 113, owner-pushed 2026-08-16). Built on `feat/lane1-catalogue-menu-help`; `tsc` clean + full suite 2280/2280 green. Goal-verified 10/10 must-haves (`31-VERIFICATION.md`); status `human_needed` — 4 live-app UAT items in `31-UAT.md`.

### My Client Partners (workspace + list)
- **R1**: My Client Partners list (Clients + Companies tabs) → drill into a person/company workspace of four jobs (Contacts CRM · Activity · Curation/Selects · Notes+status) + company website; own-book-scoped, rich multi-contact CRM with a one-primary invariant and an append-only relationship log (D-05/D-08/D-09). — *Impl complete; goal-verified; live UAT pending (31-UAT.md #2)*
- **R2**: Insight columns — show/hide + drag-reorder + per-column click-sort, persisted per AE, identity column pinned, equal sort keys resolve to a stable identity tiebreak. — *Impl complete; goal-verified; live UAT pending (31-UAT.md #2)*
- **R5**: Role-aware navigation — an AE sees only their own assigned book; the "Client Partners" leadership tower + its nav item are hidden for the AE role; unassigned accounts never appear in an AE's list; the role model is extensible. — *Impl complete; goal-verified; live UAT pending (31-UAT.md #2)*

### Demand inbox
- **R10**: Crate Requests — an intent-ranked feed of buyer activity (briefs > repeat searches > Selects re-opens > tag browsing), each tagged to a client with one dominant one-click action; guest/anonymous demand surfaces as a distinct "new lead" row. Absorbs and retires the read-only Lead Engine (its page now redirects here). — *Impl complete; goal-verified; live UAT pending (31-UAT.md #2)*

### Selects (the outbound motion)
- **R11**: Selects builder — curate from The Crate (idempotent add / soft-remove / reorder / per-track + cover notes), three build methods incl. AI-draft off a brief (D-11), rights-ready badges, continuous auto-save + manual save, saved/team-shared Crate searches (D-12), a pure status state machine (draft → sent → approved/changes_requested), and Send (disabled until ≥1 track) that mints the share link. — *Impl complete; goal-verified; live UAT pending (31-UAT.md #3)*
- **R12**: Shareable Selects player — token-addressed public SSR page (D-13 Family B) that plays **watermarked previews only** (D-01 layered watermark; D-03 forensic payload keyed to the Selects + share-token), records reactions, offers approve / request-changes, shows a leaks-nothing state for an invalid/expired token, and gates download behind an account (D-02 disable / length-cap) — never a clean master, by stream or download. — *Impl complete; goal-verified; live UAT pending (31-UAT.md #1, #4). **Known partial (G1):** the audible preview tag currently applies to WAV sources only; compressed sources (mp3/aac/…) are structurally protected (never-master, tested) but untagged — owner decision open, non-blocking (31-VERIFICATION.md).*

**Traceability (Phase 31 — Slice 1):**

| Requirement | Phase | Plan | Status |
|-------------|-------|------|--------|
| R1 | Phase 31 | 31-02, 31-06, 31-08, 31-09 | Impl complete; goal-verified; UAT pending (31-UAT.md #2) |
| R2 | Phase 31 | 31-08 | Impl complete; goal-verified; UAT pending (31-UAT.md #2) |
| R5 | Phase 31 | 31-08 | Impl complete; goal-verified; UAT pending (31-UAT.md #2) |
| R10 | Phase 31 | 31-07, 31-11 | Impl complete; goal-verified; UAT pending (31-UAT.md #2) |
| R11 | Phase 31 | 31-02, 31-03, 31-04, 31-05, 31-10 | Impl complete; goal-verified; UAT pending (31-UAT.md #3) |
| R12 | Phase 31 | 31-01, 31-02, 31-12, 31-13 | Impl complete; goal-verified; UAT pending (31-UAT.md #1, #4); WAV-only audible tag partial (G1) |
| R3 | Phase 31.1 | 31.1-01 (migration live), 31.1-02 (engine done), 31.1-04 (room + live render done); 31.1-05 pending | In progress — `lib/client-partners/health.ts` computeHealth() (31.1-02) now wired to real data via `lib/client-partners/signals.ts` + real `HealthChip` render + the D-31.1-09 executed-license stamping route (31.1-04-SUMMARY.md); Health Rules config screen (thresholds UI) not yet built |
| R6 | Phase 31.1 | 31.1-01 (migration live), 31.1-03 (aggregation done), 31.1-04 (tower render + hide-not-filter done), 31.1-06 (assign panel + self-assign) | Impl complete — the richer assign panel (D-31.1-05: AE search + load + health mix + required note) is mounted in the leadership tower, PATCHes the widened ae route (leadership self-assign admitted), `tsc`/full suite green (31.1-06-SUMMARY.md); owner UAT pending |
| R4 | Phase 31.1 | 31.1-01 (migration live); 31.1-05 pending | In progress — migration 128's `health_rules_config` seeded singleton (D-31.1-03/08 thresholds/keeps-warm/prospect image) applied to prod (31.1-01-SUMMARY.md); the Health Rules settings screen + config/stage routes not yet built |
| R7 | Phase 31.1 | 31.1-01 (migration live); 31.1-04, 31.1-06 (assign route + onboarding task) | Impl complete — assigning now requires a handoff note (400 if missing) and auto-inserts an `onboarding_tasks` row (seeded checklist + note) in the AE's queue, surfaced read-only on their My tab via `OnboardingTasksPanel` (31.1-06-SUMMARY.md); owner UAT pending |
| R8 | Phase 31.1 | 31.1-01 (migration live); 31.1-06 (structural handoff) | Impl complete — assignment fires the full D-07 handoff (relationship-log `kind:'assignment'` entry, onboarding task, notification + best-effort Resend intro email) after the `ae_user_id` write commits; every side effect independently `.catch()`-wrapped so a Resend/DB failure never blocks the response (31.1-06-SUMMARY.md); owner UAT pending (Resend prod sender unverified per project memory — delivery failure is by-design non-blocking) |
| R14 | Phase 31.1 | 31.1-01 (migration live); 31.1-07 (route + UI) | Impl complete — GET/PUT/POST `/api/admin/client-partners/[orgId]/game-plan` (load-or-seed, save, log-conversation) + `GamePlanPanel` mounted in the person workspace; "Log conversation" writes "X of N covered" + notes to the relationship log (incl. the 0-covered edge) and retires the plan (31.1-07-SUMMARY.md); owner UAT pending |
| R13 | Phase 31.2 | 31.2-01 (migration 132 live), 31.2-02 (pure audible-time accumulator + `engagement.ts` aggregation), 31.2-05 (public write route + `SelectsPlayer` telemetry wiring), 31.2-10 (AE per-Selects readout + leadership rollup reads) | Impl complete — a genuine play/pause/seek-aware audible-time accumulator (never a naive wall-clock timer) writes raw per-track delta rows via a rate-limited, clamp-defended public route; the AE's own-Selects-scoped `EngagementPanel` and the leadership-only `engagement-rollup` route both SUM those raw rows at read time (never a stored total) into per-track plays/audible-seconds/qualified-listens(≥30s)/replays + a Selects/per-AE summary; staff-only throughout — a contract test locks the public player render path out of the engagement tables (31.2-05-SUMMARY.md, 31.2-10-SUMMARY.md); owner UAT pending (play a Selects preview with pause/seek, confirm audible seconds match real listening, confirm the leadership rollup reflects it) |

**Coverage (Phase 31 — Slice 1):**

- Phase 31 Slice-1 requirement IDs: **6** (R1, R2, R5, R10, R11, R12). Slice-2 IDs (R3, R4, R6–R9, R13, R14) → Phase 31.1: R6/R7/R8/R14 impl complete (31.1-06-SUMMARY.md, 31.1-07-SUMMARY.md, 2026-08-24); R3/R4 in progress per rows above; R13 impl complete (31.2-10-SUMMARY.md, 2026-08-24) — Phase 31.2; R9 deferred to Phase 31.2 (CONTEXT.md scope re-cut, not yet registered — see 31.2-03/04/06/07/08/09-SUMMARY.md, pending a future close pass).
- Complete (code + automated): **6** — all goal-verified (10/10 must-haves, `31-VERIFICATION.md`); `tsc` clean; full suite 2280/2280 green; committed on `feat/lane1-catalogue-menu-help`. Migrations 111/112/113 live. One partial (R12 audible tag WAV-only, G1 — non-blocking; the never-master guarantee holds for every format). Live-app UAT (4 items in `31-UAT.md`) DEFERRED — resumable via `/gsd-verify-work 31`.

## v1.2 — Phase 33: The Playbook shell + IT Team monitoring dashboard (read-only v1) Requirements

**Defined:** 2026-08-17 (registered at plan time — no SPEC.md for this phase; IDs derived from `33-CONTEXT.md`'s ten locked decisions D-01..D-10 and the ROADMAP Phase 33 goal). **Source:** `.planning/phases/33-the-playbook-shell-it-team-monitoring-dashboard-read-only-v1/` (CONTEXT + RESEARCH + PATTERNS + UI-SPEC + VALIDATION). Read-only v1: a double-sidebar Playbook shell + the IT Team room (4 rendered-markdown doc pages + one bespoke live Monitoring Dashboard). **Explicitly deferred** (NOT requirements here): in-app authoring, the rooms→sub-groups→entries RBAC editor, DB-stored content, the five non-IT rooms' content, and Observability Dashboard v2.

**ID-namespace note:** `PLAYBOOK-NN` IDs are phase-scoped to Phase 33. The `D-NN` codes referenced below are `33-CONTEXT.md` decision IDs (phase-local; unrelated to any other phase's D-NN).

### Access & roles
- **PLAYBOOK-01**: `it` StaffRole added to the `StaffRole` union + `ALL_STAFF_ROLES` + recognized by `getStaffRole()`, backed by the OWNER-RUN migration `114_it_staff_role.sql` widening the `funun_staff` `staff_role` CHECK to admit `'it'` (D-01). Single-role model stands for v1 — `it` is one more possible value of the single slot, never combined with `leadership` (D-03). Code recognizing `it` before the migration is applied is safe (no `funun_staff` row can hold it until the owner assigns it — the `anr`/108 precedent).
- **PLAYBOOK-04**: Every one of the 5 IT-room pages carries its own inline `requireStaff(['leadership','it'])`-equivalent page guard, fail-closed BEFORE any content read; the shell/layout gate is never the sole authority (D-02). Owner (`is_admin=true → leadership`) is admitted via the leadership branch.

### The Playbook shell + Rail 2 rooms
- **PLAYBOOK-02**: Rail 1 "The Playbook" entry, visible to ALL staff, opens `/admin/playbook/*`; scoped active-state styling on that single link only (D-04).
- **PLAYBOOK-03**: Rail 2 double-sidebar — all six mockup rooms; the five non-IT rooms render as inert non-clickable "Coming soon" ghosts (D-05); the IT Team room is role-conditional — rendered (enterable, with its 5 ordered sub-pages: Monitoring Dashboard · Vendor Directory · Incident Runbook · Operating Rhythm · Thresholds & Severity) only for `leadership + it`, and **omitted from the DOM entirely** (hidden, not locked) for other staff (D-06).

### Doc-page rendering
- **PLAYBOOK-05**: The 4 IT doc pages render straight from `docs/observability/{VENDOR-DIRECTORY,RUNBOOK,OPERATING-RHYTHM,THRESHOLDS-AND-SEVERITY}.md` via a React-element markdown renderer (`react-markdown` + `remark-gfm`, no raw-HTML injection); the `.md` files stay the single source of truth, styled to the dark Playbook theme (D-10).
- **PLAYBOOK-06**: `docs/observability/*.md` resolve at runtime in the deployed Vercel serverless bundle via a `next.config.mjs` `outputFileTracingIncludes` entry (mirrors the fonts precedent), build-trace verified against `.next/server/**/*.nft.json` before merge (RESEARCH's #1 deployment risk).

### Monitoring Dashboard (live health + honest reference, D-07)
- **PLAYBOOK-07**: Live App Health tile + global status banner via an in-process `/api/health` re-check (`import { GET as checkHealth }` — never a self-HTTP fetch), with healthy / degraded / unreachable states (D-07).
- **PLAYBOOK-08**: One live daily-digest "today" row reusing the cron's `checkHealthStatus()` + `classifyThreshold(metric, undefined)` summary logic WITHOUT sending email (`fanOutAlert` deliberately not reused), plus a muted "full digest history arrives in v2" note (D-08).
- **PLAYBOOK-09**: Thresholds panel renders the real `THRESHOLDS` warn/crit values as a 7-row allowlist (excludes `monthly_spend_usd` + `uptime_consecutive_failures`); the live-readings column is a badged v2 placeholder (D-07, D-09).
- **PLAYBOOK-10**: Uptime tile + panel replaced with a Better Stack link-out to `https://funun.betteruptime.com` (no fabricated per-route %s / sparklines); vendors grid of live deep-links; v2-deferred tiles (Spend, per-vendor status dots, live readings) shown with explicit "v2" badges (D-07, D-09).

**Traceability (Phase 33):**

| Requirement | Phase | Plan | Status |
|-------------|-------|------|--------|
| PLAYBOOK-01 | Phase 33 | 33-01, 33-02 | Planned |
| PLAYBOOK-02 | Phase 33 | 33-04, 33-05 | Planned |
| PLAYBOOK-03 | Phase 33 | 33-04, 33-05 | Planned |
| PLAYBOOK-04 | Phase 33 | 33-01, 33-06, 33-08 | Planned |
| PLAYBOOK-05 | Phase 33 | 33-03, 33-06 | Planned |
| PLAYBOOK-06 | Phase 33 | 33-03, 33-06 | Planned |
| PLAYBOOK-07 | Phase 33 | 33-07, 33-08 | Planned |
| PLAYBOOK-08 | Phase 33 | 33-07, 33-08 | Planned |
| PLAYBOOK-09 | Phase 33 | 33-07, 33-08 | Planned |
| PLAYBOOK-10 | Phase 33 | 33-08 | Planned |

**Coverage (Phase 33):** 10 requirement IDs (PLAYBOOK-01..10), every ID assigned to ≥1 plan across 8 plans / 2 waves. Deferred items (authoring, RBAC editor, DB content, other rooms, Observability v2) are explicitly OUT of scope and are NOT requirements.

## v1.4 — Phase 38: Member Organization & Team Workspaces Requirements

Derived from `38-CONTEXT.md` D-01..D-56 (no SPEC.md for this phase); phase-scoped.
**Phase 38 covers Slices A–D only** — the owner approved a split on 2026-09-05.
WS-13..WS-19 and WS-29 belong to **Phase 38.1**; WS-21, WS-22, WS-27, WS-28 to **Phase 38.2**.

| ID | Requirement | Decisions | Phase |
|---|---|---|---|
| WS-01 | `workspaces` entity: type + independent capability flags | D-01, D-02 | 38 |
| WS-02 | Workspace creation, unverified state, verification as a separate auditable state | D-03, D-04, D-06 | 38 |
| WS-03 | Workspace membership: 5 roles, states incl. `expired`, never-zero-owners | D-11, D-13 | 38 |
| WS-04 | Invitations: pending seat, email binding, service-only reconciliation, expiry | D-12, D-51 | 38 |
| WS-05 | Roster relationships: inert claim, acceptance, multiplicity, dates, unilateral revocation | D-05, D-07, D-15, D-17, D-18 | 38 |
| WS-06 | Agreement evidence ladder + rights-holder-declared scope | D-16, D-36 | 38 |
| WS-07 | Granular permission model with editable preset bundles | D-19, D-20 | 38 |
| WS-08 | Two-tier operational/authority separation incl. bundle-excluded sensitive permissions | D-21, D-40 | 38 |
| WS-09 | Project attachment; workspace catalogue as a query, never a copy | D-23, D-25, D-26 | 38 |
| WS-10 | Workspace-created projects born held by the subject Member | D-24 | 38 |
| WS-11 | Read-only "Appears on" shelf for contributed records | D-27, D-35 | 38 |
| WS-12 | Two-sided, logged record-custody transfer | D-29 | 38 |
| WS-13 | URL-carried active workspace, server-resolved every request | D-30 | 38.1 |
| WS-14 | Persistent workspace chrome + server-side acting-context re-check on writes | D-31 | 38.1 |
| WS-15 | Roster + Activity tabs; role-aware roster cards | D-32, D-35 | 38.1 |
| WS-16 | Instant in-session switching; Funūn Team boundary unchanged | D-33 | 38.1 |
| WS-17 | Contract Locker workspace shelf + provenance vocabulary (never "verified") | D-37, D-38 | 38.1 |
| WS-18 | Authority lapses on document expiry; operational persists | D-39 | 38.1 |
| WS-19 | Rights-information propose-then-confirm | D-41 | 38.1 |
| WS-20 | Structural exclusion of payout/tax data | D-42 | 38 |
| WS-21 | Workspace billing entity; lapse → read-only, nothing destroyed | D-44, D-45, D-46 | 38.2 |
| WS-22 | Usage metering tracked, not enforced, during beta | D-47 | 38.2 |
| WS-23 | RLS workspace branch in the SECURITY DEFINER helpers | D-48 | 38 |
| WS-24 | Grant subset check at grant time AND at use time | D-49 | 38 |
| WS-25 | Member-side immutable audit trail, visible to both sides | D-50 | 38 |
| WS-26 | Abuse controls: rate limits, expiry, member-side block | D-51 | 38 |
| WS-27 | Cohort-scoped server-side beta flag; personal paths untouched | D-53, D-55 | 38.2 |
| WS-28 | Documentation updates: ACCOUNT-TYPES.md + The Playbook | D-28, D-34, D-43 | 38.2 |
| WS-29 | Master-ownership claims + D-08 evidence-derived label access | D-08, D-09, D-10 | 38.1 |
| WS-30 | Attributed acting-on-behalf; no impersonation anywhere | D-22 | 38 |
| WS-31 | Platform-wide workspace-access disable control (owner-operable, no deploy) | D-56 | 38 |

**Traceability (Phase 38 — Slices A–D):**

| Requirement | Phase | Plan | Status |
|-------------|-------|------|--------|
| WS-01 | Phase 38 | 38-03, 38-05 | Planned |
| WS-02 | Phase 38 | 38-03, 38-05 | Planned |
| WS-03 | Phase 38 | 38-02, 38-03, 38-05 | Planned |
| WS-04 | Phase 38 | 38-03, 38-06 | Planned |
| WS-05 | Phase 38 | 38-02, 38-04, 38-07 | Planned |
| WS-06 | Phase 38 | 38-02, 38-04, 38-07 | Planned |
| WS-07 | Phase 38 | 38-01, 38-08 | Planned |
| WS-08 | Phase 38 | 38-01, 38-08, 38-09 | Planned |
| WS-09 | Phase 38 | 38-10, 38-11, 38-12 | Planned |
| WS-10 | Phase 38 | 38-10, 38-12 | Planned |
| WS-11 | Phase 38 | 38-13 | Planned |
| WS-12 | Phase 38 | 38-10, 38-13 | Planned |
| WS-20 | Phase 38 | 38-01, 38-08 | Planned |
| WS-23 | Phase 38 | 38-11 | Planned |
| WS-24 | Phase 38 | 38-01, 38-08, 38-09 | Planned |
| WS-25 | Phase 38 | 38-03, 38-05, 38-11 | Planned |
| WS-26 | Phase 38 | 38-04, 38-06, 38-07 | Planned |
| WS-30 | Phase 38 | 38-01, 38-09 | Planned |
| WS-31 | Phase 38 | 38-11 | Planned |

**Coverage (Phase 38):** 19 requirement IDs assigned to ≥1 plan across 13 plans / 7 waves.
The remaining 12 IDs are assigned to Phases 38.1 and 38.2, both of which have roadmap entries
and inherit their decisions from the same `38-CONTEXT.md` — they are deferred, not dropped.

---

## v1.4 — Phase 38.0.1: Workspace Authorization Remediation Requirements

Derived from `38.0.1-CONTEXT.md` decisions R-01..R-18. Phase 38 shipped a workspace layer whose
doctrine is right and whose enforcement is not; an external adversarial review (Codex, 2026-09-06)
found 22 defects, three P0s shipped the same day, and these 27 requirements close the remaining 19.
**No Phase 38 doctrine changes — D-01..D-56 stay locked.**

**Split (planner, 2026-09-06, awaiting owner approval):** Phase 38.0.1 covers slices A + B + E plus
WSR-27. WSR-07..WSR-13, WSR-16, WSR-18, WSR-19, WSR-21, WSR-23 and WSR-26 belong to a proposed
**Phase 38.0.2** (slices C + D). Every deferral is safe only while the D-56 kill switch stays OFF in
production. See `38.0.1-SPLIT.md`.

| ID | Requirement | Decisions | Finding |
|---|---|---|---|
| WSR-01 | Member-side consent endpoint; Member is the root of grant authority | R-01 | F6 |
| WSR-02 | `parent_grant_id` delegation lineage, re-validated at use time | R-01 | F6 |
| WSR-03 | Remove workspace branch from the four child tables | R-02 | F2 |
| WSR-04 | SECURITY DEFINER read RPCs with explicit column allowlists | R-02 | F2 |
| WSR-05 | Narrow the `vault_projects` workspace branch; no custody mutation | R-02 | F3 |
| WSR-06 | Helper binds access to custody (`p.user_id = r.member_user_id`) | R-04 | F4 |
| WSR-07 | Owner-only promotion; no self-promotion; admins cannot touch owner rows | R-05 | F5 |
| WSR-08 | Two-sided ownership transfer (nominate + accept) | R-05 | F5 |
| WSR-09 | Transactional RPC: custody acceptance | R-06 | F9 |
| WSR-10 | Transactional RPC: invitation redemption | R-06 | F11 |
| WSR-11 | Transactional RPC: ownership / owner-floor | R-06 | F15 |
| WSR-12 | Transactional RPC: roster transitions (CAS + side effects) | R-06 | F16 |
| WSR-13 | Audit insert inside the same transaction as its mutation | R-06 | F14 |
| WSR-14 | Evidence: workspace proposes, subject confirms, document mandatory | R-08 | F8 |
| WSR-15 | Enforce `effective_from <= now` at use time | R-08 | F8 |
| WSR-16 | Cohort gate on creation and `requireWorkspaceAccess` | R-07 | F17 |
| WSR-17 | One canonical live-membership definition incl. `expires_at` | R-11 | F12 |
| WSR-18 | Proposed relationships visible only to named Member + owner/admin | R-12 | F13 |
| WSR-19 | Redacted audit reads; no restricted PII in `changes` | R-13 | F14 |
| WSR-20 | Set-based paginated catalogue and roster RPCs | R-10 | F18 |
| WSR-21 | "Appears on" requires a contributor relationship naming the caller | R-09 | F20 |
| WSR-22 | Strict ISO date validation + ordering | R-14 | F19 |
| WSR-23 | Remove/condition the `created_by` visibility fallback | R-15 | F21 |
| WSR-24 | `relationship_id` NOT NULL on attachments and grants (audit first) | R-16 | F22 |
| WSR-25 | Migration 190: BEFORE UPDATE trigger blocking `user_id` changes (all callers) | R-17 | F3 pre-existing |
| WSR-26 | Verify + explicitly revoke `service_role` audit UPDATE/DELETE | S1 | S1 |
| WSR-27 | Minimal Member-facing consent surface (approve/decline per permission) | R-18 | — |

**Traceability (Phase 38.0.1 — slices A + B + E + WSR-27):**

| Req ID | Phase | Plans | Status |
|--------|-------|-------|--------|
| WSR-01 | Phase 38.0.1 | 38.0.1-03, 38.0.1-05, 38.0.1-06, 38.0.1-07 | Structure verified; app-layer behaviour pending (unit-tested; needs the plan-13 human check) |
| WSR-02 | Phase 38.0.1 | 38.0.1-03, 38.0.1-05, 38.0.1-06, 38.0.1-07, 38.0.1-09 | Verified in production 2026-09-07 (Part B / B5 lineage) |
| WSR-03 | Phase 38.0.1 | 38.0.1-10, 38.0.1-11 | Verified in production 2026-09-07 (Part A / A3) |
| WSR-04 | Phase 38.0.1 | 38.0.1-10, 38.0.1-11 | Verified in production 2026-09-07 (Part A / A1+A2) |
| WSR-05 | Phase 38.0.1 | 38.0.1-09, 38.0.1-10 | Verified in production 2026-09-07 (Part A A3b + Part B B10) |
| WSR-06 | Phase 38.0.1 | 38.0.1-09 | Verified in production 2026-09-07 (Part B / B6 custody binding) |
| WSR-14 | Phase 38.0.1 | 38.0.1-04, 38.0.1-05, 38.0.1-08 | Structure verified; app-layer behaviour pending (unit-tested; needs the plan-13 human check) |
| WSR-15 | Phase 38.0.1 | 38.0.1-04, 38.0.1-08 | Structure verified; app-layer behaviour pending (unit-tested; needs the plan-13 human check) |
| WSR-17 | Phase 38.0.1 | 38.0.1-09 | Verified in production 2026-09-07 (Part B / B2+B2b both layers) |
| WSR-20 | Phase 38.0.1 | 38.0.1-11 | Structure verified; app-layer behaviour pending (unit-tested; needs the plan-13 human check) |
| WSR-22 | Phase 38.0.1 | 38.0.1-08, 38.0.1-14 | Structure verified; app-layer behaviour pending (unit-tested; needs the plan-13 human check) |
| WSR-24 | Phase 38.0.1 | 38.0.1-01, 38.0.1-05 | Verified in production 2026-09-07 (migration 191 applied clean) |
| WSR-25 | Phase 38.0.1 | 38.0.1-01, 38.0.1-02 | Verified in production 2026-09-07 (Part B / B10 as authenticated) |
| WSR-27 | Phase 38.0.1 | 38.0.1-12, 38.0.1-13 | Structure verified; app-layer behaviour pending (unit-tested; needs the plan-13 human check) |
| WSR-28 | Phase 38.0.1 | 38.0.1-15, 38.0.1-16 | Structure verified; app-layer behaviour pending (unit-tested; needs the plan-13 human check) |
| WSR-07 | Phase 38.0.2 (proposed) | — | Deferred |
| WSR-08 | Phase 38.0.2 (proposed) | — | Deferred |
| WSR-09 | Phase 38.0.2 (proposed) | — | Deferred (second deferral — flagged in 38.0.1-SPLIT.md) |
| WSR-10 | Phase 38.0.2 (proposed) | — | Deferred |
| WSR-11 | Phase 38.0.2 (proposed) | — | Deferred |
| WSR-12 | Phase 38.0.2 (proposed) | — | Deferred |
| WSR-13 | Phase 38.0.2 (proposed) | — | Deferred |
| WSR-16 | Phase 38.0.2 (proposed) | — | Deferred — release requirement before the kill switch goes back on (R-07) |
| WSR-18 | Phase 38.0.2 (proposed) | — | Deferred |
| WSR-19 | Phase 38.0.2 (proposed) | — | Deferred |
| WSR-21 | Phase 38.0.2 (proposed) | — | Deferred |
| WSR-23 | Phase 38.0.2 (proposed) | — | Deferred |
| WSR-26 | Phase 38.0.2 (proposed) | — | Deferred; its verification query runs in 38.0.1-01 (probe P4) and the result is carried forward |
| WSR-29 | Phase 38.0.2 | TBD | Planned — role floor on project access (R-20, owner decision 2026-09-07) |

**Coverage (Phase 38.0.1):** 15 requirement IDs assigned to at least one plan across 16 plans /
7 waves. 13 IDs explicitly deferred by name to Phase 38.0.2, each with a written safety argument.

WSR-28 and plans 15 and 16 were added during execution (decision R-19): a workspace had no way to
ASK for a permission, which made WSR-27's primary story unreachable. Plan 14 was joined by plan 15
in wave 5, plan 16 in wave 6, and plan 13 moved to wave 7.

**"Code complete" is not "verified".** Every row above has merged, tested code behind it, but
migrations 190-195 are authored-and-held, unapplied. None of these requirements is verified until
that joint push lands and the live-Postgres checks in plan 38.0.1-11's Task 3 checkpoint (steps
6-11, including the 57-box `38-RLS-SMOKE-CHECKLIST.md`) are run and reported. Do not mark any row
Verified before then.

**VERIFICATION PART A RAN 2026-09-07 against production — 35 checks, 0 FAIL.** See
`38.0.1-VERIFICATION.md`. WSR-03 and WSR-04 are marked Verified because their claims are purely
structural and Part A covers them completely: no policy on the four child tables names a workspace
helper, and the four read functions carry both the caller bind and a clean column allowlist. Every
other row reads "Structure verified; behaviour pending Part B" — the deployed objects have the
reviewed shape, but no behaviour under a live grant has been exercised.

**VERIFICATION PART B RAN 2026-09-07 against production — 12 behavioural checks, ALL PASS.** Seeded
six identities, enabled the D-56 kill switch, exercised the authorization paths, tore everything down
and restored the switch, all inside one atomic `DO` block. Teardown confirmed switch OFF and tables
empty. Six requirements move to **Verified in production**: WSR-02 (revoking a consent root really
does kill its delegated descendant at read time), WSR-05, WSR-06 (a workspace really does lose access
the moment custody transfers), WSR-17 (an expired-but-active seat is refused identically by RLS and
the helper), WSR-24 and WSR-25.

The remaining rows are **application-layer** — a consent endpoint, evidence confirmation, date
validation, the catalogue reader, the Member consent surface. SQL cannot prove those. They stay
"structure verified; app-layer behaviour pending", covered by unit tests and awaiting plan 13's human
check. Do not mark them Verified on the strength of Part B.

Part B also found a production bug nothing static could reach: migration 139's `guard_owner_immutable`
blocked `transfer_vault_project_custody`, so custody transfer had never worked. Fixed by migration
196 and re-verified.

**Part B is blocked by a genuine circular dependency**, not an oversight: it needs the D-56 kill
switch ON, and this phase's binding condition (R-03/R-07) requires it OFF until Phase 38.0.2 lands.
A9 confirmed all five workspace tables hold zero rows, so Part B also needs seeded data and six test
accounts. Recommended resolution is a Supabase preview branch. Do not mark any row fully Verified
until Part B runs.

**Migrations:** see the **LIVE LEDGER** table under Phase 38.0.1 in `.planning/ROADMAP.md`, which
is authoritative. Summary: **190-195 all belong to Phase 38.0.1** and are authored-but-unapplied;
**196-197** are Phase 38.0.2; **198-199** are Phase 38.2.

The line previously here read "188 (independent, ships first) and 191-194 ... 193-194 are left free
for Phase 38.0.2. 195-196 remain reserved for Phase 38.2." That was residue of the 188/189 renumber
and contradicted itself (191-194 claimed AND 193-194 free). 188/189 are unrelated Playbook
migrations applied from a parallel session; the independent F3 custody fix is **190**.

---
## v1.4 — Phase 38.0.1 / 38.0.2: Workspace Authorization Remediation Requirements

Derived from `38.0.1-CONTEXT.md` R-01..R-18, which in turn close the 19 remaining findings of the
Codex adversarial review of 2026-09-06. **These requirements change no doctrine** — D-01..D-56 stay
locked; each makes the code do what they already say. Three P0s (F1/F7/F10) shipped 2026-09-06 as a
quick task with migration 187 and are NOT requirements here.

**Split approved by the owner 2026-09-06.** 38.0.1 = slices A + B + E + the consent surface.
38.0.2 = transactional integrity + hygiene.

| ID | Requirement | Decision | Finding | Phase |
|---|---|---|---|---|
| WSR-01 | Member-side consent endpoint; the Member is the root of grant authority | R-01 | F6 | 38.0.1 |
| WSR-02 | `parent_grant_id` delegation lineage, re-validated at use time | R-01 | F6 | 38.0.1 |
| WSR-03 | Remove the workspace branch from the four child tables | R-02 | F2 | 38.0.1 |
| WSR-04 | SECURITY DEFINER read RPCs with explicit column allowlists | R-02 | F2 | 38.0.1 |
| WSR-05 | Narrow the `vault_projects` workspace branch; no custody mutation | R-02 | F3 | 38.0.1 |
| WSR-06 | Helper binds access to custody (`p.user_id = r.member_user_id`) | R-04 | F4 | 38.0.1 |
| WSR-07 | Owner-only promotion; no self-promotion; admins cannot touch owner rows | R-05 | F5 | 38.0.2 |
| WSR-08 | Two-sided ownership transfer (nominate + accept) | R-05 | F5 | 38.0.2 |
| WSR-09 | Transactional RPC: custody acceptance | R-06 | F9 | 38.0.2 |
| WSR-10 | Transactional RPC: invitation redemption | R-06 | F11 | 38.0.2 |
| WSR-11 | Transactional RPC: ownership / owner-floor | R-06 | F15 | 38.0.2 |
| WSR-12 | Transactional RPC: roster transitions | R-06 | F16 | 38.0.2 |
| WSR-13 | Audit insert inside the same transaction as its mutation | R-06 | F14 | 38.0.2 |
| WSR-14 | Evidence: workspace proposes, subject confirms, document mandatory | R-08 | F8 | 38.0.1 |
| WSR-15 | Enforce `effective_from <= now` at use time | R-08 | F8 | 38.0.1 |
| WSR-16 | Cohort gate on creation and `requireWorkspaceAccess` | R-07 | F17 | 38.0.2 |
| WSR-17 | One canonical live-membership definition incl. `expires_at` | R-11 | F12 | 38.0.1 |
| WSR-18 | Proposed relationships visible only to named Member + owner/admin | R-12 | F13 | 38.0.2 |
| WSR-19 | Redacted audit reads; no restricted PII in `changes` | R-13 | F14 | 38.0.2 |
| WSR-20 | Set-based paginated catalogue and roster RPCs | R-10 | F18 | 38.0.1 |
| WSR-21 | "Appears on" requires a contributor relationship naming the caller | R-09 | F20 | 38.0.2 |
| WSR-22 | Strict ISO date validation + ordering | R-14 | F19 | 38.0.1 |
| WSR-23 | Remove/condition the `created_by` visibility fallback | R-15 | F21 | 38.0.2 |
| WSR-24 | `relationship_id` NOT NULL on attachments and grants (audit first) | R-16 | F22 | 38.0.1 |
| WSR-25 | Migration 190: BEFORE UPDATE trigger blocking `user_id` changes | R-17 | F3 pre-existing | 38.0.1 |
| WSR-26 | Verify + explicitly revoke `service_role` audit UPDATE/DELETE | S1 | S1 | 38.0.2 |
| WSR-27 | Minimal Member-facing consent surface | R-18 | — | 38.0.1 |

**WSR-24 note:** pulled into 38.0.1 by the planner, and correctly. A NULL `relationship_id` makes
migration 186's helper match ANY accepted relationship in the workspace, which defeats WSR-06's
custody binding directly. It is load-bearing for slice B, not hygiene.

**WSR-25 note:** the mechanism is a `BEFORE UPDATE` trigger, NOT a `WITH CHECK` change — a Postgres
RLS `WITH CHECK` clause sees only the NEW row and cannot compare against OLD. Migration 190 is
independent of the rest of the phase and ships first, alone. The hole it closes is **pre-existing
from migration 078** and lets a Phase 21 `co-owner`/`editor` seize custody today.

**Coverage (38.0.1):** 14 requirements across 14 plans / 6 waves — WSR-01..06, 14, 15, 17, 20, 22,
24, 25, 27. **The 13 deferred to 38.0.2 are safe ONLY while the D-56 kill switch is OFF in
production** (R-03 + R-07). If the switch goes on before 38.0.2 ships, they stop being safe.

## v1.2 — Phase 50: The Crate Submissions Door Requirements

**RE-PLANNED 2026-10-04 after an adversarial review returned NO-GO** on the prior version of this
table (18 findings; see
`.planning/deliberations/2026-10-04-phase-50-adversarial-review-corrections.md`). CSUB-06, 07, 11,
12, 13, 14 are rewritten below — not merely reworded — because the mechanisms they pointed at
changed: the valve now gates submission creation rather than account creation (Correction 1), and
"accepted but not rights-ready" is now four distinct, separately-gated things rather than one
badge painted over an unchanged, splits-blocking admit gate (Correction 2). CSUB-19/20/21 are new.
Full reasoning and file:line grounding for every change: see this phase's
`50-SLICES.md`.

Derived from `.planning/deliberations/2026-10-04-owner-decisions-submissions-and-gate-0.md`
(16 sections, owner-ratified 2026-10-04), its companion
`.planning/deliberations/2026-10-04-work-to-track-eligibility-resolution.md`, and the adversarial
review's corrections. Full slice-level grounding (file:line citations, dependency order, migration
flags): see `.planning/phases/50-crate-submissions-door-valve-rights-enforcement/50-SLICES.md`.
These requirements extend the existing `/admin/sync-library` surface (Phase 26/30) — none of them
stand up a second queue.

| ID | Requirement | Decision | Slice |
|---|---|---|---|
| CSUB-01 | Member can submit up to 3 songs in one submission; each song becomes its own independently reviewable item | §9 | 5 |
| CSUB-02 | Submission captures contact info once per person and an ownership question ("yours, or do you represent them?") as MANDATORY intake, separate from an OPTIONAL questionnaire where every question is genuinely skippable (including the splits-agreed question, whose "agreed and written down" answer reads the corrected, build-free copy line); a catalogue-scale flag routes to a human conversation, never a bulk queue; upload happens before either intake or questionnaire | §5, §11, §1, §16 (ratified Finding 10) | 5 |
| CSUB-03 | How someone arrived (self-serve submission intent, a Crate-submission invite, or ordinary signup) is captured at signup, carried in `user_metadata`, and is never re-derived afterward. Display/provenance only — this field has no enforcement role; CSUB-06/07's valve reads submission-creation-time attribution, never this field | §3, §6 | 4 |
| CSUB-04 | Leadership can close and reopen unsolicited `sync_listings` creation (not account creation); the state change is audited and takes effect on existing submission traffic immediately, not only on a future population | §12 (corrected per Finding 1/14) | 1 |
| CSUB-05 | When closed, a visitor sees why (as a courtesy, non-authoritative pre-check before signup), can join a list to be told when it reopens, and can still reach the team directly if they have a larger catalogue | §12 | 4 |
| CSUB-06 | **REWRITTEN.** Anyone may create an account for the sole purpose of submitting a song, UNCONDITIONALLY — no invite required, and account creation never reads or is gated by the valve. The valve lives entirely in application code at submission-creation time (CSUB-04), re-evaluated on every attempt, never once at signup | §12 (corrected per Finding 1 — account creation must never confer permanent submission rights) | 4 |
| CSUB-07 | **REWRITTEN.** A submission begun while the valve is open is covered by a durable (DB-persisted), short-TTL grant; after the valve closes, only a live grant — never a standing account-level right — lets a new unsolicited `sync_listings` row be created | §12 (corrected per Finding 1) | 1 |
| CSUB-08 | A Funūn Team Member can invite a specific artist to submit a specific song that artist shared publicly; the artist may swap the song before submitting, with a reply-able email thread open to discuss the swap | §13 | 6 |
| CSUB-09 | A Funūn Team Member can send a single-use, non-shareable, email-bound invite to someone with no particular song in mind | §13 | 6 |
| CSUB-10 | Both invite types are exempt from the valve via the SAME submission-creation check used everywhere else (an `inviteAttributed` input, never a second bypass path); the review queue shows who invited the artist and why, using a value distinct from the existing `entry_source`/`admin_invited` meaning | §13 | 6 |
| CSUB-11 | **REWRITTEN.** Any Funūn Team Member with queue access can claim an `under_review` submission via an atomic compare-and-set (never a race); only the claimant can release it; leadership can force-reclaim a stale claim, audited; proven by a real two-session concurrency test. The accountable claimant (`claimed_by`) is structurally separate from a CSUB-17 share-grant recipient — holding a grant never implies a claim | §4, §15 (corrected per Finding 5) | 7 |
| CSUB-12 | **REWRITTEN.** Advancing a song into The Crate (catalogue admission) no longer requires rights-completeness as a precondition. AI-provenance eligibility (`resolveTrackAiProvenance`, consuming external migration 230) is an independent LICENSING-READINESS signal, folded into the existing `rightsBadge()` tri-state alongside rights-completeness and sample-clearance — never a fourth, independently-drifting signal, and never blocking admission. Unresolved and disqualified verdicts both route to the SAME `'contact'` bucket an uncleared sample already uses; unresolved is never read as clean | §5, §7, §10 (corrected per Finding 2 — modeled as one of four distinct lifecycle facts, not a badge on an unchanged gate) | 3 |
| CSUB-13 | **REWRITTEN.** Catalogue admission (`status = 'admitted'`) requires only staff quality judgment, metadata completeness, and project-type eligibility — NOT rights-completeness. A song accepted but not yet rights-ready is therefore actually admittable, visible and pitchable in the catalogue, routed to "contact," never instantly licensable; proven by transition tests covering incomplete splits, an uncleared sample, and unresolved/disqualified AI-provenance as three independent paths into the same "contact" state, each confirmed to still list (not hide) the song on every buyer-facing surface that reads `rightsBadge` | §5 (corrected per Finding 2 — today's gate structurally blocks this; the fix changes the gate, not just the badge) | 3 |
| CSUB-14 | **REWRITTEN per ratified Finding 11.** The artist can see what is outstanding on their song. A Funūn Team Member may DRAFT a proposed entry on the artist's behalf — visibly marked PROPOSED, taking no effect until the artist confirms it. Separately, and only when absolutely necessary, a Funūn Team Member may DIRECT-FILL an entry that takes REAL EFFECT IMMEDIATELY, with no confirmation step — gated instead by an elevated permission, a required stated reason, an immutable audit record, immediate artist notification, and an explicit correction route. Requiring confirmation on direct-fill would collapse it into a second draft path and delete the exceptional fallback the owner asked to keep | §5 (ratified contradiction — direct fill takes real effect, heavily gated, not a second draft path) | 8 |
| CSUB-15 | The artist sees acknowledgment immediately on submission (ships with CSUB-01/02, not deferred) and the eventual outcome — including a decline or an intake-stage decline — and never sees internal staff review discussion | §4, §15 (receipt timing corrected per Finding 9) | 5 (receipt), 9 (outcome) |
| CSUB-16 | A Funūn Team Member can leave a general comment or a comment pinned to a moment in the track on a submission under review, visible only to staff, in a staff-only data store never shared with the artist-facing `work_version_pins` table | §15 | 10 |
| CSUB-17 | A Funūn Team Member can nudge a colleague who already has queue access, or grant a look to someone who does not (e.g. an AE); the two are visually distinguished; the grant is audited via `logStaffAction` on creation AND, separately, the first time the recipient opens the shared material; the grant is scoped to exactly one submission and never implies queue-wide access | §15 (corrected per Finding 15 — opening is its own audited event, and scope is explicit) | 10 |
| CSUB-18 | A submission that is not yet admitted cannot be mechanically added to a Selects (already fixed, #148, merged — pre-satisfied) or reach ANY OTHER buyer-facing surface, verified by one cross-surface negative test suite rather than a Selects-only re-check, and is visibly marked as not licensable wherever it is shared internally | §15 + a verified, already-fixed gap in `addSelectsTrack()` (corrected per Finding 16) | 10 (test), pre-satisfied (#148) |
| CSUB-19 | **NEW.** A submission's intake decision ("is this entering review at all?") is a distinct, recorded stage from its eventual review outcome: new `under_review` (accepted for review) and `declined` (intake-stage no, distinct from `rejected`) states let the queue tell "nobody has looked yet" apart from "we declined at the door" apart from "we're reviewing it" | §3, §4 (Finding 4 — the two-stage lifecycle the prior plan collapsed into one gate) | 7 |
| CSUB-20 | **NEW.** Open, unsolicited submission intake is protected by rate limiting, file-type/size validation, a per-account submission quota (distinct from the per-submission 3-song cap), submission-scoped orphan-upload cleanup, and a staff abuse-suspension action — assigned an explicit owner, none deferred as "necessary but not sufficient" with nobody building it | §12 (Finding 8 — §12's abuse controls previously had no owner) | 2 |
| CSUB-21 | **NEW.** Every rights-bearing or admit-adjacent audit record (staff direct-fill, a share-grant, a share being opened, a stale-claim reclaim) is immutable and attributable, and a share-grant's scope is enforced server-side as exactly one submission, never general queue access | §15, §5 (Findings 5, 11, 15 — the structural guarantee underlying several corrected requirements above, stated once as its own test obligation) | 7, 8, 10 |

**Explicitly out of scope for Phase 50 (decided or deferred elsewhere — do not register as a gap
here):** the "I'd like this looked at" lighter intake door (CUT by the owner, §16); bulk catalogue
intake (§11); SMS/iMessage outbound; staff discovery/browse of public music; migration 230 itself
and the A&R permission widening on `/admin/sync-library` (migration 230 built/in-flight on a
separate branch, consumed by CSUB-12 — see `50-SLICES.md`'s external-dependency note; A&R admit
access already shipped, #147, merged); the split-document upload build (owner-decisions §1's
"next" half — only its honest copy line is in scope, via CSUB-02); Gate 0's bench test
(owner-decisions §2 — unrelated to this phase, tracked under its own `### Gate 0` roadmap entry).

**Coverage:** 21 requirements, 1 phase (Phase 50), 10 slices. CSUB-18's Selects half is
pre-satisfied by #148 (merged); the requirement remains open for the broader cross-surface test.
---
---
*Requirements defined: 2026-07-03*
*Last updated: 2026-10-04 — Phase 50 RE-PLANNED after an adversarial review returned NO-GO on the first pass (`.planning/deliberations/2026-10-04-phase-50-adversarial-review-corrections.md`). CSUB-06, 07, 11, 12, 13, 14 rewritten (not reworded) — the valve now gates submission creation rather than account creation, and "accepted but not rights-ready" is modeled as four distinct lifecycle facts rather than a display badge on an unchanged, splits-blocking admit gate. CSUB-19/20/21 added (two-stage intake lifecycle, abuse controls, audit/scope guarantees). 21 requirements total, same 10-slice count, reordered so catalogue-admission eligibility enforcement is a prerequisite ahead of every intake-expanding slice. Prior entry: 2026-10-04 — Phase 50 registered CSUB-01..CSUB-18 (The Crate Submissions Door: valve, invites, rights-enforced advance; 10 slices across the phase, derived from `2026-10-04-owner-decisions-submissions-and-gate-0.md` §16 and the work→track eligibility companion deliberation). IDs derived from the owner-ratified deliberation directly (no separate CONTEXT.md yet — phase not discussed); phase-scoped. Prior entry: 2026-09-06 — Phase 38.0.1 registered WSR-01..WSR-27 (Workspace Authorization Remediation; slices A + B + E + WSR-27 planned as Phase 38.0.1, C + D proposed as Phase 38.0.2). IDs derived from 38.0.1-CONTEXT.md R-01..R-18; phase-scoped. Prior entry: 2026-09-05 — Phase 38 registered WS-01..WS-31 (Member Organization & Team Workspaces; Slices A–D planned as Phase 38, E–G as 38.1, H–I as 38.2). IDs derived from 38-CONTEXT.md D-01..D-56; phase-scoped. Prior entry: 2026-08-17 — Phase 33 registered PLAYBOOK-01..10 (The Playbook double-sidebar shell + IT Team room read-only v1: `it` StaffRole + owner-run migration 114, Rail 1 entry + Rail 2 rooms/ghosts/role-conditional IT room, 4 markdown-rendered doc pages + Vercel file-tracing, bespoke live Monitoring Dashboard — health/digest/thresholds/vendors/uptime link-out). IDs derived from 33-CONTEXT.md D-01..D-10 (no SPEC.md for this phase); phase-scoped. Prior 2026-08-16 entry: Phase 31 Slice-1 R1/R2/R5/R10/R11/R12 — phase-scoped, distinct from Phase 19's.*

## v1.2 — Phase 42: Writer's Room — Room Shell Requirements

**Derived at planning time, 2026-12-05, because this registry carried no IDs for Phase 42.** Search
space, stated: the whole 1,058-line file grepped for `42` and `Writer` — the only hits were `D-42`
(a Phase 38 decision) and a migration-ceiling note. IDs are derived from
`.planning/phases/42-writer-s-room-room-shell-presentation-only-no-schema/42-CONTEXT.md`'s **D-01
through D-33**, which is the authoritative decision record for the phase, plus the five corrections
`42-RESEARCH.md` made to upstream claims. Phase-scoped, per this file's own convention.

**The ROADMAP's nine items for Phase 42 are SUPERSEDED** and are not the source of these IDs. They
were written on 2026-09-24 as a diff against the room as it then stood; the phase was re-scoped
against the bench and against d9 on 2026-12-05. Where the roadmap entry and `42-CONTEXT.md` disagree,
CONTEXT and `42-RESCOPE-AGAINST-BENCH.md` win.

| ID | Requirement | Decision | Plan |
|---|---|---|---|
| WRM-01 | The stream is the feed and the tabs are the index: one announcement per object at creation, interleaved by `created_at`, projected from `work_diary_events` plus one chat table plus the room's tasks | D-01, D-04 | 02, 10, 17 |
| WRM-02 | The stream excludes `kind='comment'` explicitly; anchored take and lyric comments never post to it | D-02, D-33 | 02, 10 |
| WRM-03 | The stream is an announcement surface, not a system of record: deleting a message removes nothing from `work_diary_events`, which has no UPDATE and no DELETE policy and none may be added | D-03 | 06, 10 |
| WRM-04 | Announce once, at creation. No announcement row is stored for a task, so re-announcement on a state change is impossible by construction, and ordering keys on `created_at` and never `updated_at` | D-05 | 02, 06 |
| WRM-05 | The composer is the add affordance, present on every tab, carrying all five ways into the song; the four-verb card is retired and Add audio stays reachable | D-06, D-07 | 16 |
| WRM-06 | First-visit tiles name the tab their result lands in and open the action in place, lighting that tab | D-08 | 16 |
| WRM-07 | Compact take rows expand into the full player, the working take starts expanded, and one player holds at a time through `take-transport.ts`'s registry | D-09 | 12 |
| WRM-08 | `is_keeper` is a shared boolean on `work_versions`, independent of the working take | D-10, D-32 | 05, 08, 12 |
| WRM-09 | Takes ships Recent and Starred, three source chips, label search and day groups | D-11 | 03, 12 |
| WRM-10 | The working take renders in a separate block ABOVE the sorted list, never as its first row; `workingTakeFirst` is deliberately not reused | D-12 | 03, 12 |
| WRM-11 | Anonymous, stream-only playback from a share link: no sign-in, no download, no membership granted, and a revoked, expired or never-issued token are indistinguishable | D-13, D-14 | 07, 14, 15 |
| WRM-12 | Expiry is 1, 7 or 30 days with 7 the default; only a 64-character token hash is stored and the plaintext token exists once, in the mint response | D-15 | 07, 14 |
| WRM-13 | Live share links list in a collapsed section inside the Takes tab, not as a fourth tab | D-16 | 12 |
| WRM-14 | H3's audit trail is a full access log: one row per open with a timestamp and at most a coarse country and region, no IP and no identity; a notice above the player before playback; a purge job shipping with it; and stricter grants than the share-link table around it | D-17, H3 | 07, 08, 14, 15 |
| WRM-15 | ToDos joins the index with two sections, For the room and Yours | D-18, D-19 | 06, 11, 17 |
| WRM-16 | A personal task never posts to the stream, and RLS rather than a projection filter is what hides it | D-20 | 02, 06, 11 |
| WRM-17 | The ToDos badge is open room tasks plus the viewer's own open personal tasks, and the tab reads that count rather than recomputing it | D-21 | 03, 11 |
| WRM-18 | Tab order follows the person across devices, stored as JSONB on `user_profiles` private by omission of a grant, with a keyboard reorder path that is the only path on a phone | D-22 | 03, 05, 08, 09, 17 |
| WRM-19 | Add-to-room stays in the roster; presence shows who is here and collapses to a pill | D-23 | 13 |
| WRM-20 | The Song tab is present with a real panel, not ghosted and not absent | D-24 | 09, 17 |
| WRM-21 | Light mode, this room only, gated on a chip test re-run on the light ground and droppable without unwinding anything | D-25 | 27, 28 |
| WRM-22 | d9's dark values exactly, the 22px radius with one 4px tail corner, the ~521px thread column, and Instrument Serif with Instrument Sans — applied to every component the Writer's Room renders | D-26, D-28, D-29 | 04, 09, 10, 13, 16, 18, 21, 22, 23, 24, 25, 26 |
| WRM-23 | The two accents are semantic: `--ac` is the doing colour and `--ac2` is the people colour. Status keeps its own triad and the doing accent is never a status | D-27 | 02, 04, 10, 21, 22, 23, 24, 25, 26 |
| WRM-24 | `½ width` lyric placement is rebuilt in `LyricsPad` with the `/layout` write path restored, module interleaving staying retired, and the absence assertion superseded rather than deleted | D-30 | 18 |
| WRM-25 | Splits ships as a tab with the sheet behind it, after a written rights read that gates it | D-31 | 19, 20 |
| WRM-26 | A docked transport is reachable from every tab, in take mode only, holding no player state of its own; bars and the Song-mode readout are Phases 43 and 44 | re-scope item 6 | 13 |
| WRM-27 | Migration 239's provenance-guard error message and function comment no longer assert a writable-column inventory that `is_keeper` falsifies, repaired forward in the migration that adds the column | label-integrity | 05, 08 |
| WRM-28 | Phase 42 executes on a base rebased onto `origin/main` (zod 4, migration ceiling 255) and claims 256 onward after a three-input revalidation against the live directory, the production ledger and every in-flight claimed number | C-2, C-3 | 01, 08 |

**Excluded, by decision, and not gaps.** From `42-CONTEXT.md`'s Deferred Ideas: the Song builder
(Phase 44); the app-wide palette port (Phase 42.1); download on a shared take link and
`navigator.share({files})`; watermarked previews for shared takes; song-level tempo, metre and key
(Phase 43); Splits as a rights *surface* beyond the tab; and non-members in a writing room, which is
the account model rather than the layout. From `42-RESEARCH.md`'s Open Questions, out by the
researcher's own recommendation: the unread model, and stream pagination beyond the first 60 rows.

**One overruled recommendation, recorded because the overrule has a condition attached.**
`42-RESEARCH.md` Open Question 2 recommended **no Splits tab in Phase 42**. D-31 (owner, 2026-12-05)
puts it back **with a rights review as a hard gate before it ships**. WRM-25 therefore has two plans:
`42-19-PLAN.md` is the gate and `42-20-PLAN.md` is the implementation. Skipping the gate is not a
shortcut; it is a different decision from the one the owner took.

**Coverage:** 28 requirements across 28 plans in 10 waves. Every ID appears in at least one plan's
`requirements` frontmatter. Three assumptions are carried rather than resolved and are recorded as
OPEN in `42-MIGRATION-LEDGER.md`: the access-log retention period (proposed 30 days, matching
migration 218), the lawful basis for deriving coarse location from a request IP (proposed legitimate
interest in protecting unreleased material), and whether the platform geo headers are populated on
this Vercel plan (zero in-repo usages today, verified in `42-14-PLAN.md` before anything depends on
it, with a graceful null either way).

---
---
*Requirements defined: 2026-07-03*
