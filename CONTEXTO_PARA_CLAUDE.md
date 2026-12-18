# Archived continuation notes

These dated local-workflow notes are preserved for provenance. The current installation and public-delivery status are in [README](README.md) and [publication notes](docs/PUBLICATION_STATUS.md). References to local runtime paths describe private files that are intentionally not distributed. Earlier program-only/no-publication statements are historical checkpoints.

## Published program — current status

Repository: [joel1251/P2StockFlow-Autenticacion-Tokens-RomeroJhonny](https://github.com/joel1251/P2StockFlow-Autenticacion-Tokens-RomeroJhonny)

Published commit: bfe08d902f6fab0a1649d566f2118a97cd9294d2. Branch: main. Local publication checkout: delivery/P2StockFlow-Autenticacion-Tokens-RomeroJhonny. Its main equals GitHub exactly: zero ahead/behind, clean working tree and all56 GitHub path/blob hashes matched, verified 2026-12-18T23:26:20.839217+00:00.

Final user scope: **program only**. Source, tests, reproducible SQL, configuration and the upstream license are public. No images, academic documents, work logs or reports were uploaded. Private .env, credentials, complete tokens, cookies, node_modules, .local and physical/runtime data are excluded; only a blank .env.example is included. All35 original screenshots and documentation remain local. Older notes below retain their historical checkpoint context.

The original local Git history was reviewed and retained without rewriting or pushing it. The new repository contains one reviewed clean commit. An inherited connection-string literal in a redaction test was replaced with an explicitly synthetic fixture in the public copy;55/55 tests passed there. Production code and SQL match the independently reproduced version. Earlier15/15 PostgreSQL results remain historical; no new database run is claimed. Review records: evidence/publication-preflight.json, publication-git-history-review.json, publication-program-unit-result.json and publication-result.json.

AI assistance is transparent in the local work log, public repository description and commit message. No force push was used. The institutional report has not been generated.

# Continuation context — verified StockFlow authentication

Work only in Task Analysis of Authentication Using Tokens. Earlier projects, captures and Antigravity settings remain untouched. This is the verified inventory continuation from the errors laboratory; the separate Reservations and personal HuellaCuantica projects were not merged or altered.

## Functional checkpoint

- All three REAL providers passed: Google, GitHub and Auth0. Actual profiles loaded personalized PostgreSQL data. The final private operator allowlist contains only their three verified owner subjects.
- Both protected resources (/api/state and /api/events) return 200 for real operators. Earlier real read-only Google/GitHub checkpoints produced 200/403. Missing or modified-signature bearer credentials returned 401.
- A real Google local JWT issued at 13:58:48 UTC was kept unchanged, without renewal, and rejected at 14:03:51 UTC after its five-minute expiry. The login session still existed. Actual expiry evidence is saved separately.
- Real Google and GitHub logout each used the SAME fresh bearer before (200) and after (401) session destruction; /api/me then reported false. Auth0 preserves the full OIDC redirect logout; its final signed-out resource checks were 401/401. Do not claim a live replay of the former Auth0 provider token: it remained server-side. Controlled RS256 tests cover the cutoff rule.
- Auth0's REAL RS256 API access token passed JWKS/issuer/audience checks and returned inventory 200, including after final operator assignment.
- Automated tests: 55/55 (44 inherited +11 new). Real PostgreSQL integration: 15/15, including exact row restoration. Frontend logout/access probes were additionally verified in the actual browser after their implementation.

## Local runtime and source

Application: app/src/auth-server.mjs, http://localhost:3000. Simulated transport: loopback 4301. PostgreSQL 18: dedicated runtime/postgres cluster, port 55434, stockflow_auth database. The native services remain running. Do not stop unrelated processes or run inherited server-control scripts against earlier databases.

From app: npm ci; npm test; npm run test:integration; npm run external; npm start. The integration runner refuses other database names/ports, starts its own temporary transport on 4312 and restores the dedicated database in finally. Its seeded test identities are not provider logins.

Current business rows: seven products, three warehouses, 18 inventory rows, five orders, 25 units. The six-product verified snapshot is preserved; product 7 uses only fields documented in the later report and is explicitly reconstructed. The vendor nine-table SQL is archival; runtime uses four business tables. All copied patterns, CRUD, transfers, locks, rollback, circuit, diagnostics, errors and redaction remain.

The wrapper validates JWTs before invoking the preserved HTTP handler with an in-process WeakMap identity. The movement actor and rate budget derive from the verified subject. New UI probes display observed status codes without token values. Google/GitHub logout retains a fresh bearer only in local function memory to verify actual rejection, then clears protected data. Auth0 uses full redirect logout.

## External configuration actually completed

Auth0 existing unused Default App became StockFlow Token Authentication (Regular Web Application). Callback: http://localhost:3000/auth/auth0/callback; origin/logout: http://localhost:3000. API identifier https://stockflow-api, RS256. The user approved the web-app user-delegated grant. Auth0 auto-created a Test Application with a machine grant; that grant was revoked, while the application itself was retained. Cross-origin authentication is disabled.

GitHub existing Espe-Access incorrectly registered the Google callback. Added http://localhost:3000/auth/github/callback and RETAINED http://localhost:3000/auth/google/callback. Wildcards remain disabled; no key rotation or repository/write scope was introduced. The user explicitly approved read-only profile/email access. Code exchange, profile API and logout succeeded.

All private values are only in ignored app/.env. Never print, commit, photograph or copy them into the report. app/.env.example contains no credentials. SDK/role settings were reused or configured transparently, not attributed to unaided student work.

## Evidence and documentation

Read README, docs/RUBRIC_STATUS.md, docs/CAPTURE_GUIDE.md, docs/ANALYSIS_NOTES.md and evidence/bitacora.md. Seventeen PNG originals are retained; sixteen selected files are native 1920x1080. Screenshot 002 has extra blank Paint canvas and is excluded from report selection. The manifest gives dimensions, sizes and hashes. Direct captures used native Alt+Print and lossless clipboard-to-PNG export, without resampling. No Codex panel, secrets or fabricated output is included.

Live provider JSON/text, natural expiry, same-bearer logout, TAP, PostgreSQL traces and initial failed attempts are under evidence. The latest actual unit run is automated-tests-live-checkpoint.txt. There is no claimed terminal screenshot; actual console output is preserved as text.

## Remaining documentation deliverables

The application and live checks are complete for this local academic checkpoint. The new repository has not been published and the English institutional PDF has NOT been generated. Add its real working repository URL only after authorized publication. Use selected images with English captions and code as formatted text, not screenshots of code. Personal conclusions remain for the student; do not invent reflections or results. AI assistance is centralized in README/work log. Sessions/rate budgets/Auth0 logout cutoff are process-local; do not describe this localhost lab as production-wide token revocation.

## Verified continuation —18 December2026

This section supersedes the earlier remaining-evidence notes. Work remained exclusively in StockFlow Token Authentication Analysis; Lúmina,Taskgotchi and earlier projects were untouched. Services were stopped and only this project's cluster/app/simulated transport were restarted. Current55/55 unit and15/15 PostgreSQL checks passed; original17December integration records are preserved in evidence/checkpoints/20261217.

Captures018–024 are new native Windows+PrintScreen PNGs, copied after visual/date checks from Pictures/Screenshots. Total24originals,23selected;002excluded and005historical.019 safely shows local configuration;020actual55/55;021actual15/15;022allseven products;023Header/Payload/Signature and claims from a current real Google session with backend200;024independent clean reproduction. No complete token,signature value,session ID or secret is displayed. The viewer onlocalhost:3002 renders actual records and is explicitly not a terminal simulation. The main app remains localhost:3000.

New technical files: app/public/token-inspection.js and scripts/capture-evidence.py,evidence-dashboard.mjs,prepare-delivery.mjs; AI assistance declared in README/bitacora. Integration accepts only stockflow_auth or stockflow_auth_repro_* on127.0.0.1:55434. The independent copy passed npm ci,55/55 and15/15 on a new reproduction DB; no .env was copied. Paths/results: evidence/delivery-review.json and private runtime/delivery-state.json. The source-only candidate is under delivery/. No repository or ZIP was published; publication remains a separate action. No Word/PDF was generated. Final personal reflections remain for the student.



## Procedure-photography continuation — 18 December 2026

This checkpoint supersedes older capture totals. Work remains exclusively in Task Analysis of Authentication Using Tokens. No application source, role allowlist, provider configuration, database schema or feature was changed in this photography stage. No report, repository publication or ZIP upload was produced.

New native PNGs025–031 are actual procedure photographs: Google Cloud web client and callback; Google account chooser; independent Postman GET /api/state with No Auth, HTTP401 and JSON body; Auth0 Regular Web Application callback/logout/origin URLs; API audience https://stockflow-api and RS256; actual Universal Login; actual institutional consent BEFORE acceptance. Correct cloud settings were inspected without saving changes. Google institutional login completed as a new demonstration; earlier Google/GitHub profile/access images remain preserved. Auth0 institutional consent has not been accepted at this checkpoint, so031 does not claim a successful return. Existing006/016 still document historical real Auth0 success.

Current inventory:31 PNGs,30 selected.002 remains excluded;005 remains historical failure. Current002 differs from its earlier recorded padded variant: previous metadata is retained under previousRecordedMetadata in the manifest, with current observed hash/dimensions and an integrity note. The PNG was not edited or replaced by this photography stage. The other30 images match their recorded hashes. Source Windows screenshot originals remain in Pictures/Screenshots; only copies were renamed.

A NEW direct PowerShell run completed at22:52:43 UTC:55/55 unit tests,15/15 PostgreSQL integration checks. See evidence/direct-terminal-run-20261218-175221.json and its unit/integration text files. Earlier integration records were backed up to evidence/checkpoints/direct-terminal-20261218-175221 before this run. Controlled identities/provider doubles are distinguished from live cloud authentication. The final PowerShell photo is pending user Windows+PrintScreen because the native UI tool does not expose terminal windows.

Pending photographs: direct PowerShell result; new Auth0 return after consent confirmation; detailed200/403 response bodies in Network/Postman if not already sufficiently covered by historical screenshots.027 already shows a real independent401 with route/status/body. No historical result is presented as a new execution.

AI assistance in this stage: OpenAI Codex used native computer-use controls for read-only provider reviews and actual sign-in/HTTP procedures, Python for byte-identical copy/hash/metadata verification and PowerShell/npm for the new controlled test execution. scripts/capture-evidence.py was extended only for procedure/rubric/classification metadata; scripts/capture-terminal.ps1 runs actual npm commands and preserves raw output. These are auxiliary scripts, not product features.

## 2026-12-18T23:09:30.774469+00:00 — Auth0 return and detailed authorization responses

User completed the consent displayed in031. New032/033 are actual live Auth0 institutional authentication and inventory HTTP200;033 uses Edge Network Response and the same requestId as the UI.034 is actual HTTP403 from an isolated seeded local test identity test:evidence-reader, role consulta, NOT a live provider login. Its valid token also read inventory200. The existing unmodified application/authorization handlers were reused; no source feature, real operator permission, cloud setting or business row was changed. The fixture was stopped after capture and its tab closed; the real Auth0 StockFlow tab remains open.

Current inventory:34 PNGs,33 selected. Only copies were renamed; new sources remain in Pictures/Screenshots. Manifest, original hashes and English procedural guide updated.002 remains excluded with both old/observed metadata;005 remains historical failure. Sources: auth0-return-network-observation.json, controlled-reader-http-observation.json and controlled-reader-http.ndjson.

No new PowerShell screenshot was found;035 remains pending. No55/15 test command was repeated in this continuation. Existing actual results remain under direct-terminal-run-20261218-175221.json. The user was asked to photograph the completed terminal if still available, without rerunning it.

AI assistance: OpenAI Codex used native Edge controls, Python copy/hash/metadata verification and an ephemeral local Node test-store fixture based on the existing integration test approach. No production functionality was added, no permissions were weakened on the real instance, and controlled-session evidence is labeled as such. No publication, ZIP upload or Word/PDF report was made.

## 2026-12-18T23:16:15.423113+00:00 — Final procedure-photo035 verified

This checkpoint supersedes earlier notes that035 was missing. The user-created source Pictures/Screenshots/Captura de pantalla (75).png was created2026-12-18T23:14:47.509016Z and visually inspected at native1920x1080. It clearly shows55/55 unit tests, zero failures,15/15 PostgreSQL checks and RESULT: VERIFICATION PASSED. The visible execution ran23:14:19–23:14:39 UTC, corroborated by direct-terminal-run-20261218-181419.json and its actual unit/integration logs. This is a different actual run from the earlier22:52 checkpoint; no saved-output replay is claimed. The assistant did not rerun tests in order to copy035.

Copied without editing as evidence/screenshots/035_powershell_direct_unit_postgres_execution.png. SHA256:6442f55dc1c5ece633ebeb4798211b7719c11a5b9fe84d62cc04d19dbf9685c6. Source retained; only the copy renamed. All35 current PNG hashes/dimensions and all recorded source-copy hashes match.002 remains excluded with its historical integrity note;005 remains historical failure. Total35 originals,34 selected.

The requested procedure-photo set is now complete: real Google/GitHub/Auth0 historical and new demonstrations, actual cloud configuration, real Auth0 return/HTTP200, independent401, controlled local consulta403 with Network body, natural expiry, same-bearer logout, preserved data and direct actual PowerShell tests.034 is explicitly a seeded test identity, not a live provider login.020/021/024 remain labeled saved-record viewers. English guide and manifest updated. No product feature or application code was changed; no publication, ZIP upload or report generated. AI assistance: OpenAI Codex/Python original-copy/hash/metadata verification.
