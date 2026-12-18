# Reproduction and delivery guide

[Repository overview and installation](../README.md) · [Recorded reproduction result](../evidence/delivery-review.json)

## Fresh checkout

Follow the root README's installation, private configuration, isolated PostgreSQL initialization and SQL import steps. Install locked dependencies with npm ci in app. Never copy an existing private .env, physical database, dependency directory or local runtime into another checkout.

The runnable entry point is app/src/auth-server.mjs. Start the simulated transport with npm run external in app and run npm start in a second terminal. Configure your own Google/GitHub/Auth0 resources and exact callbacks privately.

## Tests and evidence

Run npm test in app for55 controlled tests. With the dedicated PostgreSQL instance available, run npm run test:integration for15 checks. Integration permits only the documented127.0.0.1:55434 test database or the guarded reproduction-name prefix, starts its isolated transport and verifies restoration of all business rows. Seeded test identities do not prove real provider logins.

The previous independent installation used a new stockflow_auth_repro_ database and passed55/55 plus15/15. [The actual record](../evidence/delivery-review.json), [npm installation output](../evidence/reproduction-npm-ci.txt), [unit output](../evidence/reproduction-unit-tests.txt) and [PostgreSQL output](../evidence/reproduction-postgres-integration.txt) preserve that historical run. It was not repeated for this documentation publication.

## Optional source-only reproduction helper

After installing dependencies and supplying the dedicated private environment, node scripts/prepare-delivery.mjs verify creates a source-only candidate, an independent installation and a uniquely named reproduction database. Its refresh mode is tied to a local state file produced by that verification; it is not usable before verify on a fresh clone.

This helper intentionally omits images from its source-only verification package. That behavior does not describe the complete GitHub repository, which contains35 PNGs and their manifest. The helper never publishes or uploads anything.

## Publication and privacy

The same repository preserves the original program-only commit and adds README, documentation, auxiliary scripts and original evidence in a subsequent normal commit. Runtime, UI, SQL and package files remain unchanged; a second inherited redaction-test literal was sanitized and55/55 tests passed again. The old local coursework history was inspected but not pushed; an inherited redaction-test connection literal had already been replaced with synthetic fixture data in the initial public program.

Private .env, credentials, complete tokens, cookies, node_modules, .local files, execution runtime, physical PostgreSQL data and binary backups are excluded. A blank .env.example is included for configuration. Local runtime paths mentioned in historical records are provenance, not missing files that should be uploaded.

See [all screenshots and explanations](../evidence/screenshots/README.md), [manifest](../evidence/screenshots/manifest.json), [requirement status](RUBRIC_STATUS.md) and [publication notes](PUBLICATION_STATUS.md). No Word/PDF institutional report has been generated.
