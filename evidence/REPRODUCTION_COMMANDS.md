# Historical executed-command log

The commands below describe the17December checkpoint. Current installation steps are in [README](../README.md). The capture process later changed to Windows+PrintScreen; direct PowerShell screenshot035 and later execution metadata are now published. Earlier no-terminal-photo statements remain historical.

# Commands actually used and reproduction

Execution date: 17 December 2026. Run application commands from `app` unless specified. Output files record real executions, including initial failures. No credential values are reproduced here.

| Command | Observed result | Saved evidence |
|---|---|---|
| Recursive read-only file/source/SQL/document comparison and SHA-256 calculation | Latest inventory continuation identified; no older workshop files missing | baseline/comparison.json; baseline/independent-branches.json |
| `node --version` | v22.18.0 | Work log |
| `npm install --no-fund --no-audit` | Installed 185 packages; lockfile retained | app/package-lock.json |
| `initdb -D runtime/postgres -U stockflow --pwfile=runtime/postgres.password --auth-host=scram-sha-256 --auth-local=scram-sha-256 --encoding=UTF8 --locale=C` (root, full native binary path) | Created a new local cluster | runtime/postgres, private and excluded |
| `pg_ctl -D runtime/postgres -l runtime/postgres.log -o "-h 127.0.0.1 -p 55434" -w start` (root, full native binary path) | New isolated server started | runtime/postgres.log |
| Private-environment Node subprocess invoking `psql -X -v ON_ERROR_STOP=1` to create stockflow_auth and load both SQL files | Successful schema/data import; counts recorded | baseline/isolated-database-import.txt |
| `npm test` | First combined 53/54, corrected run 54/54, final expanded suite 55/55 | automated-tests-first-attempt.txt; automated-tests.txt |
| `npm run test:integration` | Final 15/15, including exact database restoration | postgres-integration.txt; postgres-integration.json; integration-before.json; integration-after.json; integration.ndjson |
| `npm audit --omit=dev --json` | 0 known vulnerabilities at execution | dependency-audit.json |
| `docker info --format '{{.ServerVersion}}'` | Daemon unavailable | Work log; Docker runtime not claimed |
| `docker compose config --quiet` | Exit 0; configuration valid, no secrets printed | Work log |
| Source SHA-256 recheck | 29 workshop and 47 errors-lab files unchanged | baseline/originals-unchanged.json |
| Exact private-secret and credential-pattern scan | No matches at recorded checkpoint | secret-scan.json |
| `node src/auth-server.mjs` and `npm run external` | App and simulated dependency running on loopback | Local browser; runtime output |

Never run inherited restoration or server-control scripts against earlier projects. The new integration runner asserts its dedicated database name/port, starts an isolated dependency on 4312, closes that process, and restores only the dedicated authentication database. It does not represent a successful cloud-provider login.

## Completed real browser checks

Microsoft Edge in a separate maximized window reused the existing institutional Google, GitHub and Auth0 sessions. The user approved both the Auth0 web-app delegated grant and GitHub read-only consent. Real callbacks, provider profiles, actual business responses and provider/application logout were observed. Use the safe Check protected API responses button to reproduce current bearer 200, absent bearer 401 and modified-signature 401. Read-only identities produce diagnostics 403. This button does not renew the held token; five-minute natural expiry was recorded separately. Google/GitHub Sign out records the same fresh bearer before/after logout (200 → 401). Auth0 keeps full OIDC redirect logout.

Screenshots use native Alt+Print. The resulting bitmap was exported directly by System.Windows.Forms.Clipboard.GetImage().Save(..., ImageFormat.Png), preserving 1920x1080 pixels. No capture was synthesized or resampled. The screenshot manifest records actual byte counts and SHA-256 hashes. Actual PowerShell-launched test output is automated-tests-live-checkpoint.txt; there is no claimed PowerShell screenshot.
