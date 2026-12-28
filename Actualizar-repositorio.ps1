param(
  [Parameter(Mandatory=$true)][string]$Repositorio,
  [string]$Rama = 'feature/migracion-stack-v2'
)
$ErrorActionPreference = 'Stop'
$repo = (Resolve-Path -LiteralPath $Repositorio).Path
$fuente = $PSScriptRoot
if ($repo -eq $fuente) { throw 'Extrae la nueva version en una carpeta separada primero.' }
$raiz = & git -C $repo rev-parse --show-toplevel
if ($LASTEXITCODE -ne 0 -or (Resolve-Path -LiteralPath $raiz).Path -ne $repo) { throw 'Indica la raiz exacta del repositorio existente.' }
$estado = & git -C $repo status --porcelain
if ($LASTEXITCODE -ne 0 -or $estado) { throw 'El repositorio no esta limpio. Guarda o confirma tus cambios primero.' }
if (-not (Test-Path -LiteralPath (Join-Path $repo 'server.mjs'))) { throw 'No se encontro el servidor de v0.1.0. Revisa la ruta.' }
Write-Host "Repositorio: $repo"
Write-Host "Nueva rama: $Rama"
Write-Host 'Se reemplazaran los archivos de aplicacion de v0.1.0 en una rama nueva. Los commits anteriores, .git y data no se eliminaran.'
Write-Host 'Deten ambos servidores y realiza una copia de seguridad de data antes de continuar.'
if ((Read-Host 'Escribe MIGRAR para continuar') -ne 'MIGRAR') { Write-Host 'Cancelado.'; exit 0 }
& git -C $repo switch -c $Rama
if ($LASTEXITCODE -ne 0) { throw 'No se pudo crear la rama.' }
& git -C $repo rm -r --ignore-unmatch -- server.mjs public tests/render.test.mjs
if ($LASTEXITCODE -ne 0) { throw 'No se pudieron retirar los archivos anteriores. Revisa git status.' }
$archivos = @('.gitignore','package.json','package-lock.json','README.md','PRUEBAS.md','Iniciar-local.bat','Iniciar-LAN.bat')
foreach ($archivo in $archivos) { Copy-Item -LiteralPath (Join-Path $fuente $archivo) -Destination (Join-Path $repo $archivo) -Force }
foreach ($directorio in @('backend','frontend','tests','.vscode')) {
  Get-ChildItem -LiteralPath (Join-Path $fuente $directorio) -Recurse -File -Force | ForEach-Object {
    $relativo = $_.FullName.Substring($fuente.Length + 1)
    $destino = Join-Path $repo $relativo
    New-Item -Path (Split-Path -Parent $destino) -ItemType Directory -Force | Out-Null
    Copy-Item -LiteralPath $_.FullName -Destination $destino -Force
  }
}
Write-Host 'Migracion de codigo preparada. No se ha hecho commit ni push.'
& git -C $repo status --short
Write-Host 'Revisa el diff; luego ejecuta npm ci, npm run build, npm test y prueba npm start antes de confirmar la rama.'
