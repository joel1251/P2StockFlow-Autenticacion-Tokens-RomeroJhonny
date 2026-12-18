param([string]$Repositorio='https://github.com/joel1251/P2StockFlow-Consistencia-Transaccional_Romero_Jhonny')
$ErrorActionPreference='Stop'
Set-Location (Split-Path $PSScriptRoot)
if($Repositorio -notmatch '^https://github\.com/[^/]+/[^/]+/?$'){throw 'Ingrese la URL real del repositorio GitHub del proyecto.'}
foreach($file in @('database/BD_RomeroLopezJhonnyJoel.backup','database/stockflow_database_original.sql','database/LICENSE_StockFlow.txt','.env.example','README.md')){
  if(!(Test-Path -LiteralPath $file)){throw "Falta el archivo requerido: $file"}
}
$verification='../resultados/revision-20261122/verificacion.json'
if(Test-Path -LiteralPath $verification){
  $check=Get-Content -LiteralPath $verification -Raw | ConvertFrom-Json
  if(!$check.restauracion_fila_por_fila){throw 'Falta comprobar la restauración completa.'}
  $current=(Get-FileHash -LiteralPath 'database/BD_RomeroLopezJhonnyJoel.backup' -Algorithm SHA256).Hash.ToLowerInvariant()
  if($current -ne $check.backup_sha256){throw 'El respaldo cambió después de su verificación. Compruebe la restauración antes de empaquetar.'}
}
$zip=Join-Path (Resolve-Path ..) 'Proyecto_RomeroLopezJhonnyJoel.zip'
$files=@('src','public','database','scripts','test','package.json','package-lock.json','Dockerfile','docker-compose.yml','README.md','.env.example','.dockerignore','.gitignore')
Compress-Archive -Path $files -DestinationPath $zip -Force
if((Get-Item -LiteralPath $zip).Length -ge 20MB){throw 'El ZIP supera el límite de 20 MB.'}
Write-Host "ZIP listo: $zip"
Write-Host 'Entregue este ZIP y el PDF final de la carpeta del taller. El respaldo ya está dentro del ZIP.'
