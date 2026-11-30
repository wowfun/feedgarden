# Related coverage

Related coverage links articles about the same concrete event or its direct follow-up. The current policy favors cost: it sends only strong local matches to the model and accepts missed relationships. A company, product family or topic in common does not establish an event. Relations do not form transitive edges.

Related coverage is disabled by default. Set this in the instance JSONC to enable new relation analysis:

```json
{ "relations": { "enabled": true } }
```

With the setting off, `process`, `sync` and `fdg relate` skip relation discovery, model resolution and calls. Rendering and export continue to display previously confirmed relationships while their evidence and expiry remain valid. Disabling analysis does not clear saved judgments or existing automatic cards. Manual related links remain authored content.

## Evidence and policy

Discovery reads accepted core records and retained archive representations, independently of export format or directory. These are publishable records; they need not have been pushed to a remote. Retention protects content using the separate durable `feed_publications` ledger.

Both article dates must be in `(now − 72 hours, now]`. Markdown must be a public post with a title and usable body. Canonical text contains title and body, normalized with NFKC and collapsed whitespace, capped at 1,200 UTF-16 code units. It excludes duplicate frontmatter descriptions, media, HN discussion and comment-source sections. Empty bodies are filtered locally. Inadequate evidence in a submitted pair is a model `uncertain` verdict.

| Stage | Policy |
| --- | --- |
| Features | Lowercase Latin words and versions; Chinese character bigrams; fixed English stopword list; URLs removed |
| Recall text | Title and first 600 code units of canonical text |
| Feature weight | `idf = log((N + 1) / (df + 1)) + 1`, binary presence |
| Similarity | Cosine between IDF-weighted vectors |
| Admission | At least two shared features and cosine ≥ 0.25; different paths and source URLs |
| Neighbors | Mutual Top 3: each article must retain the other |
| Ordering | Score descending, newest endpoint descending, stable pair identity |
| Batch limits | Existing `agent.maxBatchItems` and serialized `agent.maxInputChars` |
| Model evidence | At most 1,200 code units per article, sent once per batch |
| Positive output | `same-event` or `direct-followup`, reason and two exact quotes; each field ≤ 160 characters |
| Other output | `unrelated` or `uncertain`, ID and verdict only |
| Expiry | `min(left.date, right.date) + 72 hours` |
| Public cards | At most six per article, newest first |

Mutual Top 3 bounds every article's degree by three and the unordered pair count by `floor(3N/2)`. Recall uses postings to count shared terms. Common terms can still produce quadratic pair work; the neighbor cap bounds retained pairs, not CPU complexity.

## Current flow

```mermaid
flowchart TD
  A[process/sync after summary and transcript work; or fdg relate] --> ENABLED{relations.enabled? Default false}
  ENABLED -->|No| OFF[Skip discovery and calls; reuse existing valid judgments]
  ENABLED -->|Yes| B[Read accepted core and retained archive evidence]
  B --> C{Public post, body, both dates inside 72h?}
  C -->|No| Z[Local filter; zero model calls]
  C -->|Yes| D[Normalize title/body; remove presentation sections; cap 1200]
  D --> E[Tokenize; build term postings and IDF weights]
  E --> F[Count shared terms; cosine at least 0.25 and shared terms at least 2]
  F --> G[Each endpoint keeps Top 3; intersect neighbor lists]
  G --> H{Any pairs?}
  H -->|No| Z
  H -->|Yes| I[Stable identity plus evidence hash plus policy revision/Skill]
  I --> J{Unexpired verdict cached?}
  J -->|Yes| K[Reuse any of the four verdicts; zero model calls]
  J -->|No| L[Sort strongest first; consume a contiguous batch prefix]
  L --> M[Article dictionary plus short pair references; no reordering for packing]
  M --> N{Route and shared model allowance available?}
  N -->|No| O[Deferred; retain unprocessed pairs until expiry]
  N -->|Yes| P{Saved fixed-task artifact validates?}
  P -->|Yes| Q[Accept saved result; zero model calls]
  P -->|No| R[Reserve attempt and daily allowance; persist workspace identity]
  R --> S[ACP call: input tool loads trusted Skill and fixed untrusted evidence]
  S --> T[Model submits result tool artifact]
  T --> U{All pair IDs/order valid and positive quotes exact?}
  U -->|No| V[Bounded repair/retry; attempts and usage remain charged]
  V -->|Retry permitted| R
  V -->|Quota/cooldown| O
  V -->|Failed/exhausted| W[Persist failure and backoff; no public edge]
  U -->|Yes| X[Persist all four verdicts and both evidence hashes]
  X --> Y[Manifest admits positive verdicts with current policy/hashes]
  OFF --> Y
  K --> Y
  Q --> X
  Y --> AA[Publish paths and expiry only; retain manual related links]
  AA --> AB[Theme/client expire cards; rendering makes zero model calls]
```

The input dictionary makes shared articles cheaper without moving a weak pair ahead of a stronger pair. Packing stops at the first pair that does not fit. No candidates and all-cached candidates avoid model resolution entirely. Same-event/direct-followup verdicts require independent evidence from both sides, never an inferred chain through another article.

```json
{
  "articles": [{"id":"a0","text":"Atlas released Model One."},{"id":"a1","text":"Atlas released Model One. We tested it."}],
  "pairs": [{"id":"p0","left":"a0","right":"a1"}]
}
```

A positive result adds `reason` and `evidence:[leftQuote,rightQuote]`. A negative result is `{"id":"p0","verdict":"unrelated"}`. IDs are short references inside the task; stable identities remain private. Tool and client validation enforce the same contract.

All four verdicts are cached. The key uses stable source/native identity (URL or archive path if unavailable), actual sent text and policy revision. Current paths and expiry are checked separately, so display changes alone do not require another judgment. Changed evidence or trusted instructions invalidate the judgment.

## Rendering and operations

`fdg relate` judges publishable evidence when enabled. Enabled scheduled processing runs relations after summary/transcript work. A depleted route defers pending pairs; no separate relation quota is imposed. `content/_recommendations.json` contains only paths and expiry, never private quotes or reasoning. It is generated metadata and must be excluded from article parsing.

Verdict, evidence, path, policy and expiry changes update the manifest. Private reason-only edits do not rebuild pages. Cleaning expired relation rows advances the relation revision; the next render updates the manifest without rebuilding unchanged articles. Theme builds omit expired cards and the client hides them between builds. Rendering and browser reads never call the model. Manual related links remain authored content.

See [configuration](configuration.md), [operations](operations.md), [summaries](summaries.md) and [podcasts](podcasts.md).
