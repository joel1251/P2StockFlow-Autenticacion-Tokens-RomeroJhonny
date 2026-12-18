# Requirement status and recorded evidence

[Repository overview](../README.md) · [Full procedure guide](CAPTURE_GUIDE.md)

These are observed implementation/evidence checkpoints. Saved results are not claims of a fresh deployment or fresh provider login.

| Requirement | Observed implementation/result | Evidence |
|---|---|---|
| Existing application integration | Inventory behavior retained;7 products,3 warehouses,18 stock rows,5 orders,25 units | [Baseline](BASELINE_DECISION.md), [snapshot](../evidence/baseline/verified-business-snapshot.json) |
| Google OAuth/OIDC | Real profile/photo and protected resources; exact client callback | [025](../evidence/screenshots/025_google_oauth_client_callback_configuration.png), [026](../evidence/screenshots/026_google_account_selection_new_demonstration.png), [010](../evidence/screenshots/010_google_operator_real_jwt_200_401.png) |
| GitHub OAuth/profile API | Exact callbacks, real profile; historical read-only200/403 and operator200/200 | [008](../evidence/screenshots/008_github_callbacks_preserved_and_corrected.png), [013](../evidence/screenshots/013_github_real_login_200_403_401.png), [015](../evidence/screenshots/015_github_operator_real_jwt_200_401.png) |
| JWT structure and verification | HS256, fixed issuer/audience/time/session checks; safe Header/Payload/Signature and claims explanation | [023](../evidence/screenshots/023_jwt_header_payload_signature_real_session.png), [nine answers](ANALYSIS_NOTES.md) |
| Auth0 application and API | Regular Web Application, exact callback/logout, audience and RS256 | [028](../evidence/screenshots/028_auth0_web_application_callback_logout.png), [029](../evidence/screenshots/029_auth0_api_audience_rs256_configuration.png) |
| Real Auth0 login and protected API token | User-completed consent; real institutional identity and inventory200 | [030](../evidence/screenshots/030_auth0_universal_login_real_flow.png), [031](../evidence/screenshots/031_auth0_institutional_consent_pending.png), [032](../evidence/screenshots/032_auth0_real_return_inventory_200.png), [033](../evidence/screenshots/033_auth0_network_inventory_200_response.png) |
| Protected resources and authorization | /api/state and /api/events; real401 and controlled consulta403/FORBIDDEN response bodies | [027](../evidence/screenshots/027_postman_protected_state_401_no_auth.png), [034](../evidence/screenshots/034_network_controlled_reader_403_response.png) |
| Natural expiry | Same unchanged local JWT rejected after five minutes without renewal | [011](../evidence/screenshots/011_google_real_jwt_natural_expiry_401.png), [record](../evidence/live-token-natural-expiry.json) |
| Logout | Same fresh Google/GitHub bearer200 before and401 after; Auth0 redirect logout/signed-out401 | [012](../evidence/screenshots/012_google_logout_same_real_token_200_to_401.png), [014](../evidence/screenshots/014_github_logout_same_real_token_200_to_401.png), [017](../evidence/screenshots/017_auth0_logout_protected_resources_401.png) |
| Automated tests |55/55 controlled cases, zero failures; latest publication-copy fixture change verified | [TAP](../evidence/publication-program-unit-tests.txt), [metadata](../evidence/publication-program-unit-result.json), [035](../evidence/screenshots/035_powershell_direct_unit_postgres_execution.png) |
| PostgreSQL/business preservation |15/15 including CRUD, transactions, errors, concurrency and exact restoration | [JSON](../evidence/postgres-integration.json), [direct terminal](../evidence/screenshots/035_powershell_direct_unit_postgres_execution.png) |
| Independent reproduction | New installation and fresh reproduction database;55/55,15/15 and hashes matched | [Record](../evidence/delivery-review.json), [024](../evidence/screenshots/024_clean_delivery_independent_reproduction.png) |
| Evidence organization |35 original PNGs,34 selected;002 excluded and005 historical; all have captions/metadata | [Gallery](../evidence/screenshots/README.md), [manifest](../evidence/screenshots/manifest.json) |
| Nine technical analysis answers | Implemented behavior and exact references; personal reflections not invented | [Analysis notes](ANALYSIS_NOTES.md) |
| Working repository | Same public repository, original program retained and documentation/evidence added | [Repository](https://github.com/joel1251/P2StockFlow-Autenticacion-Tokens-RomeroJhonny), [publication notes](PUBLICATION_STATUS.md) |
| Institutional English PDF | Not generated; intentionally outside this update | Later student deliverable |

## Official rubric alignment

The previously reviewed classroom rubric totals20points: existing-application integration2; OAuth2.0/OIDC3; JWT3; Auth0 integration3; protected resources/authorization3; functional tests/evidence2; nine-question analysis3; report quality/repository1. The later report must be one English ESPE-format PDF, at most20MB, with the working repository URL at the beginning and code as selectable formatted text. This Markdown documentation and original evidence are not that institutional report.

## Interpretation limits

034 is a seeded local test identity, not a real provider login.020/021/024 display saved records in Edge;035 is the real direct terminal photograph. Auth0's real access token remained server-side; a replay of its former real provider token after logout was not recorded. Controlled RS256 tests cover the application cutoff rule. Earlier read-only403 results and later operator200 results describe different role checkpoints, not a current defect.
