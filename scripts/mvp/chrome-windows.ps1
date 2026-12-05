param(
  [string]$ChromePath = "",
  [string]$LabHost = ""
)

$ErrorActionPreference = "Stop"

function ConvertTo-CommandLineArgument {
  param([string]$Argument)

  if ($Argument -notmatch '[\s"]') {
    return $Argument
  }

  $builder = New-Object System.Text.StringBuilder
  [void]$builder.Append('"')
  $backslashes = 0

  foreach ($character in $Argument.ToCharArray()) {
    if ($character -eq '\') {
      $backslashes++
      continue
    }

    if ($character -eq '"') {
      [void]$builder.Append('\' * (($backslashes * 2) + 1))
      [void]$builder.Append('"')
      $backslashes = 0
      continue
    }

    if ($backslashes -gt 0) {
      [void]$builder.Append('\' * $backslashes)
      $backslashes = 0
    }

    [void]$builder.Append($character)
  }

  if ($backslashes -gt 0) {
    [void]$builder.Append('\' * ($backslashes * 2))
  }

  [void]$builder.Append('"')
  return $builder.ToString()
}

$Repo = (Resolve-Path (Join-Path $PSScriptRoot "..\..")).Path
$RunDir = Join-Path $Repo ".run"
$LabConfigPath = Join-Path $RunDir "lab-config.json"
$SpkiPath = Join-Path $RunDir "lab-spki.txt"

if (-not (Test-Path $LabConfigPath)) {
  throw "Falta $LabConfigPath. Ejecuta scripts/mvp/start.sh en WSL."
}
if (-not (Test-Path $SpkiPath)) {
  throw "Falta $SpkiPath. Ejecuta scripts/mvp/start.sh en WSL."
}

if (-not $LabHost) {
  $ips = @((& wsl.exe hostname -I) -split "\s+" | Where-Object { $_ -match '^\d+\.\d+\.\d+\.\d+$' })
  if ($ips.Count -eq 0) {
    throw "No se pudo obtener la IP de WSL. Usa -LabHost <ip>."
  }
  $LabHost = $ips[0]
}
if ($LabHost -notmatch '^\d{1,3}(\.\d{1,3}){3}$') {
  throw "LabHost debe ser una IPv4. Valor recibido: $LabHost"
}

if (-not $ChromePath) {
  $candidates = @(
    (Join-Path $env:ProgramFiles "Google\Chrome\Application\chrome.exe"),
    (Join-Path ${env:ProgramFiles(x86)} "Google\Chrome\Application\chrome.exe"),
    (Join-Path $env:LOCALAPPDATA "Google\Chrome\Application\chrome.exe")
  )
  $ChromePath = $candidates | Where-Object { Test-Path $_ } | Select-Object -First 1
}
if (-not $ChromePath -or -not (Test-Path $ChromePath)) {
  throw "No se encontro chrome.exe. Usa -ChromePath 'C:\ruta\chrome.exe'."
}

$config = Get-Content $LabConfigPath -Raw | ConvertFrom-Json
$spki = (Get-Content $SpkiPath -Raw).Trim()
$hosts = @($config.hosts) + @($config.blockedExternalHosts) | Select-Object -Unique
$rules = ($hosts | ForEach-Object { "MAP $_ $LabHost" }) -join ","
$profile = Join-Path $RunDir "chrome-profile"
New-Item -ItemType Directory -Force -Path $profile | Out-Null
$startUrl = "about:blank"

$chromeArgs = @(
  "--user-data-dir=$profile",
  "--host-resolver-rules=$rules",
  "--ignore-certificate-errors-spki-list=$spki",
  "--no-first-run",
  "--no-default-browser-check",
  "--disable-background-networking",
  "--disable-component-update",
  "--disable-domain-reliability",
  "--no-pings",
  "--disable-session-crashed-bubble",
  $startUrl
)

$urlArgs = @($chromeArgs | Where-Object { $_ -notlike '--*' })
if ($urlArgs.Count -ne 1) {
  throw "El lanzador debe abrir una sola pestana."
}

$argumentLine = ($chromeArgs | ForEach-Object { ConvertTo-CommandLineArgument $_ }) -join ' '

Write-Host "Chrome:      $ChromePath"
Write-Host "Perfil:      $profile"
Write-Host "Laboratorio: $LabHost"
Write-Host "Pestana:     $startUrl"
Write-Host "Reglas DNS:  $rules"
Write-Host "Extension:   $Repo\apps\extension\.output\chrome-mv3"
Write-Host ""
Write-Host "Carga la extension una sola vez desde chrome://extensions (Modo desarrollador > Cargar descomprimida)."
Write-Host "No uses este perfil para navegacion real."
Start-Process -FilePath $ChromePath -ArgumentList $argumentLine
