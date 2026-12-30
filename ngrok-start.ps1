$ErrorActionPreference = 'Stop'
Set-Location -LiteralPath $PSScriptRoot
$path = Join-Path $PSScriptRoot '.tunnel\ngrok.dpapi'
$prompt = !$env:NGROK_AUTHTOKEN
if ($prompt -and (Test-Path -LiteralPath $path)) {
    try {
        $secret = Get-Content -LiteralPath $path | ConvertTo-SecureString
        $env:NGROK_AUTHTOKEN = [System.Net.NetworkCredential]::new('', $secret).Password.Trim()
        $prompt = !$env:NGROK_AUTHTOKEN
    } catch { Write-Host 'No se pudo abrir el token guardado.' }
}
try {
    $env:AW_TUNNEL = 'ngrok'
    while ($true) {
        if ($prompt) {
            Write-Host 'https://dashboard.ngrok.com/get-started/your-authtoken'
            $secret = Read-Host 'Pega solo Your Authtoken (oculto). Enter sin texto para cancelar' -AsSecureString
            if (!$secret.Length) { exit 1 }
            $value = [System.Net.NetworkCredential]::new('', $secret).Password.Trim()
            if ($value -match '^ngrok\s+config\s+add-authtoken\s+(.+)$') { $value = $Matches[1] }
            $value = $value.Trim('"', "'")
            if (!$value -or $value -match '[\s<>]' -or $value.Contains('://')) {
                Write-Host 'Copia solo el valor de Your Authtoken.'
                continue
            }
            $env:NGROK_AUTHTOKEN = $value
        }
        node dist/backend/main.js
        $result = $LASTEXITCODE
        if ($result -eq 105) {
            Write-Host 'ngrok rechazo el formato. Usa Your Authtoken, no la API Key.'
            $prompt = $true
            continue
        }
        if ($prompt -and $result -eq 0) {
            New-Item -ItemType Directory -Force -Path '.tunnel' | Out-Null
            ConvertTo-SecureString $value -AsPlainText -Force | ConvertFrom-SecureString | Set-Content -LiteralPath $path -Encoding ASCII
        }
        exit $result
    }
} finally {
    Remove-Item Env:NGROK_AUTHTOKEN -ErrorAction SilentlyContinue
}
