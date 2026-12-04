# CLAUDE.md — Investorlogical

Context for Claude Code (and any Claude session) working in this repo. Read this
in full before making changes. **Renamed from "marketintel"** — the product is
part of MXMG's `-logical` family; the GitHub repo is still `peelt/marketintel`
(rename deferred by decision).

Investorlogical is a **glass-box investment-research product**: when a stock
drops hard, an AI desk researches the news that evening and files a ranked,
evidence-backed overshoot verdict against a scoring framework the user can
see. Since the 2026-07 scope reduction the product IS the Reaction Analyser
(plus the holdings watch riding on it) — see "Where we are". Doc set:

| Doc | Owns |
|-----|------|
| `docs/POSITIONING.md` | What we're building and why (market, moats, poles, regulatory posture) |
| `docs/IMPLEMENTATION_PLAN.md` | How and in what order — the sequence a session picks up and follows |
| `docs/SPECIFICATION.md` | Architecture, data model, scoring engine, data sources |
| `docs/DESIGN.md` | House style — the "-logical" family Manifesto-White CLI language + Investorlogical's brand variables (indigo accent). Follow it for ALL UI work. |

**Where we are:** live on investorlogical.com. **2026-07-26 scope reduction
(settled, evidence-grounded — do not re-litigate without new evidence):** the
product is the Reaction Analyser; the weekly specialist desks are **retired**.
A live-data audit of every filed edition found: Reaction's two fundamentals
sub-signals null on 39/39 items in BOTH markets (Finnhub's basic-financials
payload has no absolute debt/EBITDA/OCF figures, so `financials_snapshot`'s
scoring columns were null in 100% of rows ever written); Dividend filing at
64% coverage (US) / 33% (LSE) with all three sustainability ratios null for
every name — strictly weaker than established dividend-safety services; IPO
grading 4 of 25 prospectuses (the rest `insufficient_data` at 0%), with no
holdings tie-in by design; Metals near-uniform 70% with the same dead
balance-sheet columns. Verdict-by-desk: **dividend, metals, ipo retired**
(dividend's re-entry condition: a fundamentals source that completes its
sustainability criterion for a defined universe — the US-listed + UK-ADR
universe was identified as viable); **geopolitical retired as a desk, its
macro read since rebuilt inside Reaction** (see "Macro layer" below — the desk
filed at 100% coverage but had 5/39 names in Reaction's screen and zero
co-filings ever, so as built it was a second product; the backdrop half was
the part intrinsic to Reaction's question, the per-name exposure grading stays
retired). Mechanics of retirement: registry
`status: "retired"`, Inngest functions + weekly fundamentals cron
unregistered, content withdrawn from every surface (reports list/detail,
dashboard, dossier, intel lens, marketing), DB rows and desk code kept —
revival is a status flip + re-registration. **Reaction framework v2**
(migration 0015) drops the two structurally-dead signals — effective weights
unchanged (the engine already redistributed them; every item filed at a
uniform 82%), coverage now reads honestly (100% when the news grade lands).
What remains live: the **Reaction band** (rolling 48h feed + **on-demand
per-ticker analysis**: `tickers` on `agent/run.requested` → scoped run that
keeps the FULL screened cohort for rank-normalisation context and
force-includes the requested name; non-qualifying names get a factual
"doesn't clear the screen" report; on-demand runs never trip the scheduled
same-day dedupe, which filters `trigger='scheduled'`), **holdings +
portfolio valuation** (6a), the **intel lens** (6b, now filtered to live
desks), and **email alerts** (Postmark; `report/generated` →
`holding-alerts` → intel-lens deltas; dedupe via `alert_emails`, migration
0013; fail-soft). **Framework-editing UI is DROPPED** (Peel: "I don't want
to have to do this"). A Monthly Brief is parked for the marketing era.
**The London fundamentals roadmap item is CLOSED** — the audit showed the gap
was cross-market and source-structural, not LSE-specific; with the
fundamentals-dependent desks retired, no live signal needs a fundamentals
feed, so no paid source is warranted. **Verdict scorecard (live, owner-only):**
migration 0016 `verdict_outcomes` + `verdict-scorecard` Inngest job (fires on
the nightly price event; cron backstop) persist each classified reaction
verdict's t+1/t+5/t+20 forward return AND the broad-universe median over the
same window — the metric is EXCESS vs universe (raw returns credit every band
with any market-wide bounce), hit rate is per-band-claim (overshoots predict
positive excess, underreaction negative, proportionate no claim), repeat
flags report observations and unique names separately, unmatured windows are
"pending" never 0. Renders on Data health; graduates to a user-facing track
record only at ≥4 weeks AND ≥30 observations per headline band.
**Freshness honesty (live):** `dropStats` records the latest print date, and a
verdict whose close predates the run stamps it ("as of the 3 Aug 2026 close")
— the AZN case: its 3 Aug fall was graded in the 4 Aug edition because the
print landed late, and a one-day lag is invisible to the 10-day staleness
gate. A per-market freshness table on Data health (`lib/reports/
price-freshness.ts`, counts PRINT DATES not calendar days) exists to answer
whether LSE lags US systematically — that reading, not a hunch, decides
whether the free evening refresh needs retiming or a paid intraday tier is
warranted. **T-1 finding (5 Aug):** the freshness table showed the newest
close in the DB was 3 Aug on the 5th — every market, not just LSE — so the
desk screens the PREVIOUS session's closes (~26h from close to verdict).
Cause is Twelve Data publishing EOD unconfirmed then finalising after
exchange reconciliation, with our 21:30 UTC fetch inside that window; their
docs give no cutoff, so `late-price-catchup` (00:30 UTC, `silent: true`) is
an OBSERVATION-ONLY second pass — prices update and the scorecard matures,
but reaction's trigger excludes silent refreshes so no second edition is
filed. If the freshness table shows the print advancing, retiming the desk
is the follow-up (a product decision, ~21h faster); if not, delete the
function — the residual gap is genuinely intraday-shaped and only then does
a paid tier merit discussion. **RETIME (14 Aug, measured):** the silent catch-up's first firing landed 930
same-day closes in BOTH markets (13 Aug prints absent at 21:44, present by
morning) — 21:30 UTC sits inside Twelve Data's unconfirmed-then-finalised
window, 00:30 sits outside it. So the two passes SWAPPED roles: the 00:30
pass is no longer silent and its `refresh.completed` fires the desk (which
now grades the session that just closed, ~21h faster, waiting before London
opens); the 21:30 pass went silent so no edition is ever filed on T-1
prices; the desk's cron backstop moved 22:00 weekdays → 01:00 Tue-Sat
(a 22:00 backstop would have re-filed exactly the T-1 edition the retime
removes). **t0 pinning (same PR, load-bearing):** the scorecard resolved t0
as "latest close ≤ generated_at" AT COMPUTE TIME, so once the catch-up
landed a fresher print it measured forward returns from a close the edition
never saw — WDC 454.10 screened vs 487.29 measured (+7.3%), flattering the
track record. `ScoredCandidate.screenedAt` is now pinned at report time
into `scoring_breakdown` (jsonb, no migration); the scorecard reads it,
falls back to parsing the verdict's own "(as of the … close)" stamp, and
only then to the old rule — counting those as `inferredAnchors` rather than
trusting them silently. **Repeat-flag context:** a name re-flagged while its 5-session
window still spans the fall gets "First flagged 29 Jul; +34.1% since"
appended to the verdict (`prior-flags.ts`, fail-soft) — context only, no
weight, no band change; it stops a repeat reading as a fresh call. Remaining
roadmap: on-demand resolution of untracked tickers via Inngest, paid gate.

**Macro layer (live, in Reaction):** one web-research call per run
(`lib/agents/reaction/macro.ts`) establishes the themes currently *moving
equity prices*; those themes are injected into every per-name news call, which
additionally attributes the drop — `idiosyncratic` / `macro_amplified` /
`macro_driven` plus the theme. This is the rebuilt half of the retired
Geopolitical desk, reframed: that desk asked "which themes matter" to grade
standing exposure; Reaction asks "what is moving prices" to answer *why did
this name fall*. **Deliberately context, not a signal** — it informs the two
grades the news call already returns (a name that fell with its whole sector on
a policy shock, with nothing new of its own, is the classic overshoot) and adds
no framework weight, so there is no framework v3 and no migration. Design
rules: the read runs AFTER the screen (no drops → no call, so calm days cost
nothing); fail-soft null → names graded exactly as before the layer existed and
attribution recorded as `unattributed`, never as "company-specific"; an echoed
theme is matched back to a real one (`resolveMacroTheme`) so an invented theme
never reaches evidence; attribution rides in the news evidence text and the
report body, not in any score. The report emits the retired desk's `## Macro
read` markdown shape, so `lib/reports/macro-memo.ts` + `components/
macro-read.tsx` render it for free — but on a Reaction report it renders
**compact** (`<MacroRead compact>`: heading, leading theme titles as chips,
and the attribution roll-up, everything else a click away). Rendered open it
ran to a screen of market commentary between the conclusion and the names it
exists to support. Geopolitical's archived editions keep the full accordions —
there the memo IS the report. Next step is an audit of filed editions (what
share attribute, and do macro-driven names' disproportion grades actually
separate) before any weighting follow-up.

**Reports navigation (live, 17 Nov):** `/reports` renders the latest DAILY
edition open; `/reports/[id]` any other, both via `ReportEdition`
(`app/(app)/reports/report-edition.tsx`). The edition navigator
(`components/edition-nav.tsx`, client) is mounted in `reports/layout.tsx` so
it stays put across editions; it is fed by ONE cached read
(`lib/reports/edition-index.ts`, zero-arg `cache()`) and the pure index in
`lib/reports/editions.ts`. **A report row is not necessarily an edition:**
on-demand per-ticker runs and same-day re-runs file rows too — the index
keeps one edition per UTC date (scheduled run preferred) and sets the rest
aside, so never treat "newest `reports` row" as "latest edition". The
dashboard applies the same rule (`splitDeskReports` in
`lib/reports/desk-reports.ts`): its desk card and "last screened" line use
daily editions only, and the 48h feed takes an on-demand run's verdicts only
for the names it was asked about — a qualifying on-demand run re-grades the
WHOLE cohort for rank context, and its newer verdicts used to replace the
morning edition's for every name. Counts on the calendar are parsed from `summary_markdown`, which
OUR code composes — every shape ever filed must keep parsing, and an
unrecognised one is null, never 0. See DESIGN.md "Reports open on the edition".

**Intel lens (PR 6b, live):** pure delta engine in `lib/holdings/deltas.ts`
(per-classification concern rank; `computeDelta` → new/worsened/improved/
resolved/steady + `attention` on a fresh flag or worsening; `describeDelta`
stays security-scoped, never advice). `lib/holdings/intel.ts` loads each held
name's latest+previous verdict per LIVE desk (90-day window; retired desks'
verdicts are excluded — they'd link to withdrawn content) and diffs them.
Surfaces: a "what changed on your names" feed + portfolio-health roll-up on
`/portfolio`, and an attention-count alert on the dashboard strip. In-app only
for now; the highest-value event (email a holder when a scheduled run flags an
owned name) is the deferred piece above.

**Holdings (PR 6a, live):** `portfolios`/`holdings` tables (migration 0007,
`user_id = auth.uid()` RLS — the first per-user data); `/portfolio` page +
a dashboard summary section; pure valuation in `lib/holdings/valuation.ts`
(GBp-pence trap, base-currency FX via `lib/holdings/fx.ts` → Twelve Data
`/exchange_rate`, missing≠zero). Purchase price is display-only, never scored
(I2). **Holdings table wording (4 Dec):** a held name with no verdict is
"no drop flagged" when it is in the nightly screen (`broad_market` tag,
`isScreenedByDesk`) and "not screened" otherwise — never "not yet covered",
which read as "we don't track this stock". Verdicts are dated and retired
desks' are excluded. The add form asks for "price paid per share" and
sense-checks it against the latest close (`lib/holdings/purchase-price.ts`:
pence typed as pounds, or the total paid typed per share); it asks, never
blocks. **6a scopes holdings to already-tracked securities** (~900: S&P 500 +
FTSE 350 + curated) — on-demand resolution of untracked tickers would need a
service-role write on a request path, so it's deferred to a follow-up that
routes resolution through Inngest.

---

## How to work here

- **Workflow:** feature branch → PR → Peel reviews/merges via GitHub UI →
  Vercel deploys `main`. Peel has no local terminal; keep PRs self-contained.
- **Gates (CI-enforced):** `npx tsc --noEmit` clean, `next lint` clean,
  `npm test` green. `next.config.ts` sets `ignoreBuildErrors: false` on
  purpose — fix at source, never suppress.
- Work top-to-bottom through `docs/IMPLEMENTATION_PLAN.md`; every PR keeps the
  plan's §1 invariants.

## Conventions (do not drift)

- Strict TypeScript. No `any` escape hatches, no `@ts-ignore`.
- `getErrorMessage()` from `lib/errors.ts` in every `catch`.
- No client-side Supabase mutations or sensitive reads — server actions or
  Inngest jobs only. The service-role client (`lib/supabase/service.ts`) is
  server-only, never on a request-reachable path (Inngest/runAgent only).
- **Evidence-first:** every score persists with the source rows behind it.
  Never ship a scoring path that skips evidence — the chat layer depends on it.
- **Frameworks as data:** scoring frameworks are versioned rows in
  `scoring_frameworks`, editable without redeploy. Reports pin the framework
  version they were scored against; never mutate a historical framework.
- **Impersonal always** (regulatory): score securities, never the user's
  situation. Verdicts read as "the framework's classification + evidence",
  not directives. See POSITIONING §7.
- **Missing ≠ zero:** a null score means "no data" and must never render as 0.
  Coverage (share of framework weight with data) is persisted per candidate.
- **Every authenticated route lives in `app/(app)/`** and inherits the shell
  (`app/(app)/layout.tsx` → `components/app-nav.tsx`). Pages must NOT render
  their own header — the shell stays mounted across navigations, which is what
  makes nav clicks feel instant. **Every dynamic route needs a `loading.tsx`**
  (skeletons from `components/skeleton.tsx`): without one the App Router blocks
  on the full server render and a click paints nothing at all. Read the session
  via `getSessionContext()` (`lib/auth/session.ts`, React `cache()`-deduped),
  never a second raw `supabase.auth.getUser()` — that's an extra network
  round-trip per component on the critical path.

## Models

- Selection is by **tier**, not hardcoded ID: agents declare
  `modelTier: "routine" | "deep"`; IDs are pinned once in
  `lib/anthropic/client.ts` (`MODELS`) — currently `claude-sonnet-5` /
  `claude-opus-4-8`. A model migration is a one-file change.
- Sonnet 5 gotchas: adaptive thinking is on by default and shares
  `max_tokens` — set `output_config.effort` explicitly and leave headroom;
  non-default sampling params are rejected; use **structured outputs**
  (`output_config.format`), never prose-parsing.
- LLM-calibrated grades feed sub-signals with `normalisation: "absolute"` —
  rank-normalising a calibrated grade destroys the calibration.

## Scoring engine — semantics that matter

- Per-sub-signal `normalisation`: `"rank"` (relative percentile, default),
  `"zscore"`, `"absolute"` (calibrated 0–100 passthrough — comparable across
  reports and time).
- Nulls redistribute weight at BOTH levels (sub-signal within criterion,
  criterion within composite); `coverage` records how much weight had data.
- Evidence weight is the resolver's own 0–1 confidence — never multiplied by
  framework weights.
- Run lifecycle: `runAgent` resolves the framework once, creates the
  `agent_runs` row BEFORE executing, persists report artefacts, marks
  succeeded last. `/reports` filters on `agent_runs.status='succeeded'`.

## Security model

- Authorization is enforced **in the database**: RLS policies check
  `public.is_app_user()` against the `app_users` entitlement table
  (migration 0003), which is the **live allowlist**. `AUTH_ALLOWED_EMAIL`
  (comma-separated) is now only the **OWNER list** — admins who can run Setup
  and approve users; it changes rarely. Entitlement = owner OR an `app_users`
  row (`lib/auth/entitlement.ts` `isEntitledEmail`, service-role read); owner
  admin = `lib/auth/allowlist.ts` `isOwnerEmail` (env). **Onboarding is one
  click:** a request-access submission lands in `access_requests`; the owner
  clicks Approve in Setup (`app/dashboard/ops`), which upserts an `app_users`
  row; login is DB-gated and `shouldCreateUser: true`, so the user is
  auto-provisioned in `auth.users` on first magic link — no env change, no
  redeploy, no SQL, no manual Supabase user creation.
- **Manual Supabase steps that pair with migration 0003:** disable public
  signups (Authentication settings) and seed the owner row in `app_users`.
- **Auth email is NOT sent by our Postmark code.** The magic link is composed
  and sent by Supabase (`signInWithOtp`); Postmark is only the SMTP transport,
  configured in Supabase → Authentication → SMTP Settings
  (`smtp.postmarkapp.com:587`, sender `info@investorlogical.com`). Our own
  `sendEmail` calls (access-request notice, approval welcome, holding alerts)
  are separate. Consequences: the send rate is capped by SUPABASE's auth rate
  limits, not Postmark's — a per-user minimum interval (60s) plus a project
  hourly cap (Authentication → Rate Limits; custom SMTP starts at 30/hour) —
  and the magic-link email is styled in the Supabase dashboard, NOT by
  deploying: paste the generated files in `supabase/email-templates/` (see its
  README). Both "Confirm signup" AND "Magic Link" need it — `shouldCreateUser:
  true` means a first-time address gets Confirm signup, so styling only Magic
  Link leaves an invited user's very first email unbranded.
- Public request-access form (login page) writes `access_requests` under the
  ANON role — the table is insert-only by RLS (migration 0014). Honeypot +
  DB-level shape checks; owner notified via Postmark; the owner approves each
  request with one click in Setup (writes `app_users`). Direct Supabase
  signups stay disabled — approval is the only path in.
- `/api/dev/ingest` is POST-only, and in production requires
  `DEV_INGEST_SECRET` via the `x-dev-ingest-secret` header.
- `/api/inngest` fails closed in production without `INNGEST_SIGNING_KEY`.

## Settled product decisions (do not re-litigate; see plan §5)

- **2026-07-26 scope reduction:** the product is the Reaction Analyser.
  Dividend, Metals and IPO desks retired; Geopolitical retired as a desk. The
  bar for a desk is *intrinsic to Reaction*, not merely unique or well-made.
  Rather reduce scope than run a broad-and-patchy information service.
  (Supersedes "weekly desks are the supporting newsroom — kept, never
  demoted".)
- **Macro layer is context, not a signal:** Reaction's macro read (the rebuilt
  half of the Geopolitical desk) informs the news call's existing grades and
  never adds framework weight. Any move to score it is a framework v3 and
  needs the same evidence bar v2 met — filed editions showing macro-driven
  names' grades actually separate. Don't add a sub-signal to "use" the layer.
- Dividend framework weights **25/40/15/20**; `eps_revision_trend` dropped,
  cut-risk rebalanced 0.5/0.5. (Historical — desk retired.)
- Reaction threshold **5d ≥12% OR 1d ≥8%** (stored as framework data);
  schedule **daily on weekdays, post-close** (superseded the original Tue+Fri
  17:00 — a drop is time-sensitive). Data-driven: reaction fires on the
  `ingest/refresh.completed`(prices) event so it runs the moment the evening
  price refresh lands; a weekday 22:00 UTC cron is the backstop; the two
  automatic paths dedupe on a same-day report. On-demand via
  `agent/run.requested` still runs unconditionally.
- **Twelve Data** primary price source. Finnhub's free tier turned out to
  paywall `/stock/candle` for *every* symbol class (US and LSE), and scraped
  Yahoo/Stooq block datacenter IPs (429 / JS proof-of-work) so are dead from
  Vercel — Twelve Data is a keyed REST API that serves US+LSE history from
  datacenter ranges (free tier 8 credits/min, 800/day). Chain is
  Twelve Data → Finnhub → yfinance (`getPriceSource`); Finnhub stays for
  fundamentals (`/stock/metric`) + fallback, yfinance is the floor only.
  Full-universe refresh runs via chunked Inngest, never inline (rate cap).
  **Freshness (audit fix):** the daily price refresh covers broad ∪ all desk
  universes + the GLD benchmark (kept after the desk retirement — curated
  names stay holdable, so their prices must stay fresh); the weekly
  fundamentals+dividends cron is UNREGISTERED (it fed only the retired
  dividend+metals desks); a 10-day price-staleness gate nulls price-dependent
  signals when a refresh has failed (honest low coverage, not a
  stale-but-confident number).
- Design-for-paid, no billing yet; **sell derived analysis only**; thin
  dashboard from PR 4; Reaction Analyser is the hero pole; Energy deprioritized.
- **Holdings (PR 6):** user-entered positions with *optional* purchase price →
  factual performance snapshot + "My Portfolio" intel lens (the priority).
  Purchase data never feeds scoring; filtering ≠ tailoring. SPECIFICATION §5.1.
- **Product hierarchy:** Reaction IS the product (dashboard band + marketing
  hero + on-demand per-ticker analysis); the weekly desks are retired per the
  2026-07-26 scope reduction above. Single-name runs must NEVER be scored
  alone: three of five reaction sub-signals (framework v2) are
  rank-normalised and a cohort of one scores 100 on every rank signal.
- **An overshoot claim presupposes the fall was REAL.** A corporate action in
  an unadjusted price series (split, consolidation, demerger, big special
  dividend) is the framework's maximum-disproportion shape by construction —
  a huge decline against near-zero news damage — so it tops the ranking unless
  it is excluded. The news call returns a structured `corporate_action` flag
  (`none`/`suspected`/`confirmed`); anything but `none` is classified
  `corporate_action`, demoted from ranking, and kept out of the 48h feed and
  desk roll-ups. Suspected counts: if the desk can't say the move was real, it
  can't call it disproportionate — same rule as a missing news grade
  (`cause_unconfirmed`). Live failure that produced this: CGT filed #1 strong
  overshoot at 98.4 on a 10-for-1 split, 27 Jul 2026.

## What not to do

- Don't read/write scoring-related tables from the browser. Server only.
- Don't bypass evidence persistence to ship faster.
- Don't personalize verdicts to a user's circumstances (regulatory tripwire).
- Don't hardcode model IDs outside `lib/anthropic/client.ts`.
- Don't introduce a paid data source without checking the framework is
  data-quality-limited rather than design-limited.
- Don't render a null score as zero.

## Secrets / environment

Never commit secrets. `.env.example` is the authoritative variable list —
Supabase (3), `AUTH_ALLOWED_EMAIL`, `ANTHROPIC_API_KEY`, Inngest (2),
`FINNHUB_API_KEY`, `SEC_EDGAR_USER_AGENT`, `FRED_API_KEY`,
`COMPANIES_HOUSE_API_KEY`, `POSTMARK_SERVER_TOKEN`, `POSTMARK_FROM_EMAIL`,
`DEV_INGEST_SECRET`. Set in `.env.local`, Vercel, and the Claude Code
environment settings (so agent sessions can run integration checks).
