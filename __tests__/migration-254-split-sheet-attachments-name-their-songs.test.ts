import { readFileSync } from 'fs'
import path from 'path'

// HONEST SCOPE: every assertion below is a TEXT-LOCK against the migration's
// SQL source. It proves the CHECK/FK/COMMENT statements are present in the
// shape this file expects — it does NOT execute any of this SQL, so it
// proves nothing about whether PostgreSQL actually refuses a NULL track_id
// or actually accepts a real one at runtime. That behavioural proof lives in
// scripts/d21-migration-254-verify/ (a sibling of scripts/crate-scratch-
// verify/), which applies migrations 067 and 254 to a real embedded
// PostgreSQL 17 instance and inserts both a NULL and a real track_id,
// asserting the refusal and the success by SQLSTATE and constraint name.
// Run its README's instructions to reproduce; this suite does not run it
// automatically (no Postgres binary is assumed present in CI).
const sql = readFileSync(
  path.join(process.cwd(), 'supabase/migrations/254_split_sheet_attachments_name_their_songs.sql'),
  'utf8'
)

// Executable SQL only. This migration's comments necessarily quote the shapes
// it retires ("covers the whole release", "ON DELETE SET NULL"), so a check run
// against the raw text would pass on prose and prove nothing.
const executable = sql.replace(/--[^\n]*/g, '')

// The COMMENT ON ... IS '...' bodies are documentation too, and they also quote
// the retired vocabulary. Strip them before asserting what the migration DOES.
const statements = executable.replace(/COMMENT ON[\s\S]*?';/g, '')

// And for the NEGATIVE assertions, strip every remaining SQL string literal:
// the fail-loud RAISE EXCEPTION message names the action it refuses to leave
// installed, which is prose inside executable code. What must not contain
// `ON DELETE SET NULL` or `ON DELETE RESTRICT` is the DDL itself.
const ddl = statements.replace(/'(?:[^']|'')*'/g, "''")

describe('migration 254 — split sheet attachments name their songs (D-21)', () => {
  it('is explicitly human-gated and wrapped in one transaction', () => {
    expect(sql).toContain('HUMAN-GATED')
    expect(executable.match(/\bBEGIN;/g)).toHaveLength(1)
    expect(executable.match(/\bCOMMIT;/g)).toHaveLength(1)
  })

  it('cites the owner decision it implements', () => {
    expect(sql).toContain('D-21')
    expect(sql).toContain('.planning/deliberations/2026-11-29-split-sheets-name-their-songs.md')
  })

  describe('(a) the database refuses a NEW unnamed song', () => {
    it('adds a CHECK requiring track_id, marked NOT VALID so it applies over legacy nulls', () => {
      expect(statements).toMatch(
        /ADD CONSTRAINT split_sheet_attachments_names_its_song\s*\n?\s*CHECK \(track_id IS NOT NULL\) NOT VALID;/
      )
    })

    it('is re-runnable: the constraint is dropped if present before being added', () => {
      expect(statements).toContain(
        'DROP CONSTRAINT IF EXISTS split_sheet_attachments_names_its_song'
      )
    })

    // The whole point of NOT VALID here is that the existing rows are NOT
    // judged. Validating would fail while any legacy null remains, and the
    // only way to make it pass would be to invent a song for rows whose song
    // nobody knows.
    it('never validates the constraint, which would require guessing', () => {
      expect(ddl).not.toMatch(/VALIDATE CONSTRAINT/i)
    })
  })

  describe('existing null rows are left strictly alone', () => {
    // .planning/deliberations/...md: "Existing null rows cannot be
    // auto-migrated, because the schema cannot distinguish an explicit
    // whole-release selection from an attachment whose track was deleted."
    // A migration that wrote to them could only turn a guess into a record.
    it('writes no row data at all: no INSERT, UPDATE or DELETE anywhere', () => {
      expect(ddl).not.toMatch(/\bINSERT\s+INTO\b/i)
      expect(ddl).not.toMatch(/\bUPDATE\s+public\./i)
      expect(ddl).not.toMatch(/\bDELETE\s+FROM\b/i)
    })

    it('does not drop 067 null-permitting unique index while those rows await classification', () => {
      // It is the only remaining uniqueness guarantee over the legacy nulls.
      expect(ddl).not.toMatch(/DROP INDEX/i)
      expect(sql).toContain('idx_split_sheet_attachments_unique_project_only')
    })
  })

  describe('(b) a deleted track no longer silently demotes the agreement', () => {
    it('recreates the foreign key as a blocking action, never SET NULL', () => {
      expect(statements).toMatch(
        /ADD CONSTRAINT split_sheet_attachments_track_id_fkey\s*\n?\s*FOREIGN KEY \(track_id\) REFERENCES public\.tracks \(id\)/
      )
      // 067's choice is gone from every executable statement.
      expect(ddl).not.toMatch(/ON DELETE SET NULL/i)
    })

    // The detail most likely to be "simplified" into RESTRICT. RESTRICT is not
    // deferrable, so it raises even when the referencing row is being removed
    // by a sibling cascade in the same statement — which is precisely what
    // DELETE FROM vault_projects does (tracks.project_id and
    // split_sheet_attachments.vault_project_id are both ON DELETE CASCADE).
    // Deferring to COMMIT makes project deletion independent of trigger order.
    it('defers the check to COMMIT rather than using RESTRICT', () => {
      expect(ddl).toContain('ON DELETE NO ACTION')
      expect(ddl).toContain('DEFERRABLE INITIALLY DEFERRED')
      expect(ddl).not.toMatch(/ON DELETE RESTRICT/i)
    })

    it('refuses to proceed rather than silently leaving SET NULL in force', () => {
      // A DROP that finds nothing would otherwise report success while 067's
      // action stayed installed: a structural change that passes without
      // changing anything.
      const block = statements.slice(statements.indexOf('DO $$'), statements.indexOf('END $$;'))
      expect(block).toContain('RAISE EXCEPTION')
      expect(block).toContain('IF fk_name IS NULL THEN')
      // Discovered by catalog lookup, not by assuming Postgres' generated name.
      expect(block).toContain('pg_constraint')
      expect(block).toContain("'public.tracks'::regclass")
    })
  })

  describe('(c) the doctrine is recorded in the live schema', () => {
    it('comments the column and both constraints', () => {
      expect(executable).toContain('COMMENT ON COLUMN public.split_sheet_attachments.track_id')
      expect(executable).toContain('COMMENT ON CONSTRAINT split_sheet_attachments_names_its_song')
      expect(executable).toContain('COMMENT ON CONSTRAINT split_sheet_attachments_track_id_fkey')
    })

    it('tells a future reader that a null means evidence about NO song', () => {
      const columnComment = sql.slice(sql.indexOf('COMMENT ON COLUMN public.split_sheet_attachments.track_id'))
      expect(columnComment).toContain('NO song')
    })
  })

  it('reloads the PostgREST schema cache after a schema change', () => {
    expect(sql).toContain("NOTIFY pgrst, 'reload schema'")
  })
})
