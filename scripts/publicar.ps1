param(
  [string]$Mensaje = "Actualizacion de clases y materiales"
)

$ErrorActionPreference = "Stop"
$RepoRoot = Split-Path -Parent $PSScriptRoot
Set-Location $RepoRoot

# Buscar git en PATH o en instalacion portable de usuario
$GitCmd = "git"
if (-not (Get-Command git -ErrorAction SilentlyContinue)) {
  $PortableGit = "$env:LOCALAPPDATA\Programs\Git\cmd\git.exe"
  if (Test-Path $PortableGit) {
    $GitCmd = $PortableGit
  } else {
    Write-Error "No se encontro Git instalado. Verifica %LOCALAPPDATA%\Programs\Git\cmd\git.exe"
  }
}

Write-Host "==> Actualizando indices estaticos para Quanta IA..." -ForegroundColor Cyan
$GenScript = Join-Path $RepoRoot "scripts\generar_indice_quanta.py"
if ((Test-Path $GenScript) -and (Get-Command python -ErrorAction SilentlyContinue)) {
  python -u $GenScript
} else {
  Write-Host "Aviso: Python no disponible o script no encontrado; omitiendo regeneracion automatica." -ForegroundColor Yellow
}

Write-Host "==> Revisando estado del repositorio..." -ForegroundColor Cyan
& $GitCmd status

$Changes = & $GitCmd status --porcelain
if (-not $Changes) {
  Write-Host "No hay cambios nuevos para subir." -ForegroundColor Yellow
  exit 0
}

Write-Host "==> Agregando cambios..." -ForegroundColor Cyan
& $GitCmd add -A

Write-Host "==> Creando commit: $Mensaje" -ForegroundColor Cyan
& $GitCmd commit -m $Mensaje

Write-Host "==> Sincronizando y subiendo a GitHub..." -ForegroundColor Cyan
& $GitCmd push -u origin main

Write-Host "Listo. GitHub Pages se actualizara en 1-2 minutos en:" -ForegroundColor Green
Write-Host "https://eblaguzmania-droid.github.io/Profe-Luis-Javier/" -ForegroundColor Green
