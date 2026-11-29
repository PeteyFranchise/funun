# Codex prompt — review revision 3, and deliberate the D-16 capture decision

**Sent:** 2026-10-12 · **Answer received** — verdict **DO NOT EXECUTE**, see the RESPONSE file.

> **Two claims in this prompt were refuted.** It says the audio ceiling is 250MB — the live limit is
> **50 MiB** (`lib/vault/track-audio.ts:2`); the 250MB constant belongs to the dead `release-audio`
> helper and the bucket's 250MB exists for stems ZIPs. It says masters are WAV and FLAC — the live
> path accepts **mp3, wav, m4a, aac, flac, ogg, webm** (`track-audio.ts:6-25`). The prompt body is
> left verbatim per the archive convention.

**Why this exists.** Revision 3 of `50.5-01-PLAN.md` is committed at `a92abf2c`, absorbing the
revision 2 review, the owner's canonical definition, D-16, and the clearance-states correction.
Revisions 1 and 2 both came back DO NOT EXECUTE. The owner asked for a third review, and for the
blocking capture decision to be deliberated rather than guessed.

**New facts verified in source 2026-10-12 that change the capture question.** I had framed it as
"copy the master versus build versioning". Versioning effectively already exists:

| claim | evidence |
|---|---|
| the live audio path writes a NEW immutable UUID-keyed object per upload | `validateTrackAudioPath` requires `${userId}/${projectId}/${trackId}.[master.]<UUID>.<ext>` (`lib/vault/track-audio.ts:63-71`); `upsert: false` (`audio/route.ts:90`); the comment at `:74` reads *"Upload to a new immutable path"* |
| **the previous object is DELETED on replace** | `audio/route.ts:122-123` and `audio/complete/route.ts:93-94` both `remove([previousPath])` |
| and on delete | `audio/route.ts:172` (master), `:184` (track) |
| the old overwriting public-URL path is dead | `uploadTrackAudio` (`lib/storage/index.ts:29-33`, `upsert: true`, `getPublicUrl`) has **no caller** in `app/`, `components/` or `lib/` — only a test comment references it |

So the real decision is narrower: **stop deleting the admitted object, or copy it somewhere The
Crate controls.**

**Prompt as sent, verbatim, below.**

---

FUNŪN — PHASE 50.5 REVISION 3 REVIEW, AND THE D-16 CAPTURE DELIBERATION

Two things. Part A is the review. Part B is a decision the owner has to make and wants
deliberated with him rather than handed to him. Answer both in one block.

═══════════════════════════════════════════════════════════════════════
PART A — REVIEW REVISION 3
═══════════════════════════════════════════════════════════════════════

Committed at a92abf2c. 11 tasks, two migrations (expand 243, contract 245), an explicit
deploy-safe sequence. It absorbs your revision 2 review, the owner's canonical product
definition, D-16, and your clearance-states correction. Its header lists every claim and task
it supersedes, including my false three-states claim.

You returned DO NOT EXECUTE twice. Assume there is a third thing.

A1. Is there a SEVENTH instance of the project/song conflation inside revision 3? You found one
    inside revision 1's fix and one inside revision 2's. The places I would look: the catalogue
    row shape in Task 4 (I kept project artwork, because the owner's definition explicitly
    allows a project to supply artwork, and dropped genre, because it does not); the clearance
    authority's applicability rule in Task 6; the staff rendering in Task 7; and the captured
    song itself, which is a new object that could easily be captured at the wrong grain.

A2. Two gaps I found by walking the owner's nine bullets, which neither of your reviews raised:
    license_requests appeared ZERO times in revision 2, and playback was withheld and never
    rebuilt. Are there others? Walk the nine bullets yourself against revision 3 and tell me
    which are still not fully covered. Do not take my word that Tasks 4 and 8 close them.

A3. Is the expand/contract split correct as written? 243 is additive and leaves
    project_license_terms and license_request_tracks in place; 245 removes them and makes
    buyer_shortlists.track_id NOT NULL. Does anything in 243 break a deployed writer, and does
    anything in 245 run before its last reader is gone?

A4. Is the "ships alone / must ship together" table right? I put Tasks 4, 6, 7, 8, 9 and 10 in
    one must-ship-together group because they share the captured song and the assessment. Is
    that group too big to land safely in one deploy, and can it be split?

A5. The versioned clearance assessment must be able to REGRESS when evidence is revoked or
    disputed. Is my Task 6 specification of that strong enough to implement, or still
    hand-waving? What does regression do to a buyer who has already been shown Rights ready,
    and to a request already submitted against it?

A6. Any claim in revision 3 that is factually wrong about this codebase. Cite file:line. My
    running total in this phase is nine.

═══════════════════════════════════════════════════════════════════════
PART B — THE CAPTURE DECISION, TO DELIBERATE
═══════════════════════════════════════════════════════════════════════

D-16 says a song admitted to The Crate is captured, not pointed at. Capturing the FACTS is
settled. The open question is the AUDIO, and it blocks migration 243 and Task 8 (playback).

I originally framed this as "The Crate holds its own copy of the master" versus "a pinned
reference to an immutable file version", implying the second needed versioning built. That was
wrong. Verified in source today:

  - every upload already lands at a NEW immutable UUID-keyed path:
    ${userId}/${projectId}/${trackId}.[master.]<UUID>.<ext>
    (validateTrackAudioPath, lib/vault/track-audio.ts:63-71; upsert:false at
    audio/route.ts:90). The comment at audio/route.ts:74 says "Upload to a new immutable path."
  - BUT the previous object is DELETED when the artist replaces it
    (audio/route.ts:122-123, audio/complete/route.ts:93-94) and when they delete the track or
    master (audio/route.ts:172, :184).
  - the older overwriting path (lib/storage/index.ts uploadTrackAudio, release-audio bucket,
    upsert:true, public URL) has no caller in app/, components/ or lib/.

So the versions exist; they are just garbage-collected. A pinned path would dangle the moment an
artist replaces or deletes. The decision is therefore between, at least:

  OPTION 1 — RETAIN. Stop deleting an object once it has been admitted to The Crate. The
             delete calls become conditional on the object not being a captured Crate artifact.
  OPTION 2 — COPY. At admission, copy the bytes to a bucket The Crate controls, with its own
             lifecycle, and point the captured record there.
  OPTION 3 — anything you think is better, including a hybrid.

DELIBERATE THESE. I want the trade-offs, not a vote. Specifically:

B1. STORAGE COST. Masters are WAV and FLAC and the client-side ceiling is 250MB per track
    (lib/storage/index.ts:7 — tell me if that constant is not the effective limit on the live
    track-audio path, since it belongs to the dead release-audio helper). What does each option
    cost at, say, 1,000 and 10,000 admitted songs, and does Option 2 double storage for every
    admitted song forever?

B2. WHAT EACH OPTION PROVES IN A DISPUTE. A buyer licensed a recording eighteen months ago and
    now asks what exactly they licensed. Which option answers that, and how strongly? Does
    Option 1 prove anything Option 2 does not, or vice versa? This is the reason the decision
    matters and I do not want it decided on storage cost alone.

B3. FAILURE MODES. Option 1 leaves the bytes under the artist's storage prefix and depends on
    every current and FUTURE delete path honouring the condition — a guard someone can forget
    to add to a new route. Option 2 has a copy that can fail halfway at admission. Which
    failure is more likely, which is more detectable, and which is worse?

B4. WHAT EACH COSTS TO BUILD, concretely: which files, how much of migration 243 changes, and
    whether either can be changed later without a second migration. If one is reversible and
    the other is not, say so loudly.

B5. DOES THE ARTIST'S RIGHT TO DELETE SURVIVE EITHER? The owner was explicit that D-16 does not
    lock the artist out of their own workspace. Under Option 1, "stop deleting" is literally a
    refusal to delete the artist's file. Is that defensible, and what should the artist be told
    and offered instead? Withdrawal from The Crate already exists as a status.

B6. YOUR RECOMMENDATION, with the one fact that would change it.

Do not implement any of Part B. The owner decides.

CONSTRAINTS, unchanged: migrations are human-pushed, never `supabase db push`; the ten
write-freeze files are yours until handback; CI validate must pass in full; no jsdom; copy reads
like a person in the music industry with NO DASHES; public repo.

RETURN FORMAT: one fenced markdown code block titled
FUNŪN PHASE 50.5 — REVISION 3 REVIEW + CAPTURE DELIBERATION, with:

  VERDICT — EXECUTABLE / EXECUTABLE WITH CHANGES / DO NOT EXECUTE
  A1-A6 — answered in order, findings by severity with file:line
  NINE BULLETS — your own walk, each marked covered / partial / not covered
  PART B — B1-B6 answered, then the options side by side, then your recommendation
  FALSE CLAIMS — anything wrong in revision 3 or in this prompt, file:line
