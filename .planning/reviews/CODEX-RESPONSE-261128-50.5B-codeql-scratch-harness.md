# CODEX RESPONSE — 2026-11-28 — two high CodeQL alerts blocking the 50.5B merge

Paired with `CODEX-PROMPT-261128-50.5B-codeql-scratch-harness.md`. Verbatim.

**Verdict: dismiss alerts 52 and 53 as `used in tests`. Do NOT weaken the rule, do NOT add
`paths-ignore`, do NOT ship a cosmetic path sanitiser.** Confirms the specific doubt the prompt
raised: normalise-plus-prefix-check is NOT an SQL-injection barrier, because the sink is the file
contents and CodeQL's `SqlInjectionConfig.isBarrier` only recognises SQL sanitisers and
model-defined `sql-injection` barriers.

---

# Recommendation

Dismiss alerts 52 and 53 as `used in tests`, with detailed comments. Do not weaken the repository-wide CodeQL rule, add `paths-ignore`, or ship a cosmetic path "sanitizer."

These alerts describe a real syntactic data flow, but not an exploitable security boundary under this harness's documented threat model.

## 1. Are they true positives?

### Alert 53 — path injection

CodeQL is factually correct that `MIGRATIONS_DIR` controls the directory passed to `readFileSync()`.

The relevant attacker would need to control the environment of this manually invoked Node process. To make that useful, they would also need a directory containing one of the four fixed filenames, with SQL they want executed.

In the documented workflow, the same trusted operator controls:

- `MIGRATIONS_DIR`;
- the local filesystem and copied harness;
- `PGHOST` and `PGPORT`;
- the disposable PostgreSQL instance;
- the `migration_runner` setup;
- invocation of the script.

Someone able to set this process's environment can ordinarily run another Node process, edit the scratch harness, or invoke `pg` directly with the same local credentials. Redirecting this script does not give them a meaningful new capability.

It would become a genuine vulnerability if an automated wrapper copied `MIGRATIONS_DIR` from a web request, untrusted PR metadata, artifact contents, or another lower-trust principal while running against a database that principal could not otherwise access. No such path exists here.

### Alert 52 — SQL injection

The flow is also syntactically accurate: file contents selected through an environment-influenced path are passed to `pg.query()`.

But executing the entire reviewed migration is the program's intended purpose. Migration DDL cannot be converted to a `$1` query parameter: PostgreSQL parameters represent values, not complete statements, identifiers, function bodies, grants, triggers, or transaction structure.

The effective attacker is therefore someone who can make the trusted operator execute attacker-controlled migration files. In this workflow, that already requires control of the operator's environment/filesystem or changes accepted into the repository. Path validation cannot make malicious SQL safe once that SQL has been accepted as the migration under test.

The repository being public does not make local environment variables remotely controllable.

My classification is:

- True positive as a conservative taint-flow observation.
- Not an exploitable application or CI vulnerability under the documented reachability and trust model.
- Properly classified as `used in tests`, rather than claiming the data flow does not exist.

## 2. Would option 1 clear both alerts?

No reliable expectation for both.

### Path alert

GitHub's path-injection guidance explicitly recommends resolving/canonicalizing a candidate and checking that it remains beneath a safe root. That can be a meaningful barrier when the root itself is trusted and fixed. `path.join()` alone is not a sanitizer. See [GitHub's `js/path-injection` guidance](https://codeql.github.com/codeql-query-help/javascript/js-path-injection/).

A containment check beneath an environment-controlled root does not establish a trusted boundary:

    root = realpath(process.env.MIGRATIONS_DIR)
    candidate = realpath(join(root, allowlistedFilename))
    assert candidate is beneath root

This proves only that the file is beneath the directory the same caller selected. It prevents `..` or symlink escape from that selected directory, but the attacker can simply select a different directory. The filenames are already compile-time allowlisted.

CodeQL may recognize the documented `realpathSync(path.resolve(CONSTANT_ROOT, input))` plus safe-root check. It should not be relied upon to treat "inside a tainted root" as equivalent security.

### SQL alert

Normalizing or constraining the path is not an SQL-injection sanitizer.

The JavaScript SQL query defines barriers through SQL sanitizers and explicit CodeQL barrier models—not filesystem canonicalization. The current CodeQL library's `SqlInjectionConfig.isBarrier` delegates to its SQL `Sanitizer` class, whose standard implementation covers recognized `SQL::SqlSanitizer` outputs and model-defined `sql-injection` barriers. See:

- [SQL query implementation](https://github.com/github/codeql/blob/main/javascript/ql/src/Security/CWE-089/SqlInjection.ql)
- [SQL taint configuration](https://github.com/github/codeql/blob/main/javascript/ql/lib/semmle/javascript/security/dataflow/SqlInjectionQuery.qll)
- [SQL sanitizer customizations](https://raw.githubusercontent.com/github/codeql/main/javascript/ql/lib/semmle/javascript/security/dataflow/SqlInjectionCustomizations.qll)

A normalize-plus-prefix check therefore should not be presented as a fix for alert 52. Even if a particular CodeQL release happened to stop propagating taint through the validated file read, that would be an analysis side effect, not SQL sanitization.

Do not escape or parameterize the migration text merely to silence CodeQL. Escaping would make the migration invalid, and one parameter cannot stand for a complete migration program.

## 3. Alternatives

### `paths-ignore`

Technically possible, but worse than dismissing two reviewed alerts.

For JavaScript, CodeQL configuration supports `paths-ignore`. With default setup, the configuration must be attached through the `github-codeql-config-file` repository property; merely committing an arbitrary YAML file does not necessarily activate it. See [repository properties](https://docs.github.com/en/code-security/concepts/code-scanning/repository-properties) and [workflow configuration options](https://docs.github.com/en/enterprise-cloud@latest/code-security/reference/code-scanning/workflow-configuration-options).

Excluding `scripts/crate-scratch-verify/**` would suppress future legitimate findings in privilege, concurrency, and migration-verification code. Excluding only `apply.mjs` is narrower, but still less precise and less auditable than dismissing these two alert instances with their exact justification.

### Moving the harness outside the repository

Not recommended. It removes versioning, review history, reproducibility, and the ability to prove which harness tested which migrations. It converts visible accepted risk into invisible local code.

### Removing `MIGRATIONS_DIR`

This is the clean code alternative if the project has a policy against alert dismissal.

Because the scripts are copied to `/private/tmp/pgtest` so ESM can resolve the scratch-installed `pg`, make the four migrations an adjacent fixed bundle:

    import { Client } from 'pg'
    import { readFileSync } from 'node:fs'

    const migrationsDir = new URL('./migrations/', import.meta.url)
    const files = [
      '248_crate_song_expand.sql',
      '251_crate_quality_review_writer.sql',
      '252_crate_capture_writer.sql',
      '253_crate_backfill_writer.sql',
    ]

    const c = new Client({
      host: process.env.PGHOST ?? '/private/tmp/pgtest',
      port: Number(process.env.PGPORT ?? 54329),
      user: 'postgres',
      database: 'postgres',
    })

    await c.connect()
    await c.query('SET ROLE migration_runner')

    for (const file of files) {
      const sql = readFileSync(new URL(file, migrationsDir), 'utf8')
      try {
        await c.query(sql)
        console.log('APPLIED  ' + file)
      } catch (error) {
        console.log('FAILED   ' + file)
        console.log('   ' + error.message)
        if (error.position) {
          const upto = sql.slice(0, Number(error.position))
          const line = upto.split('\n').length
          console.log(
            '   at line ' +
              line +
              ': ' +
              sql.split('\n')[line - 1].trim().slice(0, 110)
          )
        }
        if (error.hint) console.log('   hint: ' + error.hint)
        await c.end()
        process.exit(1)
      }
    }

    await c.end()

The README workflow would explicitly copy the four migrations:

    REPO=/path/to/funun
    SCRATCH=/private/tmp/pgtest

    mkdir -p "$SCRATCH/migrations"

    cp "$REPO/scripts/crate-scratch-verify/"*.mjs "$SCRATCH/"
    cp "$REPO/scripts/crate-scratch-verify/baseline.sql" "$SCRATCH/"

    cp "$REPO/supabase/migrations/248_crate_song_expand.sql" "$SCRATCH/migrations/"
    cp "$REPO/supabase/migrations/251_crate_quality_review_writer.sql" "$SCRATCH/migrations/"
    cp "$REPO/supabase/migrations/252_crate_capture_writer.sql" "$SCRATCH/migrations/"
    cp "$REPO/supabase/migrations/253_crate_backfill_writer.sql" "$SCRATCH/migrations/"

    cd "$SCRATCH"
    node apply.mjs
    node run-all.mjs

That removes the tainted path source rather than pretending to sanitize SQL. It should clear both alerts because neither the selected path nor migration contents are selected through `process.env.MIGRATIONS_DIR`. A new CodeQL run remains the authoritative confirmation.

Its downside is evidentiary: copied SQL can become stale relative to the worktree. The current direct-directory workflow tests the exact files in place, so I would not accept that downside merely to avoid a justified dismissal.

## 4. Exact recommendation and commands

Keep the code and strict `high_or_higher` ruleset unchanged. Dismiss only these two alert instances as `used in tests`.

GitHub explicitly supports `used in tests` as a dismissal reason and recommends documenting the justification in the alert timeline. See [GitHub's triage guidance](https://docs.github.com/en/code-security/how-tos/manage-security-alerts/manage-code-scanning-alerts/triage-alerts-in-pull-requests) and [the code-scanning REST endpoint](https://docs.github.com/en/rest/code-scanning/code-scanning).

Run these only as an authorized repository administrator:

    gh api --method PATCH \
      repos/PeteyFranchise/funun/code-scanning/alerts/52 \
      -f state='dismissed' \
      -f dismissed_reason='used in tests' \
      -f dismissed_comment='Intentional whole-file SQL execution in a manually invoked disposable PostgreSQL scratch harness. MIGRATIONS_DIR, the allowlisted migration files, PGHOST, the local process, and the ephemeral database are controlled by the same trusted operator. No request, browser, deployed application, or untrusted CI input reaches this script. PostgreSQL parameters cannot represent a complete migration program. Reassess if this harness is automated against a non-disposable database or MIGRATIONS_DIR becomes lower-trust input.'

    gh api --method PATCH \
      repos/PeteyFranchise/funun/code-scanning/alerts/53 \
      -f state='dismissed' \
      -f dismissed_reason='used in tests' \
      -f dismissed_comment='Intentional local worktree selection in a manually invoked disposable PostgreSQL scratch harness. The same trusted operator controls MIGRATIONS_DIR, the fixed four migration filenames, the filesystem, process invocation, PGHOST, and the ephemeral database. The script is not imported, deployed, or reachable from application or CI request input. Reassess if a lower-trust principal can supply the directory.'

Verify the recorded disposition:

    gh api repos/PeteyFranchise/funun/code-scanning/alerts/52 \
      --jq '{number,state,dismissed_reason,dismissed_comment}'

    gh api repos/PeteyFranchise/funun/code-scanning/alerts/53 \
      --jq '{number,state,dismissed_reason,dismissed_comment}'

Then re-check PR state:

    gh pr view 216 \
      --repo PeteyFranchise/funun \
      --json mergeStateStatus,statusCheckRollup

Do not:

- weaken the `high_or_higher` repository rule;
- exclude the entire scratch harness from CodeQL;
- call path canonicalization an SQL sanitizer;
- parameterize or escape complete migration scripts;
- move the harness into unversioned local storage;
- dismiss as `false positive`, because the taint flow itself is real.

No repository or GitHub state was changed during this review.
