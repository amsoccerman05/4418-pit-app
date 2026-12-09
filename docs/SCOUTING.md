# IMPULSE scouting · 2026 REBUILT

Scouting lives in **Competition Operations → Scouting** and uses the existing active team accounts and Pit events. It is an independent implementation inspired by Lovat’s workflow, not a source-code fork or an exact clone. No Lovat code, artwork, private data, or credentials are imported.

## Competition quick start

1. Open the app and sign in while connected. Choose **Scouting** and verify the event.
2. Choose **New match report**, enter the robot team and match, and confirm the alliance/station. The picker loads the entire configured TBA event schedule with red/blue alliance team numbers, alongside saved manual practices. Pit preparation, readiness and battery/checklist workflows remain limited to 4418’s matches. To enter an unpublished match manually, use `qm17`, `sf1m2`, `f1m1`, `p1`, or a named `practice:warmup` key. Scouts assigned a driver station follow Red 1–3 or Blue 1–3 across matches. A new report uses their one assigned station automatically; choosing a loaded match resolves the team at that station. Without a station, enter the robot team separately. Missing or incomplete lineups and manual practices require explicit team entry; the app never guesses 4418. The schedule checks about every 30 seconds while visible, with a 60-second TBA cache; **Refresh matches** retries immediately but still respects that cache. Feed updates do not overwrite draft fields or submitted observations. Offline/failing feeds show a dated last-loaded snapshot.
3. Use the AUTO and TELEOP fuel counters, then record climb, estimated accuracy, observed capabilities, ratings and notes. Leave anything unseen or not yet entered as the field’s unknown/unrated choice. Use **Set 0 fuel** only for an observed zero, **Couldn’t count** when no reliable fuel count is available, and distinguish **Did not attempt a climb** from **Attempted, but failed**. Driver/defense ratings include descriptive 1–5 anchors; unrated values remain excluded from averages. Fuel is observed/estimated fuel entering the hub, not official scored points: inactive hubs do not score fuel.
4. Review the team and match, then choose **Submit report**. This first saves an immutable safety copy on the current device, then sends it immediately to the team database while connected. Wait for **Synced to the team database**. If offline, it automatically retries when you reconnect. **Sync reports** remains a manual retry option.
5. In **Assignments**, leadership assigns a scout to an event-wide driver station. Station coverage stays ongoing across matches and shows synced report counts, not a one-time completion flag. Each station has one assignment; use **Edit assignment** to change or clear its scout. A scout may cover multiple stations, with a warning; start a specific station report from its assignment card. Existing match-specific assignments remain visible and editable without rewriting history. Pit assignments still target a team.
6. Use **Teams** and **Compare** for synced evidence. **Teams → Reports & notes** opens a focused, phone-friendly report window immediately, with the submitting scout’s display name, submission time, match/pit type, notes and full observations. Search by match, scout or notes, filter match/pit reports, and include superseded reports when reviewing corrections. Close or press Escape to return to the same team card. Leadership can assign scouting coverage and manage **Picklist** rank, availability and notes. Use **New pit report** for team-reported capabilities, kept separate from match metrics.

### Corrections and repeat submissions

Open **Teams → Reports & notes → Correct this report** to correct your own submission. Competition leadership can correct another scout’s report. A correction is a new report linked to its predecessor; the original remains in history. Only the latest report in a correction chain is included in summaries and in the report list by default. **Include superseded reports** reveals preserved earlier versions, identifies who submitted each correction and when, and keeps the original scout distinct from the correcting submitter. Superseded versions are labeled as excluded from summaries and cannot be corrected again. Two simultaneous corrections cannot silently overwrite one another.

A scout can submit one original report for a particular event, robot and match (or one original pit report per event/robot). Another scout can independently report the same robot/match. A report retry retains its client-generated UUID: the server accepts an exact retry once, rejects reused IDs with different contents or another actor, and rejects duplicate original reports created with a new ID. After event completion, exact retries can still confirm existing submissions; new submissions require an active event.

## Offline, device storage, and recovery

- **Loaded-tab collection:** start online and keep the signed-in tab open. Draft edits and reviewed reports are durably saved in browser localStorage. Losing the network does not discard them. Scouting queues are independent of safety-critical battery/checklist/issue operations, which remain online-only.
- **No offline cold start:** this release does not cache the app shell or authenticated shared reports. Reopening the app, reloading its resources, or signing back in requires a connection. Once the same account/event is reopened online, its saved drafts and outbox return.
- **Cloud-first submission:** draft edits never upload until the user submits. Submitted reports upload immediately online and retry automatically on reconnect or reopening the same signed-in account/event. Failed attempts remain available for manual retry. “Synced” requires the exact report ID to be acknowledged. Network failures, interrupted tabs and uncertain saves keep the record for duplicate-safe retry.
- **Account boundaries:** records are partitioned by authenticated actor, event and demo/live mode. Signing out hides but does not erase local records. The next account cannot see or submit the previous account’s queue through the app. Database roles are rechecked on every request. No auth token, credential, or copied profile is stored in the scouting payload.
- **Device caveat:** localStorage is not encrypted. Browser/site-data clearing, device loss, private browsing limitations, or storage quota errors can prevent recovery. Do not place student personal details or unrelated sensitive information in robot notes. A storage failure is shown and never reported as a successful save.
- **Backup:** Device → Export device backup saves this account/event’s own drafts and outbox. Restore requires the same account, event and demo/live scope. Restored reports are queued for automatic idempotent confirmation when connected, even if another device had acknowledged them previously. This is IMPULSE’s format, not Lovat-compatible import or QR transfer.
- **Multiple tabs:** per-record storage and immutable receipts protect against unrelated records clobbering one another. Draft edits check their revision; a conflicting edit is rejected rather than silently lost. Concurrent synchronization uses leases, and a late failed attempt cannot replace a confirmed acknowledgment.

## Refresh shared scouting data without reloading

Use **Refresh scouting data** above any scouting section to fetch teammates’ reports, assignments, and picklist in place. It works even with an empty upload queue or a view-only account. The workspace’s **Refresh data** button also refreshes scouting while that page is open. Neither action submits unfinished drafts or resets the report form, selected section, or filters.

**Sync reports** sends only already-submitted reports in this device’s queue. Reading shared data and uploading the queue are separate actions. Visible scouting data also refreshes on returning to the tab when at least 30 seconds have passed since its last request. Focus, visibility, and the existing 30-second timer share one freshness gate and coalesce active requests; hidden/offline tabs do not poll scouting. Reconnection retains the existing reviewed-report retry behavior. No new subscription, realtime channel, or backend change is required.

## Event team directory

Teams lists the actual TBA event roster, including teams without a published match or any scouting observations. Numbers and names come from TBA; scouting performance metrics come only from synced team reports. Unscouted teams are labeled clearly and keep missing metrics blank. Search accepts team numbers or names. Report-only teams (including manually entered practice opponents) remain visible even when they are absent from the roster. Historical/unlinked scouting events never inherit the active event’s roster.

The roster is fetched through the existing authenticated competition feed and has its own five-minute server cache. A failed refresh retains only the last same-event roster with an outdated warning; successful empty results clear roster entries without removing report teams. Refresh team data requests both the roster and synced reports. The usual 30-second visible-page poll continues, subject to provider cache lifetimes. No new credentials or database migration is needed.

## Evidence and statistics

Summaries show synced observations only. Averages first average multiple scouts’ values within a robot/match, then weight observed matches equally. Missing values are excluded rather than converted to zero; an explicit observed zero counts. AUTO, TELEOP and combined-fuel sample sizes are separate. Combined fuel requires both AUTO and TELEOP counts in an observation. A team’s total match count is not necessarily its fuel sample size.

Endgame climb is the observed proportion of L1/L2/L3 success, excluding unknown endgames. Disabled/no-show is a report flag. Driver and defense use IMPULSE’s subjective 1–5 scale; these are not calibrated predictions or Lovat’s stored bucket codes. Small samples and differing observers matter. Pit capabilities are team-reported and never folded into observed performance averages.

Report display names come only from the existing authenticated profile data already readable by the app; no new profile query, grants, role access, or backend migration is added for the report window. Missing, blank or email-only names show **Unknown scout**, never a raw account ID or an email fallback. Names are not persisted in device report payloads. The report window keeps initial loading, failed reads and retained offline snapshots explicit.

CSV export contains current report observations and notes, without scout display names or user IDs. Cells are quoted and spreadsheet formula prefixes are neutralized. Exporting an existing report is not permission to upload or share it elsewhere.

## Access and database rollout

Apply `supabase/migrations/20261010013034_competition_scouting.sql` once to the existing Inventory/Pit Supabase project, after the existing Pit, competition and manual-practice migrations. Then apply `supabase/migrations/20261010142916_scouting_driver_station_assignments.sql` before deploying station assignments. This adds nullable alliance/station columns and station uniqueness without deleting or converting old assignments or reports. The application does not run migrations.

The migration adds only scouting observations, assignments, picklist, management audit history, private idempotency receipts, validation helpers and three RPC entrypoints. It does not change Inventory data, Auth, existing profiles, role assignments or existing Pit RPC definitions. An additive guard prevents rebinding an event’s TBA key once scouting records or assignments exist.

- Active `readonly`, `student`, `lead`, `mentor`, and `admin` team profiles may read.
- Active `student`, `lead`, `mentor`, and `admin` profiles may submit their scouting reports.
- The existing `competition_manager()` rule governs assignments, picklist, and correcting someone else’s observation: mentors/admins and existing active leadership-position holders. Being a student/lead alone does not create competition-management rights.
- Anonymous, inactive, parent and guest roles are denied. New roles do not silently inherit access.
- All public scouting tables have RLS and SELECT-only authenticated grants. Direct client inserts, updates, deletes and history changes are denied. Public RPC wrappers are security-invoker; narrowly scoped private implementations enforce the trusted existing profile/leadership helpers with an empty search path. Receipt data is not exposed.
- Submitted observations and audit history are immutable. Assignments/picklist updates require the currently loaded version. An event cannot be switched under existing scouting identities.

No new credentials, OAuth grants, storage bucket, external data upload or background job is required. Team data refreshes on entry, connection recovery, explicit refresh and a 30-second read-only poll; this feature does not depend on new realtime publication grants.

## Verification

Run `npm run build`, `npm test`, and `PLAYWRIGHT_CHROMIUM_EXECUTABLE=/usr/bin/chromium npm run test:e2e` when using system Chromium. Unit tests cover schemas, unknown values, match-weighted averages, corrections, CSV safety and durable storage interruption/retry behavior. Disposable PGlite tests apply the real migration under production-style default grants and exercise RLS, allowed/denied roles, direct-write denial, normalization, idempotency, correction conflicts, event guards, management versions, and unchanged existing APIs. Browser fixtures are synthetic and do not contact production.

The production release must verify the exact deployed commit/assets and inspect new tables/RPC grants and migration state. Do not insert fictional competition or student records to test production. Authenticated two-device real-world scouting is still a team acceptance step, not something a local mock or schema inspection can prove.

## Coverage and current boundaries

Delivered core: match/pit scouting, phone-friendly counters, autosaved drafts, automatic reconnect outbox, safe retries, portable own-account backup, correction history, team notes/averages/comparison, report CSV, assignments/coverage, versioned shared picklist, and all-event TBA/manual-match references.

Not yet included: Lovat’s timestamped action/timeline recorder, alliance score simulation/predictions, weighted/drag-and-drop picklist ranking, photos, scouting shift scheduling/notifications, exact Lovat export compatibility, or offline app cold-start. QR transfer is intentionally omitted because the requested workflow is cloud-first. No parity claim is made for the other features.

Reference workflow: [Lovat](https://lovat.app/), [official Lovat repository](https://github.com/HighlanderRobotics/lovat), and [2026 FIRST game manual](https://firstfrc.blob.core.windows.net/frc2026/Manual/2026GameManual.pdf). The reviewed Lovat monorepo did not have a blanket root/app license; one server manifest separately declares ISC. This implementation reuses no Lovat source or assets.

## Scouting assignment grid and lead review

In Assignments, the next eight scheduled matches show Red 1 through Blue 3, the effective scout, and synced coverage. Use Show all matches for historical coverage. Existing standing driver-station assignments are the defaults. A published match can override them without changing other matches. Copy previous stages the preceding displayed lineup; review changes before saving, and clear duplicate scouts before saving. A lineup saves each changed slot in sequence: if one fails, earlier confirmed slots are kept, and you can refresh and review remaining edits. Manual practices with no published lineup still use standing stations and explicit robot numbers.

Scouts can open a prefilled next report or a loaded manual practice from Scout. It resumes an existing draft for the same match and station instead of replacing it. The queue distinguishes saved on device, sending, awaiting retry, and server acknowledgment. The normal visible-page read cadence remains unchanged.

Competition managers can use Scout Lead to review event evidence, open individual reports, add to the existing shared picklist, and build a match strategy brief with the six-team lineup and sample sizes. Brief notes are private drafts in the current browser tab and must be copied explicitly; they do not change the match's Pit checklist or operation notes. This change uses existing scouting RPCs and does not require a migration.
