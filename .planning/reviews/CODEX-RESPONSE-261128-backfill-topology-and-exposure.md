# Codex response — the two backfill decisions

**Received:** 2026-11-28 · **Prompt:** `CODEX-PROMPT-261128-backfill-topology-and-exposure.md` (`413d4390`)

**Both answers: option 1.** A separate backfill attestation relation, and backfilled songs
buyer-invisible until re-reviewed.

**It rejected the cheaper option I invited it to take.** I explicitly said that if option 2 (an
artifact state the approval predicates exclude) were sufficient, it should say so, because this
phase over-builds. Its answer is that option 2 improves presentation without creating structural
eligibility: *"an approval writer given only artifact_id can still approve an artifact without
checking its review state, and an FK cannot enforce 'the referenced artifact must have
review_state = passed.'"* Every writer would still have to remember the predicate, and a forgotten
one recreates false approval under a new field name.

**The sharpest point is that "unreviewed quality review" is a permanent semantic contradiction.** A
quality review claims a named person approved these exact bytes; a backfill attestation claims the
system copied the current object and nobody has confirmed it is what was admitted. Those are
different claims, and keeping them in one table makes every future consumer part of the security
boundary.

**It also called my second question a false middle.** Exposing backfilled songs without licensing
them is not a safe compromise: the artist may have uploaded a replacement recording for an unrelated
Vault purpose, and backfill can copy it under the old admission. Showing it to buyers *"would
disclose and commercially present bytes that were never confirmed as the submitted recording"*, and
buyer exposure itself represents that Funūn considers the recording part of its catalogue. Staff
playback for the purpose of re-review is fine; buyer exposure is not.

**THE WARNING THAT MATTERS MOST, and which I had not considered:** re-review must review the
**immutable captured `crate-audio` object**, with its digest checked again — *not* whatever
`tracks.audio_file_url` points at by then. Otherwise a song passes review while a different stored
object is the one actually approved, and the original race returns through the back door.

It declined to invent a count for how many songs this affects, saying the authoritative number is
`admitted listings minus listings with a passed reviewed attestation`, and should be produced before
rollout rather than estimated.

**Response as received, verbatim, below.**

---

FUN≈™N — BACKFILL DESIGN RECOMMENDATIONS

DECISION 1 — BACKFILLED ROW TOPOLOGY

Recommendation: OPTION 1 — use a separate capture/backfill attestation relation.

A backfill and a quality review are different claims:

- Quality review: a named person approved these exact bytes.
- Backfill attestation: the system captured these bytes from the current object, but nobody has confirmed they are the bytes originally admitted.

Putting both in crate_quality_reviews makes "unreviewed quality review" a permanent semantic contradiction. Option 2 improves presentation, but it does not create structural eligibility: an approval writer given only artifact_id can still approve an artifact without checking its review state, and an FK cannot enforce "the referenced artifact must have review_state = passed." Every writer would still need to remember the predicate.

With option 1, a backfilled artifact has backfill_attestation_id and no quality_review_id. The two bases should be mutually exclusive. The 50.5C approval writer can require a passed byte-tied quality review; a backfill attestation cannot accidentally satisfy that requirement. Then 50.5E freezes approved artifacts and does not need to reinterpret provenance again.

Concrete cost:

- One additional append-only relation and an XOR/check constraint connecting an artifact to either a real review or a backfill attestation.
- Re-review needs an explicit append-only promotion path.
- Queries displaying capture history must join one additional relation.

That cost is justified because it removes repeated legal-significance predicates from 50.5C and 50.5E. This is not speculative infrastructure: both downstream slices already need to distinguish these facts.

Cost of option 2:

- Less schema now, but every approval, current-approval, manifest and freeze writer must remember that "verified storage" is not "human-reviewed audio."
- artifact.status must either carry two unrelated meanings—storage integrity and human review—or gain another column.
- A forgotten predicate recreates the exact false-approval problem under a different field name.

Cost of option 3:

- Lowest immediate effort and highest permanent ambiguity.
- A quality_review_id would continue to mean either "reviewed" or "explicitly not reviewed."
- Every future consumer becomes part of the security boundary.

Important implementation point:
Do not erase the backfill attestation after re-review. It remains truthful historical evidence. Re-review should append a real review tied to the exact immutable captured object and digest. It should review the captured crate-audio copy—not re-read the mutable tracks.audio_file_url—or the original race returns.

DECISION 2 — LICENSING BEFORE RE-REVIEW

Recommendation: OPTION 1 — buyer-invisible and non-licensable until re-reviewed.

Option 2 is not safely neutral. A buyer preview is not a licence, but the problem is broader than contractual commitment. The artist admitted recording A, may later have uploaded recording B for an unrelated Vault purpose, and backfill can copy B using A's old admission. Showing B to buyers would disclose and commercially present bytes that were never confirmed as the submitted recording.

A "not currently licensable" label solves buyer expectation only partially. It does not solve whether the artist authorized this particular recording for buyer audition. Buyer exposure also communicates that Funūn considers the recording part of its catalogue. That is a meaningful product representation even before money changes hands.

Staff-only playback for the purpose of re-review is appropriate. Buyer exposure is not.

Cost of option 1:

- Existing admitted catalogue entries remain unavailable until staff reviews their captured copies.
- There is a bounded operational queue at cutover.

Given the catalogue is described as small and early, this likely affects a small cutover set—plausibly single digits or low tens—but there is no inspected production count supporting an exact number. The authoritative count should be produced before rollout:

admitted listings
minus listings with a passed reviewed attestation for their captured artifact

A small queue is exactly when the stricter rule is cheapest. Weakening provenance now would create a permanent exception for a temporary migration workload.

Cost of option 2:

- Buyer confusion when an interesting song cannot proceed.
- Operational pressure to bypass the licence gate.
- Possible disclosure of a replacement recording the artist never submitted to The Crate.
- A preview URL becomes an unofficial commercial promise even if the legal button is disabled.

Cost of option 3:

- Unreviewed replacement bytes can be approved, frozen and licensed under an older admission.
- This collapses byte-tied review back into a listing-level assumption and defeats the purpose of 50.5B.

INTERACTION BETWEEN THE DECISIONS

Option 1 for topology makes the licensing rule substantially easier to enforce:

backfill attestation
  → staff-only captured artifact
  → exact captured copy reviewed
  → passed quality review appended
  → 50.5C approval permitted
  → exposure/licensing eligibility permitted
  → 50.5E freeze may include it

The approval writer should be the single structural gate. It must be impossible to create an approval from a backfill attestation alone. Freeze should then require a valid current approval rather than independently repeating provenance logic.

OWNER WARNING

Do not let "re-reviewed" mean that staff reviewed whatever tracks.audio_file_url points to later. The reviewed subject must be the immutable crate-audio object already represented by the artifact, with its digest checked again. Otherwise a song can pass review while a different stored object is ultimately approved.

The owner was therefore offered a real choice, but option 2 in Decision 2 is a false safe middle unless the artist or staff first reconfirms the exact captured bytes. Once that reconfirmation exists, it is already the re-review required by option 1.
