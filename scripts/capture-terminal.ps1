param()
$ErrorActionPreference = 'Stop'
$stockRoot = Split-Path $PSScriptRoot -Parent
$stamp = Get-Date -Format 'yyyyMMdd-HHmmss'
$evidence = Join-Path $stockRoot 'evidence'
$backup = Join-Path $evidence ('checkpoints/direct-terminal-' + $stamp)
New-Item -ItemType Directory -Force -Path $backup | Out-Null
foreach ($name in @('postgres-integration.json','integration-before.json','integration-after.json','integration.ndjson')) {
    Copy-Item -LiteralPath (Join-Path $evidence $name) -Destination (Join-Path $backup $name)
}
$Host.UI.RawUI.WindowTitle = 'StockFlow - DIRECT NEW TEST EXECUTION'
Clear-Host
Write-Host 'STOCKFLOW | DIRECT NEW EXECUTION | CONTROLLED AUTHENTICATION TESTS' -ForegroundColor Cyan
$started = [DateTimeOffset]::UtcNow.ToString('o')
Write-Host ('Started UTC: ' + $started)
Write-Host 'Provider doubles / seeded sessions are not live cloud-provider logins.'
Push-Location (Join-Path $stockRoot 'app')
try {
    Write-Host ''
    Write-Host '> npm test' -ForegroundColor Cyan
    $unitLog = Join-Path $evidence ('direct-terminal-unit-' + $stamp + '.txt')
    & npm.cmd test 2>&1 | Tee-Object -FilePath $unitLog | Select-Object -Last 10 | ForEach-Object { Write-Host $_ }
    $unitExit = $LASTEXITCODE
    if ($unitExit -ne 0) { throw ('Unit command failed: ' + $unitExit) }
    Write-Host ''
    Write-Host '> npm run test:integration' -ForegroundColor Cyan
    $integrationLog = Join-Path $evidence ('direct-terminal-integration-' + $stamp + '.txt')
    & npm.cmd run test:integration 2>&1 | Tee-Object -FilePath $integrationLog | Select-String -Pattern '^PASS |^15/15' | ForEach-Object { Write-Host $_.Line }
    $integrationExit = $LASTEXITCODE
    if ($integrationExit -ne 0) { throw ('Integration command failed: ' + $integrationExit) }
    $result = Get-Content -Raw -Encoding UTF8 (Join-Path $evidence 'postgres-integration.json') | ConvertFrom-Json
    $passed = @($result.results | Where-Object { $_.pass }).Count
    if ($passed -ne 15) { throw 'Expected 15 passing integration checks.' }
    Write-Host ''
    Write-Host ('Finished UTC: ' + [DateTimeOffset]::UtcNow.ToString('o'))
    Write-Host 'RESULT: VERIFICATION PASSED | ACTUAL NEW COMMANDS, NOT A SAVED-OUTPUT REPLAY' -ForegroundColor Green
    @{ startedAt=$started; finishedAt=[DateTimeOffset]::UtcNow.ToString('o'); unitExit=$unitExit;
       integrationExit=$integrationExit; integrationPassed=$passed; unitOutput=(Split-Path $unitLog -Leaf);
       integrationOutput=(Split-Path $integrationLog -Leaf); classification='New direct terminal execution; controlled provider identities; real PostgreSQL' } |
        ConvertTo-Json | Set-Content -Encoding UTF8 (Join-Path $evidence ('direct-terminal-run-' + $stamp + '.json'))
} finally { Pop-Location }
