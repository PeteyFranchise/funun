'use client'

import { useState, type FormEvent } from 'react'

// ─── RoomComposer — one input, a mic, and five ways in (D-06) ───────────
//
// Replaces ComposerCard.tsx's four-verb grid. d9's own composer carries a
// FIFTH affordance the card never had — typing a message straight into the
// room — while keeping the card's original four reachable:
//   - type:   the text input itself, submitting to the message route
//   - mic:    the 34px accent circle, opening the hum capture flow
//   - file:   calling the existing `triggerAddAudio` (WorkPage.tsx:881)
//   - lyrics: routes to the Lyrics surface
//   - note:   routes to the Notes tab
// Lyrics and note are routes rather than inline actions — secondary
// affordances, not peers of the input — but they are two of the card's
// four verbs and the card is going away, so they must not be dropped.
//
// ONE INSTANCE PER ROOM, rendered once below the panel container, never
// once per tab. `StudioNotes.tsx:346` is the in-repo precedent for a tab
// carrying its own entry point; this component generalises that pattern
// to the whole room instead of re-deriving it per tab. Mounting one per
// tab would give each mount its own `draft` state, and a draft that
// vanishes the moment someone switches tabs is exactly the dead end this
// model removes (D-06 — the composer is present regardless of which tab
// is active, which only holds if there is one of it).
//
// `supportsCapture` is load-bearing and easy to lose (ComposerCard.tsx:27-30
// documented the same contract): the hum capture button asks the platform
// at runtime and reports the answer up, and when it is false the mic does
// not sit there as a dead button that opens a microphone that cannot
// open — it becomes the upload path instead. Add audio is unaffected
// either way; it is its own, always-live affordance. Under static render
// (`testEnvironment: 'node'`, no MediaRecorder) there is no capture, so the
// mic truthfully degrades to upload in every test here, the same
// behaviour `WorkPage.test.tsx:396-400` already documents for the retired
// card.
//
// No fetch. Every action is a callback prop — this directory's
// established discipline (RoomStream.tsx's own header states the same
// rule for the stream side of this room).

export type RoomComposerProps = {
  /** Text submitted from the input itself — the fifth way in. */
  onSubmitMessage: (text: string) => void
  /** Opens the hum capture flow. Ignored while `supportsCapture` is false. */
  onHum: () => void
  /** The existing add-audio trigger (`triggerAddAudio`, WorkPage.tsx:881). */
  onAddAudio: () => void
  /** Routes to the Lyrics surface. */
  onWriteLyrics: () => void
  /** Routes to the Notes tab. */
  onNote: () => void
  supportsCapture: boolean
}

const PLACEHOLDER = 'Hum it, type it, drop a take.'

export function RoomComposer({
  onSubmitMessage,
  onHum,
  onAddAudio,
  onWriteLyrics,
  onNote,
  supportsCapture,
}: RoomComposerProps) {
  const [draft, setDraft] = useState('')

  function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    const text = draft.trim()
    if (!text) return
    onSubmitMessage(text)
    setDraft('')
  }

  // Same degrade as the retired card's hum tile: when this browser cannot
  // record, the mic routes to the upload path instead of offering a
  // control that will never open. "Add audio" stays its own, unrelated
  // affordance regardless.
  const micLabel = supportsCapture ? 'Hum a melody' : 'Upload a take'
  const micGlyph = supportsCapture ? '🎙' : '⬆'
  const micAction = supportsCapture ? onHum : onAddAudio

  return (
    <form
      onSubmit={handleSubmit}
      // D-28: the 18px signature radius with a 4px tail at bottom left,
      // carried onto the composer so it reads as part of the conversation
      // rather than a toolbar sitting under it. Measured from
      // `private/bench/r3-d9/.../d9.css`'s `.n9-compose`: radius
      // 18/18/18/4, padding 8px with 16px on the leading edge, 13.5px
      // text.
      //
      // CORRECTED (42.1-06): this comment's opening line used to call the
      // radius "the 22px signature" while the className below has always
      // rendered 18px — the bench measurement this same comment cites. 22px
      // is the room's message-bubble radius (RoomStream.tsx); the composer
      // is a deliberate sibling at a smaller radius, not a copy of it. The
      // label now names the value that actually renders. The composite
      // corner radius still needs a literal arbitrary value (Tailwind
      // cannot mix a token class with a one-off corner); the 4px tail
      // corner below is the same 4px value every other composite radius
      // recipe in the room also uses, not an invented arbitrary one.
      className="mx-auto flex max-w-[521px] items-center gap-[8px] rounded-[18px_18px_18px_4px] border border-d9hair bg-d9sf py-[8px] pl-[16px] pr-[8px]"
    >
      <input
        type="text"
        value={draft}
        onChange={event => setDraft(event.target.value)}
        placeholder={PLACEHOLDER}
        aria-label={PLACEHOLDER}
        className="flex-1 bg-transparent text-[13.5px] text-d9ink placeholder:text-d9mu focus:outline-none"
      />
      <button
        type="button"
        onClick={onAddAudio}
        aria-label="Add audio"
        className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full border border-d9hair text-[14px] text-d9mu hover:text-d9ink"
      >
        <span aria-hidden="true">{'⬆'}</span>
      </button>
      <button
        type="button"
        onClick={onWriteLyrics}
        aria-label="Write lyrics"
        className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full border border-d9hair text-[14px] text-d9mu hover:text-d9ink"
      >
        <span aria-hidden="true">{'✎'}</span>
      </button>
      <button
        type="button"
        onClick={onNote}
        aria-label="Note"
        className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full border border-d9hair text-[14px] text-d9mu hover:text-d9ink"
      >
        <span aria-hidden="true">{'💬'}</span>
      </button>
      <button
        type="button"
        onClick={micAction}
        aria-label={micLabel}
        className="flex h-[34px] w-[34px] shrink-0 items-center justify-center rounded-full bg-d9ac text-[15px] text-d9bg"
      >
        <span aria-hidden="true">{micGlyph}</span>
      </button>
    </form>
  )
}

// ─── Manual-only behaviours (no jsdom in this repo, testEnvironment: 'node') ──
// 1. Typing into the input and submitting it as a message.
// 2. The mic opening the hum capture flow (HumCaptureButton's own flow,
//    not this component).
// 3. The file affordance opening the native file picker.
// 4. The draft surviving a tab change — provable only by a single mounted
//    instance persisting across a real tab click, which this static
//    render cannot exercise.
// 5. Whether the 4px tail corner reads as part of the thread, rather than
//    as a toolbar underneath it, at a real viewport.
