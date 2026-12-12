$ErrorActionPreference = 'Stop'

$apiPath = Join-Path $PSScriptRoot 'The Cyberdeck - API'
$clientPath = Join-Path $PSScriptRoot 'The Cyberdeck - Client'
$administratumPath = Join-Path $PSScriptRoot 'The Cyberdeck - Administratum'

foreach ($projectPath in @($apiPath, $clientPath, $administratumPath)) {
    if (-not (Test-Path (Join-Path $projectPath 'package.json'))) {
        throw "Could not find package.json in '$projectPath'."
    }
}

$npm = Get-Command npm -ErrorAction SilentlyContinue
if (-not $npm) {
    throw 'npm was not found. Install Node.js and npm, then run this script again.'
}

$shell = Get-Command pwsh.exe -ErrorAction SilentlyContinue
if (-not $shell) {
    $shell = Get-Command powershell.exe -ErrorAction SilentlyContinue
}
if (-not $shell) {
    throw 'Could not find PowerShell to open the app terminals.'
}

if (-not (Test-Path (Join-Path $apiPath 'node_modules'))) {
    Write-Warning "API dependencies are not installed. Run 'npm install' in '$apiPath'."
}
if (-not (Test-Path (Join-Path $clientPath 'node_modules'))) {
    Write-Warning "Client dependencies are not installed. Run 'npm install' in '$clientPath'."
}
if (-not (Test-Path (Join-Path $administratumPath 'node_modules'))) {
    Write-Warning "Administratum dependencies are not installed. Run 'npm install' in '$administratumPath'."
}
if (-not (Test-Path (Join-Path $apiPath '.env'))) {
    Write-Warning "API configuration is missing. Copy '.env.example' to '.env' in '$apiPath' and configure MongoDB, AUTH_SECRET, and ADMIN_EMAILS."
}

function Start-AppTerminal([string]$Title, [string]$ProjectPath) {
    $escapedPath = $ProjectPath.Replace("'", "''")
    $command = "`$Host.UI.RawUI.WindowTitle = '$Title'; Set-Location -LiteralPath '$escapedPath'; npm run dev"
    $encodedCommand = [Convert]::ToBase64String([Text.Encoding]::Unicode.GetBytes($command))
    Start-Process -FilePath $shell.Source `
        -ArgumentList @('-NoExit', '-EncodedCommand', $encodedCommand) `
        -WorkingDirectory $ProjectPath | Out-Null
}

Start-AppTerminal 'Cyberdeck API' $apiPath
Start-AppTerminal 'Cyberdeck Client' $clientPath
Start-AppTerminal 'Cyberdeck Administratum' $administratumPath

Write-Host "Started API (http://localhost:3001), client (http://localhost:5173), and Administratum (http://localhost:5174) terminals."
