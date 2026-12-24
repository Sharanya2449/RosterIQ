# RosterIQ · Smart Roster Management System

An operations manager's scheduling workspace built for Datastraw's **AI + Tech Intern** hiring assignment. It manages realistic fictional staffing across 32 employees, 25 brands, 5 operational pods and 55 brand-process records. A constraint-checked allocation engine generates monthly rosters, detects shortages, proposes safe resolutions, and records schedule changes without silently sacrificing client coverage or employee availability.

**Live application:** https://rosteriq-smart-roster-l73v1.aurorafrond8.chatgpt.site

## Quick start
- Node.js **24 recommended** (the SQLite API test uses Node's built-in SQLite).
- `npm install` → `npm run dev` (local demo; browser backup only without deployed backend).
- `npm test` runs 13 engine/database contract tests; `npm run build` bundles React and the hosted Worker. `npm run build:static` builds a standalone SPA into `dist/client`.
- Deployed app is public; **no sign-in required**. Each browser creates a random, isolated demo workspace. In Settings, a recovery key lets its owner load the same saved workspace on a different browser. Keep it private. All sample names and data are fictional; don't enter actual employee data into this demo.

## Architecture
```
                   React + Tailwind (Vite)
     CRUD master data | monthly planner | conflict center
                           |
                  Scheduling / validation
     greedy allocation → alternative strategies → safe repair
                           |
                  REST API (GET / PUT)
            random workspace key / optimistic revision
                           |
              Cloudflare Worker → D1 (SQLite)
                durable SQL-backed state snapshot
                           |
       CSV reporting / JSON validation event → n8n / BI
```

- **Live persistence:** the Worker serves the React app and authenticated-by-capability REST endpoints. D1 stores a revisioned JSON workspace snapshot, with the random workspace token hashed server-side. PUT checks the latest revision atomically; stale clients get HTTP 409. Local backup remains usable if the database is unreachable. For this demo, one atomic snapshot is simpler than managing row-by-row edits and permits a publish operation to remain consistent. Database migration lives in `drizzle/`.
- **Optional Datastraw-aligned integration:** Supabase PostgreSQL schema and email/password authenticated REST adapter are available. Configure `VITE_SUPABASE_URL` and `VITE_SUPABASE_ANON_KEY` in .env after creating a project and applying `supabase/schema.sql`. Use a publishable/anon key only, never service credentials in the browser. A hosted Supabase account is not connected. For Vercel static deployment use `npm run build:static`, output `dist/client`, and configure Supabase; the D1 Worker is specific to the current host.
- **API:** GET /api/health lists database availability; GET /api/workspace retrieves state/revision; PUT /api/workspace saves `{state,revision}`. Both data routes require a 64-hex-character bearer workspace capability. The server validates shape and size; domain scheduling validation runs in the app. For production move domain mutations and publish validation server-side, enforce RBAC, database foreign keys, tenancy/audit policy and rate limits. The public demo has a 900 KB payload cap and 24-month structural bound, not unbounded storage.
- **Automation:** CSV and a structured roster.validation/roster.published event export are implemented. `integrations/n8n-roster-events.json` is an importable webhook-to-summary workflow; it has not been connected to an external n8n account. It can be extended to Google Sheets or notifications. Google Sheets/Looker Studio can use exported data; no live connection is asserted. Claude/LLM integration is intentionally optional because hard constraints must be deterministic. Human-readable reasons are grounded in actual validation results, not generated guesses.

## Logical data model
| Entity | Key fields and relationships |
|---|---|
| Pod | ID, name, lead employee ID |
| Employee | ID, name, pod ID, preferred weekly off, allowed shift, daily capacity |
| Brand | ID, name, pod ID |
| Brand process | ID, brand ID, process type, operating calendar, min staffing, peak weekday/minimum, hours, shift |
| Qualification/assignment | Employee ID, process ID, primary or cross-trained backup; many-to-many |
| Absence | Employee ID, date, approved status (leave, comp-off, unavailable), reason |
| Holiday | Date, name; process rules determine whether operation is closed |
| Monthly roster | Date → employee statuses, manual overrides, actual employee-process allocations |
| Change history | Date/time, action, month, before/after coverage/conflicts, affected dates/employees, capped recent history |
| Published status | Month and valid/invalidated state; edits revert to draft |

20 of 25 brands (80%) have one dedicated primary employee; five have two or three. Some staff share processes and some processes require two distinct qualified people. Cross-trained backups are separate from dedicated primary counting, and workers can handle compatible processes across brands within daily capacity.

## Scheduling logic and constraints
1. For each day, independently evaluate operating calendar and peak staffing minimum; approved absence supersedes preferences/manual overrides.
2. Order required process slots by scarcity of available qualified workers. Greedily prioritize primaries, then lower workloads. Compare a balanced and longer-task-first strategy if shortages remain; retain the best coverage with primary-use tie-break.
3. Validate actual allocations: distinct qualified employee per process, available status, client operating day, allowed shift, one compatible shift per day and max daily hours. No duplicate, invalid or unavailable assignments count toward valid coverage. Complete Monday–Sunday weeks must contain a nonworking day; preferred off deviations are non-blocking.
4. For conflict review, calculate feasible direct backup, one-step task exchange, or weekly-off move to an alternate date in the same full week. Reject any plan that worsens another process gap, creates a new mandatory conflict or overrides leave. Display improvement, affected dates and employee names. Manager explicitly applies it.
5. Edits and leave updates revalidate affected dates across all brands; master rule edits regenerate affected saved rosters. Manual add/remove allocation is permitted and validated. Mandatory conflicts block publishing; any later changes invalidate its published status.

**Assumptions:** Workload is represented by estimated hours and Day/Evening shift, not detailed intra-shift clock times. Employees can handle sequential compatible tasks within a budget. Weekly rest validator checks complete calendar weeks; month boundaries and maximum consecutive days across months are not modeled. This is a practical bounded heuristic, not a global mathematical optimization solver. Public holidays and employee names are fictional, and all rules can be configured.

## Assessment requirements
- 30+ employees with realistic 80/20 brand staffing pattern, multiple brands/processes/pods and leads ✓
- Add/edit/remove employees, assignments, brands, processes, pods, approved absence and holiday records ✓
- Configurable 365-day, holidays-off and Sundays/holidays-off operating calendars; process-specific and peak staffing ✓
- Monthly generation; weekly offs, leaves, comp-offs, availability, holidays and compatible multi-brand capacity ✓
- Mandatory conflicts, coverage gaps, workload and preferences separated ✓
- Company / pod / brand / process / employee roster views, whole-month and date-range views, daily process coverage ✓
- Edit roster statuses, manual allocation, review conflicts, live validation and publication gate ✓
- Post-generation change scenario, safe backup/swap suggestions, partial regeneration and before/after change analysis ✓
- Live hosted database, public URL, source and README ✓
- CSV export, structured event export and n8n workflow template ✓ (external n8n connection not performed)

## Demo walkthrough (recommended for the evaluator)
1. Open January 2027. Initial fictional sample covers 1,609 required positions; baseline has zero mandatory conflicts.
2. Open **Coverage & conflicts** then **Simulate leave**. The application selects an actual conflicting case (fresh sample: January 7) and inserts one approved absence. Other dates are preserved. Coverage drops to 1,607 / 1,609 and two gaps appear.
3. **Review** the first gap. See the unavailable primary, existing leave, weekly-off backup and verified weekly-off move. The proposed plan shifts Ishaan Gupta's weekly rest from January 7 to January 4, resolving both gaps without overriding approved leave.
4. **Apply verified plan**. Coverage returns to 100%, mandatory conflicts 2 → 0, only two dates changed; a soft preference deviation is recorded. Publish only once valid.
5. Open roster planner, filter by brand/process/pod/employee; select Days 1–7 and inspect an employee cell, process assignment, then coverage calendar date.
6. Increase one process's minimum beyond the number of qualified employees; system flags the gap and blocks publish. Restore the minimum or reset the sample. Export CSV and JSON from Settings. A recovery key can restore cloud state on another browser.
7. No linked external account or credentials needed for the demo.

## Answers to the eight assessment questions
1. **Data modeling:** stable IDs and many-to-many qualification links separate brand/process calendars from employee availability and actual allocations. Pods connect leads and teams. Revisioned workspace snapshots retain every entity and roster day atomically.
2. **Roster generation / validation:** evaluate day-level demand and availability, choose scarcity-first allocation, compare alternative orderings if needed, validate qualifications, shift, distinct staffing, availability, workload and weekly rest. Explanations reflect actual blockers.
3. **Single vs multi-resource brands:** one dedicated primary covers the single-resource brand's processes; separately modeled backups cover absence. Multiple primaries handle different or overlapping processes; minimum staffing can require distinct workers.
4. **Primary unavailable:** exclude them; qualified available backup may fill demand. Recalculate every affected process and brand, surface any remaining gaps. Offer a safe exchange or weekly-off move only if validated; leave remains approved.
5. **Conflicts:** hard violations block publication, preference deviations warn only. Proposed repair is simulated across all affected dates and rejected if it creates a new mandatory issue. Unsolvable gaps require human decision, rather than unsafe allocation.
6. **Automation vs human:** automate availability, allocation, validation, impact summaries, event reports and partial regeneration; managers approve absence, qualification, staffing rules, exception decisions and publishing. This protects employee preferences and contractual coverage.
7. **Scaling:** move to normalized PostgreSQL tables and indexes, server-side constraint solver and incremental jobs, per-role authorization, versioned audit, optimistic concurrency (already in storage), and API rate limits. Keep scheduling logic separate from UI/storage.
8. **One extra week:** global constraint optimization, hourly and cross-month scheduling/rest, alternative roster comparisons, formal approval workflow and authenticated event notifications. Improve regression, concurrency and accessibility tests. Integrate Supabase/n8n if accounts are available.

## Technical verification
`npm test` checks dataset distribution, initial full coverage, leave-only regeneration, impossible demand, holiday and Sunday rules, leave protection, weekly rest, safe swap, invalid qualifications, duplicates, before/after impact, persistence and revision isolation, and malformed requests. Browser test demonstrates actual simulated shortage → review → verified plan → 100% coverage. The sample has no real employee information.
