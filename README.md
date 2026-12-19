# StockFlow — Token Authentication Analysis

Repository: [P2StockFlow-Autenticacion-Tokens-RomeroJhonny](https://github.com/joel1251/P2StockFlow-Autenticacion-Tokens-RomeroJhonny)

**Jhonny Joel Romero López · Distributed Applications · ESPE · NRC 32820**

StockFlow extends the existing inventory application with Google OAuth/OIDC, GitHub OAuth, Auth0 OIDC and signed JWT access to PostgreSQL-backed resources. The repository includes the program, reproducible SQL, automated tests, English technical documentation and **35 original screenshots with their manifest and explanations**. The institutional report has not been generated.

[Installation](#installation) · [Private configuration](#private-configuration) · [Run](#run) · [Tests](#tests) · [Recorded results](#recorded-results) · [Evidence gallery](evidence/screenshots/README.md) · [Limitations](#limitations)

![StockFlow Auth0 presentation copy without the blue cursor highlight](assets/readme/stockflow-auth0-without-cursor-halo.png)

*Presentation copy of the real Auth0 demonstration, with the blue cursor highlight removed. The [unedited original capture032](evidence/screenshots/032_auth0_real_return_inventory_200.png) remains in the evidence gallery and manifest.*

## Implemented functionality

- Product CRUD and soft deletion, seven personalized products, three warehouses, 18 stock rows, five recorded orders and 25 stock units.
- Inventory transfers, ACID transactions, ordered row locks, COMMIT/ROLLBACK, concurrency protection and exact restoration in integration tests.
- Proxy, Observer, Adapter, Circuit Breaker, structured logs, error classification, redaction, rate limiting and a simulated transport dependency.
- Google authorization-code/OIDC flow with state, S256 PKCE, nonce and verified ID token; GitHub authorization-code flow and authenticated profile/email API calls.
- Auth0 Regular Web Application sign-in, exact API audience and RS256/JWKS access-token validation.
- Five-minute local HS256 JWTs with fixed issuer/audience/algorithm checks and an active server session. Authorization is recalculated from the server allowlist.
- The consulta role reads inventory; operador also writes products, transfers stock and reads diagnostics. Missing/invalid credentials receive 401; insufficient permissions receive 403.

The initial three-product SQL seed is followed by the personalized-data import. Product 7 is explicitly reconstructed from documented fields; no unknown timestamps or inventory are invented. The developed runtime uses four business tables. The original nine-table vendor SQL is retained only as an archive. See [baseline decision](docs/BASELINE_DECISION.md).

## Installation

Requirements: Node.js **22.12 or later**, npm, Python 3 for the screenshot-copy helper, and **PostgreSQL 18** with its psql client. PostgreSQL tools must be on PATH, or set PSQL to the full client executable path in the private configuration. Native Windows/PowerShell was used for the recorded runs.

~~~powershell
git clone https://github.com/joel1251/P2StockFlow-Autenticacion-Tokens-RomeroJhonny.git
cd P2StockFlow-Autenticacion-Tokens-RomeroJhonny
cd app
npm ci
Copy-Item .env.example .env
cd ..
~~~

The copy command is for a fresh clone. Preserve an existing private configuration.

### Initialize a fresh isolated PostgreSQL cluster

Run these commands from the repository root **only for a new installation**. They create this project's cluster and database; the data import intentionally replaces the four business tables of that new database. Never point them at an earlier coursework database or a cluster containing new work.

~~~powershell
$pgBin = 'C:\Program Files\PostgreSQL\18\bin'
New-Item -ItemType Directory -Force runtime | Out-Null
& "$pgBin\initdb.exe" -D .\runtime\postgres -U stockflow -W --auth-host=scram-sha-256 --auth-local=scram-sha-256 --encoding=UTF8 --locale=C
& "$pgBin\pg_ctl.exe" -D .\runtime\postgres -l .\runtime\postgres.log -o '-h 127.0.0.1 -p 55434' -w start
& "$pgBin\createdb.exe" -h 127.0.0.1 -p 55434 -U stockflow -W stockflow_auth
& "$pgBin\psql.exe" -X -h 127.0.0.1 -p 55434 -U stockflow -W -d stockflow_auth -v ON_ERROR_STOP=1 -f .\app\database\01_stockflow_adaptado.sql
& "$pgBin\psql.exe" -X -h 127.0.0.1 -p 55434 -U stockflow -W -d stockflow_auth -v ON_ERROR_STOP=1 -f .\app\database\02_preserved_personalized_data.sql
~~~

Enter the chosen database password only at the local prompts and in the ignored private configuration. Source SQL: [schema](app/database/01_stockflow_adaptado.sql), [personalized data](app/database/02_preserved_personalized_data.sql), [verified snapshot](evidence/baseline/verified-business-snapshot.json).

## Private configuration

Edit the ignored app/.env locally using the [blank example](app/.env.example). Generate independent random values of at least 32 bytes for SESSION_SECRET, JWT_SECRET and AUTH0_SECRET. Supply your own provider credentials and database password. Never commit or photograph those values.

| Settings | Required local configuration |
|---|---|
| BASE_URL / PORT | http://localhost:3000 / 3000 |
| PGHOST / PGPORT / PGDATABASE | 127.0.0.1 / 55434 / stockflow_auth |
| PGUSER / PGPASSWORD / PSQL | Your dedicated database role, private password and psql executable |
| SESSION_SECRET / JWT_SECRET | Independent private secrets; local JWT issuer stockflow-local and audience stockflow-api |
| GOOGLE_CLIENT_ID / GOOGLE_CLIENT_SECRET | Your Google OAuth web client |
| GITHUB_CLIENT_ID / GITHUB_CLIENT_SECRET | Your GitHub OAuth application; profile/email access only |
| AUTH0_DOMAIN / AUTH0_CLIENT_ID / AUTH0_CLIENT_SECRET / AUTH0_SECRET | Your Auth0 Regular Web Application and private session secret |
| AUTH0_AUDIENCE | Exactly the registered API identifier, demonstrated here as https://stockflow-api |
| OPERATOR_IDS | Explicit verified provider subjects only; an empty allowlist grants consulta |
| TRANSPORT_URL | http://127.0.0.1:4301 |

Keep the same hostname, scheme and port in application and provider settings.

| Provider | Exact callback |
|---|---|
| Google | http://localhost:3000/auth/google/callback |
| GitHub | http://localhost:3000/auth/github/callback |
| Auth0 | http://localhost:3000/auth/auth0/callback |

Auth0: choose Regular Web Application; set the API to RS256; allowed logout URL and web origin are http://localhost:3000. No Management API token is needed. Provider-console demonstrations are [Google client](evidence/screenshots/025_google_oauth_client_callback_configuration.png), [GitHub callbacks](evidence/screenshots/008_github_callbacks_preserved_and_corrected.png), [Auth0 application](evidence/screenshots/028_auth0_web_application_callback_logout.png) and [API audience/RS256](evidence/screenshots/029_auth0_api_audience_rs256_configuration.png).

After a real login, inspect the account identifier locally and allowlist only the intended subject as operador. Identity provider names alone do not grant that role. Keep private configuration out of logs, screenshots and Git.

## Run

In one PowerShell window:

~~~powershell
cd app
npm run external
~~~

In a second window:

~~~powershell
cd app
npm start
~~~

Open **http://localhost:3000**. The authentication entry point is [app/src/auth-server.mjs](app/src/auth-server.mjs). The transport is an explicitly simulated dependency, not an external deployed service.

| Resource | Access rule |
|---|---|
| GET /api/state | Valid local or Auth0 API token; inventory read permission |
| GET /api/events | Valid token and operador diagnostics permission |
| GET /api/auth0/state | Real Auth0 browser session; its server-held access token is verified against the inventory API |
| Product writes and transfers | Valid token and corresponding operador permission |

Use the existing sign-in, protected-resource checks, safe JWT inspector and logout actions. Complete tokens are not displayed by the inspector. The historical static-token module is retained for old tests but does not bypass the authentication entry point.

Docker Compose is an optional alternative: from app, configure the private environment and run npm's prerequisite installation as above, then docker compose up -d --build. Compose syntax was validated; **Docker runtime was not verified**, because its daemon was unavailable. Native integration tests deliberately require the isolated port 55434 rather than the container database port.

## Tests

Run from app:

~~~powershell
npm test
npm run test:integration
~~~

The first command runs 55 controlled automated tests. Provider doubles and generated test keys are not cloud-provider logins. Integration uses real PostgreSQL plus seeded sessions, permits only the isolated database name/host/port, starts its own dependency on 4312, and restores and compares all business rows in finally. It exercises authorization, CRUD, COMMIT, ROLLBACK, concurrency, dependency failures and logout.

## Recorded results

These are dated execution records, not a claim that an arbitrary new installation or provider session has already passed.

| Verification | Observed result | Evidence |
|---|---|---|
| Published program regression, 18 Dec 2026 23:24 UTC | 55 passed, 0 failed after replacing a legacy redaction-test connection literal with synthetic fixture data | [Actual TAP](evidence/publication-program-unit-tests.txt), [run metadata](evidence/publication-program-unit-result.json) |
| Direct PowerShell run, 18 Dec 2026 23:14 UTC | 55/55 automated tests and 15/15 PostgreSQL checks; VERIFICATION PASSED | [Original035](evidence/screenshots/035_powershell_direct_unit_postgres_execution.png), [run metadata](evidence/direct-terminal-run-20261218-181419.json), [integration output](evidence/readable/direct-terminal-integration-20261218-181419.txt) |
| Independent clean installation and fresh database | 55/55 tests, 15/15 PostgreSQL checks, copied hashes matched, exact business-row restoration | [Reproduction record](evidence/delivery-review.json), [integration result](evidence/reproduction-postgres-integration.json), [original024](evidence/screenshots/024_clean_delivery_independent_reproduction.png) |
| Real Google, GitHub and Auth0 | Actual profiles, protected access and logout; historical read-only identities also produced 403 | [Provider observations](evidence/live-provider-results.json), [procedural guide](docs/CAPTURE_GUIDE.md) |
| New real institutional Auth0 demonstration | Inventory HTTP 200; matching response identifier in the UI and Edge Network | [Original032](evidence/screenshots/032_auth0_real_return_inventory_200.png), [original033](evidence/screenshots/033_auth0_network_inventory_200_response.png), [HTTP observations](evidence/auth0-return-network-observation.json) |
| Independent unauthenticated HTTP request | Postman /api/state returned 401 with JSON error | [Original027](evidence/screenshots/027_postman_protected_state_401_no_auth.png) |
| Explicitly seeded local consulta identity | Actual inventory 200 and diagnostics 403/FORBIDDEN; not a real provider login | [Original034](evidence/screenshots/034_network_controlled_reader_403_response.png), [HTTP observations](evidence/controlled-reader-http-observation.json) |
| Natural expiry and logout | Unchanged local JWT rejected after five minutes; same fresh Google/GitHub bearer changed 200 to 401 after logout | [Expiry record](evidence/live-token-natural-expiry.json), [Google logout](evidence/live-google-logout-revocation.txt), [GitHub logout](evidence/live-github-logout-revocation.txt) |

The runtime application, UI, SQL and dependency files from commit bfe08d9 are preserved. One additional inherited redaction-test literal was replaced with an explicit synthetic fixture; [55/55 tests passed again](evidence/repository-update-unit-result.json). Real provider logins and PostgreSQL integration were not repeated for this update.

## Documentation and original evidence

- [Gallery and English explanations for all 35 original PNGs](evidence/screenshots/README.md).
- [Machine-readable manifest: dates, dimensions, SHA-256, procedures and classifications](evidence/screenshots/manifest.json).
- [Procedure order and rubric mapping](docs/CAPTURE_GUIDE.md).
- [Requirement status](docs/RUBRIC_STATUS.md).
- [Nine technical analysis answers](docs/ANALYSIS_NOTES.md).
- [Reproduction and delivery guide](docs/DELIVERY_GUIDE.md).
- [Publication history and scope](docs/PUBLICATION_STATUS.md).
- [Recorded commands](evidence/REPRODUCTION_COMMANDS.md) and [transparent AI/work log](evidence/bitacora.md).

All 35 PNG files are included unchanged. **002 is retained but excluded from report selection**, with its documented historical hash discrepancy; **005 is a historical GitHub failure**. Images019/020/021/024 are clearly labeled saved-record viewers in Edge;035 is a direct real PowerShell photograph. Image034 uses a seeded test identity. Historical checkpoints remain dated and are not relabeled as new executions.

## Auxiliary scripts

| Script | Purpose and boundary |
|---|---|
| [capture-evidence.py](scripts/capture-evidence.py) | Identify a new Windows screenshot, verify dimensions/hash, and copy the original PNG without editing it |
| [capture-terminal.ps1](scripts/capture-terminal.ps1) | Execute actual npm commands and preserve output; creates a new run, not a saved-output replay |
| [evidence-dashboard.mjs](scripts/evidence-dashboard.mjs) | Loopback-only viewer for saved results; configuration/database views require your private local environment |
| [prepare-delivery.mjs](scripts/prepare-delivery.mjs) | Build and verify a separate source-only reproduction on the prepared dedicated environment; its source-only package deliberately omits images and is distinct from this complete GitHub repository |

After npm ci and private local configuration, the optional viewer starts with node scripts/evidence-dashboard.mjs and listens on localhost:3002. Its saved-record pages do not prove fresh tests or provider logins. The optional source-only reproduction helper creates a fresh stockflow_auth_repro_ database and ignored local runtime/delivery directories. See [delivery guide](docs/DELIVERY_GUIDE.md).

## Limitations

This is a local academic implementation. Express sessions, rate budgets and the Auth0 subject logout cutoff are process-local. A restart loses those sessions/cutoffs. Auth0 browser logout is not global revocation of all issued provider tokens; replay of the former real Auth0 provider token was not recorded. Controlled RS256 tests cover the application cutoff rule separately.

Production operation needs HTTPS, explicit proxy configuration and persistent shared session/revocation state. There is no refresh-token workflow, public application deployment or verified Docker deployment. GitHub hosts the source and recorded evidence; it does not run the application.

An inherited password-shaped literal was already present in the initial public commit inside a redaction test. It has been replaced on main. Earlier commits retain that historical fixture because history was preserved without force push. No current private-environment value was found in the reviewed public files or history. If that legacy literal was ever used as a real password, its owner must rotate it; deleting it from the latest tree does not revoke it.

The later institutional English PDF and the student's personal conclusions remain pending. No Word/PDF report is generated by this repository update.

## Provenance, license and AI assistance

The inventory implementation, original classroom data and earlier projects retain their provenance. The seventh product is an explicit reconstruction of documented fields, and the [upstream StockFlow license](app/database/LICENSE_StockFlow.txt) is retained.

OpenAI Codex assisted with baseline review, authentication integration, security/authorization checks, tests, evidence tooling and technical documentation. Tools included PowerShell, Python, Node/npm, PostgreSQL utilities, native browser inspection, Git and GitHub CLI. Publication-specific test-data changes replace inherited connection/password literals in two redaction tests with explicit synthetic fixtures. This declaration does not attribute AI-generated code or personal reflections to unaided student work. Details remain in the [work log](evidence/bitacora.md).
