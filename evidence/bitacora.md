# Verifiable work log and AI assistance

## 17 December 2026 — Local implementation checkpoint

The user authorized work only in the new authentication assignment directory. Earlier workshop/laboratory files were read and hashed, then copied as the inventory baseline. No earlier project or database was modified. `baseline/originals-unchanged.json` confirms all 29 workshop-manifest files and all 47 laboratory-manifest files remain identical to the recorded hashes.

**Baseline recovery.** Compared workshop and later errors-laboratory sources, original adapted SQL and binary backup, installation seeds, personalized JSON snapshot, later report changes and independent branches. Used the latest inventory continuation, not the unrelated date of another domain. Preserved the verified six-product snapshot and explicitly reconstructed only the known fields of report product 7. Imported into a new PostgreSQL 18 cluster at `runtime/postgres`, database `stockflow_auth`, port 55434. The import records seven products, three warehouses, 18 inventory rows, five orders and 25 units. Reservations, personal projects and all source directories remain separate.

**Implementation assisted by OpenAI Codex.** New files: `app/src/identity-context.mjs`, `app/src/auth/{config,security,providers,tokens}.mjs`, `app/src/auth-server.mjs`, `app/test/authentication.test.mjs`, `app/test/postgres.integration.mjs`, personalized-data import SQL, English documentation and evidence manifests. Modified copied files: `app/src/auth.mjs` (trusted in-process identity bridge), `app/src/server.mjs` (exported handler, verified movement actor and subject-based rate budgets), UI (English authenticated access, memory-only JWT, CSRF logout, profile and Auth0 API demonstration), package manifests and Docker configuration. The inherited README remains in `docs/INHERITED_README.md` with its historical claims clearly separated.

**Reuse and tools.** Provider patterns reuse the existing Class 06 ESPE Access example as reference; no classroom app replaces StockFlow. Google/GitHub settings were read privately from earlier local `.env` files and placed only in the ignored new `.env`. Fresh independent session/JWT/Auth0 session secrets and a fresh database password were generated locally. Tools used: PowerShell, Python standard library, Node.js 22.18.0, npm 10.9.3, native PostgreSQL 18 utilities, official OAuth/OIDC/JWT documentation and the browser-control skill. No secrets or active bearer tokens are included in evidence.

**Observed checks.** `npm test` now passes **55/55**: 44 inherited tests and 11 new authentication tests. Controlled provider tests check PKCE, nonce, state, callback reuse, session rotation, CSRF, fixed JWT trust rules, permissions and logout; a locally generated RSA test key checks Auth0-style access-token validation, and an additional test verifies SDK middleware mounting. These are not real provider logins.

`npm run test:integration` passes **15/15** real PostgreSQL/resource checks. This includes personalized data counts, 401 without credentials/static tokens, 200 for valid JWTs on inventory and diagnostics, 403 for read-only diagnostics/writes, 401 for altered/expired JWTs, real CRUD and soft deletion, 400/404/409 classification, a committed transfer with the verified actor, exact rollback, concurrent stock conservation, a real 429, malformed dependency 502, timeout 504, unexpected exception 500, circuit opening 503 and recovery 200, logout followed by 401, and exact final data restoration. Integration authentication uses explicitly seeded test sessions; PostgreSQL and the preserved HTTP handler are real.

`npm audit --omit=dev --json` reported **zero known vulnerabilities** at execution time. `docker compose config --quiet` passed. Docker runtime was unavailable because its daemon was stopped; native PostgreSQL was used instead. An exact-value/pattern scan of 77 text files found no private-secret matches or credential-pattern candidates at that checkpoint; exclusions are stated in `secret-scan.json`.

**Real failed attempts retained.** The first combined suite passed 53/54; a controlled business-handler test read `error.status` instead of the inherited `error.statusCode`. That adapter was corrected; production authorization was not weakened. The first PostgreSQL run reached its write-rate budget (429) before a circuit-control action; the reproduction now verifies the real 429, waits for the window and continues. See `automated-tests-first-attempt.txt` and `postgres-integration-first-attempt.{txt,json}`. A later accidental launch of the integration command from the project root, without loading `app/.env`, was refused by the dedicated-database assertion before any database operation; run it through npm from `app` as documented.

**Browser observation.** StockFlow's English signed-out interface loads at `http://localhost:3000` with Google and GitHub available and Auth0 explicitly marked configuration required. The Auth0 dashboard currently requires user sign-in. No callback, consent or real authenticated profile has been claimed. Live account configuration and provider captures remain pending. The final report has not been generated and personal conclusions are left to the student.

**Authorship.** The above new implementation and documentation were assisted by AI. Existing source/data retain their provenance; generated code is not represented as unaided student authorship. Comments in new source files are technical. No personal reflection has been invented.

## Real-provider verification follow-up

The user signed in to the Auth0 dashboard. The existing unused Default App was configured as StockFlow Token Authentication, Regular Web Application; localhost callback/logout/origin saved, cross-origin authentication disabled. Existing credentials were read through the authenticated UI and written only to ignored app/.env. A StockFlow API with audience https://stockflow-api and RS256 was created. The user explicitly approved its StockFlow web-client user-delegated grant. Google real login returned the expected profile and actual inventory (200); read-only diagnostics returned 403. Google logout returned to signed-out UI. Auth0 real OIDC login returned the expected profile; its API access token passed RS256/issuer/audience verification and /api/auth0/state returned 200 with the preserved seven-product database. Auth0 logout returned to signed-out UI. No cloud credentials are included in evidence.

GitHub initially rejected the redirect. The existing Espe-Access OAuth App had http://localhost:3000/auth/google/callback registered. GitHub's current settings support multiple redirects; the original was retained and http://localhost:3000/auth/github/callback was added, with no wildcard matching, no key rotation and no repository/write scopes. GitHub confirmed the update and reached read-only profile/email consent. User approval for that persistent OAuth grant is pending.

New UI access checks report actual HTTP statuses for missing, current and modified-signature bearer credentials without exposing tokens. Authentication HTTP audit records omit query strings, credentials and request bodies. Unit tests still pass 55/55 after these changes. Screenshots are numbered PNGs. Direct native clipboard export preserves 1920x1080 pixels; an early padded Paint export is retained but excluded from report selection in the manifest. No existing screenshot was deleted.

## Completed live-provider checkpoint

The user explicitly approved the GitHub read-only profile/email grant. A fresh state/PKCE transaction was initiated after the server restart, authorization completed, and the real GitHub profile loaded PostgreSQL inventory. Its initial read-only requests produced 200/403; only its actual verified subject was then added to the private owner allowlist. All three real owner identities were subsequently verified as operators. No account name/email was used to grant privileges.

Google's same unchanged local token was accepted at 13:59:04 UTC and naturally rejected at 14:03:51 UTC after issuance at 13:58:48 UTC, without renewal in that interval. The real Google logout probe at 14:09:16 UTC used a fresh bearer for 200 before and 401 after logout; /api/me reported false. The equivalent real GitHub probe at 14:20:25 UTC produced 200 → 401 with the same fresh bearer and session false. Auth0 real operator/JWKS/API-audience validation returned 200; full OIDC logout and subsequent missing-bearer requests returned 401/401. A replay of the former Auth0 provider token was not performed or claimed.

The new safe access/logout probes and sanitized authentication HTTP auditing were assisted by OpenAI Codex. New code comments are technical. The backend suite passed 55/55 after audit changes; its additional actual PowerShell-launched run is retained as automated-tests-live-checkpoint.txt, also 55/55. Integration passed 15/15 after the backend changes. Frontend probes were checked directly in the real browser; their final code formatting passed node --check. Console output is preserved as text; no simulated terminal screenshot is included.

Seventeen original PNG files are retained, sixteen report-ready at 1920x1080. An early padded export remains excluded from report selection; rejected-size capture attempts were not resized or substituted. Original project files and screenshots were not deleted. The new repository is still local and the final report has not been generated. Personal reflections remain for the student.

## 2026-12-18T22:08:11.568996+00:00 — 018_signed_out_current_checkpoint.png

Current StockFlow signed-out interface with all three providers configured and protected resources requiring authentication.

StockFlow is currently signed out. Google, GitHub and Auth0 sign-in links are enabled; protected inventory is not loaded. This is a current runtime observation, not a repeated provider test.

Original preserved at C:\Users\JR\Pictures\Screenshots\Captura de pantalla (56).png; PNG1920x1080; identical SHA256 1c160989fd2594b82060b18e414539494fa92a6623896f38c57c479264cb1a1f.

## 2026-12-18T22:09:25.572654+00:00 — 019_safe_configuration_and_modules.png

Actual local StockFlow configuration and authentication modules; exact callbacks, JWT trust settings and ignored private environment, with all secrets omitted.

The read-only viewer derives provider flags, exact redirect URIs, JWT trust settings, module paths and ignored-.env status from the actual local configuration. Secret values and subject identifiers are never rendered; these flags do not claim a new provider login.

Original preserved at C:\Users\JR\Pictures\Screenshots\Captura de pantalla (57).png; PNG1920x1080; identical SHA256 3562ee9f2522d4aed3a24837371cc9ac9bc3b850bd3d8829ba2181207d476572.

## 2026-12-18T22:10:17.100498+00:00 — 020_automated_tests_55_actual_run.png

Actual npm test execution: 55/55 passed, zero failures; controlled provider tests explicitly distinguished from real provider logins.

The browser displays the actual saved npm test output and execution timestamps: 55 tests, 55 passes, zero failures, exit0. Seven recorded authentication test names and the unmodified TAP summary are shown. Provider doubles are explicitly labeled; this is not a PowerShell screenshot.

Original preserved at C:\Users\JR\Pictures\Screenshots\Captura de pantalla (58).png; PNG1920x1080; identical SHA256 47f9c7bec631b5846d5294427ae697723d390397205be3f2c7a616ca6bf20d7f.

## 2026-12-18T22:10:37.929559+00:00 — 021_postgresql_integration_15_actual_checks.png

Actual 15/15 PostgreSQL and HTTP integration checks, including security, transactions, dependency faults and exact row restoration; seeded test sessions explicitly labeled.

All15 current integration checks passed against stockflow_auth on55434. Actual outcomes include200/401/403, modified/expired credentials, CRUD, COMMIT, ROLLBACK, concurrency,429,502/504/500, circuit503/recovery200, logout rejection and exact data restoration. Identities are seeded test sessions; PostgreSQL and HTTP are real.

Original preserved at C:\Users\JR\Pictures\Screenshots\Captura de pantalla (59).png; PNG1920x1080; identical SHA256 c564f5d8f768e2761123f7f7f171a65f9251fb593620abe6e92661f086c12b22.

## 2026-12-18T22:11:10.744064+00:00 — 022_postgresql_personalized_seven_products.png

Current read-only PostgreSQL query shows all seven personalized products, three warehouses,18 inventory rows,five orders and25 units, with exact restoration verified.

A current read-only query returned7 products,3 warehouses,18 inventory rows,5 orders and25 units; all rows match the restored integration snapshot. The seventh product remains explicitly identified as a reconstruction of documented fields. Actual query and results are preserved in resume-database-readonly.json.

Original preserved at C:\Users\JR\Pictures\Screenshots\Captura de pantalla (60).png; PNG1920x1080; identical SHA256 791c040de4837f5665e31b61d420165d472475397c20fdd5997bebca7c8d9f84.

## 2026-12-18T22:12:45.418838+00:00 — 023_jwt_header_payload_signature_real_session.png

Safe inspection of the actual local JWT issued after a real provider login: Header,Payload,Signature structure,sub/iss/aud/iat/exp and actual backend acceptance; complete bearer and identifiers omitted.

This is the actual local HS256 JWT obtained after the current real Google callback. Safe Header and Payload fields show issuer,audience,issued-at,expiry,provider and role; sub/sid/jti identifiers and the entire signature are hidden. The same current token received HTTP200 from the real protected backend. Decoding is explicitly distinguished from signature verification.

Original preserved at C:\Users\JR\Pictures\Screenshots\Captura de pantalla (61).png; PNG1920x1080; identical SHA256 b22777ed13429a46572b4b10c3f8094528d1898f7b3851af3d86a1b5f751e0f8.

## 2026-12-18T22:17:47.932545+00:00 — 024_clean_delivery_independent_reproduction.png

Source-only delivery audit and independent reproduction: no .env,dependencies,cookies,tokens or physical PostgreSQL data;55/55 tests and15/15 checks on a fresh database; no publication.

The independent source-only copy passed npm ci,55/55 tests and15/15 PostgreSQL checks on a fresh stockflow_auth_repro_ database. All copied payload hashes matched; business rows were restored exactly. The delivery contains no.env,node_modules or physical database; seven private configuration values were checked with zero matches. Provider tests are controlled; nothing was published.

Original preserved at C:\Users\JR\Pictures\Screenshots\Captura de pantalla (62).png; PNG1920x1080; identical SHA256 17063e0c4b348f5874d74223720e807c415ac7ec9d52744c8d4d1a739f89fdd5.

##18December2026 — resumed verification and clean delivery

Reviewed all six continuity files and all four rendered pages of the current official classroom PDF. The existing17PNGs, natural-expiry JSON/text, same-bearer Google/GitHub logout records and real Auth0 evidence were preserved. Historical failures were retained. Current services were stopped; only the isolated StockFlow cluster55434,app3000 and simulated transport4301 were restarted. Current npm test:55/55. Current PostgreSQL integration:15/15 with exact restoration; previous integration outputs were backed up under checkpoints/20261217.

OpenAI Codex assisted with the safe browser JWT inspector, its HTML inclusion, native-PNG copy/manifest helper, loopback read-only evidence viewer, source-only delivery/reproduction helper, documented .env.example, scoped integration-reproduction database guard and English technical updates. The inspector used the current real institutional Google login and correlated its safe claims with an actual backend200. GitHub/Auth0 and natural-expiry/logout procedures were not repeated. No authentication trust rule was weakened.

Clean reproduction used a new database and fresh npm ci:55/55 automated tests,15/15 PostgreSQL checks, exact restored rows and matching application hashes. npm ci reported0vulnerabilities. Private values were passed only in the child-process environment; delivery and reproduction have no.env. The candidate has no dependencies or physical PostgreSQL data; the independent runtime reproduction contains its newly installed dependencies but is excluded from delivery. Secrets review found0actual matches. Screenshot024 records the87payload-file checkpoint; later changes are documentation and blank environment-example comments, checked separately during refresh. Nothing was published and no report was generated.


Final integrity review: all24originalPNG hashes and dimensions match the manifest;23selected,002excluded,005historical. Seven new PNG sources remain intact in Pictures/Screenshots. Git review checked131working-tree text files and83historical blobs against7private values and credential patterns:0findings;private.env remains ignored, no remote configured. The final source-only candidate contains94payload files after documentation refresh; all tested application hashes still match the independent reproduction. Current health200,private-path404 and protected-resource401 checks are recorded in final-readiness-20261218.json. Publication and the institutional English PDF remain pending separate actions. No ZIP was uploaded.

## 2026-12-18T22:36:41.403344+00:00 — 025_google_oauth_client_callback_configuration.png

Read-only review of the actual Google OAuth web client and exact StockFlow redirect URI; client secrets excluded from the captured view.

The existing Espe-Access Google web client matches the public client ID configured in StockFlow. Authorized redirects include localhost:3000 and the exact /auth/google/callback URI. The live page was zoomed before capture so the client-secret section was outside the viewport. No field was edited or saved.

Original preserved at C:\Users\JR\Pictures\Screenshots\Captura de pantalla (63).png; PNG1920x1080; identical SHA256 c97167db36480ae72f2c9fb58a32cc6531947634ca9e5ad3fd69c2c19cb6a5fb.

## 2026-12-18T22:37:58.754595+00:00 — 026_google_account_selection_new_demonstration.png

Google account-selection step in a new StockFlow OAuth demonstration; earlier provider and logout evidence remains historical.

Google presented its actual account chooser for Espe-Access during a new StockFlow authorization transaction. Browser zoom was adjusted before the native capture to emphasize the current owner accounts. No grant was revoked and no consent screen was forced. This new demonstration is separate from the historical Google login and expiry evidence.

Original preserved at C:\Users\JR\Pictures\Screenshots\Captura de pantalla (64).png; PNG1920x1080; identical SHA256 2fbd8fc7135c3a6bc027869c02413b9d3456bf8332e87c30a91639e30f131126.

## 2026-12-18T22:44:36.140903+00:00 — 027_postman_protected_state_401_no_auth.png

Independent Postman GET /api/state with No Auth: actual HTTP401 and JSON rejection body, without credential headers or cookie values.

An unsaved local-mode Postman GET to http://localhost:3000/api/state returned HTTP401 with the actual JSON error and requestId. No Auth is explicit. Authorization headers and cookie values were not opened; no prior collection was run or modified and no request was published.

Original preserved at C:\Users\JR\Pictures\Screenshots\Captura de pantalla (65).png; PNG1920x1080; identical SHA256 37f077ec24f08923410ab35b378c7755f2194ee9717a59e34dd51c136acbd468.

## 2026-12-18T22:46:51.362397+00:00 — 028_auth0_web_application_callback_logout.png

Read-only Auth0 StockFlow application settings, callback and logout URLs, with private credentials excluded.

The existing StockFlow Token Authentication application is a Regular Web Application in the correct tenant. Its callback is http://localhost:3000/auth/auth0/callback; allowed logout and web origin are http://localhost:3000. The URLs tab excludes client-secret fields. No setting was edited or saved; cross-origin authentication remains disabled.

Original preserved at C:\Users\JR\Pictures\Screenshots\Captura de pantalla (66).png; PNG1920x1080; identical SHA256 1eec78b47713bb3aa130745bce2090fa58714a036ec690579f57db5d821522e2.

## 2026-12-18T22:50:03.277313+00:00 — 029_auth0_api_audience_rs256_configuration.png

Read-only review of the actual StockFlow Auth0 API identifier and RS256 signing algorithm.

The actual Auth0 API settings show audience https://stockflow-api and RS256 signing. This was a read-only review; no API setting or credential was changed.

Original preserved at C:\Users\JR\Pictures\Screenshots\Captura de pantalla (69).png; PNG1920x1080; identical SHA256 bb758219da7821ada84c45ddff5f74c0c38f7a36d9b1e439f105a591661252ca.

## 2026-12-18T22:50:50.945267+00:00 — 030_auth0_universal_login_real_flow.png

Actual Auth0 Universal Login for StockFlow before provider selection.

The actual Auth0 Universal Login page identifies StockFlow Token Authentication and offers database credentials or Continue with Google. Fields are empty; no password or access token is visible. The red Auth0 development warning indicator is recorded as shown, without bypassing it.

Original preserved at C:\Users\JR\Pictures\Screenshots\Captura de pantalla (70).png; PNG1920x1080; identical SHA256 8796331224aef214a9ad686a9c606a09ca8b26d432e54472e24271aef9370aff.

## 2026-12-18T22:52:15.778329+00:00 — 031_auth0_institutional_consent_pending.png

Actual Auth0 consent screen for the institutional identity, before authorization.

Auth0 requests StockFlow access for the institutional Google identity. The screenshot records the consent step before Accept; it does not prove consent or successful return.

Original preserved at C:\Users\JR\Pictures\Screenshots\Captura de pantalla (71).png; PNG1920x1080; identical SHA256 b9086f711ef2952b810ac98e5ac43b7c346d127575159cd96ab23621dd660405.

## Screenshot002 integrity discrepancy

Current on-disk PNG differs from the earlier 22:19 UTC manifest checkpoint. File modification time is 2026-12-18 22:24:11 UTC, before the new captures. Cause is not established. No image edit, replacement or deletion was performed in this photography stage. Remains excluded.
Previous SHA256: d8b29958a098085fd403ece1dd6b63c079e3f944e162638ddd7a40b5df6bb1c2
Current SHA256: 13c14d7bc83c3cf9c664d3634a61e48e6c9953aa3b1394148102e0ad6119336e
Current size: 1925x1089. Original PNG left untouched; excluded from report.

## 2026-12-18T22:54:58.142571+00:00 — Procedure photographs and direct test execution

## Procedure-photography continuation — 18 December 2026

This checkpoint supersedes older capture totals. Work remains exclusively in Task Analysis of Authentication Using Tokens. No application source, role allowlist, provider configuration, database schema or feature was changed in this photography stage. No report, repository publication or ZIP upload was produced.

New native PNGs025–031 are actual procedure photographs: Google Cloud web client and callback; Google account chooser; independent Postman GET /api/state with No Auth, HTTP401 and JSON body; Auth0 Regular Web Application callback/logout/origin URLs; API audience https://stockflow-api and RS256; actual Universal Login; actual institutional consent BEFORE acceptance. Correct cloud settings were inspected without saving changes. Google institutional login completed as a new demonstration; earlier Google/GitHub profile/access images remain preserved. Auth0 institutional consent has not been accepted at this checkpoint, so031 does not claim a successful return. Existing006/016 still document historical real Auth0 success.

Current inventory:31 PNGs,30 selected.002 remains excluded;005 remains historical failure. Current002 differs from its earlier recorded padded variant: previous metadata is retained under previousRecordedMetadata in the manifest, with current observed hash/dimensions and an integrity note. The PNG was not edited or replaced by this photography stage. The other30 images match their recorded hashes. Source Windows screenshot originals remain in Pictures/Screenshots; only copies were renamed.

A NEW direct PowerShell run completed at22:52:43 UTC:55/55 unit tests,15/15 PostgreSQL integration checks. See evidence/direct-terminal-run-20261218-175221.json and its unit/integration text files. Earlier integration records were backed up to evidence/checkpoints/direct-terminal-20261218-175221 before this run. Controlled identities/provider doubles are distinguished from live cloud authentication. The final PowerShell photo is pending user Windows+PrintScreen because the native UI tool does not expose terminal windows.

Pending photographs: direct PowerShell result; new Auth0 return after consent confirmation; detailed200/403 response bodies in Network/Postman if not already sufficiently covered by historical screenshots.027 already shows a real independent401 with route/status/body. No historical result is presented as a new execution.

AI assistance in this stage: OpenAI Codex used native computer-use controls for read-only provider reviews and actual sign-in/HTTP procedures, Python for byte-identical copy/hash/metadata verification and PowerShell/npm for the new controlled test execution. scripts/capture-evidence.py was extended only for procedure/rubric/classification metadata; scripts/capture-terminal.ps1 runs actual npm commands and preserves raw output. These are auxiliary scripts, not product features.

## 2026-12-18T23:04:36.310033+00:00 — 032_auth0_real_return_inventory_200.png

Actual Auth0 institutional identity returned to StockFlow and accessed inventory using its real provider token.

After user-completed consent, the real institutional Google identity returned through Auth0 as operador. The existing Verify Auth0 access to inventory action returned HTTP200 and personalized PostgreSQL products using the server-held real Auth0 API token. This is a new live demonstration, not a seeded identity.

Original preserved at C:\Users\JR\Pictures\Screenshots\Captura de pantalla (72).png; PNG1920x1080; identical SHA256 c91391b8974674d20fa06153357f2791d7703d476a6bc2dda7d51d9ced849d1a.

## 2026-12-18T23:06:30.474155+00:00 — 033_auth0_network_inventory_200_response.png

Edge Network response for the real Auth0-protected inventory request.

Edge Network is filtered to /api/auth0/state and displays the actual JSON response. The left panel shows the real institutional Auth0 profile, HTTP200 and the same response requestId as Network. Only Response is selected; request headers, cookies and tokens are not shown.

Original preserved at C:\Users\JR\Pictures\Screenshots\Captura de pantalla (73).png; PNG1920x1080; identical SHA256 3e9d8cc7315642265907f0e890b05262ac012529846f588d47d78efb5edb840e.

## 2026-12-18T23:08:28.660837+00:00 — 034_network_controlled_reader_403_response.png

Actual HTTP403 from unmodified StockFlow using an explicitly seeded local consulta test identity.

An isolated instance of the unmodified application uses a seeded test:evidence-reader identity with consulta permissions. Network shows the actual GET /api/events HTTP403 JSON body with code FORBIDDEN and insufficient-permission message; the same valid test token reads /api/state with200. This is a controlled local session, NOT real Google/GitHub/Auth0 authentication. No production allowlist or provider setting was changed. The undefined profile email reflects the deliberately absent fixture email.

Original preserved at C:\Users\JR\Pictures\Screenshots\Captura de pantalla (74).png; PNG1920x1080; identical SHA256 50282cf3b966adfff402961ab0eb0b411afb09b4ea692cda397fffcb6c4835ff.

## 2026-12-18T23:09:30.774469+00:00 — Auth0 return and detailed authorization responses

User completed the consent displayed in031. New032/033 are actual live Auth0 institutional authentication and inventory HTTP200;033 uses Edge Network Response and the same requestId as the UI.034 is actual HTTP403 from an isolated seeded local test identity test:evidence-reader, role consulta, NOT a live provider login. Its valid token also read inventory200. The existing unmodified application/authorization handlers were reused; no source feature, real operator permission, cloud setting or business row was changed. The fixture was stopped after capture and its tab closed; the real Auth0 StockFlow tab remains open.

Current inventory:34 PNGs,33 selected. Only copies were renamed; new sources remain in Pictures/Screenshots. Manifest, original hashes and English procedural guide updated.002 remains excluded with both old/observed metadata;005 remains historical failure. Sources: auth0-return-network-observation.json, controlled-reader-http-observation.json and controlled-reader-http.ndjson.

No new PowerShell screenshot was found;035 remains pending. No55/15 test command was repeated in this continuation. Existing actual results remain under direct-terminal-run-20261218-175221.json. The user was asked to photograph the completed terminal if still available, without rerunning it.

AI assistance: OpenAI Codex used native Edge controls, Python copy/hash/metadata verification and an ephemeral local Node test-store fixture based on the existing integration test approach. No production functionality was added, no permissions were weakened on the real instance, and controlled-session evidence is labeled as such. No publication, ZIP upload or Word/PDF report was made.

## 2026-12-18T23:15:37.610597+00:00 — 035_powershell_direct_unit_postgres_execution.png

Direct PowerShell photograph of the actual completed55/55 and15/15 test run, if its result window is still open.

Original maximized Windows PowerShell photograph captured by the user at23:14:47 UTC. It visibly shows an actual run started23:14:19 UTC and finished23:14:39 UTC: npm test55 passed/0 failed; npm run test:integration15/15 passed; RESULT: VERIFICATION PASSED. Controlled provider doubles/seeded identities are explicitly distinguished from real cloud logins. This is a direct terminal photograph, not the earlier22:52 run or a saved-record viewer.

Original preserved at C:\Users\JR\Pictures\Screenshots\Captura de pantalla (75).png; PNG1920x1080; identical SHA256 6442f55dc1c5ece633ebeb4798211b7719c11a5b9fe84d62cc04d19dbf9685c6.

## 2026-12-18T23:16:15.423113+00:00 — Final procedure-photo035 verified

This checkpoint supersedes earlier notes that035 was missing. The user-created source Pictures/Screenshots/Captura de pantalla (75).png was created2026-12-18T23:14:47.509016Z and visually inspected at native1920x1080. It clearly shows55/55 unit tests, zero failures,15/15 PostgreSQL checks and RESULT: VERIFICATION PASSED. The visible execution ran23:14:19–23:14:39 UTC, corroborated by direct-terminal-run-20261218-181419.json and its actual unit/integration logs. This is a different actual run from the earlier22:52 checkpoint; no saved-output replay is claimed. The assistant did not rerun tests in order to copy035.

Copied without editing as evidence/screenshots/035_powershell_direct_unit_postgres_execution.png. SHA256:6442f55dc1c5ece633ebeb4798211b7719c11a5b9fe84d62cc04d19dbf9685c6. Source retained; only the copy renamed. All35 current PNG hashes/dimensions and all recorded source-copy hashes match.002 remains excluded with its historical integrity note;005 remains historical failure. Total35 originals,34 selected.

The requested procedure-photo set is now complete: real Google/GitHub/Auth0 historical and new demonstrations, actual cloud configuration, real Auth0 return/HTTP200, independent401, controlled local consulta403 with Network body, natural expiry, same-bearer logout, preserved data and direct actual PowerShell tests.034 is explicitly a seeded test identity, not a live provider login.020/021/024 remain labeled saved-record viewers. English guide and manifest updated. No product feature or application code was changed; no publication, ZIP upload or report generated. AI assistance: OpenAI Codex/Python original-copy/hash/metadata verification.

## 2026-12-18T23:26:20.839217+00:00 — Authorized program-only publication

## Published program — current status

Repository: [joel1251/P2StockFlow-Autenticacion-Tokens-RomeroJhonny](https://github.com/joel1251/P2StockFlow-Autenticacion-Tokens-RomeroJhonny)

Published commit: bfe08d902f6fab0a1649d566f2118a97cd9294d2. Branch: main. Local publication checkout: delivery/P2StockFlow-Autenticacion-Tokens-RomeroJhonny. Its main equals GitHub exactly: zero ahead/behind, clean working tree and all56 GitHub path/blob hashes matched, verified 2026-12-18T23:26:20.839217+00:00.

Final user scope: **program only**. Source, tests, reproducible SQL, configuration and the upstream license are public. No images, academic documents, work logs or reports were uploaded. Private .env, credentials, complete tokens, cookies, node_modules, .local and physical/runtime data are excluded; only a blank .env.example is included. All35 original screenshots and documentation remain local. Older notes below retain their historical checkpoint context.

The original local Git history was reviewed and retained without rewriting or pushing it. The new repository contains one reviewed clean commit. An inherited connection-string literal in a redaction test was replaced with an explicitly synthetic fixture in the public copy;55/55 tests passed there. Production code and SQL match the independently reproduced version. Earlier15/15 PostgreSQL results remain historical; no new database run is claimed. Review records: evidence/publication-preflight.json, publication-git-history-review.json, publication-program-unit-result.json and publication-result.json.

AI assistance is transparent in the local work log, public repository description and commit message. No force push was used. The institutional report has not been generated.


GitHub CLI created this new repository and performed a normal main push. The GitHub connector independently confirmed owner/public/main; fetch, ls-remote, the GitHub ref API and all56 remote blob hashes verified synchronization. No earlier repository, original source file, cloud setting or database was modified. Original private history and evidence remain local.

## 2026-12-18T23:34:35.337464+00:00 — Complete repository documentation and original images

The user expanded the same repository beyond the earlier program-only scope. Added an English root README, documentation, four existing auxiliary scripts,35 original PNGs, unchanged manifest and per-image English explanations. Existing published app files remain unchanged. All35 hashes match;002 remains excluded from report selection and005 remains historical failure. All prospective text files and35 OCR results were checked against8 known private/legacy values and sensitive patterns with zero findings. Raw OCR remains private under runtime and is not published. No tests/provider logins were repeated for this documentation update. No report, repository recreation, history rewrite or force push is used. AI assistance: OpenAI Codex, Python file/hash/link review, local Windows OCR, Git/GitHub CLI and native Edge verification.

## 2026-12-18T23:55:28.738018+00:00 — Expanded history review and second inherited fixture

The8-value review found a password-shaped legacy redaction literal in app/test/errors.test.mjs already contained in initial public commit bfe08d9. It was not a current private-environment value. The documentation/image commit retained that existing program; the latest tree replaces that test literal with an explicit synthetic fixture.55/55 tests passed again, zero failures (repository-update-unit-result.json). Runtime/UI/SQL/package contents remain unchanged. Earlier commits retain the historical literal because no force push/history rewrite is authorized. If ever used as a real password, it needs rotation independently of this tree change. No current provider/database/session secret matched the repository or history.

## 2026-12-19T00:03:03.257171+00:00 — README cursor-highlight presentation edit

At user request, the root README now uses assets/readme/stockflow-auth0-without-cursor-halo.png, a separately labeled1920x1080 presentation derivative of original032. Only the blue pointer highlight was corrected locally;22147 pixels differ inside x380–610/y390–610, zero outside. All35 original capture hashes and the original manifest remain unchanged. The built-in image-edit attempt was rejected because it changed unrelated details; the final output uses deterministic localized System.Drawing cleanup of the original. No application code, execution result or report was changed. Edit method/source/asset hashes are in assets/readme/stockflow-auth0-without-cursor-halo.edit.json.
