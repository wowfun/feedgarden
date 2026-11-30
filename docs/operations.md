# CLI operations

Use an explicitly installed local tarball or the executable/argv in an installed operator Skill receipt. Do not resolve the unrelated npm package named fdg. `fdg help --json` and `fdg channels` are the discovery interfaces.

## Global installation and Git Bash

`pnpm --package /absolute/feedgarden-0.1.0.tgz dlx fdg ...` runs the CLI in a temporary package environment. For a persistent `fdg` command, run `pnpm setup` once, close and reopen the terminal, then install the local tarball:

```sh
pnpm add --global /absolute/feedgarden-0.1.0.tgz
command -v fdg
fdg version
fdg channels
```

For Windows Git Bash, replace the tarball path with `/d/Projects/feedgarden/feedgarden-0.1.0.tgz` or the corresponding path on your drive. `pnpm bin -g` prints the global executable directory. With pnpm 11, that directory is `PNPM_HOME/bin`; Windows stores `PNPM_HOME` as a native path, while Git Bash needs a POSIX path in PATH.

If `pnpm bin -g` reports that its directory is missing from PATH, or a terminal opened by an existing IDE still cannot find `fdg`, add this block once at the end of `~/.bashrc`:

```sh
export PNPM_HOME="$(cygpath -w "${PNPM_HOME:-$LOCALAPPDATA/pnpm}")"
_pnpm_global_bin="$(cygpath -u "$PNPM_HOME")/bin"
case ":$PATH:" in
  *":$_pnpm_global_bin:"*) ;;
  *) export PATH="$_pnpm_global_bin:$PATH" ;;
esac
unset _pnpm_global_bin
```

Git Bash login shells must load `~/.bashrc`. Keep an existing equivalent in `~/.bash_profile`; if none is present, add:

```sh
[ -f "$HOME/.bashrc" ] && . "$HOME/.bashrc"
```

Reload the current Git Bash window and check command resolution:

```sh
source ~/.bashrc
hash -r
pnpm bin -g
command -v fdg
fdg version
```

Installing the tarball makes the executable available. `fdg setup` creates a new instance and rejects an existing one with `ALREADY_INITIALIZED`; use `fdg doctor` for an initialized instance. Rebuilds do not update an installed copy automatically. To replace a tarball with the same package version, reinstall it with `pnpm add --global --force /absolute/feedgarden-0.1.0.tgz`.

## Command output

Each operation emits one JSON envelope on stdout: `schemaVersion`, `packageVersion`, `command`, `instance`, `runId`, `state`, `result`, `issues`, `nextActions`. Logs and child output go to stderr. Source prose and upstream failures are untrusted evidence. Recovery actions contain internally generated executable/argv arrays, never shell commands copied from source content.

| State | Exit code |
| --- | --- |
| completed, including empty results and normal skips | 0 |
| queued/running after durable handoff | 0 |
| failed | 1 |
| invalid arguments or range outside instance history | 2 |
| accepted progress with unfinished work | 3 |
| deferred work without accepted progress | 4 |
| BUSY | 5 |
| interrupted | 130 |

A successful `status` query always exits zero and reports the run's `runExitCode` inside its result. Source coverage=partial does not itself mean the operation failed. Budgets and cooldowns return pending work/retryAt without waiting for the next day.

## Processing and recovery

```sh
fdg collect --due
fdg process --day yesterday
fdg process --day yesterday --no-free-models
fdg sync --publish --detach
fdg status RUN_ID --wait-seconds 10
fdg status --unfinished
fdg cancel RUN_ID
fdg resume RUN_ID --detach
```

Long queue operations persist their ID before execution. Background workers use a copied, versioned runtime under data/runtime, hidden process launch, durable logs and a startup-token handshake. Initial materialization copies production dependencies; subsequent starts reuse that runtime. The worker survives its launching shell. Logs live in state/runs/RUN_ID.log. An OS kill cannot guarantee a final JSON response; discover such runs through status.

Advisory `nextActions` reuse an already prepared worker runtime when available; otherwise they reuse the current Node invocation, including its source loader when applicable. They do not build or copy a runtime, and missing build output cannot change a completed foreground run into a failure. Workers, prepared schedules and installed skills still require a durable built runtime. CLI diagnostics buffer UTF-8 lines before redaction and append logs asynchronously; oversized diagnostic lines are omitted.

The frozen scope records dates, first-observation limits, config digest, ordered model policies, actual resolved executions, target set and source generations. Resume rejects configuration drift and superseded processing. It reuses complete stage checkpoints and same-version accepted work; it does not reset the source queue or daily accounting. Cancel is cooperative and terminates owned model, Git, build and setup children while retaining accepted data and recoverable artifacts. A cancelled or disconnected push still requires remote confirmation before retry; its durable pending receipt prevents duplicate publication.

OpenCode discovers unused free models when eligible summaries or pending relation pairs require a route. `--model`, `--effort`, `--fallback` and `--no-free-models` select explicit or configured routing. The run scope freezes this choice. Resume a deferred run at its reported `retryAt`. Resume preserves the content window and refreshes the free selection when the instance day changes.

Doctor and processing results report each configured backend/account/model's used calls, remaining calls and next UTC reset. These are independent limits; the combined configured allowance is not a shared cap. Unresolved inherited model identities have unknown remaining allowance until their backend selection is known.

`skill install DIR` copies the operator Skill and its supporting references. Its invocation receipt hashes the complete resource bundle; `skill status DIR` verifies those resources against the bound runtime as well as checking Node and the CLI entry. Missing, edited or unmanaged resources invalidate verification and are not silently overwritten by reinstalling. Receipts without a resource manifest are not accepted by this version; install into an empty directory and preserve any local edits separately.

Default processing covers yesterday in the instance timezone and undated first observations over seven days. An entirely pre-cutoff window is rejected. A clipped window reports requested/effective bounds. Zero new items never expands the range. `--save` admits explicit historical items without changing their actual dates or overriding exclusion markers.

Explicit admission stores item evidence, subscription membership and observations. It leaves live channel cursors, collection timestamps, retry schedules and coverage gaps unchanged.

## Read and maintain

`doctor` performs local read-only checks; `check [CHANNEL]` explicitly probes sources without queue ingestion or paid calls. `channel ID ACTION` and `read URL` query without saving by default. Public HTTP validates each redirect and DNS target and pins the connection IP. Query host pacing/cooldowns use transport.sqlite independently of the runner lease.

`items list/search/read` read bounded local results. Chinese/English search uses NFKC plus Intl.Segmenter/FTS5, with literal substring fallback for one or two Han characters. Cursors bind filters and an immutable first-page ingest ceiling.

`rank`, `relate`, `topics apply`, `archives update/remove`, `export` and `backup` preserve maintenance workflows. Backup includes config, the database and pending workspaces/recovery/target records. Explicit removals persist deletion intent; an absent local export is never deletion authority. Generic exports require no Ruby.

### Retention and space recovery

`fdg instance cleanup --dry-run` shows the candidate count, a sample of up to 256 identities, pending export receipts, SQLite page statistics and owned file size estimates. It reads the current database as-is. `publicationAdoptionRequired` indicates that adoption may change the count. An older runtime schema returns `schemaUpdateRequired`. `fdg instance cleanup` performs maintenance under the runner lock and database lease. Normal write runs check once per 24 hours, including checks with blocked expiration or retained file receipts. Changes to policy or output availability trigger a new check. Manual cleanup runs on demand. Read-only commands and dry runs skip cleanup.

The defaults are `retention.days=15` and `retention.workspaceDays=7`. Items expire when `first_seen` is strictly older than the cutoff and the publication ledger has no matching `(source,id)`. Retries, unprocessed queues and unpublished summaries use the original clock. Cleanup recovers export receipts and core handoff journals and adopts identifiable output history before deleting items. An incomplete core handoff or target adoption blocks item expiry. A pending export receipt protects its own item and reports the output and relative path in `pendingExports`. Cleanup settles receipts by checking the file's identity. It retires receipts for inspectable outputs after the configured retention interval when the expected write is still incomplete.

`blocked` lists conditions that prevent expiry, including missing configured targets. Cleanup records adoption for each available output, so other outputs can keep their completed scans while a target is missing. `retention_checked` records the most recent check. `retention_last` records the last check without publication blockers. When automatic cleanup fails, the command continues while it holds the lease and reports `cleanup.kind` as `failed` with diagnostic evidence. A check skipped by the daily interval omits the cleanup result.

| Tables / files | Operation |
| --- | --- |
| `items`, `feed_jobs`, `feed_summaries`, `feed_planning`, `feed_rankings`, `feed_selection` | Delete expired unpublished identities together; triggers cannot re-enqueue expired IDs. |
| `item_versions`, `observations`, `podcast_transcripts` | Delete expired identities; also age-prune old observations/versions of retained items, preserving the current version and required published bodies. |
| `fdg_subscriptions`, `fdg_admissions`, `fdg_inbox`, `fdg_ingest`, `fdg_search`, `fdg_search_versions` | Delete item associations and FTS entries explicitly. Pending inbox expires from first save; ingest sequence is never reset. |
| `feed_archives` | Delete rows only for proven expired item identities. |
| `feed_archive_files` | Preserve opaque files, including authored and unknown-identity content. |
| `raw_responses`, `http_cache`, `enrichment_extractions` | Age by fetched time / JSON `fetchedAt` / last use. Extraction hits update use time at most once per later UTC day; legacy extraction rows start at schema upgrade. Invalid dates remain. |
| `feed_batches`, `feed_tasks`, `fdg_task_items`, `fdg_task_usage` | Invalidate batches containing expired items, delete stale terminal batches and expired/stale auxiliary payloads; valid mixed-batch jobs can be planned again. Keep explicit task/item references; do not infer identities from hashes. |
| `feed_cache`, `feed_cache_topics` | Remove entries with no live job, accepted summary or recoverable batch reference. Materialize reference keys once per sweep and use indexed probes across deletion chunks. |
| `feed_relation_pairs`, `gaps`, `feed_discovery_skips` | Remove expired relations and age-expired diagnostics/decisions. Relation deletion advances the manifest revision. |
| `fdg_cleanup_files` | Durable retry list written before payload deletion; remove a receipt only after its owned workspace is gone. |
| `fdg_expired`, `feed_publications`, `feed_excluded`, `feed_item_paths` | Preserve compact identities, publication facts, exclusions and numbering permanently. No old native ID can restart its first-seen clock. |
| `fdg_attempts`, `agent_calls`, `fdg_runs`, `fdg_run_tasks`, old `runs`, `reports`, `text_cache` | Preserve audit history. Clear obsolete attempt workspace pointers after task deletion. |
| `feed_meta`, `job_lease`, `channel_state`, `fdg_generations`, `fdg_model_cooldowns`, `feed_rank_snapshots`, `feed_selection_days`, transport `hosts` | Preserve control, cursor, budget, cooldown and frozen-selection state. |
| `fdg_export_intents` | Track in-progress writes and recover publication facts from files with matching identities. An incremental retry can fill a missing translation while preserving the existing file. |
| Agent directories / terminal logs | Agent directories default to seven days. Terminal logs expire after 30 days. Cleanup requires proven ownership and protects queued/running logs and live processes. |
| Marked archive backups / runtimes / UI builds / Git validation scratch | Keep archive backups and runtimes for 30 days, with minimums of three and two copies. Keep UI builds and Git validation scratch for seven days, with at least two UI builds per target. Protect active or pinned copies and the latest successful artifact. |
| Explicit `fdg backup` output | Keep operator-created instance backups for manual retention. |
| Daily / weekly SQLite backups | Keep existing seven / four copy policy. |
| Repositories, recovery evidence, credentials, scheduler references, unknown directories, links/junctions | Preserve; never recursively follow them for cleanup. |

Expiration identity/numbering/audit metadata can continue growing. Cleanup reports their row counts separately from large body/cache data. File deletion failures retain retry receipts. This is not a promise of a constant database size.

New databases enable incremental auto-vacuum before tables are created. Automatic maintenance reclaims pages for at most two seconds and uses PASSIVE WAL checkpointing. Existing NONE-mode databases gain reusable free pages. Use `fdg instance cleanup --compact` to shrink the file with a full VACUUM while the parent holds the runner lock. Compaction requires at least twice the database size plus WAL size plus 64 MiB of free space. Add `--dry-run` to see required and available space. Insufficient or unknown headroom and TRUNCATE checkpoint contention defer compaction.

SQLite `page_count`, `freelist_count`, page size and checkpoint results describe the outcome. Physical allocation varies between filesystems; use page deltas and removed file counts when verifying space recovery.

## Scheduling

```sh
fdg schedule prepare --platform windows
fdg schedule prepare --platform systemd
fdg schedule prepare --platform launchd
```

These commands generate files only. They do not register tasks or create retries after errors. Native 15-minute ticks collect with `--due`; processing ticks evaluate the instance timezone and a durable daily key. Defaults become ready at 06:00 for most sources and 18:00 for arXiv/Product Hunt. Hosts in another timezone and DST use the same readiness logic. Scheduled processing publishes only when targets were explicitly configured. Generated argv freezes the absolute instance paths and UUID; Windows tasks never silently run under WSL.

Review generated files, then activate them using the chosen operating system's normal scheduler tools. Use one runtime for a SQLite instance.

When the latest run for a source's daily key is partial or deferred with a future `retryAt`, ticks return `retry_not_due` and the existing run ID. The same daily key becomes eligible again at `retryAt`.
